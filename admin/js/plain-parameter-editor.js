;(function () {
  const data = window.PlainParameterData
  const sections = { water: 'waterLevels', tide: 'tideBoundaries', districts: 'districts' }
  const lanes = [
    { key: 'actual', label: '实测原值', color: '#087f76' },
    { key: 'forecast', label: '预报原值', color: '#165dff', dash: [5, 3] },
    { key: 'corrected', label: '人工修正值', color: '#c05a0b' },
  ]
  const display = value => value == null || value === '' ? '—' : value
  const flow = value => value == null ? '—' : Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 6, useGrouping: false })
  const clone = value => JSON.parse(JSON.stringify(value))
  const laneValue = (row, lane) => data.number(row?.[lane])

  function tideRows(row) {
    const points = new Map()
    lanes.forEach(({ key }) => data.list(row?.[key]).forEach(point => {
      const time = data.formatTime(data.time(point?.time))
      if (!time) return
      if (!points.has(time)) points.set(time, { time })
      points.get(time)[key] = data.number(point.value)
    }))
    return [...points.values()].sort((a, b) => a.time.localeCompare(b.time))
  }

  function tidePlotOptions(rows, width) {
    const children = lanes.flatMap(lane => {
      const points = rows
        .filter(row => laneValue(row, lane.key) !== null)
        .map(row => ({ time: row.time, timestamp: data.time(row.time), level: laneValue(row, lane.key) }))
        .filter(row => Number.isFinite(row.timestamp))
      if (!points.length) return []
      return [{
        type: points.length > 1 ? 'line' : 'point', data: points,
        encode: { x: 'timestamp', y: 'level' },
        style: { stroke: lane.color, fill: lane.color, lineWidth: 2, lineDash: lane.dash },
        tooltip: { title: 'time', items: [{ channel: 'y', name: lane.label + '（m）' }] },
      }]
    })
    return {
      type: 'view', theme: 'classic', width, height: 245, padding: 'auto', animate: false, children,
      scale: { x: { type: 'linear', tickCount: width < 430 ? 3 : 6 }, y: { nice: true, zero: false } },
      axis: {
        x: { title: false, labelAutoHide: true, labelAutoRotate: false, labelFormatter: value => data.formatTime(Number(value)).slice(5, 16) },
        y: { title: '水位（m）' },
      },
    }
  }

  const TidePlot = {
    props: { rows: { type: Array, required: true } },
    data: () => ({ lanes, chartFailed: false }),
    computed: {
      hasPoints() { return this.rows.some(row => lanes.some(lane => laneValue(row, lane.key) !== null)) },
    },
    mounted() {
      this.observer = new ResizeObserver(() => this.schedule())
      this.observer.observe(this.$refs.plot)
      this.schedule()
    },
    beforeUnmount() {
      this.observer.disconnect()
      cancelAnimationFrame(this.frame)
      this.ending = true
      if (!this.rendering) this.chart?.destroy()
    },
    watch: { rows() { this.schedule() } },
    methods: {
      schedule() {
        if (this.frame || this.ending) return
        this.frame = requestAnimationFrame(() => { this.frame = 0; this.draw() })
      },
      async draw() {
        if (this.rendering) { this.redraw = true; return }
        const host = this.$refs.plot
        const width = host?.clientWidth
        if (!width || !this.hasPoints) return
        const options = tidePlotOptions(this.rows, width)
        if (!options.children.length) return
        this.rendering = true
        this.chart?.destroy()
        try {
          this.chart = new window.G2.Chart({ container: host, width, height: options.height })
          this.chart.options(options)
          await this.chart.render()
          this.chartFailed = false
        } catch {
          this.chartFailed = true
        } finally {
          this.rendering = false
          if (this.ending) this.chart?.destroy()
          else if (this.redraw) { this.redraw = false; this.schedule() }
        }
      },
    },
    template: `
      <div v-if="hasPoints" class="ppe-legend" aria-label="图例">
        <span v-for="lane in lanes" :key="lane.key"><i :style="{borderColor:lane.color,borderTopStyle:lane.dash?'dashed':'solid'}"></i>{{ lane.label }}</span>
      </div>
      <div v-show="hasPoints && !chartFailed" ref="plot" role="img" aria-label="潮位过程图，北京时间" class="ppe-tide-chart"></div>
      <a-empty v-if="!hasPoints" description="暂无潮位过程" />
      <p v-else-if="chartFailed" class="ppe-status" role="status">图表不可用，请查看逐时表。</p>
    `,
  }

  window.PlainParameterEditor = {
    name: 'PlainParameterEditor',
    components: { TidePlot },
    props: {
      modelValue: { type: Object, default: data.defaults },
      range: { type: Object, default: null },
      section: { type: String, default: '' },
      mode: { type: String, default: '' },
      readOnly: { type: Boolean, default: false },
    },
    emits: ['update:modelValue'],
    data: () => ({
      tideKey: '', tideForm: null, editTideRows: [], nextRow: 0, tidePreview: null, tideErrors: [],
      pasteOpen: false, pasteLane: 'forecast', pasteText: '', uniform: null, districtPreview: null,
      adoptionLabels: data.adoptionLabels, correctionLabels: data.correctionLabels, lanes,
    }),
    computed: {
      activeSection() { return this.section || (Object.hasOwn(sections, this.mode) ? this.mode : 'all') },
      locked() { return this.readOnly || this.mode === 'readonly' },
      waterRows() { return data.list(this.modelValue?.waterLevels) },
      tideStations() { return data.list(this.modelValue?.tideBoundaries) },
      districts() { return data.list(this.modelValue?.districts) },
      selectedTide() { return this.tideStations.find(row => row.key === this.tideKey) || this.tideStations[0] },
      chartRows() { return tideRows(this.tidePreview || this.selectedTide) },
      totals() { return data.districtTotals(this.districts) },
      previewTotals() { return data.districtTotals(this.districtPreview) },
      validUniform() { const value = data.number(this.uniform); return value !== null && value >= 0 },
      canGenerate() { return !!this.range && !!data.hourlyTimes(this.range).length },
    },
    watch: {
      selectedTide(next, previous) {
        if (this.tideForm && next !== previous) this.cancelTide()
      },
      range: { deep: true, handler() { this.invalidateTidePreview() } },
      activeSection() { this.cancelTide(); this.districtPreview = null },
      locked(locked) { if (locked) { this.cancelTide(); this.districtPreview = null } },
      districts() { this.districtPreview = null },
    },
    methods: {
      display, flow,
      localDateTime(value) { return String(value || '').replace(' ', 'T') },
      replace(group, rows) {
        if (!this.locked) this.$emit('update:modelValue', { ...this.modelValue, [group]: rows })
      },
      patchWater(key, value) {
        const level = data.number(value)
        this.replace('waterLevels', this.waterRows.map(row =>
          row.key === key ? { ...row, level, sourceType: level === null ? null : 'manual' } : row))
      },
      startTideEdit() {
        if (!this.selectedTide || this.locked) return
        this.tideForm = clone(this.selectedTide)
        this.editTideRows = tideRows(this.selectedTide).map(row => ({ ...row, id: ++this.nextRow }))
      },
      cancelTide() {
        this.tideForm = null
        this.editTideRows = []
        this.pasteText = ''
        this.pasteOpen = false
        this.invalidateTidePreview()
      },
      invalidateTidePreview() { this.tidePreview = null; this.tideErrors = [] },
      addTime() {
        this.editTideRows.push({ id: ++this.nextRow, time: '', actual: null, forecast: null, corrected: null })
        this.invalidateTidePreview()
      },
      removeTime(index) {
        this.editTideRows.splice(index, 1)
        this.invalidateTidePreview()
      },
      generateTimes() {
        const existing = new Set(this.editTideRows.map(row => data.time(row.time)))
        const rows = data.hourlyTimes(this.range).filter(time => !existing.has(data.time(time)))
        this.editTideRows = [...this.editTideRows, ...rows.map(time => ({ id: ++this.nextRow, time }))]
          .sort((a, b) => String(a.time).localeCompare(String(b.time)))
        this.invalidateTidePreview()
      },
      pastePoints() {
        if (!this.pasteText.trim()) return
        this.invalidateTidePreview()
        const parsed = [], seen = new Set()
        for (const [index, line] of this.pasteText.trim().split(/\r?\n/).entries()) {
          const columns = line.trim().split(/[,，\t]+/)
          const time = data.time(columns[0]), value = data.number(columns[1])
          if (columns.length !== 2 || !Number.isFinite(time) || value === null || seen.has(time)) {
            this.tideErrors = ['第 ' + (index + 1) + ' 行时间、数值无效或时间重复']
            return
          }
          seen.add(time)
          parsed.push({ time, value })
        }
        for (const { time, value } of parsed) {
          const row = this.editTideRows.find(item => data.time(item.time) === time)
          if (row) row[this.pasteLane] = value
          else this.editTideRows.push({ id: ++this.nextRow, time: data.formatTime(time), [this.pasteLane]: value })
        }
        this.editTideRows.sort((a, b) => String(a.time).localeCompare(String(b.time)))
        this.pasteText = ''
        this.pasteOpen = false
      },
      makeTideCandidate() {
        const seen = new Set()
        const rows = []
        for (const [index, row] of this.editTideRows.entries()) {
          const ms = data.time(row.time)
          if (!Number.isFinite(ms) || seen.has(ms)) {
            this.tideErrors.push('第 ' + (index + 1) + ' 行时间无效或重复')
            continue
          }
          seen.add(ms)
          rows.push({ ...row, ms })
        }
        rows.sort((a, b) => a.ms - b.ms)
        const candidate = { ...this.tideForm }
        if (!candidate.correctionMode) candidate.correctionAmount = null
        lanes.forEach(({ key }) => {
          candidate[key] = rows.filter(row => laneValue(row, key) !== null)
            .map(row => ({ time: data.formatTime(row.ms), value: laneValue(row, key) }))
        })
        if (candidate.actual.length && !String(candidate.actualSource ?? '').trim()) candidate.actualSource = '人工录入'
        if (candidate.forecast.length && !String(candidate.forecastSource ?? '').trim()) candidate.forecastSource = '人工录入'
        candidate.adoptedSeries = data.adoptionPoints(candidate).map(point => ({ ...point }))
        return candidate
      },
      previewTide() {
        if (!this.tideForm || this.locked) return
        this.invalidateTidePreview()
        const candidate = this.makeTideCandidate()
        this.tideErrors.push(...data.tideDraftIssues(candidate, this.range))
        if (!this.tideErrors.length) this.tidePreview = candidate
      },
      saveTide() {
        if (!this.tidePreview || !this.tideForm || this.locked) return
        if (JSON.stringify(this.tidePreview) !== JSON.stringify(this.selectedTide)) {
          const adopted = { ...this.tidePreview, savedAt: new Date().toISOString() }
          this.replace('tideBoundaries', this.tideStations.map(row => row.key === adopted.key ? adopted : row))
        }
        this.cancelTide()
      },
      patchDistrict(key, field, value) {
        this.districtPreview = null
        this.replace('districts', this.districts.map(row => {
          if (row.key !== key) return row
          const next = { ...row, [field]: data.number(value) }
          return { ...next, adoptedFlow: data.districtAdopted(next) }
        }))
      },
      previewDistrictFactor() {
        this.districtPreview = data.withDistrictFactor(this.districts, this.uniform)
      },
      applyDistrictPreview() {
        if (!this.districtPreview || this.locked) return
        this.replace('districts', this.districtPreview)
        this.districtPreview = null
      },
      districtAdopted: data.districtAdopted,
    },
    template: `
      <div class="ppe">
        <section v-if="activeSection === 'water' || activeSection === 'all'" class="ppe-section">
          <div class="ppe-section-head"><h4>河网起报水位（m）</h4><span class="ppe-meta" v-if="waterRows.length">{{ waterRows[0].datum }}</span></div>
          <a-empty v-if="!waterRows.length" description="未保存河网起报水位" />
          <div v-else class="ppe-water-grid">
            <label v-for="row in waterRows" :key="row.key" class="ppe-water-row">
              <span>{{ row.name }}<small v-if="row.sourceRow" class="ppe-row-meta">{{ row.sourceRow }}</small></span>
              <b v-if="locked">{{ display(row.level) }}</b>
              <a-input-number v-else :model-value="row.level" model-event="input" :step="0.001" size="small"
                :aria-label="[row.name, row.sourceRow, '起报水位（m）'].filter(Boolean).join(' ')" @update:model-value="patchWater(row.key, $event)" />
            </label>
          </div>
        </section>

        <section v-if="activeSection === 'tide' || activeSection === 'all'" class="ppe-section">
          <div class="ppe-section-head"><h4>潮位边界</h4><span class="ppe-meta" v-if="selectedTide">{{ selectedTide.datum }}</span></div>
          <a-empty v-if="!selectedTide" description="未保存潮位边界" />
          <template v-else>
            <div class="ppe-toolbar">
              <a-select :model-value="selectedTide.key" :options="tideStations.map(row=>({label: row.name, value: row.key}))"
                :disabled="!!tideForm" class="ppe-station-select" aria-label="潮位站" @update:model-value="tideKey = $event" />
              <a-tag v-if="selectedTide.savedAt" color="green">已保存 · {{ adoptionLabels[selectedTide.adoption] }}</a-tag>
              <a-tag v-else color="orange">未保存采用过程</a-tag>
              <a-button v-if="!locked && !tideForm" type="outline" @click="startTideEdit">编辑潮位</a-button>
            </div>
            <div v-if="!tideForm && (selectedTide.actualSource || selectedTide.forecastSource || selectedTide.correctionMode)" class="ppe-toolbar ppe-meta">
              <span v-if="selectedTide.actualSource">实测来源：{{ selectedTide.actualSource }}</span>
              <span v-if="selectedTide.forecastSource">预报来源：{{ selectedTide.forecastSource }}</span>
              <span v-if="selectedTide.correctionMode">{{ correctionLabels[selectedTide.correctionMode] }}（{{ display(selectedTide.correctionAmount) }} m，待对接）</span>
            </div>
            <template v-if="!tideForm">
              <tide-plot :rows="chartRows" />
              <div v-if="chartRows.length" class="ppe-table-wrap" tabindex="0" aria-label="潮位逐时表">
                <table class="ppe-table ppe-tide-table">
                  <thead><tr><th scope="col">时间（北京时间）</th><th v-for="lane in lanes" :key="lane.key" scope="col">{{ lane.label }}（m）</th></tr></thead>
                  <tbody><tr v-for="row in chartRows" :key="row.time"><td>{{ row.time }}</td><td v-for="lane in lanes" :key="lane.key">{{ display(row[lane.key]) }}</td></tr></tbody>
                </table>
              </div>
            </template>
            <a-modal :visible="!!tideForm" :title="selectedTide.name + ' · 潮位边界'" class="ppe-tide-dialog" width="min(1100px, calc(100vw - 24px))" :footer="false" :mask-closable="false" @cancel="cancelTide">
              <template v-if="tideForm">
              <div class="ppe-tide-workspace">
              <div class="ppe-tide-plot"><tide-plot :rows="chartRows" /></div>
              <div class="ppe-tide-edit">
              <div class="ppe-tide-fields">
                <label><span>采用过程</span><a-select v-model="tideForm.adoption" aria-label="采用过程" @update:model-value="invalidateTidePreview">
                  <a-option v-for="(label, value) in adoptionLabels" :key="value" :value="value">{{ label }}</a-option>
                </a-select></label>
                <label><span>自动修正（待模型对接）</span><a-select v-model="tideForm.correctionMode" aria-label="自动修正方式" @update:model-value="invalidateTidePreview">
                  <a-option value="">不配置</a-option>
                  <a-option v-for="(label, value) in correctionLabels" :key="value" :value="value">{{ label }}</a-option>
                </a-select></label>
                <label v-if="tideForm.correctionMode"><span>待对接修正量（m）</span><a-input-number v-model="tideForm.correctionAmount"
                  aria-label="待对接修正量（m）" model-event="input" @update:model-value="invalidateTidePreview" /></label>
                <label><span>实测来源</span><a-input v-model="tideForm.actualSource" aria-label="实测来源" @update:model-value="invalidateTidePreview" placeholder="资料标识或测站时次" /></label>
                <label><span>预报来源</span><a-input v-model="tideForm.forecastSource" aria-label="预报来源" @update:model-value="invalidateTidePreview" placeholder="资料标识或预报时次" /></label>
              </div>
              <p v-if="range" class="ppe-meta">计算时段：{{ range.start }} 至 {{ range.end }}（北京时间）</p>
              <div class="ppe-toolbar">
                <a-button :disabled="!canGenerate" @click="generateTimes">生成逐时时点</a-button>
                <a-button @click="addTime">添加时刻</a-button>
                <a-button @click="pasteOpen = !pasteOpen">批量粘贴</a-button>
              </div>
              <div v-if="pasteOpen" class="ppe-paste">
                <a-select v-model="pasteLane" aria-label="粘贴潮位序列">
                  <a-option v-for="lane in lanes" :key="lane.key" :value="lane.key">{{ lane.label }}</a-option>
                </a-select>
                <textarea v-model="pasteText" class="arco-textarea" rows="3" aria-label="每行时间和水位，逗号或制表符分隔" placeholder="每行：YYYY-MM-DD HH:mm,水位（m）"></textarea>
                <a-button :disabled="!pasteText.trim()" @click="pastePoints">应用到编辑表</a-button>
              </div>
              <div v-if="tideErrors.length" class="ppe-error" role="alert">
                <div v-for="(error, i) in tideErrors.slice(0, 6)" :key="i">{{ error }}</div>
                <span v-if="tideErrors.length > 6">另有 {{ tideErrors.length - 6 }} 项待修正</span>
              </div>
            <div class="ppe-table-wrap" tabindex="0" aria-label="潮位逐时表">
              <table class="ppe-table ppe-tide-table">
                <thead><tr><th scope="col">时间（北京时间）</th><th v-for="lane in lanes" :key="lane.key" scope="col">{{ lane.label }}（m）</th><th scope="col">操作</th></tr></thead>
                <tbody>
                  <tr v-for="(row, index) in editTideRows" :key="row.id">
                    <td><input type="datetime-local" step="1" class="arco-input ppe-time" data-field="tide-time" :aria-label="'第 ' + (index + 1) + ' 行潮位时间'"
                      :value="localDateTime(row.time)" @input="row.time = $event.target.value; invalidateTidePreview()"></td>
                    <td v-for="lane in lanes" :key="lane.key"><a-input-number v-model="row[lane.key]" :data-field="'tide-' + lane.key"
                      :aria-label="'第 ' + (index + 1) + ' 行' + lane.label" model-event="input" :step="0.001" size="small" @update:model-value="invalidateTidePreview" /></td>
                    <td><a-button size="mini" type="text" status="danger" :aria-label="'移除第 ' + (index + 1) + ' 行'" @click="removeTime(index)">移除</a-button></td>
                  </tr>
                  <tr v-if="!editTideRows.length"><td colspan="5" class="ppe-empty-cell">暂无录入时点</td></tr>
                </tbody>
              </table>
            </div>
              </div>
              </div>
            <div class="ppe-toolbar ppe-actions">
              <a-button @click="cancelTide">取消编辑</a-button>
              <a-button type="outline" @click="previewTide">确认预览</a-button>
              <a-button type="primary" :disabled="!tidePreview" @click="saveTide">保存潮位</a-button>
              <span v-if="tidePreview" class="ppe-meta" role="status">采用过程预览 · {{ tidePreview.adoptedSeries.length }} 个时点，尚未保存</span>
            </div>
              </template>
            </a-modal>
          </template>
        </section>

        <section v-if="activeSection === 'districts' || activeSection === 'all'" class="ppe-section">
          <div class="ppe-section-head"><h4>片区来水</h4></div>
          <a-empty v-if="!districts.length" description="未保存片区来水" />
          <template v-else>
            <dl class="ppe-totals">
              <div><dt>实时总量（m³/s）</dt><dd>{{ flow(totals.observed) }} <small v-if="totals.observed === null">{{ totals.observedCount }}/{{ totals.count }} 片区有资料</small></dd></div>
              <div><dt>采用总量（m³/s）</dt><dd>{{ flow(totals.adopted) }} <small v-if="totals.adopted === null">{{ totals.adoptedCount }}/{{ totals.count }} 片区已填写</small></dd></div>
            </dl>
            <div v-if="!locked" class="ppe-toolbar">
              <label class="ppe-factor-label">统一系数<a-input-number v-model="uniform" data-field="uniform-factor" aria-label="统一系数"
                model-event="input" :step="0.1" @update:model-value="districtPreview = null" /></label>
              <a-button :disabled="!validUniform" @click="previewDistrictFactor">预览批量系数</a-button>
            </div>
            <div v-if="districtPreview" class="ppe-preview">
              <div class="ppe-toolbar"><strong>行系数变更预览</strong><span>采用总量：{{ flow(totals.adopted) }} → {{ flow(previewTotals.adopted) }} m³/s</span></div>
              <ul><li v-for="(row, index) in districtPreview" :key="row.key">{{ row.name }}：{{ display(districts[index].factor) }} → {{ row.factor }}</li></ul>
              <div class="ppe-toolbar ppe-actions">
                <a-button @click="districtPreview = null">取消预览</a-button>
                <a-button type="primary" @click="applyDistrictPreview">确认应用</a-button>
              </div>
            </div>
            <div class="ppe-table-wrap" tabindex="0" aria-label="片区流量表">
              <table class="ppe-table ppe-district-table" role="table">
                <thead><tr><th scope="col">片区</th><th scope="col">实时参考（m³/s）</th><th scope="col">采用基值（m³/s）</th><th scope="col">行系数</th><th scope="col">采用量（m³/s）</th></tr></thead>
                <tbody><tr v-for="row in districts" :key="row.key" data-testid="district-row">
                  <th scope="row">{{ row.name }}</th>
                  <td data-label="实时参考"><span>{{ flow(row.observedFlow) }}</span><small v-if="row.observedAt || row.observedSource" class="ppe-row-meta">{{ [row.observedAt,row.observedSource].filter(Boolean).join(' · ') }}</small></td>
                  <td data-label="采用基值"><span v-if="locked">{{ display(row.baseFlow) }}</span><a-input-number v-else :model-value="row.baseFlow" data-field="area-base"
                    :aria-label="row.name + '采用基值'" model-event="input" :step="0.001" size="small" @update:model-value="patchDistrict(row.key, 'baseFlow', $event)" /></td>
                  <td data-label="行系数"><span v-if="locked">{{ display(row.factor) }}</span><a-input-number v-else :model-value="row.factor" data-field="area-factor"
                    :aria-label="row.name + '行系数'" model-event="input" :step="0.01" size="small" @update:model-value="patchDistrict(row.key, 'factor', $event)" /></td>
                  <td data-label="采用量">{{ flow(districtAdopted(row)) }}</td>
                </tr></tbody>
              </table>
            </div>
          </template>
        </section>
      </div>
    `,
  }
})()
