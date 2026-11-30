;(function(){
  // 水库预报成果：上层倒挂雨量柱，下层流量图与水位图透明叠加，共用时间轴。
  // 面雨量与库区雨量口径不同，成果图只读取本库过程行中的 rainfall，不用面雨量代替。
  const COLORS = { rain: '#16b8c4', level: '#f04469', inflow: '#28b75b', outflow: '#1687ff' }
  const valid = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
  const PADDING = { paddingLeft: 58, paddingRight: 58, paddingTop: 8, paddingBottom: 28 }
  const LEVEL_FIELDS = [
    { label: '死水位', key: 'deadWaterLevel' },
    { label: '汛限水位', key: 'floodLimitLevel' },
    { label: '正常蓄水位', key: 'normalPoolLevel' },
    { label: '防洪高水位', key: 'floodControlHighLevel' },
    { label: '设计洪水位', key: 'designFloodLevel' },
    { label: '校核洪水位', key: 'checkFloodLevel' },
  ]

  window.ReservoirResultPanel = {
    props: {
      rows: { type: Array, default: () => [] },
      rainfallSeries: { type: Array, default: () => [] },
      observedPoints: { type: Array, default: () => [] },
      observedRainfallSeries: { type: Array, default: () => [] },
      forecastStart: { type: String, default: '' },
      engineering: { type: String, default: '' },
      startTime: { type: String, default: '' },
      // 全过程各阶段：[{ key, label, start, end }]。传入时把各阶段拼成一条完整过程，并在图上标注阶段分界与名称。
      stages: { type: Array, default: () => [] },
    },
    data() {
      return {
        colors: COLORS,
        visible: { rain: true, level: true, inflow: true, outflow: true },
        hover: null,
        rendering: false,
        pending: false,
      }
    },
    computed: {
      points() {
        return (this.rows || []).filter((row) => row && row.time)
      },
      observedRows() {
        return (this.observedPoints || []).filter((row) => row && row.time)
      },
      hasObserved() { return this.observedRows.length > 0 },
      // 实测与预报按时间合并；重复时刻以预报成果为准，保证虚线从首个成果点开始。
      samples() {
        const seen = new Set()
        return this.points.concat(this.observedRows)
          .filter((row) => {
            const key = String(row.time)
            if (seen.has(key)) return false
            seen.add(key)
            return true
          })
          .sort((a, b) => Date.parse(String(a.time).replace(' ', 'T')) - Date.parse(String(b.time).replace(' ', 'T')))
      },
      // 小时雨量优先取调度提供的序列；缺失时退回成果点自带雨量，按点显示。
      rainSeries() {
        const forecast = (this.rainfallSeries || [])
          .filter((item) => item && item.time && valid(item.value))
          .map((item) => ({ time: String(item.time), value: Math.max(0, Number(item.value)) }))
        const base = forecast.length ? forecast : this.points.map((row) => ({ time: String(row.time), value: valid(row.rainfall) ? Math.max(0, Number(row.rainfall)) : 0 }))
        const observed = (this.observedRainfallSeries || [])
          .filter((item) => item && item.time && valid(item.value))
          .map((item) => ({ time: String(item.time), value: Math.max(0, Number(item.value)) }))
        if (!observed.length) return base
        const seen = new Set()
        return observed.concat(base)
          .filter((item) => {
            if (seen.has(item.time)) return false
            seen.add(item.time)
            return true
          })
          .sort((a, b) => Date.parse(a.time.replace(' ', 'T')) - Date.parse(b.time.replace(' ', 'T')))
      },
      xDomain() { return this.rainSeries.map((item) => item.time) },
      // 主图按小时网格线性插值，仅用于展示，不改变成果点原始数值。
      plotPoints() {
        const domain = this.xDomain
        if (!domain.length) return []
        if (!this.hasObserved && !(this.rainfallSeries || []).length) return this.points
        return domain.map((time) => {
          const row = this.interpolateAt(Date.parse(String(time).replace(' ', 'T')))
          return { time, level: row ? row.level : null, inflow: row ? row.inflow : null, outflow: row ? row.outflow : null }
        })
      },
      hasLevel() { return this.points.some((row) => valid(row.level)) },
      hasInflow() { return this.points.some((row) => valid(row.inflow)) },
      hasOutflow() { return this.points.some((row) => valid(row.outflow)) },
      showRain() { return this.visible.rain },
      showLevel() { return this.visible.level && this.hasLevel },
      showFlow() { return (this.visible.inflow && this.hasInflow) || (this.visible.outflow && this.hasOutflow) },
      maxRain() { return this.rainSeries.reduce((max, item) => Math.max(max, item.value), 0) },
      cumulativeRain() {
        let total = 0
        return this.rainSeries.map((item) => {
          total = Number((total + item.value).toFixed(1))
          return total
        })
      },
      totalRain() {
        const total = this.rainSeries.reduce((sum, item) => sum + item.value, 0)
        return Number(total.toFixed(1))
      },
      // 实测/预报分界：起报时刻在小时时间轴上的位置；无实测或分界在起点时不显示。
      boundaryLabel() { return this.forecastStart ? this.timeLabel(this.forecastStart) : '' },
      boundaryStyle() {
        if (!this.hasObserved || !this.forecastStart) return null
        const index = this.xDomain.indexOf(this.forecastStart)
        if (index <= 0) return null
        const ratio = (index + 0.5) / this.xDomain.length
        return { left: 'calc(58px + (100% - 116px) * ' + ratio + ')' }
      },
      // 阶段分界与区间标签：按时间轴上各阶段首末时刻的索引定位（band 刻度每格占 1/N）。
      // 阶段起止时间取自 range 文本（"起 ~ 止（N h）"）或 start/end 字段。
      // 分界线画在后一阶段的起点；标签置于该阶段首末格之间居中。首阶段不画分界线。
      stageMarks() {
        const domain = this.xDomain
        if (!domain.length || this.stages.length < 2) return []
        const stamps = (stage) => (String((stage && (stage.range || '')) || '').match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g) || []).concat([stage && stage.start, stage && stage.end]).filter(Boolean)
        const at = (time) => domain.findIndex((item) => Date.parse(String(item).replace(' ', 'T')) === Date.parse(String(time).replace(' ', 'T')))
        const marks = []
        this.stages.forEach((stage, index) => {
          const bounds = stamps(stage)
          const startIndex = at(bounds[0]), endIndex = at(bounds[bounds.length - 1])
          if (startIndex < 0 || endIndex < 0 || endIndex <= startIndex) return
          const left = (startIndex + 0.5) / domain.length, right = (endIndex + 0.5) / domain.length
          marks.push({
            key: stage.key || stage.label,
            label: stage.label,
            // 分界线：非首阶段在其起点画
            dividerLeft: index > 0 ? 'calc(58px + (100% - 116px) * ' + left + ')' : '',
            // 区间标签：阶段首末格之间居中
            style: { left: 'calc(58px + (100% - 116px) * ' + left + ')', width: 'calc((100% - 116px) * ' + (right - left) + ')' },
          })
        })
        return marks
      },
      stageDividers() { return this.stageMarks.filter((mark) => mark.dividerLeft) },
      currentLevel() {
        const row = this.points.find((item) => valid(item.level))
        return row ? Number(row.level).toFixed(2) : '—'
      },
      legendItems() {
        return [
          { key: 'rain', label: '降雨量', color: COLORS.rain, line: false, show: this.visible.rain },
          { key: 'level', label: '水库水位', color: COLORS.level, line: true, show: this.hasLevel && this.visible.level },
          { key: 'inflow', label: '入库流量', color: COLORS.inflow, line: true, show: this.hasInflow && this.visible.inflow },
          { key: 'outflow', label: '出库流量', color: COLORS.outflow, line: true, show: this.hasOutflow && this.visible.outflow },
        ].filter((item) => item.show)
      },
      hoverTime() {
        if (!this.hover) return ''
        return this.xDomain[this.hover.index] || ''
      },
      hoverRow() {
        if (!this.hover) return null
        return this.plotPoints[this.hover.index] || null
      },
      hoverTitle() {
        const text = this.hoverTime
        if (!text) return ''
        const full = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(text)
        if (full) return Number(full[2]) + '月' + full[3] + '日 ' + full[4] + ':' + full[5]
        const short = /^(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(text)
        if (short) return Number(short[1]) + '月' + short[2] + '日 ' + short[3] + ':' + short[4]
        return text
      },
      hoverItems() {
        if (!this.hover) return []
        const rain = this.rainSeries[this.hover.index]
        const cumulative = this.cumulativeRain[this.hover.index]
        const row = this.hoverRow
        const items = []
        if (this.visible.rain) {
          items.push({ key: 'rain', label: '降雨量', value: (rain ? rain.value : 0).toFixed(1) + ' mm' })
          items.push({ key: 'cumulative', label: '累计雨量', value: (Number.isFinite(cumulative) ? cumulative : 0).toFixed(1) + ' mm' })
        }
        if (row) {
          if (this.visible.level) items.push({ key: 'level', label: '水库水位', value: valid(row.level) ? Number(row.level).toFixed(2) + ' m' : '—' })
          if (this.visible.inflow) items.push({ key: 'inflow', label: '入库流量', value: valid(row.inflow) ? Number(row.inflow).toFixed(1) + ' m³/s' : '—' })
          if (this.visible.outflow) items.push({ key: 'outflow', label: '出库流量', value: valid(row.outflow) ? Number(row.outflow).toFixed(1) + ' m³/s' : '—' })
        }
        return items
      },
      thresholds() {
        if (!this.engineering || !window.EngineeringArchive) return []
        const record = window.EngineeringArchive.load().find((item) => item.type === 'reservoir' && item.name === this.engineering)
        if (!record) return []
        return LEVEL_FIELDS
          .filter((field) => valid(record[field.key]))
          .map((field) => ({ label: field.label, value: Number(record[field.key]).toFixed(2) }))
      },
    },
    mounted() {
      this._timer = setTimeout(() => {
        this._ready = true
        this.draw()
      }, 300)
      this._observer = new ResizeObserver(() => {
        if (this.rendering) return
        if (this._rainChart && this.$refs.rainPlot) this._rainChart.changeSize(Math.max(320, this.$refs.rainPlot.clientWidth), 150)
        if (this._flowChart && this.$refs.flowPlot) this._flowChart.changeSize(Math.max(320, this.$refs.flowPlot.clientWidth), 330)
        if (this._levelChart && this.$refs.levelPlot) this._levelChart.changeSize(Math.max(320, this.$refs.levelPlot.clientWidth), 330)
      })
      if (this.$refs.panel) this._observer.observe(this.$refs.panel)
    },
    beforeUnmount() {
      clearTimeout(this._timer)
      if (this._observer) this._observer.disconnect()
      this.destroyCharts()
    },
    watch: {
      rows: { deep: true, handler() { this.hover = null; if (this._ready) this.draw() } },
      visible: { deep: true, handler() { this.draw() } },
    },
    methods: {
      toggle(key) { this.visible[key] = !this.visible[key] },
      // 雨量与主图共用小时时间轴，按最近时刻取整列数据，避免只显示单个序列。
      onHover(event) {
        const domain = this.xDomain
        if (!domain.length) return
        const rect = event.currentTarget.getBoundingClientRect()
        const left = PADDING.paddingLeft
        const right = rect.width - PADDING.paddingRight
        const x = event.clientX - rect.left
        if (x < left || x > right) { this.hover = null; return }
        const band = (right - left) / domain.length
        const index = Math.min(domain.length - 1, Math.max(0, Math.floor((x - left) / band)))
        const y = Math.min(Math.max(event.clientY - rect.top - 16, 12), Math.max(12, rect.height - 150))
        this.hover = { index, x, y, flip: x > rect.width * 0.62 }
      },
      clearHover() { this.hover = null },
      // 主图按小时取数时对成果点线性插值，展示值与折线在该时刻的位置一致。
      interpolateAt(at) {
        const samples = this.samples
        if (!samples.length || !Number.isFinite(at)) return null
        const stamps = samples.map((row) => Date.parse(String(row.time).replace(' ', 'T')))
        if (stamps.some((value) => !Number.isFinite(value))) return null
        if (at <= stamps[0]) return samples[0]
        const last = samples.length - 1
        if (at >= stamps[last]) return samples[last]
        for (let i = 1; i <= last; i += 1) {
          if (at > stamps[i]) continue
          if (at === stamps[i]) return samples[i]
          const prev = samples[i - 1], current = samples[i]
          const ratio = (at - stamps[i - 1]) / (stamps[i] - stamps[i - 1])
          const mix = (key) => valid(prev[key]) && valid(current[key]) ? Number(prev[key]) + (Number(current[key]) - Number(prev[key])) * ratio : null
          return { time: prev.time, level: mix('level'), inflow: mix('inflow'), outflow: mix('outflow') }
        }
        return samples[last]
      },
      timeLabel(value) {
        const text = String(value || '')
        return text.length >= 16 ? text.slice(5, 16) : text
      },
      destroyCharts() {
        if (this._rainChart) { this._rainChart.destroy(); this._rainChart = null }
        if (this._flowChart) { this._flowChart.destroy(); this._flowChart = null }
        if (this._levelChart) { this._levelChart.destroy(); this._levelChart = null }
      },
      draw() {
        if (this.rendering) {
          this.pending = true
          return
        }
        this.rendering = true
        this.destroyCharts()
        const rows = this.points
        if (!rows.length) {
          this.rendering = false
          return
        }
        if (this.$refs.rainPlot) this.$refs.rainPlot.replaceChildren()
        if (this.$refs.flowPlot) this.$refs.flowPlot.replaceChildren()
        if (this.$refs.levelPlot) this.$refs.levelPlot.replaceChildren()
        const tasks = []
        if (this.showRain) tasks.push(this.drawRain())
        if (this.showFlow) tasks.push(this.drawFlow())
        if (this.showLevel) tasks.push(this.drawLevel())
        Promise.all(tasks.filter(Boolean).map((task) => task.catch(() => {}))).finally(() => {
          this.rendering = false
          if (this.pending) {
            this.pending = false
            this.$nextTick(() => this.draw())
          }
        })
      },
      mountHost(refName) {
        const el = this.$refs[refName]
        if (!el || !el.clientWidth) return null
        const host = document.createElement('div')
        host.style.width = '100%'
        host.style.height = '100%'
        el.replaceChildren(host)
        return { host, width: Math.max(320, el.clientWidth) }
      },
      drawRain() {
        const mounted = this.mountHost('rainPlot')
        if (!mounted) return null
        // 小时雨量按全部时刻铺满，零雨量按 0 显示，柱位与主图时间轴一致。
        const data = this.rainSeries.map((item) => ({ time: item.time, value: -item.value }))
        if (!data.length) return null
        const maxRain = Math.max.apply(null, data.map((item) => Math.abs(item.value)).concat([1]))
        this._rainChart = new G2.Chart(Object.assign({ container: mounted.host, width: mounted.width, height: 150 }, PADDING))
        this._rainChart.options({
          type: 'interval',
          data,
          encode: { x: 'time', y: 'value' },
          scale: { y: { domain: [-maxRain, 0] } },
          axis: { x: false, y: false },
          style: { fill: COLORS.rain },
          tooltip: false,
          animate: false,
        })
        return this._rainChart.render().catch((error) => console.error(error))
      },
      // 按起报时刻拆分实测段与预报段；实测线补到分界点，保证与预报段连续。
      splitLine(key, rows) {
        const observed = [], forecast = []
        const boundary = this.forecastStart
        rows.forEach((row) => {
          if (!valid(row[key])) return
          const item = { time: row.time, [key]: Number(row[key]) }
          if (boundary && row.time < boundary) observed.push(item)
          else forecast.push(item)
        })
        if (observed.length && boundary && observed[observed.length - 1].time !== boundary) {
          const point = rows.find((row) => row.time === boundary)
          if (point && valid(point[key])) observed.push({ time: boundary, [key]: Number(point[key]) })
        }
        return { observed, forecast }
      },
      drawFlow() {
        const mounted = this.mountHost('flowPlot')
        if (!mounted) return null
        const rows = this.plotPoints
        const children = []
        // 起报前实测段用实线，起报后预报段用虚线，序列靠颜色区分。
        const pushLine = (key, color) => {
          const parts = this.splitLine(key, rows)
          if (parts.observed.length) children.push({
            type: 'line',
            data: parts.observed,
            encode: { x: 'time', y: key },
            scale: { y: { domainMin: 0, nice: true } },
            axis: { x: false, y: false },
            style: { stroke: color, lineWidth: 2 },
            tooltip: false,
          })
          if (parts.forecast.length) children.push({
            type: 'line',
            data: parts.forecast,
            encode: { x: 'time', y: key },
            scale: { y: { domainMin: 0, nice: true } },
            axis: { x: false, y: false },
            style: { stroke: color, lineWidth: 2, lineDash: [6, 4] },
            tooltip: false,
          })
        }
        if (this.visible.inflow && this.hasInflow) pushLine('inflow', COLORS.inflow)
        if (this.visible.outflow && this.hasOutflow) pushLine('outflow', COLORS.outflow)
        if (!children.length) return null
        // 视图内多个 Mark 共用坐标系，左轴统一挂在最后一个流量序列上。
        const last = children[children.length - 1]
        const domainLength = this.xDomain.length
        const labelStep = Math.max(1, Math.ceil(domainLength / 8))
        last.axis = {
          x: {
            title: false,
            labelAutoHide: true,
            labelAutoRotate: false,
            labelFontSize: 11,
            tick: false,
            labelFilter: (value, index) => index % labelStep === 0 || index === domainLength - 1,
            labelFormatter: (value) => this.timeLabel(value),
          },
          y: { title: '流量（m³/s）', titleFontSize: 12, labelFontSize: 11 },
        }
        this._flowChart = new G2.Chart(Object.assign({ container: mounted.host, width: mounted.width, height: 330 }, PADDING))
        this._flowChart.options({ type: 'view', scale: { x: { type: 'band', padding: 0.2, domain: this.xDomain } }, children, animate: false })
        return this._flowChart.render().catch((error) => console.error(error))
      },
      drawLevel() {
        const mounted = this.mountHost('levelPlot')
        if (!mounted) return null
        const rows = this.plotPoints
        const parts = this.splitLine('level', rows)
        const children = []
        if (parts.observed.length) children.push({
          type: 'line',
          data: parts.observed,
          encode: { x: 'time', y: 'level' },
          axis: { x: false, y: false },
          style: { stroke: COLORS.level, lineWidth: 2 },
          tooltip: false,
        })
        if (parts.forecast.length) children.push({
          type: 'line',
          data: parts.forecast,
          encode: { x: 'time', y: 'level' },
          axis: { x: false, y: false },
          style: { stroke: COLORS.level, lineWidth: 2, lineDash: [6, 4] },
          tooltip: false,
        })
        if (!children.length) return null
        children[children.length - 1].axis = {
          x: false,
          y: { position: 'right', title: '水位（m）', titleFontSize: 12, labelFontSize: 11, labelFormatter: (value) => Number(value).toFixed(1) },
        }
        this._levelChart = new G2.Chart(Object.assign({ container: mounted.host, width: mounted.width, height: 330 }, PADDING))
        this._levelChart.options({
          type: 'view',
          scale: { x: { type: 'band', padding: 0.2, domain: this.xDomain }, y: { nice: true } },
          children,
          animate: false,
        })
        return this._levelChart.render().catch((error) => console.error(error))
      },
      download() {
        if (!this.points.length) return
        const header = ['时间', '降雨量(mm)', '水位(m)', '入库流量(m³/s)', '出库流量(m³/s)']
        const lines = this.points.map((row) => [
          row.time,
          valid(row.rainfall) ? row.rainfall : '',
          valid(row.level) ? row.level : '',
          valid(row.inflow) ? row.inflow : '',
          valid(row.outflow) ? row.outflow : '',
        ].join(','))
        const blob = new Blob(['\uFEFF' + [header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = (this.engineering || '水库') + '预报成果.csv'
        link.click()
        URL.revokeObjectURL(link.href)
      },
      fullscreen() {
        const panel = this.$refs.panel
        if (!panel) return
        if (document.fullscreenElement) document.exitFullscreen()
        else if (panel.requestFullscreen) panel.requestFullscreen()
      },
    },
    template: `
      <div class="rftd-result-panel" ref="panel">
        <div class="rftd-result-meta">
          <span>当前水位 <strong>{{ currentLevel }}</strong> m</span>
          <span>累计雨量 <strong>{{ totalRain.toFixed(1) }}</strong> mm</span>
          <span v-if="startTime">起报时间 {{ startTime }}</span>
        </div>
        <div class="rftd-result-head">
          <div class="rftd-result-title">降雨－水位－出入库图</div>
          <div class="rftd-series-toggles">
            <button type="button" class="rftd-series-toggle" :class="{ 'is-active': visible.rain }" :style="{ '--dot': colors.rain }" @click="toggle('rain')"><i></i>降雨量</button>
            <button type="button" class="rftd-series-toggle" :class="{ 'is-active': visible.level }" :style="{ '--dot': colors.level }" @click="toggle('level')"><i></i>水库水位</button>
            <button type="button" class="rftd-series-toggle" :class="{ 'is-active': visible.inflow }" :style="{ '--dot': colors.inflow }" @click="toggle('inflow')"><i></i>入库流量</button>
            <button type="button" class="rftd-series-toggle" :class="{ 'is-active': visible.outflow }" :style="{ '--dot': colors.outflow }" @click="toggle('outflow')"><i></i>出库流量</button>
          </div>
          <a-space class="rftd-result-actions">
            <a-button size="small" @click="download">下载</a-button>
            <a-button size="small" @click="fullscreen">全屏</a-button>
          </a-space>
        </div>
        <div class="rftd-plot-stack" @mousemove="onHover" @mouseleave="clearHover">
          <div v-show="showRain" class="rftd-rain-wrap">
            <span class="rftd-rain-unit">雨量（mm）0～{{ maxRain.toFixed(1) }}</span>
            <div class="rftd-rain-plot" ref="rainPlot" role="img" aria-label="逐时降雨量柱状图，单位毫米"></div>
          </div>
          <div class="rftd-main-wrap">
            <div class="rftd-main-plot" ref="flowPlot" role="img" aria-label="入库与出库流量过程图"></div>
            <div class="rftd-level-plot" ref="levelPlot" role="img" aria-label="水库水位过程图"></div>
          </div>
          <div v-for="mark in stageMarks" :key="mark.key" class="rftd-stage-band" :style="mark.style">
            <span>{{ mark.label }}</span>
          </div>
          <div v-for="mark in stageDividers" :key="'divider-' + mark.key" class="rftd-stage-divider" :style="{ left: mark.dividerLeft }"></div>
          <div v-if="boundaryStyle" class="rftd-forecast-start" :style="boundaryStyle">
            <span>起报 {{ boundaryLabel }}</span>
          </div>
          <div v-if="hover" class="rftd-hover-tip" :class="{ 'is-left': hover.flip }" :style="{ left: hover.x + 'px', top: hover.y + 'px' }">
            <div class="rftd-hover-time">{{ hoverTitle }}</div>
            <div v-for="item in hoverItems" :key="item.key" class="rftd-hover-row"><span>{{ item.label }}</span><b>{{ item.value }}</b></div>
          </div>
        </div>
        <div class="rftd-result-legend">
          <span v-for="item in legendItems" :key="item.key"><i :style="{ background: item.color, height: item.line ? '3px' : '10px', width: item.line ? '16px' : '10px' }"></i>{{ item.label }}</span>
        </div>
        <div v-if="thresholds.length" class="rftd-levels">
          <span v-for="item in thresholds" :key="item.label">{{ item.label }}：<b>{{ item.value }}</b> m</span>
        </div>
      </div>
    `,
  }
})()
