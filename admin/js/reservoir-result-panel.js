;(function(){
  // 水库预报成果：上层倒挂雨量柱，下层流量图与水位图透明叠加，共用时间轴。
  // 面雨量与库区雨量口径不同，成果图只读取本库过程行中的 rainfall，不用面雨量代替。
  const COLORS = { rain: '#16b8c4', level: '#f04469', inflow: '#28b75b', outflow: '#1687ff' }
  const valid = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
  const WIDE_PANEL_MIN = 1080
  const stamp = (value) => Date.parse(String(value || '').replace(' ', 'T'))
  const ACTIONS = ['维持现状', '预泄腾库', '拦洪蓄水', '限泄', '退水', '回蓄']
  const ACTION_HELP = {
    '维持现状': '维持当前出库控制方式与流量，持续跟踪来水、水位及下游变化；约束变化时重新研判。',
    '预泄腾库': '在预计洪水到来前，在规程与下游承泄能力允许范围内提前泄水，腾出防洪库容。',
    '拦洪蓄水': '来洪期间利用可用库容拦蓄洪量，减轻下游洪峰；达到控制水位前须调整出库。',
    '限泄': '受下游承泄能力或其他控制条件约束，将出库流量限制在允许范围内，并同时校核库水位。',
    '退水': '洪峰过后，在下游允许的条件下逐步泄放库内洪水，使水位回落至本期控制目标。',
    '回蓄': '洪水消退且防洪条件允许时，适当减少下泄、恢复蓄水至本期目标，同时满足最小下泄要求。',
  }
  const FORECAST_HOURS = 72
  const LEVEL_FIELDS = [
    { label: '死水位', key: 'deadWaterLevel' },
    { label: '汛限水位', key: 'floodLimitLevel' },
    { label: '正常蓄水位', key: 'normalPoolLevel' },
    { label: '防洪高水位', key: 'floodControlHighLevel' },
    { label: '设计洪水位', key: 'designFloodLevel' },
    { label: '校核洪水位', key: 'checkFloodLevel' },
  ]
  const fullTime = (at) => {
    const date = new Date(at), pad = (value) => String(value).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':00'
  }
  const lerp = (from, to, ratio) => {
    if (!valid(from) && !valid(to)) return null
    if (!valid(from)) return Number(to)
    if (!valid(to)) return Number(from)
    return Number(from) + (Number(to) - Number(from)) * ratio
  }
  // 按 1 小时步长补齐过程：区间内线性插值水位/流量，把稀疏雨量均分到各小时；超出原过程后按末值延展。
  const padHourly = (points, startTime, hours = FORECAST_HOURS) => {
    const sorted = (points || []).filter((row) => row && Number.isFinite(stamp(row.time))).sort((a, b) => stamp(a.time) - stamp(b.time))
    const start = stamp(startTime) || (sorted[0] && stamp(sorted[0].time))
    if (!Number.isFinite(start) || !sorted.length) return sorted
    const end = start + hours * 3600000
    const byTime = new Map(sorted.map((row) => [stamp(row.time), row]))
    const rainShare = new Map()
    for (let index = 1; index < sorted.length; index += 1) {
      const prev = stamp(sorted[index - 1].time), next = stamp(sorted[index].time)
      const span = Math.max(1, Math.round((next - prev) / 3600000))
      const total = valid(sorted[index].rainfall) ? Number(sorted[index].rainfall) : 0
      const base = Math.floor((total / span) * 10) / 10
      let used = 0
      for (let step = 1; step <= span; step += 1) {
        const at = prev + step * 3600000
        const value = step === span ? Number((total - used).toFixed(1)) : base
        used = Number((used + value).toFixed(1))
        rainShare.set(at, value)
      }
    }
    const rows = []
    for (let at = start; at <= end; at += 3600000) {
      if (byTime.has(at)) {
        const own = byTime.get(at)
        rows.push({ ...own, time: fullTime(at), rainfall: rainShare.has(at) ? rainShare.get(at) : (valid(own.rainfall) ? Number(own.rainfall) : 0) })
        continue
      }
      let before = null, after = null
      for (const row of sorted) {
        const time = stamp(row.time)
        if (time < at) before = row
        if (time > at) { after = row; break }
      }
      if (before && after) {
        const ratio = (at - stamp(before.time)) / (stamp(after.time) - stamp(before.time))
        rows.push({
          time: fullTime(at),
          level: valid(before.level) || valid(after.level) ? Number(lerp(before.level, after.level, ratio).toFixed(2)) : null,
          inflow: valid(before.inflow) || valid(after.inflow) ? Math.round(lerp(before.inflow, after.inflow, ratio)) : null,
          outflow: valid(before.outflow) || valid(after.outflow) ? Math.round(lerp(before.outflow, after.outflow, ratio)) : null,
          rainfall: rainShare.has(at) ? rainShare.get(at) : 0,
        })
      } else if (before) {
        rows.push({
          time: fullTime(at),
          level: valid(before.level) ? Number(before.level) : null,
          inflow: valid(before.inflow) ? Number(before.inflow) : null,
          outflow: valid(before.outflow) ? Number(before.outflow) : null,
          rainfall: 0,
        })
      } else if (after) {
        rows.push({
          time: fullTime(at),
          level: valid(after.level) ? Number(after.level) : null,
          inflow: valid(after.inflow) ? Number(after.inflow) : null,
          outflow: valid(after.outflow) ? Number(after.outflow) : null,
          rainfall: rainShare.has(at) ? rainShare.get(at) : 0,
        })
      }
    }
    return rows
  }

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
      adviceDrafts: { type: Object, default: () => ({}) },
      modelAdvice: { type: Object, default: () => ({}) },
      checkReports: { type: Object, default: () => ({}) },
      safetyReports: { type: Object, default: () => ({}) },
      demoCheck: Boolean,
      preferredStage: { type: String, default: '' },
      instructionByStage: { type: Object, default: () => ({}) },
      stageProcesses: { type: Object, default: () => ({}) },
      inputSnapshot: { type: Object, default: null },
    },
    emits: ['save-advice', 'select-stage', 'open-plan'],
    data() {
      return {
        colors: COLORS,
        visible: { rain: true, level: true, inflow: true, outflow: true },
        hover: null,
        rendering: false,
        pending: false,
        windowKey: '',
        adviceActions: ACTIONS,
        actionHelp: ACTION_HELP,
        adviceForm: null,
        adviceError: '',
        sideTab: 'advice',
        checkModalKey: '',
        safetyModalKey: '',
        adviceFormKey: '',
        panelWidth: 0,
        mainWidth: 0,
        detailPage: 1,
        stationPage: 1,
        tablePageSize: 15,
      }
    },
    computed: {
      isWideLayout() {
        return this.panelWidth >= WIDE_PANEL_MIN
      },
      // 按主绘图区实际宽度动态决定高度、左右留白与时间刻度密度，避免窄屏溢出和标签重叠。
      plotLayout() {
        const width = this.mainWidth
        if (width > 0 && width < 520) {
          return { rainHeight: 112, mainHeight: 256, padLeft: 44, padRight: 44, maxTicks: 4, compact: true }
        }
        if (width >= 520 && width < 720) {
          return { rainHeight: 132, mainHeight: 296, padLeft: 52, padRight: 52, maxTicks: 6, compact: false }
        }
        return { rainHeight: 148, mainHeight: 326, padLeft: 58, padRight: 58, maxTicks: 8, compact: false }
      },
      plotPadding() {
        const { padLeft, padRight } = this.plotLayout
        return { paddingLeft: padLeft, paddingRight: padRight, paddingTop: 10, paddingBottom: 28 }
      },
      mainStyle() {
        const { padLeft, padRight, rainHeight, mainHeight } = this.plotLayout
        return {
          '--rftd-pad-l': padLeft + 'px',
          '--rftd-pad-r': padRight + 'px',
          '--rftd-rain-h': rainHeight + 'px',
          '--rftd-main-h': mainHeight + 'px',
        }
      },
      // 当前库区代表站：取参数预设中与本库名称匹配的映射，无配置时不补示例站。
      stationList() {
        if (!window.RainfallStationUtils || !this.engineering) return []
        return RainfallStationUtils.loadMappings().filter((row) => row.region === this.engineering)
      },
      savedStationSeries() {
        const snapshot = this.inputSnapshot
        const adoption = snapshot && snapshot.rainfall && snapshot.rainfall.adoption
        const record = adoption && adoption.sourceRecord
        const dataset = record && ((record.rainfall && record.rainfall.dataset) || record.dataset)
        const list = (dataset && (dataset.stationInput || dataset.rawStationSeries)) || (snapshot && snapshot.stationSeries) || []
        if (!Array.isArray(list)) return []
        const times = dataset && Array.isArray(dataset.times) ? dataset.times : []
        return list.map((item) => {
          if (!item || !Array.isArray(item.series)) return item
          if (item.series.length && typeof item.series[0] === 'object') return item
          return {
            ...item,
            series: item.series.map((value, index) => ({ time: times[index], rainfall: value })),
          }
        })
      },
      points() {
        const rows = (this.rows || []).filter((row) => row && row.time)
        return padHourly(rows, this.forecastStart || this.startTime || (rows[0] && rows[0].time), FORECAST_HOURS)
      },
      adviceWindows() {
        const list = this.stages.flatMap((stage) => {
          const bounds = String(stage.range || '').match(/\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/g) || []
          const start = stamp(stage.start || bounds[0])
          const end = stamp(stage.end || bounds[1])
          const hasRange = Number.isFinite(start) && Number.isFinite(end) && start < end
          const own = this.stageProcesses[stage.key]
          const source = (own ? own.points : this.points).filter((row) => {
            const time = stamp(row.time)
            return Number.isFinite(time) && (hasRange ? time >= start && time <= end : this.stages.length === 1)
          }).sort((a, b) => stamp(a.time) - stamp(b.time))
          if (!source.length) return []
          const hours = hasRange ? Math.max(1, Math.round((end - start) / 3600000)) : Math.max(1, source.length - 1)
          const rows = padHourly(source, hasRange ? bounds[0] || source[0].time : source[0].time, hours)
          const draft = this.adviceDrafts[stage.key]
          const recommendation = this.modelAdvice[stage.key]
          const members = stage.segment && stage.segment.reservoirs || []
          const member = members.find((item) => item.name === this.engineering)
          const plansMap = (this.inputSnapshot && this.inputSnapshot.periodPlans) || {}
          const stagePlanKey = plansMap[stage.key]
            ? stage.key
            : (stage.key === 'incoming' && plansMap.flood
              ? 'flood'
              : (this.stages.length === 1 ? Object.keys(plansMap).find((k) => (plansMap[k] || []).length) : ''))
          const plan = stagePlanKey ? ((plansMap[stagePlanKey] || []).find((p) => p.name === this.engineering) || null) : null
          const check = this.checkReports[stage.key]
          const safety = this.safetyReports[stage.key] || null
          return [{ key: stage.key, label: stage.label, rows, start: rows[0].time, end: rows[rows.length - 1].time, draft, recommendation, advice: draft || recommendation, mode: member && member.mode, member, plan, check, safety }]
        })
        return list
      },
      activeWindow() {
        return this.adviceWindows.find((item) => item.key === (this.preferredStage || this.windowKey)) || this.adviceWindows[0]
      },
      checkModalWindow() {
        return this.adviceWindows.find((item) => item.key === this.checkModalKey) || null
      },
      safetyModalWindow() {
        return this.adviceWindows.find((item) => item.key === this.safetyModalKey) || null
      },
      windowHighlight() {
        const window = this.activeWindow
        if (!window) return null
        const rows = this.windowRows(window)
        return rows.length ? this.adviceRangeStyle(rows[0].time, rows[rows.length - 1].time) : null
      },
      timelineWindows() {
        return this.adviceWindows.map((item) => ({
          ...item,
          style: this.timelineRangeStyle(item.advice ? item.advice.start : item.start, item.advice ? item.advice.end : item.end),
        })).filter((item) => item.style)
      },
      // 各阶段过程拼成一张表：交界重复时刻只保留后一阶段。
      mergedDetailRows() {
        const seen = new Set()
        const rows = []
        this.adviceWindows.forEach((item) => {
          this.windowDetailRows(item).forEach((row) => {
            if (seen.has(row.time)) {
              const index = rows.findIndex((item) => item.time === row.time)
              if (index >= 0) rows[index] = row
              return
            }
            seen.add(row.time)
            rows.push(row)
          })
        })
        const rain = new Map((this.observedRainfallSeries || []).map((item) => [item.time, valid(item.value) ? Number(item.value) : 0]))
        const observed = this.observedRows.filter((row) => !seen.has(row.time)).map((row) => ({
          ...row,
          rainfall: rain.has(row.time) ? rain.get(row.time) : (valid(row.rainfall) ? Number(row.rainfall) : 0),
          cumulativeAreaRain: null,
          instruction: null,
        }))
        return observed.concat(rows)
      },
      pagedDetailRows() {
        const size = this.tablePageSize
        const page = Math.min(this.detailPage, Math.max(1, Math.ceil(this.mergedDetailRows.length / size)))
        return this.mergedDetailRows.slice((page - 1) * size, page * size)
      },
      pagedStationRows() {
        const size = this.tablePageSize
        const page = Math.min(this.stationPage, Math.max(1, Math.ceil(this.mergedStationRows.length / size)))
        return this.mergedStationRows.slice((page - 1) * size, page * size)
      },
      mergedStationRows() {
        const seen = new Set()
        const rows = []
        this.adviceWindows.forEach((item) => {
          this.windowStationRows(item).forEach((row) => {
            if (seen.has(row.key)) {
              const index = rows.findIndex((item) => item.key === row.key)
              if (index >= 0) rows[index] = row
              return
            }
            seen.add(row.key)
            rows.push(row)
          })
        })
        return rows
      },
      observedRows() {
        return (this.observedPoints || []).filter(row => row && row.time && Number.isFinite(stamp(row.time)) && (!this.forecastStart || stamp(row.time)<stamp(this.forecastStart)))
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
      forecastRainIntervals() {
        if (Object.keys(this.stageProcesses).length) return Object.values(this.stageProcesses).flatMap(item => item.rain || [])
        if (this.rainfallSeries.length) return this.rainfallSeries.map(row => ({
          time:row.time,endTime:this.fullTime(stamp(row.time)+3600000),rainfall:row.value,
        }))
        return this.points.slice(1).map((row,index) => ({
          time:this.points[index].time,endTime:row.time,rainfall:row.rainfall,
        }))
      },
      // 全程图保留实测段，统计只累计预报采用区间，缺测不折算为零。
      rainSeries() {
        const forecast = this.forecastRainIntervals.map(item => ({time:item.endTime,value:valid(item.rainfall) ? Number(item.rainfall) : null}))
        const forecastMap = new Map(forecast.map(item => [item.time,item.value]))
        const observed = (this.observedRainfallSeries || [])
          .filter(item => item && item.time && stamp(item.time)<stamp(this.forecastStart))
        const observedMap = new Map(observed.map(item=>[item.time,valid(item.value)?Number(item.value):null]))
        return this.xDomain.map(time=>({ time,value:forecastMap.has(time)?forecastMap.get(time):observedMap.has(time)?observedMap.get(time):null }))
      },
      xDomain() {
        const observedTimes = this.observedRainfallSeries.filter(row=>row && row.time && (!this.forecastStart || stamp(row.time)<stamp(this.forecastStart))).map(row=>row.time)
        const values = this.samples.map(row=>row.time).concat(this.forecastRainIntervals.flatMap(row=>[row.time,row.endTime]),observedTimes).filter(value=>Number.isFinite(stamp(value)))
        const times = [...new Set(values)].sort((a,b)=>stamp(a)-stamp(b))
        if (!times.length) return []
        const start=stamp(times[0]),end=stamp(times[times.length-1])
        if ((end-start)/3600000>10000) return times
        for(let at=start;at<=end;at+=3600000) values.push(this.fullTime(at))
        return [...new Set(values)].sort((a,b)=>stamp(a)-stamp(b))
      },
      // 主图按小时网格线性插值，仅用于展示，不改变成果点原始数值。
      plotPoints() {
        const domain = this.xDomain
        if (!domain.length) return []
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
      maxRain() { return this.rainSeries.reduce((max, item) => valid(item.value) ? Math.max(max, Number(item.value)) : max, 0) },
      cumulativeRain() {
        const start=this.points[0] && this.points[0].time
        return this.xDomain.map(time => stamp(time)>=stamp(start) ? this.rainTotalAt(this.forecastRainIntervals,start,time) : null)
      },
      totalRain() {
        return this.points.length ? this.rainTotalAt(this.forecastRainIntervals,this.points[0].time,this.points[this.points.length-1].time) : null
      },
      // 实测/预报分界：起报时刻在小时时间轴上的位置；无实测或分界在起点时不显示。
      boundaryLabel() { return this.forecastStart ? this.timeLabel(this.forecastStart) : '' },
      boundaryRatio() {
        if (!this.hasObserved || !this.forecastStart || !this.xDomain.length) return -1
        const index = this.xDomain.indexOf(this.forecastStart)
        return index <= 0 ? -1 : (index + 0.5) / this.xDomain.length
      },
      boundaryStyle() {
        if (this.boundaryRatio < 0) return null
        const { padLeft, padRight } = this.plotLayout
        const padSum = padLeft + padRight
        return { left: 'calc(' + padLeft + 'px + (100% - ' + padSum + 'px) * ' + this.boundaryRatio + ')' }
      },
      boundaryFlip() {
        return this.boundaryRatio > 0.72
      },
      // 阶段分界与区间标签：按时间轴上各阶段首末时刻的索引定位（band 刻度每格占 1/N）。
      // 阶段起止时间取自 range 文本（"起 ~ 止（N h）"）或 start/end 字段。
      // 分界线画在后一阶段的起点；标签置于顶部独立轨道内对应阶段区间居中。首阶段不画分界线。
      stageMarks() {
        const domain = this.xDomain
        if (!domain.length || this.stages.length < 2) return []
        const { padLeft, padRight } = this.plotLayout
        const padSum = padLeft + padRight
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
            dividerLeft: index > 0 ? 'calc(' + padLeft + 'px + (100% - ' + padSum + 'px) * ' + left + ')' : '',
            style: { left: 'calc(' + padLeft + 'px + (100% - ' + padSum + 'px) * ' + left + ')', width: 'calc((100% - ' + padSum + 'px) * ' + (right - left) + ')' },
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
          items.push({ key: 'rain', label: '时段雨量', value: rain && valid(rain.value) ? Number(rain.value).toFixed(1) + ' mm' : '—' })
          items.push({ key: 'cumulative', label: '全过程累计面雨量', value: valid(cumulative) ? Number(cumulative).toFixed(1) + ' mm' : '—' })
        }
        if (row) {
          if (this.visible.level) items.push({ key: 'level', label: '水库水位', value: valid(row.level) ? Number(row.level).toFixed(2) + ' m' : '—' })
          if (this.visible.inflow) items.push({ key: 'inflow', label: '入库流量', value: valid(row.inflow) ? Number(row.inflow).toFixed(1) + ' m³/s' : '—' })
          if (this.visible.outflow) items.push({ key: 'outflow', label: '出库流量', value: valid(row.outflow) ? Number(row.outflow).toFixed(1) + ' m³/s' : '—' })
        }
        return items
      },
      archiveRecord() {
        if (!this.engineering || !window.EngineeringArchive) return null
        return window.EngineeringArchive.load().find((item) => item.type === 'reservoir' && item.name === this.engineering)
      },
      thresholds() {
        if (this.demoCheck) return []
        const record = this.archiveRecord
        if (!record) return []
        return LEVEL_FIELDS
          .filter((field) => valid(record[field.key]))
          .map((field) => ({ label: field.label, value: Number(record[field.key]).toFixed(2) }))
      },
    },
    mounted() {
      this._ready = true
      this._queueResize = () => {
        clearTimeout(this._resizeTimer)
        this._resizeTimer = setTimeout(() => this.handleResize(), 40)
      }
      this._observer = new ResizeObserver(this._queueResize)
      if (this.$refs.panel) this._observer.observe(this.$refs.panel)
      if (this.$refs.main) this._observer.observe(this.$refs.main)
      addEventListener('resize', this._queueResize)
      this.handleResize()
    },
    beforeUnmount() {
      this._ready = false
      clearTimeout(this._resizeTimer)
      removeEventListener('resize', this._queueResize)
      if (this._observer) this._observer.disconnect()
      this.destroyCharts()
    },
    watch: {
      rows: { deep: true, handler() { this.hover = null; if (this._ready) this.draw() } },
      stageProcesses: { deep: true, handler() { this.hover = null; if (this._ready) this.draw() } },
      visible: { deep: true, handler() { this.draw() } },
      mergedDetailRows() { this.detailPage = 1 },
      mergedStationRows() { this.stationPage = 1 },
    },
    methods: {
      openChecks(key) {
        this.sideTab = 'advice'
        this.checkModalKey = key
      },
      toggleChecks(key) {
        this.checkModalKey = this.checkModalKey === key ? '' : key
      },
      closeCheckModal() {
        this.checkModalKey = ''
      },
      toggleSafety(key) {
        this.safetyModalKey = this.safetyModalKey === key ? '' : key
      },
      closeSafetyModal() {
        this.safetyModalKey = ''
      },
      windowRows(window) {
        if (!window) return []
        const { rows, draft } = window
        if (!draft) return rows
        return rows.filter((row) => stamp(row.time) >= stamp(draft.start) && stamp(row.time) <= stamp(draft.end))
      },
      windowDetailRows(window) {
        if (!window) return []
        const instructions = this.instructionByStage[window.key] || []
        const own = this.stageProcesses[window.key]
        const intervals = own ? own.rain : window.rows.slice(1).map((row, index) => ({
          time: window.rows[index].time, endTime: row.time, rainfall: row.rainfall,
        }))
        return this.windowRows(window).map((row) => {
          const order = instructions.find((item) => stamp(item.time) === stamp(row.time))
          return {
            ...row,
            cumulativeAreaRain: this.rainTotalAt(intervals, window.start, row.time),
            instruction: order && valid(order.value) ? Number(order.value) : null,
          }
        })
      },
      windowStationRows(stage) {
        const stations = this.stationList
        const rows = this.windowRows(stage)
        if (!stations.length || rows.length < 2) return []
        const times = rows.slice(0, -1).map((row) => row.time)
        const durations = times.map((_, index) => (stamp(rows[index + 1].time) - stamp(rows[index].time)) / 3600000)
        const saved = this.savedStationSeries
        const rain = globalThis.HydrologyDataset && globalThis.HydrologyDataset.rain
        const seriesOf = (station) => {
          const own = saved.find((item) => item.code === station.code)
          if (own && Array.isArray(own.series) && own.series.length) {
            return times.map((time) => {
              const hit = own.series.find((point) => stamp(point.time || point) === stamp(time))
              const value = hit && (hit.rainfall !== undefined ? hit.rainfall : hit.value !== undefined ? hit.value : hit)
              return valid(value) ? Number(value) : null
            })
          }
          return rain && typeof rain.intervalSeries === 'function' ? rain.intervalSeries(station.code, times, durations) : times.map(() => null)
        }
        const byStation = stations.map((station) => ({ station, values: seriesOf(station) }))
        return times.map((time, index) => {
          const item = { key: time, time }
          byStation.forEach(({ station, values }) => {
            item['s_' + station.code] = valid(values[index]) ? Number(values[index]).toFixed(1) : '—'
          })
          const areal = rows[index + 1] && rows[index + 1].rainfall
          item.areal = valid(areal) ? Number(areal).toFixed(1) : '—'
          return item
        })
      },
      planBriefText(stage) {
        const modeLabels = { level: '水位控制', flow: '流量控制', directive: '流量指令调度', rule: '规则调度' }
        const plan = stage && stage.plan
        const member = stage && stage.member
        const modeText = (plan && modeLabels[plan.mode]) || (stage && stage.mode) || (member && member.mode) || ''
        let brief = ''
        if (plan) {
          if (plan.mode === 'directive') {
            const rows = plan.directiveRows || []
            const vals = rows.map((r) => Number(r.value)).filter(Number.isFinite)
            const range = plan.orderRange || (vals.length ? (Math.min(...vals) === Math.max(...vals) ? String(Math.min(...vals)) : Math.min(...vals) + '–' + Math.max(...vals)) : '')
            const parts = []
            if (range) parts.push('指令 ' + range + ' m³/s')
            else if (rows.length) parts.push('指令过程 ' + rows.length + ' 点')
            if (valid(plan.warningLevel)) parts.push('预警水位 ' + plan.warningLevel + ' m')
            brief = parts.join(' · ')
          } else if (plan.keyParams) {
            brief = plan.keyParams
          } else if (plan.mode === 'level') {
            const parts = []
            if (valid(plan.controlLevel)) parts.push('控制水位 ' + plan.controlLevel + ' m')
            if (valid(plan.afterFloodLevel)) parts.push('洪后 ' + plan.afterFloodLevel + ' m')
            if (valid(plan.allowedMaxFlow)) parts.push('最大流量 ' + plan.allowedMaxFlow + ' m³/s')
            brief = parts.join(' / ')
          } else if (plan.mode === 'flow') {
            const parts = []
            if (valid(plan.controlFlow)) parts.push('控制流量 ' + plan.controlFlow + ' m³/s')
            if (valid(plan.afterFloodLevel)) parts.push('后期 ' + plan.afterFloodLevel + ' m')
            brief = parts.join(' / ')
          } else if (plan.mode === 'opening') {
            const rows = plan.openingRows || []
            const vals = rows.map((r) => Number(r.value)).filter(Number.isFinite)
            const range = vals.length ? (Math.min(...vals) === Math.max(...vals) ? Math.min(...vals) + ' m' : Math.min(...vals) + '–' + Math.max(...vals) + ' m') : ''
            const facility = plan.openingTarget && (plan.openingTarget.facilityName || plan.openingTarget.facilityId)
            brief = [facility, range ? '开度 ' + range : (rows.length ? '开度过程 ' + rows.length + ' 点' : ''), valid(plan.warningLevel) ? '预警水位 ' + plan.warningLevel + ' m' : ''].filter(Boolean).join(' · ')
          } else if (plan.mode === 'rule') {
            const rules = plan.ruleRows || []
            const parts = []
            if (rules.length) parts.push('规则 ' + rules.length + ' 条')
            if (valid(plan.warningFlow)) parts.push('预警流量 ' + plan.warningFlow + ' m³/s')
            brief = parts.join(' · ')
          }
        }
        if (!brief && member && member.key) brief = member.key
        return [modeText, brief].filter(Boolean).join(' · ') || '未提供'
      },
      openPlanModal(stage) {
        if (!stage) return
        this.$emit('open-plan', { name: this.engineering, stageKey: stage.key, stageLabel: stage.label })
      },
      simulatedOutflowText(stage) {
        const flows = this.windowRows(stage).filter((row) => valid(row.outflow)).map((row) => Number(row.outflow))
        if (!flows.length) return '未提供'
        const min = Math.min(...flows), max = Math.max(...flows)
        return (min === max ? this.adviceValue(min) : this.adviceValue(min) + '–' + this.adviceValue(max)) + ' m³/s'
      },
      downstreamLabel(stage) {
        const row = stage && stage.check && stage.check.rows.find((item) => item.name === '下游允许下泄')
        return row && row.status !== '待核对' ? row.status : '待核对'
      },
      fullTime(at) {
        return fullTime(at)
      },
      rainTotalAt(intervals,start,end) {
        const from=stamp(start),to=stamp(end)
        if (!intervals.length || !Number.isFinite(from) || !Number.isFinite(to) || to<from) return null
        if (to===from) return 0
        const rows=intervals.filter(row=>stamp(row.time)>=from&&stamp(row.endTime)<=to).sort((a,b)=>stamp(a.time)-stamp(b.time))
        let cursor=from,total=0
        for(const row of rows){
          const finish=stamp(row.endTime)
          if(stamp(row.time)!==cursor || finish<=cursor || !valid(row.rainfall) || Number(row.rainfall)<0)return null
          total+=Number(row.rainfall);cursor=finish
        }
        return cursor===to ? total : null
      },
      validOutflow(value) { return valid(value) },
      adviceValue(value) { return valid(value) ? Number(value).toFixed(2) : '—' },
      measureLayout() {
        const panel = this.$refs.panel
        const main = this.$refs.main
        if (panel && panel.clientWidth > 0) this.panelWidth = Math.floor(panel.clientWidth)
        if (main && main.clientWidth > 0) this.mainWidth = Math.floor(main.clientWidth)
      },
      handleResize() {
        this.measureLayout()
        this.syncSideHeight()
        this.$nextTick(() => {
          this.measureLayout()
          if (this._drawWidth === this.mainWidth && !this._needsDraw) return
          this.hover = null
          this.draw()
        })
      },
      syncSideHeight() {
        const panel = this.$refs.panel
        const main = this.$refs.main
        if (!panel) return
        if (!main || !this.isWideLayout) {
          panel.style.removeProperty('--rftd-main-height')
          return
        }
        const height = Math.ceil(main.getBoundingClientRect().height)
        if (height > 0) panel.style.setProperty('--rftd-main-height', height + 'px')
      },
      // 图内高亮：与 G2 绘图区左右留白对齐。
      adviceRangeStyle(start, end) {
        const range = this.rangeBand(start, end)
        if (!range) return null
        const { padLeft, padRight } = this.plotLayout
        const padSum = padLeft + padRight
        return {
          left: 'calc(' + padLeft + 'px + (100% - ' + padSum + 'px) * ' + range.left + ')',
          width: 'calc((100% - ' + padSum + 'px) * ' + range.width + ')',
        }
      },
      // 时间轴按钮：容器已用与绘图区相同的左右留白，这里只按比例定位。
      timelineRangeStyle(start, end) {
        const range = this.rangeBand(start, end)
        if (!range) return null
        return {
          left: (range.left * 100).toFixed(4) + '%',
          width: (range.width * 100).toFixed(4) + '%',
        }
      },
      rangeBand(start, end) {
        const startTime = stamp(start), endTime = stamp(end)
        const domain = this.xDomain
        if (!domain.length || !Number.isFinite(startTime) || !Number.isFinite(endTime)) return null
        const first = domain.findIndex((time) => stamp(time) >= startTime && stamp(time) <= endTime)
        if (first < 0) return null
        let last = first
        while (last + 1 < domain.length && stamp(domain[last + 1]) <= endTime) last += 1
        return {
          left: first / domain.length,
          width: Math.max(1, last - first + 1) / domain.length,
        }
      },
      selectAdviceWindow(key) {
        this.windowKey = key
        if (this.adviceWindows.length > 1) this.$emit('select-stage', key)
        this.adviceForm = null
        this.adviceError = ''
      },
      editAdvice(window) {
        const target = window || this.activeWindow
        if (!target) return
        const { draft, recommendation, rows, start, end, key } = target
        const base = draft || recommendation
        const hasTime = (time) => rows.some((row) => row.time === time)
        this.adviceFormKey = key
        this.adviceForm = base
          ? {
              ...base,
              start: hasTime(base.start) ? base.start : start,
              end: hasTime(base.end) ? base.end : end,
              source: 'manual',
            }
          : { start, end, action: '', target: '', condition: '', stop: '', basis: '' }
        this.adviceError = ''
      },
      saveAdvice() {
        const form = this.adviceForm
        const target = this.adviceWindows.find((item) => item.key === this.adviceFormKey) || this.activeWindow
        if (!form || !target) return
        const { rows, key } = target
        if (!form.action || !form.basis.trim()) {
          this.adviceError = '请选择建议动作并填写研判依据。'
          return
        }
        const hasTime = (time) => rows.some((row) => row.time === time)
        if (!hasTime(form.start) || !hasTime(form.end) || stamp(form.start) >= stamp(form.end)) {
          this.adviceError = '结束时间须晚于开始时间，且起止时间均须在本阶段成果内。'
          return
        }
        this.$emit('save-advice', { ...this.adviceDrafts, [key]: { ...form } })
        this.adviceForm = null
        this.adviceFormKey = ''
        this.adviceError = ''
      },
      toggle(key) { this.visible[key] = !this.visible[key] },
      // 雨量与主图共用小时时间轴，按最近时刻取整列数据，避免只显示单个序列。
      onHover(event) {
        const domain = this.xDomain
        if (!domain.length) return
        const rect = event.currentTarget.getBoundingClientRect()
        const left = this.plotLayout.padLeft
        const right = rect.width - this.plotLayout.padRight
        const x = event.clientX - rect.left
        if (x < left || x > right || right <= left) { this.hover = null; return }
        const band = (right - left) / domain.length
        const index = Math.min(domain.length - 1, Math.max(0, Math.floor((x - left) / band)))
        const y = Math.min(Math.max(event.clientY - rect.top - 16, 12), Math.max(12, rect.height - 150))
        this.hover = { index, x, y, width: rect.width }
      },
      clearHover() { this.hover = null },
      hoverPosition() {
        const { x, y, width } = this.hover
        const tipWidth = Math.min(230, width)
        const left = x + 12 + tipWidth <= width ? x + 12 : Math.max(0, x - 12 - tipWidth)
        return { left: left + 'px', top: y + 'px', width: tipWidth + 'px' }
      },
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
        if (!this._ready) return
        if (!this.$refs.main?.clientWidth) {
          this._needsDraw = true
          return
        }
        if (this.rendering) {
          this.pending = true
          return
        }
        this._needsDraw = false
        this._drawWidth = this.mainWidth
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
          if (!this._ready) return
          this.rendering = false
          this.$nextTick(() => this.syncSideHeight())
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
        return { host, width: el.clientWidth }
      },
      drawRain() {
        const mounted = this.mountHost('rainPlot')
        if (!mounted) return null
        // 小时雨量按全部时刻铺满，零雨量按 0 显示，柱位与主图时间轴一致。
        const data = this.rainSeries.filter(item=>valid(item.value)).map((item) => ({ time: item.time, value: -Number(item.value) }))
        if (!data.length) return null
        const maxRain = Math.max.apply(null, data.map((item) => Math.abs(item.value)).concat([1]))
        const { rainHeight } = this.plotLayout
        this._rainChart = new G2.Chart(Object.assign({ container: mounted.host, width: mounted.width, height: rainHeight }, this.plotPadding, { paddingTop: 22, paddingBottom: 6 }))
        this._rainChart.options({
          type: 'interval',
          data,
          encode: { x: 'time', y: 'value' },
          scale: { x:{type:'band',padding:0.2,domain:this.xDomain}, y: { domain: [-maxRain, 0] } },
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
        const { mainHeight, maxTicks, compact } = this.plotLayout
        const labelStep = Math.max(1, Math.ceil(domainLength / maxTicks))
        const tailGap = Math.max(1, Math.floor(labelStep * 0.55))
        last.axis = {
          x: {
            title: false,
            labelAutoHide: true,
            labelAutoRotate: false,
            labelFontSize: compact ? 10 : 11,
            tick: false,
            labelFilter: (value, index) => index === domainLength - 1 || (index % labelStep === 0 && domainLength - 1 - index >= tailGap),
            labelFormatter: (value) => {
              const label = this.timeLabel(value)
              return compact ? label.replace(':00', 'h') : label
            },
          },
          y: { title: compact ? '流量' : '流量（m³/s）', titleFontSize: compact ? 11 : 12, labelFontSize: compact ? 10 : 11 },
        }
        this._flowChart = new G2.Chart(Object.assign({ container: mounted.host, width: mounted.width, height: mainHeight }, this.plotPadding, { paddingTop: 22 }))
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
        const { mainHeight, compact } = this.plotLayout
        children[children.length - 1].axis = {
          x: false,
          y: { position: 'right', title: compact ? '水位' : '水位（m）', titleFontSize: compact ? 11 : 12, labelFontSize: compact ? 10 : 11, labelFormatter: (value) => Number(value).toFixed(1) },
        }
        this._levelChart = new G2.Chart(Object.assign({ container: mounted.host, width: mounted.width, height: mainHeight }, this.plotPadding, { paddingTop: 22 }))
        this._levelChart.options({
          type: 'view',
          scale: { x: { type: 'band', padding: 0.2, domain: this.xDomain }, y: { nice: true } },
          children,
          animate: false,
        })
        return this._levelChart.render().catch((error) => console.error(error))
      },
      download() {
        const target = this.activeWindow
        const rows = this.windowDetailRows(target)
        if (!rows.length) return
        const header = ['时间', '累计面雨量(mm)', '水位(m)', '入库流量(m³/s)', '出库流量(m³/s)', '指令流量(m³/s)', '出库与指令差值(m³/s)']
        const lines = rows.map((row) => [
          row.time,
          valid(row.cumulativeAreaRain) ? row.cumulativeAreaRain : '',
          valid(row.level) ? row.level : '',
          valid(row.inflow) ? row.inflow : '',
          valid(row.outflow) ? row.outflow : '',
          row.instruction === null ? '' : row.instruction,
          row.instruction === null || !valid(row.outflow) ? '' : Number((Number(row.outflow)-row.instruction).toFixed(3)),
        ].join(','))
        const blob = new Blob(['\uFEFF' + [header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = (this.engineering || '水库') + '-' + (target && target.label || '预报') + '-预报成果.csv'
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
      <div class="rftd-result-panel" :class="{ 'is-wide': isWideLayout, 'is-compact': plotLayout.compact }" ref="panel">
        <div class="rftd-visual-main" ref="main" :style="mainStyle">
        <div class="rftd-result-meta">
          <span>首个预报水位 <strong>{{ currentLevel }}</strong> m</span>
          <span>全过程累计面雨量 <strong>{{ adviceValue(totalRain) }}</strong> mm</span>
          <span v-if="startTime">起报时间 <strong>{{ startTime }}</strong></span>
        </div>
        <div class="rftd-result-head">
          <div class="rftd-result-title">全过程 · 降雨－水位－出入库图</div>
          <a-space class="rftd-result-actions" :size="8">
            <a-button size="small" @click="download">导出本段</a-button>
            <a-button size="small" @click="fullscreen">全屏</a-button>
          </a-space>
        </div>
        <div class="rftd-series-toggles">
          <button type="button" class="rftd-series-toggle" :class="{ 'is-active': visible.rain }" :style="{ '--dot': colors.rain }" @click="toggle('rain')"><i></i>降雨量</button>
          <button type="button" class="rftd-series-toggle" :class="{ 'is-active': visible.level }" :style="{ '--dot': colors.level }" @click="toggle('level')"><i></i>水库水位</button>
          <button type="button" class="rftd-series-toggle" :class="{ 'is-active': visible.inflow }" :style="{ '--dot': colors.inflow }" @click="toggle('inflow')"><i></i>入库流量</button>
          <button type="button" class="rftd-series-toggle" :class="{ 'is-active': visible.outflow }" :style="{ '--dot': colors.outflow }" @click="toggle('outflow')"><i></i>出库流量</button>
        </div>
        <div v-if="stageMarks.length" class="rftd-stage-header" aria-hidden="true">
          <div v-for="mark in stageMarks" :key="mark.key" class="rftd-stage-band" :style="mark.style">
            <span>{{ mark.label }}</span>
          </div>
        </div>
        <div class="rftd-plot-stack" @mousemove="onHover" @mouseleave="clearHover">
          <div v-if="windowHighlight" class="rftd-advice-highlight" :style="windowHighlight" aria-hidden="true"></div>
          <div v-show="showRain" class="rftd-rain-wrap">
            <span class="rftd-rain-unit">雨量（mm）0～{{ maxRain.toFixed(1) }}</span>
            <div class="rftd-rain-plot" ref="rainPlot" role="img" aria-label="逐时降雨量柱状图，单位毫米"></div>
          </div>
          <div class="rftd-main-wrap">
            <div class="rftd-main-plot" ref="flowPlot" role="img" aria-label="入库与出库流量过程图"></div>
            <div class="rftd-level-plot" ref="levelPlot" role="img" aria-label="水库水位过程图"></div>
            <div v-if="boundaryStyle" class="rftd-forecast-badge" :class="{ 'is-flip': boundaryFlip }" :style="boundaryStyle">
              <span>起报 {{ boundaryLabel }}</span>
            </div>
          </div>
          <div v-for="mark in stageDividers" :key="'divider-' + mark.key" class="rftd-stage-divider" :style="{ left: mark.dividerLeft }"></div>
          <div v-if="boundaryStyle" class="rftd-forecast-start" :style="boundaryStyle" aria-hidden="true"></div>
          <div v-if="hover" class="rftd-hover-tip" :style="hoverPosition()">
            <div class="rftd-hover-time">{{ hoverTitle }}</div>
            <div v-for="item in hoverItems" :key="item.key" class="rftd-hover-row"><span>{{ item.label }}</span><b>{{ item.value }}</b></div>
          </div>
        </div>
        <div v-if="timelineWindows.length" class="rftd-advice-timeline" role="group" aria-label="蓄泄时段时间轴">
          <button v-for="item in timelineWindows" :key="item.key" type="button" :style="item.style"
            :aria-pressed="item.key === activeWindow.key"
            :title="item.label + ' · ' + (item.advice ? item.advice.action : '待研判')"
            @click="selectAdviceWindow(item.key)">{{ item.label }} · {{ item.advice ? item.advice.action : '待研判' }}</button>
        </div>
        <div class="rftd-result-legend">
          <span v-for="item in legendItems" :key="item.key"><i :style="{ background: item.color, height: item.line ? '3px' : '10px', width: item.line ? '16px' : '10px' }"></i>{{ item.label }}</span>
        </div>
        <div v-if="thresholds.length" class="rftd-levels">
          <span>工程档案参考水位</span>
          <span v-for="item in thresholds" :key="item.label">{{ item.label }}：<b>{{ item.value }}</b> m</span>
        </div>

        </div>
        <div class="rftd-visual-side">
          <a-tabs v-model:active-key="sideTab">
            <a-tab-pane key="advice" title="调度建议">
              <div v-if="adviceWindows.length" class="rftd-stage-stack" aria-label="分阶段调度建议">
                <section v-for="item in adviceWindows" :key="'advice-' + item.key" class="rftd-stage-block rftd-advice">
                  <div class="rftd-advice-head">
                    <span class="rftd-stage-label">{{ item.label }}</span>
                    <a-tag :color="item.draft ? 'green' : 'orange'" size="small">{{ item.draft ? '已人工研判' : '待人工研判' }}</a-tag>
                    <a-button v-if="!adviceForm && item.rows.length > 1" class="rftd-advice-action" type="outline" size="mini" @click="editAdvice(item)">{{ item.draft ? '编辑人工研判' : '人工研判' }}</a-button>
                  </div>
                  <dl class="rftd-advice-summary">
                    <div class="rftd-advice-field"><dt>建议动作</dt><dd>{{ item.advice ? item.advice.action : '维持现状' }}</dd></div>
                    <div class="rftd-advice-field"><dt>建议时段</dt><dd>{{ item.advice ? item.advice.start : item.start }} 至 {{ item.advice ? item.advice.end : item.end }}</dd></div>
                    <div class="rftd-advice-field"><dt>调度方式</dt><dd>
                      <a-tooltip content="点击查看该库本阶段详细调度参数设置">
                        <button type="button" class="rftd-plan-trigger"
                          :aria-label="engineering + ' · ' + item.label + ' · ' + planBriefText(item) + ' · 查看详细调度参数设置'"
                          @click="openPlanModal(item)">{{ planBriefText(item) }}</button>
                      </a-tooltip>
                    </dd></div>
                    <div v-if="item.check" class="rftd-advice-field"><dt>控运-规程校核</dt><dd>
                      <button type="button" class="rftd-check-jump" :data-check-stage="item.key" :aria-pressed="checkModalKey === item.key" @click="toggleChecks(item.key)">
                        <span v-if="item.check.exceeded" class="rftd-check-fail">超限 {{ item.check.exceeded }}</span>
                        <span v-if="item.check.pending" class="rftd-check-pending">待核对 {{ item.check.pending }}</span>
                        <span v-if="item.check.passed" class="rftd-check-pass">通过 {{ item.check.passed }}</span>
                      </button>
                    </dd></div>
                    <div v-if="item.safety" class="rftd-advice-field"><dt>防洪安全约束</dt><dd>
                      <button type="button" class="rftd-check-jump" :data-safety-stage="item.key" :aria-pressed="safetyModalKey === item.key" @click="toggleSafety(item.key)">
                        <span v-if="item.safety.riskText" :class="item.safety.riskTone ? ('rftd-tone-' + item.safety.riskTone) : ''">{{ item.safety.riskText }}</span>
                        <span v-if="item.safety.exceeded" class="rftd-check-fail">超限 {{ item.safety.exceeded }}</span>
                        <span v-if="item.safety.normal" class="rftd-check-pass">正常 {{ item.safety.normal }}</span>
                      </button>
                    </dd></div>
                  </dl>
                </section>
                <a-modal
                  :visible="Boolean(checkModalWindow && checkModalWindow.check)"
                  :title="engineering + ' · ' + ((checkModalWindow && checkModalWindow.label) || '') + ' · 控运-规程校核明细'"
                  :width="'min(960px, 96vw)'"
                  :footer="false"
                  title-align="start"
                  modal-class="rftd-check-modal"
                  unmount-on-close
                  @cancel="closeCheckModal"
                >
                  <div v-if="checkModalWindow && checkModalWindow.check" class="rftd-check-modal-body">
                    <div class="rftd-check-note">{{ demoCheck ? '校核范围为当前计算阶段。' : '本批未绑定有效的依据快照，现行档案仅供查阅。' }}</div>
                    <div v-if="!demoCheck" class="rftd-check-links">
                      <a v-if="archiveRecord" :href="'./engineering-detail.html?type=reservoir&id=' + encodeURIComponent(archiveRecord.id) + '&tab=special'">查看控运计划</a>
                      <a href="./dispatch-parameter-schemes.html?tab=regulations">查看调度规程</a>
                      <a href="./engineering-curves.html">查看工程特征曲线</a>
                    </div>
                    <div class="rftd-advice-table">
                      <table>
                        <thead><tr><th scope="col">校核项</th><th scope="col">依据 / 本批限值</th><th scope="col">预报对比值</th><th scope="col">结论</th><th scope="col">时刻或原因</th></tr></thead>
                        <tbody><tr v-for="row in checkModalWindow.check.rows" :key="row.name">
                          <td>{{ row.name }}</td>
                          <td>
                            <details v-if="row.source" class="rftd-source">
                              <summary>{{ row.source.label }} · {{ row.expected }}</summary>
                              <span>{{ row.source.ref }} · {{ row.source.version }}</span>
                              <span>{{ row.source.start }} 至 {{ row.source.end }}</span>
                            </details>
                            <span v-else>依据待核对</span>
                          </td>
                          <td>{{ row.actual }}</td>
                          <td :class="{ 'rftd-check-fail': row.status === '超限', 'rftd-check-pending': row.status === '待核对' }">{{ row.status }}</td>
                          <td>{{ row.note }}</td>
                        </tr></tbody>
                      </table>
                    </div>
                  </div>
                </a-modal>
                <a-modal
                  :visible="Boolean(safetyModalWindow && safetyModalWindow.safety)"
                  :title="engineering + ' · ' + ((safetyModalWindow && safetyModalWindow.label) || '') + ' · 防洪安全约束统计'"
                  :width="'min(960px, 96vw)'"
                  :footer="false"
                  title-align="start"
                  modal-class="rftd-safety-modal"
                  unmount-on-close
                  @cancel="closeSafetyModal"
                >
                  <div v-if="safetyModalWindow && safetyModalWindow.safety" class="rftd-check-modal-body">
                    <div v-if="safetyModalWindow.safety.rangeText" class="rftd-check-note">统计时段：{{ safetyModalWindow.safety.rangeText }}（与「统计分析」页签同口径）</div>
                    <div v-if="safetyModalWindow.safety.archiveSummary.length" class="rftd-safety-refs">
                      <span v-for="ref in safetyModalWindow.safety.archiveSummary" :key="ref">{{ ref }}</span>
                    </div>
                    <div class="rftd-advice-table">
                      <table>
                        <thead>
                          <tr>
                            <th scope="col">指标项</th>
                            <th scope="col">档案 / 入参限值</th>
                            <th scope="col">本阶段统计值</th>
                            <th scope="col">状态</th>
                            <th scope="col">说明与时刻</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr v-for="row in safetyModalWindow.safety.rows" :key="row.name">
                            <td>{{ row.name }}</td>
                            <td>{{ row.limit }}</td>
                            <td>{{ row.actual }}</td>
                            <td :class="row.tone ? ('rftd-tone-' + row.tone) : ''">{{ row.status }}</td>
                            <td>{{ row.note }}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </a-modal>
                <a-modal :visible="Boolean(adviceForm)" :title="engineering + ' · ' + ((adviceWindows.find(item => item.key === adviceFormKey) || {}).label || '') + ' · 人工研判'"
                  :width="'min(760px, 96vw)'" :footer="false" title-align="start"
                  modal-class="rftd-advice-modal" unmount-on-close @cancel="adviceForm = null; adviceFormKey = ''">
                  <form v-if="adviceForm" class="rftd-advice-form" @submit.prevent="saveAdvice">
                    <label>建议动作<select v-model="adviceForm.action" aria-describedby="rftd-action-help"><option value="">请选择</option><option v-for="action in adviceActions" :key="action">{{ action }}</option></select><span v-if="adviceForm.action" id="rftd-action-help" class="rftd-action-help" role="status">{{ actionHelp[adviceForm.action] }}</span></label>
                    <label>开始时间<select v-model="adviceForm.start"><option v-for="row in (adviceWindows.find(item => item.key === adviceFormKey) || { rows: [] }).rows" :key="row.time">{{ row.time }}</option></select></label>
                    <label>结束时间<select v-model="adviceForm.end"><option v-for="row in (adviceWindows.find(item => item.key === adviceFormKey) || { rows: [] }).rows" :key="row.time">{{ row.time }}</option></select></label>
                    <label>控制目标 / 主要约束<input v-model="adviceForm.target" maxlength="160" placeholder="目标水位（m）、建议出库（m³/s）等" /></label>
                    <label>启动条件<input v-model="adviceForm.condition" maxlength="160" /></label>
                    <label>退出条件<input v-model="adviceForm.stop" maxlength="160" /></label>
                    <label>研判依据<input v-model="adviceForm.basis" maxlength="300" /></label>
                    <div class="rftd-advice-form-actions">
                      <a-button size="small" type="primary" html-type="submit">提交人工研判</a-button>
                      <a-button size="small" @click="adviceForm = null; adviceFormKey = ''">取消</a-button>
                      <span v-if="adviceError" role="alert">{{ adviceError }}</span>
                    </div>
                  </form>
                </a-modal>
              </div>
              <a-empty v-else description="当前成果缺少可用于研判的时段数据" />
            </a-tab-pane>
            <a-tab-pane key="details" title="降雨-水位-出入库表">
              <section v-if="mergedDetailRows.length" class="rftd-advice-detail">
                <div class="rftd-advice-table rftd-advice-table--page">
                  <table>
                    <thead><tr><th scope="col">时间</th><th scope="col" title="从本阶段开始至当前时刻累计">累计面雨量（mm）</th><th scope="col">库水位（m）</th><th scope="col">入库流量（m³/s）</th><th scope="col">出库流量（m³/s）</th><th scope="col">指令流量（m³/s）</th><th scope="col">出库与指令差值（m³/s）</th></tr></thead>
                    <tbody><tr v-for="row in pagedDetailRows" :key="row.time">
                      <td>{{ row.time }}</td><td>{{ adviceValue(row.cumulativeAreaRain) }}</td>
                      <td>{{ adviceValue(row.level) }}</td><td>{{ adviceValue(row.inflow) }}</td><td>{{ adviceValue(row.outflow) }}</td>
                      <td>{{ adviceValue(row.instruction) }}</td><td>{{ row.instruction !== null && validOutflow(row.outflow) ? adviceValue(Number(row.outflow) - row.instruction) : '—' }}</td>
                    </tr></tbody>
                  </table>
                </div>
                <div v-if="mergedDetailRows.length > tablePageSize" class="rftd-table-pager">
                  <a-pagination size="small" simple :total="mergedDetailRows.length" :page-size="tablePageSize" :current="detailPage" @change="detailPage = $event" />
                </div>
              </section>
              <a-empty v-else description="暂无过程明细" />
            </a-tab-pane>
            <a-tab-pane key="stations" title="站点雨量">
              <section v-if="mergedStationRows.length" class="rftd-advice-detail" aria-label="站点雨量">
                <div class="rftd-advice-table rftd-advice-table--page">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">时间</th>
                        <th scope="col">库区面雨量（mm）</th>
                        <th v-for="station in stationList" :key="station.code" scope="col">{{ station.name }}（{{ Number(station.weight || 0).toFixed(0) }}%）</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="row in pagedStationRows" :key="row.key">
                        <td>{{ row.time }}</td>
                        <td>{{ row.areal }}</td>
                        <td v-for="station in stationList" :key="station.code">{{ row['s_' + station.code] }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div v-if="mergedStationRows.length > tablePageSize" class="rftd-table-pager">
                  <a-pagination size="small" simple :total="mergedStationRows.length" :page-size="tablePageSize" :current="stationPage" @change="stationPage = $event" />
                </div>
              </section>
              <a-empty v-else description="本库区未配置代表站或选中时段缺少雨量过程" />
            </a-tab-pane>
          </a-tabs>
        </div>

      </div>
    `,
  }
})()
