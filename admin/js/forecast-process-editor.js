;(function () {
  const copy = value => ForecastProcessTools.clone(value)
  const empty = value => value === null || value === undefined || value === ''
  const validNumber = value => !empty(value) && Number.isFinite(Number(value)) && Number(value) >= 0
  const at = value => Date.parse(String(value || '').replace(' ', 'T'))
  window.ForecastProcessEditor = {
    data() {
      return { processImportVisible: false, processImportBusy: false, processSheets: [], processSheet: 0, processFileName: '', processImportContext: '', processImportToken: 0, processToolVisible: false, processToolAction: 'preview', processToolContext: '', processToolRange: [], processToolValue: null, processStepMinutes: 60, processShowOriginal: false, processViewportWidth: window.innerWidth }
    },
    mounted() { this._processResize = () => { this.processViewportWidth = window.innerWidth }; window.addEventListener('resize', this._processResize) },
    beforeUnmount() { this.processImportToken++; window.removeEventListener('resize', this._processResize) },
    computed: {
      processContext() {
        const form = this.planForm, period = this.activeStagePeriod
        if (!form || !period) return null
        return { key: form.key, name: form.name, engineeringId: form.engineeringId || null, mode: form.mode, period: period.key, start: period.start, end: period.end, facilityId: form.openingTarget && form.openingTarget.facilityId || '', gateId: form.openingTarget && form.openingTarget.gateId || '' }
      },
      processRows() { return !this.planForm ? [] : this.planForm.mode === 'opening' ? this.planForm.openingRows : this.planForm.directiveRows },
      processUnit() { return ForecastProcessTools.unit(this.planForm && this.planForm.mode) },
      processBasis() { return this.planForm && this.planForm.processBasis && this.planForm.processBasis[this.planForm.mode] || null },
      openingFacilityOptions() {
        if (!this.planForm || !window.EngineeringArchive) return []
        const archive = EngineeringArchive.load().find(row => row.type === 'reservoir' && row.id === this.planForm.engineeringId)
        return (archive && archive.dischargeStructures || []).filter(row => row.structureId).map(row => ({ value: row.structureId, label: row.name + ' · ' + row.structureId, source: row }))
      },
      processImportPreview() {
        if (!this.processContext || !this.processSheets[this.processSheet]) return { rows: [], errors: ['请选择工作表'] }
        try { return ForecastProcessTools.parseSheet(this.processSheets[this.processSheet], this.processContext) }
        catch (error) { return { rows: [], errors: [error.message] } }
      },
      processToolTitle() { return ({ preview: '输入过程预览', bulk: '批量赋值', scale: '指令流量缩放', step: '调整过程步长', restore: '恢复原始过程' })[this.processToolAction] },
      processToolColumns() {
        const columns = [{ title: '时间', dataIndex: 'time', width: this.processToolAction === 'preview' ? 190 : 220 }]
        if (this.processToolAction !== 'preview') columns.push({ title: '修改前（' + this.processUnit + '）', dataIndex: 'before', slotName: 'before', width: 140 })
        columns.push({ title: (this.processToolAction === 'preview' ? '输入值' : '修改后') + '（' + this.processUnit + '）', dataIndex: 'value', slotName: 'value', width: this.processToolAction === 'preview' ? 120 : 140 })
        return columns
      },
      processCandidate() {
        const context = this.processContext
        if (!context) return { rows: [], errors: ['请先选择调度过程'], blocked: true }
        let rows = copy(this.processRows || []), errors = []
        try {
          if (this.processToolAction === 'bulk') {
            if (!validNumber(this.processToolValue)) throw new Error('批量值须为非负数，缺失不能按零处理')
            const [start, end] = this.processToolRange
            if (!Number.isFinite(at(start)) || !Number.isFinite(at(end)) || at(start) > at(end)) throw new Error('请选择有效的批量修改范围')
            let matched = 0
            rows.forEach(row => { if (at(row.time) >= at(start) && at(row.time) <= at(end)) { row.value = Number(this.processToolValue); matched++ } })
            if (!matched) throw new Error('选定范围内没有过程点')
          } else if (this.processToolAction === 'scale') {
            if (!validNumber(this.processToolValue)) throw new Error('缩放系数须为非负数')
            if (rows.some(row => !validNumber(row.value))) throw new Error('请先补齐有效过程，缺失不能参与缩放')
            rows.forEach(row => { row.value = Number(row.value) * Number(this.processToolValue) })
          } else if (this.processToolAction === 'step') {
            const timeIssues = ReservoirTaskStore.processIssues(rows.map(row => ({ ...row, value: 0 })), context.start, context.end, 'value')
            if (timeIssues.length) throw new Error(timeIssues[0])
            rows = ForecastProcessTools.stepRows(rows, context.start, context.end, Number(this.processStepMinutes))
          } else if (this.processToolAction === 'restore') {
            if (!this.processBasis) throw new Error('尚无原始过程可恢复')
            rows = copy(this.processBasis.originalRows)
          } else if (this.processShowOriginal && this.processBasis) rows = copy(this.processBasis.originalRows)
          errors = ReservoirTaskStore.processIssues(rows, context.start, context.end, 'value')
          if (rows.some(row => !empty(row.value) && !Number.isFinite(Number(row.value)))) throw new Error('计算后的数值无效')
          return { rows, errors, blocked: this.processToolAction === 'step' ? errors.some(message => !message.includes('缺值')) : !!errors.length }
        } catch (error) { return { rows, errors: [error.message], blocked: true } }
      },
      processComparisonRows() {
        const before = new Map((this.processRows || []).map(row => [at(row.time), row.value]))
        return this.processCandidate.rows.map((row, index) => ({ index, time: row.time, before: before.has(at(row.time)) ? before.get(at(row.time)) : null, value: row.value }))
      },
      processStepStats() {
        const old = new Set((this.processRows || []).map(row => at(row.time))), next = new Set(this.processCandidate.rows.map(row => at(row.time)))
        return { original: old.size, next: next.size, added: [...next].filter(time => !old.has(time)).length, removed: [...old].filter(time => !next.has(time)).length }
      },
      processPlot() {
        const rows = this.processCandidate.rows
        if (this.processCandidate.errors.length || rows.length < 2) return null
        const first = at(rows[0].time), span = at(rows[rows.length - 1].time) - first, max = Math.max(...rows.map(row => Number(row.value))) || 1, width = Math.max(260, Math.min(740, this.processViewportWidth - 66))
        const x = row => 56 + (at(row.time) - first) / span * (width - 76), y = row => 220 - Number(row.value) / max * 180
        return { width, right: width - 20, points: rows.map(row => x(row).toFixed(2) + ',' + y(row).toFixed(2)).join(' '), dots: rows.length <= 100 ? rows.map(row => ({ x: x(row), y: y(row), label: row.time + ' · ' + row.value + ' ' + this.processUnit })) : [], max: Number(max.toPrecision(6)), start: rows[0].time, end: rows[rows.length - 1].time }
      },
    },
    methods: {
      setOpeningFacility(value) {
        const hit = this.openingFacilityOptions.find(row => row.value === value)
        const form = this.planForm, old = form.openingTarget
        if (old && old.facilityId === value) return
        const apply = () => {
          if (old) {
            form.processHistory = (form.processHistory || []).concat({ mode: 'opening', action: 'change-target', time: new Date().toISOString(), previousTarget: copy(old), previousBasis: copy(form.processBasis && form.processBasis.opening || null), before: copy(form.openingRows), after: [] })
            form.openingRows = [{ time: this.activeStagePeriod.start, value: null }, { time: this.activeStagePeriod.end, value: null }]
            if (form.processBasis) delete form.processBasis.opening
          }
          form.openingTarget = hit ? { engineeringId: form.engineeringId, facilityId: value, facilityName: hit.source.name, gateId: '', unit: 'm', sourceSnapshot: copy(hit.source), modelMappingStatus: 'pending' } : null
          form.confirmed = false
        }
        if (old) ArcoVue.Modal.confirm({ title: '更换开度控制对象', content: '将清空当前开度过程，原对象和过程保留在调整记录中。', onOk: apply })
        else apply()
      },
      processContextKey() { return ReservoirTaskStore.signature(this.processContext) },
      processReadyForFile() {
        if (!this.processContext || !['opening', 'directive'].includes(this.processContext.mode)) return false
        if (this.processContext.mode === 'opening' && !this.processContext.facilityId) { ArcoVue.Message.warning('请先选择本库泄洪设施'); return false }
        return true
      },
      downloadProcessTemplate() {
        if (!this.processReadyForFile()) return
        const blob = ForecastProcessTools.workbook(ForecastProcessTools.template(this.processContext))
        ForecastProcessTools.download(blob, this.planForm.name + '-' + this.activeStagePeriod.label + '-' + (this.planForm.mode === 'opening' ? '开度' : '流量指令') + '模板.xlsx')
      },
      pickProcessFile() {
        if (!this.processReadyForFile()) return
        this.processImportContext = this.processContextKey(); this.processImportToken++
        this.$refs.processFile.value = ''; this.$refs.processFile.click()
      },
      async onProcessFile(event) {
        const file = event.target.files[0]; if (!file) return
        const context = this.processImportContext, token = this.processImportToken, form = this.planForm
        this.processImportBusy = true
        try {
          const sheets = await ForecastProcessTools.readFile(file)
          if (token !== this.processImportToken || form !== this.planForm || !this.planDrawerVisible || context !== this.processContextKey()) return
          this.processSheets = sheets; this.processSheet = 0; this.processFileName = file.name; this.processImportVisible = true
        } catch (error) { ArcoVue.Message.error('导入未应用：' + error.message) }
        finally { if (token === this.processImportToken) this.processImportBusy = false }
      },
      applyProcessImport() {
        if (this.processImportContext !== this.processContextKey()) { ArcoVue.Message.warning('配置对象或时段已变化，请重新导入'); return }
        const preview = this.processImportPreview
        if (preview.errors.length) return
        const basis = { source: 'import', fileName: this.processFileName, sheetName: this.processSheets[this.processSheet].name, unit: this.processUnit, context: copy(this.processContext), adoptedAt: new Date().toISOString(), originalRows: copy(preview.rows) }
        this.commitProcessRows(preview.rows, 'import', { fileName: basis.fileName, sheetName: basis.sheetName }, basis)
        this.processImportVisible = false; ArcoVue.Message.success('过程已载入待保存设置')
      },
      openProcessTool(action) {
        if (!this.processReadyForFile()) return
        this.processToolAction = action; this.processToolContext = this.processContextKey(); this.processShowOriginal = false
        this.processToolRange = [this.processContext.start, this.processContext.end]
        this.processToolValue = action === 'scale' ? 1 : null; this.processStepMinutes = 60
        this.processToolVisible = true
      },
      commitProcessRows(rows, action, params, basis) {
        const form = this.planForm, mode = form.mode, field = mode === 'opening' ? 'openingRows' : 'directiveRows', before = copy(form[field] || [])
        form.processBasis = form.processBasis || {}
        const previousBasis = form.processBasis[mode] ? copy(form.processBasis[mode]) : null
        if (basis) form.processBasis[mode] = copy(basis)
        else if (!previousBasis) form.processBasis[mode] = { source: 'manual', unit: this.processUnit, context: copy(this.processContext), adoptedAt: new Date().toISOString(), originalRows: before }
        form.processHistory = (form.processHistory || []).concat({ mode, action, params: copy(params || {}), time: new Date().toISOString(), before, after: copy(rows), ...(basis ? { previousBasis } : {}) })
        form[field] = copy(rows); form.confirmed = false
      },
      applyProcessTool() {
        if (this.processToolContext !== this.processContextKey()) { ArcoVue.Message.warning('配置对象或时段已变化，请重新打开工具'); return }
        if (this.processCandidate.blocked) return
        this.commitProcessRows(this.processCandidate.rows, this.processToolAction, { value: this.processToolValue, range: this.processToolRange, minutes: this.processStepMinutes })
        this.processToolVisible = false; ArcoVue.Message.success(this.processToolAction === 'step' ? '时刻表已应用，请补齐新增时刻的值' : '修改已载入待保存设置')
      },
      captureManualProcess() {
        if (!['opening', 'directive'].includes(this.planForm.mode)) return
        const form = this.planForm, mode = form.mode, rows = copy(this.processRows)
        form.processBasis = form.processBasis || {}
        if (!form.processBasis[mode]) form.processBasis[mode] = { source: 'manual', unit: this.processUnit, context: copy(this.processContext), adoptedAt: new Date().toISOString(), originalRows: rows }
        const last = (form.processHistory || []).filter(row => row.mode === mode).slice(-1)[0]
        const old = last ? last.after : form.processBasis[mode].originalRows
        if (ReservoirTaskStore.signature(old) !== ReservoirTaskStore.signature(rows)) form.processHistory = (form.processHistory || []).concat({ mode, action: 'manual', time: new Date().toISOString(), before: copy(old), after: rows })
      },
      processDisplay(value) { return empty(value) ? '—' : value },
    },
  }
})()
