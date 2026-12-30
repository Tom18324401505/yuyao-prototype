// 预报调度 2.0 · 洪后复盘（v2 多方案场次模型：基础归档 / 调度试算[含多推送方案+试算+每方案精度评定二次编辑页+推送方案复盘总结弹窗] / 复盘报告 / 入典型库）
;(function () {
  const S = window.Forecast2Store
  const R = window.Forecast2ReplayStore
  const P = window.DispatchPreset || null
  const qs = new URLSearchParams(location.search)

  const PROJ_TYPE_LABEL = { reservoir: '水库', sluice: '水闸', pump: '泵站' }
  const PROJ_TYPE_COLOR = { reservoir: 'arcoblue', sluice: 'green', pump: 'orange' }
  const OPT_GATE_PUMP_ORDER = [
    { kind: 'pump', key: 'p-lah' },
    { kind: 'gate', key: 'g-dm' },
    { kind: 'pump', key: 'p-sm' },
    { kind: 'gate', key: 'g-hhs' },
    { kind: 'pump', key: 'p-hqj' },
    { kind: 'gate', key: 'g-hqj' },
    { kind: 'pump', key: 'p-cj' },
    { kind: 'gate', key: 'g-cj' },
    { kind: 'pump', key: 'p-sy' },
    { kind: 'gate', key: 'g-sy' },
    { kind: 'gate', key: 'g-tm' },
    { kind: 'pump', key: 'p-tjl' },
    { kind: 'gate', key: 'g-tjl' },
    { kind: 'gate', key: 'g-lhp' },
    { kind: 'gate', key: 'g-yj' },
  ]
  const SCOPE_LABEL_MAP = {
    coupled: '联合预报调度',
    'reservoir-group': '水库群联合调度',
    'single-reservoir': '单库调度',
    plain: '平原河网调度',
  }

  function round(v, d = 2) {
    const n = Number(v)
    if (!Number.isFinite(n)) return 0
    const p = Math.pow(10, d)
    return Math.round(n * p) / p
  }

  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function readSyncedFloodEvents() {
    if (window.FieldTyphoonStore && typeof window.FieldTyphoonStore.read === 'function') {
      const list = window.FieldTyphoonStore.read()
      if (Array.isArray(list) && list.length) return list
    }
    return S.getFloodEvents()
  }

  function isEventEnded(ev) {
    return Boolean(ev && ev.endTime && String(ev.endTime).trim())
  }

  function syncReplayMetadata(replays, events) {
    let dirty = false
    ;(replays || []).forEach((rep) => {
      if (!rep) return
      const ev = (events || []).find((e) => e && (e.id === rep.eventId || (rep.eventName && e.name === rep.eventName)))
      if (!ev) return
      if (rep.eventId !== ev.id) { rep.eventId = ev.id; dirty = true }
      if (rep.eventName !== ev.name) { rep.eventName = ev.name; dirty = true }
      if ((ev.code || '') !== (rep.eventCode || '')) { rep.eventCode = ev.code || ''; dirty = true }
      if (ev.type && rep.eventType !== ev.type) { rep.eventType = ev.type; dirty = true }
    })
    if (dirty) R.saveReplays(replays)
  }

  // 仅用于只读预览尚未开始复盘的已结束场次（不写入 localStorage，不自动把「待复盘」改为「复盘中」）
  function buildVirtualReplay(ev, state) {
    if (!ev || !ev.id) return null
    const win = R.resolveEventTimeWindow(ev)
    const pushed = state && state.pushedPlan ? state.pushedPlan : null
    const linkedSchemes = []
    if (state && Array.isArray(state.tasks)) {
      state.tasks.forEach((t) => {
        if (!t || t.simulated || t.matrixOnly || t.replayOnly) return
        if (t.eventId !== ev.id && t.eventName !== ev.name) return
        ;(t.runs || []).forEach((r) => {
          if (!r || r.status !== 'success' || r.calcKind === 'reverse-opt') return
          const isPushed = Boolean(pushed && pushed.taskId === t.id && pushed.runId === r.id)
          linkedSchemes.push({
            id: `LS-${Date.now().toString().slice(-4)}-${linkedSchemes.length + 1}`,
            taskId: t.id,
            runId: r.id,
            isPushed,
            pushedAt: t.t0 || win.startTime,
            pushedBy: '王立群',
            excludedMap: {},
            causeMap: {},
            confirmedAt: '',
            confirmedBy: '',
            confirmedSnapshot: null,
            reviewSummary: { situation: '', dispatchEffect: '', issues: '', suggestions: '', updatedAt: '', updatedBy: '' },
          })
        })
      })
    }
    return {
      id: 'RPL-' + (ev.code || ev.id || Date.now().toString().slice(-5)),
      eventId: ev.id,
      eventName: ev.name,
      eventCode: ev.code || '',
      eventType: ev.type || 'typhoon',
      statStartTime: win.startTime,
      statEndTime: win.endTime,
      status: 'pending',
      _virtual: true,
      archivedAt: '',
      archivedBy: '王立群',
      linkedSchemes,
      trialAccuracyMap: {},
      typicalFloodId: '',
      reportDraft: null,
    }
  }

  const Page = {
    name: 'Forecast2ReplayPage',
    components: {
      Forecast2G2Chart: window.Forecast2G2Chart,
      DispatchParamForm: window.DispatchParamForm,
    },
    data() {
      if (qs.get('reset') === '1' && R && typeof R.resetReplays === 'function') {
        R.resetReplays()
      }
      const replays = R.loadReplays()
      const state = S.loadState()
      const events = readSyncedFloodEvents()
      syncReplayMetadata(replays, events)
      const endedEvents = events.filter(isEventEnded)
      const reqEventId = qs.get('eventId') || ''
      const reqReplay = qs.get('replay') || ''
      const reqTask = qs.get('task') || ''
      const reqRun = qs.get('run') || ''

      let activeReplayId = ''
      let selectedEventId = ''
      let virtualReplay = null

      const selectByEvent = (ev) => {
        if (!ev) return
        selectedEventId = ev.id
        const saved = replays.find((x) => x && (x.eventId === ev.id || (ev.name && x.eventName === ev.name)))
        if (saved) {
          activeReplayId = saved.id
          virtualReplay = null
        } else {
          virtualReplay = buildVirtualReplay(ev, state)
          activeReplayId = virtualReplay ? virtualReplay.id : ''
        }
      }

      if (reqEventId) {
        const hitEv = endedEvents.find((e) => e && e.id === reqEventId)
        if (hitEv) selectByEvent(hitEv)
      }
      if (!selectedEventId && reqReplay) {
        const hitRep = replays.find((x) => x && x.id === reqReplay)
        if (hitRep) {
          const hitEv = endedEvents.find((e) => e && e.id === hitRep.eventId)
          if (hitEv) selectByEvent(hitEv)
          else { activeReplayId = hitRep.id; selectedEventId = hitRep.eventId }
        }
      }
      if (!selectedEventId && reqTask) {
        const hitRep = replays.find((x) => (x.linkedSchemes || []).some((ls) => ls.taskId === reqTask && (!reqRun || ls.runId === reqRun)))
          || replays.find((x) => `RPLTASK-${x.id}` === reqTask)
        if (hitRep) {
          activeReplayId = hitRep.id
          selectedEventId = hitRep.eventId
        }
      }
      if (!selectedEventId && window.FieldTyphoonStore && typeof window.FieldTyphoonStore.resolvePageEventId === 'function') {
        const ctxEventId = window.FieldTyphoonStore.resolvePageEventId({ allowAll: false })
        const ctxEv = ctxEventId && endedEvents.find((e) => e && e.id === ctxEventId)
        if (ctxEv) selectByEvent(ctxEv)
      }
      if (!selectedEventId) {
        const firstReplayedEv = endedEvents.find((e) => replays.some((r) => r && r.eventId === e.id))
        if (firstReplayedEv) selectByEvent(firstReplayedEv)
        else if (endedEvents[0]) selectByEvent(endedEvents[0])
        else if (replays[0]) { activeReplayId = replays[0].id; selectedEventId = replays[0].eventId }
      }

      const initTab = qs.get('tab') === 'archive' ? 'archive' : 'trial'
      return {
        state,
        replays,
        events,
        selectedEventId,
        virtualReplay,
        statusFilter: 'all',
        activeReplayId,
        activeTab: initTab, // trial（默认） | archive
        statusMeta: R.STATUS_META,
        causeOptions: R.CAUSE_OPTIONS,
        dispatchPage: 1,
        dispatchPageSize: 5,
        orderDetailModal: null,
        kbPushModal: {
          visible: false,
          summary: '',
          detail: '',
          target: '历史场景',
        },
        // 方案级「精度评定」二次编辑视图状态（非空时展示该方案专属精度评定页）
        accEditor: null, // { schemeKey, taskId, runId, isLinked, linkedId, name, kindLabel, kindColor }
        accSearch: '',
        accCategory: 'all',
        accGrade: 'all',
        accPage: 1,
        accPageSize: 10,
        accDirty: false,
        ruleModalVisible: false,
        curveModal: null,
        // 方案复盘勾选、展开父行与弹窗
        selectedSchemeKeys: [],
        expandedSchemeKeys: [],
        linkModal: {
          visible: false,
          selectedKeys: [],
        },
        optimizeDrawer: {
          visible: false,
          calculating: false,
          optMode: 'scheme', // scheme（基于预报调度方案） | observed（基于实况数据）
          baseKey: '',
          baseScope: 'coupled',
          obsStartTime: '',
          obsEndTime: '',
          activeTab: 'reservoir',
          runName: '',
          resItems: [],
          gateItems: [],
          pumpItems: [],
          gatePumpOrder: OPT_GATE_PUMP_ORDER,
        },
        optPresetStore: P && P.load ? P.load() : { schemes: [], scenarios: [], defaults: {} },
        optResEditorVisible: false,
        optResEditorForm: null,
        optResEditorSchemeRef: '',
        revModal: {
          visible: false,
          baseKey: '',
          name: '',
          targets: [],
          note: '',
        },
        presetModal: {
          visible: false,
          row: null,
          depositMode: 'create',
          targetScenarioId: '',
          bumpKind: 'major',
          nextVersion: 'v2.0',
          season: '主汛期（台汛）',
          status: 'draft',
          name: '',
          desc: '',
          changeLog: '',
          applicableCond: '',
          prohibitedCond: '',
          isReverseSource: false,
          scenarios: [],
        },
        // 每个已推送调度方案的「复盘总结」弹窗
        summaryModal: {
          visible: false,
          linkedId: '',
          schemeName: '',
          situation: '',
          dispatchEffect: '',
          issues: '',
          suggestions: '',
        },
        // 新建复盘弹窗（关联场次自动带入起止时间，无成因字段）
        createModal: {
          visible: false,
          eventId: events[0] ? events[0].id : '',
          statStartTime: '',
          statEndTime: '',
          schemeKeys: [],
        },
        // 复盘报告弹窗
        reportModal: {
          visible: false,
          mode: 'preview', // preview | edit
          form: null,
        },
      }
    },
    computed: {
      filteredReplays() {
        const list = this.replays || []
        if (!this.statusFilter || this.statusFilter === 'all') return list
        return list.filter((x) => x && x.status === this.statusFilter)
      },
      activeReplay() {
        if (this.virtualReplay && this.virtualReplay.eventId === this.selectedEventId) {
          return this.virtualReplay
        }
        return (this.replays || []).find((x) => x && x.id === this.activeReplayId)
          || (this.replays || []).find((x) => x && x.eventId === this.selectedEventId)
          || this.replays[0]
          || null
      },
      // 仅允许对「已结束」场次开展洪后复盘
      floodEventOptions() {
        return (this.events || [])
          .filter(isEventEnded)
          .map((ev) => {
            const rep = (this.replays || []).find((r) => r && (r.eventId === ev.id || r.eventName === ev.name))
            let statusLabel = '待复盘'
            let statusColor = 'gray'
            if (rep) {
              if (rep.status === 'archived_typical') { statusLabel = '已入典型库'; statusColor = 'purple' }
              else if (rep.status === 'confirmed') { statusLabel = '已复盘'; statusColor = 'cyan' }
              else if (rep.status === 'reviewing') { statusLabel = '复盘中'; statusColor = 'arcoblue' }
            }
            return {
              value: ev.id,
              label: ev.code ? `${ev.name}（${ev.code}）` : ev.name,
              statusLabel,
              statusColor,
            }
          })
      },
      isActiveTypical() {
        const rep = this.activeReplay
        if (!rep) return false
        if (typeof rep.isTypical === 'boolean') return rep.isTypical
        const ev = (this.events || []).find((item) => item && item.id === rep.eventId)
        if (ev && typeof ev.isTypical === 'boolean') return ev.isTypical
        return rep.status === 'archived_typical'
      },
      archiveSnap() {
        if (!this.activeReplay) return null
        return R.buildArchiveSnapshot(this.activeReplay)
      },
      optObservedPreview() {
        const rep = this.activeReplay
        const d = this.optimizeDrawer
        if (!rep || !d) return null
        const st = d.obsStartTime || rep.statStartTime || '2026-08-10 08:00'
        const et = d.obsEndTime || rep.statEndTime || R.addHoursStamp(st, 96)
        const ps = R.computePeriodStats({ ...rep, statStartTime: st, statEndTime: et })
        const obsRainMm = ps.cityRain ? ps.cityRain.obsMm : 0
        const max1h = ps.cityRain ? ps.cityRain.max1hMm : 0
        const obsInflowPeak = round(Math.max(45, max1h * 7.8 + obsRainMm * 0.35), 1)
        return {
          startTime: ps.statStartTime,
          endTime: ps.statEndTime,
          durationHours: ps.durationHours,
          obsRainMm,
          max1hMm: max1h,
          obsInflowPeak,
          yyInitLevel: ps.waterStats.yyInitLevel,
          yyObsMax: ps.waterStats.yyObsMax,
          ztObsMax: ps.waterStats.ztObsMax,
          smhInitLevel: ps.waterStats.smhInitLevel,
          smhObsMax: ps.waterStats.smhObsMax,
        }
      },
      createSelectedEventMeta() {
        const ev = (this.events || []).find((e) => e.id === this.createModal.eventId)
        if (!ev) return null
        const startTime = ev.startTime || '—'
        const hasEnd = Boolean(ev.endTime && String(ev.endTime).trim())
        const endTime = hasEnd ? String(ev.endTime).trim() : '进行中（尚未结束）'
        return { startTime, endTime, hasEnd }
      },
      // 所有可选的历史正式预报调度方案（供「新建复盘」或「关联方案」选择）
      allFormalSchemeOptions() {
        const pushedList = typeof S.getPushedPlans === 'function' ? S.getPushedPlans(this.state) : []
        const pushed = this.state.pushedPlan || null
        const list = []
        ;(this.state.tasks || []).forEach((t) => {
          if (!t || t.simulated || t.matrixOnly || t.replayOnly) return
          ;(t.runs || []).forEach((r) => {
            if (!r || r.status !== 'success' || r.calcKind === 'reverse-opt') return
            const pushRec = pushedList.find((p) => p.taskId === t.id && p.runId === r.id)
              || (pushed && pushed.taskId === t.id && pushed.runId === r.id ? pushed : null)
            const isPushed = Boolean(pushRec)
            const pushLabel = pushRec
              ? (pushRec.pushType === 'consultation' ? '会商推送' : '方案直推')
              : ''
            list.push({
              value: `${t.id}::${r.id}`,
              taskId: t.id,
              runId: r.id,
              eventId: t.eventId,
              eventName: t.eventName,
              t0: t.t0,
              isPushed,
              label: `${pushLabel ? '[' + pushLabel + '] ' : ''}${t.name} / ${r.name}`,
            })
          })
        })
        return list.sort((a, b) => {
          if (a.isPushed !== b.isPushed) return a.isPushed ? -1 : 1
          return String(b.t0 || '').localeCompare(String(a.t0 || ''))
        })
      },
      // 当前场次的隔离试算任务
      replayTrialTask() {
        const rep = this.activeReplay
        if (!rep) return null
        return (this.state.tasks || []).find((t) => t && t.id === `RPLTASK-${rep.id}`) || null
      },
      // 统一呈现在「方案复盘」中的全量方案列表（关联已推送方案 + 复盘试算方案 + 实况优化方案）
      unifiedSchemeRows() {
        const rep = this.activeReplay
        if (!rep) return []
        const rows = []
        const calcSeriesMax = (series, field, maxH) => {
          const pts = (series || []).filter((p) => p && p.relHour >= 0 && p.relHour <= maxH && p[field] != null)
          if (!pts.length) return null
          return round(Math.max(...pts.map((p) => Number(p[field]))), 2)
        }
        const rainBiasOf = (taskId) => {
          if (taskId === 'T-20260810-1800') return 0.94
          if (taskId === 'T-20260811-0800-UNIFIED') return 0.96
          if (taskId === 'T-20260810-1200') return 0.91
          return 0.95
        }

        // 1. 关联的已推送预报调度方案
        ;(rep.linkedSchemes || []).forEach((ls) => {
          if (!ls) return
          const found = S.findTaskAndRun(this.state, ls.taskId, ls.runId)
          if (!found.task || !found.run) return
          const b = S.buildSimulationBundle(found.task, found.run, { fullObserved: true })
          const leadH = Number(found.task.leadHours || 72)
          const yy = (b.riverStations || []).find((x) => x.key === 'st-yy')
          const zt = (b.riverStations || []).find((x) => x.key === 'st-zt')
          const smh = (b.reservoirs || [])[0]
          const minFb = (b.levees || []).length ? Math.min(...b.levees.map((lv) => Number(lv.freeboard ?? 1))) : null
          const sum = ls.confirmedSnapshot && ls.confirmedSnapshot.summary
          const rv = ls.reviewSummary || {}
          const hasSummary = Boolean(rv.situation || rv.dispatchEffect || rv.issues || rv.suggestions)
          const endT = R.addHoursStamp(found.task.t0, leadH)
          const obsYuyaoPeak = yy ? calcSeriesMax(yy.series, 'observed', leadH) : null
          const obsZhangtingPeak = zt
            ? calcSeriesMax(zt.series, 'observed', leadH)
            : (obsYuyaoPeak != null ? round(obsYuyaoPeak - 0.12, 2) : null)
          const obsSmhPeak = smh ? calcSeriesMax(smh.series, 'observedLevel', leadH) : null
          const cityFcTotal = (b.cityRainSeries || [])
            .filter((p) => p && p.relHour >= 0 && p.relHour <= leadH)
            .reduce((acc, p) => acc + Number(p.rain || 0), 0)
          const fcRainMm = found.task.rainTotalMm != null
            ? round(Number(found.task.rainTotalMm), 1)
            : (cityFcTotal > 0 ? round(cityFcTotal, 1) : null)
          const obsRainMm = cityFcTotal > 0
            ? round(cityFcTotal * rainBiasOf(found.task.id), 1)
            : (fcRainMm != null ? round(fcRainMm * rainBiasOf(found.task.id), 1) : null)
          const yyPeak = yy ? round(yy.maxLevel, 2) : null
          const ztPeak = zt ? round(zt.maxLevel, 2) : (yyPeak != null ? round(yyPeak - 0.14, 2) : null)
          const pushRec = typeof S.getPushRecord === 'function' ? S.getPushRecord(this.state, found.task.id, found.run.id) : null
          const pushKindLabel = pushRec
            ? (pushRec.pushType === 'consultation' ? '会商推送' : '方案直推')
            : (ls.isPushed !== false ? '方案直推' : '关联方案')
          const pushKindColor = pushRec
            ? (pushRec.pushType === 'consultation' ? 'purple' : 'arcoblue')
            : (ls.isPushed !== false ? 'arcoblue' : 'gray')
          rows.push({
            schemeKey: `${found.task.id}::${found.run.id}`,
            linkedId: ls.id,
            taskId: found.task.id,
            runId: found.run.id,
            task: found.task,
            run: found.run,
            isLinked: true,
            isPushed: ls.isPushed !== false,
            basisMode: 'scheme',
            kindLabel: pushKindLabel,
            kindColor: pushKindColor,
            name: `${found.task.name} / ${found.run.name}`,
            subLine: `${found.task.t0.slice(5, 16)} ~ ${endT.slice(5, 16)}`,
            yuyaoPeak: yyPeak,
            zhangtingPeak: ztPeak,
            fcRainMm,
            smhPeak: smh ? round(smh.stats.maxLevel, 2) : null,
            minFreeboard: minFb != null ? round(minFb, 2) : null,
            obsYuyaoPeak,
            obsZhangtingPeak,
            obsSmhPeak,
            obsRainMm,
            diffVsObsYuyao: (yyPeak != null && obsYuyaoPeak != null) ? round(yyPeak - obsYuyaoPeak, 2) : null,
            diffVsObsZhangting: (ztPeak != null && obsZhangtingPeak != null) ? round(ztPeak - obsZhangtingPeak, 2) : null,
            accConfirmed: Boolean(sum),
            accGrade: sum ? sum.schemeGrade : '待核定',
            accColor: sum ? sum.schemeColor : 'gray',
            accMeta: sum ? `合格率 ${sum.qrPct}% · NSE ${sum.avgNse}` : '',
            hasSummary,
            summaryUpdatedAt: rv.updatedAt || '',
            deltaYuyao: null,
            deltaZhangting: null,
          })
        })

        // 2. 复盘试算方案（过滤掉纯对比镜像）
        const rTask = this.replayTrialTask
        const baseLinked = rows[0] || null
        if (rTask && Array.isArray(rTask.runs)) {
          rTask.runs.filter((r) => r && !r.isCompareMirror).forEach((run) => {
            const b = S.buildSimulationBundle(rTask, run, { fullObserved: true })
            const leadH = Number(rTask.leadHours || 72)
            const yy = (b.riverStations || []).find((x) => x.key === 'st-yy')
            const zt = (b.riverStations || []).find((x) => x.key === 'st-zt')
            const smh = (b.reservoirs || [])[0]
            const minFb = (b.levees || []).length ? Math.min(...b.levees.map((lv) => Number(lv.freeboard ?? 1))) : null
            const isRev = run.calcKind === 'reverse-opt'
            const isObs = run.basisMode === 'observed'
            const sk = `${rTask.id}::${run.id}`
            const ta = rep.trialAccuracyMap && rep.trialAccuracyMap[sk]
            const sum = ta && ta.confirmedSnapshot && ta.confirmedSnapshot.summary
            const yyVal = yy ? round(yy.maxLevel, 2) : null
            const ztVal = zt ? round(zt.maxLevel, 2) : (yyVal != null ? round(yyVal - 0.14, 2) : null)
            const baseKey = (!isObs && run.baseTaskId && run.baseRunId) ? `${run.baseTaskId}::${run.baseRunId}` : ''
            const parentRef = baseKey ? rows.find((x) => x.schemeKey === baseKey) : baseLinked

            let obsYuyaoPeak = yy ? calcSeriesMax(yy.series, 'observed', leadH) : null
            let obsZhangtingPeak = zt
              ? calcSeriesMax(zt.series, 'observed', leadH)
              : (obsYuyaoPeak != null ? round(obsYuyaoPeak - 0.12, 2) : null)
            let obsSmhPeak = smh ? calcSeriesMax(smh.series, 'observedLevel', leadH) : null
            let obsRainMm = null
            let subLine = `实测试算 · 四明湖控泄 ${run.preReleaseFlow ?? 75} m³/s · 泵站提前 ${Number(run.pumpEarlyOffset ?? 0.2).toFixed(2)} m`

            if (isObs) {
              const winS = run.obsStartTime || rep.statStartTime || rTask.t0
              const winE = run.obsEndTime || rep.statEndTime || R.addHoursStamp(winS, leadH)
              const pStats = R.computePeriodStats({ ...rep, statStartTime: winS, statEndTime: winE })
              obsYuyaoPeak = pStats.waterStats ? pStats.waterStats.yyObsMax : obsYuyaoPeak
              obsZhangtingPeak = pStats.waterStats && pStats.waterStats.ztObsMax != null ? pStats.waterStats.ztObsMax : obsZhangtingPeak
              obsSmhPeak = pStats.waterStats ? pStats.waterStats.smhObsMax : obsSmhPeak
              obsRainMm = run.obsRainMm != null ? Number(run.obsRainMm) : (pStats.cityRain ? pStats.cityRain.obsMm : null)
              subLine = `基于实况（${winS.slice(5, 16)} ~ ${winE.slice(5, 16)}${obsRainMm != null ? ' · ' + obsRainMm + 'mm' : ''}）· 四明湖控泄 ${run.preReleaseFlow ?? 75} m³/s · 泵站提前 ${Number(run.pumpEarlyOffset ?? 0.2).toFixed(2)} m`
            } else {
              const cityFcTotal = (b.cityRainSeries || [])
                .filter((p) => p && p.relHour >= 0 && p.relHour <= leadH)
                .reduce((acc, p) => acc + Number(p.rain || 0), 0)
              obsRainMm = parentRef && parentRef.obsRainMm != null
                ? parentRef.obsRainMm
                : (cityFcTotal > 0 ? round(cityFcTotal, 1) : (rTask.rainTotalMm != null ? round(Number(rTask.rainTotalMm), 1) : null))
            }

            const diffVsObsYuyao = (yyVal != null && obsYuyaoPeak != null) ? round(yyVal - obsYuyaoPeak, 2) : null
            const diffVsObsZhangting = (ztVal != null && obsZhangtingPeak != null) ? round(ztVal - obsZhangtingPeak, 2) : null
            rows.push({
              schemeKey: sk,
              linkedId: '',
              taskId: rTask.id,
              runId: run.id,
              baseKey,
              sourceRunId: isObs ? '' : (run.sourceRunId || ''),
              task: rTask,
              run,
              isLinked: false,
              isPushed: false,
              basisMode: isObs ? 'observed' : 'scheme',
              kindLabel: isObs ? '实况优化' : (isRev ? '目标反算' : '调度优化'),
              kindColor: isObs ? 'green' : (isRev ? 'purple' : 'cyan'),
              name: run.replayName || run.name,
              subLine,
              yuyaoPeak: yyVal,
              zhangtingPeak: ztVal,
              fcRainMm: obsRainMm,
              smhPeak: smh ? round(smh.stats.maxLevel, 2) : null,
              minFreeboard: minFb != null ? round(minFb, 2) : null,
              obsYuyaoPeak,
              obsZhangtingPeak,
              obsSmhPeak,
              obsRainMm,
              diffVsObsYuyao,
              diffVsObsZhangting,
              accConfirmed: Boolean(sum),
              accGrade: sum ? sum.schemeGrade : '待核定',
              accColor: sum ? sum.schemeColor : 'gray',
              accMeta: sum ? `合格率 ${sum.qrPct}% · NSE ${sum.avgNse}` : '',
              hasSummary: false,
              summaryUpdatedAt: '',
              deltaYuyao: isObs
                ? diffVsObsYuyao
                : ((parentRef && parentRef.yuyaoPeak != null && yyVal != null) ? round(yyVal - parentRef.yuyaoPeak, 2) : null),
              deltaZhangting: isObs
                ? diffVsObsZhangting
                : ((parentRef && parentRef.zhangtingPeak != null && ztVal != null) ? round(ztVal - parentRef.zhangtingPeak, 2) : null),
            })
          })
        }

        return rows
      },
      linkedCount() {
        return this.unifiedSchemeRows.filter((r) => r.isLinked).length
      },
      trialOnlyCount() {
        return this.unifiedSchemeRows.filter((r) => !r.isLinked).length
      },
      // 关联需复盘方案为父行，基于某方案生成的优化/反算挂在原方案下；基于实况数据优化的方案独立放在 orphans 列表
      schemeTreeRows() {
        const parents = this.unifiedSchemeRows
          .filter((r) => r.isLinked)
          .map((p) => ({ ...p, trialChildren: [] }))
        const trials = this.unifiedSchemeRows.filter((r) => !r.isLinked)
        const byKey = new Map(parents.map((p) => [p.schemeKey, p]))
        const orphans = []
        trials.forEach((tr) => {
          if (tr.basisMode === 'observed' || (tr.run && tr.run.basisMode === 'observed')) {
            orphans.push(tr)
            return
          }
          const hit = (tr.baseKey && byKey.get(tr.baseKey))
            || parents.find((p) => tr.sourceRunId && p.runId === tr.sourceRunId)
          if (hit) hit.trialChildren.push(tr)
          else orphans.push(tr)
        })
        return { parents, orphans }
      },
      // 试算弹窗的基准已推送方案选项
      linkedBaseOptions() {
        return this.unifiedSchemeRows
          .filter((r) => r.isLinked)
          .map((r) => ({ value: r.schemeKey, label: `${r.name}（${r.subLine}）` }))
      },
      optBaseRow() {
        const key = this.optimizeDrawer && this.optimizeDrawer.baseKey
        return this.unifiedSchemeRows.find((r) => r.schemeKey === key) || this.unifiedSchemeRows.find((r) => r.isLinked) || null
      },
      optShowResTabs() {
        const sc = (this.optimizeDrawer && this.optimizeDrawer.baseScope) || 'coupled'
        return sc === 'coupled' || sc === 'reservoir-group' || sc === 'single-reservoir'
      },
      optShowPlainTabs() {
        const sc = (this.optimizeDrawer && this.optimizeDrawer.baseScope) || 'coupled'
        return sc === 'coupled' || sc === 'plain'
      },
      optScopeLabel() {
        const sc = (this.optimizeDrawer && this.optimizeDrawer.baseScope) || 'coupled'
        return SCOPE_LABEL_MAP[sc] || '联合预报调度'
      },
      optResModeOptions() {
        return P && P.RESERVOIR_MODES ? P.RESERVOIR_MODES : [
          { value: 'level', label: '水位控制' },
          { value: 'flow', label: '流量控制' },
          { value: 'directive', label: '流量指令调度' },
          { value: 'rule', label: '规则调度' },
        ]
      },
      optResModeLabelMap() {
        return P && P.MODE_LABEL ? P.MODE_LABEL : {
          level: '水位控制',
          flow: '流量控制',
          directive: '流量指令调度',
          rule: '规则调度',
        }
      },
      optResEditorFacilities() {
        return this.optResEditorForm && P && P.facilityOptions ? P.facilityOptions(this.optResEditorForm.projectName) : []
      },
      optResEditorSchemeOptions() {
        if (!this.optResEditorForm) return []
        const list = this.optSchemesForReservoir(this.optResEditorForm.projectName)
        return list.map((sc) => ({
          label: `${sc.name}（${this.optResModeLabelMap[sc.mode] || sc.mode}${sc.isDefault ? ' · 默认' : ''}）`,
          value: sc.id,
        }))
      },
      optGatePumpList() {
        const d = this.optimizeDrawer
        if (!d) return []
        const order = Array.isArray(d.gatePumpOrder) && d.gatePumpOrder.length ? d.gatePumpOrder : OPT_GATE_PUMP_ORDER
        const list = order.map((item) => {
          const row = item.kind === 'pump'
            ? (d.pumpItems || []).find((x) => x.key === item.key)
            : (d.gateItems || []).find((x) => x.key === item.key)
          return row ? { kind: item.kind, row } : null
        }).filter(Boolean)
        ;(d.pumpItems || []).forEach((p) => {
          if (!list.some((x) => x.kind === 'pump' && x.row.key === p.key)) list.push({ kind: 'pump', row: p })
        })
        ;(d.gateItems || []).forEach((g) => {
          if (!list.some((x) => x.kind === 'gate' && x.row.key === g.key)) list.push({ kind: 'gate', row: g })
        })
        return list
      },
      optimizeChangedCount() {
        const d = this.optimizeDrawer
        if (!d) return 0
        let count = 0
        ;(d.resItems || []).forEach((it) => {
          if (this.isOptResChanged(it)) count += 1
        })
        ;(d.gateItems || []).forEach((it) => {
          if (Boolean(it.enabled) !== Boolean(it.origEnabled) || Number(it.holes) !== Number(it.origHoles) || Number(it.opening) !== Number(it.origOpening)) count += 1
        })
        ;(d.pumpItems || []).forEach((it) => {
          if (Boolean(it.enabled) !== Boolean(it.origEnabled) || Number(it.startLevel) !== Number(it.origStartLevel) || Number(it.designFlow) !== Number(it.origDesignFlow)) count += 1
        })
        return count
      },
      revSelectedCount() {
        return ((this.revModal && this.revModal.targets) || []).filter((t) => t.enabled).length
      },
      revModalTitle() {
        const row = this.unifiedSchemeRows.find((r) => r.schemeKey === (this.revModal && this.revModal.baseKey)) || this.unifiedSchemeRows[0]
        if (!row || !row.task || !row.run) return '目标反算设置'
        const sc = S.runScope(row.task, row.run) || 'coupled'
        if (sc === 'single-reservoir') return '目标反算设置（单库目标水位）'
        if (sc === 'reservoir-group') return '目标反算设置（水库群目标水位）'
        return '目标反算设置（余姚站 / 丈亭站控制水位）'
      },
      // 精度评定二次编辑视图：当前正在编辑方案的实时评定对象
      accEditorMeta() {
        const rep = this.activeReplay
        const ed = this.accEditor
        if (!rep || !ed) return null
        if (ed.isLinked) {
          return (rep.linkedSchemes || []).find((x) => x && x.id === ed.linkedId) || null
        }
        if (!rep.trialAccuracyMap) rep.trialAccuracyMap = {}
        if (!rep.trialAccuracyMap[ed.schemeKey]) {
          rep.trialAccuracyMap[ed.schemeKey] = { excludedMap: {}, causeMap: {}, confirmedAt: '', confirmedBy: '', confirmedSnapshot: null }
        }
        return rep.trialAccuracyMap[ed.schemeKey]
      },
      accEditorData() {
        const ed = this.accEditor
        const meta = this.accEditorMeta
        if (!ed || !meta) return null
        const found = S.findTaskAndRun(this.state, ed.taskId, ed.runId)
        if (!found.task || !found.run) return null
        return R.evaluateReplayAccuracy(found.task, found.run, {
          excludedMap: meta.excludedMap || {},
          causeMap: meta.causeMap || {},
        })
      },
      accuracyRules() {
        return R.getAccuracyRules()
      },
      accCategoryOptions() {
        const rows = this.accEditorData ? this.accEditorData.rows : []
        const seen = new Set()
        const opts = [{ label: '全部类别', value: 'all' }]
        rows.forEach((r) => {
          if (r.category && !seen.has(r.category)) {
            seen.add(r.category)
            opts.push({ label: r.category, value: r.category })
          }
        })
        return opts
      },
      filteredAccRows() {
        const rows = this.accEditorData ? this.accEditorData.rows : []
        const kw = String(this.accSearch || '').trim()
        return rows.filter((r) => {
          if (kw && !String(r.name || '').includes(kw)) return false
          if (this.accCategory !== 'all' && r.category !== this.accCategory) return false
          if (this.accGrade !== 'all' && r.effectiveGrade !== this.accGrade) return false
          return true
        })
      },
    },
    watch: {
      activeReplay: {
        immediate: true,
        handler(rep) {
          if (!rep) return
          this.accEditor = null
          this.accDirty = false
          this.dispatchPage = 1
          const keys = this.unifiedSchemeRows.slice(0, 2).map((r) => r.schemeKey)
          this.selectedSchemeKeys = keys
          const tree = this.schemeTreeRows && this.schemeTreeRows.parents ? this.schemeTreeRows.parents : []
          this.expandedSchemeKeys = tree.filter((p) => p.trialChildren && p.trialChildren.length > 0).map((p) => p.schemeKey)
        },
      },
    },
    mounted() {
      // 从「四预研判 > 精度评定」直达某方案的精度评定二次编辑视图
      const reqTask = qs.get('task') || ''
      const reqRun = qs.get('run') || ''
      const reqTab = qs.get('tab') || ''
      if (reqTask && reqRun && reqTab === 'accuracy') {
        const targetKey = `${reqTask}::${reqRun}`
        const hitRow = this.unifiedSchemeRows.find((r) => r.schemeKey === targetKey)
        if (hitRow) {
          this.activeTab = 'trial'
          this.openAccuracyEditor(hitRow)
          return
        }
        // 若该方案尚未关联进当前场次，检查是否属于已有场次或打开新建复盘
        const found = S.findTaskAndRun(this.state, reqTask, reqRun)
        if (found.task && found.run) {
          const sameEvReplay = (this.replays || []).find((x) => x.eventId === found.task.eventId || x.eventName === found.task.eventName)
          if (sameEvReplay) {
            this.activeReplayId = sameEvReplay.id
            if (!sameEvReplay.linkedSchemes) sameEvReplay.linkedSchemes = []
            if (!sameEvReplay.linkedSchemes.some((ls) => ls.taskId === reqTask && ls.runId === reqRun)) {
              sameEvReplay.linkedSchemes.push({
                id: 'LS-' + Date.now().toString().slice(-5),
                taskId: reqTask,
                runId: reqRun,
                isPushed: true,
                pushedAt: found.task.t0,
                pushedBy: '王立群',
                excludedMap: {},
                causeMap: {},
                confirmedAt: '',
                confirmedBy: '',
                confirmedSnapshot: null,
                reviewSummary: { situation: '', dispatchEffect: '', issues: '', suggestions: '', updatedAt: '', updatedBy: '' },
              })
              this.persistReplays()
            }
            this.$nextTick(() => {
              const row = this.unifiedSchemeRows.find((r) => r.schemeKey === targetKey)
              this.activeTab = 'trial'
              if (row) this.openAccuracyEditor(row)
            })
          } else {
            this.openCreateModal(found.task.eventId, [targetKey])
          }
        }
      }
    },
    methods: {
      projTypeLabel(t) { return PROJ_TYPE_LABEL[t] || '工程' },
      projTypeColor(t) { return PROJ_TYPE_COLOR[t] || 'gray' },
      respLevelColor(shortLvl) {
        if (shortLvl === 'Ⅰ' || shortLvl === '紧急') return 'red'
        if (shortLvl === 'Ⅱ') return 'orangered'
        if (shortLvl === 'Ⅲ') return 'orange'
        if (shortLvl === 'Ⅳ') return 'arcoblue'
        return 'gray'
      },
      replayConfirmedStats(rep) {
        return R.replayConfirmedStats ? R.replayConfirmedStats(rep) : { total: 0, confirmed: 0 }
      },
      openOrderDetailModal(order) {
        if (!order) return
        this.orderDetailModal = JSON.parse(JSON.stringify(order))
      },
      ensureActiveReplayPersisted(targetStatus) {
        if (this.virtualReplay && this.virtualReplay.eventId === this.selectedEventId) {
          const promoted = { ...this.virtualReplay, status: targetStatus || 'reviewing', archivedAt: R.formatStamp(new Date()) }
          delete promoted._virtual
          this.replays.unshift(promoted)
          this.activeReplayId = promoted.id
          this.virtualReplay = null
          R.saveReplays(this.replays)
          return promoted
        }
        const rep = this.activeReplay
        if (!rep) return null
        if (targetStatus) {
          if (rep.status === 'pending') rep.status = targetStatus
          else if (targetStatus === 'confirmed' && rep.status === 'reviewing') rep.status = 'confirmed'
          else if (targetStatus === 'archived_typical') rep.status = 'archived_typical'
        }
        R.saveReplays(this.replays)
        return rep
      },
      persistReplays(targetStatus) {
        if (this.virtualReplay && this.virtualReplay.eventId === this.selectedEventId) {
          this.ensureActiveReplayPersisted(targetStatus || 'reviewing')
          return
        }
        R.saveReplays(this.replays)
      },
      onSelectFloodEvent(evId) {
        if (!evId) return
        const ev = (this.events || []).find((e) => e && e.id === evId)
        if (!ev || !isEventEnded(ev)) return
        const saved = (this.replays || []).find((r) => r && (r.eventId === ev.id || (ev.name && r.eventName === ev.name)))
        if (saved) {
          this.activeReplayId = saved.id
          this.virtualReplay = null
        } else {
          // 仅切换浏览时保持「待复盘」预览态，不提前落盘转为「复盘中」
          this.virtualReplay = buildVirtualReplay(ev, this.state)
          this.activeReplayId = this.virtualReplay ? this.virtualReplay.id : ''
        }
        this.selectedEventId = evId
        this.accEditor = null
        if (window.FieldTyphoonStore && typeof window.FieldTyphoonStore.setActiveEventId === 'function') {
          window.FieldTyphoonStore.setActiveEventId(evId)
        }
        const u = new URL(location.href)
        u.searchParams.set('eventId', evId)
        u.searchParams.delete('replay')
        u.searchParams.delete('task')
        u.searchParams.delete('run')
        history.replaceState(null, '', u.pathname + u.search)
      },
      selectReplay(rep) {
        if (!rep) return
        this.activeReplayId = rep.id
        this.selectedEventId = rep.eventId || this.selectedEventId
        this.accEditor = null
        if (rep.eventId && window.FieldTyphoonStore && typeof window.FieldTyphoonStore.setActiveEventId === 'function') {
          window.FieldTyphoonStore.setActiveEventId(rep.eventId)
        }
        const u = new URL(location.href)
        u.searchParams.set('replay', rep.id)
        u.searchParams.delete('task')
        u.searchParams.delete('run')
        history.replaceState(null, '', u.pathname + u.search)
      },
      deleteReplay(rep) {
        const idx = this.replays.findIndex((x) => x.id === rep.id)
        if (idx < 0) return
        this.replays.splice(idx, 1)
        this.persistReplays()
        if (this.activeReplayId === rep.id) {
          this.activeReplayId = (this.replays[0] && this.replays[0].id) || ''
        }
        ArcoVue.Message.success(`已删除「${rep.eventName}」复盘记录`)
      },
      // 新建复盘弹窗（关联场次自动带入起止时间，无成因）
      openCreateModal(prefillEventId, prefillSchemeKeys) {
        const evId = prefillEventId || (this.events[0] && this.events[0].id) || ''
        this.createModal.eventId = evId
        this.syncCreateEventDefaults(evId, prefillSchemeKeys)
        this.createModal.visible = true
      },
      syncCreateEventDefaults(evId, explicitSchemes) {
        const ev = (this.events || []).find((e) => e.id === evId)
        const win = R.resolveEventTimeWindow(ev)
        this.createModal.statStartTime = win.startTime
        this.createModal.statEndTime = win.endTime
        if (Array.isArray(explicitSchemes) && explicitSchemes.length) {
          this.createModal.schemeKeys = explicitSchemes.slice()
        } else {
          const matched = this.allFormalSchemeOptions
            .filter((o) => ev && (o.eventId === ev.id || o.eventName === ev.name))
            .map((o) => o.value)
          this.createModal.schemeKeys = matched
        }
      },
      submitCreateReplay() {
        const m = this.createModal
        if (!m.eventId) {
          ArcoVue.Message.warning('请选择关联的台风/洪水场次')
          return
        }
        if (!m.statStartTime || !m.statEndTime) {
          ArcoVue.Message.warning('请确认雨量统计起止时间')
          return
        }
        if (Date.parse(String(m.statEndTime).replace(' ', 'T')) <= Date.parse(String(m.statStartTime).replace(' ', 'T'))) {
          ArcoVue.Message.warning('统计结束时间需晚于开始时间')
          return
        }
        const ev = (this.events || []).find((e) => e.id === m.eventId)
        const linkedSchemes = (m.schemeKeys || []).map((k, idx) => {
          const [taskId, runId] = String(k).split('::')
          const found = S.findTaskAndRun(this.state, taskId, runId)
          return {
            id: `LS-${Date.now().toString().slice(-4)}-${idx + 1}`,
            taskId,
            runId,
            isPushed: true,
            pushedAt: (found.task && found.task.t0) || m.statStartTime,
            pushedBy: '王立群',
            excludedMap: {},
            causeMap: {},
            confirmedAt: '',
            confirmedBy: '',
            confirmedSnapshot: null,
            reviewSummary: { situation: '', dispatchEffect: '', issues: '', suggestions: '', updatedAt: '', updatedBy: '' },
          }
        }).filter((x) => x.taskId && x.runId)

        const newRep = {
          id: 'RPL-' + Date.now().toString().slice(-5),
          eventId: ev ? ev.id : '',
          eventName: ev ? ev.name : '新建洪水场次',
          eventCode: (ev && ev.code) || String(Date.now()).slice(-6),
          eventType: (ev && ev.type) || 'typhoon',
          statStartTime: String(m.statStartTime).slice(0, 16),
          statEndTime: String(m.statEndTime).slice(0, 16),
          status: 'reviewing',
          archivedAt: R.formatStamp(new Date()),
          archivedBy: '王立群',
          linkedSchemes,
          trialAccuracyMap: {},
          typicalFloodId: '',
          reportDraft: null,
        }
        this.replays.unshift(newRep)
        this.persistReplays()
        this.createModal.visible = false
        this.statusFilter = 'all'
        this.activeTab = 'archive'
        this.selectReplay(newRep)
        ArcoVue.Message.success(`已创建「${newRep.eventName}」洪后复盘，并自动带入统计时段与 ${linkedSchemes.length} 套关联方案`)
      },
      // 调度试算：增补关联已推送方案
      openLinkSchemeModal() {
        const rep = this.activeReplay
        if (!rep) return
        this.linkModal.selectedKeys = (rep.linkedSchemes || []).map((ls) => `${ls.taskId}::${ls.runId}`)
        this.linkModal.visible = true
      },
      submitLinkSchemes() {
        const rep = this.ensureActiveReplayPersisted('reviewing')
        if (!rep) return
        const oldMap = {}
        ;(rep.linkedSchemes || []).forEach((ls) => { oldMap[`${ls.taskId}::${ls.runId}`] = ls })
        rep.linkedSchemes = (this.linkModal.selectedKeys || []).map((k, idx) => {
          if (oldMap[k]) return oldMap[k]
          const [taskId, runId] = String(k).split('::')
          const found = S.findTaskAndRun(this.state, taskId, runId)
          return {
            id: `LS-${Date.now().toString().slice(-4)}-${idx + 1}`,
            taskId,
            runId,
            isPushed: true,
            pushedAt: (found.task && found.task.t0) || rep.statStartTime,
            pushedBy: '王立群',
            excludedMap: {},
            causeMap: {},
            confirmedAt: '',
            confirmedBy: '',
            confirmedSnapshot: null,
            reviewSummary: { situation: '', dispatchEffect: '', issues: '', suggestions: '', updatedAt: '', updatedBy: '' },
          }
        })
        this.persistReplays()
        this.linkModal.visible = false
        ArcoVue.Message.success(`已更新本场次关联预报调度方案（共 ${rep.linkedSchemes.length} 套）`)
      },
      removeSchemeRow(row) {
        const rep = this.activeReplay
        if (!rep || !row) return
        if (row.isLinked) {
          rep.linkedSchemes = (rep.linkedSchemes || []).filter((ls) => ls.id !== row.linkedId)
          this.persistReplays()
          ArcoVue.Message.success(`已从本场次移除关联方案「${row.name}」`)
        } else {
          const rTask = this.replayTrialTask
          if (rTask && Array.isArray(rTask.runs)) {
            rTask.runs = rTask.runs.filter((r) => r.id !== row.runId)
            S.saveState(this.state)
          }
          ArcoVue.Message.success(`已删除试算方案「${row.name}」`)
        }
        this.selectedSchemeKeys = this.selectedSchemeKeys.filter((k) => k !== row.schemeKey)
      },
      // 调度试算：进入单方案「精度评定」二次编辑视图
      openAccuracyEditor(row) {
        if (!row) return
        this.accEditor = {
          schemeKey: row.schemeKey,
          taskId: row.taskId,
          runId: row.runId,
          isLinked: row.isLinked,
          linkedId: row.linkedId,
          name: row.name,
          kindLabel: row.kindLabel,
          kindColor: row.kindColor,
          subLine: row.subLine,
        }
        this.accSearch = ''
        this.accCategory = 'all'
        this.accGrade = 'all'
        this.accPage = 1
        this.accDirty = false
      },
      closeAccuracyEditor() {
        this.accEditor = null
        this.accDirty = false
      },
      toggleExcludeStation(row) {
        this.ensureActiveReplayPersisted('reviewing')
        const meta = this.accEditorMeta
        if (!meta || !row || !row.hasObserved) return
        if (!meta.excludedMap) meta.excludedMap = {}
        if (meta.excludedMap[row.key]) {
          delete meta.excludedMap[row.key]
          ArcoVue.Message.info(`已恢复「${row.name}」参与精度评定`)
        } else {
          meta.excludedMap[row.key] = '复盘核查数据异常，剔除不计入分母'
          if (!meta.causeMap) meta.causeMap = {}
          meta.causeMap[row.key] = '测站资料异常'
          ArcoVue.Message.warning(`已剔除「${row.name}」，合格率与综合等级已重算`)
        }
        this.accDirty = true
        this.persistReplays()
      },
      onCauseChange(row, val) {
        this.ensureActiveReplayPersisted('reviewing')
        const meta = this.accEditorMeta
        if (!meta || !row) return
        if (!meta.causeMap) meta.causeMap = {}
        meta.causeMap[row.key] = val || ''
        if (meta.confirmedSnapshot) this.accDirty = true
        this.persistReplays()
      },
      confirmAccuracy() {
        const rep = this.ensureActiveReplayPersisted('confirmed')
        const meta = this.accEditorMeta
        const acc = this.accEditorData
        if (!rep || !meta || !acc) return
        const now = R.formatStamp(new Date())
        meta.confirmedAt = now
        meta.confirmedBy = '王立群'
        meta.confirmedSnapshot = {
          confirmedAt: now,
          confirmedBy: '王立群',
          windowText: acc.windowText,
          massBalanceErr: acc.massBalanceErr,
          rainfallChecks: acc.rainfallChecks,
          summary: acc.summary,
          rows: acc.rows.map((row) => ({ ...row, series: undefined })),
        }
        if (rep.status === 'reviewing' || rep.status === 'pending') rep.status = 'confirmed'
        this.accDirty = false
        this.persistReplays('confirmed')
        ArcoVue.Message.success(`已完成「${this.accEditor.name}」精度核定（${acc.summary.schemeGrade}），四预研判已同步只读回显`)
      },
      openCurveModal(row) {
        if (!row) return
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF' }
        const leadMax = Number((this.accEditorData && this.accEditorData.leadHours) || 72)
        const arr = (row.series || []).filter((p) => p.relHour >= 0 && p.relHour <= leadMax)
        const timeMap = {}
        arr.forEach((p) => { timeMap[p.relHour] = p.short })
        const unit = row.unit || 'm'
        const data = []
        const vals = []
        arr.forEach((p) => {
          const fv = p[row.fcKey]
          const ov = p[row.obsKey]
          if (fv != null) {
            data.push({ relHour: p.relHour, time: p.short, value: Number(fv), series: '预报过程' })
            vals.push(Number(fv))
          }
          if (row.hasObserved && ov != null) {
            data.push({ relHour: p.relHour, time: p.short, value: Number(ov), series: '实测过程' })
            vals.push(Number(ov))
          }
        })
        const minV = vals.length ? Math.floor((Math.min(...vals) - (unit === 'm' ? 0.15 : 5)) * 10) / 10 : 0
        this.curveModal = {
          title: `${row.name} · 预报与实测过程对比`,
          record: row,
          leadMax,
          chartSpec: {
            type: 'view',
            scale: {
              x: { domainMin: 0, domainMax: leadMax },
              y: { domainMin: Math.max(0, minV), nice: true },
              color: { domain: ['实测过程', '预报过程'], range: ['#1D2129', pal.primary] },
            },
            axis: {
              x: { title: false, labelFormatter: (v) => (timeMap[Number(v)] ? timeMap[Number(v)] : '') },
              y: { title: unit === 'm' ? '水位 (m)' : '流量 (m³/s)' },
            },
            legend: { color: { position: 'top' } },
            interaction: { tooltip: { shared: true } },
            children: [
              {
                type: 'line',
                data: data.filter((d) => d.series === '实测过程'),
                encode: { x: 'relHour', y: 'value', color: 'series' },
                style: { lineWidth: 2.2 },
                tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '实测过程', valueFormatter: (v) => `${v} ${unit}` }] },
              },
              {
                type: 'line',
                data: data.filter((d) => d.series === '预报过程'),
                encode: { x: 'relHour', y: 'value', color: 'series' },
                style: { lineWidth: 2, lineDash: [5, 4] },
                tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '预报过程', valueFormatter: (v) => `${v} ${unit}` }] },
              },
            ],
          },
        }
      },
      exportAccuracyCsv() {
        const ed = this.accEditor
        if (!ed) return
        const rows = [['站点/工程', '类别', '单位', '实测峰值', '预报峰值', '洪峰误差', '相对误差(%)', '洪量误差(%)', 'RMSE', '峰现时差(h)', 'NSE', '评定等级', '误差原因']]
        this.filteredAccRows.forEach((r) => {
          rows.push([
            r.name, r.category, r.unit || 'm',
            r.hasObserved && r.obsMax != null ? r.obsMax : '无实测',
            r.fcMax != null ? r.fcMax : '—',
            r.hasObserved && r.peakErr != null ? r.peakErr : '—',
            r.relErrPct != null ? r.relErrPct : '—',
            r.volRelErrPct != null ? r.volRelErrPct : '—',
            r.rmse != null ? r.rmse : '—',
            r.hasObserved && r.timeErr != null ? r.timeErr : '—',
            r.hasObserved && r.nse != null ? r.nse : '—',
            r.effectiveGrade,
            r.cause || '未标注',
          ])
        })
        downloadBlob(`${ed.name}-精度评定明细.csv`, '\uFEFF' + rows.map((x) => x.join(',')).join('\r\n'), 'text/csv;charset=utf-8')
        ArcoVue.Message.success('已导出精度评定明细 CSV')
      },
      // 每个已推送方案的「复盘总结」弹窗
      openSummaryModal(row) {
        const rep = this.activeReplay
        if (!rep || !row || !row.isLinked) return
        const ls = (rep.linkedSchemes || []).find((x) => x && x.id === row.linkedId)
        if (!ls) return
        const rv = ls.reviewSummary || {}
        this.summaryModal = {
          visible: true,
          linkedId: ls.id,
          schemeName: row.name,
          situation: rv.situation || '',
          dispatchEffect: rv.dispatchEffect || '',
          issues: rv.issues || '',
          suggestions: rv.suggestions || '',
        }
      },
      submitSummaryModal() {
        const rep = this.ensureActiveReplayPersisted('reviewing')
        const m = this.summaryModal
        if (!rep || !m.linkedId) return
        const ls = (rep.linkedSchemes || []).find((x) => x && x.id === m.linkedId)
        if (!ls) return
        ls.reviewSummary = {
          situation: String(m.situation || '').trim(),
          dispatchEffect: String(m.dispatchEffect || '').trim(),
          issues: String(m.issues || '').trim(),
          suggestions: String(m.suggestions || '').trim(),
          updatedAt: R.formatStamp(new Date()),
          updatedBy: '王立群',
        }
        this.persistReplays()
        this.summaryModal.visible = false
        ArcoVue.Message.success(`已保存「${m.schemeName}」复盘总结，将自动汇聚入复盘报告`)
      },
      // 方案评定：调度优化 & 目标反算
      onSchemeExpand(rowKey) {
        if (this.expandedSchemeKeys.includes(rowKey)) {
          this.expandedSchemeKeys = this.expandedSchemeKeys.filter((k) => k !== rowKey)
        } else {
          this.expandedSchemeKeys = this.expandedSchemeKeys.concat(rowKey)
        }
      },
      optSchemesForReservoir(name) {
        if (!P || !P.schemesFor) return []
        return P.schemesFor('reservoir', name, this.optPresetStore)
      },
      optResSummary(r) {
        return P && P.summary ? P.summary(r) : '—'
      },
      optResIssues(r) {
        const errs = []
        if (!r) return errs
        const lv = Number(r.curLevel)
        if (!Number.isFinite(lv)) {
          errs.push('请填写起调水位')
        } else if (lv < Number(r.deadLevel) || lv > Number(r.checkLevel)) {
          errs.push(`起调水位须在死水位 ${r.deadLevel} m 至校核水位 ${r.checkLevel} m 之间`)
        }
        if (P && P.issues) errs.push(...P.issues(r))
        return [...new Set(errs)]
      },
      isOptResChanged(r) {
        if (!r) return false
        const curSnap = JSON.stringify({
          curLevel: round(r.curLevel, 2),
          mode: r.mode,
          params: r.params || {},
        })
        return curSnap !== r.origSnapshot
      },
      openOptResEditor(r) {
        if (!r) return
        if (P && P.load) this.optPresetStore = P.load()
        const form = S.clone(r)
        if (P && P.normalizeReservoirParams) {
          form.params = P.normalizeReservoirParams(form.mode, form.params, form.projectName)
        }
        this.optResEditorForm = form
        this.optResEditorSchemeRef = form.sourceSchemeId || ''
        this.optResEditorVisible = true
      },
      closeOptResEditor() {
        this.optResEditorVisible = false
      },
      onOptEditorModeChange(mode) {
        if (!this.optResEditorForm) return
        if (P && P.emptyParams) {
          this.optResEditorForm.params = P.emptyParams('reservoir', mode, this.optResEditorForm.projectName)
        }
        this.optResEditorSchemeRef = ''
        this.optResEditorForm.sourceSchemeId = ''
        this.optResEditorForm.sourceSchemeName = '自定义参数'
      },
      applyOptEditorScheme(schemeId) {
        if (!schemeId || !this.optResEditorForm) return
        const scheme = this.optSchemesForReservoir(this.optResEditorForm.projectName).find((sc) => sc.id === schemeId)
        if (!scheme) return
        this.optResEditorForm.mode = scheme.mode
        this.optResEditorForm.params = P && P.normalizeReservoirParams
          ? P.normalizeReservoirParams(scheme.mode, scheme.params, this.optResEditorForm.projectName)
          : S.clone(scheme.params || {})
        this.optResEditorForm.sourceSchemeId = scheme.id
        this.optResEditorForm.sourceSchemeName = scheme.name
        ArcoVue.Message.success(`已带入「${scheme.name}」参数，可继续调整`)
      },
      saveOptResEditor() {
        const form = this.optResEditorForm
        if (!form) return
        const errs = this.optResIssues(form)
        if (errs.length) {
          ArcoVue.Message.warning(errs[0])
          return
        }
        const idx = (this.optimizeDrawer.resItems || []).findIndex((r) => r.key === form.key)
        if (idx >= 0) {
          this.optimizeDrawer.resItems.splice(idx, 1, S.clone(form))
        }
        this.optResEditorVisible = false
        ArcoVue.Message.success(`${form.projectName}调度参数已更新`)
      },
      buildOptItemsForBase(baseKey) {
        const [tid, rid] = String(baseKey || '').split('::')
        const found = (tid && rid) ? S.findTaskAndRun(this.state, tid, rid) : { task: null, run: null }
        const refRow = this.unifiedSchemeRows.find((r) => r.schemeKey === baseKey) || this.unifiedSchemeRows.find((r) => r.isLinked) || this.unifiedSchemeRows[0]
        const task = (found && found.task) || (refRow && refRow.task)
        const run = (found && found.run) || (refRow && refRow.run)
        if (!task || !run) return { scope: 'coupled', resItems: [], gateItems: [], pumpItems: [] }
        const bundle = S.buildSimulationBundle(task, run, { fullObserved: true })
        const scope = S.runScope(task, run) || 'coupled'
        const showRes = scope === 'coupled' || scope === 'reservoir-group' || scope === 'single-reservoir'
        const showPlain = scope === 'coupled' || scope === 'plain'

        const resPlans = (Array.isArray(run.reservoirPlans) && run.reservoirPlans.length)
          ? run.reservoirPlans
          : (Array.isArray(task.reservoirPlans) ? task.reservoirPlans : [])
        const liveProjects = P && P.projects ? P.projects() : []
        const resItems = showRes
          ? (bundle.reservoirs || []).map((r, idx) => {
            const sp = r.spec || {}
            const meta = P && P.reservoirMeta ? P.reservoirMeta(sp.name) : {
              deadLevel: Number(sp.deadLevel || 11.5),
              floodLimit: Number(sp.floodLimit || 15.28),
              floodHigh: Number(sp.floodHigh || 17.28),
              designLevel: Number(sp.designLevel || 17.88),
              checkLevel: Number(sp.checkLevel || 18.42),
              maxDischarge: Number(sp.maxDischarge || 300),
              safeDischarge: Number(sp.safeDischarge || 100),
            }
            const hit = resPlans.find((rp) => rp && (rp.key === sp.key || rp.projectName === sp.name))
            const mode = (hit && hit.mode) || (idx === 0 ? 'flow' : 'level')
            const rawParams = (hit && hit.params) ? S.clone(hit.params) : {
              controlFlow: idx === 0 ? (run.preReleaseFlow || meta.safeDischarge) : meta.safeDischarge,
              allowedMaxFlow: meta.safeDischarge,
              controlLevel: meta.floodHigh,
              afterFloodLevel: meta.floodLimit,
              maxProtectLevel: meta.floodHigh,
            }
            const normParams = P && P.normalizeReservoirParams
              ? P.normalizeReservoirParams(mode, rawParams, sp.name)
              : rawParams
            const curLevel = Number(hit && hit.curLevel != null ? hit.curLevel : (sp.startLevel || meta.floodLimit))
            const proj = liveProjects.find((item) => item.type === 'reservoir' && item.name === sp.name)
            const origSnapshot = JSON.stringify({ curLevel: round(curLevel, 2), mode, params: normParams })
            return {
              key: sp.key,
              projectId: (proj && proj.id) || ('res-' + sp.key),
              projectType: 'reservoir',
              projectName: sp.name,
              name: sp.name,
              curLevel: round(curLevel, 2),
              deadLevel: Number(meta.deadLevel),
              floodLimit: Number(meta.floodLimit),
              floodHigh: Number(meta.floodHigh),
              designLevel: Number(meta.designLevel),
              checkLevel: Number(meta.checkLevel),
              maxDischarge: Number(meta.maxDischarge),
              safeDischarge: Number(meta.safeDischarge),
              mode,
              params: normParams,
              sourceSchemeId: (hit && hit.sourceSchemeId) || '',
              sourceSchemeName: (hit && hit.sourceSchemeName) || `沿用「${run.name}」`,
              origSnapshot,
              origCurLevel: round(curLevel, 2),
              origMode: mode,
              origParams: S.clone(normParams),
              origSourceSchemeId: (hit && hit.sourceSchemeId) || '',
              origSourceSchemeName: (hit && hit.sourceSchemeName) || `沿用「${run.name}」`,
            }
          })
          : []

        const gateCfgs = (Array.isArray(run.gateConfigs) && run.gateConfigs.length)
          ? run.gateConfigs
          : (Array.isArray(task.gateConfigs) ? task.gateConfigs : [])
        const gateItems = showPlain
          ? (bundle.gateResults || []).map((g) => {
            const cfg = gateCfgs.find((x) => x && (x.key === g.key || x.name === g.name))
            const enabled = cfg && cfg.enabled !== undefined ? Boolean(cfg.enabled) : (g.enabled !== false)
            const totalHoles = Number(g.totalHoles || 4)
            const availHoles = Number(g.availHoles || totalHoles)
            const holes = cfg && cfg.holes != null ? Math.min(totalHoles, Math.max(0, Number(cfg.holes))) : availHoles
            const opening = cfg && cfg.opening != null ? Number(cfg.opening) : Number(g.opening || 2.0)
            const sizeTxt = g.holeSize ? `（${g.holeSize}）` : ''
            const curTxt = g.curLevel != null ? ` 当前水位${Number(g.curLevel).toFixed(2)}m` : ''
            return {
              key: g.key,
              name: g.name,
              hasTide: Boolean(g.hasTide),
              totalHoles,
              availHoles,
              showHoles: true,
              designFlow: Number(g.designFlow || 100),
              curLevel: Number(g.curLevel || 0),
              statusText: `总孔数${totalHoles}${sizeTxt}${curTxt}`,
              enabled,
              holes,
              opening: round(opening, 1),
              origEnabled: enabled,
              origHoles: holes,
              origOpening: round(opening, 1),
            }
          })
          : []

        const pumpCfgs = (Array.isArray(run.pumpConfigs) && run.pumpConfigs.length)
          ? run.pumpConfigs
          : (Array.isArray(task.pumpConfigs) ? task.pumpConfigs : [])
        const pumpItems = showPlain
          ? (bundle.pumpResults || []).map((pm) => {
            const cfg = pumpCfgs.find((x) => x && (x.key === pm.key || x.name === pm.name))
            const enabled = cfg && cfg.enabled !== undefined ? Boolean(cfg.enabled) : (pm.enabled !== false)
            const totalUnits = Number(pm.totalUnits || 4)
            const availUnits = Number(pm.availUnits || totalUnits)
            const useUnits = cfg && cfg.useUnits != null ? Math.min(totalUnits, Math.max(0, Number(cfg.useUnits))) : availUnits
            const startLevel = cfg && cfg.startLevel != null ? Number(cfg.startLevel) : Number(pm.startLevel || 1.6)
            const unitFlow = Number(pm.unitFlow || (Number(pm.designFlow || 100) / Math.max(1, availUnits)))
            const maxDesignFlow = Number(pm.designFlow || Math.round(unitFlow * availUnits))
            const designFlow = cfg && cfg.designFlow != null ? Number(cfg.designFlow) : maxDesignFlow
            return {
              key: pm.key,
              name: pm.name,
              totalUnits,
              availUnits,
              unitFlow: round(unitFlow, 2),
              maxDesignFlow,
              defaultStartLevel: Number(pm.startLevel || startLevel),
              curLevel: Number(pm.curLevel || startLevel),
              statusText: `${availUnits}×${round(unitFlow, 1)}m³/s · 设计${maxDesignFlow}m³/s`,
              enabled,
              useUnits,
              startLevel: round(startLevel, 1),
              designFlow: round(designFlow, 0),
              origEnabled: enabled,
              origUseUnits: useUnits,
              origStartLevel: round(startLevel, 1),
              origDesignFlow: round(designFlow, 0),
            }
          })
          : []

        return { scope, showRes, resItems, gateItems, pumpItems }
      },
      buildOptItemsForObserved() {
        const rep = this.activeReplay
        const anyTask = (this.state.tasks || []).find((t) => t && !t.simulated && !t.matrixOnly && !t.replayOnly && Array.isArray(t.runs) && t.runs.length)
        const fallbackKey = (this.unifiedSchemeRows[0] && this.unifiedSchemeRows[0].schemeKey)
          || (anyTask ? `${anyTask.id}::${anyTask.runs[0].id}` : '')
        const pack = this.buildOptItemsForBase(fallbackKey)
        const st = (this.optimizeDrawer && this.optimizeDrawer.obsStartTime) || (rep && rep.statStartTime) || '2026-08-10 08:00'
        const et = (this.optimizeDrawer && this.optimizeDrawer.obsEndTime) || (rep && rep.statEndTime) || R.addHoursStamp(st, 96)
        const ps = R.computePeriodStats({ ...(rep || {}), statStartTime: st, statEndTime: et })
        if (ps && ps.obsHydro && ps.obsHydro.smh && pack.resItems && pack.resItems.length) {
          const smh = pack.resItems.find((x) => String(x.name || '').includes('四明湖')) || pack.resItems[0]
          if (smh && ps.obsHydro.smh.startVal != null) {
            smh.curLevel = round(ps.obsHydro.smh.startVal, 2)
            smh.origCurLevel = smh.curLevel
            smh.sourceSchemeName = '实况初始水位'
            smh.origSourceSchemeName = '实况初始水位'
            smh.origSnapshot = JSON.stringify({ curLevel: smh.curLevel, mode: smh.mode, params: smh.params || {} })
          }
        }
        return { ...pack, scope: 'coupled' }
      },
      nextTrialRunName(scope, stamp) {
        const sc = scope || 'coupled'
        const t = this.replayTrialTask
        const pad = (v) => String(v).padStart(2, '0')
        const d = new Date()
        const ts = stamp || `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
        if (t && S && typeof S.nextRunName === 'function') return S.nextRunName(t, sc, ts)
        if (S && typeof S.formatRunName === 'function') return S.formatRunName(sc, '', ts, this.trialOnlyCount + 1)
        return `联合预报调度-${ts.slice(0, 10).replace(/-/g, '')}-${String(this.trialOnlyCount + 1).padStart(3, '0')}`
      },
      openOptModal(baseKey) {
        if (P && P.load) this.optPresetStore = P.load()
        const rep = this.activeReplay
        const hasExplicitBase = typeof baseKey === 'string' && Boolean(baseKey)
        const optMode = hasExplicitBase ? 'scheme' : (this.linkedBaseOptions.length ? 'scheme' : 'observed')
        const pickedBase = hasExplicitBase
          ? baseKey
          : (this.linkedBaseOptions[0] ? this.linkedBaseOptions[0].value : '')
        const obsStartTime = (rep && rep.statStartTime) || '2026-08-10 08:00'
        const obsEndTime = (rep && rep.statEndTime) || R.addHoursStamp(obsStartTime, 96)
        this.optimizeDrawer = {
          visible: true,
          calculating: false,
          optMode,
          baseKey: pickedBase,
          baseScope: 'coupled',
          obsStartTime,
          obsEndTime,
          activeTab: 'reservoir',
          runName: '',
          resItems: [],
          gateItems: [],
          pumpItems: [],
          gatePumpOrder: OPT_GATE_PUMP_ORDER,
        }
        const pack = optMode === 'observed' ? this.buildOptItemsForObserved() : this.buildOptItemsForBase(pickedBase)
        this.optimizeDrawer.baseScope = pack.scope
        this.optimizeDrawer.activeTab = pack.showRes ? 'reservoir' : 'gatepump'
        this.optimizeDrawer.resItems = pack.resItems
        this.optimizeDrawer.gateItems = pack.gateItems
        this.optimizeDrawer.pumpItems = pack.pumpItems
        this.optimizeDrawer.runName = this.nextTrialRunName(pack.scope || 'coupled')
      },
      onOptModeChange(mode) {
        const d = this.optimizeDrawer
        if (!d) return
        if (mode === 'observed') {
          const rep = this.activeReplay
          if (!d.obsStartTime) d.obsStartTime = (rep && rep.statStartTime) || '2026-08-10 08:00'
          if (!d.obsEndTime) d.obsEndTime = (rep && rep.statEndTime) || R.addHoursStamp(d.obsStartTime, 96)
          const pack = this.buildOptItemsForObserved()
          d.baseScope = 'coupled'
          d.activeTab = pack.resItems.length ? 'reservoir' : 'gatepump'
          d.resItems = pack.resItems
          d.gateItems = pack.gateItems
          d.pumpItems = pack.pumpItems
          if (!d.runName || /^(复盘优化|实况优化)-\d+$/.test(d.runName) || /-\d{8}-\d{3}$/.test(d.runName)) {
            d.runName = this.nextTrialRunName('coupled')
          }
        } else {
          if (!d.baseKey && this.linkedBaseOptions[0]) d.baseKey = this.linkedBaseOptions[0].value
          this.onOptBaseChange(d.baseKey)
          if (!d.runName || /^(复盘优化|实况优化)-\d+$/.test(d.runName) || /-\d{8}-\d{3}$/.test(d.runName)) {
            d.runName = this.nextTrialRunName(d.baseScope || 'coupled')
          }
        }
      },
      alignOptObsToEvent() {
        const rep = this.activeReplay
        if (!rep || !this.optimizeDrawer) return
        this.optimizeDrawer.obsStartTime = rep.statStartTime || '2026-08-10 08:00'
        this.optimizeDrawer.obsEndTime = rep.statEndTime || R.addHoursStamp(this.optimizeDrawer.obsStartTime, 96)
      },
      onOptBaseChange(baseKey) {
        const pack = this.buildOptItemsForBase(baseKey)
        this.optimizeDrawer.baseScope = pack.scope
        this.optimizeDrawer.activeTab = pack.showRes ? 'reservoir' : 'gatepump'
        this.optimizeDrawer.resItems = pack.resItems
        this.optimizeDrawer.gateItems = pack.gateItems
        this.optimizeDrawer.pumpItems = pack.pumpItems
      },
      resetOptimizeParams() {
        const d = this.optimizeDrawer
        if (!d) return
        ;(d.resItems || []).forEach((it) => {
          it.curLevel = it.origCurLevel
          it.mode = it.origMode
          it.params = S.clone(it.origParams || {})
          it.sourceSchemeId = it.origSourceSchemeId
          it.sourceSchemeName = it.origSourceSchemeName
        })
        ;(d.gateItems || []).forEach((it) => {
          it.enabled = it.origEnabled
          it.holes = it.origHoles
          it.opening = it.origOpening
        })
        ;(d.pumpItems || []).forEach((it) => {
          it.enabled = it.origEnabled
          it.useUnits = it.origUseUnits
          it.startLevel = it.origStartLevel
          it.designFlow = it.origDesignFlow
        })
        ArcoVue.Message.info('已恢复为当前参照方案调度参数')
      },
      submitOptTrial() {
        const rep = this.activeReplay
        const d = this.optimizeDrawer
        const newName = String((d && d.runName) || '').trim()
        if (!rep || !newName) {
          ArcoVue.Message.warning('请填写新调度方案名称')
          return
        }
        const isObserved = d.optMode === 'observed'
        if (isObserved) {
          const sMs = Date.parse(String(d.obsStartTime || '').replace(' ', 'T'))
          const eMs = Date.parse(String(d.obsEndTime || '').replace(' ', 'T'))
          if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) {
            ArcoVue.Message.warning('请确认实况计算起止时间，且结束时间须晚于开始时间')
            return
          }
        }
        const invalidRes = (d.resItems || []).find((r) => this.optResIssues(r).length > 0)
        if (invalidRes) {
          ArcoVue.Message.warning(`${invalidRes.name}：${this.optResIssues(invalidRes)[0]}`)
          return
        }
        if (d.calculating) return
        d.calculating = true
        setTimeout(() => {
          const activeRep = this.ensureActiveReplayPersisted('reviewing') || rep
          const [baseTaskId, baseRunId] = isObserved ? ['', ''] : String(d.baseKey || '').split('::')
          const obsPrev = isObserved ? this.optObservedPreview : null
          const modeMap = this.optResModeLabelMap
          const reservoirPlans = (d.resItems || []).map((it) => {
            const normParams = P && P.normalizeReservoirParams
              ? P.normalizeReservoirParams(it.mode, it.params, it.projectName)
              : S.clone(it.params || {})
            return {
              key: it.key,
              projectId: it.projectId,
              projectType: 'reservoir',
              projectName: it.projectName,
              curLevel: Number(it.curLevel),
              mode: it.mode,
              modeLabel: modeMap[it.mode] || it.mode,
              sourceSchemeId: it.sourceSchemeId || '',
              sourceSchemeName: it.sourceSchemeName || '自定义参数',
              params: normParams,
              summary: this.optResSummary({ ...it, params: normParams }),
            }
          })
          const gateConfigs = (d.gateItems || []).map((g) => ({
            key: g.key,
            name: g.name,
            enabled: Boolean(g.enabled),
            holes: Number(g.holes || 0),
            opening: Number(g.opening || 0),
            showHoles: true,
            curLevel: Number(g.curLevel || 0),
          }))
          const pumpConfigs = (d.pumpItems || []).map((pm) => ({
            key: pm.key,
            name: pm.name,
            purpose: '排涝',
            enabled: Boolean(pm.enabled),
            startLevel: Number(pm.startLevel || 1.6),
            baselineStart: Number(pm.defaultStartLevel || pm.startLevel || 1.6),
            useUnits: pm.enabled ? Number(pm.useUnits || pm.availUnits || 0) : 0,
            designFlow: Number(pm.designFlow || 0),
            curLevel: Number(pm.curLevel || 0),
          }))
          const changedRes = (d.resItems || []).filter((it) => this.isOptResChanged(it))
          const changedGates = (d.gateItems || []).filter((it) => Boolean(it.enabled) !== Boolean(it.origEnabled) || Number(it.holes) !== Number(it.origHoles) || Number(it.opening) !== Number(it.origOpening))
          const changedPumps = (d.pumpItems || []).filter((it) => Boolean(it.enabled) !== Boolean(it.origEnabled) || Number(it.startLevel) !== Number(it.origStartLevel) || Number(it.designFlow) !== Number(it.origDesignFlow))
          const basisLabel = isObserved
            ? `实况降雨入流（${d.obsStartTime} ~ ${d.obsEndTime} · ${obsPrev ? obsPrev.obsRainMm : 0}mm）`
            : (this.optBaseRow ? this.optBaseRow.name : '原关联方案')
          const ruleChanges = []
          if (changedRes.length) {
            ruleChanges.push({
              target: isObserved ? '实况优化水库调度参数' : '水库群复盘二次调度参数',
              broughtIn: basisLabel,
              edited: changedRes.slice(0, 3).map((x) => `${x.name.replace(/水库$/, '')}（${modeMap[x.mode] || x.mode} · ${this.optResSummary(x)}）`).join('；'),
              confirmed: `已调整 ${changedRes.length} 座水库调度规则`,
            })
          }
          if (changedGates.length || changedPumps.length) {
            ruleChanges.push({
              target: isObserved ? '实况优化闸泵调度参数' : '重点闸泵复盘二次调度参数',
              broughtIn: basisLabel,
              edited: `水闸调整 ${changedGates.length} 座、泵站调整 ${changedPumps.length} 座`,
              confirmed: '已完成实测边界重算',
            })
          }
          if (!ruleChanges.length) {
            ruleChanges.push({
              target: isObserved ? '实况优化复核' : '复盘调度优化复核',
              broughtIn: basisLabel,
              edited: '沿用当前调度参数基于实测边界重新核算',
              confirmed: '复盘计算完成',
            })
          }
          const leadRes = d.resItems && d.resItems[0]
          const leadFlow = leadRes && leadRes.params
            ? Number(leadRes.params.controlFlow || leadRes.params.allowedMaxFlow || 75)
            : 75
          const enabledPumps = (d.pumpItems || []).filter((p) => p.enabled)
          const avgEarly = enabledPumps.length
            ? round(enabledPumps.reduce((s, p) => s + (Number(p.defaultStartLevel || p.startLevel) - Number(p.startLevel)), 0) / enabledPumps.length, 2)
            : 0

          const created = R.createReplayTrialRun(activeRep, {
            kind: 'forward-manual',
            basisMode: isObserved ? 'observed' : 'scheme',
            obsStartTime: isObserved ? d.obsStartTime : '',
            obsEndTime: isObserved ? d.obsEndTime : '',
            obsRainMm: isObserved && obsPrev ? obsPrev.obsRainMm : null,
            obsInflowPeak: isObserved && obsPrev ? obsPrev.obsInflowPeak : null,
            baseTaskId,
            baseRunId,
            name: newName,
            preReleaseFlow: leadFlow,
            pumpEarlyOffset: Math.max(0, avgEarly),
            reservoirPlans,
            gateConfigs,
            pumpConfigs,
            ruleChanges,
          })
          this.state = S.loadState()
          const sk = `${created.taskId}::${created.run.id}`
          if (!this.selectedSchemeKeys.includes(sk)) this.selectedSchemeKeys.push(sk)
          if (!isObserved && d.baseKey && !this.expandedSchemeKeys.includes(d.baseKey)) {
            this.expandedSchemeKeys = this.expandedSchemeKeys.concat(d.baseKey)
          }
          d.calculating = false
          d.visible = false
          ArcoVue.Message.success(isObserved
            ? `已基于实况数据生成优化方案「${created.run.name}」`
            : `已生成复盘试算方案「${created.run.name}」`)
        }, 120)
      },
      buildRevTargetsForBase(baseKey) {
        const [tid, rid] = String(baseKey || '').split('::')
        const found = (tid && rid) ? S.findTaskAndRun(this.state, tid, rid) : { task: null, run: null }
        const refRow = this.unifiedSchemeRows.find((r) => r.schemeKey === baseKey) || this.unifiedSchemeRows.find((r) => r.isLinked) || this.unifiedSchemeRows[0]
        const task = (found && found.task) || (refRow && refRow.task)
        const run = (found && found.run) || (refRow && refRow.run)
        if (!task || !run) return []
        const bundle = S.buildSimulationBundle(task, run, { fullObserved: true })
        const scope = S.runScope(task, run) || 'coupled'
        const targets = []
        if (scope === 'single-reservoir' || scope === 'reservoir-group') {
          ;(bundle.reservoirs || []).forEach((r, idx) => {
            const cur = Number(r.stats.maxLevel)
            const fl = Number(r.spec.floodLimit)
            const fh = Number(r.spec.floodHigh)
            targets.push({
              key: r.spec.key,
              enabled: idx === 0,
              name: r.spec.name,
              currentMax: cur,
              refText: `汛限 ${fl}m / 防洪高 ${fh}m`,
              targetMax: round(Math.min(fh - 0.15, Math.max(fl + 0.10, cur - 0.35)), 2),
              min: Number(r.spec.deadLevel),
              max: Number(r.spec.designLevel),
              step: 0.10,
            })
          })
          return targets
        }
        const rivers = bundle.riverStations || []
        const yy = rivers.find((s) => s.key === 'st-yy') || rivers[0]
        const zt = rivers.find((s) => s.key === 'st-zt') || rivers[1]
        const yyPeak = yy ? Number(yy.maxLevel) : Number((bundle.summary && bundle.summary.yuyaoPeak) || 2.84)
        const yyWarn = yy ? Number(yy.warn) : 2.10
        const yyEnsure = yy ? Number(yy.ensure) : 2.60
        targets.push({
          key: 'yuyao',
          enabled: true,
          name: '余姚站',
          currentMax: yyPeak,
          refText: `警戒 ${yyWarn.toFixed(2)}m / 保证 ${yyEnsure.toFixed(2)}m`,
          targetMax: round(Math.min(yyEnsure - 0.05, Math.max(yyWarn, yyPeak - 0.25)), 2),
          min: 1.50,
          max: 3.50,
          step: 0.05,
        })
        const ztPeak = zt ? Number(zt.maxLevel) : round(yyPeak - 0.14, 2)
        const ztWarn = zt ? Number(zt.warn) : 2.00
        const ztEnsure = zt ? Number(zt.ensure) : 2.50
        targets.push({
          key: 'zhangting',
          enabled: false,
          name: '丈亭站',
          currentMax: ztPeak,
          refText: `警戒 ${ztWarn.toFixed(2)}m / 保证 ${ztEnsure.toFixed(2)}m`,
          targetMax: round(Math.min(ztEnsure - 0.05, Math.max(ztWarn, ztPeak - 0.20)), 2),
          min: 1.40,
          max: 3.50,
          step: 0.05,
        })
        return targets
      },
      openRevModal(baseKey) {
        const pickedBase = (typeof baseKey === 'string' && baseKey)
          ? baseKey
          : (this.linkedBaseOptions[0] ? this.linkedBaseOptions[0].value : '')
        this.revModal = {
          visible: true,
          baseKey: pickedBase,
          name: this.nextTrialRunName('coupled'),
          targets: this.buildRevTargetsForBase(pickedBase),
          note: '',
        }
      },
      onRevBaseChange(baseKey) {
        this.revModal.targets = this.buildRevTargetsForBase(baseKey)
      },
      submitRevTrial() {
        const rep = this.ensureActiveReplayPersisted('reviewing')
        const m = this.revModal
        const activeTargets = (m.targets || []).filter((t) => t.enabled)
        if (!rep || !String(m.name || '').trim()) {
          ArcoVue.Message.warning('请填写反算方案名称')
          return
        }
        if (!activeTargets.length) {
          ArcoVue.Message.warning('请至少勾选 1 个目标控制对象后再启动反算')
          return
        }
        const [baseTaskId, baseRunId] = String(m.baseKey || '').split('::')
        const yyT = activeTargets.find((t) => t.key === 'yuyao') || activeTargets[0]
        const drop = Math.max(0.05, Number(yyT.currentMax || 2.68) - Number(yyT.targetMax || 2.45))
        const solvedFlow = Math.min(115, Math.max(60, Math.round(68 + drop * 110)))
        const solvedPump = round(Math.min(0.45, Math.max(0.15, 0.16 + drop * 0.6)), 2)

        const created = R.createReplayTrialRun(rep, {
          kind: 'reverse-opt',
          baseTaskId,
          baseRunId,
          name: m.name.trim(),
          targetYuyao: Number(yyT.targetMax || 2.45),
          reverseTargets: activeTargets.map((t) => ({ key: t.key, name: t.name, targetMax: t.targetMax })),
          preReleaseFlow: solvedFlow,
          pumpEarlyOffset: solvedPump,
          note: m.note || activeTargets.map((t) => `${t.name.replace(/水库$|站$/, '')}≤${Number(t.targetMax).toFixed(2)}m`).join(' · '),
        })
        this.state = S.loadState()
        const sk = `${created.taskId}::${created.run.id}`
        if (!this.selectedSchemeKeys.includes(sk)) this.selectedSchemeKeys.push(sk)
        if (m.baseKey && !this.expandedSchemeKeys.includes(m.baseKey)) {
          this.expandedSchemeKeys = this.expandedSchemeKeys.concat(m.baseKey)
        }
        this.revModal.visible = false
        ArcoVue.Message.success(`目标反算完成，已生成「${created.run.name}」（建议四明湖控泄 ${solvedFlow} m³/s）`)
      },
      toggleSelectScheme(sk) {
        const idx = this.selectedSchemeKeys.indexOf(sk)
        if (idx >= 0) this.selectedSchemeKeys.splice(idx, 1)
        else this.selectedSchemeKeys.push(sk)
      },
      viewSchemeInDiagnosis(row) {
        if (!row) return
        const extra = row.isLinked ? {} : { fromReplay: this.activeReplay.id }
        location.href = S.navUrl('forecast2-diagnosis.html', row.taskId, row.runId, extra)
      },
      compareSelectedSchemes() {
        const rep = this.activeReplay
        if (!rep) return
        const picked = this.unifiedSchemeRows.filter((r) => this.selectedSchemeKeys.includes(r.schemeKey))
        if (picked.length < 2) {
          ArcoVue.Message.warning('请至少勾选 2 套方案进行对比')
          return
        }
        // 若全部在同一任务下，直接比选；若跨推送方案与复盘试算，镜像统一进 RPLTASK-${rep.id} 对比
        const sameTask = picked.every((r) => r.taskId === picked[0].taskId)
        if (sameTask) {
          const ids = picked.map((r) => r.runId).join(',')
          const extra = picked[0].isLinked ? '' : `&fromReplay=${encodeURIComponent(rep.id)}`
          location.href = `./forecast2-decision.html?task=${encodeURIComponent(picked[0].taskId)}&compare=${encodeURIComponent(ids)}${extra}&_v=20261222.08`
          return
        }
        const compareIds = []
        let targetTaskId = `RPLTASK-${rep.id}`
        picked.forEach((r) => {
          if (r.taskId === targetTaskId) {
            compareIds.push(r.runId)
          } else {
            const m = R.syncMirrorRunForCompare(rep, r.taskId, r.runId, this.state)
            if (m) {
              targetTaskId = m.taskId
              compareIds.push(m.runId)
            }
          }
        })
        this.state = S.loadState()
        if (compareIds.length < 2) {
          ArcoVue.Message.warning('可比方案不足 2 套')
          return
        }
        location.href = `./forecast2-decision.html?task=${encodeURIComponent(targetTaskId)}&compare=${encodeURIComponent(compareIds.join(','))}&fromReplay=${encodeURIComponent(rep.id)}&_v=20261222.08`
      },
      openSavePresetModal(row) {
        const rep = this.activeReplay
        if (!row || !rep) return
        const s = this.archiveSnap
        const cityMm = s && s.cityRain ? s.cityRain.obsMm : 120
        const tidePk = s && s.waterStats ? s.waterStats.tidePeak : 2.9
        const store = (P && typeof P.load === 'function') ? P.load() : { scenarios: [] }
        const scenarios = (store.scenarios || []).map((sc) => ({
          value: sc.id,
          label: `${sc.name}（${sc.version || 'v1.0'}）`,
          version: sc.version || 'v1.0',
          season: sc.season || '主汛期（台汛）',
        }))
        const preferred = scenarios.find((sc) => /台风/.test(sc.label)) || scenarios[0] || null
        this.presetModal = {
          visible: true,
          row,
          depositMode: 'create',
          targetScenarioId: preferred ? preferred.value : '',
          bumpKind: 'major',
          nextVersion: preferred && P && P.bumpVersionText ? P.bumpVersionText(preferred.version, 'major') : 'v2.0',
          season: /梅/.test(rep.eventName || '') ? '梅汛期' : '主汛期（台汛）',
          status: 'draft',
          name: `${rep.eventName}复盘预案-${row.name.replace(/^复盘/, '')}`,
          desc: `来源于「${rep.eventName}」洪后复盘试算：${row.subLine}，余姚站最高水位 ${row.yuyaoPeak ?? '—'} m。`,
          changeLog: `结合「${rep.eventName}」洪后复盘优选方案（${row.name}）升级工程调度参数与控运边界`,
          applicableCond: `过程面雨量 ${Math.max(50, Math.round(cityMm * 0.8))}～${Math.round(cityMm * 1.2)} mm，外江高潮位 ${round(tidePk - 0.3, 1)}～${round(tidePk + 0.3, 1)} m`,
          prohibitedCond: '骨干泵站停运检修或外江潮位超 3.5 m 时需人工会商重算，不得直接套用',
          isReverseSource: Boolean(row.run && row.run.calcKind === 'reverse-opt'),
          scenarios,
        }
      },
      syncReplayPresetNextVer() {
        const m = this.presetModal
        const hit = (m.scenarios || []).find((sc) => sc.value === m.targetScenarioId)
        if (hit && P && P.bumpVersionText) {
          m.nextVersion = P.bumpVersionText(hit.version, m.bumpKind || 'major')
        }
      },
      submitSavePreset() {
        const m = this.presetModal
        if (m.depositMode === 'create' && !String(m.name || '').trim()) {
          ArcoVue.Message.warning('请填写预案名称')
          return
        }
        if (m.depositMode === 'iterate' && !m.targetScenarioId) {
          ArcoVue.Message.warning('请选择要迭代升级的既有预案')
          return
        }
        if (m.depositMode === 'iterate' && !String(m.changeLog || '').trim()) {
          ArcoVue.Message.warning('请填写版本迭代说明')
          return
        }
        const s = this.archiveSnap
        const cityMm = s && s.cityRain ? Number(s.cityRain.obsMm || 120) : 120
        let savedScenario = null
        if (P && typeof P.depositScenarioFromRun === 'function') {
          savedScenario = P.depositScenarioFromRun({
            depositMode: m.depositMode,
            targetScenarioId: m.targetScenarioId,
            bumpKind: m.bumpKind,
            version: m.depositMode === 'iterate' ? String(m.nextVersion || '').trim() : 'v1.0',
            name: String(m.name || '').trim(),
            season: m.season || '主汛期（台汛）',
            status: m.depositMode === 'create' ? (m.status || 'draft') : 'active',
            sourceTag: '复盘沉淀',
            author: '复盘研判组',
            targetDesc: String(m.desc || '').trim(),
            desc: String(m.desc || '').trim(),
            applicableCond: String(m.applicableCond || '').trim(),
            prohibitedCond: String(m.prohibitedCond || '').trim(),
            changeLog: String(m.changeLog || '').trim(),
            rainMm: cityMm,
            run: m.row ? m.row.run : null,
          })
          this.optPresetStore = P.load()
        }
        this.presetModal.visible = false
        if (savedScenario) {
          ArcoVue.Message.success(
            m.depositMode === 'iterate'
              ? `已将复盘方案迭代发布至预案「${savedScenario.name}」（新版本 ${savedScenario.version}）`
              : `已沉淀新建预案「${savedScenario.name}」（${savedScenario.version}）至调度预案库`
          )
        } else {
          ArcoVue.Message.success('已存入调度预案库')
        }
      },
      // 推送复盘经验至水利知识平台（与 kb-experience-intake.html 共享队列）
      openKbPushModal() {
        const rep = this.activeReplay
        const s = this.archiveSnap
        if (!rep || !s) return
        const linkedSummaries = (rep.linkedSchemes || []).map((ls) => ls && ls.reviewSummary).filter(Boolean)
        const sug = linkedSummaries.map((rv) => rv.suggestions || rv.dispatchEffect).filter(Boolean).join('；')
        const iss = linkedSummaries.map((rv) => rv.issues).filter(Boolean).join('\n')
        const cityMm = s.cityRain ? s.cityRain.obsMm : 0
        this.kbPushModal = {
          visible: true,
          target: '历史场景',
          summary: sug
            ? sug.slice(0, 80)
            : `${rep.eventName}（面雨量 ${cityMm} mm、余姚站 ${s.waterStats.yyObsMax} m）库河联调与感潮排涝复盘经验`,
          detail: [
            `【水雨潮实况】统计时段 ${s.statStartTime} ~ ${s.statEndTime}，全市面雨量 ${cityMm} mm，余姚站最高 ${s.waterStats.yyObsMax} m，四明湖最高 ${s.waterStats.smhObsMax} m，镇海最高潮位 ${s.waterStats.tidePeak} m。`,
            `【防洪效益】四大水库拦蓄 ${s.benefitStats.resStorageWan} 万m³（削峰 ${s.benefitStats.peakReductionPct}%），北排 ${s.benefitStats.northDrainWan} 万m³、东排 ${s.benefitStats.eastDrainWan} 万m³。`,
            iss ? `【薄弱环节】${iss}` : '',
            sug ? `【调度与率定建议】${sug}` : '',
          ].filter(Boolean).join('\n'),
        }
      },
      submitKbPush() {
        const rep = this.ensureActiveReplayPersisted('reviewing')
        const m = this.kbPushModal
        if (!rep || !String(m.summary || '').trim()) {
          ArcoVue.Message.warning('请填写经验候选摘要')
          return
        }
        R.pushExperienceToKb(rep, { summary: m.summary, detail: m.detail, target: m.target })
        this.kbPushModal.visible = false
        ArcoVue.Message.success('已推送至水利知识平台「复盘经验回流审核」待办队列')
      },
      // 复盘报告弹窗
      openReportModal(forceRebuild) {
        const rep = this.activeReplay
        if (!rep) return
        if (!forceRebuild && rep.reportDraft) {
          this.reportModal.form = JSON.parse(JSON.stringify(rep.reportDraft))
        } else {
          this.reportModal.form = R.buildReplayReportData(rep, this.state, this.archiveSnap, this.unifiedSchemeRows)
        }
        this.reportModal.mode = 'preview'
        this.reportModal.visible = true
      },
      saveReportDraft() {
        const rep = this.ensureActiveReplayPersisted('reviewing')
        if (!rep || !this.reportModal.form) return
        rep.reportDraft = JSON.parse(JSON.stringify(this.reportModal.form))
        this.persistReplays()
        ArcoVue.Message.success('已保存复盘报告内容')
      },
      printReportPdf() {
        if (!this.reportModal.form) return
        const html = R.buildReplayReportHtml(this.reportModal.form, false)
        const w = window.open('', '_blank')
        if (!w) {
          ArcoVue.Message.warning('浏览器拦截了打印窗口，请允许弹窗后重试')
          return
        }
        w.document.open()
        w.document.write(html)
        w.document.close()
      },
      exportReportWord() {
        if (!this.reportModal.form) return
        const html = R.buildReplayReportHtml(this.reportModal.form, true)
        downloadBlob(`${this.reportModal.form.title}-${this.reportModal.form.docNo}.doc`, '\uFEFF' + html, 'application/msword;charset=utf-8')
        ArcoVue.Message.success('已导出复盘报告 Word 文档（.doc）')
      },
      toggleTypicalFlag() {
        const cur = this.activeReplay
        if (!cur) return
        const next = !this.isActiveTypical
        const rep = this.ensureActiveReplayPersisted(cur.status === 'pending' ? 'reviewing' : undefined)
        if (!rep) return
        rep.isTypical = next
        this.persistReplays()
        if (rep.eventId) {
          if (window.FieldTyphoonStore && typeof window.FieldTyphoonStore.setTypical === 'function') {
            window.FieldTyphoonStore.setTypical(rep.eventId, next)
          }
          const ev = (this.events || []).find((item) => item && item.id === rep.eventId)
          if (ev) ev.isTypical = next
        }
        ArcoVue.Message.success(next ? '已标记为典型洪水场次' : '已取消典型洪水场次标记')
      },
      archiveToTypical() {
        const rep = this.ensureActiveReplayPersisted('archived_typical')
        if (!rep || !this.archiveSnap) return
        const entry = R.archiveToTypicalFloods(rep, this.archiveSnap)
        rep.typicalFloodId = entry.id
        rep.status = 'archived_typical'
        rep.isTypical = true
        this.persistReplays()
        if (rep.eventId) {
          if (window.FieldTyphoonStore && typeof window.FieldTyphoonStore.setTypical === 'function') {
            window.FieldTyphoonStore.setTypical(rep.eventId, true)
          }
          const ev = (this.events || []).find((item) => item && item.id === rep.eventId)
          if (ev) ev.isTypical = true
        }
        ArcoVue.Message.success(`已打包归入「典型洪水场次」库（编号 ${entry.id}）`)
      },
      completeReplay() {
        const rep = this.ensureActiveReplayPersisted('confirmed')
        if (!rep) return
        rep.status = 'confirmed'
        rep.archivedAt = R.formatStamp(new Date())
        R.saveReplays(this.replays)
        ArcoVue.Message.success(`已完成「${rep.eventName}」洪后复盘，状态已更新为「已复盘」`)
      },
      goTypicalArchive() {
        const rep = this.activeReplay
        if (!rep || !rep.typicalFloodId) return
        location.href = `./typical-floods.html?id=${encodeURIComponent(rep.typicalFloodId)}&_v=20261223.02`
      },
    },
    template: `
      <div class="list-master-detail-page dc-replay-page">
        <div class="list-md-layout">
          <!-- 主卡：复盘工作台详情（场次已由顶部下拉框统一选择） -->
          <div class="list-md-detail">
            <a-card class="general-card" :bordered="false">
              <div v-if="!activeReplay || !archiveSnap" class="list-md-detail-empty">
                <a-empty description="请选择洪水场次或新建复盘" />
              </div>

              <!-- 视图 B：单方案「精度评定」二次编辑视图 -->
              <div v-else-if="accEditor && accEditorData" class="list-md-detail-body">
                <div class="list-md-detail-header">
                  <div class="dc-replay-acc-subhead">
                    <a-space size="small" wrap>
                      <a-button size="small" @click="closeAccuracyEditor">
                        <template #icon><icon-left /></template>
                        返回方案复盘
                      </a-button>
                      <strong style="font-size:16px;color:var(--color-text-1);">{{ accEditor.name }} · 精度评定</strong>
                      <a-tag size="small" :color="accEditor.kindColor">{{ accEditor.kindLabel }}</a-tag>
                    </a-space>
                    <a-space size="small" wrap>
                      <a-button size="small" type="outline" @click="ruleModalVisible = true">评定规则</a-button>
                      <a-button size="small" @click="exportAccuracyCsv">导出</a-button>
                      <a-button size="small" type="primary" @click="confirmAccuracy">
                        {{ accEditorMeta && accEditorMeta.confirmedSnapshot ? '重新核定' : '确认评定' }}
                      </a-button>
                    </a-space>
                  </div>
                  <div class="dc-meta">
                    所属场次：{{ activeReplay.eventName }}（{{ activeReplay.eventCode }}）｜ 评定时段：{{ accEditorData.windowText }} ｜ 标准：{{ accEditorData.standardVersion || 'GB/T 22482-2008' }} ｜ 实测边界：数据整编清洗库按时段自动调取
                  </div>
                </div>

                <div class="list-md-detail-stack">
                  <div class="dc-replay-section">
                    <div class="dc-replay-acc-bar" :class="{ 'is-confirmed': accEditorMeta && accEditorMeta.confirmedSnapshot && !accDirty }">
                      <a-space size="small" wrap>
                        <a-tag v-if="accEditorMeta && accEditorMeta.confirmedSnapshot && !accDirty" color="green">已核定</a-tag>
                        <a-tag v-else-if="accDirty" color="orange">有未核定变更</a-tag>
                        <a-tag v-else color="arcoblue">待核定</a-tag>
                        <span v-if="accEditorMeta && accEditorMeta.confirmedSnapshot && !accDirty" style="font-size:12.5px;color:var(--color-text-1);">
                          核定人：{{ accEditorMeta.confirmedBy }} · {{ accEditorMeta.confirmedAt }}（四预研判已同步只读回显）
                        </span>
                        <span v-else style="font-size:12.5px;color:var(--color-text-2);">
                          核对降雨误差、剔除故障测站并标注误差原因后，点击右上角「确认评定」正式锁定。
                        </span>
                      </a-space>
                    </div>

                    <a-descriptions :column="2" bordered size="small">
                      <a-descriptions-item label="方案综合等级">
                        <a-tag size="small" :color="accEditorData.summary.schemeColor">{{ accEditorData.summary.schemeGrade }}</a-tag>
                        <span class="dc-meta" style="margin-left:6px;">合格率 {{ accEditorData.summary.qrPct }}%（{{ accEditorData.summary.qualified }}/{{ accEditorData.summary.evalTotal }}）</span>
                      </a-descriptions-item>
                      <a-descriptions-item label="平均 NSE / 水位 RMSE">
                        <strong>{{ accEditorData.summary.avgNse }}</strong>
                        <span class="dc-meta"> / {{ accEditorData.summary.avgWaterRmse }} m</span>
                      </a-descriptions-item>
                      <a-descriptions-item label="参评分布">
                        <span>甲 {{ accEditorData.summary.counts.A }} · 乙 {{ accEditorData.summary.counts.B }} · 丙 {{ accEditorData.summary.counts.C }} · 不合格 {{ accEditorData.summary.counts.fail }}</span>
                      </a-descriptions-item>
                      <a-descriptions-item label="剔除与无实测">
                        <span>复盘剔除 {{ accEditorData.summary.excludedTotal }} 站 · 无实测 {{ accEditorData.summary.unEvalTotal }} 站</span>
                      </a-descriptions-item>
                      <a-descriptions-item label="核对时段">{{ accEditorData.windowText }}</a-descriptions-item>
                      <a-descriptions-item label="主要误差原因">
                        <span v-if="accEditorData.summary.causeSummary.length">
                          {{ accEditorData.summary.causeSummary.slice(0, 3).map(x => x.cause + '(' + x.count + ')').join('、') }}
                        </span>
                        <span v-else>整体拟合良好</span>
                      </a-descriptions-item>
                    </a-descriptions>

                    <a-card size="small" title="降雨预报核对">
                      <div class="dc-replay-rain-grid">
                        <div v-for="rc in accEditorData.rainfallChecks" :key="rc.key" class="dc-replay-rain-card">
                          <div class="dc-replay-rain-top">
                            <strong style="font-size:12.5px;">{{ rc.name }}</strong>
                            <a-tag size="small" :color="rc.color">{{ rc.status }}</a-tag>
                          </div>
                          <div class="dc-replay-rain-vals">实 <strong>{{ rc.obsMm }}</strong> / 预 {{ rc.fcMm }} mm</div>
                          <div class="dc-caption">{{ rc.errPct >= 0 ? '+' : '' }}{{ rc.errPct }}% · 峰差 {{ rc.peakShiftH >= 0 ? '+' : '' }}{{ rc.peakShiftH }}h</div>
                        </div>
                      </div>
                    </a-card>

                    <a-card v-if="accEditorData.tideChecks && accEditorData.tideChecks.length" size="small" title="外江潮位预报核对（感潮边界误差剥离）">
                      <div class="dc-replay-tide-grid">
                        <div v-for="tc in accEditorData.tideChecks" :key="tc.key" class="dc-replay-rain-card">
                          <div class="dc-replay-rain-top">
                            <strong style="font-size:12.5px;">{{ tc.name }}</strong>
                            <a-tag size="small" :color="tc.color">{{ tc.status }}</a-tag>
                          </div>
                          <div class="dc-replay-rain-vals">高潮 实 <strong>{{ tc.obsPeak.toFixed(2) }}</strong> / 预 {{ tc.fcPeak.toFixed(2) }} m</div>
                          <div class="dc-caption">
                            峰差 {{ tc.errM >= 0 ? '+' : '' }}{{ tc.errM.toFixed(2) }}m · 相位 {{ tc.phaseErrH >= 0 ? '+' : '' }}{{ tc.phaseErrH }}h · 顶托差 {{ tc.bwDiffH >= 0 ? '+' : '' }}{{ tc.bwDiffH }}h
                          </div>
                        </div>
                      </div>
                    </a-card>

                    <a-card size="small" title="逐站精度评定明细">
                      <div class="pro-toolbar" style="margin-bottom:10px;">
                        <a-space size="small" wrap>
                          <a-input-search v-model="accSearch" size="small" allow-clear placeholder="搜索站点或工程" style="width:190px;" @input="accPage = 1" @clear="accPage = 1" />
                          <a-select v-model="accCategory" :options="accCategoryOptions" size="small" style="width:140px;" @change="accPage = 1" />
                          <a-select v-model="accGrade" size="small" style="width:130px;" @change="accPage = 1">
                            <a-option value="all">全部等级</a-option>
                            <a-option value="甲级">甲级</a-option>
                            <a-option value="乙级">乙级</a-option>
                            <a-option value="丙级">丙级</a-option>
                            <a-option value="不合格">不合格</a-option>
                            <a-option value="复盘剔除">复盘剔除</a-option>
                            <a-option value="不参评">不参评</a-option>
                          </a-select>
                          <a-button v-if="accSearch || accCategory !== 'all' || accGrade !== 'all'" size="small" @click="accSearch = ''; accCategory = 'all'; accGrade = 'all'; accPage = 1">重置</a-button>
                        </a-space>
                        <span class="dc-meta">当前 {{ filteredAccRows.length }} 条（已排除潮汐站）</span>
                      </div>

                      <a-table
                        :data="filteredAccRows"
                        :bordered="false"
                        :scroll="{ x: 1100 }"
                        :row-class="(rec) => rec && rec.excluded ? 'dc-replay-excluded-row' : ''"
                        :pagination="{ current: accPage, pageSize: accPageSize, total: filteredAccRows.length, showTotal: true, showPageSize: true, pageSizeOptions: [8, 10, 20, 50], size: 'small' }"
                        @page-change="(p) => accPage = p"
                        @page-size-change="(sz) => { accPageSize = sz; accPage = 1 }"
                        size="small"
                        row-key="key"
                      >
                        <template #columns>
                          <a-table-column title="站点 / 工程" data-index="name" :width="148" fixed="left" ellipsis tooltip />
                          <a-table-column title="类别" data-index="category" :width="104" ellipsis />
                          <a-table-column title="实测峰值" :width="96">
                            <template #cell="{ record }">
                              <span v-if="record.hasObserved && record.obsMax != null">{{ record.obsMax.toFixed(record.metricKind === 'flow' ? 1 : 2) }} {{ record.unit }}</span>
                              <span v-else class="dc-meta">无实测</span>
                            </template>
                          </a-table-column>
                          <a-table-column title="预报峰值" :width="96">
                            <template #cell="{ record }">
                              <span v-if="record.fcMax != null">{{ record.fcMax.toFixed(record.metricKind === 'flow' ? 1 : 2) }} {{ record.unit }}</span>
                              <span v-else class="dc-meta">—</span>
                            </template>
                          </a-table-column>
                          <a-table-column title="洪峰误差" :width="116">
                            <template #cell="{ record }">
                              <template v-if="record.hasObserved && record.peakErr != null">
                                <span>{{ record.peakErr >= 0 ? '+' : '' }}{{ record.peakErr.toFixed(record.metricKind === 'flow' ? 1 : 2) }}{{ record.unit }}</span>
                                <span v-if="record.relErrPct != null" class="dc-meta"> ({{ record.relErrPct }}%)</span>
                              </template>
                              <span v-else class="dc-meta">—</span>
                            </template>
                          </a-table-column>
                          <a-table-column title="洪量误差 / RMSE" :width="126">
                            <template #cell="{ record }">
                              <span v-if="record.hasObserved && record.metricKind === 'flow' && record.volRelErrPct != null">洪量 {{ record.volRelErrPct }}%</span>
                              <span v-else-if="record.hasObserved && record.rmse != null">RMSE {{ record.rmse.toFixed(2) }}m</span>
                              <span v-else class="dc-meta">—</span>
                            </template>
                          </a-table-column>
                          <a-table-column title="峰现时差" :width="86">
                            <template #cell="{ record }">
                              <span v-if="record.hasObserved && record.timeErr != null">{{ record.timeErr >= 0 ? '+' : '' }}{{ record.timeErr }}h</span>
                              <span v-else class="dc-meta">—</span>
                            </template>
                          </a-table-column>
                          <a-table-column title="NSE" :width="68">
                            <template #cell="{ record }">
                              <strong v-if="record.hasObserved && record.nse != null">{{ record.nse.toFixed(2) }}</strong>
                              <span v-else class="dc-meta">—</span>
                            </template>
                          </a-table-column>
                          <a-table-column title="评定等级" :width="96">
                            <template #cell="{ record }">
                              <a-tooltip :content="record.excluded ? record.excludeReason : record.limitReason">
                                <a-tag size="small" :color="record.effectiveColor">{{ record.effectiveGrade }}</a-tag>
                              </a-tooltip>
                            </template>
                          </a-table-column>
                          <a-table-column title="误差原因" :width="138">
                            <template #cell="{ record }">
                              <a-select
                                v-if="record.hasObserved"
                                :model-value="record.cause"
                                :options="causeOptions"
                                size="mini"
                                style="width:122px;"
                                @change="onCauseChange(record, $event)"
                              />
                              <span v-else class="dc-meta">—</span>
                            </template>
                          </a-table-column>
                          <a-table-column title="操作" :width="108" align="center" fixed="right">
                            <template #cell="{ record }">
                              <a-space size="mini">
                                <a-button size="mini" type="text" @click="openCurveModal(record)">过程</a-button>
                                <a-button
                                  v-if="record.hasObserved"
                                  size="mini"
                                  type="text"
                                  :status="record.excluded ? 'normal' : 'warning'"
                                  @click="toggleExcludeStation(record)"
                                >{{ record.excluded ? '恢复' : '剔除' }}</a-button>
                              </a-space>
                            </template>
                          </a-table-column>
                        </template>
                      </a-table>
                    </a-card>
                  </div>
                </div>
              </div>

              <!-- 视图 A：场次工作台（基础归档 / 调度试算） -->
              <div v-else class="list-md-detail-body">
                <div class="list-md-detail-header">
                  <div class="list-md-detail-header-main">
                    <div class="list-md-detail-heading dc-replay-heading">
                      <div class="dc-replay-event-picker">
                        <a-select
                          v-model="selectedEventId"
                          allow-search
                          size="medium"
                          class="dc-replay-event-select"
                          placeholder="请选择洪水场次"
                          @change="onSelectFloodEvent"
                        >
                          <a-option
                            v-for="opt in floodEventOptions"
                            :key="opt.value"
                            :value="opt.value"
                            :label="opt.label"
                          >
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">
                              <span>{{ opt.label }}</span>
                              <a-tag size="small" :color="opt.statusColor">{{ opt.statusLabel }}</a-tag>
                            </div>
                          </a-option>
                        </a-select>
                      </div>
                      <a-tag size="small" :color="(statusMeta[activeReplay.status] && statusMeta[activeReplay.status].color) || 'gray'">
                        {{ (statusMeta[activeReplay.status] && statusMeta[activeReplay.status].label) || activeReplay.status }}
                      </a-tag>
                      <a-tag v-if="isActiveTypical" size="small" color="gold">典型洪水</a-tag>
                    </div>
                    <a-space size="small" wrap class="list-md-detail-actions">
                      <a-button v-if="activeTab === 'trial'" size="small" @click="openLinkSchemeModal">
                        <template #icon><icon-plus /></template>
                        关联方案
                      </a-button>
                      <a-button size="small" :status="isActiveTypical ? 'warning' : 'normal'" @click="toggleTypicalFlag">
                        <template #icon>
                          <icon-star-fill v-if="isActiveTypical" />
                          <icon-star v-else />
                        </template>
                        {{ isActiveTypical ? '取消典型标记' : '标记典型洪水' }}
                      </a-button>
                      <a-button size="small" @click="openKbPushModal">
                        <template #icon><icon-upload /></template>
                        推送知识库
                      </a-button>
                      <a-button size="small" @click="openReportModal(false)">
                        <template #icon><icon-file /></template>
                        复盘报告
                      </a-button>
                      <a-button v-if="activeReplay.typicalFloodId" size="small" @click="goTypicalArchive">
                        查看典型档案
                      </a-button>
                      <a-button v-if="activeTab === 'trial'" size="small" type="primary" :disabled="selectedSchemeKeys.length < 2" @click="compareSelectedSchemes">
                        对比 ({{ selectedSchemeKeys.length }})
                      </a-button>
                      <a-popconfirm
                        v-if="activeReplay.status === 'pending' || activeReplay.status === 'reviewing'"
                        content="确认完成本场次洪后复盘？完成后场次状态将更新为「已复盘」。"
                        @ok="completeReplay"
                      >
                        <a-button size="small" type="primary" status="success">
                          <template #icon><icon-check-circle /></template>
                          完成复盘
                        </a-button>
                      </a-popconfirm>
                    </a-space>
                  </div>
                </div>

                <div class="list-md-detail-stack">
                  <!-- 场次实况统计概览（置于 Tab 上方） -->
                  <div class="dc-replay-overview-block">
                    <div class="dc-replay-archive-head">
                      <span class="dc-meta">
                        统计范围：{{ archiveSnap.statStartTime }} ~ {{ archiveSnap.statEndTime }}（历时 {{ archiveSnap.durationHours }} 小时）
                      </span>
                      <a-link :href="'./rainfall-list.html?eventId=' + encodeURIComponent(activeReplay.eventId)">
                        <icon-search style="margin-right:4px;" />数据查询
                      </a-link>
                    </div>
                    <div class="dc-replay-kpi-grid is-five">
                      <div class="dc-replay-kpi-card">
                        <span class="dc-replay-kpi-label">全市实测面雨量</span>
                        <span class="dc-replay-kpi-val">{{ archiveSnap.cityRain.obsMm }} mm</span>
                        <span class="dc-replay-kpi-sub">最大1h {{ archiveSnap.cityRain.max1hMm }}mm · {{ archiveSnap.cityRain.peakTime }}</span>
                      </div>
                      <div class="dc-replay-kpi-card">
                        <span class="dc-replay-kpi-label">余姚站实测最高水位</span>
                        <span class="dc-replay-kpi-val">{{ archiveSnap.waterStats.yyObsMax }} m</span>
                        <span class="dc-replay-kpi-sub">峰现 {{ archiveSnap.waterStats.yyPeakTime }} · 超警 {{ archiveSnap.waterStats.yyOverWarnHrs }}h / 超保 {{ archiveSnap.waterStats.yyOverEnsureHrs }}h</span>
                      </div>
                      <div class="dc-replay-kpi-card">
                        <span class="dc-replay-kpi-label">四明湖最高水位 / 拦蓄削峰</span>
                        <span class="dc-replay-kpi-val">{{ archiveSnap.waterStats.smhObsMax }} m</span>
                        <span class="dc-replay-kpi-sub">拦洪 {{ archiveSnap.benefitStats.resStorageWan }} 万m³ · 削峰 {{ archiveSnap.benefitStats.peakReductionPct }}% · 洪后 {{ archiveSnap.benefitStats.smhPostLevel }}m</span>
                      </div>
                      <div class="dc-replay-kpi-card">
                        <span class="dc-replay-kpi-label">外江最高潮位（{{ archiveSnap.waterStats.tideStation }}）</span>
                        <span class="dc-replay-kpi-val">{{ archiveSnap.waterStats.tidePeak }} m</span>
                        <span class="dc-replay-kpi-sub">峰现 {{ archiveSnap.waterStats.tidePeakTime }} · 高潮顶托约 {{ archiveSnap.waterStats.backwaterHrs }}h</span>
                      </div>
                      <div class="dc-replay-kpi-card">
                        <span class="dc-replay-kpi-label">平原分通道外排总量</span>
                        <span class="dc-replay-kpi-val">{{ archiveSnap.benefitStats.totalOutDrainWan }} 万m³</span>
                        <span class="dc-replay-kpi-sub">北排 {{ archiveSnap.benefitStats.northDrainWan }} · 东排 {{ archiveSnap.benefitStats.eastDrainWan }} 万m³</span>
                      </div>
                    </div>
                  </div>

                  <a-tabs v-model:active-key="activeTab" class="sr-detail-tabs">
                    <!-- ==================== TAB 1（默认选中）：方案复盘（关联已推送方案 + 复盘试算 + 实况优化） ==================== -->
                    <a-tab-pane key="trial" :title="'方案复盘 (' + unifiedSchemeRows.length + ')'">
                      <div class="dc-replay-section">
                        <div class="dc-replay-trial-bar">
                          <span>
                            本场次已关联推送方案 <strong>{{ linkedCount }}</strong> 套 · 完成精度评定 <strong>{{ replayConfirmedStats(activeReplay).confirmed }}/{{ replayConfirmedStats(activeReplay).total }}</strong> 方案 · 复盘试算 / 实况优化 <strong>{{ trialOnlyCount }}</strong> 套
                          </span>
                        </div>

                        <a-table
                          :data="schemeTreeRows.parents"
                          :bordered="false"
                          :pagination="false"
                          size="small"
                          row-key="schemeKey"
                          :expandable="{ expandedRowKeys: expandedSchemeKeys, width: 32 }"
                          class="dc-replay-scheme-table"
                          @expand="onSchemeExpand"
                        >
                          <template #columns>
                            <a-table-column title="选" :width="40" align="center">
                              <template #cell="{ record }">
                                <a-checkbox
                                  :model-value="selectedSchemeKeys.includes(record.schemeKey)"
                                  @change="toggleSelectScheme(record.schemeKey)"
                                />
                              </template>
                            </a-table-column>
                            <a-table-column title="预报调度方案">
                              <template #cell="{ record }">
                                <div class="dc-replay-scheme-title-row">
                                  <strong class="dc-replay-scheme-name">{{ record.name }}</strong>
                                  <a-tag size="small" :color="record.kindColor">{{ record.kindLabel }}</a-tag>
                                </div>
                                <div class="dc-caption">{{ record.subLine }}</div>
                              </template>
                            </a-table-column>
                            <a-table-column title="方案统计" :width="196">
                              <template #cell="{ record }">
                                <div class="dc-replay-obs-cell">
                                  <span>
                                    余姚 <strong>{{ record.yuyaoPeak != null ? record.yuyaoPeak.toFixed(2) : '—' }}</strong>m · 丈亭 <strong>{{ record.zhangtingPeak != null ? record.zhangtingPeak.toFixed(2) : '—' }}</strong>m
                                  </span>
                                  <span class="dc-replay-obs-meta">预报面雨量 {{ record.fcRainMm != null ? record.fcRainMm.toFixed(1) : '—' }} mm</span>
                                </div>
                              </template>
                            </a-table-column>
                            <a-table-column title="同期实况统计" :width="196">
                              <template #cell="{ record }">
                                <div class="dc-replay-obs-cell">
                                  <span>
                                    余姚 <strong>{{ record.obsYuyaoPeak != null ? record.obsYuyaoPeak.toFixed(2) : '—' }}</strong>m · 丈亭 <strong>{{ record.obsZhangtingPeak != null ? record.obsZhangtingPeak.toFixed(2) : '—' }}</strong>m
                                  </span>
                                  <span class="dc-replay-obs-meta">实测面雨量 {{ record.obsRainMm != null ? record.obsRainMm.toFixed(1) : '—' }} mm</span>
                                </div>
                              </template>
                            </a-table-column>
                            <a-table-column title="精度评定" :width="96">
                              <template #cell="{ record }">
                                <div class="dc-replay-child-acc">
                                  <a-tag size="small" :color="record.accColor">{{ record.accGrade }}</a-tag>
                                </div>
                              </template>
                            </a-table-column>
                            <a-table-column title="总结状态" :width="96">
                              <template #cell="{ record }">
                                <div class="dc-replay-child-acc">
                                  <a-tag size="small" :color="record.hasSummary ? 'green' : 'gray'">
                                    {{ record.hasSummary ? '已总结' : '待总结' }}
                                  </a-tag>
                                </div>
                              </template>
                            </a-table-column>
                            <a-table-column title="操作" :width="226" align="right">
                              <template #cell="{ record }">
                                <div class="dc-replay-row-ops is-right">
                                  <a-button size="mini" type="outline" @click="openAccuracyEditor(record)">精度评定</a-button>
                                  <a-button size="mini" type="text" @click="openSummaryModal(record)">复盘总结</a-button>
                                  <a-button size="mini" type="text" @click="openOptModal(record.schemeKey)">优化</a-button>
                                  <a-button size="mini" type="text" @click="viewSchemeInDiagnosis(record)">成果</a-button>
                                  <a-popconfirm content="确认移除该关联方案？" type="warning" @ok="removeSchemeRow(record)">
                                    <a-button size="mini" type="text" status="danger">移除</a-button>
                                  </a-popconfirm>
                                </div>
                              </template>
                            </a-table-column>
                          </template>

                          <template #expand-row="{ record }">
                            <div class="f2-expand-box">
                              <div v-if="record.trialChildren && record.trialChildren.length" class="dc-replay-child-list">
                                <div class="dc-replay-child-head">
                                  <span></span>
                                  <span>优化 / 反算方案</span>
                                  <span>方案统计（含较实测压峰）</span>
                                  <span>同期实况统计</span>
                                  <span style="text-align:right;">操作</span>
                                </div>
                                <div v-for="child in record.trialChildren" :key="child.schemeKey" class="dc-replay-child-row">
                                  <a-checkbox
                                    :model-value="selectedSchemeKeys.includes(child.schemeKey)"
                                    @change="toggleSelectScheme(child.schemeKey)"
                                  />
                                  <div class="dc-replay-child-main">
                                    <div class="dc-replay-scheme-title-row">
                                      <strong class="dc-replay-scheme-name">{{ child.name }}</strong>
                                      <a-tag size="small" :color="child.kindColor">{{ child.kindLabel }}</a-tag>
                                    </div>
                                  </div>
                                  <div class="dc-replay-obs-cell">
                                    <span>
                                      余姚 <strong>{{ child.yuyaoPeak != null ? child.yuyaoPeak.toFixed(2) : '—' }}</strong>m · 丈亭 <strong>{{ child.zhangtingPeak != null ? child.zhangtingPeak.toFixed(2) : '—' }}</strong>m
                                    </span>
                                    <span class="dc-replay-obs-meta">
                                      较实测：余姚
                                      <b v-if="child.diffVsObsYuyao != null" :class="child.diffVsObsYuyao <= 0 ? 'dc-replay-delta-good' : 'dc-replay-delta-bad'" style="margin-left:0;">{{ child.diffVsObsYuyao > 0 ? '+' : '' }}{{ child.diffVsObsYuyao.toFixed(2) }}</b>
                                      <template v-else>—</template>m · 丈亭
                                      <b v-if="child.diffVsObsZhangting != null" :class="child.diffVsObsZhangting <= 0 ? 'dc-replay-delta-good' : 'dc-replay-delta-bad'" style="margin-left:0;">{{ child.diffVsObsZhangting > 0 ? '+' : '' }}{{ child.diffVsObsZhangting.toFixed(2) }}</b>
                                      <template v-else>—</template>m
                                    </span>
                                  </div>
                                  <div class="dc-replay-obs-cell">
                                    <span>
                                      余姚 <strong>{{ child.obsYuyaoPeak != null ? child.obsYuyaoPeak.toFixed(2) : '—' }}</strong>m · 丈亭 <strong>{{ child.obsZhangtingPeak != null ? child.obsZhangtingPeak.toFixed(2) : '—' }}</strong>m
                                    </span>
                                    <span class="dc-replay-obs-meta">实测面雨量 {{ child.obsRainMm != null ? child.obsRainMm.toFixed(1) : '—' }} mm</span>
                                  </div>
                                  <div class="dc-replay-row-ops is-right">
                                    <a-button size="mini" type="text" @click="viewSchemeInDiagnosis(child)">成果</a-button>
                                    <a-button size="mini" type="text" @click="openSavePresetModal(child)">存预案</a-button>
                                    <a-popconfirm content="确认删除该试算方案？" type="warning" @ok="removeSchemeRow(child)">
                                      <a-button size="mini" type="text" status="danger">删除</a-button>
                                    </a-popconfirm>
                                  </div>
                                </div>
                              </div>
                              <div v-else class="f2-expand-empty">
                                <span class="dc-caption">暂无基于「{{ record.name }}」生成的优化或反算试算</span>
                                <a-space size="mini">
                                  <a-button size="mini" type="outline" @click="openOptModal(record.schemeKey)">调度优化</a-button>
                                  <a-button size="mini" type="outline" @click="openRevModal(record.schemeKey)">目标反算</a-button>
                                </a-space>
                              </div>
                            </div>
                          </template>
                        </a-table>

                        <div v-if="schemeTreeRows.orphans.length" class="dc-replay-obs-section">
                          <div class="dc-replay-obs-section-head">
                            <span>基于实况数据（降雨入流）优化方案（{{ schemeTreeRows.orphans.length }} 套）</span>
                          </div>
                          <div class="dc-replay-child-head">
                            <span></span>
                            <span>实况优化方案</span>
                            <span>方案统计（含较实测压峰）</span>
                            <span>同期实况统计</span>
                            <span style="text-align:right;">操作</span>
                          </div>
                          <div v-for="record in schemeTreeRows.orphans" :key="record.schemeKey" class="dc-replay-child-row">
                            <a-checkbox
                              :model-value="selectedSchemeKeys.includes(record.schemeKey)"
                              @change="toggleSelectScheme(record.schemeKey)"
                            />
                            <div class="dc-replay-child-main">
                              <div class="dc-replay-scheme-title-row">
                                <strong class="dc-replay-scheme-name">{{ record.name }}</strong>
                                <a-tag size="small" :color="record.kindColor">{{ record.kindLabel }}</a-tag>
                              </div>
                              <div class="dc-caption">{{ record.subLine }}</div>
                            </div>
                            <div class="dc-replay-obs-cell">
                              <span>
                                余姚 <strong>{{ record.yuyaoPeak != null ? record.yuyaoPeak.toFixed(2) : '—' }}</strong>m · 丈亭 <strong>{{ record.zhangtingPeak != null ? record.zhangtingPeak.toFixed(2) : '—' }}</strong>m
                              </span>
                              <span class="dc-replay-obs-meta">
                                较实测：余姚
                                <b v-if="record.diffVsObsYuyao != null" :class="record.diffVsObsYuyao <= 0 ? 'dc-replay-delta-good' : 'dc-replay-delta-bad'" style="margin-left:0;">{{ record.diffVsObsYuyao > 0 ? '+' : '' }}{{ record.diffVsObsYuyao.toFixed(2) }}</b>
                                <template v-else>—</template>m · 丈亭
                                <b v-if="record.diffVsObsZhangting != null" :class="record.diffVsObsZhangting <= 0 ? 'dc-replay-delta-good' : 'dc-replay-delta-bad'" style="margin-left:0;">{{ record.diffVsObsZhangting > 0 ? '+' : '' }}{{ record.diffVsObsZhangting.toFixed(2) }}</b>
                                <template v-else>—</template>m
                              </span>
                            </div>
                            <div class="dc-replay-obs-cell">
                              <span>
                                余姚 <strong>{{ record.obsYuyaoPeak != null ? record.obsYuyaoPeak.toFixed(2) : '—' }}</strong>m · 丈亭 <strong>{{ record.obsZhangtingPeak != null ? record.obsZhangtingPeak.toFixed(2) : '—' }}</strong>m
                              </span>
                              <span class="dc-replay-obs-meta">实测面雨量 {{ record.obsRainMm != null ? record.obsRainMm.toFixed(1) : '—' }} mm</span>
                            </div>
                            <div class="dc-replay-row-ops is-right">
                              <a-button size="mini" type="text" @click="viewSchemeInDiagnosis(record)">成果</a-button>
                              <a-button size="mini" type="text" @click="openSavePresetModal(record)">存预案</a-button>
                              <a-popconfirm content="确认删除该试算方案？" type="warning" @ok="removeSchemeRow(record)">
                                <a-button size="mini" type="text" status="danger">删除</a-button>
                              </a-popconfirm>
                            </div>
                          </div>
                        </div>
                      </div>
                    </a-tab-pane>

                    <!-- ==================== TAB 2：基础归档（预警发布 → 应急响应 → 关联调令 → 工程调度） ==================== -->
                    <a-tab-pane key="archive" title="基础归档">
                      <div class="dc-replay-section">
                        <!-- 1. 预警发布记录 -->
                        <a-card size="small">
                          <template #title>预警发布记录（{{ (archiveSnap.warningRecords || []).length }} 条）</template>
                          <template #extra><a-link href="./field-warning-release.html">预警发布</a-link></template>
                          <a-table v-if="archiveSnap.warningRecords && archiveSnap.warningRecords.length" :data="archiveSnap.warningRecords" :bordered="false" :pagination="false" size="small" row-key="id">
                            <template #columns>
                              <a-table-column title="预警类别" data-index="category" :width="104" />
                              <a-table-column title="预警等级" :width="100">
                                <template #cell="{ record }">
                                  <a-tag size="small" :color="record.levelColor">{{ record.level }}</a-tag>
                                </template>
                              </a-table-column>
                              <a-table-column title="发布单位" data-index="publisher" :width="124" />
                              <a-table-column title="有效时段" data-index="timeRange" :width="225" ellipsis tooltip />
                              <a-table-column title="预警内容 / 依据" data-index="text" ellipsis tooltip />
                              <a-table-column title="状态" :width="78" align="center">
                                <template #cell="{ record }">
                                  <a-tag size="small" :color="record.active ? 'green' : 'gray'">{{ record.active ? '生效中' : '已解除' }}</a-tag>
                                </template>
                              </a-table-column>
                            </template>
                          </a-table>
                          <a-empty v-else description="本场次暂无预警发布记录" />
                        </a-card>

                        <!-- 2. 应急响应记录（紧跟预警发布记录下方） -->
                        <a-card size="small">
                          <template #title>应急响应记录（{{ (archiveSnap.responseRecords || []).length }} 条）</template>
                          <template #extra><a-link href="./field-emergency-response.html">应急响应</a-link></template>
                          <a-table v-if="archiveSnap.responseRecords && archiveSnap.responseRecords.length" :data="archiveSnap.responseRecords" :bordered="false" :pagination="false" size="small" row-key="id">
                            <template #columns>
                              <a-table-column title="发布单位" data-index="publisher" :width="126" />
                              <a-table-column title="响应等级" :width="112">
                                <template #cell="{ record }">
                                  <a-tag size="small" :color="respLevelColor(record.shortLevel)">{{ record.level }}</a-tag>
                                </template>
                              </a-table-column>
                              <a-table-column title="动作" data-index="actionLabel" :width="66" align="center" />
                              <a-table-column title="起止时间" data-index="timeRange" :width="230" ellipsis tooltip />
                              <a-table-column title="启动 / 调整依据" data-index="basis" ellipsis tooltip />
                              <a-table-column title="状态" :width="78" align="center">
                                <template #cell="{ record }">
                                  <a-tag size="small" :color="record.active ? 'green' : 'gray'">{{ record.active ? '生效中' : '已结束' }}</a-tag>
                                </template>
                              </a-table-column>
                            </template>
                          </a-table>
                          <a-empty v-else description="本场次暂无关联应急响应记录" />
                        </a-card>

                        <!-- 3. 关联调令 -->
                        <a-card size="small">
                          <template #title>关联调令（{{ archiveSnap.orders.length }} 份）</template>
                          <template #extra><a-link href="./forecast2-orders.html">调令管理</a-link></template>
                          <a-table v-if="archiveSnap.orders.length" :data="archiveSnap.orders" :bordered="false" :pagination="false" size="small" row-key="id">
                            <template #columns>
                              <a-table-column title="调令号" data-index="orderNo" :width="178">
                                <template #cell="{ record }">
                                  <a-link @click="openOrderDetailModal(record)">{{ record.orderNo }}</a-link>
                                </template>
                              </a-table-column>
                              <a-table-column title="调令标题" data-index="title" ellipsis tooltip />
                              <a-table-column title="生效时间" data-index="effectiveTime" :width="142" />
                              <a-table-column title="状态" :width="82">
                                <template #cell="{ record }">
                                  <a-tag size="small" :color="record.status === 'active' ? 'green' : 'gray'">{{ record.status === 'active' ? '生效中' : '已结束' }}</a-tag>
                                </template>
                              </a-table-column>
                              <a-table-column title="操作" :width="72" align="center">
                                <template #cell="{ record }">
                                  <a-button size="mini" type="text" @click="openOrderDetailModal(record)">查看</a-button>
                                </template>
                              </a-table-column>
                            </template>
                          </a-table>
                          <a-empty v-else description="本场次暂无关联正式调令" />
                        </a-card>

                        <!-- 4. 工程调度记录（与工程调度 v6 对齐：4 类标准操作 + 开启孔数/机组 + 数据来源 + 累计排量 + 水量复核） -->
                        <a-card size="small">
                          <template #title>工程调度记录（{{ archiveSnap.dispatchList.length }} 处）</template>
                          <template #extra><a-link href="./field-project-dispatch.html">工程调度</a-link></template>
                          <a-table
                            :data="archiveSnap.dispatchList"
                            :bordered="false"
                            :pagination="{ current: dispatchPage, pageSize: dispatchPageSize, total: archiveSnap.dispatchList.length, showTotal: true, showPageSize: true, pageSizeOptions: [5, 10, 20], size: 'small' }"
                            @page-change="(p) => dispatchPage = p"
                            @page-size-change="(sz) => { dispatchPageSize = sz; dispatchPage = 1 }"
                            size="small"
                            row-key="projName"
                          >
                            <template #columns>
                              <a-table-column title="工程名称" data-index="projName" :width="136" />
                              <a-table-column title="类型" :width="74">
                                <template #cell="{ record }">
                                  <a-tag size="small" :color="projTypeColor(record.projType)">{{ projTypeLabel(record.projType) }}</a-tag>
                                </template>
                              </a-table-column>
                              <a-table-column title="操作次数" :width="84"><template #cell="{ record }">{{ record.opCount }} 次</template></a-table-column>
                              <a-table-column title="末次工况">
                                <template #cell="{ record }">
                                  <a-space size="mini" wrap>
                                    <a-tag size="small" :color="record.lastOpColor || 'gray'">{{ record.lastOpType || record.lastAction }}</a-tag>
                                    <span v-if="(record.lastOpType || record.lastAction) !== '关闭' && record.totalCount" class="dc-caption">
                                      {{ record.lastOpenCount || 0 }}/{{ record.totalCount }} {{ record.unitWord || '孔' }}
                                    </span>
                                    <span class="dc-caption">{{ record.lastTime }}</span>
                                  </a-space>
                                </template>
                              </a-table-column>
                              <a-table-column title="数据来源" :width="96">
                                <template #cell="{ record }">
                                  <a-tag size="small" :color="record.sourceColor || 'gray'">{{ record.sourceLabel || '人工录入' }}</a-tag>
                                </template>
                              </a-table-column>
                              <a-table-column title="累计下泄/排量" :width="126"><template #cell="{ record }"><strong>{{ record.totalVol }}</strong> 万m³</template></a-table-column>
                              <a-table-column title="水量复核" :width="86">
                                <template #cell="{ record }">
                                  <a-tag size="small" :color="record.reviewed ? 'green' : 'orange'">{{ record.reviewed ? '已复核' : '待复核' }}</a-tag>
                                </template>
                              </a-table-column>
                            </template>
                          </a-table>
                        </a-card>

                        <a-descriptions :column="2" bordered size="small">
                          <a-descriptions-item label="最高应急响应">{{ archiveSnap.responsePeak }}</a-descriptions-item>
                          <a-descriptions-item label="归档登记">{{ activeReplay.archivedBy || '王立群' }} · {{ activeReplay.archivedAt || '—' }}</a-descriptions-item>
                        </a-descriptions>
                      </div>
                    </a-tab-pane>
                  </a-tabs>
                </div>
              </div>
            </a-card>
          </div>
        </div>

        <!-- 弹窗1：新建复盘（自动带入场次起止时间与关联方案，支持人工调整） -->
        <a-modal v-model:visible="createModal.visible" title="新建洪后复盘" width="580px" ok-text="创建复盘" @ok="submitCreateReplay">
          <a-form layout="vertical" size="small">
            <a-form-item label="关联台风 / 洪水场次" required>
              <div style="width:100%;">
                <a-select v-model="createModal.eventId" allow-search placeholder="请选择台风或洪水场次" @change="syncCreateEventDefaults($event)">
                  <a-option v-for="ev in events" :key="ev.id" :value="ev.id" :label="ev.name + '（' + ev.code + '）'">
                    {{ ev.name }}（{{ ev.code }}）
                  </a-option>
                </a-select>
                <div v-if="createSelectedEventMeta" class="dc-replay-event-window">
                  <span>场次起止时间：<strong>{{ createSelectedEventMeta.startTime }} ~ {{ createSelectedEventMeta.endTime }}</strong></span>
                  <a-tag size="small" :color="createSelectedEventMeta.hasEnd ? 'gray' : 'arcoblue'">
                    {{ createSelectedEventMeta.hasEnd ? '已结束' : '进行中' }}
                  </a-tag>
                </div>
              </div>
            </a-form-item>
            <a-form-item label="雨量统计起止时间段" required>
              <div class="dc-replay-range-row">
                <a-date-picker
                  v-model="createModal.statStartTime"
                  show-time
                  format="YYYY-MM-DD HH:mm"
                  value-format="YYYY-MM-DD HH:mm"
                  placeholder="统计开始时间"
                  style="flex:1;"
                />
                <span class="dc-meta">~</span>
                <a-date-picker
                  v-model="createModal.statEndTime"
                  show-time
                  format="YYYY-MM-DD HH:mm"
                  value-format="YYYY-MM-DD HH:mm"
                  placeholder="统计结束时间"
                  style="flex:1;"
                />
              </div>
            </a-form-item>
            <a-form-item label="关联预报调度方案" style="margin-bottom:0;">
              <div style="width:100%;">
                <a-select
                  v-model="createModal.schemeKeys"
                  multiple
                  allow-clear
                  allow-search
                  :max-tag-count="3"
                  placeholder="自动匹配该场次方案，可手动增补或取消"
                >
                  <a-option v-for="opt in allFormalSchemeOptions" :key="opt.value" :value="opt.value" :label="opt.label">
                    {{ opt.label }}
                  </a-option>
                </a-select>
                <div class="dc-caption" style="margin-top:4px;">
                  {{ createModal.schemeKeys.length ? ('已自动关联该场次 ' + createModal.schemeKeys.length + ' 套预报调度方案，可手动增补或取消。') : '该场次暂无自动匹配方案，可手动下拉选择关联。' }}
                </div>
              </div>
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 弹窗2：关联方案管理 -->
        <a-modal v-model:visible="linkModal.visible" title="关联预报调度方案" width="560px" ok-text="保存关联" @ok="submitLinkSchemes">
          <a-form layout="vertical" size="small">
            <a-form-item label="选择本场次需纳入复盘的预报调度方案（支持多选）" style="margin-bottom:0;">
              <a-select v-model="linkModal.selectedKeys" multiple allow-search placeholder="请选择方案">
                <a-option v-for="opt in allFormalSchemeOptions" :key="opt.value" :value="opt.value" :label="opt.label">
                  {{ opt.label }}
                </a-option>
              </a-select>
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 弹窗3：单方案「复盘总结」录入弹窗（每个已推送调度方案独立维护） -->
        <a-modal
          v-model:visible="summaryModal.visible"
          :title="'复盘总结 · ' + summaryModal.schemeName"
          width="620px"
          ok-text="保存总结"
          @ok="submitSummaryModal"
        >
          <a-form layout="vertical" size="small">
            <a-form-item label="水雨情实况与预报偏差">
              <a-textarea v-model="summaryModal.situation" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="简述该方案预见期内的实测雨潮与预报偏差情况" />
            </a-form-item>
            <a-form-item label="调度执行效果评估">
              <a-textarea v-model="summaryModal.dispatchEffect" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="评估水库预泄拦洪与平原闸泵排涝的实际削峰控水效果" />
            </a-form-item>
            <a-form-item label="存在问题与薄弱环节">
              <a-textarea v-model="summaryModal.issues" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="记录测站故障、工程执行偏差或防洪短板" />
            </a-form-item>
            <a-form-item label="模型率定与预案改进建议" style="margin-bottom:0;">
              <a-textarea v-model="summaryModal.suggestions" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="提出后续预泄流量、泵站开机水位或模型参数率定建议" />
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 抽屉4：调度优化（与「四预研判」水库、重点闸泵二次调度入参 1:1 对齐，支持点击水库详细配置五模式） -->
        <a-drawer
          :visible="optimizeDrawer.visible"
          title="调度优化 · 二次调度入参设置"
          width="min(560px, 94vw)"
          @cancel="optimizeDrawer.visible = false"
        >
          <div class="f2-opt-banner">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;width:100%;">
              <a-radio-group v-model="optimizeDrawer.optMode" type="button" size="small" @change="onOptModeChange">
                <a-radio value="scheme" :disabled="!linkedBaseOptions.length">基于预报调度方案</a-radio>
                <a-radio value="observed">基于实况数据（降雨入流）</a-radio>
              </a-radio-group>
              <a-tag size="small" :color="optimizeDrawer.optMode === 'observed' ? 'green' : 'arcoblue'">
                {{ optimizeDrawer.optMode === 'observed' ? '实况降雨入流' : optScopeLabel }}
              </a-tag>
            </div>

            <template v-if="optimizeDrawer.optMode === 'scheme'">
              <div v-if="linkedBaseOptions.length" style="display:flex;align-items:center;gap:8px;width:100%;">
                <span style="flex:0 0 auto;color:var(--color-text-2);">参照方案</span>
                <a-select v-model="optimizeDrawer.baseKey" allow-search size="mini" :options="linkedBaseOptions" style="flex:1;" @change="onOptBaseChange" />
              </div>
              <span class="f2-sub-meta">锁定「{{ optBaseRow ? optBaseRow.name : '—' }}」对应实测降雨、潮位边界与初态，调整水库与闸泵调度入参生成优化方案</span>
            </template>

            <template v-else>
              <div class="dc-replay-obs-win-row">
                <span style="flex:0 0 auto;color:var(--color-text-2);">实况时段</span>
                <a-date-picker
                  v-model="optimizeDrawer.obsStartTime"
                  show-time
                  format="YYYY-MM-DD HH:mm"
                  value-format="YYYY-MM-DD HH:mm"
                  size="mini"
                  style="width:166px;"
                />
                <span class="dc-meta">至</span>
                <a-date-picker
                  v-model="optimizeDrawer.obsEndTime"
                  show-time
                  format="YYYY-MM-DD HH:mm"
                  value-format="YYYY-MM-DD HH:mm"
                  size="mini"
                  style="width:166px;"
                />
                <a-button size="mini" type="outline" @click="alignOptObsToEvent">对齐场次</a-button>
              </div>
              <div v-if="optObservedPreview" class="dc-replay-obs-strip">
                <div class="dc-replay-obs-chip">
                  <span>实测面雨量</span>
                  <strong>{{ optObservedPreview.obsRainMm }} mm</strong>
                </div>
                <div class="dc-replay-obs-chip">
                  <span>估算入库峰</span>
                  <strong>{{ optObservedPreview.obsInflowPeak }} m³/s</strong>
                </div>
                <div class="dc-replay-obs-chip">
                  <span>余姚实测峰</span>
                  <strong>{{ optObservedPreview.yyObsMax }} m</strong>
                </div>
                <div class="dc-replay-obs-chip">
                  <span>丈亭实测峰</span>
                  <strong>{{ optObservedPreview.ztObsMax }} m</strong>
                </div>
              </div>
            </template>
          </div>

          <div class="f2-opt-toolbar">
            <div style="flex:1;min-width:220px;">
              <div style="font-size:12px;color:var(--color-text-2);margin-bottom:4px;">新调度方案名称 <span style="color:#f53f3f;">*</span></div>
              <a-input v-model="optimizeDrawer.runName" size="small" placeholder="请输入复盘优化方案名称" />
            </div>
            <a-space size="small" wrap>
              <a-tag size="small" :color="optimizeChangedCount ? 'orange' : 'gray'">已调整 {{ optimizeChangedCount }} 项</a-tag>
              <a-button size="small" @click="resetOptimizeParams">恢复原方案参数</a-button>
            </a-space>
          </div>

          <a-tabs v-model:active-key="optimizeDrawer.activeTab" size="small">
            <a-tab-pane v-if="optShowResTabs" key="reservoir" :title="'水库 (' + optimizeDrawer.resItems.length + ')'">
              <div
                v-for="r in optimizeDrawer.resItems"
                :key="'opt-res-' + r.key"
                class="f2-quick-gp-card"
              >
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:4px;">
                  <a-space size="mini">
                    <strong>{{ r.name }}</strong>
                    <a-tag size="small" color="arcoblue">{{ optResModeLabelMap[r.mode] || r.mode }}</a-tag>
                    <a-tag v-if="isOptResChanged(r)" size="small" color="orange">已改</a-tag>
                  </a-space>
                  <a-button size="mini" type="outline" @click="openOptResEditor(r)">
                    <template #icon><icon-edit /></template>
                    详细配置
                  </a-button>
                </div>

                <div class="f2-quick-res-kv">
                  <div class="f2-quick-res-kv-row">
                    <span class="f2-quick-res-kv-label">起调水位</span>
                    <span class="f2-quick-res-kv-val">{{ Number(r.curLevel).toFixed(2) }} m（汛限 {{ r.floodLimit }} m）</span>
                  </div>
                  <div class="f2-quick-res-kv-row">
                    <span class="f2-quick-res-kv-label">引用预案</span>
                    <span class="f2-quick-res-kv-val">{{ r.sourceSchemeName || '自定义参数' }}</span>
                  </div>
                  <div class="f2-quick-res-kv-row">
                    <span class="f2-quick-res-kv-label">调度参数</span>
                    <span class="f2-quick-res-kv-val">{{ optResSummary(r) }}</span>
                  </div>
                </div>

                <div v-if="optResIssues(r).length" class="f2-quick-res-err">
                  <icon-exclamation-circle /> {{ optResIssues(r)[0] }}
                </div>
              </div>
            </a-tab-pane>

            <a-tab-pane v-if="optShowPlainTabs" key="gatepump" :title="'重点闸泵 (' + optGatePumpList.length + ')'">
              <div
                v-for="item in optGatePumpList"
                :key="'opt-' + item.kind + '-' + item.row.key"
                class="f2-quick-gp-card"
              >
                <div class="f2-quick-gp-head">
                  <strong class="f2-quick-gp-name">{{ item.row.name }}</strong>
                  <a-tag
                    v-if="(item.kind === 'pump' && (Boolean(item.row.enabled) !== Boolean(item.row.origEnabled) || Number(item.row.startLevel) !== Number(item.row.origStartLevel) || Number(item.row.designFlow) !== Number(item.row.origDesignFlow))) || (item.kind === 'gate' && (Boolean(item.row.enabled) !== Boolean(item.row.origEnabled) || Number(item.row.opening) !== Number(item.row.origOpening) || Number(item.row.holes) !== Number(item.row.origHoles)))"
                    size="mini"
                    color="orange"
                  >已改</a-tag>
                </div>
                <div v-if="item.row.statusText" class="f2-quick-gp-status">
                  <span
                    v-for="(part, idx) in item.row.statusText.split(' ')"
                    :key="idx"
                    class="f2-quick-gp-status-item"
                  >{{ part }}</span>
                </div>
                <div class="f2-quick-gp-controls">
                  <a-radio-group v-model="item.row.enabled" class="f2-quick-gp-switch" type="button">
                    <a-radio :value="true">开</a-radio>
                    <a-radio :value="false">关</a-radio>
                  </a-radio-group>
                  <template v-if="item.row.enabled && item.kind === 'pump'">
                    <a-input-number v-model="item.row.startLevel" class="f2-quick-gp-input" hide-button :min="0" :max="6" :step="0.1" :precision="1">
                      <template #suffix>(m)开</template>
                    </a-input-number>
                    <a-input-number v-model="item.row.designFlow" class="f2-quick-gp-input f2-quick-gp-input--flow" hide-button :min="0" :max="300" :step="5">
                      <template #suffix>m³/s</template>
                    </a-input-number>
                  </template>
                  <template v-else-if="item.row.enabled && item.kind === 'gate'">
                    <a-input-number v-model="item.row.opening" class="f2-quick-gp-input" hide-button :min="0" :max="6" :step="0.1" :precision="1">
                      <template #suffix>(m)开</template>
                    </a-input-number>
                    <a-input-number
                      v-if="item.row.showHoles"
                      v-model="item.row.holes"
                      class="f2-quick-gp-input f2-quick-gp-input--holes"
                      hide-button
                      :min="0"
                      :max="item.row.totalHoles || 36"
                      :step="1"
                    >
                      <template #suffix>孔</template>
                    </a-input-number>
                  </template>
                </div>
              </div>
            </a-tab-pane>
          </a-tabs>

          <template #footer>
            <a-space>
              <a-button @click="optimizeDrawer.visible = false">取消</a-button>
              <a-button type="primary" :loading="optimizeDrawer.calculating" @click="submitOptTrial">计算并生成新方案</a-button>
            </a-space>
          </template>
        </a-drawer>

        <!-- 嵌套抽屉：单水库完整调度参数设置（复用 DispatchParamForm，与四预研判 1:1 一致） -->
        <a-drawer
          v-if="optResEditorVisible"
          :visible="true"
          width="min(740px, 94vw)"
          :title="optResEditorForm ? ('水库调度参数 · ' + optResEditorForm.projectName) : '水库调度参数'"
          unmount-on-close
          @cancel="closeOptResEditor"
        >
          <a-form v-if="optResEditorForm" :model="optResEditorForm" layout="vertical">
            <a-row :gutter="14">
              <a-col :span="14">
                <a-form-item label="复用单工程调度预案">
                  <a-select
                    v-model="optResEditorSchemeRef"
                    :options="optResEditorSchemeOptions"
                    placeholder="选择本库单工程预案快速带入"
                    allow-clear
                    @change="applyOptEditorScheme"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="10">
                <a-form-item label="起调水位（m）" required asterisk-position="end">
                  <a-input-number
                    v-model="optResEditorForm.curLevel"
                    :min="optResEditorForm.deadLevel"
                    :max="optResEditorForm.checkLevel"
                    :step="0.05"
                    :precision="2"
                    style="width:100%;"
                  />
                </a-form-item>
              </a-col>
            </a-row>

            <a-form-item label="调度模式" required asterisk-position="end">
              <a-radio-group v-model="optResEditorForm.mode" type="button" @change="onOptEditorModeChange">
                <a-radio v-for="option in optResModeOptions" :key="option.value" :value="option.value">{{ option.label }}</a-radio>
              </a-radio-group>
            </a-form-item>

            <dispatch-param-form :scheme="optResEditorForm" :facility-options="optResEditorFacilities" />
          </a-form>

          <template #footer>
            <a-space>
              <a-button @click="closeOptResEditor">取消</a-button>
              <a-button type="primary" @click="saveOptResEditor">保存并应用</a-button>
            </a-space>
          </template>
        </a-drawer>

        <!-- 弹窗5：目标反算试算（与四预研判控制对象表 1:1 对齐） -->
        <a-modal v-model:visible="revModal.visible" :title="revModalTitle" width="720px" @cancel="revModal.visible = false">
          <a-form layout="vertical" size="small">
            <a-row :gutter="12">
              <a-col v-if="linkedBaseOptions.length" :span="12">
                <a-form-item label="参照方案实测时段">
                  <a-select v-model="revModal.baseKey" :options="linkedBaseOptions" @change="onRevBaseChange" />
                </a-form-item>
              </a-col>
              <a-col :span="linkedBaseOptions.length ? 12 : 24">
                <a-form-item label="方案名称" required>
                  <a-input v-model="revModal.name" placeholder="请输入复盘反算方案名称" />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>

          <a-alert :type="revSelectedCount === 0 || revSelectedCount > 2 ? 'warning' : 'info'" :closable="false" style="margin-bottom:10px;">
            锁定该时段实测降雨、潮位与初始工况，勾选控制点并设定最高水位上限反推调度过程。已选 <strong>{{ revSelectedCount }}</strong> 项，建议勾选 1～2 项。
          </a-alert>

          <a-table :data="revModal.targets" :bordered="true" :pagination="false" size="small" row-key="key" style="margin-bottom:10px;">
            <template #columns>
              <a-table-column title="启用" :width="56" align="center">
                <template #cell="{ record }">
                  <a-checkbox v-model="record.enabled" />
                </template>
              </a-table-column>
              <a-table-column title="控制对象" :width="115">
                <template #cell="{ record }">
                  <strong>{{ record.name }}</strong>
                </template>
              </a-table-column>
              <a-table-column title="当前方案最高水位" :width="135">
                <template #cell="{ record }">
                  <strong>{{ Number(record.currentMax).toFixed(2) }} m</strong>
                </template>
              </a-table-column>
              <a-table-column title="防洪特征参考" data-index="refText" :width="200" />
              <a-table-column title="目标控制最高水位（≤ m）" :width="165">
                <template #cell="{ record }">
                  <a-input-number
                    v-model="record.targetMax"
                    :disabled="!record.enabled"
                    size="small"
                    :min="record.min"
                    :max="record.max"
                    :step="record.step"
                    :precision="2"
                    style="width:128px;"
                  />
                </template>
              </a-table-column>
            </template>
          </a-table>

          <a-form layout="vertical" size="small">
            <a-form-item label="备注" style="margin-bottom:0;">
              <a-input v-model="revModal.note" placeholder="选填" />
            </a-form-item>
          </a-form>

          <template #footer>
            <a-space>
              <a-button @click="revModal.visible = false">取消</a-button>
              <a-button type="primary" :disabled="revSelectedCount === 0" @click="submitRevTrial">开始反算计算</a-button>
            </a-space>
          </template>
        </a-modal>

        <!-- 弹窗6：沉淀为调度预案（支持新建预案或迭代既有预案版本） -->
        <a-modal v-model:visible="presetModal.visible" title="沉淀为联合调度预案" width="560px" ok-text="确认沉淀入库" @ok="submitSavePreset">
          <a-alert v-if="presetModal.isReverseSource" type="warning" :closable="false" style="margin-bottom:10px;">
            该方案来自目标反算候选，建议结合工程规程做一次正算复核后再审定启用。
          </a-alert>
          <a-form layout="vertical" size="small">
            <a-form-item label="沉淀方式">
              <a-radio-group v-model="presetModal.depositMode" type="button">
                <a-radio value="create">新建联合调度预案（v1.0）</a-radio>
                <a-radio value="iterate" :disabled="!presetModal.scenarios.length">迭代既有预案版本</a-radio>
              </a-radio-group>
            </a-form-item>

            <template v-if="presetModal.depositMode === 'create'">
              <a-row :gutter="12">
                <a-col :span="14">
                  <a-form-item label="预案名称" required><a-input v-model="presetModal.name" /></a-form-item>
                </a-col>
                <a-col :span="10">
                  <a-form-item label="入库状态">
                    <a-select v-model="presetModal.status" :options="[{ label: '待审定', value: 'draft' }, { label: '直接启用', value: 'active' }]" />
                  </a-form-item>
                </a-col>
              </a-row>
            </template>

            <template v-else>
              <a-form-item label="目标联合调度预案" required>
                <a-select v-model="presetModal.targetScenarioId" :options="presetModal.scenarios" @change="syncReplayPresetNextVer" />
              </a-form-item>
              <a-row :gutter="12">
                <a-col :span="14">
                  <a-form-item label="升级幅度">
                    <a-radio-group v-model="presetModal.bumpKind" type="button" size="small" @change="syncReplayPresetNextVer">
                      <a-radio value="minor">小版本修订</a-radio>
                      <a-radio value="major">大版本换版</a-radio>
                    </a-radio-group>
                  </a-form-item>
                </a-col>
                <a-col :span="10">
                  <a-form-item label="升级后版本号" required>
                    <a-input v-model="presetModal.nextVersion" />
                  </a-form-item>
                </a-col>
              </a-row>
              <a-form-item label="版本迭代修订说明" required>
                <a-input v-model="presetModal.changeLog" placeholder="请说明复盘沉淀迭代的参数与阈值变化" />
              </a-form-item>
            </template>

            <a-form-item label="适用条件（雨量级 / 底水 / 潮位组合）"><a-input v-model="presetModal.applicableCond" placeholder="如：过程面雨量 120～200mm，外江高潮位 2.8～3.3m" /></a-form-item>
            <a-form-item label="禁用条件 / 转会商边界"><a-input v-model="presetModal.prohibitedCond" placeholder="如：骨干泵站检修或潮位超 3.5m 时禁用" /></a-form-item>
            <a-form-item label="调度目标与预案说明" style="margin-bottom:0;"><a-textarea v-model="presetModal.desc" :auto-size="{ minRows: 2, maxRows: 3 }" /></a-form-item>
          </a-form>
        </a-modal>

        <!-- 弹窗6B：推送经验候选至水利知识平台 -->
        <a-modal v-model:visible="kbPushModal.visible" title="推送复盘经验至水利知识平台" width="560px" ok-text="推送至审核待办" @ok="submitKbPush">
          <a-form layout="vertical" size="small">
            <a-form-item label="建议归类" required>
              <a-select v-model="kbPushModal.target">
                <a-option value="历史场景">历史场景</a-option>
                <a-option value="调度规则">调度规则</a-option>
                <a-option value="工程运维">工程运维</a-option>
                <a-option value="模型率定">模型率定</a-option>
              </a-select>
            </a-form-item>
            <a-form-item label="经验摘要" required>
              <a-input v-model="kbPushModal.summary" placeholder="一句话概括本场次核心调度或率定经验" />
            </a-form-item>
            <a-form-item label="证据与详细内容" style="margin-bottom:0;">
              <a-textarea v-model="kbPushModal.detail" :auto-size="{ minRows: 4, maxRows: 7 }" />
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 弹窗7：逐站实测与预报过程对比图 -->
        <a-modal :visible="Boolean(curveModal)" :title="curveModal ? curveModal.title : ''" width="760px" :footer="false" @cancel="curveModal = null">
          <template v-if="curveModal && curveModal.record">
            <a-descriptions :column="2" bordered size="small" style="margin-bottom:10px;">
              <a-descriptions-item label="评定等级">
                <a-tag size="small" :color="curveModal.record.effectiveColor">{{ curveModal.record.effectiveGrade }}</a-tag>
              </a-descriptions-item>
              <a-descriptions-item label="实测 / 预报峰">
                {{ curveModal.record.hasObserved && curveModal.record.obsMax != null ? curveModal.record.obsMax : '无实测' }} / {{ curveModal.record.fcMax }} {{ curveModal.record.unit }}
              </a-descriptions-item>
              <a-descriptions-item :label="curveModal.record.metricKind === 'flow' ? '洪峰 / 洪量误差' : '峰差 / RMSE'">
                <span v-if="curveModal.record.hasObserved && curveModal.record.metricKind === 'flow'">
                  {{ curveModal.record.relErrPct }}% / {{ curveModal.record.volRelErrPct }}%
                </span>
                <span v-else-if="curveModal.record.hasObserved">
                  {{ curveModal.record.peakErr >= 0 ? '+' : '' }}{{ curveModal.record.peakErr }}m / {{ curveModal.record.rmse }}m
                </span>
                <span v-else>—</span>
              </a-descriptions-item>
              <a-descriptions-item label="NSE / 原因">
                {{ curveModal.record.hasObserved ? curveModal.record.nse : '—' }} · {{ curveModal.record.cause || '未标注' }}
              </a-descriptions-item>
            </a-descriptions>
            <forecast2-g2-chart :spec="curveModal.chartSpec" :height="250" aria-label="逐站实测与预报过程对比图" />
            <div class="dc-caption" style="margin-top:6px;">
              全预见期（0 ~ {{ curveModal.leadMax }}h）完整核对；实线为实测过程，虚线为原方案预报过程。
            </div>
          </template>
        </a-modal>

        <!-- 弹窗8：评定规则说明（GB/T 22482-2008） -->
        <a-modal v-model:visible="ruleModalVisible" title="预报精度评定规则（GB/T 22482-2008）" width="840px" :footer="false">
          <a-alert type="info" :closable="false" style="margin-bottom:10px;">
            依据《水文情报预报规范》（GB/T 22482-2008）全预见期评定：单站按 <strong>木桶原则</strong> 取各指标最低等级；<strong>潮汐站</strong>、<strong>无实测站</strong>及<strong>复盘剔除站</strong>不计入合格率分母。
          </a-alert>
          <a-table
            :data="accuracyRules.waterGrades.map((w, i) => ({
              grade: w.grade,
              color: w.color,
              nseRule: w.nseMin > 0 ? '≥ ' + w.nseMin.toFixed(2) : '< 0.50',
              waterErr: Number.isFinite(w.peakErrMax) ? '≤ ' + w.peakErrMax.toFixed(2) + ' m' : '> 0.35 m',
              flowPeakErr: Number.isFinite(accuracyRules.flowGrades[i].relErrPctMax) ? '≤ ' + accuracyRules.flowGrades[i].relErrPctMax + '%' : '> 30%',
              flowVolErr: Number.isFinite(accuracyRules.flowGrades[i].volErrPctMax) ? '≤ ' + accuracyRules.flowGrades[i].volErrPctMax + '%' : '> 30%',
              timeErr: Number.isFinite(w.timeErrMax) ? '≤ ' + w.timeErrMax + ' h' : '> 5 h',
            }))"
            :bordered="true"
            :pagination="false"
            size="small"
            style="margin-bottom:10px;"
          >
            <template #columns>
              <a-table-column title="等级" :width="85">
                <template #cell="{ record }"><a-tag size="small" :color="record.color">{{ record.grade }}</a-tag></template>
              </a-table-column>
              <a-table-column title="确定性系数 (NSE)" data-index="nseRule" />
              <a-table-column title="水位峰差 |ΔZp|" data-index="waterErr" />
              <a-table-column title="流量洪峰误差" data-index="flowPeakErr" />
              <a-table-column title="流量洪量误差" data-index="flowVolErr" />
              <a-table-column title="峰现时差 |ΔTp|" data-index="timeErr" />
            </template>
          </a-table>
          <a-descriptions :column="1" bordered size="small">
            <a-descriptions-item label="方案综合等级">
              综合 <strong>合格率（乙级及以上站数 / 有效参评站数）</strong> 与 <strong>参评平均 NSE</strong> 就低定级：甲级（≥85% 且 NSE ≥0.90）、乙级（≥70% 且 NSE ≥0.70）、丙级（≥60% 且 NSE ≥0.50）、待校准（低于丙级）。
            </a-descriptions-item>
            <a-descriptions-item label="标准版本与实测调取">
              现行采用 <strong>GB/T 22482-2008</strong>，已预留 <strong>GB/T 22482-2026</strong>（2027-02-01 实施）口径扩展；实测水雨潮数据按各方案起报时段直接从数据整编清洗库调取，外江潮位预报误差在评定页单列核对。
            </a-descriptions-item>
            <a-descriptions-item label="单一真源机制">
              在「洪后复盘」逐方案核定后，评定结论锁定并自动供「四预研判 > 精度评定」只读回显。
            </a-descriptions-item>
          </a-descriptions>
        </a-modal>

        <!-- 弹窗9：洪后复盘报告（A4 预览 / 在线编辑 / 打印 PDF / 导出 Word） -->
        <a-modal v-model:visible="reportModal.visible" title="洪后复盘报告" width="960px" :mask-closable="false" :unmount-on-close="true">
          <template v-if="reportModal.form">
            <div class="dc-between" style="margin-bottom:12px;">
              <a-radio-group v-model="reportModal.mode" type="button" size="small">
                <a-radio value="preview">A4 预览</a-radio>
                <a-radio value="edit">在线编辑</a-radio>
              </a-radio-group>
              <a-space size="small">
                <a-button size="small" @click="openReportModal(true)">同步最新数据</a-button>
                <a-button size="small" @click="printReportPdf">打印 / 另存 PDF</a-button>
                <a-button size="small" type="outline" @click="exportReportWord">导出 Word</a-button>
              </a-space>
            </div>

            <div v-if="reportModal.mode === 'preview'" class="dc-doc-preview">
              <div class="dc-replay-doc-title">{{ reportModal.form.title }}</div>
              <div class="dc-doc-sub">报告编号：{{ reportModal.form.docNo }}　｜　编制单位：{{ reportModal.form.compileUnit }}</div>
              <div class="dc-replay-doc-line"></div>
              <table class="dc-doc-tbl">
                <tr>
                  <td class="k" style="width:16%;">洪水场次</td><td style="width:34%;">{{ reportModal.form.eventName }}</td>
                  <td class="k" style="width:16%;">统计时段</td><td style="width:34%;">{{ reportModal.form.timeRange }}</td>
                </tr>
                <tr>
                  <td class="k">复盘方案核定</td><td>{{ reportModal.form.schemeCountLabel }}</td>
                  <td class="k">编制人 / 时间</td><td>{{ reportModal.form.compiledBy }} · {{ reportModal.form.compiledAt }}</td>
                </tr>
              </table>

              <div class="dc-doc-sec">一、场次水雨情实况与历史告警（统计时段）</div>
              <div class="dc-doc-box">{{ reportModal.form.sec1Situation }}</div>
              <table v-if="reportModal.form.periodRainfall && reportModal.form.periodRainfall.length" class="dc-doc-tbl">
                <thead>
                  <tr><th>统计区域</th><th>累计实测面雨量(mm)</th><th>最大1h雨强(mm/h)</th><th>最大24h雨量(mm)</th><th>雨峰时刻</th></tr>
                </thead>
                <tbody>
                  <tr v-for="rc in reportModal.form.periodRainfall" :key="rc.key + rc.name">
                    <td>{{ rc.name }}</td><td><strong>{{ rc.obsMm }}</strong></td><td>{{ rc.max1hMm }}</td><td>{{ rc.max24hMm }}</td><td>{{ rc.peakTime }}</td>
                  </tr>
                </tbody>
              </table>
              <table v-if="reportModal.form.warningRecords && reportModal.form.warningRecords.length" class="dc-doc-tbl">
                <thead>
                  <tr><th>预警类别</th><th>预警等级</th><th>发布单位</th><th>有效时段</th><th>预警内容</th></tr>
                </thead>
                <tbody>
                  <tr v-for="w in reportModal.form.warningRecords" :key="w.id">
                    <td>{{ w.category }}</td><td><strong>{{ w.level }}</strong></td><td>{{ w.publisher }}</td><td>{{ w.timeRange }}</td><td>{{ w.text }}</td>
                  </tr>
                </tbody>
              </table>

              <div class="dc-doc-sec">二、已推送方案预报精度评定汇总</div>
              <div class="dc-doc-box">{{ reportModal.form.sec2Accuracy }}</div>
              <table v-if="reportModal.form.schemeGrades && reportModal.form.schemeGrades.length" class="dc-doc-tbl">
                <thead>
                  <tr><th>已推送方案</th><th>起报时段</th><th>评定等级</th><th>合格率</th><th>平均 NSE</th><th>主要误差原因</th></tr>
                </thead>
                <tbody>
                  <tr v-for="g in reportModal.form.schemeGrades" :key="g.name + g.window">
                    <td>{{ g.name }}</td><td>{{ g.window }}</td><td><strong>{{ g.grade }}</strong></td><td>{{ g.qrPct }}</td><td>{{ g.avgNse }}</td><td>{{ g.causes }}</td>
                  </tr>
                </tbody>
              </table>

              <div class="dc-doc-sec">三、工程调度与复盘试算分析</div>
              <div class="dc-doc-box">{{ reportModal.form.sec3Dispatch }}</div>
              <table v-if="reportModal.form.dispatchList && reportModal.form.dispatchList.length" class="dc-doc-tbl">
                <thead>
                  <tr><th>工程名称</th><th>操作次数</th><th>末次状态 / 时间</th><th>累计下泄/排量(万m³)</th><th>复核</th></tr>
                </thead>
                <tbody>
                  <tr v-for="d in reportModal.form.dispatchList" :key="d.projName">
                    <td>{{ d.projName }}</td><td>{{ d.opCount }} 次</td><td>{{ d.lastAction }}（{{ d.lastTime }}）</td><td>{{ d.totalVol }}</td><td>{{ d.reviewed ? '已复核' : '待复核' }}</td>
                  </tr>
                </tbody>
              </table>

              <div class="dc-doc-sec">四、存在问题与薄弱环节</div>
              <div class="dc-doc-box">{{ reportModal.form.sec4Issues }}</div>

              <div class="dc-doc-sec">五、模型率定与预案优化建议</div>
              <div class="dc-doc-box">{{ reportModal.form.sec5Suggestions }}</div>
            </div>

            <a-form v-else layout="vertical" size="small">
              <a-row :gutter="12">
                <a-col :span="12"><a-form-item label="报告标题"><a-input v-model="reportModal.form.title" /></a-form-item></a-col>
                <a-col :span="12"><a-form-item label="报告编号"><a-input v-model="reportModal.form.docNo" /></a-form-item></a-col>
              </a-row>
              <a-form-item label="一、场次水雨情实况"><a-textarea v-model="reportModal.form.sec1Situation" :auto-size="{ minRows: 2, maxRows: 5 }" /></a-form-item>
              <a-form-item label="二、已推送方案预报精度评定汇总"><a-textarea v-model="reportModal.form.sec2Accuracy" :auto-size="{ minRows: 2, maxRows: 5 }" /></a-form-item>
              <a-form-item label="三、工程调度与复盘试算分析"><a-textarea v-model="reportModal.form.sec3Dispatch" :auto-size="{ minRows: 2, maxRows: 5 }" /></a-form-item>
              <a-form-item label="四、存在问题与薄弱环节"><a-textarea v-model="reportModal.form.sec4Issues" :auto-size="{ minRows: 2, maxRows: 5 }" /></a-form-item>
              <a-form-item label="五、模型率定与预案优化建议" style="margin-bottom:0;"><a-textarea v-model="reportModal.form.sec5Suggestions" :auto-size="{ minRows: 2, maxRows: 5 }" /></a-form-item>
            </a-form>
          </template>
          <template #footer>
            <a-space>
              <a-button @click="reportModal.visible = false">关闭</a-button>
              <a-button type="primary" @click="saveReportDraft">保存报告</a-button>
            </a-space>
          </template>
        </a-modal>

        <!-- 弹窗10：关联调令详情（只读查看） -->
        <a-modal
          :visible="Boolean(orderDetailModal)"
          :title="orderDetailModal ? ('调令详情 · ' + orderDetailModal.orderNo) : '调令详情'"
          width="740px"
          :footer="false"
          @cancel="orderDetailModal = null"
        >
          <template v-if="orderDetailModal">
            <a-descriptions :column="2" bordered size="small" style="margin-bottom:12px;">
              <a-descriptions-item label="调令号"><strong>{{ orderDetailModal.orderNo }}</strong></a-descriptions-item>
              <a-descriptions-item label="状态">
                <a-tag size="small" :color="orderDetailModal.status === 'active' ? 'green' : 'gray'">
                  {{ orderDetailModal.status === 'active' ? '生效中' : '已结束' }}
                </a-tag>
              </a-descriptions-item>
              <a-descriptions-item label="调令标题" :span="2">{{ orderDetailModal.title }}</a-descriptions-item>
              <a-descriptions-item label="签发单位">{{ orderDetailModal.issuer || '—' }}</a-descriptions-item>
              <a-descriptions-item label="下达方式">{{ orderDetailModal.issueMethod || '—' }}</a-descriptions-item>
              <a-descriptions-item label="生效时间">{{ orderDetailModal.effectiveTime || '—' }}</a-descriptions-item>
              <a-descriptions-item label="结束时间">{{ orderDetailModal.endedTime || (orderDetailModal.status === 'active' ? '生效中' : '—') }}</a-descriptions-item>
              <a-descriptions-item label="关联场次">{{ orderDetailModal.eventName || activeReplay.eventName }}</a-descriptions-item>
              <a-descriptions-item label="登记人 / 时间">{{ orderDetailModal.createdBy || '王立群' }} · {{ orderDetailModal.createdAt || '—' }}</a-descriptions-item>
              <a-descriptions-item label="补充说明" :span="2">
                <div style="white-space:pre-wrap;line-height:1.6;">{{ orderDetailModal.orderText || orderDetailModal.remark || '—' }}</div>
              </a-descriptions-item>
            </a-descriptions>

            <a-card v-if="orderDetailModal.items && orderDetailModal.items.length" size="small" title="涉及工程与调度要求" style="margin-bottom:12px;">
              <a-table :data="orderDetailModal.items" :bordered="false" :pagination="false" size="small" row-key="id">
                <template #columns>
                  <a-table-column title="工程名称" data-index="projName" :width="136" />
                  <a-table-column title="类型" :width="72">
                    <template #cell="{ record }">
                      <a-tag size="small" :color="projTypeColor(record.projType)">{{ projTypeLabel(record.projType) }}</a-tag>
                    </template>
                  </a-table-column>
                  <a-table-column title="控制要求" data-index="controlTarget" />
                  <a-table-column title="执行时段" data-index="execWindow" :width="150" />
                </template>
              </a-table>
            </a-card>

            <div v-if="orderDetailModal.attachments && orderDetailModal.attachments.length" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12.5px;">
              <span class="dc-meta">附件：</span>
              <a-tag v-for="att in orderDetailModal.attachments" :key="att.id || att.name" size="small" color="arcoblue">
                {{ att.name }}<template v-if="att.sizeText"> ({{ att.sizeText }})</template>
              </a-tag>
            </div>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({ pageKey: 'forecast2/replay', title: '洪后复盘', pageComponent: Page, breadcrumb: true })
})()
