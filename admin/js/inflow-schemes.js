(function () {
  const SOURCE_MAP = {
    measured: { label: '历史实测', color: 'arcoblue' },
    design: { label: '设计过程', color: 'purple' },
    manual: { label: '人工录入', color: 'orange' },
  }

  const RESERVOIR_OPTIONS = [
    { label: '四明湖水库', value: '四明湖水库' },
    { label: '梁辉水库', value: '梁辉水库' },
    { label: '陆埠水库', value: '陆埠水库' },
    { label: '双溪口水库', value: '双溪口水库' },
  ]

  const DURATION_PRESETS = [3, 6, 12, 24, 48, 72]
  const STEP_VALUES = [1, 2, 3, 6, 12, 24]

  function conditionOptionsOf() {
    const list = (window.EngineeringArchive && window.EngineeringArchive.OPERATION_CONDITIONS) || []
    return list.map((item) => ({
      label: item.name + '（' + item.start + ' ~ ' + item.end + '）',
      value: item.key,
      name: item.name,
    }))
  }

  function conditionNameOf(key) {
    const hit = conditionOptionsOf().find((item) => item.value === key)
    return hit ? hit.name : ''
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n)
  }

  function flowOrNull(value) {
    if (value === null || value === undefined || value === '') return null
    const flow = Number(value)
    return Number.isFinite(flow) ? flow : null
  }

  function numOrNull(value) {
    if (value === null || value === undefined || value === '') return null
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }

  function formatOffsetLabel(offsetHours) {
    const n = numOrNull(offsetHours)
    if (n === null) return '—'
    const clean = Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)))
    return clean + 'h'
  }

  function normalizeFlowPoints(rawPoints, stepHours) {
    const step = Math.max(0.5, Number(stepHours || 1))
    const list = Array.isArray(rawPoints) ? rawPoints : []
    if (!list.length) return []
    let baseMs = null
    return list.map((pt, idx) => {
      let h = numOrNull(pt && pt.offsetHours)
      if (h === null) {
        const rawTime = String((pt && pt.time) || '').trim()
        const relMatch = /^(?:T\s*\+\s*)?(\d+(?:\.\d+)?)\s*(?:h|小时)?$/i.exec(rawTime)
        if (relMatch) {
          h = Number(relMatch[1])
        } else {
          const parsed = Date.parse(rawTime.replace(' ', 'T'))
          if (Number.isFinite(parsed)) {
            if (baseMs === null) baseMs = parsed
            h = Number(((parsed - baseMs) / 3600000).toFixed(2))
          } else {
            h = Number((idx * step).toFixed(2))
          }
        }
      }
      if (!Number.isFinite(h) || h < 0) h = Number((idx * step).toFixed(2))
      return { offsetHours: h, time: formatOffsetLabel(h), flow: flowOrNull(pt ? pt.flow : null) }
    })
  }

  function emptyForm() {
    return { object: '', source: '', keyword: '' }
  }

  // 适用对象仅保留单一水库；兼容旧数据中的多选 / reservoir / 绝对时间字段。
  function objectListOf(record) {
    if (Array.isArray(record.applicableObjects)) {
      return record.applicableObjects.filter((name) => name && name !== '全部').slice(0, 1)
    }
    return record.reservoir ? [record.reservoir] : []
  }

  function normalizeInflow(record) {
    const objects = objectListOf(record)
    const conditionKey = String(record.conditionKey || '')
    const step = Math.max(1, Number(record.stepHours || 1))
    const points = normalizeFlowPoints(record.points, step)
    let durationHours = Number(record.durationHours)
    if (!Number.isFinite(durationHours) || durationHours <= 0) {
      if (points.length >= 2) {
        const span = Number((points[points.length - 1].offsetHours - points[0].offsetHours).toFixed(2))
        durationHours = span > 0 ? span : Math.max(step, (points.length - 1) * step)
      } else {
        durationHours = 24
      }
    }
    const next = Object.assign({}, record, {
      applicableObjects: objects,
      conditionKey: conditionKey,
      condition: record.condition || conditionNameOf(conditionKey),
      stepHours: step,
      durationHours: durationHours,
      points: points,
    })
    delete next.reservoir
    return next
  }

  function emptyInflowEditor() {
    return {
      id: '',
      code: '',
      name: '',
      applicableObject: '',
      conditionKey: '',
      source: 'manual',
      sourceDesc: '',
      durationPreset: 24,
      durationHours: 24,
      stepHours: 1,
      scaleFactor: 1,
      points: [],
      fileName: '',
    }
  }

  function parseFlowSeries(text) {
    const rawRows = []
    String(text || '').split(/\r?\n/).forEach((line) => {
      if (!line.trim()) return
      const cells = line.split(/[,，\t]/).map((cell) => cell.trim())
      if (/^(时间|相对时刻|时刻|time|offset)/i.test(cells[0])) return
      rawRows.push({ time: cells[0] || '', flow: flowOrNull(cells[1]) })
    })
    return normalizeFlowPoints(rawRows, 1)
  }

  function stampNow() {
    const now = new Date()
    return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes())
  }

  const FLOW_META = {
    inflow: { compName: 'InflowSchemesPage', noun: '入库', title: '入库流量方案', codePrefix: 'IF-YY-', storeKey: 'inflowSchemes', seedKey: 'inflows', gradId: 'ifsAreaFillIn' },
    outflow: { compName: 'OutflowSchemesPage', noun: '出库', title: '出库流量方案', codePrefix: 'OF-YY-', storeKey: 'outflowSchemes', seedKey: 'outflows', gradId: 'ifsAreaFillOut' },
  }

  function nextCode(list, prefix) {
    const codePrefix = prefix || 'IF-YY-'
    let seq = list.length + 1
    const used = list.map((item) => String(item.code || ''))
    let code = codePrefix + String(seq).padStart(3, '0')
    while (used.indexOf(code) > -1) {
      seq += 1
      code = codePrefix + String(seq).padStart(3, '0')
    }
    return code
  }

  function withRowKeys(points) {
    return (points || []).map((point, index) => {
      const h = numOrNull(point.offsetHours)
      return {
        offsetHours: h,
        time: h === null ? '' : formatOffsetLabel(h),
        flow: flowOrNull(point.flow),
        _rowKey: point._rowKey || 'pt-' + index + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      }
    })
  }

  function cleanPoints(points) {
    return (points || []).map((point) => {
      const h = Number(point.offsetHours)
      return { offsetHours: h, time: formatOffsetLabel(h), flow: flowOrNull(point.flow) }
    })
  }

  function sortPoints(points) {
    return points.slice().sort((a, b) => Number(a.offsetHours || 0) - Number(b.offsetHours || 0))
  }

  function volumeOf(points, stepHours) {
    if (!(points || []).length || points.some(point => flowOrNull(point.flow) === null || Number(point.flow) < 0)) return null
    const sorted = sortPoints(points)
    if (sorted.length >= 2) {
      let m3 = 0
      for (let i = 0; i < sorted.length - 1; i += 1) {
        const dt = Number(sorted[i + 1].offsetHours) - Number(sorted[i].offsetHours)
        if (dt > 0) {
          m3 += ((Number(sorted[i].flow) + Number(sorted[i + 1].flow)) / 2) * dt * 3600
        }
      }
      if (m3 > 0) return m3 / 10000
    }
    const sum = sorted.reduce((total, point) => total + Number(point.flow || 0), 0)
    return sum * Number(stepHours || 1) * 3600 / 10000
  }

  function formatNumber(value, digits) {
    return flowOrNull(value) === null ? '—' : Number(value).toFixed(digits === undefined ? 2 : digits)
  }

  function createFlowSchemesPage(flowKind) {
    const meta = FLOW_META[flowKind] || FLOW_META.inflow
    const SEED = ForecastPreparationData.seeds[meta.seedKey] || []

    return {
      name: meta.compName,
      data() {
        return {
          flowNoun: meta.noun,
          flowTitle: meta.title,
          flowGradId: meta.gradId,
          sourceMap: SOURCE_MAP,
          objectFilterOptions: RESERVOIR_OPTIONS.slice(),
          objectOptions: RESERVOIR_OPTIONS.slice(),
          conditionOptions: conditionOptionsOf(),
          sourceOptions: [
            { label: '历史实测', value: 'measured' },
            { label: '设计过程', value: 'design' },
            { label: '人工录入', value: 'manual' },
          ],
          durationPresetOptions: DURATION_PRESETS.map((v) => ({ label: v + 'h', value: v })).concat([{ label: '自定义', value: 'custom' }]),
          form: emptyForm(),
          searchExpanded: false,
          isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
          mockList: (window.MonitoringPrepStore
            ? window.MonitoringPrepStore.load(window.MonitoringPrepStore.KEYS[meta.storeKey], SEED)
            : SEED.map((record) => JSON.parse(JSON.stringify(record)))).map(normalizeInflow),
          data: [],
          loading: false,
          pagination: { current: 1, pageSize: 10, total: 0 },
          selectedId: '',
          detailVisible: false,
          editorVisible: false,
          editorMode: 'create',
          editor: emptyInflowEditor(),
          saving: false,
          columns: [
            { title: '方案编号', dataIndex: 'code', width: 120 },
            { title: '方案名称', dataIndex: 'name', minWidth: 220, ellipsis: true, tooltip: true },
            { title: '适用水库', dataIndex: 'applicableObjects', width: 120, slotName: 'objects' },
            { title: '控运时段', dataIndex: 'condition', width: 170, slotName: 'condition', ellipsis: true, tooltip: true },
            { title: '来源类型', dataIndex: 'source', width: 105, slotName: 'source' },
            { title: '历时 / 步长', dataIndex: 'durationHours', width: 155, slotName: 'period' },
            { title: '缩放系数', dataIndex: 'scaleFactor', width: 100, align: 'right', slotName: 'scale' },
            { title: '更新时间', dataIndex: 'updatedAt', width: 150 },
            { title: '操作', dataIndex: 'operations', width: 190, fixed: 'right', slotName: 'operations' },
          ],
          detailPointColumns: [
            { title: '序号', dataIndex: 'seq', width: 70 },
            { title: '相对时刻', dataIndex: 'time', width: 140 },
            { title: '原始流量（m³/s）', dataIndex: 'flow', width: 160, align: 'right' },
            { title: '缩放后流量（m³/s）', dataIndex: 'scaledFlow', width: 170, align: 'right' },
          ],
          editorPointColumns: [
            { title: '相对时刻（h）', dataIndex: 'offsetHours', width: 160, slotName: 'pointTime' },
            { title: '原始流量（m³/s）', dataIndex: 'flow', width: 165, slotName: 'pointFlow' },
            { title: '缩放后（m³/s）', dataIndex: 'scaledFlow', width: 130, slotName: 'pointScaled' },
            { title: '操作', dataIndex: 'ops', width: 80, slotName: 'pointOps' },
          ],
        }
      },
      computed: {
        hasAdvancedFilters() {
          return !!String(this.form.keyword || '').trim()
        },
        selected() {
          return this.mockList.find((record) => record.id === this.selectedId) || null
        },
        stepOptions() {
          const dur = Number((this.editor && this.editor.durationHours) || 24)
          return STEP_VALUES.map((value) => ({
            label: value + 'h',
            value: value,
            disabled: value > dur && value > 1,
          }))
        },
        detailPoints() {
          if (!this.selected) return []
          const scale = Number(this.selected.scaleFactor || 1)
          return this.selected.points.map((point, index) => ({
            key: index + 1,
            seq: index + 1,
            time: formatOffsetLabel(point.offsetHours),
            flow: formatNumber(point.flow, 2),
            scaledFlow: flowOrNull(point.flow) === null ? '—' : formatNumber(Number(point.flow) * scale, 2),
          }))
        },
        selectedTotals() {
          if (!this.selected) return { total: null, scaled: null }
          const total = volumeOf(this.selected.points, this.selected.stepHours)
          return { total: total, scaled: total === null ? null : total * Number(this.selected.scaleFactor || 1) }
        },
        editorTotals() {
          const total = volumeOf(this.editor.points, this.editor.stepHours)
          return { total: total, scaled: total === null ? null : total * Number(this.editor.scaleFactor || 1) }
        },
        chart() {
          const scheme = this.selected
          const width = 760
          const height = 260
          const pad = { l: 58, r: 20, t: 16, b: 36 }
          const emptyResult = { width, height, pad, yTicks: [], xTicks: [], linePath: '', scaledPath: '', areaPath: '', dots: [], scaledDots: [], hasData: false, hasScaled: false }
          if (!scheme || !scheme.points.length) return emptyResult
          if (scheme.points.some(point => flowOrNull(point.flow) === null || Number(point.flow) < 0)) return emptyResult

          const rows = sortPoints(scheme.points)
          const scale = Number(scheme.scaleFactor || 1)
          const values = rows.map((row) => Number(row.flow || 0)).concat(rows.map((row) => Number(row.flow || 0) * scale))
          let min = Math.min.apply(null, values)
          let max = Math.max.apply(null, values)
          if (max === min) {
            max = max + 1
            min = Math.max(0, min - 1)
          }
          const span = max - min
          max = max + span * 0.12
          min = Math.max(0, min - span * 0.12)
          const plotW = width - pad.l - pad.r
          const plotH = height - pad.t - pad.b
          const minH = Number(rows[0].offsetHours || 0)
          const maxH = Number(rows[rows.length - 1].offsetHours || 0)
          const spanH = maxH - minH
          const xAt = (index) => {
            if (rows.length <= 1) return pad.l
            if (spanH > 0) return pad.l + ((Number(rows[index].offsetHours) - minH) / spanH) * plotW
            return pad.l + (index / (rows.length - 1)) * plotW
          }
          const yAt = (value) => pad.t + ((max - value) / (max - min)) * plotH

          const yTicks = []
          for (let i = 0; i <= 4; i++) {
            const value = max - ((max - min) / 4) * i
            yTicks.push({ y: pad.t + (plotH / 4) * i, label: Number(value).toFixed(0) })
          }

          const tickStep = Math.max(1, Math.ceil((rows.length - 1) / 6))
          const xTicks = []
          for (let i = 0; i < rows.length; i += tickStep) {
            xTicks.push({ x: xAt(i), label: formatOffsetLabel(rows[i].offsetHours) })
          }
          const lastLabel = formatOffsetLabel(rows[rows.length - 1].offsetHours)
          if (xTicks.length && xTicks[xTicks.length - 1].label !== lastLabel) {
            xTicks.push({ x: xAt(rows.length - 1), label: lastLabel })
          }

          const dots = rows.map((row, index) => ({ x: xAt(index), y: yAt(Number(row.flow || 0)), label: formatOffsetLabel(row.offsetHours) + '　' + row.flow + ' m³/s' }))
          const scaledDots = rows.map((row, index) => ({ x: xAt(index), y: yAt(Number(row.flow || 0) * scale), label: formatOffsetLabel(row.offsetHours) + '　缩放后 ' + formatNumber(Number(row.flow || 0) * scale, 2) + ' m³/s' }))
          const linePath = dots.map((dot, index) => (index === 0 ? 'M ' : 'L ') + dot.x.toFixed(1) + ' ' + dot.y.toFixed(1)).join(' ')
          const scaledPath = scaledDots.map((dot, index) => (index === 0 ? 'M ' : 'L ') + dot.x.toFixed(1) + ' ' + dot.y.toFixed(1)).join(' ')
          const areaPath =
            'M ' + dots[0].x.toFixed(1) + ' ' + (height - pad.b) +
            ' L ' + dots.map((dot) => dot.x.toFixed(1) + ' ' + dot.y.toFixed(1)).join(' L ') +
            ' L ' + dots[dots.length - 1].x.toFixed(1) + ' ' + (height - pad.b) + ' Z'

          return { width, height, pad, yTicks, xTicks, linePath, scaledPath, areaPath, dots, scaledDots, hasData: true, hasScaled: scale !== 1 }
        },
      },
      mounted() {
        this._onResize = () => {
          this.isMobile = window.innerWidth <= 768
        }
        window.addEventListener('resize', this._onResize)
        this.fetchData(1, this.pagination.pageSize)
      },
      beforeUnmount() {
        if (this._onResize) window.removeEventListener('resize', this._onResize)
      },
      methods: {
        formatNumber,
        persist() {
          if (window.MonitoringPrepStore) {
            window.MonitoringPrepStore.save(window.MonitoringPrepStore.KEYS[meta.storeKey], this.mockList)
          }
        },
        toggleSearchExpand() {
          this.searchExpanded = !this.searchExpanded
        },
        filterRows() {
          const form = this.form
          return this.mockList.filter((record) => {
            if (form.object) {
              const objects = objectListOf(record)
              if (objects.indexOf(form.object) === -1) return false
            }
            if (form.source && record.source !== form.source) return false
            const keyword = String(form.keyword || '').trim()
            if (keyword && String(record.name).indexOf(keyword) === -1 && String(record.code).indexOf(keyword) === -1) return false
            return true
          })
        },
        fetchData(page, pageSize) {
          this.loading = true
          setTimeout(() => {
            const list = this.filterRows()
            const size = pageSize || this.pagination.pageSize
            const total = list.length
            const start = (page - 1) * size
            this.data = list.slice(start, start + size)
            this.pagination = { current: page, pageSize: size, total }
            if (!this.selectedId && list.length) this.selectedId = list[0].id
            this.loading = false
          }, 180)
        },
        onSearch() {
          this.fetchData(1, this.pagination.pageSize)
        },
        onReset() {
          this.form = emptyForm()
          this.searchExpanded = false
          this.fetchData(1, this.pagination.pageSize)
        },
        onPageChange(page) {
          this.fetchData(page, this.pagination.pageSize)
        },
        onPageSizeChange(pageSize) {
          this.fetchData(1, pageSize)
        },
        onRefreshTable() {
          this.fetchData(this.pagination.current, this.pagination.pageSize)
          ArcoVue.Message.success('已刷新')
        },
        onSelect(record) {
          this.openDetail(record)
        },
        openDetail(record) {
          this.selectedId = record.id
          this.detailVisible = true
        },
        closeDetail() {
          this.detailVisible = false
        },
        openCreate() {
          this.editorMode = 'create'
          this.editor = emptyInflowEditor()
          this.editor.code = nextCode(this.mockList, meta.codePrefix)
          this.editorVisible = true
        },
        openEdit(record) {
          const objects = objectListOf(record)
          const dur = Number(record.durationHours || 24)
          this.editorMode = 'edit'
          this.editor = {
            id: record.id,
            code: record.code,
            name: record.name,
            applicableObject: objects[0] || '',
            conditionKey: record.conditionKey || '',
            source: record.source || 'manual',
            sourceDesc: record.sourceDesc || '',
            durationPreset: DURATION_PRESETS.indexOf(dur) > -1 ? dur : 'custom',
            durationHours: dur,
            stepHours: Number(record.stepHours || 1),
            scaleFactor: Number(record.scaleFactor || 1),
            points: withRowKeys(record.points),
            fileName: record.points.length ? '当前过程' : '',
          }
          this.editorVisible = true
        },
        closeEditor() {
          this.editorVisible = false
        },
        clampStepToDuration() {
          const dur = Number(this.editor.durationHours || 24)
          if (Number(this.editor.stepHours) > dur) {
            const valid = STEP_VALUES.filter((v) => v <= dur)
            this.editor.stepHours = valid.length ? valid[valid.length - 1] : 1
          }
        },
        onDurationPresetChange(val) {
          if (val !== 'custom') {
            this.editor.durationHours = Number(val)
            this.clampStepToDuration()
          }
        },
        onDurationHoursChange(val) {
          const dur = Number(val)
          if (Number.isFinite(dur) && dur > 0) {
            this.editor.durationPreset = DURATION_PRESETS.indexOf(dur) > -1 ? dur : 'custom'
            this.clampStepToDuration()
          }
        },
        generateByDurationStep() {
          const dur = Number(this.editor.durationHours)
          const step = Number(this.editor.stepHours || 1)
          if (!Number.isFinite(dur) || dur <= 0 || !Number.isFinite(step) || step <= 0) {
            ArcoVue.Message.warning('请先填写有效的过程历时与时间步长')
            return
          }
          const offsets = []
          for (let h = 0; h <= dur + 1e-6; h += step) {
            offsets.push(Number(h.toFixed(2)))
          }
          if (offsets[offsets.length - 1] < dur - 1e-6) {
            offsets.push(Number(dur.toFixed(2)))
          }
          // 若已有有效过程点，则按线性插值保留曲线形态，避免切换步长后丢失数据
          const existing = sortPoints(
            (this.editor.points || []).filter((p) => numOrNull(p.offsetHours) !== null && flowOrNull(p.flow) !== null)
          )
          const interpFlow = (h) => {
            if (!existing.length) return 0
            if (h <= existing[0].offsetHours) return Number(existing[0].flow)
            if (h >= existing[existing.length - 1].offsetHours) return Number(existing[existing.length - 1].flow)
            for (let i = 0; i < existing.length - 1; i += 1) {
              const a = existing[i]
              const b = existing[i + 1]
              if (h >= a.offsetHours && h <= b.offsetHours) {
                const span = b.offsetHours - a.offsetHours
                const t = span > 0 ? (h - a.offsetHours) / span : 0
                return Number((Number(a.flow) * (1 - t) + Number(b.flow) * t).toFixed(2))
              }
            }
            return 0
          }
          this.editor.points = withRowKeys(
            offsets.map((h) => ({ offsetHours: h, time: formatOffsetLabel(h), flow: interpFlow(h) }))
          )
          this.editor.fileName = `按 ${dur}h / 步长 ${step}h 生成`
          ArcoVue.Message.success(`已按 ${dur}h 历时、${step}h 步长生成 ${offsets.length} 个时段节点`)
        },
        onDelete(record) {
          this.mockList = this.mockList.filter((item) => item.id !== record.id)
          if (this.selectedId === record.id) {
            this.selectedId = ''
            this.detailVisible = false
          }
          this.persist()
          ArcoVue.Message.success('已删除 ' + record.name)
          this.fetchData(1, this.pagination.pageSize)
        },
        downloadTemplate() {
          const csv = '相对时刻(h),流量(m3/s)\n0,18\n1,24\n2,32\n3,46\n'
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
          const link = document.createElement('a')
          link.href = URL.createObjectURL(blob)
          link.download = this.flowNoun + '流量过程模板.csv'
          link.click()
          URL.revokeObjectURL(link.href)
        },
        pickFlowFile() {
          if (this.$refs.flowFile) this.$refs.flowFile.click()
        },
        onFlowFile(event) {
          const file = event.target.files && event.target.files[0]
          event.target.value = ''
          if (!file) return
          const reader = new FileReader()
          reader.onload = () => {
            const points = sortPoints(parseFlowSeries(reader.result))
            if (!points.length) {
              ArcoVue.Message.warning('文件中没有可用流量过程')
              return
            }
            this.editor.points = withRowKeys(points)
            this.editor.fileName = file.name
            if (points.length > 1) {
              const span = Number((points[points.length - 1].offsetHours - points[0].offsetHours).toFixed(2))
              if (span > 0) {
                this.editor.durationHours = span
                this.editor.durationPreset = DURATION_PRESETS.indexOf(span) > -1 ? span : 'custom'
              }
              const diff = Number((points[1].offsetHours - points[0].offsetHours).toFixed(2))
              if (diff > 0 && STEP_VALUES.indexOf(diff) > -1) this.editor.stepHours = diff
            }
          }
          reader.readAsText(file, 'utf-8')
        },
        scaledFlow(flow) {
          if (flowOrNull(flow) === null) return '—'
          return formatNumber(Number(flow || 0) * Number(this.editor.scaleFactor || 1), 2)
        },
        addPoint() {
          const points = this.editor.points
          const step = Number(this.editor.stepHours || 1)
          let nextOffset = 0
          if (points.length) {
            const last = numOrNull(points[points.length - 1].offsetHours)
            nextOffset = last === null ? Number((points.length * step).toFixed(2)) : Number((last + step).toFixed(2))
          }
          points.push({
            offsetHours: nextOffset,
            time: formatOffsetLabel(nextOffset),
            flow: 0,
            _rowKey: 'pt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          })
          if (nextOffset > Number(this.editor.durationHours || 0)) {
            this.editor.durationHours = nextOffset
            this.editor.durationPreset = DURATION_PRESETS.indexOf(nextOffset) > -1 ? nextOffset : 'custom'
          }
        },
        removePoint(index) {
          this.editor.points.splice(index, 1)
        },
        onSave() {
          const editor = this.editor
          if (!String(editor.name || '').trim()) {
            ArcoVue.Message.warning('请填写方案名称')
            return
          }
          if (!String(editor.applicableObject || '').trim()) {
            ArcoVue.Message.warning('请选择适用水库')
            return
          }
          if (!String(editor.conditionKey || '').trim()) {
            ArcoVue.Message.warning('请选择关联控运时段')
            return
          }
          if (!(Number(editor.durationHours) > 0)) {
            ArcoVue.Message.warning('请设置大于 0 的过程历时')
            return
          }
          if (!editor.points.length) {
            ArcoVue.Message.warning('请生成、上传或新增' + this.flowNoun + '流量过程')
            return
          }
          if (editor.points.some(point => flowOrNull(point.flow) === null || Number(point.flow) < 0 || numOrNull(point.offsetHours) === null || Number(point.offsetHours) < 0)) {
            ArcoVue.Message.warning('过程存在缺值、负流量或无效相对时刻，请补齐后保存；缺失不能按 0 处理')
            return
          }
          const sorted = sortPoints(cleanPoints(editor.points))
          for (let i = 1; i < sorted.length; i += 1) {
            if (sorted[i].offsetHours === sorted[i - 1].offsetHours) {
              ArcoVue.Message.warning(`存在重复的相对时刻 ${formatOffsetLabel(sorted[i].offsetHours)}，请调整后保存`)
              return
            }
          }
          if (!(Number(editor.scaleFactor) > 0)) {
            ArcoVue.Message.warning('缩放系数必须大于 0')
            return
          }
          this.saving = true
          const payload = {
            name: editor.name.trim(),
            applicableObjects: [String(editor.applicableObject).trim()],
            conditionKey: editor.conditionKey,
            condition: conditionNameOf(editor.conditionKey),
            source: editor.source || 'manual',
            sourceDesc: editor.sourceDesc || editor.fileName,
            durationHours: Number(editor.durationHours),
            stepHours: Number(editor.stepHours || 1),
            scaleFactor: Number(editor.scaleFactor || 1),
            points: sorted,
          }
          if (this.editorMode === 'create') {
            this.mockList.unshift(Object.assign({
              id: String(Date.now()),
              code: editor.code || nextCode(this.mockList, meta.codePrefix),
              updatedAt: stampNow(),
            }, payload))
            ArcoVue.Message.success(this.flowTitle + '已新增')
          } else {
            const target = this.mockList.find((item) => item.id === editor.id)
            if (target) Object.assign(target, payload, { updatedAt: stampNow() })
            ArcoVue.Message.success(this.flowTitle + '已保存')
          }
          this.persist()
          this.saving = false
          this.editorVisible = false
          this.fetchData(1, this.pagination.pageSize)
        },
        sourceTag(record) {
          return this.sourceMap[record.source] || this.sourceMap.manual
        },
        durationStepText(record) {
          const dur = Number(record && record.durationHours) || 24
          const step = Number(record && record.stepHours) || 1
          return `${dur}h · 步长 ${step}h`
        },
        scaleText(record) {
          return '×' + formatNumber(record.scaleFactor, 2)
        },
        totalText(record) {
          return formatNumber(volumeOf(record.points, record.stepHours), 2)
        },
        scaledTotalText(record) {
          const total = volumeOf(record.points, record.stepHours)
          return total === null ? '—' : formatNumber(total * Number(record.scaleFactor || 1), 2)
        },
      },
      template: `
        <div class="list-search-table-page ifs-page">
          <a-card class="general-card pro-page-card">
            <a-row class="pro-search-panel">
              <a-col :flex="isMobile ? '100%' : 1">
                <a-form
                  class="pro-search-form"
                  :class="{ 'is-collapsed': !searchExpanded }"
                  :model="form"
                  :layout="isMobile ? 'vertical' : 'horizontal'"
                  :label-col-props="isMobile ? undefined : { flex: '6em' }"
                  :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                  label-align="left"
                >
                  <a-row :gutter="16">
                    <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="6">
                      <a-form-item field="object" label="适用水库">
                        <a-select v-model="form.object" :options="objectFilterOptions" placeholder="全部" allow-clear />
                      </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="6">
                      <a-form-item field="source" label="来源类型">
                        <a-select v-model="form.source" :options="sourceOptions" placeholder="全部" allow-clear />
                      </a-form-item>
                    </a-col>
                    <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="6">
                      <a-form-item field="keyword" label="关键词">
                        <a-input v-model="form.keyword" placeholder="方案编号 / 名称" allow-clear @press-enter="onSearch" />
                      </a-form-item>
                    </a-col>
                  </a-row>
                </a-form>
              </a-col>
              <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
              <a-col
                :flex="isMobile ? '100%' : searchExpanded ? '86px' : 'none'"
                class="pro-search-actions"
                :class="{ 'is-collapsed': !searchExpanded || isMobile, 'is-mobile': isMobile }"
              >
                <a-button type="primary" @click="onSearch">
                  <template #icon><icon-search /></template>查询
                </a-button>
                <a-button @click="onReset">
                  <template #icon><icon-refresh /></template>重置
                </a-button>
                <a-button type="text" class="pro-search-toggle" @click="toggleSearchExpand">
                  <span class="pro-search-toggle-text">
                    {{ searchExpanded ? '收起' : '展开' }}
                    <span v-if="!searchExpanded && hasAdvancedFilters" class="pro-search-toggle-dot"></span>
                  </span>
                  <icon-up v-if="searchExpanded" class="pro-search-toggle-icon" />
                  <icon-down v-else class="pro-search-toggle-icon" />
                </a-button>
              </a-col>
            </a-row>
          </a-card>

          <a-card class="general-card">
            <div class="pro-toolbar">
              <h2 class="pro-menu-title">{{ flowTitle }}</h2>
              <div class="pro-toolbar-right">
                <a-button @click="downloadTemplate">下载模板</a-button>
                <a-button type="primary" @click="openCreate">
                  <template #icon><icon-plus /></template>新增方案
                </a-button>
                <a-tooltip content="刷新">
                  <a-button class="pro-toolbar-icon-btn" @click="onRefreshTable">
                    <template #icon><icon-refresh /></template>
                  </a-button>
                </a-tooltip>
              </div>
            </div>
            <a-table
              :columns="columns"
              :data="data"
              :loading="loading"
              :bordered="false"
              :pagination="false"
              :scroll="{ x: 1320 }"
              row-key="id"
              @row-click="onSelect"
            >
              <template #objects="{ record }">
                <span>{{ (record.applicableObjects || [])[0] || '—' }}</span>
              </template>
              <template #condition="{ record }">
                <span>{{ record.condition || '—' }}</span>
              </template>
              <template #source="{ record }">
                <a-tag :color="sourceTag(record).color" size="small">{{ sourceTag(record).label }}</a-tag>
              </template>
              <template #period="{ record }">
                <span class="ifs-period">{{ durationStepText(record) }}</span>
              </template>
              <template #scale="{ record }">
                <span class="ifs-num">{{ scaleText(record) }}</span>
              </template>
              <template #operations="{ record }">
                <a-space class="pro-table-ops" :size="4">
                  <a-button type="text" size="small" @click.stop="openDetail(record)"><template #icon><icon-eye /></template>查看</a-button>
                  <a-button type="text" size="small" @click.stop="openEdit(record)"><template #icon><icon-edit /></template>编辑</a-button>
                  <a-popconfirm :content="'删除后不可恢复，确认删除该' + flowTitle + '？'" position="left" @ok="onDelete(record)">
                    <a-button type="text" status="danger" size="small" @click.stop><template #icon><icon-delete /></template>删除</a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </a-table>
            <div class="pro-table-footer">
              <a-pagination
                v-model:current="pagination.current"
                :total="pagination.total"
                :page-size="pagination.pageSize"
                show-total
                show-page-size
                @change="onPageChange"
                @page-size-change="onPageSizeChange"
              />
            </div>
          </a-card>

          <a-drawer
            v-if="detailVisible && selected"
            :visible="true"
            :width="isMobile ? '100%' : 820"
            :title="flowTitle"
            unmount-on-close
            @cancel="closeDetail"
          >
            <div class="ifs-detail-body ifs-page">
              <div class="ifs-detail-header">
                <div class="ifs-detail-heading">
                  <h3 class="ifs-detail-title">{{ selected.name }}</h3>
                  <div class="ifs-detail-tags">
                    <a-tag size="small" :color="sourceTag(selected).color">{{ sourceTag(selected).label }}</a-tag>
                    <span class="ifs-detail-version">{{ selected.code }}</span>
                  </div>
                </div>
              </div>

              <section class="ifs-section">
                <h4 class="ifs-section-title">方案信息</h4>
                <div class="ifs-field-grid">
                  <div class="ifs-field">
                    <div class="ifs-field-label">适用水库</div>
                    <div class="ifs-field-value">{{ (selected.applicableObjects || [])[0] || '—' }}</div>
                  </div>
                  <div class="ifs-field">
                    <div class="ifs-field-label">控运时段</div>
                    <div class="ifs-field-value">{{ selected.condition || '—' }}</div>
                  </div>
                  <div class="ifs-field">
                    <div class="ifs-field-label">来源类型</div>
                    <div class="ifs-field-value">{{ sourceTag(selected).label }}</div>
                  </div>
                  <div class="ifs-field">
                    <div class="ifs-field-label">过程历时</div>
                    <div class="ifs-field-value">{{ selected.durationHours }} 小时</div>
                  </div>
                  <div class="ifs-field">
                    <div class="ifs-field-label">时间步长</div>
                    <div class="ifs-field-value">{{ selected.stepHours }} 小时</div>
                  </div>
                  <div class="ifs-field">
                    <div class="ifs-field-label">缩放系数</div>
                    <div class="ifs-field-value">{{ scaleText(selected) }}</div>
                  </div>
                  <div class="ifs-field">
                    <div class="ifs-field-label">数据点数</div>
                    <div class="ifs-field-value">{{ selected.points.length }} 点</div>
                  </div>
                  <div class="ifs-field">
                    <div class="ifs-field-label">原始总{{ flowNoun }}水量</div>
                    <div class="ifs-field-value">{{ formatNumber(selectedTotals.total) }} 万m³</div>
                  </div>
                  <div class="ifs-field">
                    <div class="ifs-field-label">缩放后总{{ flowNoun }}水量</div>
                    <div class="ifs-field-value">{{ formatNumber(selectedTotals.scaled) }} 万m³</div>
                  </div>
                  <div class="ifs-field">
                    <div class="ifs-field-label">更新时间</div>
                    <div class="ifs-field-value">{{ selected.updatedAt }}</div>
                  </div>
                  <div class="ifs-field ifs-field--full">
                    <div class="ifs-field-label">来源说明</div>
                    <div class="ifs-field-value">{{ selected.sourceDesc || '—' }}</div>
                  </div>
                </div>
              </section>

              <section class="ifs-section">
                <h4 class="ifs-section-title">{{ flowNoun }}流量过程线</h4>
                <svg class="ifs-chart" :viewBox="'0 0 ' + chart.width + ' ' + chart.height" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="flowNoun + '流量过程线'">
                  <defs>
                    <linearGradient :id="flowGradId" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" class="ifs-stop-start" />
                      <stop offset="100%" class="ifs-stop-end" />
                    </linearGradient>
                  </defs>
                  <g class="ifs-chart-grid">
                    <line
                      v-for="(tick, i) in chart.yTicks"
                      :key="'gy' + i"
                      :x1="chart.pad.l"
                      :x2="chart.width - chart.pad.r"
                      :y1="tick.y"
                      :y2="tick.y"
                    />
                  </g>
                  <g class="ifs-chart-axis">
                    <text
                      v-for="(tick, i) in chart.yTicks"
                      :key="'ty' + i"
                      :x="chart.pad.l - 10"
                      :y="tick.y + 4"
                      text-anchor="end"
                    >{{ tick.label }}</text>
                    <text
                      v-for="(tick, i) in chart.xTicks"
                      :key="'tx' + i"
                      :x="tick.x"
                      :y="chart.height - chart.pad.b + 20"
                      text-anchor="middle"
                    >{{ tick.label }}</text>
                  </g>
                  <path v-if="chart.hasData" class="ifs-chart-area" :d="chart.areaPath" :fill="'url(#' + flowGradId + ')'" />
                  <path v-if="chart.hasData" class="ifs-chart-line" :d="chart.linePath" />
                  <path v-if="chart.hasScaled" class="ifs-chart-line is-scaled" :d="chart.scaledPath" />
                  <circle
                    v-for="(dot, i) in chart.dots"
                    :key="'dot' + i"
                    class="ifs-chart-dot"
                    :cx="dot.x"
                    :cy="dot.y"
                    r="2.8"
                  >
                    <title>{{ dot.label }}</title>
                  </circle>
                </svg>
                <div class="ifs-chart-foot">
                  <span class="ifs-chart-legend"><span class="ifs-chart-legend-dot"></span>原始{{ flowNoun }}流量（m³/s）</span>
                  <span v-if="chart.hasScaled" class="ifs-chart-legend"><span class="ifs-chart-legend-dot is-scaled"></span>缩放后{{ flowNoun }}流量（m³/s）</span>
                  <span class="ifs-chart-hint">纵轴：流量 m³/s；横轴：相对时刻（h）</span>
                </div>
              </section>

              <section class="ifs-section">
                <h4 class="ifs-section-title">数据点</h4>
                <a-table
                  :columns="detailPointColumns"
                  :data="detailPoints"
                  :bordered="false"
                  :pagination="false"
                  row-key="key"
                  size="small"
                />
              </section>
            </div>
            <template #footer>
              <a-button @click="closeDetail">关闭</a-button>
              <a-button type="primary" @click="openEdit(selected)">编辑</a-button>
            </template>
          </a-drawer>

          <a-drawer
            v-if="editorVisible"
            :visible="true"
            :width="isMobile ? '100%' : 860"
            :title="(editorMode === 'create' ? '新增' : '编辑') + flowTitle"
            unmount-on-close
            @cancel="closeEditor"
          >
            <a-form :model="editor" layout="vertical" class="ifs-page">
              <a-row :gutter="16">
                <a-col :xs="24" :sm="12">
                  <a-form-item label="方案编号">
                    <a-input :model-value="editor.code" disabled />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :sm="12">
                  <a-form-item label="方案名称" required asterisk-position="end">
                    <a-input v-model="editor.name" allow-clear />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :sm="12">
                  <a-form-item label="适用水库" required asterisk-position="end">
                    <a-select v-model="editor.applicableObject" :options="objectOptions" placeholder="请选择一个水库" allow-clear />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :sm="12">
                  <a-form-item label="控运时段" required asterisk-position="end">
                    <a-select v-model="editor.conditionKey" :options="conditionOptions" placeholder="关联控运计划中的控运时段" allow-clear />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :sm="8">
                  <a-form-item label="来源类型" required asterisk-position="end">
                    <a-select v-model="editor.source" :options="sourceOptions" />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :sm="8">
                  <a-form-item label="过程历时" required asterisk-position="end">
                    <div style="display:flex;gap:8px;width:100%;">
                      <a-select
                        v-model="editor.durationPreset"
                        :options="durationPresetOptions"
                        style="flex:1;min-width:104px;"
                        @change="onDurationPresetChange"
                      />
                      <a-input-number
                        v-if="editor.durationPreset === 'custom'"
                        v-model="editor.durationHours"
                        :min="1"
                        :max="240"
                        :precision="0"
                        style="width:108px;"
                        placeholder="小时"
                        @change="onDurationHoursChange"
                      >
                        <template #suffix>h</template>
                      </a-input-number>
                    </div>
                  </a-form-item>
                </a-col>
                <a-col :xs="12" :sm="4">
                  <a-form-item label="时间步长">
                    <a-select v-model="editor.stepHours" :options="stepOptions" />
                  </a-form-item>
                </a-col>
                <a-col :xs="12" :sm="4">
                  <a-form-item label="缩放系数" required asterisk-position="end">
                    <a-input-number v-model="editor.scaleFactor" :min="0.01" :step="0.05" :precision="2" class="pro-field-block" />
                  </a-form-item>
                </a-col>
                <a-col :span="24">
                  <a-form-item label="来源说明">
                    <a-input v-model="editor.sourceDesc" placeholder="可选填写实测历史场次、设计频率或计算说明" allow-clear />
                  </a-form-item>
                </a-col>
              </a-row>

              <div class="ifs-editor-toolbar">
                <a-space wrap>
                  <a-button type="outline" @click="generateByDurationStep">按历时步长生成</a-button>
                  <a-button @click="downloadTemplate">下载模板</a-button>
                  <a-button type="primary" @click="pickFlowFile">上传过程</a-button>
                  <a-button @click="addPoint"><template #icon><icon-plus /></template>新增数据点</a-button>
                </a-space>
                <input ref="flowFile" type="file" accept=".csv,.txt" hidden @change="onFlowFile" />
                <span v-if="editor.points.length" class="ifs-editor-file">{{ editor.fileName || '已载入' }} · {{ editor.points.length }} 个时段</span>
              </div>

              <a-table
                :columns="editorPointColumns"
                :data="editor.points"
                :bordered="false"
                :pagination="false"
                :scroll="{ x: 560, y: 280 }"
                row-key="_rowKey"
                size="small"
              >
                <template #pointTime="{ record }">
                  <a-input-number v-model="record.offsetHours" :min="0" :precision="1" size="small" class="ifs-point-input">
                    <template #suffix>h</template>
                  </a-input-number>
                </template>
                <template #pointFlow="{ record }">
                  <a-input-number v-model="record.flow" :min="0" :precision="2" size="small" class="ifs-point-input" />
                </template>
                <template #pointScaled="{ record }">
                  <span class="ifs-num">{{ scaledFlow(record.flow) }}</span>
                </template>
                <template #pointOps="{ record, rowIndex }">
                  <a-button type="text" status="danger" size="small" @click="removePoint(rowIndex)"><template #icon><icon-delete /></template></a-button>
                </template>
              </a-table>

              <div class="ifs-editor-totals">
                <span>原始总{{ flowNoun }}水量：<strong>{{ formatNumber(editorTotals.total) }}</strong> 万m³</span>
                <span>缩放后总{{ flowNoun }}水量：<strong>{{ formatNumber(editorTotals.scaled) }}</strong> 万m³</span>
              </div>
            </a-form>
            <template #footer>
              <a-button @click="closeEditor">取消</a-button>
              <a-button type="primary" :loading="saving" @click="onSave">保存</a-button>
            </template>
          </a-drawer>
        </div>
      `,
    }
  }

  window.InflowSchemesPage = createFlowSchemesPage('inflow')
  window.OutflowSchemesPage = createFlowSchemesPage('outflow')

  // 独立页保留；并入「预报计算参数」后由宿主页挂载组件，避免二次 mount。
  if (/inflow-schemes\.html/i.test(location.pathname || location.href)) {
    mountProPage({
      pageKey: 'preparation/inflow',
      title: '入库流量方案',
      breadcrumb: true,
      pageComponent: window.InflowSchemesPage,
    })
  }
})()
