// 预报调度 2.0 · 跨情景对比（聚焦多情景预演矩阵 · 双卡主从布局 + 防洪底线承压研判 + 真实算例闭环）
;(function () {
  const S = window.Forecast2Store
  const qs = new URLSearchParams(location.search)

  const TIDE_OPTIONS = [
    { value: '0', label: '常规天文潮', delta: 0 },
    { value: '0.25', label: '天文大潮 (+0.25m)', delta: 0.25 },
    { value: '0.5', label: '大潮+风暴增水 (+0.5m)', delta: 0.5 },
  ]

  const SHIFT_OPTIONS = [
    { value: '0', label: '原预报峰时 (0h)', shift: 0 },
    { value: '-3', label: '峰前移 3h（提前遇高潮）', shift: -3 },
    { value: '3', label: '峰滞后 3h', shift: 3 },
  ]

  function parseSurgeDelta(mx, sliceIdx) {
    if (Array.isArray(mx?.tideDeltas) && mx.tideDeltas[sliceIdx] != null) {
      return Number(mx.tideDeltas[sliceIdx]) || 0
    }
    const label = String((mx?.tideSlices && mx.tideSlices[sliceIdx]) || '')
    const m = label.match(/\+\s*([\d.]+)\s*m/i)
    return m ? Number(m[1]) : (sliceIdx > 0 ? 0.5 : 0)
  }

  function presetActionSummary(st, presets) {
    const found = (presets || []).find((p) => p.id === st.presetId || p.name === st.label)
    if (found && found.desc) return found.desc
    const cfg = S.presetHydraulicParams ? S.presetHydraulicParams(st.presetId, st.label) : null
    if (!cfg) return '按设定规则执行联合调度'
    const pumpText = cfg.pumpEarlyOffset > 0
      ? `骨干泵站提前 ${cfg.pumpEarlyOffset.toFixed(2)}m 开机强排`
      : '泵站按 2.60m 常规水位启机'
    return `四明湖控泄 ${cfg.preReleaseFlow} m³/s · ${pumpText}`
  }

  function formatDelta(val, unit, digits = 2, lowerIsBetter = true) {
    const n = Number(val)
    if (!Number.isFinite(n) || Math.abs(n) < 0.005) return null
    const sign = n > 0 ? '+' : ''
    const good = lowerIsBetter ? n < 0 : n > 0
    return {
      text: `${sign}${n.toFixed(digits)}${unit}`,
      cls: good ? 'is-good' : 'is-bad',
    }
  }

  const Page = {
    name: 'Forecast2Matrix',
    data() {
      const state = S.loadState()
      const events = S.getFloodEvents()
      const presets = S.getDispatchPresets ? S.getDispatchPresets() : []
      const sliceIdx = {}
      ;(state.matrices || []).forEach((m) => { sliceIdx[m.id] = 0 })
      const defaultPresetIds = presets.slice(0, 3).map((p) => p.id)
      const requestedMatrix = qs.get('matrix')
      const activeMatrixId = (state.matrices || []).some((m) => m.id === requestedMatrix)
        ? requestedMatrix
        : ((state.matrices && state.matrices[0] && state.matrices[0].id) || '')
      return {
        state,
        events,
        presets,
        eventFilter: 'all',
        activeMatrixId,
        matrixDim: 'overview', // overview | river | reservoir | dispatch
        sliceIdx,
        tideOptionsDef: TIDE_OPTIONS,
        shiftOptionsDef: SHIFT_OPTIONS,
        matrixModal: {
          visible: false,
          name: '烟花台风多雨强与雨潮遭遇预演',
          eventId: events[0] ? events[0].id : 'ty-5',
          scope: 'coupled',
          rainDataSource: '气象预报',
          rainSource: '宁波气象',
          rainPattern: '50年一遇设计暴雨',
          baseRainMm: 128.4,
          rainScales: ['1.0', '1.15', '1.2'],
          rainShifts: ['0'],
          tideOptions: ['0', '0.5'],
          presetIds: defaultPresetIds.length ? defaultPresetIds : ['preset-std', 'preset-typhoon-2'],
        },
      }
    },
    computed: {
      eventFilterOptions() {
        return [{ label: '全部场次', value: 'all' }].concat(
          (this.events || []).map((e) => ({ label: this.floodEventLabel(e), value: e.id }))
        )
      },
      filteredMatrices() {
        const list = this.state.matrices || []
        if (!this.eventFilter || this.eventFilter === 'all') return list
        const ev = (this.events || []).find((e) => e.id === this.eventFilter)
        return list.filter((m) => m && (m.eventId === this.eventFilter || (ev && m.eventName === ev.name)))
      },
      activeMatrix() {
        const list = this.filteredMatrices
        return list.find((m) => m.id === this.activeMatrixId) || list[0] || null
      },
      activeSliceIdx() {
        const mx = this.activeMatrix
        if (!mx) return 0
        return Number(this.sliceIdx[mx.id] || 0)
      },
      activeTideLabel() {
        const mx = this.activeMatrix
        if (!mx) return '常规天文潮'
        return (mx.tideSlices && mx.tideSlices[this.activeSliceIdx]) || '常规天文潮'
      },
      activeSurgeDelta() {
        return parseSurgeDelta(this.activeMatrix, this.activeSliceIdx)
      },
      // 防洪底线与承压上限研判（严格按最不利工况与红线守住情况，不用平均水位）
      resilienceAudit() {
        const mx = this.activeMatrix
        if (!mx || !(mx.strategies || []).length) return null
        const baseSt = mx.strategies[0]
        const rainList = mx.rainScenarios || []
        const sortedRain = rainList.slice().sort((a, b) => Number(a.scale || 1) - Number(b.scale || 1))

        const rows = mx.strategies.map((st, idx) => {
          const pairs = sortedRain
            .map((rn) => ({ rn, cell: this.matrixCell(mx, st.key, rn.key) }))
            .filter((x) => x.cell && x.cell.status === 'success')

          const safePairs = pairs.filter((x) => {
            const c = x.cell
            const yuyaoOk = c.yuyaoStatus !== '超保证' && Number(c.yuyaoPeak || 0) < 2.60
            const resOk = Number(c.resDesignCount || 0) === 0 && Number(c.minFloodHighMargin ?? 0) >= 0
            const leveeOk = Number(c.minFreeboard ?? 1) >= 0.50
            return yuyaoOk && resOk && leveeOk
          })

          const worst = pairs.slice().sort((a, b) => Number(b.cell.yuyaoPeak || 0) - Number(a.cell.yuyaoPeak || 0))[0] || null
          const baseWorstCell = worst && idx > 0 ? this.matrixCell(mx, baseSt.key, worst.rn.key) : null
          const worstDeltaYuyao = (worst && baseWorstCell && baseWorstCell.status === 'success')
            ? S.round(Number(worst.cell.yuyaoPeak || 0) - Number(baseWorstCell.yuyaoPeak || 0), 2)
            : null

          const maxSafePair = safePairs.length ? safePairs[safePairs.length - 1] : null
          const firstBreachPair = pairs.find((x) => !safePairs.includes(x)) || null

          let breachLabel = '超防洪底线'
          if (worst && worst.cell) {
            const wc = worst.cell
            if (wc.yuyaoStatus === '超保证' || Number(wc.yuyaoPeak || 0) >= 2.60) breachLabel = '余姚超保证'
            else if (Number(wc.resDesignCount || 0) > 0) breachLabel = '水库超设计'
            else if (Number(wc.minFloodHighMargin ?? 0) < 0) breachLabel = '水库超防洪高'
            else if (Number(wc.minFreeboard ?? 1) < 0.50) breachLabel = '堤防超高不足'
          }

          const limitTag = !pairs.length
            ? { label: '待算例完成', color: 'gray' }
            : (safePairs.length === pairs.length
              ? { label: '全情景守底线', color: 'green' }
              : maxSafePair
                ? { label: `守住 ${maxSafePair.rn.label.split(' ')[1] || maxSafePair.rn.label}`, color: 'arcoblue' }
                : { label: breachLabel, color: breachLabel === '余姚超保证' ? 'red' : 'orange' })

          return {
            key: st.key,
            label: st.label,
            isBase: idx === 0,
            doneCount: pairs.length,
            totalCount: rainList.length,
            safeCount: safePairs.length,
            maxSafePair,
            firstBreachPair,
            worst,
            worstDeltaYuyao,
            limitTag,
          }
        })

        // 生成防洪底线切换建议文案
        const tideNote = this.activeSurgeDelta > 0
          ? `在「${this.activeTideLabel}」顶托工况下，挡潮闸自排窗口受限、主要依靠骨干泵站强排泄流。`
          : `在「${this.activeTideLabel}」条件下，`
        const baseRow = rows[0]
        const upgraded = rows.slice(1).filter((r) => r.doneCount > 0)
          .sort((a, b) => b.safeCount - a.safeCount || Number(a.worst?.cell.yuyaoPeak || 99) - Number(b.worst?.cell.yuyaoPeak || 99))
        const bestUp = upgraded[0] || null

        let recommendation = ''
        if (bestUp && baseRow && baseRow.worst && bestUp.worst) {
          const drop = S.round(Number(baseRow.worst.cell.yuyaoPeak || 0) - Number(bestUp.worst.cell.yuyaoPeak || 0), 2)
          const worstRainLabel = bestUp.worst.rn.label
          if (bestUp.safeCount === bestUp.totalCount) {
            recommendation = `${tideNote}启用「${bestUp.label}」可在全部预演情景下守住余姚站保证水位与堤防安全底线，最不利情景（${worstRainLabel}）较基准压低余姚站 ${Math.abs(drop).toFixed(2)}m。`
          } else if (bestUp.maxSafePair) {
            recommendation = `${tideNote}「${bestUp.label}」最高可承压至 ${bestUp.maxSafePair.rn.label} 不超保证；最不利情景（${worstRainLabel}）较基准压低余姚站 ${Math.max(0, drop).toFixed(2)}m（至 ${Number(bestUp.worst.cell.yuyaoPeak).toFixed(2)}m），若降雨继续放大须提前预降河网底水并全泵强排。`
          } else {
            const bestYuyaoOk = Number(bestUp.worst.cell.yuyaoPeak || 0) < 2.60
            const yuyaoPhrase = bestYuyaoOk
              ? `可将最不利情景（${worstRainLabel}）余姚站压低 ${Math.max(0, drop).toFixed(2)}m 至 ${Number(bestUp.worst.cell.yuyaoPeak).toFixed(2)}m（未超保证，但水库仍有超限风险）`
              : `在最不利情景（${worstRainLabel}）下压峰效果最佳（较基准降 ${Math.max(0, drop).toFixed(2)}m，降至 ${Number(bestUp.worst.cell.yuyaoPeak).toFixed(2)}m）`
            recommendation = `${tideNote}「${bestUp.label}」${yuyaoPhrase}，须同步强化库区防洪控泄与全泵强排。`
          }
        } else if (baseRow && baseRow.worst) {
          recommendation = `${tideNote}最不利情景（${baseRow.worst.rn.label}）余姚站预计最高 ${Number(baseRow.worst.cell.yuyaoPeak).toFixed(2)}m，最小堤顶超高 ${Number(baseRow.worst.cell.minFreeboard || 0).toFixed(2)}m。`
        }

        return { rows, recommendation }
      },
      totalNewCellCount() {
        const m = this.matrixModal
        const presetsLen = (m.presetIds || []).length
        const scaleLen = (m.rainScales || []).length
        const shiftLen = Math.max(1, (m.rainShifts || []).length)
        const tideLen = Math.max(1, (m.tideOptions || []).length)
        return presetsLen * scaleLen * shiftLen * tideLen
      },
    },
    watch: {
      eventFilter() {
        const list = this.filteredMatrices
        if (!list.some((m) => m.id === this.activeMatrixId)) {
          this.activeMatrixId = (list[0] && list[0].id) || ''
        }
      },
    },
    methods: {
      floodEventLabel(ev) {
        if (!ev) return ''
        const nm = String(ev.name || '')
        return ev.code ? `${nm}（${ev.code}）` : nm
      },
      strategySummary(st) {
        return presetActionSummary(st, this.presets)
      },
      matrixCellCount(mx) {
        const s = (mx?.strategies || []).length
        const r = (mx?.rainScenarios || []).length
        const t = Math.max(1, (mx?.tideSlices || []).length)
        return s * r * t
      },
      matrixCell(matrix, sKey, rKey) {
        const idx = Number(this.sliceIdx[matrix.id] || 0)
        return (matrix.cells || {})[`${idx}:${sKey}:${rKey}`] || { status: 'running', progress: 40, risk: 'running' }
      },
      baselineCell(matrix, rKey) {
        const baseSt = matrix && matrix.strategies && matrix.strategies[0]
        if (!baseSt) return null
        const c = this.matrixCell(matrix, baseSt.key, rKey)
        return c && c.status === 'success' ? c : null
      },
      cellDeltaYuyao(matrix, stIdx, rKey, cell) {
        if (stIdx === 0 || !cell || cell.status !== 'success') return null
        const base = this.baselineCell(matrix, rKey)
        if (!base) return null
        return formatDelta(Number(cell.yuyaoPeak || 0) - Number(base.yuyaoPeak || 0), 'm', 2, true)
      },
      cellDeltaFreeboard(matrix, stIdx, rKey, cell) {
        if (stIdx === 0 || !cell || cell.status !== 'success') return null
        const base = this.baselineCell(matrix, rKey)
        if (!base) return null
        return formatDelta(Number(cell.minFreeboard || 0) - Number(base.minFreeboard || 0), 'm', 2, false)
      },
      cellDeltaPeakRed(matrix, stIdx, rKey, cell) {
        if (stIdx === 0 || !cell || cell.status !== 'success') return null
        const base = this.baselineCell(matrix, rKey)
        if (!base) return null
        return formatDelta(Number(cell.jointPeakRed || 0) - Number(base.jointPeakRed || 0), '%', 1, false)
      },
      cellDeltaPumpVol(matrix, stIdx, rKey, cell) {
        if (stIdx === 0 || !cell || cell.status !== 'success') return null
        const base = this.baselineCell(matrix, rKey)
        if (!base) return null
        return formatDelta(Number(cell.pumpTotalVol || 0) - Number(base.pumpTotalVol || 0), ' 万m³', 0, false)
      },
      matrixCellClass(cell) {
        if (cell.status === 'running') return 'f2-cell-running'
        if (cell.status === 'failed') return 'f2-cell-fail'
        if (cell.risk === 'danger') return 'f2-cell-danger'
        if (cell.risk === 'warn') return 'f2-cell-warn'
        return 'f2-cell-safe'
      },
      failReasonText(cell) {
        const raw = String((cell && cell.reason) || '').trim()
        if (!raw || /误差|熔断/.test(raw)) return '算例计算超时或边界异常，可点击原情景重试'
        return raw
      },
      // 将矩阵中某情景（潮型 × 降雨）+ 对应调度预案真实落盘为独立 task + run，确保跳转四预研判 / 方案制作 / 方案比选数据 100% 一致
      ensureScenarioTaskAndRun(mx, sliceIdx, st, rn) {
        const state = this.state
        if (!Array.isArray(state.tasks)) state.tasks = []
        const surgeDelta = parseSurgeDelta(mx, sliceIdx)
        const tideLabel = (mx.tideSlices && mx.tideSlices[sliceIdx]) || '常规天文潮'
        const scale = Number(rn.scale || 1.0)
        const shift = Number(rn.shift || 0)
        const baseRainMm = Number(mx.baseRainMm || 128.4)
        const rainTotalMm = S.round(baseRainMm * scale, 1)
        const taskId = `MTXTASK-${mx.id}-${sliceIdx}-${rn.key}`
        const runId = `MTXRUN-${st.key}`
        const baseTemplate = (state.tasks || []).find((t) => t && t.id === 'T-20260810-1800')
          || (state.tasks || []).find((t) => t && !t.simulated && !t.matrixOnly)
          || {}

        let task = state.tasks.find((t) => t && t.id === taskId)
        const shiftSuffix = shift ? (shift < 0 ? ` · 峰前移${Math.abs(shift)}h` : ` · 峰滞后${shift}h`) : ''
        const tideSuffix = surgeDelta > 0 ? ` · +${surgeDelta.toFixed(2).replace(/0$/, '')}m潮` : ''
        const taskName = `${mx.eventName || '烟花'}/${mx.leadHours || 72}h/${rainTotalMm}mm/${String(mx.t0 || '2026-08-10 18:00').slice(5, 16)}${shiftSuffix}${tideSuffix}`

        if (!task) {
          task = {
            ...S.clone(baseTemplate),
            id: taskId,
            simulated: false,
            matrixOnly: true,
            matrixId: mx.id,
            name: taskName,
            eventId: mx.eventId || 'ty-5',
            eventName: mx.eventName || '烟花',
            scope: mx.scope || 'coupled',
            t0: mx.t0 || '2026-08-10 18:00',
            leadHours: Number(mx.leadHours || 72),
            stageSplitEnabled: false,
            rainBoundary: '余姚市',
            rainDataSource: mx.rainDataSource === '人工填报' ? '人工填报' : '气象预报',
            rainSource: `${mx.rainDataSource === '人工填报' ? '人工填报' : '气象预报'} · ${mx.rainSource || '宁波气象'} ×${scale.toFixed(2)}（${tideLabel}）`,
            rainTotalMm,
            rainScale: scale,
            rainShift: shift,
            surgeAdd: surgeDelta,
            reservoirPlans: [],
            gateConfigs: [],
            pumpConfigs: [],
            presetId: st.presetId || 'preset-typhoon-2',
            presetName: st.label,
            createdAt: mx.t0 || '2026-08-10 18:00',
            runs: [],
          }
          state.tasks.push(task)
        }

        const presetCfg = S.presetHydraulicParams
          ? S.presetHydraulicParams(st.presetId, st.label)
          : { preReleaseFlow: 65, pumpEarlyOffset: 0.15 }
        let run = (task.runs || []).find((r) => r && r.id === runId)
        if (!run) {
          const stIdx = Math.max(0, (mx.strategies || []).findIndex((x) => x.key === st.key))
          run = {
            id: runId,
            name: st.label,
            scope: mx.scope || 'coupled',
            track: 'matrix',
            calcKind: stIdx === 0 ? 'forward-base' : 'forward-manual',
            status: 'success',
            queue: 'P1',
            elapsedSec: 36,
            isStale: false,
            pinned: true,
            inPool: true,
            reviewed: false,
            recommended: false,
            sourceRunId: '',
            preReleaseFlow: presetCfg.preReleaseFlow,
            pumpEarlyOffset: presetCfg.pumpEarlyOffset,
            rainScaleDelta: 1.0,
            rainShiftDelta: 0,
            surgeDelta: 0,
            linkedOrderId: '',
            degraded: false,
            failReason: '',
            ruleChanges: [{ target: '情景预演预案', broughtIn: st.label, edited: presetActionSummary(st, this.presets), confirmed: '已按矩阵情景参数核算' }],
          }
          task.runs.push(run)
        } else {
          run.name = st.label
          run.preReleaseFlow = presetCfg.preReleaseFlow
          run.pumpEarlyOffset = presetCfg.pumpEarlyOffset
          run.status = 'success'
        }

        const cellKey = `${sliceIdx}:${st.key}:${rn.key}`
        if (mx.cells && mx.cells[cellKey]) {
          mx.cells[cellKey].taskId = taskId
          mx.cells[cellKey].runId = runId
        }
        S.saveState(state)
        return { taskId, runId }
      },
      openMatrixCellDiagnosis(mx, st, rn) {
        const pair = this.ensureScenarioTaskAndRun(mx, this.activeSliceIdx, st, rn)
        location.href = S.navUrl('forecast2-diagnosis.html', pair.taskId, pair.runId)
      },
      openMatrixCellExpert(mx, st, rn) {
        const pair = this.ensureScenarioTaskAndRun(mx, this.activeSliceIdx, st, rn)
        location.href = S.navUrl('forecast2-quick.html', pair.taskId, pair.runId, { mode: 'expert', action: 'optimize' })
      },
      compareMatrixColumn(mx, rn) {
        const sIdx = this.activeSliceIdx
        const readyStrategies = (mx.strategies || []).filter((st) => {
          const c = this.matrixCell(mx, st.key, rn.key)
          return c && c.status === 'success'
        })
        if (readyStrategies.length < 2) {
          ArcoVue.Message.warning('该降雨情景下至少需要 2 套已完成算例方可进入同情景比选')
          return
        }
        let taskId = ''
        const runIds = []
        readyStrategies.forEach((st) => {
          const pair = this.ensureScenarioTaskAndRun(mx, sIdx, st, rn)
          taskId = pair.taskId
          runIds.push(pair.runId)
        })
        location.href = S.navUrl('forecast2-decision.html', taskId, '', { compare: runIds.join(',') })
      },
      abortMatrixCell(matrix, sKey, rKey) {
        const idx = Number(this.sliceIdx[matrix.id] || 0)
        const cell = matrix.cells[`${idx}:${sKey}:${rKey}`]
        if (!cell) return
        cell.status = 'failed'
        cell.risk = 'fail'
        cell.reason = '已手动中止计算，可点击原情景重试'
        S.saveState(this.state)
        ArcoVue.Message.warning('已中止该情景算例')
      },
      retryMatrixCell(matrix, sKey, rKey) {
        const idx = Number(this.sliceIdx[matrix.id] || 0)
        const stObj = (matrix.strategies || []).find((s) => s.key === sKey)
        const rnObj = (matrix.rainScenarios || []).find((r) => r.key === rKey)
        const baseTask = (this.state.tasks || []).find((t) => t && t.id === 'T-20260810-1800') || (this.state.tasks || [])[0]
        const evaluated = S.evaluateScenarioCell(baseTask, {
          scope: matrix.scope || 'coupled',
          presetId: stObj?.presetId || 'preset-typhoon-2',
          presetName: stObj?.label,
          baseRainMm: matrix.baseRainMm || 128.4,
          rainScale: rnObj?.scale || 1.0,
          rainShift: rnObj?.shift || 0,
          surgeDelta: parseSurgeDelta(matrix, idx),
        })
        matrix.cells[`${idx}:${sKey}:${rKey}`] = evaluated
        S.saveState(this.state)
        ArcoVue.Message.success('失败算例已完成原情景重算')
      },
      confirmDeleteMatrix(mx) {
        if (!mx) return
        ArcoVue.Modal.confirm({
          title: '确认删除预演矩阵',
          content: `确认删除多情景预演「${mx.name}」？删除后不可恢复。`,
          okText: '确认删除',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.state.matrices = (this.state.matrices || []).filter((x) => x && x.id !== mx.id)
            this.state.tasks = (this.state.tasks || []).filter((t) => !(t && t.matrixOnly && t.matrixId === mx.id))
            S.saveState(this.state)
            if (this.activeMatrixId === mx.id) {
              const next = this.filteredMatrices[0]
              this.activeMatrixId = next ? next.id : ''
            }
            ArcoVue.Message.success(`已删除预演矩阵「${mx.name}」`)
          },
        })
      },
      openMatrixModal() {
        this.presets = S.getDispatchPresets ? S.getDispatchPresets() : this.presets
        if (!this.matrixModal.presetIds || !this.matrixModal.presetIds.length) {
          this.matrixModal.presetIds = this.presets.slice(0, 3).map((p) => p.id)
        }
        this.matrixModal.visible = true
      },
      submitNewMatrix() {
        const m = this.matrixModal
        if (!String(m.name || '').trim() || !(m.rainScales || []).length || !(m.presetIds || []).length) {
          ArcoVue.Message.warning('请填写预演名称，并至少勾选 1 个雨强系数与 1 个调度预案')
          return
        }
        const ev = this.events.find((e) => e.id === m.eventId) || { id: 'ty-5', name: '烟花' }
        const baseTask = (this.state.tasks || []).find((t) => t && t.id === 'T-20260810-1800') || (this.state.tasks || [])[0]
        const id = 'MTX-' + Date.now().toString().slice(-4)
        const baseRainMm = Number(m.baseRainMm || 128.4)
        const srcPrefix = m.rainDataSource === '人工填报' ? m.rainPattern : m.rainSource
        const sortedScales = m.rainScales.slice().sort((a, b) => Number(a) - Number(b))
        const shifts = (m.rainShifts && m.rainShifts.length) ? m.rainShifts.slice().sort((a, b) => Number(a) - Number(b)) : ['0']

        const rainScenarios = []
        let rIdx = 0
        sortedScales.forEach((sc) => {
          const num = Number(sc)
          const mm = S.round(baseRainMm * num, 1)
          shifts.forEach((sh) => {
            rIdx += 1
            const shNum = Number(sh || 0)
            const shTag = shNum < 0 ? ` · 峰前移${Math.abs(shNum)}h` : (shNum > 0 ? ` · 峰滞后${shNum}h` : '')
            rainScenarios.push({
              key: 'r' + rIdx,
              label: `${srcPrefix} ×${num.toFixed(2)} (${mm}mm)${shTag}`,
              scale: num,
              shift: shNum,
            })
          })
        })

        const selectedPresets = m.presetIds
          .map((pid) => this.presets.find((p) => p.id === pid))
          .filter(Boolean)
        const strategies = selectedPresets.map((p, i) => ({ key: 's' + (i + 1), presetId: p.id, label: p.name }))

        const tideVals = (m.tideOptions && m.tideOptions.length) ? m.tideOptions : ['0']
        const tideSlices = tideVals.map((v) => {
          const hit = TIDE_OPTIONS.find((x) => x.value === String(v))
          return hit ? hit.label : (Number(v) > 0 ? `大潮+风暴增水 (+${Number(v).toFixed(2).replace(/0$/, '')}m)` : '常规天文潮')
        })
        const tideDeltas = tideVals.map((v) => Number(v || 0))

        const cells = {}
        tideDeltas.forEach((surgeDelta, ti) => {
          strategies.forEach((st) => {
            rainScenarios.forEach((rn) => {
              cells[`${ti}:${st.key}:${rn.key}`] = S.evaluateScenarioCell(baseTask, {
                scope: m.scope || 'coupled',
                presetId: st.presetId,
                presetName: st.label,
                baseRainMm,
                rainScale: rn.scale,
                rainShift: rn.shift,
                surgeDelta,
              })
            })
          })
        })

        if (!Array.isArray(this.state.matrices)) this.state.matrices = []
        const newMx = {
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
          tideDeltas,
          rainScenarios,
          strategies,
          cells,
        }
        this.state.matrices.unshift(newMx)
        this.sliceIdx[id] = 0
        this.eventFilter = 'all'
        this.activeMatrixId = id
        S.saveState(this.state)
        this.matrixModal.visible = false
        ArcoVue.Message.success(`多情景预演「${newMx.name}」（共 ${strategies.length * rainScenarios.length * tideSlices.length} 组）已完成计算`)
      },
    },
    template: `
    <div class="list-master-detail-page dc-matrix-page dc">
      <div class="list-md-layout">
        <!-- 左侧独立白卡：预演矩阵管理列表（对齐系统管理与方案比选 list-master-detail 规范） -->
        <aside class="list-md-master" aria-label="多情景预演矩阵列表">
          <a-card class="general-card pro-page-card" :bordered="false">
            <div class="list-md-master-header">
              <div class="list-md-master-title-row">
                <span class="list-md-master-title">多情景预演</span>
                <a-button type="primary" size="mini" @click="openMatrixModal">
                  <template #icon><icon-plus /></template>新建预演
                </a-button>
              </div>
              <a-select
                v-model="eventFilter"
                size="small"
                allow-search
                :options="eventFilterOptions"
                placeholder="按场次筛选"
              />
            </div>

            <div class="list-md-list">
              <div
                v-for="mx in filteredMatrices"
                :key="mx.id"
                class="list-md-item"
                :class="{ 'is-active': activeMatrix && activeMatrix.id === mx.id }"
                @click="activeMatrixId = mx.id"
              >
                <div class="dc-matrix-item-top">
                  <span class="list-md-item-title">{{ mx.name }}</span>
                  <a-button
                    class="dc-matrix-item-del"
                    type="text"
                    size="mini"
                    status="danger"
                    @click.stop="confirmDeleteMatrix(mx)"
                  >删除</a-button>
                </div>
                <div class="list-md-item-meta">
                  <span>{{ mx.eventName }} · {{ mx.rainSource }}</span>
                  <span>{{ matrixCellCount(mx) }} 组情景</span>
                </div>
              </div>
              <a-empty v-if="!filteredMatrices.length" description="暂无多情景预演矩阵" style="padding:28px 0;" />
            </div>
          </a-card>
        </aside>

        <!-- 右侧独立白卡：防洪底线承压研判 + 多情景预演矩阵表 -->
        <div class="list-md-detail">
          <a-card class="general-card" :bordered="false">
            <div v-if="!activeMatrix" class="list-md-detail-empty">
              <a-empty description="请选择或点击左上角「新建预演」组合降雨、雨峰偏移、外江潮型与调度预案开展压力预演" />
            </div>
            <div v-else class="list-md-detail-body">
              <div class="list-md-detail-header dc-detail-header">
                <div class="list-md-detail-header-main">
                  <div class="list-md-detail-heading">
                    <h3 class="list-md-detail-title">{{ activeMatrix.name }}</h3>
                    <div class="dc-caption">
                      场次 {{ activeMatrix.eventName }} ｜ {{ activeMatrix.rainDataSource === '人工填报' ? '人工填报' : '气象预报' }} · {{ activeMatrix.rainSource }} ｜ 起报 {{ activeMatrix.t0 }} ｜ 预见期 {{ activeMatrix.leadHours }}h
                    </div>
                  </div>
                </div>

                <div class="dc-matrix-toolbar">
                  <div class="dc-matrix-toolbar-group">
                    <span class="dc-matrix-label">对比维度：</span>
                    <a-radio-group v-model="matrixDim" type="button" size="small">
                      <a-radio value="overview">综合防洪风险</a-radio>
                      <a-radio value="river">河道与堤防</a-radio>
                      <a-radio value="reservoir">水库调洪</a-radio>
                      <a-radio value="dispatch">闸泵外排</a-radio>
                    </a-radio-group>
                  </div>
                  <div v-if="activeMatrix.tideSlices && activeMatrix.tideSlices.length > 1" class="dc-matrix-toolbar-group">
                    <span class="dc-matrix-label">外江潮型：</span>
                    <a-radio-group v-model="sliceIdx[activeMatrix.id]" type="button" size="small">
                      <a-radio v-for="(sl, idx) in activeMatrix.tideSlices" :key="idx" :value="idx">{{ sl }}</a-radio>
                    </a-radio-group>
                  </div>
                </div>
              </div>

              <div class="list-md-detail-stack dc-detail-stack" style="gap:14px;">
                <!-- 防洪底线与安全承压上限研判 -->
                <div v-if="resilienceAudit" class="dc-matrix-audit" role="region" aria-label="防洪底线与承压上限研判">
                  <div class="dc-matrix-audit-head">
                    <a-tag size="small" color="arcoblue" style="flex-shrink:0;margin-top:2px;">底线研判</a-tag>
                    <span>{{ resilienceAudit.recommendation }}</span>
                  </div>
                  <div class="dc-matrix-audit-grid">
                    <div v-for="row in resilienceAudit.rows" :key="row.key" class="dc-matrix-audit-item">
                      <div class="dc-matrix-audit-item-top">
                        <strong style="font-size:12.5px;">{{ row.label }}</strong>
                        <a-tag size="small" :color="row.limitTag.color">{{ row.limitTag.label }}</a-tag>
                      </div>
                      <div v-if="row.worst" class="dc-matrix-audit-item-meta">
                        最不利工况：余姚 <strong>{{ Number(row.worst.cell.yuyaoPeak || 0).toFixed(2) }}m</strong>
                        <span v-if="row.worstDeltaYuyao != null && Math.abs(row.worstDeltaYuyao) >= 0.005" class="dc-matrix-delta" :class="row.worstDeltaYuyao < 0 ? 'is-good' : 'is-bad'">
                          (较基准 {{ row.worstDeltaYuyao > 0 ? '+' : '' }}{{ row.worstDeltaYuyao.toFixed(2) }}m)
                        </span>
                        · 最小超高 <strong>{{ Number(row.worst.cell.minFreeboard || 0).toFixed(2) }}m</strong>
                      </div>
                      <div v-else class="dc-matrix-audit-item-meta">暂无已完成算例</div>
                    </div>
                  </div>
                </div>

                <!-- 多情景预演矩阵表 -->
                <div class="dc-matrix-table-wrap">
                  <table class="dc-matrix-table">
                    <thead>
                      <tr>
                        <th class="dc-matrix-strategy-cell">调度预案 / 降雨情景</th>
                        <th v-for="rn in activeMatrix.rainScenarios" :key="rn.key">
                          <div class="dc-matrix-col-head">
                            <span>{{ rn.label }}</span>
                            <a-button size="mini" type="text" @click="compareMatrixColumn(activeMatrix, rn)">同情景比选</a-button>
                          </div>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(st, stIdx) in activeMatrix.strategies" :key="st.key">
                        <td class="dc-matrix-strategy-cell">
                          <div class="dc-matrix-strategy-head">
                            <strong>{{ st.label }}</strong>
                            <a-tag v-if="stIdx === 0" size="small" color="gray">基准</a-tag>
                          </div>
                          <div class="dc-caption">{{ strategySummary(st) }}</div>
                        </td>
                        <td v-for="rn in activeMatrix.rainScenarios" :key="rn.key" :class="matrixCellClass(matrixCell(activeMatrix, st.key, rn.key))">
                          <template v-if="matrixCell(activeMatrix, st.key, rn.key).status === 'success'">
                            <template v-if="matrixDim === 'overview'">
                              <div class="dc-matrix-cell-top">
                                <span>
                                  <strong>余姚 {{ Number(matrixCell(activeMatrix, st.key, rn.key).yuyaoPeak || 0).toFixed(2) }}m</strong>
                                  <span v-if="cellDeltaYuyao(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key))" class="dc-matrix-delta" :class="cellDeltaYuyao(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key)).cls">
                                    {{ cellDeltaYuyao(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key)).text }}
                                  </span>
                                </span>
                                <a-tag size="small" :color="matrixCell(activeMatrix, st.key, rn.key).yuyaoStatus === '超保证' ? 'red' : matrixCell(activeMatrix, st.key, rn.key).yuyaoStatus === '超警戒' ? 'orange' : 'green'">
                                  {{ matrixCell(activeMatrix, st.key, rn.key).yuyaoStatus || '正常' }}
                                </a-tag>
                              </div>
                              <div class="dc-matrix-kv-list">
                                <span>河道：超警 {{ matrixCell(activeMatrix, st.key, rn.key).warnCount ?? '—' }} / 超保 {{ matrixCell(activeMatrix, st.key, rn.key).guarCount ?? '—' }} 站</span>
                                <span>
                                  堤防：最小超高 {{ Number(matrixCell(activeMatrix, st.key, rn.key).minFreeboard || 0).toFixed(2) }}m
                                  <span v-if="cellDeltaFreeboard(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key))" class="dc-matrix-delta" :class="cellDeltaFreeboard(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key)).cls">
                                    {{ cellDeltaFreeboard(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key)).text }}
                                  </span>
                                </span>
                                <span>水库：超汛限 {{ matrixCell(activeMatrix, st.key, rn.key).resFloodCount ?? '—' }} / 超设计 {{ matrixCell(activeMatrix, st.key, rn.key).resDesignCount ?? 0 }} 座</span>
                              </div>
                            </template>

                            <template v-else-if="matrixDim === 'river'">
                              <div class="dc-matrix-cell-top">
                                <span>
                                  <strong>余姚 {{ Number(matrixCell(activeMatrix, st.key, rn.key).yuyaoPeak || 0).toFixed(2) }}m</strong>
                                  <span v-if="cellDeltaYuyao(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key))" class="dc-matrix-delta" :class="cellDeltaYuyao(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key)).cls">
                                    {{ cellDeltaYuyao(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key)).text }}
                                  </span>
                                </span>
                                <a-tag size="small" :color="matrixCell(activeMatrix, st.key, rn.key).yuyaoStatus === '超保证' ? 'red' : matrixCell(activeMatrix, st.key, rn.key).yuyaoStatus === '超警戒' ? 'orange' : 'green'">
                                  {{ matrixCell(activeMatrix, st.key, rn.key).yuyaoStatus || '正常' }}
                                </a-tag>
                              </div>
                              <div class="dc-matrix-kv-list">
                                <span>丈亭站最高：{{ matrixCell(activeMatrix, st.key, rn.key).zhangtingPeak != null ? Number(matrixCell(activeMatrix, st.key, rn.key).zhangtingPeak).toFixed(2) + 'm' : '—' }}</span>
                                <span>全量超警 / 超保：{{ matrixCell(activeMatrix, st.key, rn.key).warnCount ?? '—' }} / {{ matrixCell(activeMatrix, st.key, rn.key).guarCount ?? '—' }} 站</span>
                                <span>较高风险堤段：{{ matrixCell(activeMatrix, st.key, rn.key).highRiskLeveeKm ?? '—' }} km（超高 {{ Number(matrixCell(activeMatrix, st.key, rn.key).minFreeboard || 0).toFixed(2) }}m）</span>
                              </div>
                            </template>

                            <template v-else-if="matrixDim === 'reservoir'">
                              <div class="dc-matrix-cell-top">
                                <span>
                                  <strong>联合削峰 {{ matrixCell(activeMatrix, st.key, rn.key).jointPeakRed ?? '—' }}%</strong>
                                  <span v-if="cellDeltaPeakRed(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key))" class="dc-matrix-delta" :class="cellDeltaPeakRed(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key)).cls">
                                    {{ cellDeltaPeakRed(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key)).text }}
                                  </span>
                                </span>
                                <a-tag size="small" :color="(matrixCell(activeMatrix, st.key, rn.key).resDesignCount || 0) > 0 ? 'red' : (matrixCell(activeMatrix, st.key, rn.key).resFloodCount || 0) > 0 ? 'orange' : 'green'">
                                  {{ (matrixCell(activeMatrix, st.key, rn.key).resDesignCount || 0) > 0 ? '超设计' : (matrixCell(activeMatrix, st.key, rn.key).resFloodCount || 0) > 0 ? '超汛限' : '正常' }}
                                </a-tag>
                              </div>
                              <div class="dc-matrix-kv-list">
                                <span>四明湖最高：{{ matrixCell(activeMatrix, st.key, rn.key).smhPeak != null ? Number(matrixCell(activeMatrix, st.key, rn.key).smhPeak).toFixed(2) + 'm' : '—' }}</span>
                                <span>四库超汛限 / 超设计：{{ matrixCell(activeMatrix, st.key, rn.key).resFloodCount ?? '—' }} / {{ matrixCell(activeMatrix, st.key, rn.key).resDesignCount ?? 0 }} 座</span>
                                <span>距防洪高最小余量：{{ matrixCell(activeMatrix, st.key, rn.key).minFloodHighMargin != null ? (Number(matrixCell(activeMatrix, st.key, rn.key).minFloodHighMargin) >= 0 ? '+' : '') + Number(matrixCell(activeMatrix, st.key, rn.key).minFloodHighMargin).toFixed(2) + 'm' : '—' }}</span>
                              </div>
                            </template>

                            <template v-else>
                              <div class="dc-matrix-cell-top">
                                <strong>水闸 {{ matrixCell(activeMatrix, st.key, rn.key).gatesOpen ?? '—' }}/{{ matrixCell(activeMatrix, st.key, rn.key).gatesTotal ?? 9 }} · 泵站 {{ matrixCell(activeMatrix, st.key, rn.key).pumpsRun ?? '—' }}/{{ matrixCell(activeMatrix, st.key, rn.key).pumpsTotal ?? 6 }}</strong>
                              </div>
                              <div class="dc-matrix-kv-list">
                                <span>闸门累计自排量：{{ matrixCell(activeMatrix, st.key, rn.key).gateTotalVol ?? '—' }} 万m³</span>
                                <span>
                                  泵站强排接力量：{{ matrixCell(activeMatrix, st.key, rn.key).pumpTotalVol ?? '—' }} 万m³
                                  <span v-if="cellDeltaPumpVol(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key))" class="dc-matrix-delta" :class="cellDeltaPumpVol(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key)).cls">
                                    {{ cellDeltaPumpVol(activeMatrix, stIdx, rn.key, matrixCell(activeMatrix, st.key, rn.key)).text }}
                                  </span>
                                </span>
                                <span>余姚最高 / 堤防超高：{{ Number(matrixCell(activeMatrix, st.key, rn.key).yuyaoPeak || 0).toFixed(2) }}m / {{ Number(matrixCell(activeMatrix, st.key, rn.key).minFreeboard || 0).toFixed(2) }}m</span>
                              </div>
                            </template>

                            <div class="dc-matrix-ops">
                              <a-button size="mini" type="text" @click="openMatrixCellDiagnosis(activeMatrix, st, rn)">查看成果</a-button>
                              <a-button size="mini" type="text" @click="openMatrixCellExpert(activeMatrix, st, rn)">调度优化</a-button>
                            </div>
                          </template>

                          <template v-else-if="matrixCell(activeMatrix, st.key, rn.key).status === 'running'">
                            <div><a-tag size="small" color="arcoblue">计算中 {{ matrixCell(activeMatrix, st.key, rn.key).progress }}%</a-tag></div>
                            <a-progress :percent="(matrixCell(activeMatrix, st.key, rn.key).progress || 60) / 100" size="small" style="margin:6px 0;" />
                            <a-button size="mini" type="text" status="warning" @click="abortMatrixCell(activeMatrix, st.key, rn.key)">中止计算</a-button>
                          </template>

                          <template v-else>
                            <div><a-tag size="small" color="red">计算失败</a-tag></div>
                            <div class="f2-tone-danger" style="font-size:11.5px;margin:4px 0 6px;">{{ failReasonText(matrixCell(activeMatrix, st.key, rn.key)) }}</div>
                            <a-button size="mini" type="text" status="danger" @click="retryMatrixCell(activeMatrix, st.key, rn.key)">原情景重试</a-button>
                          </template>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </a-card>
        </div>
      </div>

      <!-- 弹窗：新建多情景预演 -->
      <a-modal v-model:visible="matrixModal.visible" title="新建多情景预演" width="680px" ok-text="开始批量预演" @ok="submitNewMatrix">
        <a-form layout="vertical" size="small">
          <a-row :gutter="12">
            <a-col :span="12">
              <a-form-item label="预演名称" required>
                <a-input v-model="matrixModal.name" placeholder="例如：烟花台风多雨强与雨潮遭遇预演" />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="关联洪水场次">
                <a-select v-model="matrixModal.eventId" :options="events.map(e => ({ label: floodEventLabel(e), value: e.id }))" />
              </a-form-item>
            </a-col>
            <a-col :span="6">
              <a-form-item label="调度范围">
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
              <a-checkbox value="1.15">×1.15 ({{ (Number(matrixModal.baseRainMm || 0) * 1.15).toFixed(1) }}mm)</a-checkbox>
              <a-checkbox value="1.2">×1.20 ({{ (Number(matrixModal.baseRainMm || 0) * 1.2).toFixed(1) }}mm)</a-checkbox>
              <a-checkbox value="1.3">×1.30 ({{ (Number(matrixModal.baseRainMm || 0) * 1.3).toFixed(1) }}mm)</a-checkbox>
            </a-checkbox-group>
          </a-form-item>

          <a-form-item label="雨峰偏移（检验雨潮遭遇与错峰敏感性）">
            <a-checkbox-group v-model="matrixModal.rainShifts">
              <a-checkbox v-for="sh in shiftOptionsDef" :key="sh.value" :value="sh.value">{{ sh.label }}</a-checkbox>
            </a-checkbox-group>
          </a-form-item>

          <a-form-item label="外江潮型情景">
            <a-checkbox-group v-model="matrixModal.tideOptions">
              <a-checkbox v-for="td in tideOptionsDef" :key="td.value" :value="td.value">{{ td.label }}</a-checkbox>
            </a-checkbox-group>
          </a-form-item>

          <a-form-item label="调度预案（首项将作为矩阵对比基准）" required>
            <a-checkbox-group v-model="matrixModal.presetIds" direction="vertical" style="width:100%;">
              <a-checkbox v-for="p in presets" :key="p.id" :value="p.id" style="align-items:flex-start;margin-bottom:6px;">
                <div>
                  <strong style="font-size:12.5px;">{{ p.name }}</strong>
                  <div class="dc-caption">{{ p.desc }}</div>
                </div>
              </a-checkbox>
            </a-checkbox-group>
          </a-form-item>

          <a-alert type="info" :closable="false">
            将按 <strong>{{ matrixModal.presetIds.length }}</strong> 套调度预案 × <strong>{{ matrixModal.rainScales.length }}</strong> 组雨强 × <strong>{{ Math.max(1, (matrixModal.rainShifts || []).length) }}</strong> 种雨峰 × <strong>{{ Math.max(1, (matrixModal.tideOptions || []).length) }}</strong> 种潮型，共并发预演 <strong>{{ totalNewCellCount }}</strong> 组情景算例。
          </a-alert>
        </a-form>
      </a-modal>
    </div>`,
  }

  mountProPage({ pageKey: 'forecast2/matrix', title: '跨情景对比', pageComponent: Page, breadcrumb: true })
})()
