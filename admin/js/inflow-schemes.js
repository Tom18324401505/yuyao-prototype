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

  function makePoints(date, startHour, values, stepHours) {
    const step = Number(stepHours || 1)
    return values.map((value, index) => ({
      time: date + ' ' + pad(startHour + index * step) + ':00',
      flow: value,
    }))
  }

  function emptyForm() {
    return { object: '', source: '', keyword: '' }
  }

  // 适用对象仅保留单一水库；兼容旧数据中的多选 / reservoir 字段。
  function objectListOf(record) {
    if (Array.isArray(record.applicableObjects)) {
      return record.applicableObjects.filter((name) => name && name !== '全部').slice(0, 1)
    }
    return record.reservoir ? [record.reservoir] : []
  }

  function normalizeInflow(record) {
    const objects = objectListOf(record)
    const conditionKey = String(record.conditionKey || '')
    const next = Object.assign({}, record, {
      applicableObjects: objects,
      conditionKey: conditionKey,
      condition: record.condition || conditionNameOf(conditionKey),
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
      source: 'measured',
      sourceDesc: '',
      timeRange: [],
      stepHours: 1,
      scaleFactor: 1,
      points: [],
      fileName: '',
    }
  }

  function parseFlowSeries(text) {
    const points = []
    String(text || '').split(/\r?\n/).forEach((line) => {
      if (!line.trim()) return
      const cells = line.split(/[,，\t]/).map((cell) => cell.trim())
      if (/^(时间|time)$/i.test(cells[0])) return
      points.push({ time: cells[0] || '', flow: flowOrNull(cells[1]) })
    })
    return points
  }

  function flowOrNull(value) {
    if (value === null || value === undefined || value === '') return null
    const flow = Number(value)
    return Number.isFinite(flow) ? flow : null
  }

  function stampNow() {
    const now = new Date()
    return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes())
  }

  function toDateTimeText(value) {
    if (!value) return ''
    if (typeof value === 'string') return value
    if (typeof value.format === 'function') return value.format('YYYY-MM-DD HH:mm')
    if (value instanceof Date) {
      return value.getFullYear() + '-' + pad(value.getMonth() + 1) + '-' + pad(value.getDate()) + ' ' + pad(value.getHours()) + ':' + pad(value.getMinutes())
    }
    return String(value)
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
    return (points || []).map((point, index) => ({
      time: point.time,
      flow: flowOrNull(point.flow),
      _rowKey: point._rowKey || 'pt-' + index + '-' + Date.now(),
    }))
  }

  function cleanPoints(points) {
    return (points || []).map((point) => ({ time: point.time, flow: flowOrNull(point.flow) }))
  }

  function sortPoints(points) {
    return points.slice().sort((a, b) => String(a.time).localeCompare(String(b.time)))
  }

  function volumeOf(points, stepHours) {
    if (!(points || []).length || points.some(point => flowOrNull(point.flow) === null || Number(point.flow) < 0)) return null
    const sum = (points || []).reduce((total, point) => total + Number(point.flow || 0), 0)
    return sum * Number(stepHours || 1) * 3600 / 10000
  }

  function formatNumber(value, digits) {
    return flowOrNull(value) === null ? '—' : Number(value).toFixed(digits === undefined ? 2 : digits)
  }

  function formatTimeRange(start, end) {
    if (!start && !end) return '—'
    return (start || '—') + ' ~ ' + (end || '—')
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
        stepOptions: [1, 2, 3, 6, 12, 24].map((value) => ({ label: value + ' 小时', value: value })),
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
          { title: '控运时段', dataIndex: 'condition', width: 180, slotName: 'condition', ellipsis: true, tooltip: true },
          { title: '来源类型', dataIndex: 'source', width: 110, slotName: 'source' },
          { title: '时间范围', dataIndex: 'timeStart', width: 280, slotName: 'period' },
          { title: '缩放系数', dataIndex: 'scaleFactor', width: 100, align: 'right', slotName: 'scale' },
          { title: '更新时间', dataIndex: 'updatedAt', width: 150 },
          { title: '操作', dataIndex: 'operations', width: 190, fixed: 'right', slotName: 'operations' },
        ],
        detailPointColumns: [
          { title: '序号', dataIndex: 'seq', width: 70 },
          { title: '时间', dataIndex: 'time', width: 180 },
          { title: '原始流量（m³/s）', dataIndex: 'flow', width: 150, align: 'right' },
          { title: '缩放后流量（m³/s）', dataIndex: 'scaledFlow', width: 170, align: 'right' },
        ],
        editorPointColumns: [
          { title: '时间', dataIndex: 'time', width: 190, slotName: 'pointTime' },
          { title: '原始流量（m³/s）', dataIndex: 'flow', width: 150, slotName: 'pointFlow' },
          { title: '缩放后', dataIndex: 'scaledFlow', width: 110, slotName: 'pointScaled' },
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
      detailPoints() {
        if (!this.selected) return []
        const scale = Number(this.selected.scaleFactor || 1)
        return this.selected.points.map((point, index) => ({
          key: index + 1,
          seq: index + 1,
          time: point.time,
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

        const rows = scheme.points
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
        const xAt = (index) => (rows.length <= 1 ? pad.l : pad.l + (index / (rows.length - 1)) * plotW)
        const yAt = (value) => pad.t + ((max - value) / (max - min)) * plotH

        const yTicks = []
        for (let i = 0; i <= 4; i++) {
          const value = max - ((max - min) / 4) * i
          yTicks.push({ y: pad.t + (plotH / 4) * i, label: Number(value).toFixed(0) })
        }

        const tickStep = Math.max(1, Math.ceil((rows.length - 1) / 5))
        const xTicks = []
        for (let i = 0; i < rows.length; i += tickStep) {
          xTicks.push({ x: xAt(i), label: String(rows[i].time).slice(11) })
        }
        if (xTicks.length && xTicks[xTicks.length - 1].label !== String(rows[rows.length - 1].time).slice(11)) {
          xTicks.push({ x: xAt(rows.length - 1), label: String(rows[rows.length - 1].time).slice(11) })
        }

        const dots = rows.map((row, index) => ({ x: xAt(index), y: yAt(Number(row.flow || 0)), label: row.time + '　' + row.flow + ' m³/s' }))
        const scaledDots = rows.map((row, index) => ({ x: xAt(index), y: yAt(Number(row.flow || 0) * scale), label: row.time + '　缩放后 ' + formatNumber(Number(row.flow || 0) * scale, 2) + ' m³/s' }))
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
        this.editorMode = 'edit'
        this.editor = {
          id: record.id,
          code: record.code,
          name: record.name,
          applicableObject: objects[0] || '',
          conditionKey: record.conditionKey || '',
          source: record.source,
          sourceDesc: record.sourceDesc,
          timeRange: record.timeStart && record.timeEnd ? [record.timeStart, record.timeEnd] : [],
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
        const csv = '时间,流量m3/s\n2026-09-12 08:00,18\n2026-09-12 09:00,24\n2026-09-12 10:00,32\n'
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
          if (!this.editor.timeRange.length) {
            this.editor.timeRange = [points[0].time, points[points.length - 1].time]
          }
          if (points.length > 1) {
            const diff = (new Date(String(points[1].time).replace(' ', 'T')) - new Date(String(points[0].time).replace(' ', 'T'))) / 3600000
            if (diff > 0 && this.stepOptions.some((option) => option.value === diff)) this.editor.stepHours = diff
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
        let time = this.editor.timeRange && this.editor.timeRange[0] ? String(this.editor.timeRange[0]) : stampNow()
        if (points.length) {
          const last = new Date(String(points[points.length - 1].time).replace(' ', 'T'))
          if (!isNaN(last.getTime())) {
            last.setHours(last.getHours() + step)
            time = last.getFullYear() + '-' + pad(last.getMonth() + 1) + '-' + pad(last.getDate()) + ' ' + pad(last.getHours()) + ':' + pad(last.getMinutes())
          }
        }
        points.push({ time: time, flow: 0, _rowKey: 'pt-' + Date.now() })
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
        if (!editor.points.length) {
          ArcoVue.Message.warning('请上传或新增' + this.flowNoun + '流量过程')
          return
        }
        if (editor.points.some(point => flowOrNull(point.flow) === null || Number(point.flow) < 0 || !Number.isFinite(Date.parse(String(point.time).replace(' ','T'))))) {
          ArcoVue.Message.warning('过程存在缺值、负流量或无效时间，请补齐后保存；缺失不能按0处理')
          return
        }
        if (!(Number(editor.scaleFactor) > 0)) {
          ArcoVue.Message.warning('缩放系数必须大于 0')
          return
        }
        if (editor.timeRange.length === 2 && String(editor.timeRange[0]) >= String(editor.timeRange[1])) {
          ArcoVue.Message.warning('时间范围结束时间必须晚于开始时间')
          return
        }
        this.saving = true
        const points = sortPoints(cleanPoints(editor.points))
        const timeStart = editor.timeRange.length === 2 ? toDateTimeText(editor.timeRange[0]) : points[0].time
        const timeEnd = editor.timeRange.length === 2 ? toDateTimeText(editor.timeRange[1]) : points[points.length - 1].time
        const payload = {
          name: editor.name,
          applicableObjects: [String(editor.applicableObject).trim()],
          conditionKey: editor.conditionKey,
          condition: conditionNameOf(editor.conditionKey),
          source: editor.source,
          sourceDesc: editor.sourceDesc || editor.fileName,
          timeStart: timeStart,
          timeEnd: timeEnd,
          stepHours: Number(editor.stepHours || 1),
          scaleFactor: Number(editor.scaleFactor || 1),
          points: points,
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
        return this.sourceMap[record.source] || this.sourceMap.measured
      },
      timeRangeText(record) {
        return formatTimeRange(record.timeStart, record.timeEnd)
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
            :scroll="{ x: 1460 }"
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
              <span class="ifs-period">{{ timeRangeText(record) }}</span>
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
                  <div class="ifs-field-label">时间范围</div>
                  <div class="ifs-field-value">{{ timeRangeText(selected) }}</div>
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
                  <div class="ifs-field-value">{{ selected.sourceDesc }}</div>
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
                <span class="ifs-chart-hint">纵轴：流量 m³/s；横轴：时刻（HH:mm）</span>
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
              <a-col :xs="24" :sm="12">
                <a-form-item label="来源类型" required asterisk-position="end">
                  <a-select v-model="editor.source" :options="sourceOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="时间范围" required asterisk-position="end">
                  <a-range-picker v-model="editor.timeRange" show-time format="YYYY-MM-DD HH:mm" class="pro-field-block" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="6">
                <a-form-item label="时间步长">
                  <a-select v-model="editor.stepHours" :options="stepOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="6">
                <a-form-item label="缩放系数" required asterisk-position="end">
                  <a-input-number v-model="editor.scaleFactor" :min="0.01" :step="0.05" :precision="2" class="pro-field-block" />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item label="来源说明">
                  <a-input v-model="editor.sourceDesc" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>

            <div class="ifs-editor-toolbar">
              <a-space>
                <a-button @click="downloadTemplate">下载模板</a-button>
                <a-button type="primary" @click="pickFlowFile">上传过程</a-button>
                <a-button @click="addPoint"><template #icon><icon-plus /></template>新增数据点</a-button>
              </a-space>
              <input ref="flowFile" type="file" accept=".csv,.txt" hidden @change="onFlowFile" />
              <span v-if="editor.points.length" class="ifs-editor-file">{{ editor.fileName || '已载入' }} · {{ editor.points.length }} 个时刻</span>
            </div>

            <a-table
              :columns="editorPointColumns"
              :data="editor.points"
              :bordered="false"
              :pagination="false"
              :scroll="{ x: 640, y: 280 }"
              row-key="_rowKey"
              size="small"
            >
              <template #pointTime="{ record }">
                <a-input v-model="record.time" size="small" placeholder="YYYY-MM-DD HH:mm" />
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
