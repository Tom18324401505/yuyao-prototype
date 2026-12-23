// 预报调度 2.0 · 方案比选（按 prototype-demo 流程 B 复用 list-master-detail 双卡分栏样板）
;(function () {
  const D = window.F2Decision
  const S = window.Forecast2Store
  const C = window.F2Comparison
  const qs = new URLSearchParams(location.search)
  const adviceKey = 'yy.forecast2.decision.advice.v1'
  const legacyNotesKey = 'yy.forecast2.decision.notes.v1'
  const scopeNames = { coupled: '联合预报调度', plain: '平原河网调度', reservoir: '水库群调度', 'single-reservoir': '水库群调度' }
  const reverse = (r) => r && r.calcKind === 'reverse-opt'
  const usable = (r) => !D.issue(r)
  const JOINT_SERIES_KEYS = ['total', 'routedReservoir', 'localInflow', 'release']

  if (qs.get('mode') === 'matrix') {
    const nextSearch = qs.get('sub') ? `?sub=${encodeURIComponent(qs.get('sub'))}` : ''
    location.replace(`./forecast2-matrix.html${nextSearch}`)
    return
  }

  function readLedger() {
    try {
      if (window.Forecast2OrdersStore && typeof window.Forecast2OrdersStore.loadAdvices === 'function') {
        return window.Forecast2OrdersStore.loadAdvices()
      }
      const raw = JSON.parse(localStorage.getItem(adviceKey) || '[]')
      if (Array.isArray(raw) && raw.length) return raw
      const old = JSON.parse(localStorage.getItem(legacyNotesKey) || '[]')
      if (Array.isArray(old) && old.length) {
        return old.map((x, idx) => ({
          id: 'ADV-MIG-' + idx,
          kind: 'note',
          taskId: x.taskId,
          taskName: x.title,
          docNo: '会商记录',
          title: '防汛会商研判记录',
          runId: x.runId,
          runName: x.focus,
          refRunName: x.ref,
          decisionText: x.text,
          createdAt: x.when,
          drafter: x.author,
          flowStatus: x.intent || '研判意见',
          externalOrderNo: '',
        }))
      }
      return []
    } catch (_) {
      return []
    }
  }

  function writeLedger(list) {
    localStorage.setItem(adviceKey, JSON.stringify(list))
  }

  const Page = {
    name: 'Forecast2Decision',
    components: { Forecast2G2Chart: window.Forecast2G2Chart },
    data() {
      const state = S.loadState()
      return {
        state,
        taskId: '',
        ids: [],
        focusId: '',
        showReverse: false,
        activeTab: 'joint', // joint | sections | stations | works | issues
        branch: 'yaojiang',
        objectId: '',
        showObserved: false,
        warning: '',
        inputGroup: '全部',
        diffOnly: false,
        showPassedChecks: false,
        adviceVisible: false,
        adviceMode: 'preview',
        adviceForm: null,
        editingAdviceId: '',
        ledgerList: [],
        scopeNames,
      }
    },
    computed: {
      tasks() {
        const requested = qs.get('task') || this.taskId
        return (this.state.tasks || [])
          .filter((t) => !t.simulated && (!t.matrixOnly || t.id === requested) && (!t.replayOnly || t.id === requested) && C.latestPair(t).length)
          .sort((a, b) => C.timestamp(b) - C.timestamp(a))
      },
      task() { return this.tasks.find((t) => t.id === this.taskId) },
      isReplayTask() { return Boolean(this.task && this.task.replayOnly) },
      replayBackId() { return qs.get('fromReplay') || (this.task && this.task.replayId) || '' },
      runs() { return this.task?.runs || [] },
      // 仅展示计算成功且可用于比选的调度方案（屏蔽计算中、计算失败、草稿与过期方案）
      pool() { return this.runs.filter(usable) },
      taskBoundarySummary() {
        const sample = this.ref?.run || this.pool[0] || this.runs[0]
        if (!this.task || !sample) return ''
        const scale = sample.rainScaleDelta ?? this.task.rainScale ?? 1
        const shift = sample.rainShiftDelta ?? this.task.rainShift ?? 0
        const surge = sample.surgeDelta ?? this.task.surgeDelta ?? 0
        return `降雨缩放 ×${scale} · 雨峰偏移 ${shift}h · 增水修正 ${surge}m`
      },
      availableReverseRun() {
        const refRun = this.runs.find((r) => r.id === this.ids[0]) || this.pool[0]
        if (!refRun) return null
        const landing = this.formalRuns.find((r) => D.chain(this.task, r)?.[0].id === refRun.id)
        if (landing) return D.chain(this.task, landing)[1]
        return this.runs.find((r) => (
          r.calcKind === 'reverse-opt' &&
          r.status === 'success' &&
          !r.isStale &&
          !r.degraded &&
          !D.mismatch(this.task, refRun, r)
        )) || null
      },
      hasReverseTriple() {
        return this.pool.some((r) => Boolean(D.chain(this.task, r)))
      },
      formalRuns() {
        return this.ids.map((id) => this.runs.find((r) => r.id === id)).filter(Boolean)
      },
      columns() {
        let formalIdx = 0
        const list = this.formalRuns.map((r, i) => {
          const c = C.build(this.task, r)
          const isRev = r.calcKind === 'reverse-opt'
          const baseTitle = (!isRev && formalIdx === 0) ? '参照方案' : `方案${i}`
          if (!isRev) formalIdx += 1
          const title = isRev ? `${baseTitle}(反算)` : baseTitle
          return { ...c, title, short: title, color: isRev ? '#722ED1' : D.colors[i % D.colors.length], isReverse: isRev }
        })
        if (this.showReverse && this.availableReverseRun && !this.ids.includes(this.availableReverseRun.id)) {
          const rc = C.build(this.task, this.availableReverseRun)
          const title = '方案' + list.length + '(反算)'
          list.push({ ...rc, title, short: title, color: '#722ED1', isReverse: true })
        }
        return list
      },
      formalColumns() { return this.columns.filter((c) => !c.isReverse) },
      ref() { return this.formalColumns[0] || this.columns[0] || null },
      focus() {
        return this.formalColumns.find((c) => c.run.id === this.focusId)
          || this.formalColumns[1]
          || this.columns[1]
          || this.ref
      },
      compareReady() { return this.columns.length > 1 },
      activeScope() { return S.runScope(this.task, this.ref?.run || this.pool[0]) },
      hasRiver() { return S.scopeHasPlain(this.activeScope) },
      hasRes() { return S.scopeHasReservoir(this.activeScope) },
      isJoint() { return this.activeScope === 'coupled' },
      branches() { return Object.values(this.ref?.b.profileBranches || {}) },
      // 合并后的 5 个统一页签（严格按顺序：四库与下游、重要干支流、水位站、闸泵站、不合格项）
      unifiedTabs() {
        const failCnt = this.nonCompliantCheckRows.length
        return [
          { id: 'joint', title: '四库与下游', visible: this.hasRes },
          { id: 'sections', title: '重要干支流', visible: this.hasRiver },
          { id: 'stations', title: '水位站', visible: this.hasRiver },
          { id: 'works', title: '闸泵站', visible: this.hasRiver },
          { id: 'issues', title: failCnt ? `不合格项 (${failCnt})` : '不合格项', visible: true },
        ].filter((t) => t.visible)
      },
      plotChoices() {
        if (!this.ref) return []
        if (this.activeTab === 'joint') {
          const resObjs = this.ref.objects.filter((x) => ['reservoir', 'resflow'].includes(x.kind))
          if (this.isJoint) {
            return [
              { id: 'total', label: '余姚站叠加入流' },
              { id: 'routedReservoir', label: '四库演进到流' },
              { id: 'localInflow', label: '下游区间来水' },
              { id: 'release', label: '四库同步下泄合计' },
              ...resObjs,
            ]
          }
          return [...resObjs, { id: 'release', label: '四库同步下泄合计' }]
        }
        if (this.activeTab === 'sections') {
          return this.ref.objects.filter((x) => x.src && x.src.branch === this.branch)
        }
        if (this.activeTab === 'stations') {
          return [
            ...this.ref.objects.filter((x) => x.kind === 'focus' && !x.src.river),
            ...this.ref.objects.filter((x) => x.kind === 'river'),
          ]
        }
        if (this.activeTab === 'works') {
          return this.ref.objects.filter((x) => ['gate', 'pump'].includes(x.kind))
        }
        return []
      },
      overview() { return ['stations', 'sections'].includes(this.activeTab) && !this.objectId },
      plotKey() { return this.objectId || this.plotChoices[0]?.id || '' },
      obj() { return (this.overview || !this.ref || !this.plotKey) ? null : C.jointObject(this.ref, this.plotKey) },
      chartSpec() {
        if (this.activeTab === 'issues' || !this.ref) return null
        if (this.overview) return D.focusStationsChart(this.columns.map((c) => ({ ...c, focusStations: this.points(c) })))
        if (!this.obj) return null
        if (this.activeTab === 'joint' && JOINT_SERIES_KEYS.includes(this.plotKey)) {
          return C.jointChart(this.columns, this.plotKey)
        }
        return D.chart(this.columns, this.obj, this.showObserved)
      },
      conclusion() { return this.compareReady ? C.conclusion(this.formalColumns, this.task) : null },
      findings() {
        if (this.activeTab === 'issues' || !this.reviewTarget || !this.ref) return []
        const target = this.reviewTarget
        return C.interpretation(target, this.ref, this.overview ? this.activeTab : 'process',
          this.plotKey, this.points(target), this.points(this.ref))
      },
      reviewTarget() { return this.focus === this.ref ? (this.formalColumns[1] || this.columns[1] || this.ref) : this.focus },
      flowRows() { return (this.isJoint && this.columns.length) ? C.flowRows(this.columns) : [] },
      sectionRows() {
        if (!this.ref) return []
        return this.ref.sections
          .filter((row) => row.branch === this.branch)
          .map((row) => ({ ...row, cells: this.columns.map((c) => c.sections.find((p) => p.key === row.key)) }))
      },
      stationRows() {
        if (!this.ref) return []
        return this.ref.focusStations.map((row) => ({
          ...row,
          cells: this.columns.map((c) => c.focusStations.find((p) => p.key === row.key)),
        }))
      },
      gatePumpSummaryRows() {
        if (!this.ref) return []
        const rows = []
        ;(this.ref.gates || []).forEach((g, idx) => {
          rows.push({
            id: 'flowEng' + g.key,
            kindLabel: '水闸',
            name: g.name,
            specText: `${g.availHoles}/${g.totalHoles} 孔 · 设计 ${g.designFlow} m³/s`,
            cells: this.columns.map((c) => {
              const cg = c.gates[idx]
              return {
                main: `${cg?.drainHrs ?? 0} h / ${cg?.totalVol ?? 0} 万m³`,
                sub: cg?.hasTide ? `挡潮 ${cg.blockCount || 0} 次` : `开度 ${Number(cg?.opening || 0).toFixed(1)} m`,
              }
            }),
          })
        })
        ;(this.ref.pumps || []).forEach((p, idx) => {
          rows.push({
            id: 'flowEng' + p.key,
            kindLabel: '泵站',
            name: p.name,
            specText: `${p.availUnits || p.totalUnits || '—'} 台 · 装机 ${p.designFlow || '—'} m³/s`,
            cells: this.columns.map((c) => {
              const cp = c.pumps[idx]
              return {
                main: `${cp?.runHrs ?? 0} h / ${cp?.totalVol ?? 0} 万m³`,
                sub: `峰值 ${cp?.peakUnits ?? 0} 台 · ${cp?.maxFlow ?? 0} m³/s`,
              }
            }),
          })
        })
        return rows
      },
      strategyRows() { return this.compareReady ? D.strategyDiffs(this.columns) : [] },
      inputGroups() { return ['全部', ...new Set(this.strategyRows.map((r) => r.group))] },
      visibleInputs() {
        return this.strategyRows.filter((r) => (this.inputGroup === '全部' || r.group === this.inputGroup) &&
          (!this.diffOnly || r.cells.some((cell) => cell.changed)))
      },
      checkRows() {
        if (!this.ref) return []
        return this.ref.audit.checks.map((row, i) => ({
          ...row,
          cells: this.columns.map((c) => c.audit.checks[i]),
        })).sort((a, b) => {
          const rank = (r) => (r.cells.some((x) => x.status === '超限') ? 2 : r.cells.some((x) => x.status !== '通过') ? 1 : 0)
          return rank(b) - rank(a)
        })
      },
      nonCompliantCheckRows() {
        return this.checkRows.filter((row) => row.cells.some((x) => x.status !== '通过'))
      },
      displayedCheckRows() {
        return this.showPassedChecks ? this.checkRows : this.nonCompliantCheckRows
      },
      checkStats() {
        let exceeded = 0
        let pending = 0
        let passed = 0
        this.checkRows.forEach((row) => {
          if (row.cells.some((x) => x.status === '超限')) exceeded += 1
          else if (row.cells.some((x) => x.status !== '通过')) pending += 1
          else passed += 1
        })
        return { exceeded, pending, passed }
      },
      redlineIssueRows() {
        return this.columns.map((c) => {
          const items = []
          if (c.redlines.overFloodHighRes.length) {
            items.push({ label: `超防洪高水库 ${c.redlines.overFloodHighRes.length} 座`, tab: 'joint', color: 'red' })
          }
          if (c.redlines.overDesignRes.length) {
            items.push({ label: `超设计水位水库 ${c.redlines.overDesignRes.length} 座`, tab: 'joint', color: 'red' })
          }
          if (c.redlines.overEnsureRivers.length) {
            items.push({ label: `超保证水位站 ${c.redlines.overEnsureRivers.length} 站`, tab: 'stations', color: 'red' })
          }
          if (c.redlines.highRiskLevees.length) {
            items.push({ label: `较大及以上风险堤段 ${c.redlines.highRiskLevees.length} 段`, tab: 'sections', color: 'orange' })
          }
          return { col: c, items }
        })
      },
      taskLedger() { return this.ledgerList.filter((x) => x.taskId === this.taskId) },
      refSelection() { return this.runs.find((r) => r.id === this.ids[0]) },
    },
    created() {
      this.ledgerList = readLedger()
      const requested = qs.get('task')
      this.changeTask(requested || this.tasks[0]?.id, true)
    },
    methods: {
      fmt: D.fmt,
      diff: D.diff,
      issue: D.issue,
      reverse,
      changeTask(id, initial = false) {
        this.taskId = id
        this.objectId = ''
        this.inputGroup = '全部'
        this.diffOnly = false
        this.showPassedChecks = false
        this.warning = ''
        const input = initial ? [...new Set((qs.get('compare') || '').split(',').filter(Boolean))] : []
        const runId = initial ? qs.get('run') : ''
        const wantRev = initial && qs.get('showReverse') === '1'
        this.ids = []
        this.showReverse = false
        this.branch = 'yaojiang'
        this.showObserved = false
        if (!this.task) return
        const chosen = input.map((v) => this.pool.find((r) => r.id === v)).filter(Boolean)
        const group = chosen.filter((r) => !D.mismatch(this.task, chosen[0], r))
        this.ids = (group.length >= 2 ? group : C.latestPair(this.task)).map((r) => r.id)
        if (input.length && group.length !== input.length) this.warning = '传入方案未全部满足比选条件，已按同条件筛选。'
        this.focusId = this.ids.includes(runId) ? runId : this.ids[1]
        const exercise = this.task.simulated && !input.length && this.hasReverseTriple
        this.showReverse = Boolean((wantRev || exercise) && this.availableReverseRun)
        this.activeTab = this.unifiedTabs[0]?.id || 'issues'
        if (!initial) this.syncUrl()
      },
      syncUrl() {
        try {
          const extra = { compare: this.ids.join(',') }
          if (this.showReverse) extra.showReverse = '1'
          window.history.replaceState(null, '', S.navUrl('forecast2-decision.html', this.taskId, '', extra))
        } catch (_) { /* ignore */ }
      },
      blocked(r) {
        return D.issue(r) || (this.refSelection && this.refSelection.id !== r.id ? D.mismatch(this.task, this.refSelection, r) : '')
      },
      togglePickRun(r) {
        if (!r || this.blocked(r)) return
        const exists = this.ids.includes(r.id)
        if (exists) {
          if (this.ids.length <= 2) {
            ArcoVue.Message.warning('至少保留 2 套同条件方案进行对比')
            return
          }
          this.ids = this.ids.filter((k) => k !== r.id)
        } else {
          this.ids = [...this.ids, r.id]
        }
        if (!this.ids.includes(this.focusId)) this.focusId = this.ids[1] || this.ids[0] || ''
        if (reverse(r) && !this.ids.includes(r.id)) this.showReverse = false
        else this.showReverse = this.showReverse && !!this.availableReverseRun
        this.inputGroup = '全部'
        this.warning = ''
        this.syncUrl()
      },
      setRefFromSidebar(r) {
        if (!r || this.blocked(r)) return
        if (reverse(r)) {
          ArcoVue.Message.warning('请将工程正算方案设为参照方案')
          return
        }
        const compatRest = this.ids.filter((id) => id !== r.id && !D.mismatch(this.task, r, this.runs.find((x) => x.id === id)))
        const nextIds = [r.id, ...compatRest]
        if (nextIds.length < 2) {
          const extra = this.pool.find((x) => x.id !== r.id && !D.mismatch(this.task, r, x))
          if (extra) nextIds.push(extra.id)
        }
        if (nextIds.length < 2) {
          ArcoVue.Message.warning('该参照方案暂无同条件可比调度方案')
          return
        }
        this.ids = nextIds
        this.focusId = this.ids[1] || this.ids[0]
        this.inputGroup = '全部'
        this.syncUrl()
        ArcoVue.Message.success(`已将「${r.name}」设为对比参照方案`)
      },
      points(c) {
        return this.activeTab === 'sections' ? c.sections.filter((s) => s.branch === this.branch) : c.focusStations
      },
      onUnifiedTabChange(tabId) {
        this.activeTab = tabId
        this.objectId = ''
        this.showObserved = false
      },
      jumpToTab(tabId) {
        if (!this.unifiedTabs.some((t) => t.id === tabId)) return
        this.onUnifiedTabChange(tabId)
        this.$nextTick(() => this.$refs.workspaceTabs && this.$refs.workspaceTabs.scrollIntoView({ block: 'nearest' }))
      },
      selectChartObject(objId) {
        this.objectId = objId
        this.$nextTick(() => this.$refs.chartArea && this.$refs.chartArea.scrollIntoView({ block: 'nearest' }))
      },
      riverStationObjId(st) {
        if (!st || !this.ref) return ''
        const focusCand = 'focus' + st.wlKey
        if (this.ref.objects.some((o) => o.id === focusCand)) return focusCand
        const rvCand = 'river' + st.key
        return this.ref.objects.some((o) => o.id === rvCand) ? rvCand : ''
      },
      jumpLeveeToSection(lv) {
        if (!lv || !this.ref) return
        const secMatch = this.ref.sections.find((s) => s.branch === this.branch && (s.stationKey === lv.stationKey || s.name === lv.stationName?.replace(/站$/, '')))
        if (secMatch) {
          this.selectChartObject('focus' + secMatch.key)
          return
        }
        const mapByStation = { 'st-yy': 'focuswl-yy', 'st-zt': 'focuswl-zt' }
        const cand = mapByStation[lv.stationKey] || ('river' + lv.stationKey)
        if (this.ref.objects.some((o) => o.id === cand)) {
          this.activeTab = 'stations'
          this.objectId = cand
          this.$nextTick(() => this.$refs.chartArea && this.$refs.chartArea.scrollIntoView({ block: 'nearest' }))
        }
      },
      setAsRef(r) {
        if (!r || reverse(r) || !this.ids.includes(r.id)) return
        this.ids = [r.id, ...this.ids.filter((k) => k !== r.id)]
        if (this.focusId === r.id) this.focusId = this.ids[1] || r.id
        this.syncUrl()
        ArcoVue.Message.success(`已将「${r.name}」设为对比参照方案`)
      },
      removeCompareColumn(c) {
        if (!c) return
        if (!this.ids.includes(c.run.id) && c.isReverse) {
          this.showReverse = false
          this.inputGroup = '全部'
          this.syncUrl()
          ArcoVue.Message.success('已移除反算参考方案')
          return
        }
        if (this.ids.length <= 2) {
          ArcoVue.Message.warning('至少保留 2 套方案进行对比')
          return
        }
        this.ids = this.ids.filter((id) => id !== c.run.id)
        if (!this.ids.includes(this.focusId)) this.focusId = this.ids[1] || this.ids[0] || ''
        if (c.isReverse) this.showReverse = false
        else this.showReverse = this.showReverse && !!this.availableReverseRun
        this.inputGroup = '全部'
        this.syncUrl()
        ArcoVue.Message.success(`已从对比中移除「${c.run.name}」`)
      },
      applyReverseTriplePreset() {
        const landing = this.pool.find((r) => Boolean(D.chain(this.task, r)))
        if (!landing) return
        const triple = D.chain(this.task, landing)
        this.ids = [triple[0].id, triple[2].id]
        this.focusId = triple[2].id
        this.showReverse = true
        this.syncUrl()
        ArcoVue.Message.success('已一键载入「正算①基线 + 反算理论参考 + 正算②工程规整」三联对照')
      },
      goto(page, r) {
        const extra = (this.isReplayTask && this.replayBackId) ? { fromReplay: this.replayBackId } : {}
        location.href = S.navUrl('forecast2-' + page + '.html', this.taskId, r?.id, extra)
      },
      backToReplay() {
        location.href = './forecast2-replay.html' + (this.replayBackId ? ('?replay=' + encodeURIComponent(this.replayBackId) + '&tab=trial') : '')
      },
      openAdviceGenerator(targetCol) {
        if (!this.compareReady || !this.task) return
        const col = (targetCol && !targetCol.isReverse) ? targetCol : (this.focus || this.conclusion?.recommended)
        if (!col || col.isReverse) {
          ArcoVue.Message.warning('反算方案仅作理论参考，请选择工程可落地的正算方案生成调度建议单')
          return
        }
        const seq = this.taskLedger.filter((x) => x.kind !== 'note').length + 1
        this.adviceForm = D.buildAdviceSheet(this.task, col, this.ref, this.formalColumns, this.conclusion, seq)
        this.editingAdviceId = ''
        this.adviceMode = 'preview'
        this.adviceVisible = true
      },
      saveAdviceSheet() {
        const f = this.adviceForm
        if (!f) return
        if (!String(f.toUnit || '').trim() || !String(f.fromUnit || '').trim()) {
          ArcoVue.Message.warning('请填写主送单位与呈报单位')
          return
        }
        const entry = {
          ...S.clone(f),
          id: this.editingAdviceId || ('ADV-' + Date.now()),
          kind: 'advice',
          savedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
        }
        const list = readLedger()
        const idx = list.findIndex((x) => x.id === entry.id)
        if (idx >= 0) list.splice(idx, 1, entry)
        else list.unshift(entry)
        try {
          writeLedger(list)
          this.ledgerList = list
          const st = S.loadState()
          const t = (st.tasks || []).find((x) => x.id === this.taskId)
          if (t && Array.isArray(t.runs)) {
            t.runs.forEach((r) => {
              if (r.id === entry.runId) {
                r.recommended = true
                if (entry.externalOrderNo) r.linkedOrderId = entry.externalOrderNo
              } else if (r.calcKind !== 'reverse-opt') {
                r.recommended = false
              }
            })
            S.saveState(st)
            this.state = st
          }
          ArcoVue.Message.success(`《${entry.docNo}》已保存归档至「调令管理 > 调度建议单」，并将「${entry.runName}」标记为本次会商推荐方案`)
          this.adviceVisible = false
        } catch (_) {
          ArcoVue.Message.error('建议单保存失败，请检查浏览器存储空间')
        }
      },
      printAdviceSheet(sheetObj) {
        const sheet = sheetObj || this.adviceForm
        if (!sheet) return
        const html = D.buildAdviceDocHtml(sheet, false)
        const win = window.open('', '_blank', 'width=900,height=920')
        if (!win) {
          ArcoVue.Message.warning('浏览器拦截了打印弹窗，请允许弹出窗口或改用「导出 Word」')
          return
        }
        win.document.open()
        win.document.write(html)
        win.document.close()
        setTimeout(() => { try { win.focus(); win.print() } catch (_) { /* ignore */ } }, 260)
      },
      exportAdviceWord(sheetObj) {
        const sheet = sheetObj || this.adviceForm
        if (!sheet) return
        const html = D.buildAdviceDocHtml(sheet, true)
        const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${sheet.title}-${sheet.docNo}.doc`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        ArcoVue.Message.success('已导出标准公文格式 Word 文档（.doc），可直接用于呈报')
      },
      gotoOrdersAdviceTab() {
        location.href = './forecast2-orders.html?tab=advices'
      },
    },
    template: `
    <div class="list-master-detail-page dc-page dc">
      <div class="list-md-layout">
        <!-- 左侧独立白卡（严格对齐系统管理 list-master-detail 规范：sticky 视口撑满 + 通栏列表） -->
        <aside class="list-md-master" aria-label="预报与调度方案选择">
          <a-card class="general-card pro-page-card" :bordered="false">
            <div class="list-md-master-header">
              <div class="list-md-master-title-row">
                <h2 class="pro-menu-title">预报方案</h2>
              </div>
              <a-select
                class="dc-task-select"
                aria-label="预报任务"
                size="small"
                placeholder="选择预报方案"
                :model-value="task?.id"
                allow-search
                @change="changeTask($event)"
              >
                <a-option v-for="t in tasks" :key="t.id" :value="t.id" :label="t.name">{{ t.name }}</a-option>
              </a-select>
              <div v-if="task && taskBoundarySummary" class="dc-boundary-pill">{{ taskBoundarySummary }}</div>
            </div>

            <div v-if="task" class="dc-master-subhead">
              <span class="list-md-master-title dc-sub-title">调度方案</span>
              <span class="list-md-master-count">共 {{ pool.length }} 套 · 已选 {{ columns.length }} 套</span>
            </div>

            <div class="list-md-list">
              <div
                v-for="r in pool"
                :key="r.id"
                class="list-md-item"
                :class="{ 'is-active': ids.includes(r.id), 'is-disabled': !!blocked(r) }"
              >
                <div class="list-md-item-top">
                  <div class="dc-item-check">
                    <a-checkbox
                      :model-value="ids.includes(r.id)"
                      :disabled="!!blocked(r)"
                      @change="togglePickRun(r)"
                    >
                      <span class="list-md-item-title">{{ r.name }}</span>
                    </a-checkbox>
                  </div>
                </div>
                <div class="list-md-item-meta dc-item-actions-row">
                  <a-space size="mini" wrap>
                    <a-tag v-if="ids[0] === r.id" size="small" color="arcoblue">参照方案</a-tag>
                    <a-tag v-if="r.calcKind === 'reverse-opt'" size="small" color="purple">反算</a-tag>
                    <a-tag v-if="r.recommended" size="small" color="green">会商推荐</a-tag>
                    <span v-if="r.linkedOrderId">{{ r.linkedOrderId }}</span>
                  </a-space>
                  <a-button
                    v-if="ids[0] !== r.id && !blocked(r) && !reverse(r)"
                    type="text"
                    size="mini"
                    @click.stop="setRefFromSidebar(r)"
                  >设为参照</a-button>
                </div>
                <div v-if="blocked(r)" class="dc-risk" style="padding-left:22px;">{{ blocked(r) }}</div>
              </div>
              <a-empty v-if="task && !pool.length" description="暂无可用调度方案" />
            </div>
          </a-card>
        </aside>

        <!-- 右侧独立白卡（与左卡 16px 灰画布间隙，承接汇总表 + 单一合并页签分析区） -->
        <div class="list-md-detail">
          <a-card class="general-card" :bordered="false">
            <div v-if="!task" class="list-md-detail-empty">
              <a-empty :description="tasks.length ? '当前预报方案暂无可比调度方案，请选择其他预报方案' : '暂无包含两套同条件调度方案的任务'" />
            </div>
            <div v-else class="list-md-detail-body">
              <!-- 右卡顶部区：标题 + 快捷动作 + 方案比选汇总表 -->
              <div class="list-md-detail-header dc-detail-header">
                <div class="list-md-detail-header-main">
                  <div class="list-md-detail-heading">
                    <h3 class="list-md-detail-title">{{ task.name }}</h3>
                    <a-tag v-if="isReplayTask" size="small" color="purple">复盘试算（实测数据）</a-tag>
                  </div>
                  <a-space wrap class="list-md-detail-actions">
                    <a-button v-if="isReplayTask" size="small" type="outline" @click="backToReplay">返回洪后复盘</a-button>
                    <a-checkbox v-if="availableReverseRun && !ids.includes(availableReverseRun.id)" v-model="showReverse" @change="inputGroup = '全部'; syncUrl()">叠加反算参考</a-checkbox>
                    <a-button v-if="hasReverseTriple" size="small" type="outline" @click="applyReverseTriplePreset">正反算对照</a-button>
                    <a-button v-if="!isReplayTask" size="small" @click="gotoOrdersAdviceTab">建议单台账 ({{ ledgerList.length }})</a-button>
                  </a-space>
                </div>

                <a-alert v-if="warning" type="warning">{{ warning }}</a-alert>

                <div class="dc-scroll dc-summary">
                  <table class="dc-table">
                    <thead>
                      <tr>
                        <th rowspan="2">调度方案</th>
                        <th :colspan="isJoint ? 3 : hasRiver ? 2 : 1" class="dc-safety-title">防洪安全</th>
                        <th rowspan="2">调度合规</th><th rowspan="2">调度效益</th><th rowspan="2">操作</th>
                      </tr>
                      <tr>
                        <th v-if="hasRes">水库水情</th>
                        <th v-if="hasRiver">河道水情</th>
                        <th v-if="hasRiver">堤防风险</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="c in columns" :key="c.run.id">
                        <th>
                          <i :style="{background:c.color}"></i><b>{{ c.title }}</b>
                          <div class="dc-run-name" :title="c.run.name">{{ c.run.name }}</div>
                        </th>
                        <td v-if="hasRes">
                          <button class="dc-link dc-count" @click="jumpToTab('joint')">
                            <span>超汛限 <b :class="{ 'dc-risk': c.overview.flood }">{{ c.overview.flood }} 座</b></span>
                            <span>超设计 <b :class="{ bad: c.overview.design }">{{ c.overview.design }} 座</b></span>
                          </button>
                          <div class="dc-risk" v-if="c.redlines.overFloodHighRes.length">超防洪高 {{ c.redlines.overFloodHighRes.length }} 座</div>
                        </td>
                        <td v-if="hasRiver">
                          <button class="dc-link dc-count" @click="jumpToTab('stations')">
                            <span>超警戒 <b :class="{ 'dc-risk': c.overview.warn }">{{ c.overview.warn }} 站</b></span>
                            <span>超保证 <b :class="{ bad: c.overview.guar }">{{ c.overview.guar }} 站</b></span>
                          </button>
                        </td>
                        <td v-if="hasRiver">
                          <button class="dc-link dc-count" @click="jumpToTab('sections')">
                            <span>超过堤顶 <b :class="{bad:c.overview.overTop.count}">{{ c.overview.overTop.count }} 段 / {{ fmt(c.overview.overTop.km, 1) }} km</b></span>
                            <span>保证至堤顶 <b :class="{ 'dc-risk':c.overview.guarToTop.count }">{{ c.overview.guarToTop.count }} 段 / {{ fmt(c.overview.guarToTop.km, 1) }} km</b></span>
                          </button>
                        </td>
                        <td><button class="dc-link" :class="{bad:c.audit.exceeded.length}" @click="jumpToTab('issues')">{{ c.audit.compliance }}</button></td>
                        <td class="dc-benefit-cell">{{ c.audit.benefit }}
                          <div class="dc-caption" v-if="hasRiver">余姚最高 {{ fmt(c.b.summary.yuyaoPeak) }} m</div>
                          <div class="dc-caption" v-else>最短保供 {{ c.agg.minSupplyDays ?? '—' }} 天</div>
                        </td>
                        <td>
                          <a-space size="mini" class="dc-ops-row">
                            <a-button size="mini" type="text" @click="goto('diagnosis', c.run)">成果</a-button>
                            <a-button v-if="!c.isReverse && !isReplayTask" size="mini" type="text" :disabled="!compareReady" @click="openAdviceGenerator(c)">生成建议单</a-button>
                            <a-button v-if="!c.isReverse && c !== ref" size="mini" type="text" @click="setAsRef(c.run)">设为参照</a-button>
                            <a-button
                              size="mini"
                              type="text"
                              status="danger"
                              :disabled="ids.includes(c.run.id) && ids.length <= 2"
                              :title="(ids.includes(c.run.id) && ids.length <= 2) ? '至少保留 2 套方案进行对比' : '从本次比选中移除该方案'"
                              @click="removeCompareColumn(c)"
                            >移除</a-button>
                          </a-space>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- 右卡主内容区：单一合并页签（四库与下游 / 重要干支流 / 水位站 / 闸泵站 / 不合格项） -->
              <div class="list-md-detail-stack dc-detail-stack" ref="workspaceTabs">
                <a-tabs :active-key="activeTab" class="sr-detail-tabs dc-unified-tabs" @change="onUnifiedTabChange">
                  <a-tab-pane v-for="tb in unifiedTabs" :key="tb.id" :title="tb.title" />
                </a-tabs>

                <!-- Tab 1~4：上方过程图表 + 研判结论，下方联动明细表 -->
                <div v-if="activeTab !== 'issues'" class="dc-tab-pane-body" ref="chartArea">
                  <div class="dc-chart-toolbar">
                    <div class="dc-legend" style="margin:0;">
                      <b>{{ overview ? '最高水位（m）' : obj?.unit === 'm' ? '水位（m）' : '流量（m³/s）' }}</b>
                      <span v-for="c in columns" :key="c.run.id" :title="c.run.name"><i :style="{borderColor:c.color}"></i>{{ c.title }}</span>
                      <template v-if="activeTab === 'joint' && plotKey === 'total'">
                        <span><i style="border-color:#D97706;border-top-style:dashed"></i>区间来水</span>
                        <span>长虚线 叠加入流 · 短虚线 四库演进到流</span>
                      </template>
                      <span v-if="showObserved && obj?.obsKey && !(activeTab === 'joint' && ['total','routedReservoir','localInflow','release'].includes(plotKey))"><i style="border-color:#1D2129"></i>实测</span>
                      <span v-if="obj?.src.simulated" class="dc-risk">模拟阈值</span>
                      <span v-if="overview && activeTab === 'stations'"><i style="border-color:#FF7D00;border-top-style:dashed"></i>警戒水位</span>
                      <span v-if="overview && activeTab === 'stations'"><i style="border-color:#F53F3F;border-top-style:dashed"></i>保证水位</span>
                      <span v-if="obj?.limit != null"><i style="border-color:#FF7D00;border-top-style:dashed"></i>{{ obj.mark }} {{ obj.limit }}</span>
                      <span v-if="obj?.limit2 != null"><i style="border-color:#F53F3F;border-top-style:dashed"></i>{{ obj.mark2 }} {{ obj.limit2 }}</span>
                    </div>
                    <div class="dc-chip-row">
                      <a-select v-if="activeTab === 'sections'" size="small" v-model="branch" @change="objectId = ''" style="width:125px;">
                        <a-option v-for="x in branches" :key="x.key" :value="x.key">{{ x.name.split('（')[0] }}</a-option>
                      </a-select>
                      <a-select size="small" :model-value="overview ? 'all' : plotKey" @change="objectId = $event === 'all' ? '' : $event" style="width:220px;" allow-search>
                        <a-option v-if="['stations','sections'].includes(activeTab)" value="all">最高水位对比</a-option>
                        <a-option v-for="x in plotChoices" :key="x.id" :value="x.id" :label="x.label">{{ x.label }}</a-option>
                      </a-select>
                      <a-checkbox v-if="obj?.obsKey && !(activeTab === 'joint' && ['total','routedReservoir','localInflow','release'].includes(plotKey))" v-model="showObserved">实测</a-checkbox>
                    </div>
                  </div>

                  <div class="dc-cockpit">
                    <div class="dc-chart">
                      <forecast2-g2-chart v-if="chartSpec" :key="[taskId, activeTab, branch, plotKey, overview, ids.join(), showReverse, showObserved].join('-')"
                        :spec="chartSpec" :height="262" :aria-label="overview ? '最高水位对比' : (obj ? obj.label + '过程对比' : '过程对比')" />
                      <a-empty v-else description="暂无可比过程数据" />
                    </div>
                    <aside class="dc-findings">
                      <div class="dc-between">
                        <span class="list-md-detail-section-title" style="margin:0;">研判结论</span>
                        <a-select v-if="formalColumns.length > 2" :model-value="reviewTarget.run.id" size="mini" @change="focusId = $event" style="width:116px">
                          <a-option v-for="c in formalColumns.slice(1)" :key="c.run.id" :value="c.run.id">{{ c.title }}</a-option>
                        </a-select>
                        <span v-else class="dc-meta">{{ reviewTarget.title }} 较参照</span>
                      </div>
                      <p v-for="line in findings" :key="line">{{ line }}</p>
                      <div class="dc-caption" v-if="activeTab === 'joint' && ['localInflow','routedReservoir'].includes(plotKey)">
                        起报后 0–{{ ref.b.staggerSeries.at(-1)?.relHour }} h · 一大三中下泄按模型演进至余姚站
                      </div>
                      <div class="dc-caption" v-if="activeTab === 'sections'">断面水位按四预研判的关联测站及断面偏移推算。</div>
                      <div class="dc-caption" v-if="reviewTarget.audit.exceeded.length">超限项目 · {{ [...new Set(reviewTarget.audit.exceeded.map(x => x.name))].join('、') }}</div>
                    </aside>
                  </div>

                  <!-- Tab 1 明细：四库与下游（水库下泄演进峰值 + 骨干水库调洪与水位过程） -->
                  <template v-if="activeTab === 'joint'">
                    <div v-if="isJoint && flowRows.length" class="dc-sub-block">
                      <div class="list-md-detail-section-title" style="margin:0;">四库下泄与下游入流峰值</div>
                      <div class="dc-scroll">
                        <table class="dc-table">
                          <thead><tr><th>流量过程（点击切换曲线）</th><th>统计时段</th>
                            <th v-for="c in columns" :key="c.run.id">{{ c.title }} · 峰值（m³/s） / 峰现</th></tr></thead>
                          <tbody>
                            <tr v-for="row in flowRows" :key="row.id" class="dc-click" :class="{ 'dc-lit': plotKey === row.id }" @click="selectChartObject(row.id)">
                              <th><button>{{ row.label }}</button></th><td>起报后 0–{{ row.cells[0].hours }} h</td>
                              <td v-for="(cell, j) in row.cells" :key="j">
                                <b>{{ fmt(cell.value, 1) }}</b><small v-if="j">{{ diff(cell.value, row.cells[0].value, 1) }}</small>
                                <div class="dc-caption">{{ cell.time }}</div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div v-if="hasRes" class="dc-sub-block">
                      <div class="list-md-detail-section-title" style="margin:0;">骨干水库调洪安全与洪后保供</div>
                      <div class="dc-scroll">
                        <table class="dc-table">
                          <thead><tr><th>骨干水库（点击看库水位）</th>
                            <th v-for="c in columns" :key="'jr-' + c.run.id"><b><i :style="{ background: c.color }"></i>{{ c.title }}</b></th></tr></thead>
                          <tbody>
                            <tr v-for="(x, j) in ref.res" :key="x.spec.key" class="dc-click" :class="{ 'dc-lit': plotKey === 'res' + x.spec.key || plotKey === 'flow' + x.spec.key }" @click="selectChartObject('res' + x.spec.key)">
                              <th>
                                <div class="dc-between" style="gap:4px;">
                                  <button @click.stop="selectChartObject('res' + x.spec.key)">{{ x.spec.name }}</button>
                                  <a-button size="mini" type="text" @click.stop="selectChartObject('flow' + x.spec.key)">出库过程</a-button>
                                </div>
                                <div class="dc-caption">汛限 {{ fmt(x.spec.floodLimit) }}m / 防洪高 {{ fmt(x.spec.floodHigh) }}m</div>
                              </th>
                              <td v-for="c in columns" :key="c.run.id">
                                <a-tag size="small" :color="c.res[j].stats.riskStatus === '超设计' ? 'red' : c.res[j].stats.riskStatus === '超汛限' ? 'orange' : 'green'">{{ c.res[j].stats.riskStatus }}</a-tag>
                                <span>最高 <b>{{ fmt(c.res[j].stats.maxLevel) }}</b> m</span>
                                <div class="dc-caption">超限 {{ c.res[j].checkSummary.exceeded }} 项 · 保供 {{ c.res[j].stats.supplyDays }} 天</div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </template>

                  <!-- Tab 2 明细：重要干支流（干支流断面 + 堤防分段余高风险） -->
                  <template v-else-if="activeTab === 'sections'">
                    <div class="dc-sub-block">
                      <div class="dc-between">
                        <span class="list-md-detail-section-title" style="margin:0;">干支流断面最高水位对比</span>
                        <a-button v-if="!overview" size="mini" type="text" @click="objectId = ''">返回最高水位全景</a-button>
                      </div>
                      <div class="dc-scroll">
                        <table class="dc-table">
                          <thead><tr><th>河流 / 断面（点击看过程）</th><th>警戒 / 保证（m）</th>
                            <th v-for="c in columns" :key="c.run.id">{{ c.title }} · 最高水位（m） / 峰现</th></tr></thead>
                          <tbody>
                            <tr v-for="row in sectionRows" :key="row.key" class="dc-click" :class="{ 'dc-lit': plotKey === 'focus' + row.key }" @click="selectChartObject('focus' + row.key)">
                              <th><button>{{ row.name }}</button><div v-if="row.river" class="dc-caption">{{ row.river }} · {{ row.chainage }}</div></th>
                              <td>{{ row.warn == null ? '—' : fmt(row.warn) }} / {{ row.ensure == null ? '—' : fmt(row.ensure) }}</td>
                              <td v-for="(point, j) in row.cells" :key="j">
                                <b>{{ fmt(point.maxLevel) }}</b>
                                <small v-if="j">{{ diff(point.maxLevel, row.maxLevel) }}</small>
                                <a-tag size="small" :color="point.status === '超保证' ? 'red' : point.status === '超警戒' ? 'orange' : point.status === '正常' ? 'green' : 'gray'">{{ point.status }}</a-tag>
                                <div class="dc-caption">{{ point.maxTime }}</div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div class="dc-sub-block">
                      <div class="list-md-detail-section-title" style="margin:0;">堤防分段安全余高与风险等级（左右岸分开校核）</div>
                      <div class="dc-scroll">
                        <table class="dc-table">
                          <thead><tr><th>重点堤段</th>
                            <th v-for="c in columns" :key="'lv-' + c.run.id"><b><i :style="{ background: c.color }"></i>{{ c.title }}</b></th></tr></thead>
                          <tbody>
                            <tr v-for="(x, j) in ref.levees" :key="x.key" class="dc-click" @click="jumpLeveeToSection(x)">
                              <th>
                                <button @click.stop="jumpLeveeToSection(x)">{{ x.name.split('（')[0] }}</button>
                                <small>{{ x.bank }} · {{ fmt(x.lengthKm, 1) }} km</small>
                                <div class="dc-caption">关联 {{ x.stationName }} · 堤顶最低 {{ fmt(x.minCrest) }}m</div>
                              </th>
                              <td v-for="c in columns" :key="c.run.id">
                                <b>余高 {{ fmt(c.levees[j].freeboard) }} m</b>
                                <a-tag size="small" :color="c.levees[j].riskTagColor">{{ c.levees[j].risk }}</a-tag>
                                <div class="dc-caption">最高 {{ fmt(c.levees[j].maxLevel) }}m（{{ c.levees[j].maxTime }}）</div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </template>

                  <!-- Tab 3 明细：水位站（重点水位站 + 预报代表站） -->
                  <template v-else-if="activeTab === 'stations'">
                    <div class="dc-sub-block">
                      <div class="dc-between">
                        <span class="list-md-detail-section-title" style="margin:0;">重点水位站最高水位对比</span>
                        <a-button v-if="!overview" size="mini" type="text" @click="objectId = ''">返回最高水位全景</a-button>
                      </div>
                      <div class="dc-scroll">
                        <table class="dc-table">
                          <thead><tr><th>重点水位站（点击看过程）</th><th>警戒 / 保证（m）</th>
                            <th v-for="c in columns" :key="c.run.id">{{ c.title }} · 最高水位（m） / 峰现</th></tr></thead>
                          <tbody>
                            <tr v-for="row in stationRows" :key="row.key" class="dc-click" :class="{ 'dc-lit': plotKey === 'focus' + row.key }" @click="selectChartObject('focus' + row.key)">
                              <th><button>{{ row.name }}</button></th>
                              <td>{{ row.warn == null ? '—' : fmt(row.warn) }} / {{ row.ensure == null ? '—' : fmt(row.ensure) }} <a-tag v-if="row.simulated" size="small" color="orange">模拟</a-tag></td>
                              <td v-for="(point, j) in row.cells" :key="j">
                                <b>{{ fmt(point.maxLevel) }}</b>
                                <small v-if="j">{{ diff(point.maxLevel, row.maxLevel) }}</small>
                                <a-tag size="small" :color="point.status === '超保证' ? 'red' : point.status === '超警戒' ? 'orange' : point.status === '正常' ? 'green' : 'gray'">{{ point.status }}</a-tag>
                                <div class="dc-caption">{{ point.maxTime }}</div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div class="dc-sub-block">
                      <div class="list-md-detail-section-title" style="margin:0;">河道水情 · 预报代表站</div>
                      <div class="dc-scroll">
                        <table class="dc-table">
                          <thead><tr><th>代表站</th><th>警戒 / 保证（m）</th>
                            <th v-for="c in columns" :key="'rv-' + c.run.id">{{ c.title }} · 最高水位（m） / 峰现</th></tr></thead>
                          <tbody>
                            <tr v-for="(st, j) in ref.rivers" :key="st.key" class="dc-click" :class="{ 'dc-lit': plotKey === riverStationObjId(st) }" @click="riverStationObjId(st) && selectChartObject(riverStationObjId(st))">
                              <th><button>{{ st.name }}</button></th>
                              <td>{{ fmt(st.warn) }} / {{ fmt(st.ensure) }}</td>
                              <td v-for="c in columns" :key="c.run.id">
                                <b>{{ fmt(c.rivers[j].maxLevel) }}</b>
                                <a-tag size="small" :color="c.rivers[j].status === '超保证' ? 'red' : c.rivers[j].status === '超警戒' ? 'orange' : 'green'">{{ c.rivers[j].status }}</a-tag>
                                <div class="dc-caption">{{ c.rivers[j].maxTime }}</div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </template>

                  <!-- Tab 4 明细：闸泵站（闸泵排量工况 + 调度入参差异） -->
                  <template v-else-if="activeTab === 'works'">
                    <div class="dc-sub-block">
                      <div class="list-md-detail-section-title" style="margin:0;">重点水闸与泵站运行排量对比</div>
                      <div class="dc-scroll">
                        <table class="dc-table">
                          <thead><tr><th>工程名称（点击看过程）</th><th>类型 / 规模</th>
                            <th v-for="c in columns" :key="'wk-' + c.run.id">{{ c.title }} · 历时 / 排量</th></tr></thead>
                          <tbody>
                            <tr v-for="row in gatePumpSummaryRows" :key="row.id" class="dc-click" :class="{ 'dc-lit': plotKey === row.id }" @click="selectChartObject(row.id)">
                              <th><button>{{ row.name }}</button></th>
                              <td><a-tag size="small" :color="row.kindLabel === '水闸' ? 'arcoblue' : 'cyan'">{{ row.kindLabel }}</a-tag> <span class="dc-caption">{{ row.specText }}</span></td>
                              <td v-for="(cell, j) in row.cells" :key="j">
                                <b>{{ cell.main }}</b>
                                <div class="dc-caption">{{ cell.sub }}</div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div class="dc-sub-block">
                      <div class="dc-between dc-param-tools">
                        <span class="list-md-detail-section-title" style="margin:0;">调度入参与措施差异</span>
                        <a-space size="small" wrap>
                          <a-radio-group type="button" size="small" v-model="inputGroup">
                            <a-radio v-for="g in inputGroups" :key="g" :value="g">{{ g }}</a-radio>
                          </a-radio-group>
                          <a-checkbox v-model="diffOnly">只看差异</a-checkbox>
                        </a-space>
                      </div>
                      <div class="dc-scroll dc-parameters">
                        <table class="dc-table">
                          <thead>
                            <tr>
                              <th>调度工程</th><th>调度入参</th>
                              <th v-for="c in columns" :key="c.run.id" :title="c.run.name"><i :style="{ background: c.color }"></i>{{ c.title }}</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr v-for="row in visibleInputs" :key="row.id">
                              <th>{{ row.name }}</th><td>{{ row.label }}{{ row.unit ? '（' + row.unit + '）' : '' }}</td>
                              <td v-for="(cell, ci) in row.cells" :key="ci" class="dc-diff-cell" :class="{ 'is-changed': cell.changed }">
                                {{ cell.text }} <small v-if="cell.sub">{{ cell.sub }}</small>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                        <a-empty v-if="!visibleInputs.length" description="当前范围内没有入参差异" />
                      </div>
                      <div class="dc-meta">差值 = 各方案 − 参照方案。水闸自排量与泵站强排量分别统计，不作流域外排合计。</div>
                    </div>
                  </template>
                </div>

                <!-- Tab 5：不合格项（防洪安全底线越限 + 合规校核超限/待核项） -->
                <div v-else class="dc-tab-pane-body">
                  <div class="dc-sub-block">
                    <div class="list-md-detail-section-title" style="margin:0;">防洪安全底线越限汇总</div>
                    <div class="dc-scroll">
                      <table class="dc-table">
                        <thead><tr><th style="width:220px;">调度方案</th><th>底线状态</th><th>越限明细（点击定位对应页签）</th></tr></thead>
                        <tbody>
                          <tr v-for="row in redlineIssueRows" :key="'rl-' + row.col.run.id">
                            <th><i :style="{ background: row.col.color }"></i><b>{{ row.col.title }}</b><div class="dc-run-name">{{ row.col.run.name }}</div></th>
                            <td><a-tag size="small" :color="row.items.length ? 'red' : 'green'">{{ row.items.length ? '存在越限' : '全部达标' }}</a-tag></td>
                            <td>
                              <a-space v-if="row.items.length" size="mini" wrap>
                                <a-tag v-for="(it, idx) in row.items" :key="idx" size="small" :color="it.color" style="cursor:pointer;" @click="jumpToTab(it.tab)">{{ it.label }}</a-tag>
                              </a-space>
                              <span v-else class="dc-meta">防洪安全底线全部满足</span>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div class="dc-sub-block">
                    <div class="dc-between">
                      <span class="list-md-detail-section-title" style="margin:0;">合规校核不合格项明细</span>
                      <a-space size="small">
                        <span class="dc-meta">超限 <b class="bad">{{ checkStats.exceeded }}</b> · 待核 <b class="dc-risk">{{ checkStats.pending }}</b> · 已通过 <b class="good">{{ checkStats.passed }}</b></span>
                        <a-checkbox v-model="showPassedChecks">显示已通过项</a-checkbox>
                      </a-space>
                    </div>
                    <div class="dc-scroll">
                      <table v-if="displayedCheckRows.length" class="dc-table">
                        <thead><tr><th>工程</th><th>校核项目</th><th v-for="c in columns" :key="c.run.id">{{ c.title }} · 结果 / 要求</th></tr></thead>
                        <tbody>
                          <tr v-for="(row, i) in displayedCheckRows" :key="i">
                            <th>{{ row.project }}</th><td>{{ row.name }}</td>
                            <td v-for="(cell, j) in row.cells" :key="j">
                              <a-tag size="small" :color="cell.status === '超限' ? 'red' : cell.status === '通过' ? 'green' : 'orange'">{{ cell.status }}</a-tag>
                              {{ cell.actual }} / {{ cell.expected }}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                      <a-empty v-else description="当前比选方案全部校核通过，无不合格项" style="padding:28px 0;" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </a-card>
        </div>
      </div>

      <!-- 弹窗：《洪水调度建议单》编辑微调与 A4 公文正式预览 -->
      <a-modal
        v-model:visible="adviceVisible"
        :title="adviceForm ? ('生成《' + adviceForm.title + '》 · ' + adviceForm.docNo) : '生成洪水调度建议单'"
        width="960px"
        :body-style="{ maxHeight: '74vh', overflowY: 'auto', padding: '14px 20px' }"
      >
        <template v-if="adviceForm">
          <div class="dc-between" style="margin-bottom:12px;">
            <a-radio-group v-model="adviceMode" type="button" size="small">
              <a-radio value="preview">A4 正式公文预览</a-radio>
              <a-radio value="edit">在线编辑微调</a-radio>
            </a-radio-group>
            <a-space size="small">
              <a-tag color="arcoblue">{{ adviceForm.flowStatus }}</a-tag>
              <span class="dc-meta">调度令由外部指挥机构审定下发，本单用于呈报建议</span>
            </a-space>
          </div>

          <div v-if="adviceMode === 'preview'" class="dc-doc-preview">
            <h2 class="dc-doc-title">{{ adviceForm.title }}</h2>
            <div class="dc-doc-sub">建议单号：{{ adviceForm.docNo }}　｜　所属场次：{{ adviceForm.eventName }}</div>
            <div class="dc-doc-redline"></div>
            <table class="dc-doc-tbl">
              <tr>
                <td class="k" style="width:14%;">主送单位</td><td style="width:36%;">{{ adviceForm.toUnit }}</td>
                <td class="k" style="width:14%;">呈报单位</td><td style="width:36%;">{{ adviceForm.fromUnit }}</td>
              </tr>
              <tr>
                <td class="k">抄送单位</td><td>{{ adviceForm.ccUnit }}</td>
                <td class="k">建议生效时段</td><td>{{ adviceForm.effectiveRange }}</td>
              </tr>
              <tr>
                <td class="k">推荐方案</td><td><strong>{{ adviceForm.runName }}</strong></td>
                <td class="k">呈报时间</td><td>{{ adviceForm.createdAt }}</td>
              </tr>
            </table>
            <div class="dc-doc-sec">一、当前水雨工情与预报边界简述</div>
            <div class="dc-doc-box">{{ adviceForm.situationText }}</div>
            <div class="dc-doc-sec">二、分工程具体调度建议清单</div>
            <template v-if="adviceForm.reservoirActions && adviceForm.reservoirActions.length">
              <div style="font-weight:600;margin:6px 0 4px;font-size:12.5px;">1. 骨干水库群调度建议</div>
              <table class="dc-doc-tbl">
                <thead><tr><th>水库名称</th><th>起调/汛限</th><th>建议分期动作</th><th>核心控制指标</th><th>预计最高/期末水位</th></tr></thead>
                <tbody>
                  <tr v-for="(r, ri) in adviceForm.reservoirActions" :key="'dr-' + ri">
                    <td>{{ r.name }}</td><td>{{ r.curAndLimit }}</td><td>{{ r.action }}</td><td>{{ r.control }}</td><td>{{ r.result }}</td>
                  </tr>
                </tbody>
              </table>
            </template>
            <template v-if="adviceForm.gateActions && adviceForm.gateActions.length">
              <div style="font-weight:600;margin:6px 0 4px;font-size:12.5px;">{{ adviceForm.reservoirActions?.length ? '2' : '1' }}. 重点水闸调度建议</div>
              <table class="dc-doc-tbl">
                <thead><tr><th>水闸名称</th><th>类型</th><th>建议启闭策略</th><th>控制参数</th><th>预计自排/挡潮</th></tr></thead>
                <tbody>
                  <tr v-for="(g, gi) in adviceForm.gateActions" :key="'dg-' + gi">
                    <td>{{ g.name }}</td><td>{{ g.type }}</td><td>{{ g.strategy }}</td><td>{{ g.params }}</td><td>{{ g.effect }}</td>
                  </tr>
                </tbody>
              </table>
            </template>
            <template v-if="adviceForm.pumpActions && adviceForm.pumpActions.length">
              <div style="font-weight:600;margin:6px 0 4px;font-size:12.5px;">{{ (adviceForm.reservoirActions?.length ? 1 : 0) + (adviceForm.gateActions?.length ? 1 : 0) + 1 }}. 重点泵站调度建议</div>
              <table class="dc-doc-tbl">
                <thead><tr><th>泵站名称</th><th>建议启停策略</th><th>建议开机水位</th><th>投入流量/机组</th><th>预计运行时长/排量</th></tr></thead>
                <tbody>
                  <tr v-for="(p, pi) in adviceForm.pumpActions" :key="'dp-' + pi">
                    <td>{{ p.name }}</td><td>{{ p.strategy }}</td><td>{{ p.startLevel }}</td><td>{{ p.capacity }}</td><td>{{ p.effect }}</td>
                  </tr>
                </tbody>
              </table>
            </template>
            <div class="dc-doc-sec">三、预计调度成效与关键断面控制目标</div>
            <div class="dc-doc-box">{{ adviceForm.targetText }}</div>
            <div class="dc-doc-sec">四、剩余风险提示与现场防控建议</div>
            <div class="dc-doc-box">{{ adviceForm.riskText }}</div>
            <div class="dc-doc-sec">五、签核与外部正式调度令衔接</div>
            <table class="dc-doc-tbl">
              <tr>
                <td><strong>拟稿人：</strong>{{ adviceForm.drafter || '____________' }}</td>
                <td><strong>技术复核：</strong>{{ adviceForm.reviewer || '____________' }}</td>
                <td><strong>审核呈报：</strong>{{ adviceForm.approver || '____________' }}</td>
              </tr>
              <tr>
                <td><strong>流转状态：</strong>{{ adviceForm.flowStatus }}</td>
                <td colspan="2"><strong>外部正式调度令号：</strong>{{ adviceForm.externalOrderNo || '（待外部单位下发后于「调令管理」登记回填）' }}</td>
              </tr>
            </table>
          </div>

          <a-form v-else :model="adviceForm" layout="vertical" size="small">
            <a-row :gutter="12">
              <a-col :span="8"><a-form-item label="建议单号"><a-input v-model="adviceForm.docNo" /></a-form-item></a-col>
              <a-col :span="8"><a-form-item label="主送单位（调度令下发单位）" required><a-input v-model="adviceForm.toUnit" /></a-form-item></a-col>
              <a-col :span="8"><a-form-item label="呈报单位" required><a-input v-model="adviceForm.fromUnit" /></a-form-item></a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="12"><a-form-item label="抄送单位"><a-input v-model="adviceForm.ccUnit" /></a-form-item></a-col>
              <a-col :span="12"><a-form-item label="建议生效时段"><a-input v-model="adviceForm.effectiveRange" /></a-form-item></a-col>
            </a-row>
            <a-form-item label="一、当前水雨工情与预报边界简述"><a-textarea v-model="adviceForm.situationText" :auto-size="{ minRows: 2, maxRows: 4 }" /></a-form-item>

            <div v-if="(adviceForm.reservoirActions || []).length || (adviceForm.gateActions || []).length || (adviceForm.pumpActions || []).length" style="margin-bottom:12px;">
              <div style="font-size:13px;font-weight:600;color:var(--color-text-1);margin-bottom:6px;">二、分工程具体调度建议清单</div>
              <div v-if="(adviceForm.reservoirActions || []).length" style="margin-bottom:8px;">
                <div style="font-size:12px;font-weight:600;color:var(--color-text-2);margin-bottom:4px;">1. 骨干水库群调度建议</div>
                <table class="dc-doc-tbl">
                  <thead><tr><th style="width:120px;">水库名称</th><th style="width:160px;">建议动作</th><th>核心控制指标</th></tr></thead>
                  <tbody>
                    <tr v-for="(r, ri) in adviceForm.reservoirActions" :key="'edr-' + ri">
                      <td><strong>{{ r.name }}</strong></td>
                      <td><a-input v-model="r.action" size="mini" /></td>
                      <td><a-input v-model="r.control" size="mini" /></td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-if="(adviceForm.gateActions || []).length" style="margin-bottom:8px;">
                <div style="font-size:12px;font-weight:600;color:var(--color-text-2);margin-bottom:4px;">{{ adviceForm.reservoirActions?.length ? '2' : '1' }}. 重点水闸调度建议</div>
                <table class="dc-doc-tbl">
                  <thead><tr><th style="width:120px;">水闸名称</th><th style="width:190px;">建议启闭策略</th><th>控制参数</th></tr></thead>
                  <tbody>
                    <tr v-for="(g, gi) in adviceForm.gateActions" :key="'edg-' + gi">
                      <td><strong>{{ g.name }}</strong></td>
                      <td><a-input v-model="g.strategy" size="mini" /></td>
                      <td><a-input v-model="g.params" size="mini" /></td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-if="(adviceForm.pumpActions || []).length">
                <div style="font-size:12px;font-weight:600;color:var(--color-text-2);margin-bottom:4px;">{{ (adviceForm.reservoirActions?.length ? 1 : 0) + (adviceForm.gateActions?.length ? 1 : 0) + 1 }}. 重点泵站调度建议</div>
                <table class="dc-doc-tbl">
                  <thead><tr><th style="width:120px;">泵站名称</th><th style="width:190px;">建议启停策略</th><th>投入流量/机组</th></tr></thead>
                  <tbody>
                    <tr v-for="(p, pi) in adviceForm.pumpActions" :key="'edp-' + pi">
                      <td><strong>{{ p.name }}</strong></td>
                      <td><a-input v-model="p.strategy" size="mini" /></td>
                      <td><a-input v-model="p.capacity" size="mini" /></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <a-form-item label="三、预计调度成效与关键断面控制目标"><a-textarea v-model="adviceForm.targetText" :auto-size="{ minRows: 2, maxRows: 4 }" /></a-form-item>
            <a-form-item label="四、剩余风险提示与现场防控建议"><a-textarea v-model="adviceForm.riskText" :auto-size="{ minRows: 3, maxRows: 5 }" /></a-form-item>
            <a-row :gutter="12">
              <a-col :span="6"><a-form-item label="拟稿人"><a-input v-model="adviceForm.drafter" placeholder="姓名" /></a-form-item></a-col>
              <a-col :span="6"><a-form-item label="技术复核"><a-input v-model="adviceForm.reviewer" placeholder="姓名" /></a-form-item></a-col>
              <a-col :span="6"><a-form-item label="审核呈报"><a-input v-model="adviceForm.approver" placeholder="姓名" /></a-form-item></a-col>
              <a-col :span="6">
                <a-form-item label="流转状态">
                  <a-select v-model="adviceForm.flowStatus">
                    <a-option value="草稿">草稿</a-option>
                    <a-option value="已呈报待下令">已呈报待下令</a-option>
                    <a-option value="外部已下发调度令">外部已下发调度令</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="外部正式调度令号（外部单位下发后回填，非必填）">
              <a-input v-model="adviceForm.externalOrderNo" placeholder="例如：余防指调令〔2026〕第12号" />
            </a-form-item>
          </a-form>
        </template>

        <template #footer>
          <div class="dc-between">
            <a-space size="small">
              <a-button size="small" @click="printAdviceSheet()">打印 / 另存 PDF</a-button>
              <a-button size="small" @click="exportAdviceWord()">
                <template #icon><icon-download /></template>
                导出 Word (.doc)
              </a-button>
            </a-space>
            <a-space size="small">
              <a-button @click="adviceVisible = false">关闭</a-button>
              <a-button type="primary" @click="saveAdviceSheet">保存归档并设为推荐方案</a-button>
            </a-space>
          </div>
        </template>
      </a-modal>
    </div>`,
  }

  mountProPage({ pageKey: 'forecast2/decision', title: '方案比选', pageComponent: Page, breadcrumb: true })
})()
