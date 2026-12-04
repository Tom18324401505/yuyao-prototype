/* 区域降雨数据集页面的共用部分：台账选站、区域集合、站点过程录入、结果展示与过程柱图。
 * 设计暴雨、历史暴雨（及历史洪水的可选降雨资料）共用；计算与口径统一走 RainfallDataset。 */
;(function () {
  const D = () => window.RainfallDataset
  const clone = value => JSON.parse(JSON.stringify(value))
  const TYPES = ['行政区划', '河区', '库区']
  function catalog() {
    const data = window.SpatialArchive.data
    const adminId = r => 'admin:' + (r.key === 'city' ? r.code : r.key)
    const rows = window.SpatialArchive.administrativeRegions().map(r => {
      const parent = window.SpatialArchive.administrativeParent(r)
      return { id: adminId(r), code: r.code, name: r.name, type: TYPES[0], ...(parent ? { parentId: adminId(parent) } : {}) }
    })
    data.riverZones.forEach(r => rows.push({ id: 'river:' + r.key, code: r.code, name: r.name, type: TYPES[1] }))
    window.EngineeringArchive.load().filter(r => r.type === 'reservoir' && r.enabled !== false).forEach(r => rows.push({ id: 'reservoir:' + r.id, code: r.code, name: r.name, type: TYPES[2] }))
    // 双溪口水库参与预报但没有工程档案：沿用调度预案的示例工程标识，区域标识稳定，并可在参数预设中维护。
    if (!rows.some(r => r.name === '双溪口水库')) rows.push({ id: 'reservoir:x-sxk-reservoir', code: '—', name: '双溪口水库', type: TYPES[2] })
    return rows
  }
  function adminTree(regions, keyword = '') {
    return window.SpatialArchive.administrativeTree({ keyword, keyOf: r => 'admin:' + (r.key === 'city' ? r.code : r.key) })
  }
  function stations() {
    return window.MonitoringPrepStore.loadStations([]).filter(r => (r.devices || []).some(d => d.type === 'rain'))
  }
  function matches(row, region) {
    // 旧数据只有区域名称：仅在名称能对应目录时继承，不将干流/片区冒充河区档案。
    // 预置代表站可能仍使用工程档案接入前的示例标识，按区域名称衔接到当前目录。
    if (row.regionId && row.regionId === region.id) return true
    return row.region === region.name && (!row.regionId || !!row.preset)
  }
  // 区域在参数预设中的代表站与权重；未配置时为空，不补示例站点。
  function defaults(region) {
    return region ? window.RainfallStationUtils.loadMappings().filter(r => matches(r, region)).map(r => ({ code: r.code, name: r.name, weight: Number(r.weight) })) : []
  }
  function validateWeights(list) {
    if (!list.length) throw Error('请至少添加一个雨量站')
    const codes = new Set()
    for (const s of list) {
      if (!s.code || codes.has(s.code)) throw Error('雨量站编码为空或重复')
      codes.add(s.code)
      if (s.weight === null || s.weight === '' || !Number.isFinite(Number(s.weight)) || s.weight < 0 || s.weight > 100) throw Error('权重须为 0–100 的数值')
    }
    if (Math.abs(list.reduce((sum, s) => sum + Number(s.weight), 0) - 100) > 0.000001) throw Error('权重合计应为 100%')
  }
  function stamp(ms) {
    const d = new Date(ms), pad = n => String(n).padStart(2, '0')
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
  }
  // 相对时段取起点时刻，真实时间取「月-日 时:分」。
  function axisLabel(time) {
    const text = String(time || '')
    return text.indexOf('—') > -1 ? text.split('—')[0] : text.slice(5, 16)
  }
  function downloadCsv(name, header, rows) {
    const csv = [header.join(',')].concat(rows.map(r => r.join(','))).join('\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    URL.revokeObjectURL(url)
  }
  // 时段标签比较前统一规范化：连接符统一为「—」，真实时间里的空格保留（日期与时间之间）。
  function normalizeLabel(text) {
    return String(text || '').trim().replace(/[–~]/g, '—').replace(/\s+/g, ' ')
  }
  // 多站过程 CSV：表头为「时段＋站点编码」，逐行核对时段；缺列、缺行、缺测不能按零处理。
  function parseStationCsv(text, input, editor) {
    const lines = String(text).replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(r => r.split(/[,，\t]/).map(v => v.trim()))
    if (lines.length < 2) throw Error('文件需要表头与过程数据')
    const header = lines.shift()
    const columns = input.map(s => {
      const found = header.map((h, i) => h === s.code || h === s.name ? i : -1).filter(i => i > 0)
      if (found.length !== 1) throw Error(s.name + '列缺失或重复，请使用模板站点编码')
      return found[0]
    })
    if (lines.length !== editor.times.length) throw Error('过程行数（' + lines.length + '）与时段数（' + editor.times.length + '）不一致，缺时段不能按零处理')
    const seen = new Set()
    return lines.map((cells, i) => {
      const label = normalizeLabel(cells[0])
      if (seen.has(label)) throw Error('存在重复时段')
      seen.add(label)
      if (label !== normalizeLabel(editor.times[i])) throw Error('第 ' + (i + 1) + ' 行时段与当前时段不一致，请使用当前模板')
      return columns.map(c => {
        if (!D().valid(cells[c])) throw Error('第 ' + (i + 1) + ' 行存在缺测或负值，缺测不能按零处理')
        return Number(cells[c])
      })
    })
  }
  // 面雨量过程 CSV（设计条件生成的雨型时间分布）：表头为「时段＋面雨量(mm)」。
  function parseAmountCsv(text, editor) {
    const lines = String(text).replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(r => r.split(/[,，\t]/).map(v => v.trim()))
    if (lines.length < 2) throw Error('文件需要表头与过程数据')
    lines.shift()
    if (lines.length !== editor.times.length) throw Error('过程行数（' + lines.length + '）与时段数（' + editor.times.length + '）不一致')
    return lines.map((cells, i) => {
      if (normalizeLabel(cells[0]) !== normalizeLabel(editor.times[i])) throw Error('第 ' + (i + 1) + ' 行时段与当前时段不一致，请使用当前模板')
      if (!D().valid(cells[1])) throw Error('第 ' + (i + 1) + ' 行面雨量缺测或为负')
      return Number(cells[1])
    })
  }

  const StationPicker = {
    props: { visible: Boolean, excluded: { type: Array, default: () => [] } },
    emits: ['update:visible', 'select'],
    data: () => ({ keyword: '', picked: [], rows: stations(), columns: [{title:'站点名称',dataIndex:'name'}, {title:'站点编码',dataIndex:'code'}, {title:'行政归属',dataIndex:'town'}] }),
    computed: { filtered() { return this.rows.filter(s => !this.excluded.includes(s.code) && (s.name + s.code).includes(this.keyword.trim())) } },
    watch: { visible(v) { if (v) { this.rows = stations(); this.picked = []; this.keyword = '' } } },
    methods: { confirm() { this.$emit('select', this.rows.filter(s => this.picked.includes(s.code))); this.$emit('update:visible', false) } },
    template: `<a-modal :visible="visible" title="选择雨量站" :width="720" @cancel="$emit('update:visible', false)" @ok="confirm">
      <a-input-search v-model="keyword" placeholder="搜索站点名称或编码" allow-clear style="margin-bottom:16px" />
      <a-table :columns="columns" :data="filtered" row-key="code" :row-selection="{type:'checkbox',showCheckedAll:true}" v-model:selected-keys="picked" :pagination="{pageSize:8}" :bordered="false" />
      <div style="margin-top:12px">已选 {{picked.length}} 个雨量站</div>
    </a-modal>`,
  }

  // 过程柱图：series 为时段雨量柱，compare 为同坐标的对照过程（如调整前的原雨型）。
  const RainProcessChart = {
    props: { series: { type: Array, default: () => [] }, compare: { type: Array, default: () => [] }, times: { type: Array, default: () => [] }, cumulative: Boolean },
    computed: {
      model() {
        const width = 640, height = 240, padL = 44, padR = this.cumulative ? 48 : 12, padT = 18, padB = 34
        const innerH = height - padT - padB
        const series = this.series.map(Number), compare = this.compare.map(Number)
        const max = series.concat(compare).reduce((m, v) => (Number.isFinite(v) && v > m ? v : m), 1)
        const bw = series.length ? (width - padL - padR) / series.length : 0
        const bars = series.map((value, index) => {
          const h = (Number.isFinite(value) ? value : 0) / max * innerH
          return { index, x: +(padL + index * bw + bw * 0.18).toFixed(2), y: +(padT + innerH - h).toFixed(2), w: +Math.max(1, bw * 0.64).toFixed(2), h: +h.toFixed(2), value: Number.isFinite(value) ? value.toFixed(2) : '—' }
        })
        const ticks = [0, 0.25, 0.5, 0.75, 1].map(part => ({ y: +(padT + innerH * (1 - part)).toFixed(2), label: (max * part).toFixed(1) }))
        const stepN = Math.max(1, Math.ceil(series.length / 8))
        const labels = this.times.map((time, index) => ({ x: +(padL + index * bw + bw / 2).toFixed(2), text: axisLabel(time) })).filter((item, index) => index % stepN === 0)
        const points = compare.map((value, index) => [+(padL + index * bw + bw / 2).toFixed(2), +(padT + innerH - (Number.isFinite(value) ? value : 0) / max * innerH).toFixed(2)])
        const peak = series.reduce((best, value, index) => (Number.isFinite(value) && value > best.value ? { value, index } : best), { value: 0, index: -1 })
        let running = 0
        const cumulative = this.cumulative ? series.map((value) => { running += Number.isFinite(value) ? value : 0; return running }) : []
        const cumulativeMax = cumulative.reduce((m, value) => value > m ? value : m, 1)
        const cumulativeTicks = this.cumulative ? [0, 0.5, 1].map(part => ({ y: +(padT + innerH * (1 - part)).toFixed(2), label: (cumulativeMax * part).toFixed(1) })) : []
        const cumulativePoints = cumulative.map((value, index) => [+(padL + index * bw + bw / 2).toFixed(2), +(padT + innerH - value / cumulativeMax * innerH).toFixed(2)])
        return { w: width, h: height, padL, padR, padT, padB, bars, ticks, labels, points, peakIndex: peak.index, cumulativeTicks, cumulativePoints }
      },
    },
    template: `<svg class="ds-chart" :viewBox="'0 0 ' + model.w + ' ' + model.h" preserveAspectRatio="none" role="img" aria-label="时段降雨过程柱状图">
      <line v-for="(t, i) in model.ticks" :key="'grid' + i" class="ds-grid-line" :x1="model.padL" :x2="model.w - model.padR" :y1="t.y" :y2="t.y" />
      <text v-for="(t, i) in model.ticks" :key="'ty' + i" class="ds-axis-text" :x="model.padL - 8" :y="t.y + 4" text-anchor="end">{{ t.label }}</text>
      <text class="ds-axis-text" :x="model.padL - 8" :y="model.padT - 6" text-anchor="end">mm</text>
      <text v-for="(t, i) in model.cumulativeTicks" :key="'cy' + i" class="ds-axis-text" :x="model.w - model.padR + 8" :y="t.y + 4">{{ t.label }}</text>
      <polyline v-if="model.points.length > 1" class="ds-compare-line" :points="model.points.map(p => p.join(',')).join(' ')" />
      <polyline v-if="model.cumulativePoints.length > 1" class="ds-cum-line" :points="model.cumulativePoints.map(p => p.join(',')).join(' ')" />
      <rect v-for="(b, i) in model.bars" :key="'bar' + i" class="ds-bar" :class="{ 'is-peak': b.index === model.peakIndex }" :x="b.x" :y="b.y" :width="b.w" :height="b.h" rx="1.5">
        <title>{{ times[b.index] }}：{{ b.value }} mm</title>
      </rect>
      <line class="ds-axis-line" :x1="model.padL" :x2="model.w - model.padR" :y1="model.h - model.padB" :y2="model.h - model.padB" />
      <text v-for="(l, i) in model.labels" :key="'tx' + i" class="ds-axis-text" :x="l.x" :y="model.h - model.padB + 18" text-anchor="middle">{{ l.text }}</text>
    </svg>`,
  }

  // 单个区域的代表站及权重：从台账选站，可带入参数预设的区域配置。
  const RegionStationsModal = {
    components: { StationPicker },
    props: { region: Object, visible: Boolean },
    emits: ['update:visible', 'change'],
    data: () => ({
      pickerVisible: false,
      columns: [{ title: '雨量站编码', dataIndex: 'code', width: 150 }, { title: '雨量站名称', dataIndex: 'name', width: 150 }, { title: '权重（%）', dataIndex: 'weight', width: 140, slotName: 'weight' }, { title: '操作', dataIndex: 'ops', width: 70, slotName: 'ops' }],
    }),
    computed: { total() { return D().weightTotal(this.region && this.region.stations) } },
    methods: {
      add() { this.pickerVisible = true },
      picked(rows) {
        rows.forEach(r => { if (!this.region.stations.some(s => s.code === r.code)) this.region.stations.push({ code: r.code, name: r.name, weight: 0, _key: r.code }) })
        this.$emit('change')
      },
      remove(index) { this.region.stations.splice(index, 1); this.$emit('change') },
      reload() {
        const apply = () => { this.region.stations = defaults(this.region).map(s => ({ ...s, _key: s.code })); this.$emit('change') }
        if (!this.region.stations.length) return apply()
        ArcoVue.Modal.confirm({ title: '带入区域配置', content: '将用参数预设中本区域的代表站与权重替换当前列表。', okText: '确认', onOk: apply })
      },
    },
    template: `<a-modal :visible="visible" title="配置代表站" :width="680" :footer="false" unmount-on-close @cancel="$emit('update:visible', false)">
      <div class="ds-sub-head">
        <span class="ds-sub-title">{{ region.name }}</span>
        <a-space>
          <a-button size="small" @click="reload">带入区域配置</a-button>
          <a-button size="small" type="primary" @click="add"><template #icon><icon-plus /></template>添加雨量站</a-button>
        </a-space>
      </div>
      <a-table :columns="columns" :data="region.stations" :pagination="false" :bordered="false" row-key="_key" size="small">
        <template #weight="{ record }"><a-input-number v-model="record.weight" :min="0" :max="100" :precision="2" size="small" class="ds-cell-input" :aria-label="record.name + '权重'" /></template>
        <template #ops="{ rowIndex }"><a-button type="text" status="danger" size="small" @click="remove(rowIndex)">移除</a-button></template>
      </a-table>
      <div class="ds-spatial-total" :class="{ 'is-error': Math.abs(total - 100) > 0.000001 }">权重合计：{{ total.toFixed(2) }}%</div>
      <station-picker v-model:visible="pickerVisible" :excluded="region.stations.map(s => s.code)" @select="picked" />
    </a-modal>`,
  }

  // 区域集合、站点过程录入与结果展示；页面提供 editor（含 step / times / durations / regions / stationInput / result）
  // 并实现 rebuildIntervals()，按各自的历时或起止时间建立时段。
  const DatasetEditor = {
    components: { StationPicker, RainProcessChart, RegionStationsModal, AdministrativeSelect: window.SpatialArchive ? window.SpatialArchive.AdministrativeSelect : null },
    data() {
      return { regionCatalog: catalog(), partitionSet: D().loadPartitions(), stationRegion: null, regionStationVisible: false, addType: '库区', addId: '' }
    },
    computed: {
      addRegionOptions() { return this.regionCatalog.filter(r => r.type === this.editor.addType && !this.editor.regions.some(g => g.id === r.id)).map(r => ({ label: r.name, value: r.id })) },
      partitionOptions() { return this.partitionSet.rows.map(r => ({ label: r.name + '（' + r.code + '）', value: r.id })) },
      inputSignature() {
        const e = this.editor
        return JSON.stringify({ step: e.step, times: e.times, durations: e.durations, regions: e.regions.map(r => ({ id: r.id, stations: r.stations.map(s => [s.code, Number(s.weight)]) })), input: e.stationInput.map(s => s.series), extra: typeof this.extraSignature === 'function' ? this.extraSignature() : '' })
      },
      resultCurrent() { return !!this.editor.result && this.editor.resultSignature === this.inputSignature },
      // 结果是否可人工编辑：由页面按输入路径定义（设计条件生成可编辑）；未定义时只读。
      editableResult() { return false },
      manualDeviations() { return this.editableResult ? this.editor.regions.filter(r => r.edited && r.series.length && Math.abs(this.regionDeviation(r)) > 0.000001) : [] },
      manualMissing() { return this.editableResult ? this.editor.regions.filter(r => r.edited && r.series.some(v => !D().valid(v))) : [] },
      // 站点换算路径的累计面雨量由过程合计得到，只读。
      totalLocked() { return this.editor.inputPath !== 'DESIGN_CONDITIONS' },
      axisCurrent() { return true },
      regionColumns() { return STATION_COLUMNS },
      summaryText() {
        if (!this.editor.result || !this.resultCurrent) return ''
        const summary = D().summarize(this.editor.regions, this.editor.durations, this.partitionSet)
        return summary.available ? '场次平均累计面雨量 ' + summary.eventMeanTotal + ' mm（不重叠分区面积加权）' : '场次汇总不可用：' + summary.reason
      },
    },
    methods: {
      num(value, digits = 2) { return D().valid(value) ? Number(Number(value).toFixed(digits)) : '—' },
      weightsTotal(region) { return D().weightTotal(region.stations) },
      processTotal(values) { return D().stats(values, this.editor.durations).total },
      peakOf(region) { return D().stats(region.series, this.editor.durations) },
      peakText(region, times) {
        const stat = this.peakOf(region), axis = times || this.editor.times
        return stat.peakIndexes.length ? stat.peakIndexes.map(i => axis[i]).join('、') : '—'
      },
      confirmChange(title, content, apply) {
        if (!this.editor.result) return apply()
        ArcoVue.Modal.confirm({ title, content, okText: '确认', onOk: apply })
      },
      addEditorRegion() {
        const def = this.regionCatalog.find(r => r.id === this.editor.addId)
        if (!def) return ArcoVue.Message.warning('请选择要添加的区域')
        if (this.editor.regions.some(r => r.id === def.id)) return ArcoVue.Message.warning('该区域已在区域集合中')
        this.confirmChange('新增区域', '新增区域后需重新生成或计算各区域过程。', () => {
          const region = D().regionDef(def)
          region.stations = defaults(def).map(s => ({ ...s, _key: s.code }))
          this.editor.regions.push(region)
          this.editor.addId = ''
          this.syncStationInput()
        })
      },
      removeEditorRegion(index) {
        const region = this.editor.regions[index]
        this.confirmChange('移除区域', '将移除「' + region.name + '」及其过程，其余结果需重新生成或计算。', () => {
          this.editor.regions.splice(index, 1)
          if (this.editor.activeRegion === region.id) this.editor.activeRegion = this.editor.regions[0] ? this.editor.regions[0].id : ''
          this.syncStationInput()
        })
      },
      openRegionStations(region) { this.stationRegion = region; this.regionStationVisible = true },
      onRegionStationsChange() { this.syncStationInput() },
      // 站点过程主输入为各区域代表站的并集：新站留空待填，不再被任何区域使用的站点移除。
      syncStationInput() {
        const e = this.editor, codes = []
        e.regions.forEach(region => region.stations.forEach(s => { if (!codes.includes(s.code)) codes.push(s.code) }))
        e.stationInput = e.stationInput.filter(s => codes.includes(s.code))
        codes.forEach(code => {
          if (e.stationInput.some(s => s.code === code)) return
          const hit = e.regions.flatMap(r => r.stations).find(s => s.code === code)
          e.stationInput.push({ code, name: hit.name, series: e.times.map(() => null) })
        })
      },
      buildIntervals() {
        const apply = () => this.rebuildIntervals()
        if (!this.editor.times.length) return apply()
        ArcoVue.Modal.confirm({ title: '重新建立时段', content: '将清除已录入的过程和计算结果，按当前时间设置建立空白时段。', okText: '确认', onOk: apply })
      },
      afterIntervalsBuilt() {
        const e = this.editor
        e.stationInput.forEach(s => { s.series = e.times.map(() => null) })
        e.result = null; e.resultSignature = ''; e.processError = ''
        e.regions.forEach(r => { r.series = []; r.generated = []; r.pattern = []; r.edited = false })
      },
      downloadStationTemplate() {
        downloadCsv('多站过程模板.csv', ['时段'].concat(this.editor.stationInput.map(s => s.code)), this.editor.times.map(t => [t].concat(this.editor.stationInput.map(() => ''))))
      },
      pickStationFile() { if (this.$refs.stationFile) this.$refs.stationFile.click() },
      onStationFile(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
          try {
            const values = parseStationCsv(reader.result, this.editor.stationInput, this.editor)
            this.editor.stationInput.forEach((s, i) => { s.series = values.map(row => row[i]) })
            this.editor.seriesName = file.name; this.editor.processError = ''
            ArcoVue.Message.success('站点过程已导入，请计算面雨量')
          } catch (error) { this.editor.processError = error.message; ArcoVue.Message.warning(error.message) }
        }
        reader.readAsText(file, 'utf-8')
      },
      // 逐区域折算：任一区域缺站、权重不足或存在缺测时整体不出结果，并指明区域。
      calculateStations() {
        const e = this.editor
        try {
          if (!e.times.length) throw Error('请先建立时段')
          e.regions.forEach(region => {
            let series
            try { series = D().convert(e.durations, e.stationInput, region.stations) } catch (error) { throw Error(region.name + '：' + error.message) }
            region.series = series; region.generated = series.slice(); region.pattern = []; region.edited = false
          })
          e.result = { at: Date.now() }; e.resultSignature = this.inputSignature; e.processError = ''
          return true
        } catch (error) { e.processError = error.message; ArcoVue.Message.warning(error.message); return false }
      },
      regionRows(region) {
        const durations = this.editor.durations
        return this.editor.times.map((time, i) => {
          const value = region.series[i]
          return { time, value, intensity: D().valid(value) && durations[i] > 0 ? Number(value) / durations[i] : null, original: region.pattern.length ? region.pattern[i] : null }
        })
      },
      // 仅设计条件生成路径可人工编辑最终过程；编辑只改本次过程并标记，参数不变。
      editResultValue(region, index, value) {
        region.series[index] = value === undefined || value === null ? null : value
        region.edited = true
      },
      regionDeviation(region) {
        if (!region.series.length) return 0
        return Number((this.processTotal(region.series) - Number(this.regionTarget(region))).toFixed(6))
      },
      showDeviation(region) { const d = this.regionDeviation(region); return (d > 0 ? '+' : '') + d.toFixed(2) + ' mm' },
      regionMissing(region) { return region.series.some(v => !D().valid(v)) },
      regionTarget(region) { return this.processTotal(region.series) },
      // 以手工累计量更新各区域总量：所有区域的过程合计都成为新的目标（场次总量控制下的其余区域原先没有单独目标）；
      // 当前过程即最终结果，按新目标刷新结果签名；页面可在 onManualTotalsAccepted 中同步场次总量口径。
      acceptManualTotals() {
        this.editor.regions.forEach(r => { if (r.series.length && !r.series.some(v => !D().valid(v))) r.baseTotal = this.processTotal(r.series) })
        if (typeof this.onManualTotalsAccepted === 'function') this.onManualTotalsAccepted()
        if (this.editor.result) this.editor.resultSignature = this.inputSignature
      },
    },
  }

  const REGION_NAME = { title: '区域', dataIndex: 'name', minWidth: 170, slotName: 'name' }
  const COEF = { title: '面雨量系数', dataIndex: 'areaCoef', width: 130, slotName: 'areaCoef' }
  const INTENSITY = { title: '雨强调整系数', dataIndex: 'intensityCoef', width: 140, slotName: 'intensityCoef' }
  const TOTAL = { title: '累计面雨量 (mm)', dataIndex: 'baseTotal', width: 160, slotName: 'baseTotal' }
  const PARTITION = { title: '计算分区', dataIndex: 'partitionId', width: 230, slotName: 'partition' }
  const OPS = { title: '操作', dataIndex: 'ops', width: 80, slotName: 'ops' }
  const DESIGN_COLUMNS = [REGION_NAME, COEF, INTENSITY, TOTAL, PARTITION, OPS]
  const STATION_COLUMNS = [REGION_NAME, { title: '代表站', dataIndex: 'stations', width: 200, slotName: 'stations' }, COEF, INTENSITY, TOTAL, PARTITION, OPS]

  // 添加区域：行政区划沿用项目行政区划树，河区、库区平铺；已加入的区域不再出现。
  const REGION_ADD = `
                  <span class="ds-region-add">
                    <a-select v-model="editor.addType" :options="['行政区划','河区','库区']" size="small" class="ds-add-type" @change="editor.addId = ''" />
                    <administrative-select v-if="editor.addType === '行政区划'" v-model="editor.addId" value-mode="rainfall" size="small" placeholder="选择区域" class="ds-add-region" />
                    <a-select v-else v-model="editor.addId" :options="addRegionOptions" size="small" placeholder="选择区域" allow-clear class="ds-add-region" />
                    <a-button size="small" @click="addEditorRegion"><template #icon><icon-plus /></template>添加</a-button>
                  </span>`

  // 区域集合：区域默认参数与累计面雨量；站点换算路径另显示代表站配置入口。
  const REGION_TABLE = `
                <a-table :columns="regionColumns" :data="editor.regions" :pagination="false" :bordered="false" row-key="id" size="small" class="ds-region-table" :scroll="{ x: regionColumns.reduce((sum, c) => sum + (c.width || c.minWidth || 0), 0) }">
                  <template #name="{ record }"><span>{{ record.name }}</span><a-tag color="gray" size="small">{{ record.type }}</a-tag></template>
                  <template #stations="{ record }"><a-link @click="openRegionStations(record)">{{ record.stations.length ? record.stations.length + ' 个 · 合计 ' + weightsTotal(record).toFixed(2) + '%' : '未配置' }}</a-link></template>
                  <template #areaCoef="{ record }"><a-input-number v-model="record.areaCoef" :min="0" :step="0.01" :precision="4" size="small" class="ds-cell-input" :aria-label="record.name + '面雨量系数'" /></template>
                  <template #intensityCoef="{ record }"><a-input-number v-model="record.intensityCoef" :min="0.01" :step="0.1" :precision="2" size="small" class="ds-cell-input" :aria-label="record.name + '雨强调整系数'" /></template>
                  <template #baseTotal="{ record }">
                    <span v-if="totalLocked" class="ds-region-fixed">{{ num(regionTarget(record), 3) }}</span>
                    <a-input-number v-else v-model="record.baseTotal" :min="0" :precision="3" size="small" class="ds-cell-input" placeholder="填写累计面雨量" :aria-label="record.name + '累计面雨量'" />
                  </template>
                  <template #partition="{ record }"><a-select v-model="record.partitionId" :options="partitionOptions" allow-clear size="small" placeholder="不参与" class="ds-cell-select" :aria-label="record.name + '计算分区'" /></template>
                  <template #ops="{ rowIndex }"><a-button type="text" status="danger" size="small" @click="removeEditorRegion(rowIndex)">移除</a-button></template>
                </a-table>`

  // 站点雨量过程：建立时段、模板导入或逐格录入；主输入为各站过程，面雨量结果只读。
  const STATION_INPUT = `
                <div class="ds-sub-head">
                  <span class="ds-sub-title">站点雨量过程</span>
                  <a-space>
                    <a-button size="small" class="ds-build-intervals" @click="buildIntervals">{{ editor.times.length ? '重新建立时段' : '建立时段' }}</a-button>
                    <a-button size="small" :disabled="!editor.stationInput.length" @click="downloadStationTemplate">下载模板</a-button>
                    <a-button size="small" :disabled="!editor.times.length" @click="pickStationFile">导入过程</a-button>
                  </a-space>
                </div>
                <input ref="stationFile" type="file" accept=".csv,.txt" hidden @change="onStationFile" />
                <div v-if="editor.times.length" class="ds-process-scroll">
                  <table class="ds-input-table">
                    <thead><tr><th>时段</th><th v-for="s in editor.stationInput" :key="s.code">{{ s.name }} (mm)</th></tr></thead>
                    <tbody>
                      <tr v-for="(time, i) in editor.times" :key="time">
                        <td>{{ time }}</td>
                        <td v-for="s in editor.stationInput" :key="s.code"><a-input-number v-model="s.series[i]" :min="0" :precision="2" size="small" :aria-label="time + s.name" /></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <a-empty v-else description="请建立时段或导入过程" />
                <div class="ds-calculate">
                  <span v-if="editor.result && !resultCurrent" class="ds-dirty">输入已修改，待重新计算</span>
                  <a-button type="primary" :disabled="!editor.times.length || !axisCurrent" @click="calculateStations">计算面雨量</a-button>
                </div>
                <a-alert v-if="editor.processError" type="error" :show-icon="true">{{ editor.processError }}</a-alert>`

  // 区域降雨过程：按区域切换的柱图与时段表，附场次汇总与人工编辑偏差提示。
  const RESULT_VIEW = `
                <section v-if="editor.result" class="ds-result-preview" :class="{ 'is-stale': !resultCurrent }">
                  <div class="ds-sub-head"><span class="ds-sub-title">区域降雨过程</span><span class="ds-result-meta">{{ summaryText }}</span></div>
                  <div v-if="manualDeviations.length || manualMissing.length" class="ds-manual">
                    <icon-info-circle />
                    <span v-if="manualMissing.length">{{ manualMissing.map(r => r.name).join('、') }}存在缺测值</span>
                    <span v-if="manualDeviations.length">人工编辑后累计量与目标不一致：{{ manualDeviations.map(r => r.name + ' ' + showDeviation(r)).join('；') }}</span>
                    <a-link v-if="manualDeviations.length" @click="acceptManualTotals">以当前累计量更新总量</a-link>
                  </div>
                  <a-tabs v-model:active-key="editor.activeRegion" type="rounded" size="small" class="ds-region-tabs">
                    <a-tab-pane v-for="region in editor.regions" :key="region.id" :title="region.name + ' · ' + num(processTotal(region.series), 2) + ' mm'">
                      <div class="ds-process-grid">
                        <div class="ds-chart-wrap">
                          <rain-process-chart :series="region.series" :compare="region.pattern" :times="editor.times" />
                          <div class="ds-legend">
                            <span class="ds-legend-item"><span class="ds-legend-dot"></span>时段雨量（mm）</span>
                            <span v-if="region.pattern.length" class="ds-legend-item"><span class="ds-legend-dot is-compare"></span>原雨型过程（mm）</span>
                          </div>
                        </div>
                        <div class="ds-process-scroll ds-result-table">
                          <table class="ds-input-table">
                            <thead><tr><th>时段</th><th>时段雨量 (mm)</th><th v-if="editableResult" class="ds-intensity-col">平均雨强 (mm/h)</th><th v-if="region.pattern.length" class="ds-compare-col">原雨型 (mm)</th></tr></thead>
                            <tbody>
                              <tr v-for="(row, i) in regionRows(region)" :key="row.time">
                                <td>{{ row.time }}</td>
                                <td v-if="editableResult && resultCurrent"><a-input-number :model-value="row.value" :min="0" :precision="2" size="small" class="ds-cell-input" :aria-label="region.name + row.time + '时段雨量'" @change="v => editResultValue(region, i, v)" /></td>
                                <td v-else>{{ num(row.value) }}</td>
                                <td v-if="editableResult" class="ds-intensity-col">{{ num(row.intensity) }}</td>
                                <td v-if="region.pattern.length" class="ds-compare-col">{{ num(row.original) }}</td>
                              </tr>
                              <tr class="ds-total-row">
                                <td>合计</td><td>{{ num(processTotal(region.series), 3) }}</td><td v-if="editableResult"></td><td v-if="region.pattern.length">{{ num(processTotal(region.pattern), 3) }}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                      <div class="ds-region-metrics">
                        <span>峰值时段雨强 <strong>{{ num(peakOf(region).peakIntensity) }}</strong> mm/h<template v-if="peakOf(region).peakIntensity">（{{ peakOf(region).peakWindow }} 小时时段）</template></span>
                        <span>峰现时段 <strong>{{ peakText(region) }}</strong></span>
                      </div>
                    </a-tab-pane>
                  </a-tabs>
                </section>`

  // 已保存区域降雨数据集的只读展示：逐区过程、场次汇总与采用规则。历史洪水详情 / 降雨资料选择与预报采用预览共用；
  // 展示的就是已保存的最终过程，不按总量和雨型重新生成。
  const DatasetView = {
    components: { RainProcessChart },
    props: { dataset: { type: Object, required: true } },
    data() { return { region: '' } },
    computed: {
      regions() { return (this.dataset && this.dataset.regions) || [] },
      times() { return (this.dataset && this.dataset.times) || [] },
      durations() { return (this.dataset && this.dataset.durations) || [] },
      partitionRows() { return (this.dataset && this.dataset.partitionSet && this.dataset.partitionSet.rows) || [] },
      // 场次汇总只列映射到计算分区的区域；未映射的区域仅作查看对象。
      summaryRows() {
        return this.regions.filter((region) => region.partitionId && this.partitionRows.some((row) => row.id === region.partitionId)).map((region) => {
          const partition = this.partitionRows.find((row) => row.id === region.partitionId)
          return { id: region.id, partition: partition.name, code: partition.code, area: partition.area, region: region.name, total: region.total }
        })
      },
      // 数据集缺少汇总（未校核或旧数据）时按「不可用」展示，不让模板解引用空值。
      summary() { return (this.dataset && this.dataset.summary) || { available: false, reason: '数据集尚未完成校核' } },
    },
    watch: { dataset: { immediate: true, handler() { this.region = this.regions[0] ? this.regions[0].id : '' } } },
    methods: {
      num(value, digits = 2) { return D().valid(value) ? Number(Number(value).toFixed(digits)) : '—' },
      stationText(region) { return region.stations && region.stations.length ? region.stations.map((s) => s.name + ' ' + Number(s.weight).toFixed(2) + '%').join('、') : '—' },
      partitionName(id) { const hit = this.partitionRows.find((row) => row.id === id); return hit ? hit.name : '—' },
      peakText(region) { const stat = D().stats(region.series, this.durations); return stat.peakIndexes.length ? stat.peakIndexes.map((i) => this.times[i]).join('、') : '—' },
    },
    template: `<div class="ds-dataset-view">
      <div class="ds-sub-head"><span class="ds-sub-title">区域降雨过程</span><span class="ds-result-meta">{{ regions.length }} 个区域 · {{ times.length }} 个时段</span></div>
      <a-tabs v-if="regions.length" v-model:active-key="region" type="rounded" size="small" class="ds-region-tabs">
        <a-tab-pane v-for="region in regions" :key="region.id" :title="region.name + ' · ' + num(region.total, 2) + ' mm'">
          <div class="ds-process-grid">
            <div class="ds-chart-wrap">
              <rain-process-chart :series="region.series" :compare="region.pattern || []" :times="times" />
              <div class="ds-legend">
                <span class="ds-legend-item"><span class="ds-legend-dot"></span>时段雨量（mm）</span>
                <span v-if="(region.pattern || []).length" class="ds-legend-item"><span class="ds-legend-dot is-compare"></span>原雨型过程（mm）</span>
              </div>
            </div>
            <div class="ds-process-scroll ds-result-table">
              <table class="ds-input-table">
                <thead><tr><th>时段</th><th>时段雨量 (mm)</th><th class="ds-intensity-col">平均雨强 (mm/h)</th></tr></thead>
                <tbody>
                  <tr v-for="(time, i) in times" :key="time"><td>{{ time }}</td><td>{{ num(region.series[i]) }}</td><td class="ds-intensity-col">{{ num(durations[i] > 0 ? region.series[i] / durations[i] : null) }}</td></tr>
                  <tr class="ds-total-row"><td>合计</td><td>{{ num(region.total, 3) }}</td><td></td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="ds-region-metrics">
            <span>峰值时段雨强 <strong>{{ num(region.peakIntensity) }}</strong> mm/h<template v-if="region.peakIntensity">（{{ region.peakWindow }} 小时时段）</template></span>
            <span>峰现时段 <strong>{{ peakText(region) }}</strong></span>
          </div>
        </a-tab-pane>
      </a-tabs>
      <a-empty v-else description="数据集没有区域过程" />

      <div class="ds-sub-head"><span class="ds-sub-title">场次汇总</span></div>
      <a-alert v-if="!summary.available" type="warning" :closable="false">场次汇总不可用：{{ summary.reason }}</a-alert>
      <div v-else class="ds-process-scroll">
        <table class="ds-input-table">
          <thead><tr><th>计算分区</th><th>分区编码</th><th>面积（km²）</th><th>映射区域</th><th>区域累计面雨量 (mm)</th></tr></thead>
          <tbody>
            <tr v-for="row in summaryRows" :key="row.id"><td>{{ row.partition }}</td><td>{{ row.code }}</td><td>{{ row.area }}</td><td>{{ row.region }}</td><td>{{ num(row.total, 3) }}</td></tr>
            <tr class="ds-total-row"><td colspan="2">场次平均累计面雨量</td><td>{{ num(summary.totalArea, 2) }}</td><td>不重叠分区面积加权</td><td>{{ summary.eventMeanTotal }}</td></tr>
          </tbody>
        </table>
      </div>

      <div class="ds-sub-head"><span class="ds-sub-title">采用规则</span></div>
      <div class="ds-process-scroll">
        <table class="ds-input-table ds-rule-table">
          <thead><tr><th>区域</th><th>类型</th><th>代表站及权重</th><th>面雨量系数</th><th>雨强调整系数</th><th>计算分区</th></tr></thead>
          <tbody><tr v-for="region in regions" :key="region.id"><td>{{ region.name }}</td><td>{{ region.type }}</td><td class="ds-rule-stations">{{ stationText(region) }}</td><td>{{ num(region.areaCoef, 4) }}</td><td>{{ num(region.intensityCoef, 2) }}</td><td>{{ partitionName(region.partitionId) }}</td></tr></tbody>
        </table>
      </div>
    </div>`,
  }

  window.RainfallPageTools = {
    TYPES, clone, stamp, catalog, adminTree, stations, matches, defaults, validateWeights,
    parseStationCsv, parseAmountCsv, normalizeLabel, downloadCsv, axisLabel,
    StationPicker, RainProcessChart, RegionStationsModal, DatasetEditor, DatasetView, DESIGN_COLUMNS, STATION_COLUMNS, REGION_ADD, REGION_TABLE, STATION_INPUT, RESULT_VIEW,
  }
})()
