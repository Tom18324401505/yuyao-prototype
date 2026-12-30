/**
 * 预报调度 2.0 · 滚动预报值守台
 * 聚焦：最新一期滚动基线风险盯防、成果可采信核验、同场次多起报时刻演变趋势对照、实测偏差告警监控、
 * 自动滚动策略配置及洪水场次联动触发；与「现场工作 > 预警发布」严格职责分离。
 */
;(function () {
  const S = window.Forecast2Store
  const FT = window.FieldTyphoonStore
  const WATCH_KEY = 'yy.forecast2.watch.v1'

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

  const TARGET_OPTIONS = [
    { value: 'fs-yy',  group: '河道重点站', kind: 'focus',     name: '余姚',       unit: 'm' },
    { value: 'fs-zt',  group: '河道重点站', kind: 'focus',     name: '丈亭',       unit: 'm' },
    { value: 'fs-ssx', group: '河道重点站', kind: 'focus',     name: '蜀山闸下',   unit: 'm' },
    { value: 'fs-hmd', group: '河道重点站', kind: 'focus',     name: '河姆渡',     unit: 'm' },
    { value: 'fs-jjd', group: '河道重点站', kind: 'focus',     name: '菁江渡',     unit: 'm' },
    { value: 'fs-kfq', group: '河道重点站', kind: 'focus',     name: '开丰桥',     unit: 'm' },
    { value: 'res-smh', group: '重点水库',  kind: 'reservoir', key: 'smh', name: '四明湖水库', unit: 'm' },
    { value: 'res-lh',  group: '重点水库',  kind: 'reservoir', key: 'lh',  name: '梁辉水库',   unit: 'm' },
    { value: 'res-lb',  group: '重点水库',  kind: 'reservoir', key: 'lb',  name: '陆埠水库',   unit: 'm' },
    { value: 'res-sxk', group: '重点水库',  kind: 'reservoir', key: 'sxk', name: '双溪口水库', unit: 'm' },
  ]

  const ISSUE_COLORS = ['#86909C', '#14C9C9', '#722ED1', '#165DFF', '#F53F3F', '#FF7D00']

  function pad(v) { return String(v).padStart(2, '0') }
  function parseTs(str) {
    const ms = Date.parse(String(str || '2026-08-10 18:00').replace(' ', 'T'))
    return Number.isFinite(ms) ? ms : Date.parse('2026-08-10T18:00:00')
  }
  function fmtStamp(ms) {
    const d = new Date(ms)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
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
          id: 'ROLL-0810-0600',
          eventId: 'ty-5',
          t0: '2026-08-10 06:00',
          leadHours: 72,
          triggerLabel: '整点定时滚动',
          rainSource: '宁波气象',
          rainTotalMm: 111.8,
          rainScaleDelta: 0.93,
          rainShiftDelta: 1,
          preReleaseFlow: 30,
          surgeDelta: -0.04,
          status: 'success',
          reviewed: true,
          reviewNote: '台风路径微调北偏，维持监测',
          changeNote: '宁波气象调增降雨 +9.2mm，主雨带略提前 1h',
          taskId: 'T-20260810-1800',
          runId: 'AUTO-1800',
        },
        {
          id: 'ROLL-0810-1200',
          eventId: 'ty-5',
          t0: '2026-08-10 12:00',
          leadHours: 72,
          triggerLabel: '场次加密滚动',
          rainSource: '宁波气象',
          rainTotalMm: 119.5,
          rainScaleDelta: 0.97,
          rainShiftDelta: 0,
          preReleaseFlow: 30,
          surgeDelta: 0.0,
          status: 'success',
          reviewed: true,
          reviewNote: '入汛限提示已下发值班记录',
          changeNote: '实测水情同步更新，余姚底水抬升 +0.06m，雨量调增 +7.7mm',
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
      if (raw && raw.policy && raw.issuesByEvent) return raw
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

  const Page = {
    name: 'Forecast2WatchPage',
    props: {
      initialEventId: { type: String, default: '' },
    },
    emits: ['events-updated'],
    components: {
      Forecast2G2Chart: window.Forecast2G2Chart,
    },
    data() {
      const state = S.loadState()
      const events = S.getFloodEvents()
      const watchStore = loadWatchStore()
      const firstEv = (this.initialEventId && events.find((e) => e.id === this.initialEventId))
        || events[0]
        || { id: 'ty-5', name: '烟花', code: '202631', startTime: '2026-08-10 08:00', autoForecast: true, intervalHours: 6 }
      if (!watchStore.issuesByEvent[firstEv.id]) {
        watchStore.issuesByEvent[firstEv.id] = buildSeedIssuesForEvent(firstEv)
        saveWatchStore(watchStore)
      }
      const initIssues = watchStore.issuesByEvent[firstEv.id] || []
      return {
        state,
        events,
        watchStore,
        eventId: firstEv.id,
        activeTab: 'risk', // risk | evolution | deviation
        leveeFilter: 'all',
        // 多期演变状态
        evoTarget: 'fs-yy',
        evoSelectedIds: initIssues.filter((x) => x.status === 'success').slice(-4).map((x) => x.id),
        evoShowObserved: true,
        // 实测偏差状态
        devFilter: 'all',
        devSelectedKey: 'fs-yy',
        // 策略配置抽屉
        policyVisible: false,
        policyDraft: S.clone(watchStore.policy),
        // 新增洪水场次弹窗
        eventModalVisible: false,
        eventForm: {
          name: '',
          code: '',
          startTime: '2026-08-14 08:00',
          endTime: '',
          autoForecast: true,
          intervalHours: 3,
          runNow: true,
        },
        // 转发起预报(专家)分流弹窗
        expertModalVisible: false,
        expertRouteMode: 'rules', // rules | boundary
        viewSource: (state && state.pushedPlan) ? 'pushed' : 'rolling', // pushed | rolling
        isRollingNow: false,
        targetOptions: TARGET_OPTIONS,
      }
    },
    watch: {
      initialEventId(val) {
        if (val && val !== this.eventId) {
          this.events = S.getFloodEvents()
          this.onEventChange(val)
        }
      },
    },
    mounted() {
      if (!window.__WORKPLACE_HOST__ && this.$root && 'showFooter' in this.$root) this.$root.showFooter = false
      this._bundleCache = {}
    },
    computed: {
      policy() {
        return this.watchStore.policy || DEFAULT_POLICY
      },
      currentEvent() {
        return this.events.find((e) => e.id === this.eventId) || this.events[0] || { id: 'ty-5', name: '烟花', code: '202631', autoForecast: true, intervalHours: 6 }
      },
      eventIssues() {
        const list = this.watchStore.issuesByEvent[this.eventId]
        return Array.isArray(list) ? list : []
      },
      latestIssue() {
        const list = this.eventIssues
        return list.length ? list[list.length - 1] : null
      },
      activeValidIssue() {
        const list = this.eventIssues
        for (let i = list.length - 1; i >= 0; i -= 1) {
          if (list[i].status === 'success') return list[i]
        }
        return this.latestIssue
      },
      latestFailedFallback() {
        return Boolean(this.latestIssue && this.latestIssue.status !== 'success' && this.activeValidIssue && this.activeValidIssue.id !== this.latestIssue.id)
      },
      pushedPlan() {
        const p = this.state && this.state.pushedPlan
        if (!p || !p.taskId || !p.runId) return null
        if (p.eventId && this.eventId && p.eventId !== this.eventId) return null
        const found = S.findTaskAndRun(this.state, p.taskId, p.runId)
        if (!found || !found.task || !found.run) return null
        return { meta: p, task: found.task, run: found.run }
      },
      showingPushed() {
        return Boolean(this.pushedPlan && this.viewSource === 'pushed')
      },
      activeSchemeName() {
        if (this.showingPushed) {
          return `${this.pushedPlan.meta.taskName} · ${this.pushedPlan.meta.runName}`
        }
        const issue = this.activeValidIssue
        if (!issue) return ''
        const eventName = (this.currentEvent && this.currentEvent.name) || '洪水'
        const trigger = String(issue.triggerLabel || '')
        const mode = /手动|专家/.test(trigger) ? '手动' : '自动'
        return S.formatTaskName(eventName, issue.leadHours || 72, issue.rainTotalMm, mode, issue.t0)
      },
      activeDisplayT0() {
        if (this.showingPushed) return this.pushedPlan.meta.t0 || '—'
        return this.activeValidIssue ? this.activeValidIssue.t0 : '—'
      },
      nextTriggerLabel() {
        if (!this.policy.enabled) return '自动滚动已暂停'
        const hrs = this.currentEvent && this.currentEvent.autoForecast
          ? Number(this.currentEvent.intervalHours || this.policy.eventIntervalHours || 3)
          : Number(this.policy.routineIntervalHours || 6)
        const baseMs = this.latestIssue ? parseTs(this.latestIssue.t0) : Date.now()
        const nextStr = fmtStamp(baseMs + hrs * 3600000).slice(5, 16)
        return `下次自动滚动 ${nextStr}（每 ${hrs}h）`
      },
      dataCutoffInfo() {
        const t0 = this.activeValidIssue ? this.activeValidIssue.t0 : '2026-08-10 18:00'
        const baseMs = parseTs(t0)
        return {
          rain: fmtStamp(baseMs).slice(5, 16),
          water: fmtStamp(baseMs - 5 * 60000).slice(5, 16),
          tide: fmtStamp(baseMs - 10 * 60000).slice(5, 16),
          eng: fmtStamp(baseMs - 3 * 60000).slice(5, 16),
          validUntil: fmtStamp(baseMs + Number(this.policy.validHours || 6) * 3600000).slice(5, 16),
        }
      },
      // 当前有效方案的全套模型推演成果（优先展示最新推送的预报调度方案，支持切换自动滚动基线）
      activeBundle() {
        if (this.showingPushed) {
          if (!this._bundleCache) this._bundleCache = {}
          const key = `pushed:${this.pushedPlan.meta.taskId}:${this.pushedPlan.meta.runId}:${this.pushedPlan.meta.pushedAt}`
          if (!this._bundleCache[key]) {
            this._bundleCache[key] = S.buildSimulationBundle(this.pushedPlan.task, this.pushedPlan.run)
          }
          return this._bundleCache[key]
        }
        const iss = this.activeValidIssue
        if (!iss) return null
        return this.getBundleForIssue(iss)
      },
      // KPI 汇总数据
      watchKpis() {
        const b = this.activeBundle
        if (!b) {
          return {
            resOverCount: 0, resWorst: '—',
            focusEnsureCount: 0, focusWarnCount: 0, focusWorst: '—',
            leveeHighCount: 0, tideWindowText: '—',
            devAlertCount: 0, devWorstText: '—',
          }
        }
        const resList = b.reservoirs || []
        const resOver = resList.filter((r) => r.stats.riskStatus !== '正常')
        const worstRes = [...resList].sort((a, c) => (c.stats.maxLevel - c.spec.floodLimit) - (a.stats.maxLevel - a.spec.floodLimit))[0]
        const focusList = b.focusStations || []
        const focusEnsure = focusList.filter((s) => Number(s.maxLevel) >= Number(s.ensure))
        const focusWarn = focusList.filter((s) => Number(s.maxLevel) >= Number(s.warn) && Number(s.maxLevel) < Number(s.ensure))
        const worstFocus = [...focusList].sort((a, c) => (c.maxLevel - c.warn) - (a.maxLevel - a.warn))[0]
        const levees = b.leveeSegments || []
        const highLevees = levees.filter((lv) => lv.risk === '重大风险' || lv.risk === '较大风险')
        const tides = b.tideStations || []
        const outletTide = tides.find((td) => td.isOutletGate) || tides[0]
        const nextOutletWin = outletTide && Array.isArray(outletTide.windows)
          ? outletTide.windows.find((w) => w.type === 'drain')
          : null
        const devAlerts = this.deviationRows.filter((d) => d.level === 'alert')
        const worstDev = [...this.deviationRows].sort((a, c) => Math.abs(c.absErr) - Math.abs(a.absErr))[0]
        return {
          resOverCount: resOver.length,
          resWorst: worstRes
            ? `${worstRes.spec.name} ${worstRes.stats.maxLevel}m（${worstRes.stats.overFloodLimit === '未超限' ? '未超汛限' : '超汛限 ' + worstRes.stats.overFloodLimit}）`
            : '暂无超限',
          focusEnsureCount: focusEnsure.length,
          focusWarnCount: focusWarn.length,
          focusWorst: worstFocus
            ? `${worstFocus.name} 最高 ${Number(worstFocus.maxLevel).toFixed(2)}m（警戒 ${Number(worstFocus.warn).toFixed(2)}m / 保证 ${Number(worstFocus.ensure).toFixed(2)}m）`
            : '全线正常',
          leveeHighCount: highLevees.length,
          leveeGeneralCount: levees.filter((lv) => lv.risk === '一般风险').length,
          tideWindowText: outletTide
            ? `${outletTide.gateName || outletTide.name} 下一可自排 ${nextOutletWin ? nextOutletWin.start : '暂受潮顶托'}`
            : '潮位监测正常',
          devAlertCount: devAlerts.length,
          devWorstText: worstDev ? `${worstDev.name} 偏差 ${worstDev.errText}（${worstDev.trend}）` : '拟合良好',
        }
      },
      // Tab 1 水库风险行（带稳定 key）
      reservoirRows() {
        return ((this.activeBundle && this.activeBundle.reservoirs) || []).map((r) => ({
          ...r,
          key: r.spec.key,
        }))
      },
      // Tab 1 堤防过滤
      filteredLevees() {
        const list = (this.activeBundle && this.activeBundle.leveeSegments) || []
        if (this.leveeFilter === 'all') return list
        return list.filter((x) => x.risk === this.leveeFilter)
      },
      // Tab 1 潮位与排涝口门表（直取 simBundle.tideStations 实算序列与窗口）
      tideGateRows() {
        const list = (this.activeBundle && this.activeBundle.tideStations) || []
        return list.map((td, idx) => {
          const t0Pt = (td.series || []).find((p) => p.relHour === 0) || (td.series || [])[0]
          const canDrain = t0Pt ? Boolean(t0Pt.canDrain) : false
          const nextWin = Array.isArray(td.windows) ? td.windows.find((w) => w.type === 'drain') : null
          const nextWindow = nextWin
            ? `${nextWin.start} ~ ${String(nextWin.end || '').slice(6)} (${nextWin.hours}h)`
            : '本段全程顶托'
          return {
            key: td.key || ('td-' + idx),
            name: td.name,
            gateName: td.gateName || '外江控制站',
            outerPeak: S.round(Number(td.maxTide != null ? td.maxTide : (td.totalPeak || 3.05)), 2),
            blockHours: td.backwaterHrs != null ? td.backwaterHrs : 36,
            nextWindow,
            stateLabel: canDrain ? '可自排' : '潮位顶托',
            stateColor: canDrain ? 'green' : 'orange',
          }
        })
      },
      // ==================== Tab 2 多期预报演变趋势对照 ====================
      evoTargetMeta() {
        return TARGET_OPTIONS.find((t) => t.value === this.evoTarget) || TARGET_OPTIONS[0]
      },
      evoSuccessIssues() {
        return this.eventIssues.filter((x) => x.status === 'success')
      },
      evoIssueEntries() {
        const meta = this.evoTargetMeta
        const issues = this.evoSuccessIssues
        if (!issues.length) return []
        const baseMs = parseTs(issues[0].t0)
        return issues.map((iss, idx) => {
          const b = this.getBundleForIssue(iss)
          const t0Ms = parseTs(iss.t0)
          const offsetH = Math.round((t0Ms - baseMs) / 3600000)
          let series = []
          let peakVal = 0
          let peakTime = '—'
          let warnLine = null
          let highLine = null
          let overHrs = 0
          let warnLabel = '警戒水位'
          let highLabel = '保证水位'

          if (meta.kind === 'reservoir') {
            const r = (b.reservoirs || []).find((x) => x.spec.key === meta.key) || (b.reservoirs || [])[0]
            if (r) {
              warnLine = r.spec.floodLimit
              highLine = r.spec.floodHigh
              warnLabel = '汛限水位'
              highLabel = '防洪高水位'
              series = (r.series || []).map((pt) => ({
                absH: offsetH + pt.relHour,
                relHour: pt.relHour,
                time: pt.time,
                short: pt.short,
                val: pt.level,
                obs: pt.observedLevel,
              }))
              peakVal = r.stats.maxLevel
              peakTime = r.stats.maxLevelTime
              overHrs = (r.series || []).filter((p) => p.relHour >= 0 && p.level > warnLine).length
            }
          } else {
            const st = (b.focusStations || []).find((x) => x.key === meta.value) || (b.focusStations || [])[0]
            if (st) {
              warnLine = st.warn
              highLine = st.ensure
              series = (st.series || []).map((pt) => ({
                absH: offsetH + pt.relHour,
                relHour: pt.relHour,
                time: pt.time,
                short: pt.short,
                val: pt.level,
                obs: pt.observed,
              }))
              peakVal = st.maxLevel
              peakTime = st.maxTime
              overHrs = Number(st.overWarnHrs || 0)
            }
          }
          const color = ISSUE_COLORS[idx % ISSUE_COLORS.length]
          const isLatest = idx === issues.length - 1
          return {
            issue: iss,
            idx,
            isLatest,
            color: isLatest ? '#165DFF' : color,
            label: `${fmtShort(iss.t0)}起报${isLatest ? '(最新)' : ''}`,
            shortT0: fmtShort(iss.t0),
            offsetH,
            series,
            peakVal: S.round(peakVal, 2),
            peakTime,
            warnLine,
            highLine,
            warnLabel,
            highLabel,
            overHrs,
          }
        })
      },
      evoTableRows() {
        const list = this.evoIssueEntries
        return list.map((entry, idx) => {
          const prev = idx > 0 ? list[idx - 1] : null
          const rainDelta = prev ? S.round(entry.issue.rainTotalMm - prev.issue.rainTotalMm, 1) : null
          const peakDelta = prev ? S.round(entry.peakVal - prev.peakVal, 2) : null
          let timeShiftText = '基准期'
          if (prev && entry.peakTime && prev.peakTime) {
            const curMs = parseTs('2026-' + entry.peakTime)
            const prevMs = parseTs('2026-' + prev.peakTime)
            const diffH = Math.round((curMs - prevMs) / 3600000)
            timeShiftText = diffH === 0 ? '峰现未变' : (diffH < 0 ? `提前 ${Math.abs(diffH)}h` : `推迟 ${diffH}h`)
          }
          return {
            id: entry.issue.id,
            t0: entry.issue.t0,
            shortT0: entry.shortT0,
            isLatest: entry.isLatest,
            color: entry.color,
            triggerLabel: entry.issue.triggerLabel,
            reviewed: entry.issue.reviewed,
            rainTotalMm: entry.issue.rainTotalMm,
            rainDelta,
            peakVal: entry.peakVal,
            peakDelta,
            peakTime: entry.peakTime,
            timeShiftText,
            overHrs: entry.overHrs,
            changeNote: entry.issue.changeNote,
            taskId: entry.issue.taskId,
            runId: entry.issue.runId,
          }
        })
      },
      evoSummary() {
        const list = this.evoIssueEntries
        if (!list.length) return null
        const first = list[0]
        const prev = list.length >= 2 ? list[list.length - 2] : first
        const latest = list[list.length - 1]
        const rainDiffLast = S.round(latest.issue.rainTotalMm - prev.issue.rainTotalMm, 1)
        const rainDiffFirst = S.round(latest.issue.rainTotalMm - first.issue.rainTotalMm, 1)
        const peakDiffLast = S.round(latest.peakVal - prev.peakVal, 2)
        const peakDiffFirst = S.round(latest.peakVal - first.peakVal, 2)
        const curMs = parseTs('2026-' + latest.peakTime)
        const firstMs = parseTs('2026-' + first.peakTime)
        const shiftFromFirst = Math.round((curMs - firstMs) / 3600000)
        const verdict = peakDiffLast > 0.05
          ? { text: '洪峰持续抬升 · 风险趋重', color: 'red', advice: '建议立即转专家模式加密预泄与强排调优' }
          : peakDiffLast < -0.05
            ? { text: '洪峰回落 · 风险缓和', color: 'green', advice: '可维持当前滚动值守与既定调度预案' }
            : { text: '预报态势趋稳', color: 'arcoblue', advice: '持续盯防实测偏差与外江候潮窗口' }
        return {
          latestRain: latest.issue.rainTotalMm,
          rainDiffLast,
          rainDiffFirst,
          latestPeak: latest.peakVal,
          peakDiffLast,
          peakDiffFirst,
          latestPeakTime: latest.peakTime,
          shiftText: shiftFromFirst === 0 ? '与首报持平' : (shiftFromFirst < 0 ? `较首报提前 ${Math.abs(shiftFromFirst)}h` : `较首报推迟 ${shiftFromFirst}h`),
          verdict,
          warnLine: latest.warnLine,
          highLine: latest.highLine,
          warnLabel: latest.warnLabel,
          highLabel: latest.highLabel,
        }
      },
      evoActiveLegend() {
        const selected = this.evoIssueEntries.filter((e) => this.evoSelectedIds.includes(e.issue.id))
        const items = []
        if (this.evoShowObserved) {
          items.push({ label: '实测过程', color: '#1D2129', dashed: false })
        }
        selected.forEach((e) => {
          items.push({ label: e.label, color: e.color, dashed: true })
        })
        if (this.evoSummary && this.evoSummary.warnLine != null) {
          items.push({ label: `${this.evoSummary.warnLabel}(${this.evoSummary.warnLine}m)`, color: '#FF7D00', dashed: true })
        }
        if (this.evoSummary && this.evoSummary.highLine != null) {
          items.push({ label: `${this.evoSummary.highLabel}(${this.evoSummary.highLine}m)`, color: '#F53F3F', dashed: true })
        }
        return items
      },
      // 多期过程线叠加图（G2 v5 Spec Mode，同一绝对时间轴对齐）
      evoOverlayChartSpec() {
        const selected = this.evoIssueEntries.filter((e) => this.evoSelectedIds.includes(e.issue.id))
        if (!selected.length) return null
        const latest = this.evoIssueEntries[this.evoIssueEntries.length - 1]
        const timeMap = {}
        const allVals = []
        let minH = Infinity
        let maxH = -Infinity
        const lineData = []

        selected.forEach((entry) => {
          entry.series.filter((p) => p.relHour >= 0).forEach((pt) => {
            if (pt.val == null) return
            timeMap[pt.absH] = pt.short
            minH = Math.min(minH, pt.absH)
            maxH = Math.max(maxH, pt.absH)
            allVals.push(pt.val)
            lineData.push({ absH: pt.absH, val: pt.val, time: pt.short, series: entry.label, isLatest: entry.isLatest })
          })
        })

        const obsData = []
        if (this.evoShowObserved && latest) {
          latest.series.filter((p) => p.relHour <= 0 && p.obs != null).forEach((pt) => {
            timeMap[pt.absH] = pt.short
            minH = Math.min(minH, pt.absH)
            maxH = Math.max(maxH, pt.absH)
            allVals.push(pt.obs)
            obsData.push({ absH: pt.absH, val: pt.obs, time: pt.short, series: '实测过程' })
          })
        }
        if (!allVals.length) return null

        const refWarn = latest.warnLine
        const refHigh = latest.highLine
        if (refWarn != null) allVals.push(refWarn)
        if (refHigh != null) allVals.push(refHigh)
        const yMin = S.round(Math.min(...allVals) - 0.25, 2)
        const yMax = S.round(Math.max(...allVals) + 0.30, 2)
        const span = Math.max(12, maxH - minH)
        const step = Math.max(6, Math.round(span / 7 / 3) * 3)
        const xTicks = []
        for (let h = minH; h <= maxH; h += step) xTicks.push(h)

        const colorDomain = []
        const colorRange = []
        selected.forEach((e) => { colorDomain.push(e.label); colorRange.push(e.color) })

        const children = [
          {
            type: 'line',
            data: lineData,
            encode: { x: 'absH', y: 'val', color: 'series' },
            style: { lineWidth: 2, lineDash: [6, 3] },
            tooltip: {
              title: (d) => d.time,
              items: [{ channel: 'y', valueFormatter: (v) => `${Number(v).toFixed(2)} m` }],
            },
          },
        ]
        if (obsData.length) {
          children.push({
            type: 'line',
            data: obsData,
            encode: { x: 'absH', y: 'val' },
            style: { stroke: '#1D2129', lineWidth: 2.5 },
            tooltip: {
              title: (d) => d.time,
              items: [{ channel: 'y', name: '实测水位', valueFormatter: (v) => `${Number(v).toFixed(2)} m` }],
            },
          })
        }
        if (refWarn != null) {
          children.push({
            type: 'lineY',
            data: [{ y: refWarn }],
            encode: { y: 'y' },
            style: { stroke: '#FF7D00', lineWidth: 1.3, lineDash: [4, 3] },
            tooltip: false,
          })
        }
        if (refHigh != null) {
          children.push({
            type: 'lineY',
            data: [{ y: refHigh }],
            encode: { y: 'y' },
            style: { stroke: '#F53F3F', lineWidth: 1.3, lineDash: [4, 3] },
            tooltip: false,
          })
        }

        return {
          type: 'view',
          paddingLeft: 50,
          paddingRight: 18,
          paddingTop: 12,
          paddingBottom: 34,
          scale: {
            x: { domainMin: minH, domainMax: maxH, ticks: xTicks },
            y: { domainMin: yMin, domainMax: yMax, nice: true },
            color: { domain: colorDomain, range: colorRange },
          },
          axis: {
            x: {
              title: false,
              labelAutoHide: true,
              labelAutoRotate: false,
              labelFontSize: 10,
              labelFormatter: (v) => timeMap[Math.round(Number(v))] || `+${v}h`,
            },
            y: { title: '水位(m)', grid: true },
          },
          legend: false,
          interaction: { tooltip: { shared: true } },
          children,
        }
      },
      // 逐期面雨量与洪峰水位演变图
      evoTrendBarSpec() {
        const list = this.evoIssueEntries
        if (!list.length) return null
        const rainMax = Math.max(120, Math.ceil(Math.max(...list.map((x) => x.issue.rainTotalMm)) / 20) * 20 + 20)
        const peaks = list.map((x) => x.peakVal)
        const pMin = S.round(Math.min(...peaks) - 0.35, 2)
        const pMax = S.round(Math.max(...peaks) + 0.35, 2)
        const rows = list.map((x) => {
          const dd = x.shortT0.slice(3, 5)
          const hh = x.shortT0.slice(6, 8)
          return {
            period: `${dd}日${hh}时`,
            rain: x.issue.rainTotalMm,
            peak: x.peakVal,
          }
        })
        return {
          type: 'view',
          paddingLeft: 46,
          paddingRight: 46,
          paddingTop: 14,
          paddingBottom: 34,
          scale: {
            x: { type: 'band', padding: 0.42 },
          },
          axis: {
            x: { title: false, labelFontSize: 11 },
          },
          legend: false,
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'interval',
              data: rows,
              encode: { x: 'period', y: 'rain' },
              scale: { y: { independent: true, domainMin: 0, domainMax: rainMax } },
              axis: { y: { position: 'left', title: '面雨量(mm)', grid: true } },
              style: { fill: '#94BFFF', fillOpacity: 0.72, radiusTopLeft: 3, radiusTopRight: 3, maxWidth: 28 },
              tooltip: { items: [{ channel: 'y', name: '累计面雨量', valueFormatter: (v) => `${v} mm` }] },
            },
            {
              type: 'line',
              data: rows,
              encode: { x: 'period', y: 'peak' },
              scale: { y: { independent: true, domainMin: pMin, domainMax: pMax } },
              axis: { y: { position: 'right', title: '洪峰水位(m)', grid: false } },
              style: { stroke: '#F53F3F', lineWidth: 2.3 },
              tooltip: { items: [{ channel: 'y', name: '预报最高水位', valueFormatter: (v) => `${Number(v).toFixed(2)} m` }] },
            },
            {
              type: 'point',
              data: rows,
              encode: { x: 'period', y: 'peak' },
              scale: { y: { independent: true, domainMin: pMin, domainMax: pMax } },
              axis: { y: false },
              style: { fill: '#F53F3F', r: 4, stroke: '#fff', lineWidth: 1.5 },
              tooltip: false,
            },
          ],
        }
      },
      // ==================== Tab 3 实测偏差告警与精度监控 ====================
      deviationRows() {
        const b = this.activeBundle
        if (!b) return []
        const lvThresh = Number(this.policy.levelDevThreshold || 0.20)
        const rows = []
        const sampleTime = this.activeValidIssue ? fmtShort(this.activeValidIssue.t0) : '08-10 18:00'

        ;(b.focusStations || []).forEach((st, idx) => {
          const t0Pt = (st.series || []).find((p) => p.relHour === 0) || (st.series || [])[0]
          const fcVal = t0Pt ? Number(t0Pt.level) : Number(st.initLevel || 1.35)
          const bias = [0.23, 0.14, -0.09, 0.18, 0.06, -0.21][idx] || 0.05
          const obsVal = S.round(fcVal + bias, 2)
          const absErr = S.round(obsVal - fcVal, 2)
          const level = Math.abs(absErr) >= lvThresh ? 'alert' : Math.abs(absErr) >= lvThresh * 0.65 ? 'watch' : 'normal'
          rows.push({
            key: st.key,
            kind: 'focus',
            name: st.name,
            typeLabel: '河道重点站',
            sampleTime,
            unit: 'm',
            obsVal,
            fcVal: S.round(fcVal, 2),
            absErr,
            errText: `${absErr >= 0 ? '+' : ''}${absErr.toFixed(2)} m`,
            trend: absErr > 0.08 ? '实测持续高于预报' : absErr < -0.08 ? '实测低于预报' : '基本贴合',
            level,
            statusLabel: level === 'alert' ? '超阈告警' : level === 'watch' ? '偏高关注' : '正常',
            statusColor: level === 'alert' ? 'red' : level === 'watch' ? 'orange' : 'green',
            advice: level === 'alert' ? '复核产汇流并转专家修正' : level === 'watch' ? '跟踪下一整点实测对比' : '模型拟合正常',
            series: (st.series || []).filter((p) => p.relHour <= 6 && p.relHour >= -18).map((p, i) => ({
              h: p.relHour,
              time: p.short,
              fc: p.level,
              obs: p.relHour <= 0 ? S.round(Number(p.level) + bias * (0.45 + 0.55 * ((i + 1) / 19)), 2) : null,
            })),
          })
        })

        ;(b.reservoirs || []).forEach((r, idx) => {
          const t0Pt = (r.series || []).find((p) => p.relHour === 0) || (r.series || [])[0]
          const fcVal = t0Pt ? Number(t0Pt.level) : Number(r.spec.startLevel)
          const bias = [0.16, 0.08, -0.05, 0.22][idx] || 0.06
          const obsVal = S.round(fcVal + bias, 2)
          const absErr = S.round(obsVal - fcVal, 2)
          const level = Math.abs(absErr) >= lvThresh ? 'alert' : Math.abs(absErr) >= lvThresh * 0.65 ? 'watch' : 'normal'
          rows.push({
            key: 'res-' + r.spec.key,
            kind: 'reservoir',
            name: r.spec.name,
            typeLabel: '重点水库',
            sampleTime,
            unit: 'm',
            obsVal,
            fcVal: S.round(fcVal, 2),
            absErr,
            errText: `${absErr >= 0 ? '+' : ''}${absErr.toFixed(2)} m`,
            trend: absErr > 0.08 ? '库水位上涨快于预报' : absErr < -0.08 ? '库水位低于预报' : '基本贴合',
            level,
            statusLabel: level === 'alert' ? '超阈告警' : level === 'watch' ? '偏高关注' : '正常',
            statusColor: level === 'alert' ? 'red' : level === 'watch' ? 'orange' : 'green',
            advice: level === 'alert' ? '复核库区面雨量与墒情' : level === 'watch' ? '跟踪入库流量实测变化' : '模型拟合正常',
            series: (r.series || []).filter((p) => p.relHour <= 6 && p.relHour >= -18).map((p, i) => ({
              h: p.relHour,
              time: p.short,
              fc: p.level,
              obs: p.relHour <= 0 ? S.round(Number(p.level) + bias * (0.4 + 0.6 * ((i + 1) / 19)), 2) : null,
            })),
          })
        })
        return rows
      },
      filteredDeviationRows() {
        if (this.devFilter === 'all') return this.deviationRows
        return this.deviationRows.filter((r) => r.level === this.devFilter)
      },
      activeDeviationRow() {
        return this.deviationRows.find((r) => r.key === this.devSelectedKey) || this.deviationRows[0] || null
      },
      deviationChartSpec() {
        const row = this.activeDeviationRow
        if (!row || !row.series || !row.series.length) return null
        const timeMap = {}
        const allVals = []
        const fcPts = []
        const obsPts = []
        row.series.forEach((p) => {
          timeMap[p.h] = p.time
          allVals.push(p.fc)
          fcPts.push({ h: p.h, v: p.fc, time: p.time, s: '自动基线预报' })
          if (p.obs != null) {
            allVals.push(p.obs)
            obsPts.push({ h: p.h, v: p.obs, time: p.time, s: '实测水位' })
          }
        })
        const yMin = S.round(Math.min(...allVals) - 0.18, 2)
        const yMax = S.round(Math.max(...allVals) + 0.18, 2)
        return {
          type: 'view',
          paddingLeft: 48,
          paddingRight: 16,
          paddingTop: 12,
          paddingBottom: 32,
          scale: {
            x: { domainMin: -18, domainMax: 6, ticks: [-18, -12, -6, 0, 6] },
            y: { domainMin: yMin, domainMax: yMax, nice: true },
          },
          axis: {
            x: { title: false, labelFontSize: 10, labelFormatter: (v) => timeMap[Number(v)] || `${v}h` },
            y: { title: '水位(m)', grid: true },
          },
          legend: false,
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'line',
              data: fcPts,
              encode: { x: 'h', y: 'v' },
              style: { stroke: '#165DFF', lineWidth: 2.2, lineDash: [6, 3] },
              tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '自动基线预报', valueFormatter: (v) => `${Number(v).toFixed(2)} m` }] },
            },
            {
              type: 'line',
              data: obsPts,
              encode: { x: 'h', y: 'v' },
              style: { stroke: '#1D2129', lineWidth: 2.4 },
              tooltip: { title: (d) => d.time, items: [{ channel: 'y', name: '实测水位', valueFormatter: (v) => `${Number(v).toFixed(2)} m` }] },
            },
            {
              type: 'lineX',
              data: [{ x: 0 }],
              encode: { x: 'x' },
              style: { stroke: '#FF7D00', lineDash: [4, 3], lineWidth: 1.3 },
              tooltip: false,
            },
          ],
        }
      },
    },
    methods: {
      floodEventLabel(e) {
        const store = window.FieldTyphoonStore
        return store && typeof store.eventDisplayLabel === 'function' ? store.eventDisplayLabel(e) : ((e && e.name) || '')
      },
      fmtShort,
      getBundleForIssue(iss) {
        if (!this._bundleCache) this._bundleCache = {}
        const cacheKey = `${iss.id}:${iss.t0}:${iss.rainTotalMm}:${iss.rainScaleDelta}:${iss.rainShiftDelta}`
        if (this._bundleCache[cacheKey]) return this._bundleCache[cacheKey]
        const ev = this.currentEvent
        const vTask = {
          id: iss.taskId || iss.id,
          name: S.formatTaskName(ev.name, iss.leadHours || 72, iss.rainTotalMm, '自动', iss.t0),
          eventId: ev.id,
          eventName: ev.name,
          scope: this.policy.defaultScope || 'coupled',
          t0: iss.t0,
          leadHours: iss.leadHours || 72,
          stepHours: 1,
          seasonMode: '主汛期（台汛）',
          rainSource: `${iss.rainSource || '宁波气象'}网格预报（累计 ${iss.rainTotalMm}mm）`,
          rainTotalMm: iss.rainTotalMm,
          soilPreset: 'humid',
          evapDaily: 2.4,
          stageT1: 14,
          stageT2: 42,
          districtUniformFactor: 1.0,
        }
        const vRun = {
          id: iss.runId || iss.id,
          name: `${fmtShort(iss.t0)} 自动基线`,
          track: 'auto',
          calcKind: 'forward-base',
          status: 'success',
          preReleaseFlow: iss.preReleaseFlow || 30,
          pumpEarlyOffset: 0,
          rainScaleDelta: iss.rainScaleDelta || 1.0,
          rainShiftDelta: iss.rainShiftDelta || 0,
          surgeDelta: iss.surgeDelta || 0,
        }
        const bundle = S.buildSimulationBundle(vTask, vRun)
        this._bundleCache[cacheKey] = bundle
        return bundle
      },
      onEventChange(evId) {
        this.eventId = evId
        const ev = this.events.find((e) => e.id === evId) || this.currentEvent
        if (!this.watchStore.issuesByEvent[evId]) {
          this.watchStore.issuesByEvent[evId] = buildSeedIssuesForEvent(ev)
          saveWatchStore(this.watchStore)
        }
        const list = this.watchStore.issuesByEvent[evId] || []
        this.evoSelectedIds = list.filter((x) => x.status === 'success').slice(-4).map((x) => x.id)
      },
      onMasterSwitchChange(val) {
        this.watchStore.policy.enabled = Boolean(val)
        saveWatchStore(this.watchStore)
        ArcoVue.Message.success(val ? '已开启自动滚动预报值守' : '已暂停自动滚动预报值守')
      },
      confirmReviewValid() {
        const iss = this.activeValidIssue
        if (!iss) return
        iss.reviewed = true
        iss.reviewNote = '值班员已复核确认可用'
        saveWatchStore(this.watchStore)
        ArcoVue.Message.success(`已确认 ${fmtShort(iss.t0)} 滚动基线成果可采信`)
      },
      triggerRollNow() {
        if (this.isRollingNow) return
        this.isRollingNow = true
        setTimeout(() => {
          const ev = this.currentEvent
          const list = this.watchStore.issuesByEvent[this.eventId] || []
          const prev = list.length ? list[list.length - 1] : null
          const stepH = ev.autoForecast ? Number(ev.intervalHours || this.policy.eventIntervalHours || 3) : Number(this.policy.routineIntervalHours || 6)
          const nextMs = prev ? parseTs(prev.t0) + stepH * 3600000 : Date.now()
          const nextT0 = fmtStamp(nextMs)
          const deltaMm = S.round(4.6 + (list.length % 3) * 2.1, 1)
          const nextRain = S.round((prev ? prev.rainTotalMm : 118.4) + deltaMm, 1)
          const taskId = 'T-' + Date.now().toString().slice(-6)
          const runId = 'AUTO-' + nextT0.slice(11, 16).replace(':', '')
          const newTask = {
            id: taskId,
            name: S.formatTaskName(ev.name, this.policy.defaultLeadHours || 72, nextRain, '自动', nextT0),
            eventId: ev.id,
            eventName: ev.name,
            scope: this.policy.defaultScope || 'coupled',
            t0: nextT0,
            leadHours: this.policy.defaultLeadHours || 72,
            stepHours: 1,
            seasonMode: '主汛期（台汛）',
            rainSource: `${this.policy.primaryRainSource || '宁波气象'}网格预报（累计 ${nextRain}mm）`,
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
                name: S.formatRunName(this.policy.defaultScope || 'coupled', '', nextT0, 1),
                scope: this.policy.defaultScope || 'coupled',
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
            triggerLabel: '值守手动加报',
            rainSource: this.policy.primaryRainSource || '宁波气象',
            rainTotalMm: nextRain,
            rainScaleDelta: S.round(nextRain / 128.4, 2),
            rainShiftDelta: 0,
            preReleaseFlow: 30,
            surgeDelta: 0,
            status: 'success',
            reviewed: false,
            reviewNote: '',
            changeNote: `最新气象更新，累计面雨量较上期变化 +${deltaMm}mm，已自动同步至预报调度任务`,
            taskId,
            runId,
          }
          list.push(newIssue)
          this.watchStore.issuesByEvent[this.eventId] = list
          saveWatchStore(this.watchStore)
          this.evoSelectedIds = list.filter((x) => x.status === 'success').slice(-4).map((x) => x.id)
          this.isRollingNow = false
          ArcoVue.Message.success(`已完成 ${fmtShort(nextT0)} 自动滚动基线计算，已同步更新风险态势与多期演变曲线`)
        }, 420)
      },
      openPolicyDrawer() {
        this.policyDraft = S.clone(this.policy)
        this.policyVisible = true
      },
      savePolicy() {
        this.watchStore.policy = S.clone(this.policyDraft)
        saveWatchStore(this.watchStore)
        this.policyVisible = false
        ArcoVue.Message.success('自动滚动策略已保存并生效')
      },
      openNewEventModal() {
        const nextCode = '2026' + String(33 + this.events.length)
        this.eventForm = {
          name: '',
          code: nextCode,
          startTime: '2026-08-14 08:00',
          endTime: '',
          autoForecast: true,
          intervalHours: Number(this.policy.eventIntervalHours || 3),
          runNow: true,
        }
        this.eventModalVisible = true
      },
      saveNewEvent() {
        const f = this.eventForm
        const name = String(f.name || '').trim()
        const code = String(f.code || '').trim()
        if (!name) { ArcoVue.Message.warning('请填写洪水场次名称'); return }
        if (!code) { ArcoVue.Message.warning('请填写场次编号'); return }
        const newEv = {
          id: 'ty-' + Date.now().toString().slice(-5),
          name,
          code,
          startTime: f.startTime || '2026-08-14 08:00',
          endTime: f.endTime || '',
          completion: '--',
          autoForecast: Boolean(f.autoForecast),
          intervalHours: f.autoForecast ? Number(f.intervalHours || 3) : null,
        }
        const list = FT && FT.read ? FT.read() : S.clone(this.events)
        list.unshift(newEv)
        if (FT && FT.write) FT.write(list)
        this.events = list
        this.eventId = newEv.id
        const issues = buildSeedIssuesForEvent(newEv)
        this.watchStore.issuesByEvent[newEv.id] = f.runNow ? issues.slice(0, 1) : issues.slice(0, 1)
        saveWatchStore(this.watchStore)
        this.evoSelectedIds = this.watchStore.issuesByEvent[newEv.id].map((x) => x.id)
        this.eventModalVisible = false
        this.$emit('events-updated', list)
        ArcoVue.Message.success(`已创建洪水场次「${name}」${f.autoForecast ? `并联动开启每 ${f.intervalHours}h 自动滚动预报` : ''}`)
      },
      goDiagnosis(taskId, runId) {
        if (taskId) {
          location.href = S.navUrl('forecast2-diagnosis.html', taskId, runId || '')
          return
        }
        if (this.showingPushed) {
          location.href = S.navUrl('forecast2-diagnosis.html', this.pushedPlan.meta.taskId, this.pushedPlan.meta.runId)
          return
        }
        const iss = this.activeValidIssue
        const tid = (iss && iss.taskId) || 'T-20260810-1800'
        const rid = (iss && iss.runId) || 'AUTO-1800'
        location.href = S.navUrl('forecast2-diagnosis.html', tid, rid)
      },
      openExpertModal() {
        this.expertRouteMode = 'rules'
        this.expertModalVisible = true
      },
      confirmGoExpert() {
        const tid = this.showingPushed
          ? this.pushedPlan.meta.taskId
          : ((this.activeValidIssue && this.activeValidIssue.taskId) || 'T-20260810-1800')
        const rid = this.showingPushed
          ? this.pushedPlan.meta.runId
          : ((this.activeValidIssue && this.activeValidIssue.runId) || 'AUTO-1800')
        this.expertModalVisible = false
        location.href = S.navUrl('forecast2-quick.html', tid, rid, { mode: 'expert', action: 'optimize', focus: this.expertRouteMode })
      },
      goTasks() {
        location.href = S.navUrl('forecast2-tasks.html')
      },
      goWarningPage() {
        location.href = './field-warning-release.html'
      },
    },
    template: `
      <div class="f2-page f2-watch-page">
        <!-- 顶部值守控制栏 + 成果可采信核验条 -->
        <a-card class="general-card pro-page-card" :body-style="{ padding: '14px 16px' }">
          <div class="f2-watch-topbar">
            <div class="f2-watch-topbar-left">
              <strong style="font-size:15px;">当前值守场次：</strong>
              <a-select v-model="eventId" style="width:270px;" size="small" @change="onEventChange">
                <a-option v-for="ev in events" :key="ev.id" :value="ev.id">
                  {{ floodEventLabel(ev) }}{{ ev.autoForecast ? (' · 每' + (ev.intervalHours || 6) + 'h自动滚动') : '' }}
                </a-option>
              </a-select>
              <a-button size="small" type="outline" @click="openNewEventModal">
                <template #icon><icon-plus /></template>
                新增洪水场次
              </a-button>
              <a-tag v-if="currentEvent.autoForecast" color="arcoblue" size="small">场次联动加密运行中</a-tag>
            </div>
            <div class="f2-watch-topbar-right">
              <a-tag :color="policy.enabled ? 'arcoblue' : 'gray'" size="small">
                {{ policy.enabled ? nextTriggerLabel : '自动滚动已暂停' }}
              </a-tag>
              <a-button size="small" type="outline" @click="goTasks">
                <template #icon><icon-settings /></template>
                前往预报调度方案管理滚动
              </a-button>
            </div>
          </div>

          <!-- 成果可采信与最新推送方案状态条 -->
          <div class="f2-watch-trust-bar" :class="{ 'is-warn': !showingPushed && (latestFailedFallback || (activeValidIssue && !activeValidIssue.reviewed)) }">
            <div class="f2-watch-trust-items">
              <span class="f2-watch-trust-item">
                <a-tag v-if="showingPushed" size="mini" :color="pushedPlan.meta.pushType === 'consultation' ? 'purple' : 'arcoblue'">{{ pushedPlan.meta.pushType === 'consultation' ? '会商推送' : '方案直推' }}</a-tag>
                <a-tag v-else size="mini" color="green">自动滚动基线</a-tag>
                <span>起报：</span>
                <strong>{{ activeDisplayT0 }}</strong>
                <a-tag size="mini" color="green">计算成功</a-tag>
              </span>
              <span class="f2-watch-trust-item">
                <span>预报调度方案：</span>
                <strong>{{ activeSchemeName || '—' }}</strong>
              </span>
              <span v-if="showingPushed" class="f2-watch-trust-item">
                <template v-if="pushedPlan.meta.pushType === 'consultation' && pushedPlan.meta.consultationTitle">
                  <span>关联会商：</span>
                  <strong>{{ pushedPlan.meta.consultationTitle }}</strong>
                  <span style="margin-left:6px;"></span>
                </template>
                <span>推送人：</span>
                <strong>{{ pushedPlan.meta.pushedBy || '王立群' }}</strong>
                <span style="margin-left:6px;">推送时间：</span>
                <strong>{{ pushedPlan.meta.pushedAt }}</strong>
              </span>
              <span v-else class="f2-watch-trust-item">
                <span>有效截至：</span>
                <strong>{{ dataCutoffInfo.validUntil }}</strong>
              </span>
              <span class="f2-watch-trust-item">
                <span>实况截至：</span>
                <span>雨情 <strong>{{ dataCutoffInfo.rain }}</strong></span>
                <span>水情 <strong>{{ dataCutoffInfo.water }}</strong></span>
                <span>潮位 <strong>{{ dataCutoffInfo.tide }}</strong></span>
                <span>工情 <strong>{{ dataCutoffInfo.eng }}</strong></span>
              </span>
            </div>
            <a-space size="mini">
              <a-button v-if="pushedPlan && showingPushed" size="mini" @click="viewSource = 'rolling'">查看自动滚动基线</a-button>
              <a-button v-else-if="pushedPlan && !showingPushed" size="mini" type="outline" @click="viewSource = 'pushed'">切回最新推送方案</a-button>
              <a-button v-if="!showingPushed && activeValidIssue && !activeValidIssue.reviewed" size="mini" type="outline" status="success" @click="confirmReviewValid">
                <template #icon><icon-check-circle /></template>
                确认复核可用
              </a-button>
              <a-button size="mini" type="outline" @click="goDiagnosis()">预报调度一体化</a-button>
              <a-button size="mini" type="primary" @click="openExpertModal">转发起预报(专家)</a-button>
              <a-button size="mini" type="text" @click="goTasks">预报任务台账</a-button>
              <a-button size="mini" type="text" @click="goWarningPage">前往预警发布</a-button>
            </a-space>
          </div>
        </a-card>

        <!-- 4 项值守核心总览卡 -->
        <div class="f2-watch-kpi-grid">
          <div class="f2-watch-kpi" @click="activeTab = 'risk'">
            <div class="f2-watch-kpi-head">
              <span>一大三中超汛风险</span>
            </div>
            <div class="f2-watch-kpi-val" :style="{ color: watchKpis.resOverCount > 0 ? '#FF7D00' : '#009A29' }">
              {{ watchKpis.resOverCount }} / 4 座超汛限
            </div>
            <div class="f2-watch-kpi-sub">{{ watchKpis.resWorst }}</div>
          </div>

          <div class="f2-watch-kpi" @click="activeTab = 'risk'">
            <div class="f2-watch-kpi-head">
              <span>6 大重点水位站态势</span>
            </div>
            <div class="f2-watch-kpi-val" :style="{ color: watchKpis.focusEnsureCount > 0 ? '#F53F3F' : watchKpis.focusWarnCount > 0 ? '#FF7D00' : '#009A29' }">
              超保证 {{ watchKpis.focusEnsureCount }} 站 · 超警 {{ watchKpis.focusWarnCount }} 站
            </div>
            <div class="f2-watch-kpi-sub">{{ watchKpis.focusWorst }}</div>
          </div>

          <div class="f2-watch-kpi" @click="activeTab = 'risk'">
            <div class="f2-watch-kpi-head">
              <span>堤防风险与外江排涝</span>
            </div>
            <div class="f2-watch-kpi-val">
              较大以上 {{ watchKpis.leveeHighCount }} 段 · 一般 {{ watchKpis.leveeGeneralCount }} 段
            </div>
            <div class="f2-watch-kpi-sub">{{ watchKpis.tideWindowText }}</div>
          </div>

          <div class="f2-watch-kpi" @click="activeTab = 'deviation'">
            <div class="f2-watch-kpi-head">
              <span>实测偏差监控告警</span>
            </div>
            <div class="f2-watch-kpi-val" :style="{ color: watchKpis.devAlertCount > 0 ? '#F53F3F' : '#009A29' }">
              {{ watchKpis.devAlertCount }} 处超阈告警
            </div>
            <div class="f2-watch-kpi-sub">{{ watchKpis.devWorstText }}</div>
          </div>
        </div>

        <!-- 主工作区 Tabs：最新滚动基线风险 / 多期预报演变趋势对照 / 实测偏差告警 -->
        <a-card class="general-card pro-page-card" :body-style="{ padding: '12px 16px 16px' }">
          <a-tabs v-model:active-key="activeTab" type="line">
            <!-- ==================== TAB 1：最新滚动基线风险 ==================== -->
            <a-tab-pane key="risk" title="最新滚动基线风险">
              <div class="f2-watch-two-col" style="margin-bottom:12px;">
                <!-- 4 座骨干水库风险 -->
                <div class="f2-watch-card">
                  <div class="f2-watch-card-head">
                    <span class="f2-watch-card-title">4 座骨干水库调洪风险</span>
                    <span class="f2-sub-meta">起报 {{ fmtShort(activeDisplayT0) }} · 未来 {{ showingPushed ? (pushedPlan.meta.leadHours || 72) : (activeValidIssue ? activeValidIssue.leadHours : 72) }}h</span>
                  </div>
                  <a-table :data="reservoirRows" :bordered="true" :pagination="false" size="mini" row-key="key">
                    <template #columns>
                      <a-table-column title="水库" :width="78">
                        <template #cell="{ record }"><strong>{{ record.spec.name }}</strong></template>
                      </a-table-column>
                      <a-table-column title="起调" :width="52">
                        <template #cell="{ record }">{{ Number(record.stats.startLevel).toFixed(2) }}m</template>
                      </a-table-column>
                      <a-table-column title="预报最高(峰现)" :width="116">
                        <template #cell="{ record }">
                          <strong>{{ Number(record.stats.maxLevel).toFixed(2) }}m</strong>
                          <span class="f2-sub-meta" style="margin-left:3px;">{{ String(record.stats.maxLevelTime || '').slice(3) }}</span>
                        </template>
                      </a-table-column>
                      <a-table-column title="汛限/防洪高" :width="84">
                        <template #cell="{ record }">{{ record.spec.floodLimit }}/{{ record.spec.floodHigh }}</template>
                      </a-table-column>
                      <a-table-column title="最大出库" :width="56">
                        <template #cell="{ record }">{{ record.stats.outflowPeak }}</template>
                      </a-table-column>
                      <a-table-column title="状态" :width="54">
                        <template #cell="{ record }">
                          <a-tag size="mini" :color="record.stats.riskStatus === '超设计' ? 'red' : record.stats.riskStatus === '超汛限' ? 'orange' : 'green'">
                            {{ record.stats.riskStatus }}
                          </a-tag>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </div>

                <!-- 6 大重点河道站风险 -->
                <div class="f2-watch-card">
                  <div class="f2-watch-card-head">
                    <span class="f2-watch-card-title">6 大重点河道水位站风险</span>
                    <a-link size="small" @click="activeTab = 'evolution'">查看多期演变趋势 →</a-link>
                  </div>
                  <a-table :data="(activeBundle && activeBundle.focusStations) || []" :bordered="true" :pagination="false" size="mini" row-key="key">
                    <template #columns>
                      <a-table-column title="重点站" data-index="name" :width="66" />
                      <a-table-column title="最高" :width="54">
                        <template #cell="{ record }"><strong>{{ Number(record.maxLevel).toFixed(2) }}m</strong></template>
                      </a-table-column>
                      <a-table-column title="警戒" :width="50">
                        <template #cell="{ record }">{{ Number(record.warn).toFixed(2) }}m</template>
                      </a-table-column>
                      <a-table-column title="保证" :width="50">
                        <template #cell="{ record }">{{ Number(record.ensure).toFixed(2) }}m</template>
                      </a-table-column>
                      <a-table-column title="峰现时间" :width="74">
                        <template #cell="{ record }">{{ String(record.maxTime || '').slice(3) }}</template>
                      </a-table-column>
                      <a-table-column title="超警/保" :width="66">
                        <template #cell="{ record }">
                          <span v-if="record.overEnsureHrs > 0" style="color:#F53F3F;">超保{{ record.overEnsureHrs }}h</span>
                          <span v-else-if="record.overWarnHrs > 0" style="color:#FF7D00;">超警{{ record.overWarnHrs }}h</span>
                          <span v-else class="f2-sub-meta">未超警</span>
                        </template>
                      </a-table-column>
                      <a-table-column title="状态" :width="56">
                        <template #cell="{ record }">
                          <a-tag size="mini" :color="Number(record.maxLevel) >= Number(record.ensure) ? 'red' : Number(record.maxLevel) >= Number(record.warn) ? 'orange' : 'green'">
                            {{ Number(record.maxLevel) >= Number(record.ensure) ? '超保证' : Number(record.maxLevel) >= Number(record.warn) ? '超警戒' : '正常' }}
                          </a-tag>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </div>
              </div>

              <div class="f2-watch-two-col">
                <!-- 堤防风险段 -->
                <div class="f2-watch-card">
                  <div class="f2-watch-card-head">
                    <span class="f2-watch-card-title">重点堤防风险分段</span>
                    <a-radio-group v-model="leveeFilter" type="button" size="mini">
                      <a-radio value="all">全部</a-radio>
                      <a-radio value="重大风险">重大风险</a-radio>
                      <a-radio value="较大风险">较大风险</a-radio>
                      <a-radio value="一般风险">一般风险</a-radio>
                    </a-radio-group>
                  </div>
                  <a-table :data="filteredLevees" :bordered="true" :pagination="false" size="mini" row-key="key">
                    <template #columns>
                      <a-table-column title="堤防风险段" data-index="name" :width="150" :ellipsis="true" :tooltip="true" />
                      <a-table-column title="最高水位" :width="62">
                        <template #cell="{ record }"><strong>{{ record.maxLevel }}m</strong></template>
                      </a-table-column>
                      <a-table-column title="有效堤顶" :width="62">
                        <template #cell="{ record }">{{ record.effectiveCrest || record.crest || '3.70' }}m</template>
                      </a-table-column>
                      <a-table-column title="最小超高" :width="62">
                        <template #cell="{ record }"><strong>{{ record.freeboard }}m</strong></template>
                      </a-table-column>
                      <a-table-column title="风险等级" :width="72">
                        <template #cell="{ record }">
                          <a-tag size="mini" :color="record.riskColor">{{ record.risk }}</a-tag>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </div>

                <!-- 外江感潮口门与下一可自排窗口 -->
                <div class="f2-watch-card">
                  <div class="f2-watch-card-head">
                    <span class="f2-watch-card-title">外江潮位顶托与候潮自排窗口</span>
                    <span class="f2-sub-meta">外江合成高潮位 vs 内河控制水位</span>
                  </div>
                  <a-table :data="tideGateRows" :bordered="true" :pagination="false" size="mini" row-key="key">
                    <template #columns>
                      <a-table-column title="潮位站 / 口门" :width="116">
                        <template #cell="{ record }">
                          <strong>{{ record.name }}</strong>
                          <div class="f2-sub-meta">{{ record.gateName }}</div>
                        </template>
                      </a-table-column>
                      <a-table-column title="最高潮位" :width="62">
                        <template #cell="{ record }"><strong>{{ record.outerPeak }}m</strong></template>
                      </a-table-column>
                      <a-table-column title="顶托总长" :width="58">
                        <template #cell="{ record }">{{ record.blockHours }}h</template>
                      </a-table-column>
                      <a-table-column title="下一可自排窗口" data-index="nextWindow" :width="126" :ellipsis="true" :tooltip="true" />
                      <a-table-column title="状态" :width="68">
                        <template #cell="{ record }">
                          <a-tag size="mini" :color="record.stateColor">{{ record.stateLabel }}</a-tag>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </div>
              </div>
            </a-tab-pane>

            <!-- ==================== TAB 2：多期预报演变趋势对照 ==================== -->
            <a-tab-pane key="evolution" title="多期预报演变趋势对照">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                <a-space size="small" wrap>
                  <span style="font-size:12px;font-weight:600;">代表站点：</span>
                  <a-select v-model="evoTarget" size="small" style="width:165px;">
                    <a-optgroup label="6 大河道重点站">
                      <a-option v-for="t in targetOptions.filter(x => x.kind === 'focus')" :key="t.value" :value="t.value">{{ t.name }}</a-option>
                    </a-optgroup>
                    <a-optgroup label="4 座骨干水库">
                      <a-option v-for="t in targetOptions.filter(x => x.kind === 'reservoir')" :key="t.value" :value="t.value">{{ t.name }}</a-option>
                    </a-optgroup>
                  </a-select>
                  <span style="font-size:12px;font-weight:600;margin-left:4px;">对比期次：</span>
                  <a-checkbox-group v-model="evoSelectedIds" size="small">
                    <a-checkbox v-for="e in evoIssueEntries" :key="e.issue.id" :value="e.issue.id">
                      <span :style="{ color: e.isLatest ? '#165DFF' : 'inherit', fontWeight: e.isLatest ? 600 : 400 }">{{ e.shortT0 }}{{ e.isLatest ? '(最新)' : '' }}</span>
                    </a-checkbox>
                  </a-checkbox-group>
                </a-space>
                <a-space size="small">
                  <span style="font-size:12px;color:var(--color-text-2);">叠加实测过程</span>
                  <a-switch v-model="evoShowObserved" size="small" />
                </a-space>
              </div>

              <!-- 演变研判结论条 -->
              <div v-if="evoSummary" class="f2-watch-trend-banner" style="margin-bottom:12px;">
                <div class="f2-watch-trend-cell">
                  <span class="f2-sub-meta">最新预报累计面雨量</span>
                  <strong>{{ evoSummary.latestRain }} mm</strong>
                  <span class="f2-sub-meta">较上期 {{ evoSummary.rainDiffLast >= 0 ? '+' : '' }}{{ evoSummary.rainDiffLast }}mm ｜ 较首报 {{ evoSummary.rainDiffFirst >= 0 ? '+' : '' }}{{ evoSummary.rainDiffFirst }}mm</span>
                </div>
                <div class="f2-watch-trend-cell">
                  <span class="f2-sub-meta">{{ evoTargetMeta.name }} 最新预报洪峰</span>
                  <strong style="color:#F53F3F;">{{ evoSummary.latestPeak }} m</strong>
                  <span class="f2-sub-meta">较上期 {{ evoSummary.peakDiffLast >= 0 ? '+' : '' }}{{ evoSummary.peakDiffLast }}m ｜ 较首报 {{ evoSummary.peakDiffFirst >= 0 ? '+' : '' }}{{ evoSummary.peakDiffFirst }}m</span>
                </div>
                <div class="f2-watch-trend-cell">
                  <span class="f2-sub-meta">峰现时刻与漂移趋势</span>
                  <strong>{{ evoSummary.latestPeakTime }}</strong>
                  <span class="f2-sub-meta">{{ evoSummary.shiftText }}</span>
                </div>
                <div class="f2-watch-trend-cell">
                  <span class="f2-sub-meta">连续多期演变研判</span>
                  <div><a-tag size="small" :color="evoSummary.verdict.color">{{ evoSummary.verdict.text }}</a-tag></div>
                  <span class="f2-sub-meta">{{ evoSummary.verdict.advice }}</span>
                </div>
              </div>

              <!-- 双图协同：左-同时间轴多期叠加过程线 / 右-逐期雨量与洪峰演变 -->
              <div v-if="activeTab === 'evolution'" class="f2-watch-evo-grid" style="margin-bottom:12px;">
                <div class="f2-watch-card">
                  <div class="f2-watch-card-head">
                    <span class="f2-watch-card-title">{{ evoTargetMeta.name }} · 同场次多起报时刻过程线叠加对照</span>
                    <span class="f2-sub-meta">按实际时间对齐 · 实线实测 / 虚线预报</span>
                  </div>
                  <div class="f2-watch-legend-row">
                    <span v-for="lg in evoActiveLegend" :key="lg.label" class="f2-watch-legend-item">
                      <i class="f2-watch-legend-line" :class="{ 'is-dashed': lg.dashed }" :style="{ borderTopColor: lg.color }"></i>
                      <span>{{ lg.label }}</span>
                    </span>
                  </div>
                  <forecast2-g2-chart v-if="evoOverlayChartSpec" :spec="evoOverlayChartSpec" :height="250" aria-label="同场次多期预报演变过程叠加图" />
                </div>

                <div class="f2-watch-card">
                  <div class="f2-watch-card-head">
                    <span class="f2-watch-card-title">逐期累计面雨量与洪峰水位趋势</span>
                    <span class="f2-sub-meta">柱:面雨量(mm) / 线:最高水位(m)</span>
                  </div>
                  <forecast2-g2-chart v-if="evoTrendBarSpec" :spec="evoTrendBarSpec" :height="274" aria-label="逐期降雨与洪峰水位演变图" />
                </div>
              </div>

              <!-- 逐期滚动演变明细表 -->
              <a-table :data="evoTableRows" :bordered="true" :pagination="false" size="small" row-key="id">
                <template #columns>
                  <a-table-column title="起报时刻" :width="138">
                    <template #cell="{ record }">
                      <span :style="{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: record.color, marginRight: '6px' }"></span>
                      <strong>{{ record.shortT0 }}</strong>
                      <a-tag v-if="record.isLatest" size="mini" color="arcoblue" style="margin-left:4px;">最新</a-tag>
                    </template>
                  </a-table-column>
                  <a-table-column title="触发方式" data-index="triggerLabel" :width="106" />
                  <a-table-column title="累计面雨量" :width="110">
                    <template #cell="{ record }">
                      <strong>{{ record.rainTotalMm }}mm</strong>
                      <span v-if="record.rainDelta != null" class="f2-sub-meta" :style="{ color: record.rainDelta > 0 ? '#F53F3F' : '#009A29', marginLeft: '4px' }">
                        ({{ record.rainDelta >= 0 ? '+' : '' }}{{ record.rainDelta }})
                      </span>
                    </template>
                  </a-table-column>
                  <a-table-column title="预报最高水位" :width="124">
                    <template #cell="{ record }">
                      <strong>{{ Number(record.peakVal).toFixed(2) }}m</strong>
                      <span v-if="record.peakDelta != null" class="f2-sub-meta" :style="{ color: record.peakDelta > 0 ? '#F53F3F' : '#009A29', marginLeft: '4px' }">
                        ({{ record.peakDelta >= 0 ? '+' : '' }}{{ record.peakDelta }}m)
                      </span>
                    </template>
                  </a-table-column>
                  <a-table-column title="峰现时间 / 漂移" :width="148">
                    <template #cell="{ record }">
                      <span>{{ record.peakTime }}</span>
                      <span class="f2-sub-meta" style="margin-left:4px;">{{ record.timeShiftText }}</span>
                    </template>
                  </a-table-column>
                  <a-table-column title="超警/限历时" :width="88">
                    <template #cell="{ record }">{{ record.overHrs }}h</template>
                  </a-table-column>
                  <a-table-column title="主要边界变化说明" data-index="changeNote" :ellipsis="true" :tooltip="true" />
                  <a-table-column title="操作" :width="86">
                    <template #cell="{ record }">
                      <a-link @click="goDiagnosis(record.taskId, record.runId)">查看成果</a-link>
                    </template>
                  </a-table-column>
                </template>
              </a-table>
            </a-tab-pane>

            <!-- ==================== TAB 3：实测偏差告警与精度监控 ==================== -->
            <a-tab-pane key="deviation" title="实测偏差告警监控">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                <a-space size="small">
                  <a-radio-group v-model="devFilter" type="button" size="small">
                    <a-radio value="all">全部站点 ({{ deviationRows.length }})</a-radio>
                    <a-radio value="alert">超阈告警 ({{ deviationRows.filter(x => x.level === 'alert').length }})</a-radio>
                    <a-radio value="watch">偏高关注 ({{ deviationRows.filter(x => x.level === 'watch').length }})</a-radio>
                    <a-radio value="normal">拟合正常 ({{ deviationRows.filter(x => x.level === 'normal').length }})</a-radio>
                  </a-radio-group>
                </a-space>
                <span class="f2-sub-meta">告警规则：水位实测与自动基线偏差 ≥ ±{{ policy.levelDevThreshold }}m 或水库入库流量偏差 ≥ {{ policy.flowDevThresholdPct }}% 时自动提示</span>
              </div>

              <div class="f2-watch-dev-grid">
                <a-table
                  :data="filteredDeviationRows"
                  :bordered="true"
                  :pagination="{ pageSize: 6, simple: true }"
                  size="small"
                  row-key="key"
                  :row-class="(rec) => rec.key === (activeDeviationRow && activeDeviationRow.key) ? 'f2-table-active-row' : ''"
                  @row-click="(rec) => devSelectedKey = rec.key"
                >
                  <template #columns>
                    <a-table-column title="监测站点" :width="88">
                      <template #cell="{ record }">
                        <a-link>{{ record.name }}</a-link>
                        <div class="f2-sub-meta">{{ record.typeLabel }}</div>
                      </template>
                    </a-table-column>
                    <a-table-column title="实测" :width="60">
                      <template #cell="{ record }"><strong>{{ record.obsVal }}m</strong></template>
                    </a-table-column>
                    <a-table-column title="预报" :width="60">
                      <template #cell="{ record }">{{ record.fcVal }}m</template>
                    </a-table-column>
                    <a-table-column title="偏差" :width="68">
                      <template #cell="{ record }">
                        <strong :style="{ color: record.level === 'alert' ? '#F53F3F' : record.level === 'watch' ? '#FF7D00' : '#009A29' }">{{ record.errText }}</strong>
                      </template>
                    </a-table-column>
                    <a-table-column title="状态" :width="68">
                      <template #cell="{ record }">
                        <a-tag size="mini" :color="record.statusColor">{{ record.statusLabel }}</a-tag>
                      </template>
                    </a-table-column>
                    <a-table-column title="建议处置" data-index="advice" :width="156" :ellipsis="true" :tooltip="true" />
                    <a-table-column title="操作" :width="68">
                      <template #cell="{ record }">
                        <a-link @click.stop="openExpertModal">专家纠偏</a-link>
                      </template>
                    </a-table-column>
                  </template>
                </a-table>

                <div v-if="activeTab === 'deviation' && activeDeviationRow" class="f2-watch-card">
                  <div class="f2-watch-card-head">
                    <span class="f2-watch-card-title">{{ activeDeviationRow.name }} · 近 24h 实测与预报偏差对照</span>
                    <a-tag size="mini" :color="activeDeviationRow.statusColor">{{ activeDeviationRow.errText }}</a-tag>
                  </div>
                  <div class="f2-watch-legend-row">
                    <span class="f2-watch-legend-item"><i class="f2-watch-legend-line" style="border-top-color:#1D2129;"></i><span>实测过程（实线）</span></span>
                    <span class="f2-watch-legend-item"><i class="f2-watch-legend-line is-dashed" style="border-top-color:#165DFF;"></i><span>最新自动基线（虚线）</span></span>
                    <span class="f2-watch-legend-item"><i class="f2-watch-legend-line is-dashed" style="border-top-color:#FF7D00;"></i><span>起报时刻</span></span>
                  </div>
                  <forecast2-g2-chart v-if="deviationChartSpec" :spec="deviationChartSpec" :height="226" aria-label="实测与基线预报偏差过程图" />
                  <div class="f2-sub-meta" style="padding:6px 8px;border-radius:4px;background:var(--color-fill-1);">
                    <strong>偏差诊断：</strong>{{ activeDeviationRow.trend }}（{{ activeDeviationRow.advice }}）
                  </div>
                </div>
              </div>
            </a-tab-pane>
          </a-tabs>
        </a-card>

        <!-- 弹窗：新增洪水场次（同步写入洪水场次台账并联动开启自动滚动） -->
        <a-modal v-model:visible="eventModalVisible" title="新增洪水场次（联动自动滚动预报）" width="520px" ok-text="创建并联动" @ok="saveNewEvent">
          <a-form :model="eventForm" layout="vertical" size="small">
            <a-row :gutter="12">
              <a-col :span="14">
                <a-form-item label="场次名称" required>
                  <a-input v-model="eventForm.name" placeholder="如：第12号台风梅花 / 8·14局地暴雨" />
                </a-form-item>
              </a-col>
              <a-col :span="10">
                <a-form-item label="场次编号" required>
                  <a-input v-model="eventForm.code" placeholder="如：202635" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="开始时间" required>
                  <a-input v-model="eventForm.startTime" placeholder="YYYY-MM-DD HH:mm" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="结束时间（进行中留空）">
                  <a-input v-model="eventForm.endTime" placeholder="进行中可不填" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="联动开启高频自动滚动">
                  <a-switch v-model="eventForm.autoForecast" />
                </a-form-item>
              </a-col>
              <a-col :span="12" v-if="eventForm.autoForecast">
                <a-form-item label="自动滚动频次">
                  <a-select v-model="eventForm.intervalHours">
                    <a-option :value="1">每 1 小时</a-option>
                    <a-option :value="3">每 3 小时</a-option>
                    <a-option :value="6">每 6 小时</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-checkbox v-model="eventForm.runNow">保存后立即触发首期自动滚动基线</a-checkbox>
          </a-form>
        </a-modal>

        <!-- 弹窗：转发起预报(专家)分流 -->
        <a-modal v-model:visible="expertModalVisible" title="基于当前方案转入发起预报(专家)" width="520px" ok-text="进入发起预报(专家)" @ok="confirmGoExpert">
          <div class="f2-sub-meta" style="margin-bottom:10px;">
            当前承接方案：<strong>{{ activeSchemeName || '—' }}</strong>
          </div>
          <a-radio-group v-model="expertRouteMode" direction="vertical" style="width:100%;">
            <a-radio value="rules" style="padding:10px;border:1px solid var(--color-border-2);border-radius:6px;margin-bottom:8px;">
              <strong>同条件调规则寻优（推荐）</strong>
              <div class="f2-sub-meta">锁定当前降雨与水情边界，在发起预报(专家)中重点优化水库预泄控泄及平原闸泵调度方案</div>
            </a-radio>
            <a-radio value="boundary" style="padding:10px;border:1px solid var(--color-border-2);border-radius:6px;">
              <strong>修正降雨与边界抗极端推演</strong>
              <div class="f2-sub-meta">基于当前实测偏差或气象变动，在发起预报(专家)第 1 步调整逐时雨量、分区权重及土壤墒情后分步重算</div>
            </a-radio>
          </a-radio-group>
        </a-modal>
      </div>
    `,
  }

  window.Forecast2FloodWatch = Page

  if (!window.__WORKPLACE_HOST__) {
    mountProPage({
      pageKey: 'forecast2/watch',
      title: '滚动预报值守台',
      pageComponent: Page,
      breadcrumb: true,
    })
  }
})()
