// 预报调度 2.0 · 方案比选（按 prototype-demo 流程 B 复用 list-master-detail 双卡分栏样板）
;(function () {
  const D = window.F2Decision
  const S = window.Forecast2Store
  const C = window.F2Comparison
  const P = window.DispatchPreset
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

  const TAB_METRICS = {
    joint: [
      { key: 'maxLevel', label: '最高水位', unit: 'm', defaultOn: true },
      { key: 'outflowPeak', label: '最大出库/峰值流量', unit: 'm³/s', defaultOn: true },
      { key: 'inflowPeak', label: '入库洪峰', unit: 'm³/s', defaultOn: true },
      { key: 'peakReduction', label: '削峰率 / 错峰', unit: '%', defaultOn: true },
      { key: 'overFloodHrs', label: '超汛限历时 / 距防洪高', unit: 'h/m', defaultOn: false },
      { key: 'storageEnd', label: '蓄变量 / 期末水位', unit: '万m³/m', defaultOn: false },
      { key: 'supplyDays', label: '洪后保供', unit: '天', defaultOn: false },
      { key: 'maxFallRate', label: '最大降率', unit: 'm/h', defaultOn: false },
      { key: 'areaRain', label: '库区面雨量', unit: 'mm', defaultOn: false },
    ],
    sections: [
      { key: 'maxLevel', label: '最高水位', unit: 'm', defaultOn: true },
      { key: 'freeboard', label: '最小安全超高', unit: 'm', defaultOn: true },
      { key: 'overWarnHrs', label: '超警 / 超保历时', unit: 'h', defaultOn: true },
      { key: 'riseFall', label: '最大涨幅 / 期末退水', unit: 'm', defaultOn: false },
    ],
    stations: [
      { key: 'maxLevel', label: '最高水位', unit: 'm', defaultOn: true },
      { key: 'overWarnHrs', label: '超警 / 超保历时', unit: 'h', defaultOn: true },
      { key: 'maxFlow', label: '洪峰流量', unit: 'm³/s', defaultOn: true },
      { key: 'rainTotal', label: '累计雨量', unit: 'mm', defaultOn: false },
      { key: 'riseEnd', label: '最大涨幅 / 期末水位', unit: 'm', defaultOn: false },
    ],
    works: [
      { key: 'drainVol', label: '有效历时 / 累计排量', unit: 'h/万m³', defaultOn: true },
      { key: 'maxFlow', label: '峰值流量', unit: 'm³/s', defaultOn: true },
      { key: 'openingUnits', label: '开度与开孔 / 开机台数', unit: '', defaultOn: true },
      { key: 'switchCount', label: '启闭 / 启停频次', unit: '次', defaultOn: false },
      { key: 'utilization', label: '挡潮次数 / 装机利用率', unit: '', defaultOn: false },
      { key: 'innerPeak', label: '闸上/站前最高水位', unit: 'm', defaultOn: false },
    ],
    tides: [
      { key: 'drainHrs', label: '可自排 / 顶托历时', unit: 'h', defaultOn: true },
      { key: 'windowInfo', label: '自排窗口 / 首窗时段', unit: '', defaultOn: true },
      { key: 'headDiff', label: '最大自排水头差 / 内河峰', unit: 'm', defaultOn: true },
      { key: 'maxTide', label: '最高合成潮位', unit: 'm', defaultOn: false },
    ],
    levees: [
      { key: 'freeboard', label: '最小安全超高 / 风险', unit: 'm', defaultOn: true },
      { key: 'maxLevel', label: '沿程最高水位', unit: 'm', defaultOn: true },
      { key: 'overEnsureHrs', label: '超警 / 超保历时', unit: 'h', defaultOn: true },
      { key: 'lengthRisk', label: '堤段里程 / 有效堤顶', unit: 'km/m', defaultOn: false },
    ],
  }

  function defaultSelectedMetrics() {
    const out = {}
    Object.keys(TAB_METRICS).forEach((k) => {
      out[k] = TAB_METRICS[k].filter((m) => m.defaultOn).map((m) => m.key)
    })
    return out
  }

  function xmlEsc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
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
        activeTab: 'joint', // joint | sections | stations | works | tides | levees
        branch: 'yaojiang',
        entityId: '',
        metricId: '',
        objectId: '',
        showObserved: false,
        selectedMetrics: defaultSelectedMetrics(),
        chartDrawerOpen: false,
        showParamDiff: false,
        warning: '',
        inputGroup: '全部',
        diffOnly: false,
        adviceVisible: false,
        adviceMode: 'preview',
        adviceForm: null,
        editingAdviceId: '',
        ledgerList: [],
        pushModal: { visible: false, run: null, alreadyPushed: false, prevPushType: '' },
        presetDepositModal: {
          visible: false,
          col: null,
          depositMode: 'create',
          targetScenarioId: '',
          bumpKind: 'minor',
          nextVersion: 'v1.1',
          name: '',
          season: '主汛期（台汛）',
          status: 'active',
          applicableCond: '',
          prohibitedCond: '',
          desc: '',
          changeLog: '',
          scenarios: [],
        },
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
        if (typeof S.taskBoundarySummary === 'function') return S.taskBoundarySummary(this.task, sample)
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
      // 合并后的 6 个统一页签（已移除不合格项，新增潮位边界，堤防风险放最后）
      unifiedTabs() {
        return [
          { id: 'joint', title: '四库与下游', visible: this.hasRes },
          { id: 'sections', title: '重要干支流', visible: this.hasRiver },
          { id: 'stations', title: '水文站', visible: this.hasRiver },
          { id: 'works', title: '闸泵站', visible: this.hasRiver },
          { id: 'tides', title: '潮位边界', visible: this.hasRiver },
          { id: 'levees', title: '堤防风险', visible: this.hasRiver },
        ].filter((t) => t.visible)
      },
      activeTabMetricsMeta() {
        return TAB_METRICS[this.activeTab] || []
      },
      checkedMetricsMeta() {
        const meta = this.activeTabMetricsMeta
        const picked = this.selectedMetrics[this.activeTab] || []
        const list = meta.filter((m) => picked.includes(m.key))
        return list.length ? list : meta.slice(0, 1)
      },
      // 第一级下拉：先选工程 / 站点 / 潮位站 / 堤段 / 断面
      entityChoices() {
        if (!this.ref) return []
        if (this.activeTab === 'joint') {
          const list = []
          if (this.isJoint) list.push({ id: 'joint:all', label: '四库与下游联合' })
          else list.push({ id: 'joint:all', label: '四库联合汇总' })
          ;(this.ref.res || []).forEach((r) => {
            list.push({ id: 'res:' + r.spec.key, label: r.spec.name })
          })
          return list
        }
        if (this.activeTab === 'sections') {
          const list = [{ id: 'all', label: '全断面最高水位对比' }]
          ;(this.ref.sections || []).filter((s) => s.branch === this.branch).forEach((s) => {
            list.push({ id: 'sec:' + s.key, label: `${s.name}（${s.chainage}）` })
          })
          return list
        }
        if (this.activeTab === 'stations') {
          const list = [{ id: 'all', label: '重点站最高水位对比' }]
          ;(this.ref.hydroStations || []).forEach((st) => {
            const capText = (st.typeTags || []).map((t) => t.text).join('/')
            list.push({ id: 'hydro:' + st.hydroKey, label: capText ? `${st.name}（${capText}）` : st.name })
          })
          return list
        }
        if (this.activeTab === 'works') {
          const list = []
          ;(this.ref.gates || []).forEach((g) => {
            list.push({ id: 'gate:' + g.key, label: `【水闸】${g.name}` })
          })
          ;(this.ref.pumps || []).forEach((p) => {
            list.push({ id: 'pump:' + p.key, label: `【泵站】${p.name}` })
          })
          return list
        }
        if (this.activeTab === 'tides') {
          const list = [{ id: 'all', label: '全部潮位站自排历时对比' }]
          ;(this.ref.tides || []).forEach((td) => {
            list.push({ id: 'tide:' + td.key, label: td.name })
          })
          return list
        }
        if (this.activeTab === 'levees') {
          const list = [{ id: 'all', label: '全部堤段最小超高对比' }]
          ;(this.ref.levees || []).forEach((lv) => {
            list.push({ id: 'levee:' + lv.key, label: lv.name.split('（')[0] })
          })
          return list
        }
        return []
      },
      activeEntityId() {
        const list = this.entityChoices
        if (!list.length) return ''
        if (this.entityId && list.some((x) => x.id === this.entityId)) return this.entityId
        return list[0].id
      },
      // 第二级下拉：再选该工程/站点下关联的监测对比数据
      metricChoices() {
        if (!this.ref) return []
        const eid = this.activeEntityId
        if (!eid || eid === 'all') return []
        if (eid === 'joint:all') {
          return this.isJoint
            ? [
              { id: 'total', label: '余姚站叠加入流（m³/s）', objId: 'total' },
              { id: 'routedReservoir', label: '四库演进到流（m³/s）', objId: 'routedReservoir' },
              { id: 'localInflow', label: '下游区间来水（m³/s）', objId: 'localInflow' },
              { id: 'release', label: '四库同步下泄合计（m³/s）', objId: 'release' },
            ]
            : [{ id: 'release', label: '四库同步下泄合计（m³/s）', objId: 'release' }]
        }
        return (this.ref.objects || [])
          .filter((o) => o.entityId === eid)
          .map((o) => ({
            id: o.metricId || o.key,
            label: `${o.metricLabel || o.label}${o.unit ? '（' + o.unit + '）' : ''}`,
            objId: o.id,
          }))
      },
      activeMetricId() {
        const list = this.metricChoices
        if (!list.length) return ''
        if (this.metricId && list.some((x) => x.id === this.metricId)) return this.metricId
        return list[0].id
      },
      overview() { return ['stations', 'sections', 'tides', 'levees'].includes(this.activeTab) && this.activeEntityId === 'all' },
      plotKey() {
        if (this.overview) return ''
        const hit = this.metricChoices.find((m) => m.id === this.activeMetricId)
        return hit ? hit.objId : (this.objectId || '')
      },
      obj() { return (this.overview || !this.ref || !this.plotKey) ? null : C.jointObject(this.ref, this.plotKey) },
      chartUnitTitle() {
        if (this.overview) {
          if (this.activeTab === 'levees') return '最小安全超高（m）'
          if (this.activeTab === 'tides') return '可自排总历时（h）'
          return '最高水位（m）'
        }
        const u = this.obj?.unit || ''
        if (u === 'm') {
          if (this.obj?.metricId === 'opening') return '闸门开度（m）'
          if (this.obj?.metricId === 'freeboard') return '安全超高（m）'
          if (this.obj?.metricId === 'headDiff') return '自排水头差（m）'
          return '水位（m）'
        }
        if (u === 'm³/s') return '流量（m³/s）'
        if (u === 'mm') return '时段雨量（mm）'
        if (u === '台') return '开机台数（台）'
        return u
      },
      chartSpec() {
        if (!this.ref) return null
        if (this.overview) {
          if (this.activeTab === 'levees') return D.leveeOverviewChart(this.columns)
          if (this.activeTab === 'tides') return D.tideOverviewChart(this.columns, this.showObserved)
          return D.focusStationsChart(this.columns.map((c) => ({ ...c, focusStations: this.points(c) })))
        }
        if (!this.obj) return null
        if (this.activeTab === 'joint' && JOINT_SERIES_KEYS.includes(this.plotKey)) {
          return C.jointChart(this.columns, this.plotKey)
        }
        return D.chart(this.columns, this.obj, this.showObserved)
      },
      conclusion() { return this.compareReady ? C.conclusion(this.formalColumns, this.task) : null },
      reviewTarget() { return this.focus === this.ref ? (this.formalColumns[1] || this.columns[1] || this.ref) : this.focus },
      activeMatrix() {
        return this.buildTabMatrix(this.activeTab)
      },
      colSpanPerMetric() {
        return this.columns.length + (this.showObserved ? 1 : 0)
      },
      flowRows() {
        if (!this.isJoint || !this.columns.length) return []
        return C.flowRows(this.columns).map((row) => {
          const isResFlow = row.id.startsWith('flow')
          return {
            ...row,
            entityId: isResFlow ? ('res:' + row.id.slice(4)) : 'joint:all',
            metricId: isResFlow ? 'outflow' : row.id,
          }
        })
      },
      sectionRows() {
        if (!this.ref) return []
        return this.ref.sections
          .filter((row) => row.branch === this.branch)
          .map((row) => ({ ...row, cells: this.columns.map((c) => c.sections.find((p) => p.key === row.key)) }))
      },
      hydroRows() {
        if (!this.ref) return []
        return (this.ref.hydroStations || []).map((row) => ({
          ...row,
          cells: this.columns.map((c) => (c.hydroStations || []).find((p) => p.hydroKey === row.hydroKey) || row),
        }))
      },
      leveeRows() {
        if (!this.ref) return []
        return (this.ref.levees || []).map((row, idx) => ({
          ...row,
          cells: this.columns.map((c) => c.levees[idx] || row),
        }))
      },
      gatePumpSummaryRows() {
        if (!this.ref) return []
        const rows = []
        ;(this.ref.gates || []).forEach((g, idx) => {
          rows.push({
            id: 'flowEng' + g.key,
            entityId: 'gate:' + g.key,
            kind: 'gate',
            kindLabel: '水闸',
            name: g.name,
            specText: `${g.availHoles}/${g.totalHoles} 孔 · 设计 ${g.designFlow} m³/s`,
            cells: this.columns.map((c) => {
              const cg = c.gates[idx]
              return {
                main: `${cg?.drainHrs ?? 0} h / ${cg?.totalVol ?? 0} 万m³`,
                peakFlow: cg?.maxFlow ?? 0,
                openingText: `开度 ${Number(cg?.opening || 0).toFixed(1)}m · ${cg?.availHoles ?? 0}孔`,
                sub: cg?.hasTide ? `峰流 ${cg?.maxFlow ?? 0}m³/s · 挡潮 ${cg.blockCount || 0} 次` : `峰流 ${cg?.maxFlow ?? 0}m³/s`,
              }
            }),
          })
        })
        ;(this.ref.pumps || []).forEach((p, idx) => {
          rows.push({
            id: 'flowEng' + p.key,
            entityId: 'pump:' + p.key,
            kind: 'pump',
            kindLabel: '泵站',
            name: p.name,
            specText: `${p.availUnits || p.totalUnits || '—'} 台 · 装机 ${p.designFlow || '—'} m³/s`,
            cells: this.columns.map((c) => {
              const cp = c.pumps[idx]
              return {
                main: `${cp?.runHrs ?? 0} h / ${cp?.totalVol ?? 0} 万m³`,
                peakFlow: cp?.maxFlow ?? 0,
                openingText: `峰值 ${cp?.peakUnits ?? 0}/${cp?.availUnits ?? p.availUnits ?? 0} 台`,
                sub: `峰流 ${cp?.maxFlow ?? 0} m³/s`,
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
            items.push({ label: `较大及以上风险堤段 ${c.redlines.highRiskLevees.length} 段`, tab: 'levees', color: 'orange' })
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
        this.entityId = ''
        this.metricId = ''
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
        this.activeTab = this.unifiedTabs[0]?.id || 'joint'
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
      onMetricsCheckChange(tabId, vals) {
        if (!Array.isArray(vals) || !vals.length) {
          ArcoVue.Message.warning('请至少保留 1 项对比指标')
          return
        }
        this.selectedMetrics = { ...this.selectedMetrics, [tabId]: vals }
      },
      toggleChartDrawer() {
        this.chartDrawerOpen = !this.chartDrawerOpen
      },
      openRowTrend(row) {
        if (!row || !row.entityId) return
        this.entityId = row.entityId
        this.metricId = row.defaultMetric || ''
        this.chartDrawerOpen = true
        this.$nextTick(() => {
          const list = this.metricChoices
          if (list.length && (!this.metricId || !list.some((m) => m.id === this.metricId))) {
            this.metricId = list[0].id
          }
        })
      },
      buildTabMatrix(tabId) {
        const tabMeta = this.unifiedTabs.find((t) => t.id === tabId) || { id: tabId, title: tabId }
        const metrics = TAB_METRICS[tabId] || []
        const rows = []
        const summaryLines = []
        if (!this.ref || !this.columns.length) return { tabId, tabTitle: tabMeta.title, metrics, rows, summaryLines }
        const cols = this.columns
        const refCol = this.ref
        const tgtCol = this.reviewTarget || cols[1] || refCol
        const obsH = refCol.b?.obsHorizon != null ? Number(refCol.b.obsHorizon) : 36
        const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null)
        const maxObsField = (series, field) => {
          const pts = (series || []).filter((p) => p.relHour >= 0 && p.relHour <= obsH && p[field] != null)
          if (!pts.length) return null
          return Math.max(...pts.map((p) => Number(p[field])))
        }
        const fmtDiff = (val, base, digits = 2, lowerIsBetter = true) => {
          const a = num(val), b = num(base)
          if (a === null || b === null) return { diff: '', tone: '' }
          const d = S.round(a - b, digits)
          if (d === 0) return { diff: '持平', tone: '' }
          const txt = (d > 0 ? '+' : '') + D.fmt(d, digits)
          const tone = lowerIsBetter ? (d < 0 ? 'good' : 'bad') : (d > 0 ? 'good' : 'bad')
          return { diff: txt, tone }
        }

        if (tabId === 'joint') {
          if (refCol.res && refCol.res.length) {
            rows.push({ id: 'grp-res', isGroup: true, groupLabel: '骨干水库群（一大三中）' })
            refCol.res.forEach((r0, idx) => {
              const sp = r0.spec
              const obsLv = maxObsField(r0.series, 'observedLevel')
              const obsOut = maxObsField(r0.series, 'obsOutflow')
              const obsOverFlood = (r0.series || []).filter((p) => p.relHour >= 0 && p.relHour <= obsH && p.observedLevel != null && Number(p.observedLevel) >= Number(sp.floodLimit)).length
              const obsPts = (r0.series || []).filter((p) => p.relHour >= 0 && p.relHour <= obsH && p.observedLevel != null)
              const obsEndLv = obsPts.length ? Number(obsPts.at(-1).observedLevel) : null
              rows.push({
                id: 'res-' + sp.key,
                name: sp.name,
                sub: `汛限 ${D.fmt(sp.floodLimit)}m · 防洪高 ${D.fmt(sp.floodHigh)}m`,
                entityId: 'res:' + sp.key,
                defaultMetric: 'level',
                cells: {
                  maxLevel: {
                    obs: { text: obsLv != null ? `${D.fmt(obsLv)}` : '—', sub: obsLv != null ? `0–${obsH}h实测峰` : '' },
                    schemes: cols.map((c, ci) => {
                      const st = c.res[idx].stats
                      const df = ci ? fmtDiff(st.maxLevel, r0.stats.maxLevel, 2, true) : { diff: '', tone: '' }
                      return {
                        text: D.fmt(st.maxLevel),
                        diff: df.diff,
                        diffTone: df.tone,
                        tag: st.riskStatus,
                        tagColor: st.riskStatus === '超设计' ? 'red' : st.riskStatus === '超汛限' ? 'orange' : 'green',
                        sub: st.maxLevelTime || '',
                      }
                    }),
                  },
                  outflowPeak: {
                    obs: { text: obsOut != null ? `${D.fmt(obsOut, 1)}` : '—', sub: obsOut != null ? `0–${obsH}h实测峰` : '' },
                    schemes: cols.map((c, ci) => {
                      const st = c.res[idx].stats
                      const df = ci ? fmtDiff(st.outflowPeak, r0.stats.outflowPeak, 1, true) : { diff: '', tone: '' }
                      return { text: D.fmt(st.outflowPeak, 1), diff: df.diff, diffTone: df.tone, sub: `安全泄量 ${sp.safeDischarge}` }
                    }),
                  },
                  inflowPeak: {
                    obs: { text: '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const st = c.res[idx].stats
                      const df = ci ? fmtDiff(st.inflowPeak, r0.stats.inflowPeak, 1, true) : { diff: '', tone: '' }
                      return { text: D.fmt(st.inflowPeak, 1), diff: df.diff, diffTone: df.tone, sub: `来水 ${D.fmt(st.totalInflowVol, 0)}万m³` }
                    }),
                  },
                  peakReduction: {
                    obs: { text: '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const st = c.res[idx].stats
                      const df = ci ? fmtDiff(st.peakReduction, r0.stats.peakReduction, 1, false) : { diff: '', tone: '' }
                      return {
                        text: st.peakReduction != null ? `${D.fmt(st.peakReduction, 1)}%` : '—',
                        diff: df.diff,
                        diffTone: df.tone,
                        sub: `削峰 ${D.fmt(st.peakReductionFlow, 1)} · 滞后 ${st.peakLagHours ?? 0}h`,
                      }
                    }),
                  },
                  overFloodHrs: {
                    obs: { text: obsPts.length ? `${obsOverFlood} h` : '—', sub: obsLv != null ? `距防洪高 ${D.fmt(sp.floodHigh - obsLv)}m` : '' },
                    schemes: cols.map((c, ci) => {
                      const st = c.res[idx].stats
                      const margin = S.round(Number(sp.floodHigh) - Number(st.maxLevel), 2)
                      const refMargin = S.round(Number(sp.floodHigh) - Number(r0.stats.maxLevel), 2)
                      const df = ci ? fmtDiff(margin, refMargin, 2, false) : { diff: '', tone: '' }
                      return { text: `${st.overFloodHrs ?? 0} h`, diff: df.diff, diffTone: df.tone, sub: `距防洪高 ${margin >= 0 ? '+' : ''}${D.fmt(margin)}m` }
                    }),
                  },
                  storageEnd: {
                    obs: { text: obsEndLv != null ? `期末 ${D.fmt(obsEndLv)}m` : '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const st = c.res[idx].stats
                      const df = ci ? fmtDiff(st.storageChange, r0.stats.storageChange, 1, false) : { diff: '', tone: '' }
                      return { text: `${Number(st.storageChange) >= 0 ? '+' : ''}${D.fmt(st.storageChange, 1)}`, diff: df.diff, diffTone: df.tone, sub: `期末 ${D.fmt(st.endLevel)}m` }
                    }),
                  },
                  supplyDays: {
                    obs: { text: '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const st = c.res[idx].stats
                      const df = ci ? fmtDiff(st.supplyDays, r0.stats.supplyDays, 0, false) : { diff: '', tone: '' }
                      return { text: String(st.supplyDays ?? '—'), diff: df.diff, diffTone: df.tone, sub: `日供 ${sp.dailySupply}万m³` }
                    }),
                  },
                  maxFallRate: {
                    obs: { text: '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const st = c.res[idx].stats
                      const df = ci ? fmtDiff(st.maxFallRate, r0.stats.maxFallRate, 3, true) : { diff: '', tone: '' }
                      return { text: D.fmt(st.maxFallRate, 3), diff: df.diff, diffTone: df.tone, sub: `涨率 ${D.fmt(st.maxRiseRate, 3)}` }
                    }),
                  },
                  areaRain: {
                    obs: { text: '—', sub: '' },
                    schemes: cols.map((c) => ({ text: D.fmt(c.res[idx].stats.areaRain, 1), diff: '', diffTone: '', sub: '' })),
                  },
                },
              })
            })
          }
          if (this.isJoint && this.flowRows.length) {
            rows.push({ id: 'grp-joint', isGroup: true, groupLabel: '四库下泄与下游演进关键节点' })
            const jointOnlyRows = this.flowRows.filter((r) => !r.id.startsWith('flow'))
            jointOnlyRows.forEach((fr) => {
              const emptyCell = () => ({ obs: { text: '—', sub: '' }, schemes: cols.map(() => ({ text: '—', diff: '', diffTone: '', sub: '' })) })
              rows.push({
                id: 'jt-' + fr.id,
                name: fr.label,
                sub: `起报后 0–${fr.cells[0]?.hours || 48} h 演进`,
                entityId: 'joint:all',
                defaultMetric: fr.id,
                cells: {
                  maxLevel: emptyCell(),
                  outflowPeak: {
                    obs: { text: '—', sub: '' },
                    schemes: fr.cells.map((cell, ci) => {
                      const df = ci ? fmtDiff(cell.value, fr.cells[0].value, 1, true) : { diff: '', tone: '' }
                      return { text: D.fmt(cell.value, 1), diff: df.diff, diffTone: df.tone, sub: cell.time || '' }
                    }),
                  },
                  inflowPeak: emptyCell(),
                  peakReduction: emptyCell(),
                  overFloodHrs: emptyCell(),
                  storageEnd: emptyCell(),
                  supplyDays: emptyCell(),
                  maxFallRate: emptyCell(),
                  areaRain: emptyCell(),
                },
              })
            })
          }
          const refRed = refCol.agg.jointPeakReduction
          const tgtRed = tgtCol.agg.jointPeakReduction
          const redDiff = (num(tgtRed) !== null && num(refRed) !== null) ? S.round(tgtRed - refRed, 1) : null
          summaryLines.push(`水库防洪安全：${cols.map((c) => `${c.title}超汛限 ${c.overview.flood} 座 / 超设计 ${c.overview.design} 座`).join('；')}。`)
          if (redDiff !== null && tgtCol !== refCol) {
            summaryLines.push(`联合削峰与保供：${tgtCol.title}四库联合削峰率 ${D.fmt(tgtRed, 1)}%（较参照 ${redDiff >= 0 ? '+' : ''}${D.fmt(redDiff, 1)}%），洪后最短保供 ${tgtCol.agg.minSupplyDays ?? '—'} 天（参照 ${refCol.agg.minSupplyDays ?? '—'} 天）。`)
          }
          if (this.isJoint) {
            const totalRow = this.flowRows.find((r) => r.id === 'total')
            if (totalRow && totalRow.cells.length > 1) {
              const df = fmtDiff(totalRow.cells[1].value, totalRow.cells[0].value, 1, true)
              summaryLines.push(`下游叠加防洪：${cols[1].title}余姚站叠加入流峰 ${D.fmt(totalRow.cells[1].value, 1)} m³/s（较参照 ${df.diff || '持平'}），余姚站最高水位 ${D.fmt(cols[1].b.summary.yuyaoPeak)} m（参照 ${D.fmt(refCol.b.summary.yuyaoPeak)} m）。`)
            }
          }
        } else if (tabId === 'sections') {
          this.sectionRows.forEach((row) => {
            rows.push({
              id: 'sec-' + row.key,
              name: row.name,
              sub: `${row.river || ''} ${row.chainage || ''} · 警 ${row.warn ?? '—'} / 保 ${row.ensure ?? '—'}m`,
              entityId: 'sec:' + row.key,
              defaultMetric: 'level',
              cells: {
                maxLevel: {
                  obs: { text: row.obsMaxLevel != null ? D.fmt(row.obsMaxLevel) : '—', sub: row.obsMaxLevel != null ? `0–${obsH}h实测峰` : '' },
                  schemes: row.cells.map((pt, ci) => {
                    const df = ci ? fmtDiff(pt.maxLevel, row.maxLevel, 2, true) : { diff: '', tone: '' }
                    return {
                      text: D.fmt(pt.maxLevel),
                      diff: df.diff,
                      diffTone: df.tone,
                      tag: pt.status,
                      tagColor: pt.status === '超保证' ? 'red' : pt.status === '超警戒' ? 'orange' : pt.status === '正常' ? 'green' : 'gray',
                      sub: pt.maxTime || '',
                    }
                  }),
                },
                freeboard: {
                  obs: { text: row.obsFreeboard != null ? D.fmt(row.obsFreeboard) : '—', sub: row.crest != null ? `堤顶 ${D.fmt(row.crest)}m` : '' },
                  schemes: row.cells.map((pt, ci) => {
                    const df = ci ? fmtDiff(pt.freeboard, row.freeboard, 2, false) : { diff: '', tone: '' }
                    return { text: pt.freeboard != null ? D.fmt(pt.freeboard) : '—', diff: df.diff, diffTone: df.tone, sub: pt.crest != null ? `堤顶 ${D.fmt(pt.crest)}m` : '' }
                  }),
                },
                overWarnHrs: {
                  obs: { text: row.obsOverWarnHrs != null ? `${row.obsOverWarnHrs} / ${row.obsOverEnsureHrs ?? 0}` : '—', sub: '超警 / 超保' },
                  schemes: row.cells.map((pt, ci) => {
                    const df = ci ? fmtDiff(pt.overEnsureHrs, row.overEnsureHrs, 0, true) : { diff: '', tone: '' }
                    return { text: `${pt.overWarnHrs ?? 0} / ${pt.overEnsureHrs ?? 0}`, diff: df.diff, diffTone: df.tone, sub: '超警 / 超保' }
                  }),
                },
                riseFall: {
                  obs: { text: '—', sub: '' },
                  schemes: row.cells.map((pt) => ({
                    text: pt.maxRise != null ? `+${D.fmt(pt.maxRise)}` : '—',
                    diff: '',
                    diffTone: '',
                    sub: pt.endDrop != null ? `退水 -${D.fmt(pt.endDrop)}m` : '',
                  })),
                },
              },
            })
          })
          const branchObj = this.branches.find((b) => b.key === this.branch)
          const bName = branchObj ? branchObj.name.split('（')[0] : '当前支流'
          const perColStats = cols.map((c) => {
            const list = (c.sections || []).filter((s) => s.branch === this.branch)
            const guar = list.filter((s) => s.status === '超保证').length
            const warn = list.filter((s) => s.status === '超警戒').length
            const worst = list.slice().sort((a, b) => Number(b.maxLevel || 0) - Number(a.maxLevel || 0))[0]
            return `${c.title}：超保 ${guar} / 超警 ${warn} 断面${worst ? `（最高 ${worst.name} ${D.fmt(worst.maxLevel)}m）` : ''}`
          })
          summaryLines.push(`${bName}全线对比：${perColStats.join('；')}。`)
        } else if (tabId === 'stations') {
          this.hydroRows.forEach((row) => {
            rows.push({
              id: 'hy-' + row.hydroKey,
              name: row.name,
              sub: `警 ${row.warn ?? '—'} / 保 ${row.ensure ?? '—'}m${row.stationCode ? ' · ' + row.stationCode : ''}`,
              tags: row.typeTags,
              entityId: 'hydro:' + row.hydroKey,
              defaultMetric: 'level',
              cells: {
                maxLevel: {
                  obs: { text: row.obsMaxLevel != null ? D.fmt(row.obsMaxLevel) : '—', sub: row.obsMaxLevel != null ? `0–${obsH}h实测峰` : '' },
                  schemes: row.cells.map((pt, ci) => {
                    const df = ci ? fmtDiff(pt.maxLevel, row.maxLevel, 2, true) : { diff: '', tone: '' }
                    return {
                      text: D.fmt(pt.maxLevel),
                      diff: df.diff,
                      diffTone: df.tone,
                      tag: pt.status,
                      tagColor: pt.status === '超保证' ? 'red' : pt.status === '超警戒' ? 'orange' : pt.status === '正常' ? 'green' : 'gray',
                      sub: pt.maxTime || '',
                    }
                  }),
                },
                overWarnHrs: {
                  obs: { text: row.obsOverWarnHrs != null ? `${row.obsOverWarnHrs} / ${row.obsOverEnsureHrs ?? 0}` : '—', sub: '超警 / 超保' },
                  schemes: row.cells.map((pt, ci) => {
                    const df = ci ? fmtDiff(pt.overEnsureHrs, row.overEnsureHrs, 0, true) : { diff: '', tone: '' }
                    return { text: `${pt.overWarnHrs ?? 0} / ${pt.overEnsureHrs ?? 0}`, diff: df.diff, diffTone: df.tone, sub: '超警 / 超保' }
                  }),
                },
                maxFlow: {
                  obs: { text: row.obsMaxFlow != null ? D.fmt(row.obsMaxFlow, 1) : '—', sub: row.obsMaxFlow != null ? '实测峰' : '' },
                  schemes: row.cells.map((pt, ci) => {
                    const df = ci ? fmtDiff(pt.maxFlow, row.maxFlow, 1, true) : { diff: '', tone: '' }
                    return { text: pt.maxFlow != null ? D.fmt(pt.maxFlow, 1) : '—', diff: df.diff, diffTone: df.tone, sub: pt.maxFlowTime || '' }
                  }),
                },
                rainTotal: {
                  obs: { text: row.obsRainTotal != null ? D.fmt(row.obsRainTotal, 1) : '—', sub: row.obsRainTotal != null ? `0–${obsH}h实测` : '' },
                  schemes: row.cells.map((pt) => ({
                    text: pt.rainTotal != null ? D.fmt(pt.rainTotal, 1) : '—',
                    diff: '',
                    diffTone: '',
                    sub: pt.hasRain ? '预见期累计' : '',
                  })),
                },
                riseEnd: {
                  obs: { text: row.obsMaxRise != null ? `+${D.fmt(row.obsMaxRise)}` : '—', sub: row.obsEndLevel != null ? `期末 ${D.fmt(row.obsEndLevel)}m` : '' },
                  schemes: row.cells.map((pt) => ({
                    text: pt.maxRise != null ? `+${D.fmt(pt.maxRise)}` : '—',
                    diff: '',
                    diffTone: '',
                    sub: pt.endLevel != null ? `期末 ${D.fmt(pt.endLevel)}m` : '',
                  })),
                },
              },
            })
          })
          summaryLines.push(`河道水文站汇总：${cols.map((c) => `${c.title}超保证 ${c.overview.guar} 站 / 超警戒 ${c.overview.warn} 站（余姚站峰 ${D.fmt(c.b.summary.yuyaoPeak)}m）`).join('；')}。`)
          if (this.showObserved) {
            const yyRow = this.hydroRows.find((r) => r.name.includes('余姚'))
            if (yyRow && yyRow.obsMaxLevel != null) {
              summaryLines.push(`实况对照（0–${obsH}h）：余姚站实测最高水位 ${D.fmt(yyRow.obsMaxLevel)} m，已单列于表格各指标左侧供同窗比对。`)
            }
          }
        } else if (tabId === 'works') {
          const gates0 = refCol.gates || []
          const pumps0 = refCol.pumps || []
          if (gates0.length) {
            rows.push({ id: 'grp-gate', isGroup: true, groupLabel: `重点水闸（${gates0.length} 座）` })
            gates0.forEach((g0, idx) => {
              const obsPts = (g0.series || []).filter((p) => p.relHour >= 0 && p.relHour <= obsH && p.obsFlow != null)
              const obsDrainHrs = obsPts.filter((p) => p.obsIsOpen).length
              const obsVol = S.round(obsPts.reduce((s, p) => s + Number(p.obsFlow || 0) * 0.36, 0), 0)
              const obsMaxFlow = obsPts.length ? Math.max(...obsPts.map((p) => Number(p.obsFlow || 0))) : null
              const obsMaxOpen = obsPts.length ? Math.max(...obsPts.map((p) => Number(p.obsOpening || 0))) : null
              const obsSwitch = (g0.obsSwitchEvents || []).filter((e) => e.relHour >= 0 && e.relHour <= obsH).length
              const obsInnerPeak = maxObsField(g0.series, 'obsInner')
              rows.push({
                id: 'g-' + g0.key,
                name: g0.name,
                sub: `${g0.availHoles}/${g0.totalHoles} 孔 · 设计 ${g0.designFlow} m³/s`,
                tags: [{ text: '水闸', color: 'arcoblue' }],
                entityId: 'gate:' + g0.key,
                defaultMetric: 'flow',
                cells: {
                  drainVol: {
                    obs: { text: obsPts.length ? `${obsDrainHrs}h / ${obsVol}` : '—', sub: obsPts.length ? `0–${obsH}h实测` : '' },
                    schemes: cols.map((c, ci) => {
                      const cg = c.gates[idx]
                      const df = ci ? fmtDiff(cg.totalVol, g0.totalVol, 0, false) : { diff: '', tone: '' }
                      return { text: `${cg.drainHrs ?? 0}h / ${cg.totalVol ?? 0}`, diff: df.diff, diffTone: df.tone, sub: '历时 / 万m³' }
                    }),
                  },
                  maxFlow: {
                    obs: { text: obsMaxFlow != null ? D.fmt(obsMaxFlow, 1) : '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const cg = c.gates[idx]
                      const df = ci ? fmtDiff(cg.maxFlow, g0.maxFlow, 1, false) : { diff: '', tone: '' }
                      return { text: D.fmt(cg.maxFlow, 1), diff: df.diff, diffTone: df.tone, sub: `设计 ${cg.designFlow}` }
                    }),
                  },
                  openingUnits: {
                    obs: { text: obsMaxOpen != null ? `开度 ${D.fmt(obsMaxOpen, 1)}m` : '—', sub: obsPts.length ? `${g0.availHoles}孔` : '' },
                    schemes: cols.map((c, ci) => {
                      const cg = c.gates[idx]
                      const df = ci ? fmtDiff(cg.opening, g0.opening, 1, false) : { diff: '', tone: '' }
                      return { text: `开度 ${D.fmt(cg.opening, 1)}m`, diff: df.diff, diffTone: df.tone, sub: `${cg.availHoles}/${cg.totalHoles} 孔` }
                    }),
                  },
                  switchCount: {
                    obs: { text: obsPts.length ? `${obsSwitch} 次` : '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const cg = c.gates[idx]
                      const cnt = (cg.switchEvents || []).length
                      const refCnt = (g0.switchEvents || []).length
                      const df = ci ? fmtDiff(cnt, refCnt, 0, true) : { diff: '', tone: '' }
                      return { text: `${cnt} 次`, diff: df.diff, diffTone: df.tone, sub: '开闭切换' }
                    }),
                  },
                  utilization: {
                    obs: { text: '—', sub: '' },
                    schemes: cols.map((c) => {
                      const cg = c.gates[idx]
                      const pct = cg.totalHoles ? Math.round((cg.availHoles / cg.totalHoles) * 100) : 0
                      return { text: cg.hasTide ? `挡潮 ${cg.blockCount || 0} 次` : `孔用 ${pct}%`, diff: '', diffTone: '', sub: cg.hasTide ? `孔用 ${pct}%` : '内河节制' }
                    }),
                  },
                  innerPeak: {
                    obs: { text: obsInnerPeak != null ? D.fmt(obsInnerPeak) : '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const cg = c.gates[idx]
                      const df = ci ? fmtDiff(cg.innerPeak, g0.innerPeak, 2, true) : { diff: '', tone: '' }
                      return { text: D.fmt(cg.innerPeak), diff: df.diff, diffTone: df.tone, sub: cg.innerPeakTime || '' }
                    }),
                  },
                },
              })
            })
          }
          if (pumps0.length) {
            rows.push({ id: 'grp-pump', isGroup: true, groupLabel: `重点泵站（${pumps0.length} 座）` })
            pumps0.forEach((p0, idx) => {
              const obsPts = (p0.series || []).filter((p) => p.relHour >= 0 && p.relHour <= obsH && p.obsFlow != null)
              const obsRunHrs = obsPts.filter((p) => p.obsRunning).length
              const obsVol = S.round(obsPts.reduce((s, p) => s + Number(p.obsFlow || 0) * 0.36, 0), 0)
              const obsMaxFlow = obsPts.length ? Math.max(...obsPts.map((p) => Number(p.obsFlow || 0))) : null
              const obsPeakUnits = obsPts.length ? Math.max(...obsPts.map((p) => Number(p.obsUnits || 0))) : null
              const obsSwitch = (p0.obsSwitchEvents || []).filter((e) => e.relHour >= 0 && e.relHour <= obsH).length
              const obsLvPeak = maxObsField(p0.series, 'obsLevel')
              rows.push({
                id: 'p-' + p0.key,
                name: p0.name,
                sub: `${p0.availUnits || p0.totalUnits} 台 · 装机 ${p0.designFlow} m³/s`,
                tags: [{ text: '泵站', color: 'cyan' }],
                entityId: 'pump:' + p0.key,
                defaultMetric: 'flow',
                cells: {
                  drainVol: {
                    obs: { text: obsPts.length ? `${obsRunHrs}h / ${obsVol}` : '—', sub: obsPts.length ? `0–${obsH}h实测` : '' },
                    schemes: cols.map((c, ci) => {
                      const cp = c.pumps[idx]
                      const df = ci ? fmtDiff(cp.totalVol, p0.totalVol, 0, false) : { diff: '', tone: '' }
                      return { text: `${cp.runHrs ?? 0}h / ${cp.totalVol ?? 0}`, diff: df.diff, diffTone: df.tone, sub: '历时 / 万m³' }
                    }),
                  },
                  maxFlow: {
                    obs: { text: obsMaxFlow != null ? D.fmt(obsMaxFlow, 1) : '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const cp = c.pumps[idx]
                      const df = ci ? fmtDiff(cp.maxFlow, p0.maxFlow, 1, false) : { diff: '', tone: '' }
                      return { text: D.fmt(cp.maxFlow, 1), diff: df.diff, diffTone: df.tone, sub: `设计 ${cp.designFlow}` }
                    }),
                  },
                  openingUnits: {
                    obs: { text: obsPeakUnits != null ? `峰 ${obsPeakUnits}/${p0.availUnits} 台` : '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const cp = c.pumps[idx]
                      const df = ci ? fmtDiff(cp.peakUnits, p0.peakUnits, 0, false) : { diff: '', tone: '' }
                      return { text: `峰 ${cp.peakUnits ?? 0}/${cp.availUnits} 台`, diff: df.diff, diffTone: df.tone, sub: `开机 ${cp.effStart}m` }
                    }),
                  },
                  switchCount: {
                    obs: { text: obsPts.length ? `${obsSwitch} 次` : '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const cp = c.pumps[idx]
                      const cnt = (cp.switchEvents || []).length
                      const refCnt = (p0.switchEvents || []).length
                      const df = ci ? fmtDiff(cnt, refCnt, 0, true) : { diff: '', tone: '' }
                      return { text: `${cnt} 次`, diff: df.diff, diffTone: df.tone, sub: '启停切换' }
                    }),
                  },
                  utilization: {
                    obs: { text: obsPeakUnits != null && p0.availUnits ? `${Math.round((obsPeakUnits / p0.availUnits) * 100)}%` : '—', sub: '' },
                    schemes: cols.map((c) => {
                      const cp = c.pumps[idx]
                      const pct = cp.availUnits ? Math.round(((cp.peakUnits || 0) / cp.availUnits) * 100) : 0
                      return { text: `${pct}%`, diff: '', diffTone: '', sub: '峰值台数比' }
                    }),
                  },
                  innerPeak: {
                    obs: { text: obsLvPeak != null ? D.fmt(obsLvPeak) : '—', sub: '' },
                    schemes: cols.map((c, ci) => {
                      const cp = c.pumps[idx]
                      const df = ci ? fmtDiff(cp.inPeak, p0.inPeak, 2, true) : { diff: '', tone: '' }
                      return { text: D.fmt(cp.inPeak), diff: df.diff, diffTone: df.tone, sub: cp.inPeakTime || '' }
                    }),
                  },
                },
              })
            })
          }
          summaryLines.push(`水闸自排与泵站强排分项统计：${cols.map((c) => `${c.title} 水闸自排 ${c.agg.gateVolSum ?? 0} 万m³ / 泵站强排 ${c.agg.pumpVolSum ?? 0} 万m³（运行 ${c.agg.pumpRunHoursSum ?? 0} 站·h）`).join('；')}。`)
        } else if (tabId === 'tides') {
          ;(refCol.tides || []).forEach((td0, idx) => {
            rows.push({
              id: 'td-' + td0.key,
              name: td0.name,
              sub: `${td0.seaArea || '外江潮位边界'} · ${td0.dataSource || td0.source || ''}`,
              entityId: 'tide:' + td0.key,
              defaultMetric: 'headDiff',
              cells: {
                drainHrs: {
                  obs: { text: td0.obsDrainHrs != null ? `${td0.obsDrainHrs} / ${td0.obsBackwaterHrs}` : '—', sub: td0.obsDrainHrs != null ? `0–${obsH}h实测` : '' },
                  schemes: cols.map((c, ci) => {
                    const td = c.tides[idx]
                    const df = ci ? fmtDiff(td.drainHrs, td0.drainHrs, 0, false) : { diff: '', tone: '' }
                    return { text: `${td.drainHrs ?? 0} / ${td.backwaterHrs ?? 0}`, diff: df.diff, diffTone: df.tone, sub: '自排 / 顶托' }
                  }),
                },
                windowInfo: {
                  obs: { text: '—', sub: '' },
                  schemes: cols.map((c, ci) => {
                    const td = c.tides[idx]
                    const df = ci ? fmtDiff(td.drainWindowCount, td0.drainWindowCount, 0, false) : { diff: '', tone: '' }
                    return { text: `${td.drainWindowCount ?? 0} 个窗`, diff: df.diff, diffTone: df.tone, sub: `首窗 ${td.firstDrainText || '—'}` }
                  }),
                },
                headDiff: {
                  obs: { text: td0.obsMaxHeadDiff != null ? `${td0.obsMaxHeadDiff >= 0 ? '+' : ''}${D.fmt(td0.obsMaxHeadDiff)}` : '—', sub: '' },
                  schemes: cols.map((c, ci) => {
                    const td = c.tides[idx]
                    const df = ci ? fmtDiff(td.maxHeadDiff, td0.maxHeadDiff, 2, false) : { diff: '', tone: '' }
                    return {
                      text: td.maxHeadDiff != null ? `${td.maxHeadDiff >= 0 ? '+' : ''}${D.fmt(td.maxHeadDiff)}` : '—',
                      diff: df.diff,
                      diffTone: df.tone,
                      sub: `内河峰 ${D.fmt(td.innerPeak)}m`,
                    }
                  }),
                },
                maxTide: {
                  obs: { text: td0.obsMaxTide != null ? D.fmt(td0.obsMaxTide) : '—', sub: '' },
                  schemes: cols.map((c) => {
                    const td = c.tides[idx]
                    return { text: D.fmt(td.maxTide), diff: '', diffTone: '', sub: td.maxTideTime || '' }
                  }),
                },
              },
            })
          })
          const tideSumStr = cols.map((c) => {
            const sumDrain = (c.tides || []).reduce((s, x) => s + Number(x.drainHrs || 0), 0)
            const sumBack = (c.tides || []).reduce((s, x) => s + Number(x.backwaterHrs || 0), 0)
            return `${c.title}累计可自排 ${sumDrain} h / 顶托 ${sumBack} h`
          }).join('；')
          summaryLines.push(`外江潮位边界自排窗口汇总：${tideSumStr}。`)
        } else if (tabId === 'levees') {
          this.leveeRows.forEach((row) => {
            const st = refCol.rivers.find((s) => s.key === row.stationKey)
            const obsMaxLv = st ? maxObsField(st.series, 'observed') : null
            const obsFb = (obsMaxLv != null && Number.isFinite(Number(row.minCrest))) ? S.round(Number(row.minCrest) - obsMaxLv, 2) : null
            const obsWarnH = st ? (st.series || []).filter((p) => p.relHour >= 0 && p.relHour <= obsH && p.observed != null && Number(p.observed) >= Number(row.warn)).length : null
            const obsEnsH = st ? (st.series || []).filter((p) => p.relHour >= 0 && p.relHour <= obsH && p.observed != null && Number(p.observed) >= Number(row.ensure)).length : null
            rows.push({
              id: 'lv-' + row.key,
              name: row.name.split('（')[0],
              sub: `${row.bank} · ${D.fmt(row.lengthKm, 1)} km · 关联 ${row.stationName}`,
              entityId: 'levee:' + row.key,
              defaultMetric: 'freeboard',
              cells: {
                freeboard: {
                  obs: { text: obsFb != null ? `${D.fmt(obsFb)}` : '—', sub: obsFb != null ? `0–${obsH}h实测余高` : '' },
                  schemes: row.cells.map((lv, ci) => {
                    const df = ci ? fmtDiff(lv.freeboard, row.freeboard, 2, false) : { diff: '', tone: '' }
                    return { text: D.fmt(lv.freeboard), diff: df.diff, diffTone: df.tone, tag: lv.risk, tagColor: lv.riskTagColor, sub: `堤顶 ${D.fmt(lv.minCrest)}m` }
                  }),
                },
                maxLevel: {
                  obs: { text: obsMaxLv != null ? D.fmt(obsMaxLv) : '—', sub: '' },
                  schemes: row.cells.map((lv, ci) => {
                    const df = ci ? fmtDiff(lv.maxLevel, row.maxLevel, 2, true) : { diff: '', tone: '' }
                    return { text: D.fmt(lv.maxLevel), diff: df.diff, diffTone: df.tone, sub: lv.maxTime || '' }
                  }),
                },
                overEnsureHrs: {
                  obs: { text: obsWarnH != null ? `${obsWarnH} / ${obsEnsH}` : '—', sub: '超警 / 超保' },
                  schemes: row.cells.map((lv, ci) => {
                    const df = ci ? fmtDiff(lv.overEnsureHrs, row.overEnsureHrs, 0, true) : { diff: '', tone: '' }
                    return { text: `${lv.overWarnHrs ?? 0} / ${lv.overEnsureHrs ?? 0}`, diff: df.diff, diffTone: df.tone, sub: '超警 / 超保' }
                  }),
                },
                lengthRisk: {
                  obs: { text: `${D.fmt(row.lengthKm, 1)} km`, sub: `堤顶 ${D.fmt(row.minCrest)}m` },
                  schemes: row.cells.map((lv) => ({
                    text: `${D.fmt(lv.lengthKm, 1)} km`,
                    diff: '',
                    diffTone: '',
                    sub: `左${D.fmt(lv.crestLeft)}/右${D.fmt(lv.crestRight)}m`,
                  })),
                },
              },
            })
          })
          summaryLines.push(`堤防安全总结：${cols.map((c) => `${c.title}超堤顶 ${c.overview.overTop.count} 段（${D.fmt(c.overview.overTop.km, 1)}km），超保证未达堤顶 ${c.overview.guarToTop.count} 段（${D.fmt(c.overview.guarToTop.km, 1)}km），最薄弱余高 ${D.fmt(c.worst?.freeboard)}m`).join('；')}。`)
        }
        return { tabId, tabTitle: tabMeta.title, metrics, rows, summaryLines }
      },
      onExportExcel(mode) {
        if (!this.ref || !this.columns.length) return
        const tabsToExport = mode === 'all'
          ? this.unifiedTabs
          : this.unifiedTabs.filter((t) => t.id === this.activeTab)
        const sheets = []
        const makeRow = (cells, styleId) => `<Row>${cells.map((v) => `<Cell${styleId ? ` ss:StyleID="${styleId}"` : ''}><Data ss:Type="String">${xmlEsc(v)}</Data></Cell>`).join('')}</Row>`

        if (mode === 'all') {
          const sumRows = [
            makeRow(['调度方案', '方案名称', '水库超汛限/超设计', '河道超警/超保', '堤防超堤顶/保证至堤顶', '调度合规', '调度效益'], 'hdr'),
          ]
          this.columns.forEach((c) => {
            sumRows.push(makeRow([
              c.title,
              c.run.name,
              this.hasRes ? `${c.overview.flood}座 / ${c.overview.design}座` : '—',
              this.hasRiver ? `${c.overview.warn}站 / ${c.overview.guar}站` : '—',
              this.hasRiver ? `${c.overview.overTop.count}段(${D.fmt(c.overview.overTop.km, 1)}km) / ${c.overview.guarToTop.count}段(${D.fmt(c.overview.guarToTop.km, 1)}km)` : '—',
              c.audit.compliance,
              c.audit.benefit,
            ]))
          })
          sheets.push({ name: '方案比选汇总', xml: sumRows.join('') })
        }

        tabsToExport.forEach((tb) => {
          const mat = this.buildTabMatrix(tb.id)
          const exportMetrics = mode === 'all' ? mat.metrics : mat.metrics.filter((m) => (this.selectedMetrics[tb.id] || []).includes(m.key))
          const header = ['工程 / 测站', '特征说明']
          exportMetrics.forEach((m) => {
            const label = m.label + (m.unit ? `(${m.unit})` : '')
            if (this.showObserved) header.push(`${label}-实况`)
            this.columns.forEach((c) => header.push(`${label}-${c.title}`))
          })
          const xmlRows = [makeRow(header, 'hdr')]
          mat.rows.forEach((r) => {
            if (r.isGroup) {
              xmlRows.push(makeRow([r.groupLabel], 'grp'))
              return
            }
            const vals = [r.name, r.sub || '']
            exportMetrics.forEach((m) => {
              const cell = r.cells[m.key]
              if (this.showObserved) {
                vals.push(cell && cell.obs ? `${cell.obs.text}${cell.obs.sub ? ' (' + cell.obs.sub + ')' : ''}` : '—')
              }
              ;(cell ? cell.schemes : this.columns.map(() => ({ text: '—' }))).forEach((sc) => {
                const parts = [sc.text]
                if (sc.diff) parts.push(`较参照:${sc.diff}`)
                if (sc.tag) parts.push(sc.tag)
                if (sc.sub) parts.push(sc.sub)
                vals.push(parts.join(' '))
              })
            })
            xmlRows.push(makeRow(vals))
          })
          if (mat.summaryLines.length) {
            xmlRows.push(makeRow(['对比总结', mat.summaryLines.join(' ')], 'grp'))
          }
          sheets.push({ name: tb.title.slice(0, 31), xml: xmlRows.join('') })
        })

        const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="hdr"><Font ss:Bold="1"/><Interior ss:Color="#EEF2F8" ss:Pattern="Solid"/></Style>
    <Style ss:ID="grp"><Font ss:Bold="1" ss:Color="#165DFF"/><Interior ss:Color="#F5F8FF" ss:Pattern="Solid"/></Style>
  </Styles>
  ${sheets.map((s) => `<Worksheet ss:Name="${xmlEsc(s.name)}"><Table>${s.xml}</Table></Worksheet>`).join('')}
</Workbook>`
        const blob = new Blob(['\ufeff', workbookXml], { type: 'application/vnd.ms-excel;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        const safeTask = String(this.task?.name || '方案比选').replace(/[\\/:*?"<>|]/g, '_')
        a.href = url
        a.download = `${safeTask}-${mode === 'all' ? '全指标比选' : (this.activeMatrix.tabTitle || '对比')}.xls`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        ArcoVue.Message.success(mode === 'all' ? `已导出全部 ${sheets.length} 个工作表至 Excel` : `已导出「${this.activeMatrix.tabTitle}」对比表至 Excel`)
      },
      onUnifiedTabChange(tabId) {
        this.activeTab = tabId
        this.entityId = ''
        this.metricId = ''
        this.objectId = ''
      },
      onBranchChange() {
        this.entityId = 'all'
        this.metricId = ''
        this.objectId = ''
      },
      onEntityChange(eid) {
        this.entityId = eid
        this.$nextTick(() => {
          const list = this.metricChoices
          if (!list.length) {
            this.metricId = ''
          } else if (!list.some((m) => m.id === this.metricId)) {
            this.metricId = list[0].id
          }
        })
      },
      onMetricChange(mid) {
        this.metricId = mid
      },
      selectEntityMetric(eid, mid) {
        this.entityId = eid
        this.metricId = mid || ''
        this.$nextTick(() => {
          const list = this.metricChoices
          if (list.length && (!this.metricId || !list.some((m) => m.id === this.metricId))) {
            this.metricId = list[0].id
          }
          if (this.$refs.chartArea) this.$refs.chartArea.scrollIntoView({ block: 'nearest' })
        })
      },
      jumpToTab(tabId) {
        if (!this.unifiedTabs.some((t) => t.id === tabId)) return
        this.onUnifiedTabChange(tabId)
        this.$nextTick(() => this.$refs.workspaceTabs && this.$refs.workspaceTabs.scrollIntoView({ block: 'nearest' }))
      },
      selectChartObject(objId) {
        this.objectId = objId
        const found = this.ref && (this.ref.objects || []).find((o) => o.id === objId)
        if (found && found.entityId) {
          this.entityId = found.entityId
          this.metricId = found.metricId || found.key
        } else if (JOINT_SERIES_KEYS.includes(objId)) {
          this.entityId = 'joint:all'
          this.metricId = objId
        }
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
      currentUserName() {
        try {
          if (window.Auth && typeof window.Auth.getUserInfo === 'function') {
            const info = window.Auth.getUserInfo()
            if (info && info.name) return info.name
          }
        } catch (_) { /* ignore */ }
        return '王立群'
      },
      runPushRecord(run) {
        if (!this.task || !run || typeof S.getPushRecord !== 'function') return null
        return S.getPushRecord(this.state, this.task.id, run.id)
      },
      openDirectPushConfirm(run) {
        if (!this.task || !run || run.status !== 'success') return
        const rec = this.runPushRecord(run)
        this.pushModal = {
          visible: true,
          run,
          alreadyPushed: Boolean(rec),
          prevPushType: rec ? rec.pushType : '',
        }
      },
      confirmDirectPush() {
        const run = this.pushModal && this.pushModal.run
        if (!this.task || !run || typeof S.pushPlan !== 'function') {
          this.pushModal.visible = false
          return
        }
        const now = new Date()
        const pad = (v) => String(v).padStart(2, '0')
        const pushedAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
        const st = S.loadState()
        S.pushPlan(st, {
          taskId: this.task.id,
          runId: run.id,
          pushType: 'direct',
          pushedBy: this.currentUserName(),
          pushedAt,
        })
        this.state = st
        this.pushModal.visible = false
        ArcoVue.Message.success(`已以「方案直推」推送方案「${run.name}」至四预研判、防洪值守与大屏`)
      },
      gotoConsultation(run) {
        if (!this.taskId || !run) return
        location.href = `./expert-consultation.html?action=new&task=${encodeURIComponent(this.taskId)}&run=${encodeURIComponent(run.id)}`
      },
      rowExtraActions(col) {
        if (!col || !col.run) return []
        const list = [{ key: 'diagnosis', label: '调优' }]
        if (!col.isReverse && !this.isReplayTask) {
          list.push({ key: 'consultation', label: '转入会商' })
          list.push({ key: 'push', label: this.runPushRecord(col.run) ? '重推' : '方案直推' })
          list.push({ key: 'advice', label: '生成建议单', disabled: !this.compareReady })
        }
        if (!col.isReverse) {
          list.push({ key: 'preset', label: '沉淀为预案' })
        }
        if (!col.isReverse && col !== this.ref) {
          list.push({ key: 'ref', label: '设为参照' })
        }
        return list
      },
      onRowExtraAction(actionKey, col) {
        if (!col || !col.run) return
        if (actionKey === 'diagnosis') this.goto('diagnosis', col.run)
        else if (actionKey === 'consultation') this.gotoConsultation(col.run)
        else if (actionKey === 'push') this.openDirectPushConfirm(col.run)
        else if (actionKey === 'advice') this.openAdviceGenerator(col)
        else if (actionKey === 'preset') this.openPresetDepositModal(col)
        else if (actionKey === 'ref') this.setAsRef(col.run)
      },
      openPresetDepositModal(col) {
        if (!col || !col.run || !P) return
        const store = P.load()
        const scenarios = (store.scenarios || []).map((s) => ({
          value: s.id,
          label: `${s.name}（${s.version || 'v1.0'}）`,
          version: s.version || 'v1.0',
          season: s.season || '主汛期（台汛）',
        }))
        const firstSc = scenarios[0] || null
        const evPrefix = (this.task && this.task.eventName) ? `${this.task.eventName}-` : ''
        const yyPeak = col.b && col.b.summary ? D.fmt(col.b.summary.yuyaoPeak) : '—'
        const rainMm = Number((this.task && this.task.rainTotalMm) || (col.b && col.b.summary && col.b.summary.areaRain) || 120)
        this.presetDepositModal = {
          visible: true,
          col,
          depositMode: 'create',
          targetScenarioId: firstSc ? firstSc.value : '',
          bumpKind: 'minor',
          nextVersion: firstSc && P.bumpVersionText ? P.bumpVersionText(firstSc.version, 'minor') : 'v1.1',
          name: `${evPrefix}${col.run.name}-联合预案`.slice(0, 38),
          season: (this.task && this.task.seasonMode) || '主汛期（台汛）',
          status: 'active',
          applicableCond: `过程预报面雨量 ${Math.max(50, Math.round(rainMm * 0.8))}～${Math.round(rainMm * 1.2)} mm 同类洪水场景`,
          prohibitedCond: '骨干排涝泵站检修或外江潮位超 3.50 m 顶托时，需转专家会商动态重算',
          desc: `源于方案比选优选方案「${col.run.name}」，余姚站预计最高水位 ${yyPeak} m。`,
          changeLog: `由方案比选优选方案「${col.run.name}」沉淀迭代工程调度参数`,
          scenarios,
        }
      },
      syncDepositNextVersion() {
        const m = this.presetDepositModal
        const hit = (m.scenarios || []).find((s) => s.value === m.targetScenarioId)
        if (hit && P && P.bumpVersionText) {
          m.nextVersion = P.bumpVersionText(hit.version, m.bumpKind || 'minor')
        }
      },
      submitPresetDeposit() {
        const m = this.presetDepositModal
        if (!m.col || !m.col.run || !P || typeof P.depositScenarioFromRun !== 'function') return
        if (m.depositMode === 'create' && !String(m.name || '').trim()) {
          ArcoVue.Message.warning('请填写新建预案名称')
          return
        }
        if (m.depositMode === 'iterate' && !m.targetScenarioId) {
          ArcoVue.Message.warning('请选择要迭代升级的既有联合调度预案')
          return
        }
        if (m.depositMode === 'iterate' && !String(m.changeLog || '').trim()) {
          ArcoVue.Message.warning('请填写版本修订说明')
          return
        }
        const rainMm = Number((this.task && this.task.rainTotalMm) || (m.col.b && m.col.b.summary && m.col.b.summary.areaRain) || 100)
        const res = P.depositScenarioFromRun({
          depositMode: m.depositMode,
          targetScenarioId: m.targetScenarioId,
          bumpKind: m.bumpKind,
          version: m.depositMode === 'iterate' ? String(m.nextVersion || '').trim() : 'v1.0',
          name: String(m.name || '').trim(),
          season: m.season,
          status: m.status,
          sourceTag: '比选沉淀',
          author: this.currentUserName(),
          targetDesc: String(m.desc || '').trim(),
          desc: String(m.desc || '').trim(),
          applicableCond: String(m.applicableCond || '').trim(),
          prohibitedCond: String(m.prohibitedCond || '').trim(),
          changeLog: String(m.changeLog || '').trim(),
          rainMm,
          run: m.col.run,
        })
        m.visible = false
        if (res) {
          ArcoVue.Message.success(
            m.depositMode === 'iterate'
              ? `已将方案参数迭代升级至「${res.name}」（新版本 ${res.version}）`
              : `已沉淀新建联合调度预案「${res.name}」（${res.version}）`
          )
        }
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
                          <button class="dc-link dc-count" @click="jumpToTab('levees')">
                            <span>超过堤顶 <b :class="{bad:c.overview.overTop.count}">{{ c.overview.overTop.count }} 段 / {{ fmt(c.overview.overTop.km, 1) }} km</b></span>
                            <span>保证至堤顶 <b :class="{ 'dc-risk':c.overview.guarToTop.count }">{{ c.overview.guarToTop.count }} 段 / {{ fmt(c.overview.guarToTop.km, 1) }} km</b></span>
                          </button>
                        </td>
                        <td><span :class="{bad:c.audit.exceeded.length}">{{ c.audit.compliance }}</span></td>
                        <td class="dc-benefit-cell">{{ c.audit.benefit }}
                          <div class="dc-caption" v-if="hasRiver">余姚最高 {{ fmt(c.b.summary.yuyaoPeak) }} m</div>
                          <div class="dc-caption" v-else>最短保供 {{ c.agg.minSupplyDays ?? '—' }} 天</div>
                        </td>
                        <td>
                          <a-space size="mini" class="dc-ops-row">
                            <template v-if="rowExtraActions(c).length === 1">
                              <a-button
                                size="mini"
                                type="text"
                                :disabled="rowExtraActions(c)[0].disabled"
                                @click="onRowExtraAction(rowExtraActions(c)[0].key, c)"
                              >{{ rowExtraActions(c)[0].label }}</a-button>
                            </template>
                            <a-dropdown
                              v-else-if="rowExtraActions(c).length > 1"
                              trigger="click"
                              position="br"
                              @select="onRowExtraAction($event, c)"
                            >
                              <a-button size="mini" type="text">
                                更多
                                <icon-down style="margin-left:2px;" />
                              </a-button>
                              <template #content>
                                <a-doption
                                  v-for="act in rowExtraActions(c)"
                                  :key="act.key"
                                  :value="act.key"
                                  :disabled="act.disabled"
                                >{{ act.label }}</a-doption>
                              </template>
                            </a-dropdown>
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

              <!-- 右卡主内容区：6 个统一页签（四库与下游 / 重要干支流 / 水文站 / 闸泵站 / 潮位边界 / 堤防风险） -->
              <div class="list-md-detail-stack dc-detail-stack" ref="workspaceTabs">
                <a-tabs :active-key="activeTab" class="sr-detail-tabs dc-unified-tabs" @change="onUnifiedTabChange">
                  <a-tab-pane v-for="tb in unifiedTabs" :key="tb.id" :title="tb.title" />
                </a-tabs>

                <!-- 统一列表对比工作区：左侧勾选对比指标 + 实况对照，右侧「分析图」与「导出 Excel」 -->
                <div class="dc-tab-pane-body" ref="chartArea">
                  <div class="dc-matrix-bar">
                    <div class="dc-matrix-bar-left">
                      <a-select v-if="activeTab === 'sections'" size="small" v-model="branch" @change="onBranchChange" style="width:118px;flex:none;">
                        <a-option v-for="x in branches" :key="x.key" :value="x.key">{{ x.name.split('（')[0] }}</a-option>
                      </a-select>
                      <span class="dc-matrix-bar-label">对比指标：</span>
                      <a-checkbox-group
                        :model-value="selectedMetrics[activeTab]"
                        class="dc-metric-checks"
                        @change="onMetricsCheckChange(activeTab, $event)"
                      >
                        <a-checkbox v-for="m in activeTabMetricsMeta" :key="m.key" :value="m.key">{{ m.label }}</a-checkbox>
                      </a-checkbox-group>
                      <a-divider direction="vertical" style="margin:0 4px;" />
                      <span class="dc-obs-switch">
                        <span class="dc-matrix-bar-label">实况对照</span>
                        <a-switch v-model="showObserved" size="small" />
                      </span>
                    </div>
                    <div class="dc-matrix-bar-right">
                      <a-button size="small" :type="chartDrawerOpen ? 'primary' : 'outline'" @click="toggleChartDrawer">
                        <template #icon><icon-bar-chart /></template>
                        {{ chartDrawerOpen ? '收起分析图' : '分析图' }}
                      </a-button>
                      <a-dropdown trigger="click" @select="onExportExcel">
                        <a-button size="small" type="outline">
                          <template #icon><icon-download /></template>
                          导出 Excel
                        </a-button>
                        <template #content>
                          <a-doption value="current">导出当前页签（已勾选指标）</a-doption>
                          <a-doption value="all">导出全部页签（含全量指标 · 多 Sheet）</a-doption>
                        </template>
                      </a-dropdown>
                    </div>
                  </div>

                  <!-- 主对比列表（左侧工程列固定，右侧按勾选指标分方案展开，勾选实况后单独成列） -->
                  <div class="dc-scroll dc-matrix-scroll">
                    <table class="dc-table dc-matrix-table">
                      <thead>
                        <tr>
                          <th rowspan="2" class="dc-col-entity">工程 / 测站</th>
                          <th
                            v-for="m in checkedMetricsMeta"
                            :key="'mh-' + m.key"
                            :colspan="colSpanPerMetric"
                            class="dc-metric-group-th"
                          >{{ m.label }}{{ m.unit ? '（' + m.unit + '）' : '' }}</th>
                          <th rowspan="2" class="dc-col-action">趋势</th>
                        </tr>
                        <tr class="dc-sub-head-row">
                          <template v-for="m in checkedMetricsMeta" :key="'ms-' + m.key">
                            <th v-if="showObserved" class="dc-obs-th"><i style="background:#1D2129"></i>实况</th>
                            <th v-for="c in columns" :key="'msc-' + m.key + '-' + c.run.id" :title="c.run.name">
                              <i :style="{ background: c.color }"></i>{{ c.title }}
                            </th>
                          </template>
                        </tr>
                      </thead>
                      <tbody>
                        <template v-for="row in activeMatrix.rows" :key="row.id">
                          <tr v-if="row.isGroup" class="dc-group-row">
                            <td :colspan="2 + checkedMetricsMeta.length * colSpanPerMetric">{{ row.groupLabel }}</td>
                          </tr>
                          <tr
                            v-else
                            class="dc-click"
                            :class="{ 'dc-lit': chartDrawerOpen && activeEntityId === row.entityId }"
                            @click="openRowTrend(row)"
                          >
                            <th class="dc-col-entity">
                              <div class="dc-entity-title-row">
                                <button @click.stop="openRowTrend(row)">{{ row.name }}</button>
                                <a-tag v-for="(tg, ti) in (row.tags || [])" :key="ti" size="small" :color="tg.color">{{ tg.text }}</a-tag>
                              </div>
                              <div v-if="row.sub" class="dc-caption">{{ row.sub }}</div>
                            </th>
                            <template v-for="m in checkedMetricsMeta" :key="'mc-' + row.id + '-' + m.key">
                              <td v-if="showObserved" class="dc-obs-td">
                                <b>{{ row.cells[m.key]?.obs?.text ?? '—' }}</b>
                                <div v-if="row.cells[m.key]?.obs?.sub" class="dc-caption">{{ row.cells[m.key].obs.sub }}</div>
                              </td>
                              <td v-for="(sc, ci) in (row.cells[m.key]?.schemes || [])" :key="ci">
                                <div class="dc-cell-main">
                                  <b>{{ sc.text }}</b>
                                  <small v-if="sc.diff" :class="sc.diffTone">{{ sc.diff }}</small>
                                  <a-tag v-if="sc.tag" size="small" :color="sc.tagColor">{{ sc.tag }}</a-tag>
                                </div>
                                <div v-if="sc.sub" class="dc-caption">{{ sc.sub }}</div>
                              </td>
                            </template>
                            <td class="dc-col-action">
                              <a-button size="mini" type="text" @click.stop="openRowTrend(row)">分析图</a-button>
                            </td>
                          </tr>
                        </template>
                      </tbody>
                    </table>
                  </div>

                  <!-- 列表最底部：对比总结 -->
                  <div v-if="activeMatrix.summaryLines.length" class="dc-matrix-summary" aria-label="对比总结">
                    <div class="dc-matrix-summary-title">对比总结</div>
                    <div class="dc-matrix-summary-body">
                      <div v-for="(line, li) in activeMatrix.summaryLines" :key="li" class="dc-matrix-summary-line">{{ line }}</div>
                    </div>
                  </div>

                  <!-- 闸泵站页签可选折叠展开：调度入参与措施差异 -->
                  <div v-if="activeTab === 'works'" class="dc-sub-block" style="margin-top:4px;">
                    <div class="dc-between dc-param-tools">
                      <span class="list-md-detail-section-title" style="margin:0;">调度入参与措施差异</span>
                      <a-space size="small" wrap>
                        <a-radio-group v-if="showParamDiff" type="button" size="small" v-model="inputGroup">
                          <a-radio v-for="g in inputGroups" :key="g" :value="g">{{ g }}</a-radio>
                        </a-radio-group>
                        <a-checkbox v-if="showParamDiff" v-model="diffOnly">只看差异</a-checkbox>
                        <a-button size="mini" type="text" @click="showParamDiff = !showParamDiff">{{ showParamDiff ? '收起明细' : '展开入参差异' }}</a-button>
                      </a-space>
                    </div>
                    <template v-if="showParamDiff">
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
                    </template>
                  </div>
                </div>
              </div>
            </div>
          </a-card>

          <!-- 底部滑出过程趋势对比图抽屉（嵌于右侧详情栏内，下拉筛选项与对比指标在左上方、图例在图表正下方、无研判结论卡） -->
          <transition name="dc-slide-up">
            <section v-if="chartDrawerOpen && task && ref" class="dc-trend-sheet" aria-label="过程趋势对比分析图">
              <div class="dc-trend-sheet-head">
                <div class="dc-trend-sheet-controls">
                  <span class="dc-trend-sheet-title">{{ activeMatrix.tabTitle }} · 过程趋势对比</span>
                  <a-select v-if="activeTab === 'sections'" size="small" v-model="branch" @change="onBranchChange" style="width:116px;">
                    <a-option v-for="x in branches" :key="x.key" :value="x.key">{{ x.name.split('（')[0] }}</a-option>
                  </a-select>
                  <a-select size="small" :model-value="activeEntityId" @change="onEntityChange" style="width:208px;" allow-search placeholder="选择对比工程/测站">
                    <a-option v-for="x in entityChoices" :key="x.id" :value="x.id" :label="x.label">{{ x.label }}</a-option>
                  </a-select>
                  <a-select v-if="metricChoices.length" size="small" :model-value="activeMetricId" @change="onMetricChange" style="width:186px;" placeholder="选择监测对比指标">
                    <a-option v-for="m in metricChoices" :key="m.id" :value="m.id" :label="m.label">{{ m.label }}</a-option>
                  </a-select>
                  <span class="dc-obs-switch">
                    <span class="dc-matrix-bar-label">实况对照</span>
                    <a-switch v-model="showObserved" size="small" />
                  </span>
                </div>
                <a-button size="mini" type="text" @click="chartDrawerOpen = false">
                  <template #icon><icon-close /></template>收起
                </a-button>
              </div>
              <div class="dc-trend-sheet-body">
                <forecast2-g2-chart
                  v-if="chartSpec"
                  :key="[taskId, activeTab, branch, activeEntityId, activeMetricId, plotKey, overview, ids.join(), showReverse, showObserved].join('-')"
                  :spec="chartSpec"
                  :height="240"
                  :aria-label="overview ? chartUnitTitle : (obj ? obj.label + '过程对比' : '过程对比')"
                />
                <a-empty v-else description="暂无可比过程数据" />
                <div class="dc-legend dc-legend--bottom">
                  <b>{{ chartUnitTitle }}</b>
                  <span v-if="showObserved && (overview ? activeTab === 'tides' : (obj?.obsKey && !(activeTab === 'joint' && ['total','routedReservoir','localInflow','release'].includes(plotKey))))"><i style="border-color:#1D2129"></i>实况</span>
                  <span v-for="c in columns" :key="'lg-' + c.run.id" :title="c.run.name"><i :style="{borderColor:c.color}"></i>{{ c.title }}</span>
                  <template v-if="activeTab === 'joint' && plotKey === 'total'">
                    <span><i style="border-color:#D97706;border-top-style:dashed"></i>区间来水</span>
                    <span>长虚线 叠加入流 · 短虚线 四库演进到流</span>
                  </template>
                  <span v-if="overview && ['stations','sections'].includes(activeTab)"><i style="border-color:#FF7D00;border-top-style:dashed"></i>警戒水位</span>
                  <span v-if="overview && ['stations','sections'].includes(activeTab)"><i style="border-color:#F53F3F;border-top-style:dashed"></i>保证水位</span>
                  <span v-if="overview && activeTab === 'levees'"><i style="border-color:#F53F3F;border-top-style:dashed"></i>漫堤红线 0m</span>
                  <span v-if="overview && activeTab === 'levees'"><i style="border-color:#FF7D00;border-top-style:dashed"></i>安全超高 0.5m</span>
                  <span v-if="obj?.limit != null"><i style="border-color:#FF7D00;border-top-style:dashed"></i>{{ obj.mark }} {{ obj.limit }}</span>
                  <span v-if="obj?.limit2 != null"><i style="border-color:#F53F3F;border-top-style:dashed"></i>{{ obj.mark2 }} {{ obj.limit2 }}</span>
                </div>
              </div>
            </section>
          </transition>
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

      <!-- 方案直推二次确认弹窗 -->
      <a-modal
        v-model:visible="pushModal.visible"
        :title="pushModal.alreadyPushed ? '重新推送方案确认' : '方案直推确认'"
        width="500px"
        ok-text="确认推送"
        cancel-text="取消"
        @ok="confirmDirectPush"
      >
        <a-alert :type="pushModal.alreadyPushed ? 'info' : 'warning'" :closable="false" style="margin-bottom:12px;">
          <template v-if="pushModal.alreadyPushed && pushModal.prevPushType === 'consultation'">
            方案「{{ pushModal.run && pushModal.run.name }}」当前为<strong>会商推送</strong>状态，确认后将改为<strong>方案直推</strong>并刷新推送时间。
          </template>
          <template v-else-if="pushModal.alreadyPushed">
            方案「{{ pushModal.run && pushModal.run.name }}」当前已处于<strong>方案直推</strong>状态，确认后将刷新推送时间并按最新时间优先展示。
          </template>
          <template v-else>
            确认将该调度方案以<strong>方案直推</strong>方式推送至<strong>四预研判</strong>、<strong>工作台防洪值守</strong>与<strong>大屏态势总览</strong>？
          </template>
        </a-alert>
        <a-descriptions v-if="task && pushModal.run" :column="1" size="small" bordered>
          <a-descriptions-item label="预报方案">{{ task.name }}</a-descriptions-item>
          <a-descriptions-item label="调度方案">{{ pushModal.run.name }}</a-descriptions-item>
          <a-descriptions-item label="推送方式">方案直推</a-descriptions-item>
          <a-descriptions-item label="推送人">{{ currentUserName() }}</a-descriptions-item>
        </a-descriptions>
      </a-modal>

      <!-- 沉淀为联合调度预案弹窗（支持新建预案 v1.0 或迭代升级既有预案版本） -->
      <a-modal
        v-model:visible="presetDepositModal.visible"
        title="沉淀为联合调度预案"
        width="560px"
        ok-text="确认沉淀"
        cancel-text="取消"
        @ok="submitPresetDeposit"
      >
        <a-form :model="presetDepositModal" layout="vertical" size="small">
          <a-form-item label="沉淀方式">
            <a-radio-group v-model="presetDepositModal.depositMode" type="button">
              <a-radio value="create">新建联合调度预案（v1.0）</a-radio>
              <a-radio value="iterate" :disabled="!presetDepositModal.scenarios.length">迭代升级既有预案版本</a-radio>
            </a-radio-group>
          </a-form-item>

          <template v-if="presetDepositModal.depositMode === 'create'">
            <a-row :gutter="12">
              <a-col :span="14">
                <a-form-item label="新建预案名称" required>
                  <a-input v-model="presetDepositModal.name" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :span="10">
                <a-form-item label="适用汛期">
                  <a-select v-model="presetDepositModal.season" :options="['主汛期（台汛）', '梅汛期', '非汛期', '全年通用']" />
                </a-form-item>
              </a-col>
            </a-row>
          </template>

          <template v-else>
            <a-form-item label="目标联合调度预案" required>
              <a-select v-model="presetDepositModal.targetScenarioId" :options="presetDepositModal.scenarios" @change="syncDepositNextVersion" />
            </a-form-item>
            <a-row :gutter="12">
              <a-col :span="14">
                <a-form-item label="版本升级类型">
                  <a-radio-group v-model="presetDepositModal.bumpKind" type="button" size="small" @change="syncDepositNextVersion">
                    <a-radio value="minor">小版本迭代</a-radio>
                    <a-radio value="major">大版本换版</a-radio>
                  </a-radio-group>
                </a-form-item>
              </a-col>
              <a-col :span="10">
                <a-form-item label="升级后版本号" required>
                  <a-input v-model="presetDepositModal.nextVersion" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="版本修订说明" required>
              <a-input v-model="presetDepositModal.changeLog" placeholder="请说明本次从比选方案迭代更新的参数要点" allow-clear />
            </a-form-item>
          </template>

          <a-form-item label="适用工况条件">
            <a-input v-model="presetDepositModal.applicableCond" allow-clear />
          </a-form-item>
          <a-form-item label="禁用 / 转会商边界">
            <a-input v-model="presetDepositModal.prohibitedCond" allow-clear />
          </a-form-item>
          <a-form-item label="调度目标与说明" style="margin-bottom:0;">
            <a-textarea v-model="presetDepositModal.desc" :auto-size="{ minRows: 2, maxRows: 3 }" />
          </a-form-item>
        </a-form>
      </a-modal>
    </div>`,
  }

  mountProPage({ pageKey: 'forecast2/decision', title: '方案比选', pageComponent: Page, breadcrumb: true })
})()
