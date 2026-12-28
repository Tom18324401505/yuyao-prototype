;(function () {
  // 数据查询（原水文报表）：统一复用 HydrologyDataset 与 StationDetailModal
  // 支持雨量 / 水位 / 流量三要素，日 / 月 / 年 / 自定义（支持按洪水场次框定时间范围）四维度统计。
  const H = window.HydrologyDataset
  const FT = window.FieldTyphoonStore
  const ModalHelper = window.StationDetailModalHelper
  const TODAY = H.TODAY
  const utils = H.utils
  const round1 = utils.round1
  const round2 = utils.round2
  const dayKey = utils.dayKey
  const parseDay = utils.parseDay
  const shiftDay = utils.shiftDay
  const daysInMonth = utils.daysInMonth
  const dateText = utils.dateText
  const isFuture = utils.isFuture
  const cnDay = utils.cnDay
  const cnMonth = utils.cnMonth
  const hourRange = utils.hourRange
  const dailyRain = H.rain.daily
  const monthTotal = H.rain.monthTotal
  const yearTotal = H.rain.yearTotal
  const maxWindow = H.rain.maxWindow
  const stationDay = H.stats.day
  const stationMonth = H.stats.month
  const stationYear = H.stats.year
  const weightedAreal = H.areal
  const loadRegionGroups = H.regionGroups
  const siteApi = H.sites

  const METRIC_META = {
    rain: { label: '雨量', title: '雨量统计', unit: 'mm', digits: 1 },
    level: { label: '水位', title: '水位统计', unit: 'm', digits: 2 },
    flow: { label: '流量', title: '流量统计', unit: 'm³/s', digits: 1 },
  }

  const SITE_CATEGORY_ORDER = ['reservoir', 'river-level', 'gate-pump', 'tide', 'flow-station', 'unknown']

  function weightText(value) {
    const weight = Number(value || 0)
    return Math.abs(weight - Math.round(weight)) < 0.001
      ? Math.round(weight) + '%'
      : weight.toFixed(2) + '%'
  }

  function diffDaysInclusive(from, to) {
    if (!from || !to || to < from) return 0
    return Math.round((parseDay(to) - parseDay(from)) / 86400000) + 1
  }

  function listDatesInRange(from, to) {
    const out = []
    if (!from || !to || to < from) return out
    let cursor = from
    while (cursor <= to && out.length < 400) {
      out.push(cursor)
      cursor = shiftDay(cursor, 1)
    }
    return out
  }

  function listMonthsInRange(from, to) {
    const out = []
    if (!from || !to || to < from) return out
    let y = Number(from.slice(0, 4))
    let m = Number(from.slice(5, 7))
    const endYm = to.slice(0, 7)
    while (dateText(y, m, 1).slice(0, 7) <= endYm && out.length < 60) {
      out.push({ key: y + '-' + utils.pad2(m), year: y, month: m, label: y + '-' + utils.pad2(m) })
      m += 1
      if (m > 12) { m = 1; y += 1 }
    }
    return out
  }

  function clampDateRange(from, to) {
    let f = String(from || '').slice(0, 10)
    let t = String(to || '').slice(0, 10)
    if (!f || !t) {
      t = TODAY
      f = shiftDay(TODAY, -6)
    }
    if (f > t) { const tmp = f; f = t; t = tmp }
    if (t > TODAY) t = TODAY
    if (f > t) f = t
    return [f, t]
  }

  function downloadCsv(filename, header, rows) {
    const escape = function (value) {
      const text = String(value === null || value === undefined ? '' : value)
      return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
    }
    const lines = [header].concat(rows).map(function (row) { return row.map(escape).join(',') })
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  function loadSiteGroupsForMetric(metric) {
    const allSites = (siteApi && siteApi.stations) ? siteApi.stations() : []
    const matched = allSites.filter(function (s) {
      return s && Array.isArray(s.points) && s.points.indexOf(metric) !== -1
    })
    const bucket = {}
    matched.forEach(function (s) {
      const tp = (siteApi && siteApi.typeOf) ? siteApi.typeOf(s) : (s.category || 'unknown')
      const key = SITE_CATEGORY_ORDER.indexOf(tp) !== -1 ? tp : 'unknown'
      if (!bucket[key]) bucket[key] = []
      bucket[key].push({
        key: key + '::' + s.code,
        code: s.code,
        name: s.name,
        category: key,
        categoryLabel: (siteApi.typeMeta && siteApi.typeMeta[key] && siteApi.typeMeta[key].label) || '测站',
        basin: s.basin || '',
        town: s.town || '',
        warning: s.warning,
        guarantee: s.guarantee,
        points: s.points,
      })
    })
    return SITE_CATEGORY_ORDER.filter(function (k) { return bucket[k] && bucket[k].length }).map(function (k) {
      const label = (siteApi.typeMeta && siteApi.typeMeta[k] && siteApi.typeMeta[k].label) || '其他测站'
      return {
        type: label,
        key: k,
        regions: [{
          key: 'cat:' + k,
          name: label,
          type: label,
          stations: bucket[k],
        }],
      }
    })
  }

  function collectAllKeys(groups) {
    const keys = []
    ;(groups || []).forEach(function (group) {
      group.regions.forEach(function (region) {
        region.stations.forEach(function (station) { keys.push(station.key) })
      })
    })
    return keys
  }

  const RainfallListPage = {
    name: 'RainfallListPage',
    components: {
      StationDetailModal: window.StationDetailModal,
    },
    data() {
      const qs = new URLSearchParams(window.location.search)
      const reqMetric = qs.get('metric') || 'rain'
      const initMetric = METRIC_META[reqMetric] ? reqMetric : 'rain'
      const reqEventId = (qs.get('eventId') || '').trim()

      const rainGroups = loadRegionGroups()
      const levelGroups = loadSiteGroupsForMetric('level')
      const flowGroups = loadSiteGroupsForMetric('flow')
      const floodEvents = FT && typeof FT.read === 'function' ? FT.read() : []

      let initTab = 'day'
      let initEventId = ''
      let initCustom = [shiftDay(TODAY, -6), TODAY]
      if (reqEventId) {
        const hitEv = floodEvents.find(function (e) { return e && e.id === reqEventId })
        if (hitEv) {
          initTab = 'custom'
          initEventId = hitEv.id
          initCustom = clampDateRange(hitEv.startTime, hitEv.endTime || TODAY)
        }
      }

      return {
        metric: initMetric,
        rainGroups,
        levelGroups,
        flowGroups,
        floodEvents,
        treeKeyword: '',
        selectedByMetric: {
          rain: collectAllKeys(rainGroups),
          level: collectAllKeys(levelGroups),
          flow: collectAllKeys(flowGroups),
        },
        collapsedTypes: [],
        tab: initTab,
        periods: {
          day: TODAY,
          month: TODAY.slice(0, 7),
          year: TODAY.slice(0, 4),
          custom: initCustom.slice(),
          eventId: initEventId,
        },
        drafts: {
          day: TODAY,
          month: TODAY.slice(0, 7),
          year: TODAY.slice(0, 4),
          custom: initCustom.slice(),
          eventId: initEventId,
        },
        // 共享水雨情测站详情弹窗
        detailVisible: false,
        detailStation: null,
        detailInitialRange: null,
        detailInitialTypeTab: 'rain',
      }
    },
    computed: {
      metricMeta() {
        return METRIC_META[this.metric] || METRIC_META.rain
      },
      typeGroups() {
        if (this.metric === 'level') return this.levelGroups
        if (this.metric === 'flow') return this.flowGroups
        return this.rainGroups
      },
      filteredTypeGroups() {
        const kw = String(this.treeKeyword || '').trim().toLowerCase()
        if (!kw) return this.typeGroups
        return this.typeGroups.map(function (group) {
          const regions = group.regions.map(function (region) {
            const stations = region.stations.filter(function (s) {
              return String(s.name || '').toLowerCase().indexOf(kw) !== -1 ||
                String(s.code || '').toLowerCase().indexOf(kw) !== -1
            })
            return Object.assign({}, region, { stations })
          }).filter(function (r) { return r.stations.length > 0 })
          return Object.assign({}, group, { regions })
        }).filter(function (g) { return g.regions.length > 0 })
      },
      selectedKeys: {
        get() {
          return this.selectedByMetric[this.metric] || []
        },
        set(val) {
          this.selectedByMetric[this.metric] = val
        },
      },
      allKeys() {
        return collectAllKeys(this.typeGroups)
      },
      regionCount() {
        return this.typeGroups.reduce(function (sum, group) { return sum + group.regions.length }, 0)
      },
      allSelected() {
        return this.allKeys.length > 0 && this.selectedKeys.length === this.allKeys.length
      },
      partiallySelected() {
        return this.selectedKeys.length > 0 && this.selectedKeys.length < this.allKeys.length
      },
      floodEventOptions() {
        return (this.floodEvents || []).map(function (ev) {
          const range = String(ev.startTime || '').slice(5, 10) + ' ~ ' + (ev.endTime ? String(ev.endTime).slice(5, 10) : '进行中')
          return {
            value: ev.id,
            label: ev.name + (ev.code ? '（' + ev.code + '）' : '') + ' · ' + range,
          }
        })
      },
      activeFloodEvent() {
        if (this.tab !== 'custom' || !this.periods.eventId) return null
        return (this.floodEvents || []).find((e) => e && e.id === this.periods.eventId) || null
      },
      customGranularity() {
        if (this.tab !== 'custom') return this.tab
        const span = diffDaysInclusive(this.periods.custom[0], this.periods.custom[1])
        if (span <= 1) return 'hour'
        if (span <= 31) return 'day'
        return 'month'
      },
      effectiveGranularity() {
        if (this.tab === 'day') return 'hour'
        if (this.tab === 'month') return 'day'
        if (this.tab === 'year') return 'month'
        return this.customGranularity
      },
      draftDirty() {
        if (this.tab === 'custom') {
          const a = this.drafts.custom || []
          const b = this.periods.custom || []
          return a[0] !== b[0] || a[1] !== b[1]
        }
        return this.drafts[this.tab] !== this.periods[this.tab]
      },
      prevLabel() {
        if (this.tab === 'day') return '昨日雨量'
        if (this.tab === 'month') return '上月雨量'
        return '去年雨量'
      },
      periodTitle() {
        const mLabel = this.metricMeta.label
        if (this.tab === 'day') return cnDay(this.periods.day) + ' 逐小时' + mLabel + '统计'
        if (this.tab === 'month') return cnMonth(this.periods.month) + ' 逐日' + mLabel + '统计'
        if (this.tab === 'year') return this.periods.year + '年 逐月' + mLabel + '统计'
        const gran = this.customGranularity === 'hour' ? '逐小时' : (this.customGranularity === 'day' ? '逐日' : '逐月')
        const ev = this.activeFloodEvent
        if (ev) return ev.name + '（' + (ev.code || '') + '） ' + gran + mLabel + '统计'
        return this.periods.custom[0] + ' 至 ' + this.periods.custom[1] + ' ' + gran + mLabel + '统计'
      },
      periodRangeText() {
        if (this.tab === 'day') return this.periods.day + ' 00:00 至 ' + this.periods.day + ' 23:59'
        if (this.tab === 'month') {
          const parts = this.periods.month.split('-')
          const year = Number(parts[0])
          const month = Number(parts[1])
          const last = this.periods.month === TODAY.slice(0, 7) ? TODAY : dateText(year, month, daysInMonth(year, month))
          return this.periods.month + '-01 00:00 至 ' + last + ' 23:59'
        }
        if (this.tab === 'year') {
          const last = this.periods.year === TODAY.slice(0, 4) ? TODAY : this.periods.year + '-12-31'
          return this.periods.year + '-01-01 00:00 至 ' + last + ' 23:59'
        }
        return this.periods.custom[0] + ' 00:00 至 ' + this.periods.custom[1] + ' 23:59（共 ' + diffDaysInclusive(this.periods.custom[0], this.periods.custom[1]) + ' 天）'
      },
      activeDateBounds() {
        if (this.tab === 'day') return [this.periods.day, this.periods.day]
        if (this.tab === 'month') {
          const parts = this.periods.month.split('-')
          const y = Number(parts[0])
          const m = Number(parts[1])
          const last = this.periods.month === TODAY.slice(0, 7) ? TODAY : dateText(y, m, daysInMonth(y, m))
          return [this.periods.month + '-01', last]
        }
        if (this.tab === 'year') {
          const last = this.periods.year === TODAY.slice(0, 4) ? TODAY : this.periods.year + '-12-31'
          return [this.periods.year + '-01-01', last]
        }
        return [this.periods.custom[0], this.periods.custom[1]]
      },
      periodName() {
        if (this.tab === 'custom') {
          return this.activeFloodEvent ? this.activeFloodEvent.name : (this.periods.custom[0] + '_' + this.periods.custom[1])
        }
        return this.periods[this.tab]
      },
      periodColumns() {
        const gran = this.effectiveGranularity
        if (gran === 'hour') {
          return Array.from({ length: 24 }, function (unused, index) {
            return { key: 'h' + index, label: index + '-' + (index + 1) + '时', index }
          })
        }
        if (gran === 'day') {
          if (this.tab === 'month') {
            const parts = this.periods.month.split('-')
            const year = Number(parts[0])
            const month = Number(parts[1])
            return Array.from({ length: daysInMonth(year, month) }, function (unused, index) {
              return { key: 'd' + (index + 1), label: month + '-' + (index + 1), date: dateText(year, month, index + 1) }
            })
          }
          return listDatesInRange(this.periods.custom[0], this.periods.custom[1]).map(function (d) {
            return { key: 'd_' + d, label: d.slice(5), date: d }
          })
        }
        if (this.tab === 'year') {
          const year = Number(this.periods.year)
          return Array.from({ length: 12 }, function (unused, index) {
            return { key: 'm' + (index + 1), label: (index + 1) + '月', year, month: index + 1 }
          })
        }
        return listMonthsInRange(this.periods.custom[0], this.periods.custom[1]).map(function (item) {
          return { key: 'm_' + item.key, label: item.label, year: item.year, month: item.month }
        })
      },
      tableRows() {
        const rows = []
        const selectedKeys = this.selectedKeys
        const metric = this.metric
        this.typeGroups.forEach((group) => {
          group.regions.forEach((region) => {
            const selected = region.stations.filter(function (station) { return selectedKeys.indexOf(station.key) > -1 })
            if (!selected.length) return
            if (metric === 'rain') {
              selected.forEach((station) => rows.push(this.buildRainStationRow(region, station)))
              rows.push(this.buildRainRegionRow(region, selected))
            } else if (metric === 'level') {
              selected.forEach((station) => rows.push(this.buildLevelStationRow(region, station)))
            } else {
              selected.forEach((station) => rows.push(this.buildFlowStationRow(region, station)))
            }
          })
        })
        return rows
      },
      summary() {
        const stationRows = this.tableRows.filter(function (r) { return r.kind === 'station' })
        const regionCount = this.typeGroups.reduce((sum, group) => {
          return sum + group.regions.filter((region) => {
            return region.stations.some((station) => this.selectedKeys.indexOf(station.key) > -1)
          }).length
        }, 0)
        if (!stationRows.length) {
          return { regionCount: 0, stationCount: 0, mainText: '—', topText: '', extraText: '' }
        }
        if (this.metric === 'rain') {
          const valid = stationRows.filter(function (r) { return r.total !== null && r.total !== undefined })
          const mean = valid.length ? round1(valid.reduce(function (s, r) { return s + Number(r.total) }, 0) / valid.length) : null
          const top = stationRows.filter(function (r) { return Number(r.total || 0) > 0 }).sort(function (a, b) { return Number(b.total) - Number(a.total) }).slice(0, 3)
          let topText = top.length >= 3
            ? '雨量最大 3 站：' + top.map((x) => x.station + ' ' + Number(x.total).toFixed(1) + ' mm').join('、') + '。'
            : (top.length ? '雨量最大：' + top.map((x) => x.station + ' ' + Number(x.total).toFixed(1) + ' mm').join('、') + '。' : '统计时段内所选测站无降雨。')
          return {
            regionCount,
            stationCount: stationRows.length,
            mainText: mean === null ? '—' : '站均雨量 ' + mean.toFixed(1) + ' mm',
            topText,
            extraText: this.rainSummaryExtra(stationRows),
          }
        }
        if (this.metric === 'level') {
          const overEnsure = stationRows.filter((r) => r.status === '超保证').length
          const overWarn = stationRows.filter((r) => r.status === '超警戒').length
          const top = stationRows.filter((r) => r.maxVal !== null).sort((a, b) => b.maxVal - a.maxVal).slice(0, 3)
          return {
            regionCount,
            stationCount: stationRows.length,
            mainText: '超保证 ' + overEnsure + ' 站 · 超警戒 ' + overWarn + ' 站',
            topText: top.length ? '最高水位 Top ' + top.length + '：' + top.map((x) => x.station + ' ' + x.maxVal.toFixed(2) + ' m').join('、') + '。' : '',
            extraText: '',
          }
        }
        const valid = stationRows.filter((r) => r.avgVal !== null)
        const meanFlow = valid.length ? round1(valid.reduce((s, r) => s + r.avgVal, 0) / valid.length) : null
        const top = stationRows.filter((r) => r.maxVal !== null).sort((a, b) => b.maxVal - a.maxVal).slice(0, 3)
        return {
          regionCount,
          stationCount: stationRows.length,
          mainText: meanFlow === null ? '—' : '站均流量 ' + meanFlow.toFixed(1) + ' m³/s',
          topText: top.length ? '最大流量 Top ' + top.length + '：' + top.map((x) => x.station + ' ' + x.maxVal.toFixed(1) + ' m³/s').join('、') + '。' : '',
          extraText: '',
        }
      },
    },
    methods: {
      fmt(value, digits) {
        if (value === null || value === undefined || value === '') return '—'
        return Number(value).toFixed(digits != null ? digits : this.metricMeta.digits)
      },
      weightText,
      isSelected(key) {
        return this.selectedKeys.indexOf(key) > -1
      },
      toggleAll(checked) {
        this.selectedKeys = checked ? this.allKeys.slice() : []
      },
      isTypeCollapsed(type) {
        return this.collapsedTypes.indexOf(type) > -1
      },
      toggleType(type) {
        this.collapsedTypes = this.isTypeCollapsed(type)
          ? this.collapsedTypes.filter(function (item) { return item !== type })
          : this.collapsedTypes.concat([type])
      },
      regionSelected(region) {
        return region.stations.length > 0 && region.stations.every((station) => this.isSelected(station.key))
      },
      regionPartial(region) {
        return region.stations.some((station) => this.isSelected(station.key)) && !this.regionSelected(region)
      },
      toggleRegion(region, checked) {
        const keys = region.stations.map(function (station) { return station.key })
        const rest = this.selectedKeys.filter(function (key) { return keys.indexOf(key) === -1 })
        this.selectedKeys = checked ? rest.concat(keys) : rest
      },
      toggleStation(key, checked) {
        if (checked) {
          if (!this.isSelected(key)) this.selectedKeys = this.selectedKeys.concat([key])
        } else {
          this.selectedKeys = this.selectedKeys.filter(function (item) { return item !== key })
        }
      },
      weightTotal(region) {
        return Math.round(region.stations.reduce(function (sum, station) { return sum + Number(station.weight || 0) }, 0) * 100) / 100
      },
      weightOk(region) {
        return Math.abs(this.weightTotal(region) - 100) < 0.001
      },
      normalizeDraft(value, tab) {
        if (!value) return ''
        if (Array.isArray(value)) return this.normalizeDraft(value[0], tab)
        if (typeof value === 'string') return value
        if (value instanceof Date) {
          if (tab === 'day') return dayKey(value)
          if (tab === 'month') return dayKey(value).slice(0, 7)
          return String(value.getFullYear())
        }
        return String(value)
      },
      onDraftChange(value) {
        this.drafts[this.tab] = this.normalizeDraft(value, this.tab)
      },
      onCustomRangeChange(range) {
        if (Array.isArray(range) && range.length === 2 && range[0] && range[1]) {
          this.drafts.custom = [String(range[0]).slice(0, 10), String(range[1]).slice(0, 10)]
          this.drafts.eventId = ''
        }
      },
      onSelectFloodEvent(eventId) {
        if (!eventId) {
          this.drafts.eventId = ''
          this.periods.eventId = ''
          return
        }
        const ev = (this.floodEvents || []).find((e) => e && e.id === eventId)
        if (!ev) return
        const range = clampDateRange(ev.startTime, ev.endTime || TODAY)
        this.drafts.eventId = ev.id
        this.drafts.custom = range.slice()
        this.periods.eventId = ev.id
        this.periods.custom = range.slice()
      },
      onQuery() {
        if (this.tab === 'custom') {
          const r = this.drafts.custom
          if (!Array.isArray(r) || r.length !== 2 || !r[0] || !r[1]) {
            return ArcoVue.Message.warning('请选择自定义起止日期')
          }
          if (r[1] < r[0]) return ArcoVue.Message.warning('结束日期不能早于开始日期')
          if (r[1] > TODAY) return ArcoVue.Message.warning('结束日期不能晚于今天')
          this.periods.custom = [r[0], r[1]]
          this.periods.eventId = this.drafts.eventId || ''
          return
        }
        const next = this.normalizeDraft(this.drafts[this.tab], this.tab)
        if (!next) return ArcoVue.Message.warning('请选择统计时段')
        if (this.tab === 'day' && next > TODAY) return ArcoVue.Message.warning('统计日期不能晚于今天')
        if (this.tab === 'month' && next > TODAY.slice(0, 7)) return ArcoVue.Message.warning('统计月份不能晚于本月')
        if (this.tab === 'year' && Number(next) > Number(TODAY.slice(0, 4))) return ArcoVue.Message.warning('统计年份不能晚于今年')
        this.drafts[this.tab] = next
        this.periods[this.tab] = next
      },
      disableFuture(date) {
        return date ? dayKey(date) > TODAY : false
      },
      disableFutureMonth(date) {
        return date ? dayKey(date).slice(0, 7) > TODAY.slice(0, 7) : false
      },
      disableFutureYear(date) {
        return date ? String(date.getFullYear()) > Number(TODAY.slice(0, 4)) : false
      },
      openStationDetail(row) {
        if (!row || row.kind === 'region' || !row.code) return
        const fallbackPoints = this.metric === 'rain' ? ['rain'] : [this.metric]
        const st = ModalHelper
          ? ModalHelper.resolveStationByCode(row.code, row.station, fallbackPoints)
          : { code: row.code, name: row.station, devices: [{ uid: 'SYN', type: this.metric, adopted: 'yes' }] }
        this.detailStation = st
        this.detailInitialRange = this.activeDateBounds.slice()
        this.detailInitialTypeTab = this.metric
        this.detailVisible = true
      },
      closeStationDetail() {
        this.detailVisible = false
      },
      rainSummaryExtra(rows) {
        const gran = this.effectiveGranularity
        if (gran === 'hour') {
          let best1 = null
          let best3 = null
          rows.forEach((r) => {
            if (r.max1Val !== null && (!best1 || r.max1Val > best1.val)) best1 = { val: r.max1Val, name: r.station, range: r.max1Range }
            if (r.max3Val !== null && (!best3 || r.max3Val > best3.val)) best3 = { val: r.max3Val, name: r.station, range: r.max3Range }
          })
          if (best1 && best1.val > 0) {
            let text = '最大 1 小时：' + best1.name + ' ' + best1.val.toFixed(1) + ' mm（' + best1.range + '）'
            if (best3 && best3.val > 0) text += '；最大 3 小时：' + best3.name + ' ' + best3.val.toFixed(1) + ' mm（' + best3.range + '）'
            return text + '。'
          }
          return ''
        }
        let best = null
        rows.forEach((r) => {
          if (r.maxVal > 0 && (!best || r.maxVal > best.val)) best = { val: r.maxVal, name: r.station, date: r.maxDate }
        })
        return best ? '最大日雨量：' + best.name + ' ' + best.val.toFixed(1) + ' mm（' + best.date + '）。' : ''
      },
      /* ---------- 雨量行 ---------- */
      buildRainStationRow(region, station) {
        const gran = this.effectiveGranularity
        const base = {
          key: station.key,
          kind: 'station',
          region: region.name,
          regionType: region.type,
          station: station.name,
          code: station.code,
          weightText: weightText(station.weight),
          cells: {},
          previous: null,
          total: null,
        }
        if (gran === 'hour') {
          const date = this.tab === 'day' ? this.periods.day : this.periods.custom[0]
          const stat = stationDay(station.code, date)
          stat.hourly.forEach(function (v, idx) { base.cells['h' + idx] = v })
          return Object.assign(base, {
            previous: this.tab === 'day' ? stat.yesterday : null,
            total: stat.total,
            max1Val: stat.max1,
            max1Text: this.fmt(stat.max1, 1),
            max1Range: stat.max1Start >= 0 ? hourRange(stat.max1Start, 1) : '',
            max3Val: stat.max3,
            max3Text: this.fmt(stat.max3, 1),
            max3Range: stat.max3Start >= 0 ? hourRange(stat.max3Start, 3) : '',
          })
        }
        if (gran === 'day') {
          if (this.tab === 'month') {
            const parts = this.periods.month.split('-')
            const year = Number(parts[0])
            const month = Number(parts[1])
            const stat = stationMonth(station.code, year, month)
            const prevM = month === 1 ? 12 : month - 1
            const prevY = month === 1 ? year - 1 : year
            stat.daily.forEach(function (v, idx) { base.cells['d' + (idx + 1)] = v })
            return Object.assign(base, {
              previous: monthTotal(station.code, prevY, prevM),
              total: stat.total,
              rainDays: stat.rainDays,
              maxVal: stat.max,
              maxText: this.fmt(stat.max, 1),
              maxDate: stat.maxDate,
            })
          }
          let total = 0
          let rainDays = 0
          let max = 0
          let maxDate = ''
          this.periodColumns.forEach((col) => {
            const v = isFuture(col.date) ? null : dailyRain(station.code, col.date)
            base.cells[col.key] = v
            if (v !== null) {
              total += v
              if (v > 0) rainDays += 1
              if (v > max) { max = v; maxDate = col.date }
            }
          })
          return Object.assign(base, {
            previous: null,
            total: round1(total),
            rainDays,
            maxVal: round1(max),
            maxText: this.fmt(max, 1),
            maxDate,
          })
        }
        if (this.tab === 'year') {
          const year = Number(this.periods.year)
          const stat = stationYear(station.code, year)
          stat.monthly.forEach(function (v, idx) { base.cells['m' + (idx + 1)] = v })
          return Object.assign(base, {
            previous: yearTotal(station.code, year - 1),
            total: stat.total,
            rainDays: stat.rainDays,
            maxVal: stat.max,
            maxText: this.fmt(stat.max, 1),
            maxDate: stat.maxDate,
          })
        }
        // custom multi-month
        let total = 0
        let rainDays = 0
        let max = 0
        let maxDate = ''
        this.periodColumns.forEach((col) => {
          const size = daysInMonth(col.year, col.month)
          let mSum = 0
          let hasAny = false
          for (let d = 1; d <= size; d++) {
            const dt = dateText(col.year, col.month, d)
            if (dt < this.periods.custom[0] || dt > this.periods.custom[1] || isFuture(dt)) continue
            hasAny = true
            const v = dailyRain(station.code, dt)
            mSum += v
            total += v
            if (v > 0) rainDays += 1
            if (v > max) { max = v; maxDate = dt }
          }
          base.cells[col.key] = hasAny ? round1(mSum) : null
        })
        return Object.assign(base, {
          previous: null,
          total: round1(total),
          rainDays,
          maxVal: round1(max),
          maxText: this.fmt(max, 1),
          maxDate,
        })
      },
      buildRainRegionRow(region, selected) {
        const gran = this.effectiveGranularity
        const base = {
          key: region.key + '#areal',
          kind: 'region',
          region: region.name,
          regionType: region.type,
          station: '区域面雨量',
          weightText: '',
          cells: {},
          previous: null,
          total: null,
        }
        if (gran === 'hour') {
          const date = this.tab === 'day' ? this.periods.day : this.periods.custom[0]
          const hourly = Array.from({ length: 24 }, (unused, index) => {
            return weightedAreal(selected, (s) => stationDay(s.code, date).hourly[index])
          })
          hourly.forEach(function (v, idx) { base.cells['h' + idx] = v })
          const max1 = maxWindow(hourly, 1)
          const max3 = maxWindow(hourly, 3)
          return Object.assign(base, {
            previous: this.tab === 'day' ? weightedAreal(selected, (s) => stationDay(s.code, date).yesterday) : null,
            total: weightedAreal(selected, (s) => stationDay(s.code, date).total),
            max1Text: this.fmt(max1.value, 1),
            max1Range: max1.start >= 0 ? hourRange(max1.start, 1) : '',
            max3Text: this.fmt(max3.value, 1),
            max3Range: max3.start >= 0 ? hourRange(max3.start, 3) : '',
          })
        }
        let total = 0
        let rainDays = 0
        let max = 0
        let maxDate = ''
        let hasValid = false
        if (gran === 'day') {
          this.periodColumns.forEach((col) => {
            const val = isFuture(col.date) ? null : weightedAreal(selected, (s) => dailyRain(s.code, col.date))
            base.cells[col.key] = val
            if (val !== null) {
              hasValid = true
              total += val
              if (val > 0) rainDays += 1
              if (val > max) { max = val; maxDate = col.date }
            }
          })
          let prev = null
          if (this.tab === 'month') {
            const parts = this.periods.month.split('-')
            const year = Number(parts[0])
            const month = Number(parts[1])
            const prevM = month === 1 ? 12 : month - 1
            const prevY = month === 1 ? year - 1 : year
            prev = weightedAreal(selected, (s) => monthTotal(s.code, prevY, prevM))
          }
          return Object.assign(base, {
            previous: prev,
            total: hasValid ? round1(total) : null,
            rainDays,
            maxText: this.fmt(max, 1),
            maxDate,
          })
        }
        this.periodColumns.forEach((col) => {
          const size = daysInMonth(col.year, col.month)
          let mSum = 0
          let mHas = false
          for (let d = 1; d <= size; d++) {
            const dt = dateText(col.year, col.month, d)
            if (this.tab === 'custom' && (dt < this.periods.custom[0] || dt > this.periods.custom[1])) continue
            if (isFuture(dt)) continue
            const v = weightedAreal(selected, (s) => dailyRain(s.code, dt))
            if (v !== null) {
              mHas = true
              hasValid = true
              mSum += v
              total += v
              if (v > 0) rainDays += 1
              if (v > max) { max = v; maxDate = dt }
            }
          }
          base.cells[col.key] = mHas ? round1(mSum) : null
        })
        const prev = this.tab === 'year'
          ? weightedAreal(selected, (s) => yearTotal(s.code, Number(this.periods.year) - 1))
          : null
        return Object.assign(base, {
          previous: prev,
          total: hasValid ? round1(total) : null,
          rainDays,
          maxText: this.fmt(max, 1),
          maxDate,
        })
      },
      /* ---------- 水位行 ---------- */
      buildLevelStationRow(region, station) {
        const gran = this.effectiveGranularity
        const cells = {}
        let maxVal = -Infinity
        let minVal = Infinity
        let sum = 0
        let count = 0
        let maxAt = ''

        const pushPoint = (val, label) => {
          if (val === null || val === undefined) return
          const num = Number(val)
          sum += num
          count += 1
          if (num > maxVal) { maxVal = num; maxAt = label }
          if (num < minVal) minVal = num
        }

        if (gran === 'hour') {
          const date = this.tab === 'day' ? this.periods.day : this.periods.custom[0]
          const arr = isFuture(date) ? null : siteApi.hourly(station.code, 'level', date)
          for (let h = 0; h < 24; h++) {
            const v = arr ? arr[h] : null
            cells['h' + h] = v
            pushPoint(v, utils.pad2(h) + ':00')
          }
        } else if (gran === 'day') {
          this.periodColumns.forEach((col) => {
            const v = isFuture(col.date) ? null : siteApi.daily(station.code, 'level', col.date)
            cells[col.key] = v
            pushPoint(v, col.date)
          })
        } else {
          this.periodColumns.forEach((col) => {
            const size = daysInMonth(col.year, col.month)
            let mMax = -Infinity
            let mHas = false
            for (let d = 1; d <= size; d++) {
              const dt = dateText(col.year, col.month, d)
              if (this.tab === 'custom' && (dt < this.periods.custom[0] || dt > this.periods.custom[1])) continue
              if (isFuture(dt)) continue
              const v = siteApi.daily(station.code, 'level', dt)
              if (v !== null) {
                mHas = true
                if (v > mMax) mMax = v
                pushPoint(v, dt)
              }
            }
            cells[col.key] = mHas ? round2(mMax) : null
          })
        }

        const hasData = count > 0
        const maxNum = hasData ? round2(maxVal) : null
        const warn = station.warning ? Number(station.warning) : null
        const guar = station.guarantee ? Number(station.guarantee) : null
        let status = '正常'
        let statusColor = 'green'
        if (maxNum === null) { status = '—'; statusColor = 'gray' }
        else if (guar && maxNum >= guar) { status = '超保证'; statusColor = 'red' }
        else if (warn && maxNum >= warn) { status = '超警戒'; statusColor = 'orange' }

        return {
          key: station.key,
          kind: 'station',
          region: region.name,
          station: station.name,
          code: station.code,
          cells,
          maxVal: maxNum,
          minVal: hasData ? round2(minVal) : null,
          avgVal: hasData ? round2(sum / count) : null,
          maxAt: maxAt || '—',
          warnText: (warn ? warn.toFixed(2) : '—') + ' / ' + (guar ? guar.toFixed(2) : '—'),
          status,
          statusColor,
        }
      },
      /* ---------- 流量行 ---------- */
      buildFlowStationRow(region, station) {
        const gran = this.effectiveGranularity
        const cells = {}
        let maxVal = -Infinity
        let minVal = Infinity
        let sum = 0
        let count = 0
        let maxAt = ''
        let totalHours = 0

        const pushPoint = (val, label, hoursWeight) => {
          if (val === null || val === undefined) return
          const num = Number(val)
          sum += num
          count += 1
          totalHours += hoursWeight
          if (num > maxVal) { maxVal = num; maxAt = label }
          if (num < minVal) minVal = num
        }

        if (gran === 'hour') {
          const date = this.tab === 'day' ? this.periods.day : this.periods.custom[0]
          const arr = isFuture(date) ? null : siteApi.hourly(station.code, 'flow', date)
          for (let h = 0; h < 24; h++) {
            const v = arr ? arr[h] : null
            cells['h' + h] = v
            pushPoint(v, utils.pad2(h) + ':00', 1)
          }
        } else if (gran === 'day') {
          this.periodColumns.forEach((col) => {
            const v = isFuture(col.date) ? null : siteApi.daily(station.code, 'flow', col.date)
            cells[col.key] = v
            pushPoint(v, col.date, 24)
          })
        } else {
          this.periodColumns.forEach((col) => {
            const size = daysInMonth(col.year, col.month)
            let mSum = 0
            let mCnt = 0
            for (let d = 1; d <= size; d++) {
              const dt = dateText(col.year, col.month, d)
              if (this.tab === 'custom' && (dt < this.periods.custom[0] || dt > this.periods.custom[1])) continue
              if (isFuture(dt)) continue
              const v = siteApi.daily(station.code, 'flow', dt)
              if (v !== null) {
                mSum += v
                mCnt += 1
                pushPoint(v, dt, 24)
              }
            }
            cells[col.key] = mCnt > 0 ? round1(mSum / mCnt) : null
          })
        }

        const hasData = count > 0
        const avgNum = hasData ? round1(sum / count) : null
        // 径流量估算：平均流量(m³/s) × 总小时 × 0.36 = 万m³
        const runoffWan = hasData ? round1(avgNum * totalHours * 0.36) : null
        return {
          key: station.key,
          kind: 'station',
          region: region.name,
          station: station.name,
          code: station.code,
          cells,
          maxVal: hasData ? round1(maxVal) : null,
          minVal: hasData ? round1(minVal) : null,
          avgVal: avgNum,
          maxAt: maxAt || '—',
          runoffWan,
        }
      },
      onExport() {
        const rows = this.tableRows
        if (!rows.length) return ArcoVue.Message.warning('请先选择测站')
        if (this.metric === 'rain') {
          const header = ['区域', '站名', '权重(%)']
          if (this.tab !== 'custom') header.push(this.prevLabel)
          header.push(...this.periodColumns.map((c) => c.label), '统计(mm)')
          if (this.effectiveGranularity === 'hour') header.push('最大1小时(mm)', '最大3小时(mm)')
          else header.push('降水天数(天)', '最大日雨量(mm)', '出现日期')
          const lines = rows.map((row) => {
            const line = [row.region, row.station, row.kind === 'region' ? '' : row.weightText.replace('%', '')]
            if (this.tab !== 'custom') line.push(row.previous === null ? '' : Number(row.previous).toFixed(1))
            this.periodColumns.forEach((col) => {
              const v = row.cells[col.key]
              line.push(v === null || v === undefined ? '' : Number(v).toFixed(1))
            })
            line.push(row.total === null ? '' : Number(row.total).toFixed(1))
            if (this.effectiveGranularity === 'hour') {
              line.push(row.max1Text === '—' ? '' : row.max1Text, row.max3Text === '—' ? '' : row.max3Text)
            } else {
              line.push(row.rainDays, row.maxText === '—' ? '' : row.maxText, row.maxDate || '')
            }
            return line
          })
          downloadCsv('数据查询_雨量_' + this.periodName + '.csv', header, lines)
        } else if (this.metric === 'level') {
          const header = ['类别', '站名', '站码']
            .concat(this.periodColumns.map((c) => c.label))
            .concat(['最高水位(m)', '出现时刻', '最低水位(m)', '平均水位(m)', '警戒/保证(m)', '状态'])
          const lines = rows.map((row) => {
            const line = [row.region, row.station, row.code]
            this.periodColumns.forEach((col) => {
              const v = row.cells[col.key]
              line.push(v === null || v === undefined ? '' : Number(v).toFixed(2))
            })
            line.push(
              row.maxVal != null ? row.maxVal.toFixed(2) : '',
              row.maxAt,
              row.minVal != null ? row.minVal.toFixed(2) : '',
              row.avgVal != null ? row.avgVal.toFixed(2) : '',
              row.warnText,
              row.status
            )
            return line
          })
          downloadCsv('数据查询_水位_' + this.periodName + '.csv', header, lines)
        } else {
          const header = ['类别', '站名', '站码']
            .concat(this.periodColumns.map((c) => c.label))
            .concat(['最大流量(m³/s)', '出现时刻', '最小流量(m³/s)', '平均流量(m³/s)', '估算径流量(万m³)'])
          const lines = rows.map((row) => {
            const line = [row.region, row.station, row.code]
            this.periodColumns.forEach((col) => {
              const v = row.cells[col.key]
              line.push(v === null || v === undefined ? '' : Number(v).toFixed(1))
            })
            line.push(
              row.maxVal != null ? row.maxVal.toFixed(1) : '',
              row.maxAt,
              row.minVal != null ? row.minVal.toFixed(1) : '',
              row.avgVal != null ? row.avgVal.toFixed(1) : '',
              row.runoffWan != null ? row.runoffWan.toFixed(1) : ''
            )
            return line
          })
          downloadCsv('数据查询_流量_' + this.periodName + '.csv', header, lines)
        }
      },
      onPrint() {
        window.print()
      },
    },
    template: `
      <div class="list-search-table-page rf-page">
        <div class="rf-layout">
          <a-card class="general-card rf-stations" :bordered="false">
            <div class="rf-panel-head">
              <div>
                <div class="rf-panel-title">测站列表</div>
                <div class="rf-panel-meta">{{ regionCount }} 个{{ metric === 'rain' ? '区域' : '类别' }} · 已选 {{ selectedKeys.length }} / {{ allKeys.length }} 项</div>
              </div>
              <label class="rf-select-all">
                <input
                  type="checkbox"
                  :checked="allSelected"
                  :indeterminate="partiallySelected"
                  @change="toggleAll($event.target.checked)"
                />
                <span>全选</span>
              </label>
            </div>
            <div class="rf-metric-switch">
              <a-radio-group v-model="metric" type="button" size="small">
                <a-radio value="rain">雨量</a-radio>
                <a-radio value="level">水位</a-radio>
                <a-radio value="flow">流量</a-radio>
              </a-radio-group>
            </div>
            <div class="rf-tree-search">
              <a-input v-model="treeKeyword" size="small" allow-clear placeholder="搜索站名或编码">
                <template #prefix><icon-search /></template>
              </a-input>
            </div>
            <div v-if="filteredTypeGroups.length" class="rf-tree">
              <section v-for="group in filteredTypeGroups" :key="metric + '-' + group.type" class="rf-type">
                <button
                  type="button"
                  class="rf-type-head"
                  :aria-expanded="!isTypeCollapsed(group.type)"
                  @click="toggleType(group.type)"
                >
                  <icon-down v-if="!isTypeCollapsed(group.type)" class="rf-type-caret" />
                  <icon-right v-else class="rf-type-caret" />
                  <span class="rf-type-name">{{ group.type }}</span>
                  <span class="rf-type-count">{{ metric === 'rain' ? (group.regions.length + ' 个区域') : (group.regions[0] ? group.regions[0].stations.length + ' 站' : '') }}</span>
                </button>
                <div v-show="!isTypeCollapsed(group.type)" class="rf-type-body">
                  <div v-for="region in group.regions" :key="region.key" class="rf-region">
                    <label v-if="metric === 'rain'" class="rf-region-head">
                      <input
                        type="checkbox"
                        :checked="regionSelected(region)"
                        :indeterminate="regionPartial(region)"
                        @change="toggleRegion(region, $event.target.checked)"
                      />
                      <span class="rf-region-name" :title="region.name">{{ region.name }}</span>
                      <span class="rf-region-meta" :class="{ 'is-warn': !weightOk(region) }">
                        {{ region.stations.length }} 站 · {{ weightTotal(region).toFixed(2) }}%
                      </span>
                    </label>
                    <label
                      v-for="station in region.stations"
                      :key="station.key"
                      class="rf-station"
                      :class="{ 'is-selected': isSelected(station.key), 'is-flat': metric !== 'rain' }"
                    >
                      <input
                        type="checkbox"
                        :checked="isSelected(station.key)"
                        @change="toggleStation(station.key, $event.target.checked)"
                      />
                      <span class="rf-station-main">
                        <span class="rf-station-name" :title="station.name + '（' + station.code + '）'">{{ station.name }}</span>
                        <span class="rf-station-code">{{ station.code }}</span>
                      </span>
                      <span v-if="metric === 'rain'" class="rf-station-weight">{{ weightText(station.weight) }}</span>
                      <span v-else-if="metric === 'level' && station.warning" class="rf-station-weight">警 {{ Number(station.warning).toFixed(2) }}</span>
                    </label>
                  </div>
                </div>
              </section>
            </div>
            <a-empty v-else :description="metric === 'rain' ? '参数预设中尚未配置区域代表站' : '暂无匹配的监测站点'" />
          </a-card>

          <a-card class="general-card rf-main" :bordered="false">
            <div class="rf-screen">
              <h2 class="pro-menu-title">{{ metricMeta.title }}</h2>
              <a-tabs v-model:active-key="tab" class="rf-tabs">
                <a-tab-pane key="day" :title="'日' + metricMeta.label"></a-tab-pane>
                <a-tab-pane key="month" :title="'月' + metricMeta.label"></a-tab-pane>
                <a-tab-pane key="year" :title="'年' + metricMeta.label"></a-tab-pane>
                <a-tab-pane key="custom" title="自定义"></a-tab-pane>
              </a-tabs>

              <div class="rf-period-head">
                <h3 class="rf-period-title">{{ periodTitle }}</h3>
                <div class="rf-period-actions">
                  <span v-if="draftDirty" class="rf-dirty">时段已变更，点击查询</span>
                  <template v-if="tab === 'custom'">
                    <a-select
                      v-model="drafts.eventId"
                      allow-search
                      allow-clear
                      size="small"
                      placeholder="按洪水场次框定时间"
                      class="rf-event-select"
                      :options="floodEventOptions"
                      @change="onSelectFloodEvent"
                    />
                    <a-range-picker
                      class="rf-period-picker is-custom"
                      :model-value="drafts.custom"
                      value-format="YYYY-MM-DD"
                      :allow-clear="false"
                      :disabled-date="disableFuture"
                      @change="onCustomRangeChange"
                    />
                  </template>
                  <a-date-picker
                    v-else-if="tab === 'day'"
                    class="rf-period-picker is-day"
                    :model-value="drafts.day"
                    value-format="YYYY-MM-DD"
                    :allow-clear="false"
                    :disabled-date="disableFuture"
                    @change="onDraftChange"
                  />
                  <a-month-picker
                    v-else-if="tab === 'month'"
                    class="rf-period-picker is-month"
                    :model-value="drafts.month"
                    value-format="YYYY-MM"
                    :allow-clear="false"
                    :disabled-date="disableFutureMonth"
                    @change="onDraftChange"
                  />
                  <a-year-picker
                    v-else
                    class="rf-period-picker is-year"
                    :model-value="drafts.year"
                    value-format="YYYY"
                    :allow-clear="false"
                    :disabled-date="disableFutureYear"
                    @change="onDraftChange"
                  />
                  <a-button type="primary" size="small" @click="onQuery">
                    <template #icon><icon-search /></template>查询
                  </a-button>
                  <a-button size="small" :disabled="!tableRows.length" @click="onExport">导出</a-button>
                  <a-button size="small" :disabled="!tableRows.length" @click="onPrint">打印</a-button>
                </div>
              </div>

              <div v-if="tableRows.length" class="rf-summary">
                <icon-info-circle class="rf-summary-icon" />
                <div class="rf-summary-text">
                  <span>统计时段 {{ periodRangeText }}；参与统计 {{ summary.regionCount }} 个{{ metric === 'rain' ? '区域' : '类别' }}、{{ summary.stationCount }} 个站；{{ summary.mainText }}。</span>
                  <span v-if="summary.topText">{{ summary.topText }}</span>
                  <span v-if="summary.extraText">{{ summary.extraText }}</span>
                </div>
              </div>

              <div v-if="tableRows.length" class="rf-table-wrap" :class="'is-' + effectiveGranularity">
                <!-- ========== 雨量宽表 ========== -->
                <table v-if="metric === 'rain'" class="rf-table">
                  <colgroup>
                    <col class="rf-col-region" />
                    <col class="rf-col-station" />
                    <col class="rf-col-weight" />
                    <col v-if="tab !== 'custom'" class="rf-col-prev" />
                    <col v-for="column in periodColumns" :key="'col-' + column.key" class="rf-col-period" />
                    <col class="rf-col-total" />
                    <template v-if="effectiveGranularity === 'hour'">
                      <col class="rf-col-max" />
                      <col class="rf-col-max" />
                    </template>
                    <template v-else>
                      <col class="rf-col-days" />
                      <col class="rf-col-max" />
                      <col class="rf-col-date" />
                    </template>
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col" class="rf-sticky rf-col-region">区域</th>
                      <th scope="col" class="rf-sticky rf-col-station">站名</th>
                      <th scope="col" class="rf-sticky rf-col-weight">权重</th>
                      <th v-if="tab !== 'custom'" scope="col" class="rf-col-prev rf-num">{{ prevLabel }}</th>
                      <th v-for="column in periodColumns" :key="column.key" scope="col" class="rf-col-period rf-num">{{ column.label }}</th>
                      <th scope="col" class="rf-col-total rf-num">统计(mm)</th>
                      <template v-if="effectiveGranularity === 'hour'">
                        <th scope="col" class="rf-col-max rf-num">最大1小时(mm)</th>
                        <th scope="col" class="rf-col-max rf-num">最大3小时(mm)</th>
                      </template>
                      <template v-else>
                        <th scope="col" class="rf-col-days rf-num">降水天数(天)</th>
                        <th scope="col" class="rf-col-max rf-num">最大日雨量(mm)</th>
                        <th scope="col" class="rf-col-date">出现日期</th>
                      </template>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in tableRows" :key="row.key" :class="{ 'is-region-row': row.kind === 'region' }">
                      <td class="rf-sticky rf-col-region"><span class="rf-region-cell">{{ row.region }}</span></td>
                      <td class="rf-sticky rf-col-station">
                        <span v-if="row.kind === 'region'" class="rf-areal-label">区域面雨量</span>
                        <button v-else type="button" class="rf-station-link" :title="row.station + '（' + row.code + '） · 点击查看测站详情'" @click="openStationDetail(row)">{{ row.station }}</button>
                      </td>
                      <td class="rf-sticky rf-col-weight">{{ row.kind === 'region' ? '—' : row.weightText }}</td>
                      <td v-if="tab !== 'custom'" class="rf-col-prev rf-num">{{ fmt(row.previous, 1) }}</td>
                      <td v-for="column in periodColumns" :key="'cell-' + column.key" class="rf-col-period rf-num" :class="{ 'is-empty': row.cells[column.key] === null }">{{ fmt(row.cells[column.key], 1) }}</td>
                      <td class="rf-col-total rf-num rf-total">{{ fmt(row.total, 1) }}</td>
                      <template v-if="effectiveGranularity === 'hour'">
                        <td class="rf-col-max rf-num" :title="row.max1Range">{{ row.max1Text }}</td>
                        <td class="rf-col-max rf-num" :title="row.max3Range">{{ row.max3Text }}</td>
                      </template>
                      <template v-else>
                        <td class="rf-col-days rf-num">{{ row.rainDays }}</td>
                        <td class="rf-col-max rf-num">{{ row.maxText }}</td>
                        <td class="rf-col-date">{{ row.maxDate || '—' }}</td>
                      </template>
                    </tr>
                  </tbody>
                </table>

                <!-- ========== 水位宽表 ========== -->
                <table v-else-if="metric === 'level'" class="rf-table">
                  <thead>
                    <tr>
                      <th scope="col" class="rf-sticky rf-col-region">站点类别</th>
                      <th scope="col" class="rf-sticky rf-col-station">站名</th>
                      <th v-for="column in periodColumns" :key="column.key" scope="col" class="rf-col-period rf-num">{{ column.label }}</th>
                      <th scope="col" class="rf-col-total rf-num">最高(m)</th>
                      <th scope="col" class="rf-col-date">{{ effectiveGranularity === 'hour' ? '峰现时刻' : '出现日期' }}</th>
                      <th scope="col" class="rf-col-max rf-num">最低(m)</th>
                      <th scope="col" class="rf-col-max rf-num">平均(m)</th>
                      <th scope="col" class="rf-col-warn rf-num">警戒/保证</th>
                      <th scope="col" class="rf-col-status">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in tableRows" :key="row.key">
                      <td class="rf-sticky rf-col-region"><span class="rf-region-cell">{{ row.region }}</span></td>
                      <td class="rf-sticky rf-col-station">
                        <button type="button" class="rf-station-link" :title="row.station + '（' + row.code + '） · 点击查看测站详情'" @click="openStationDetail(row)">{{ row.station }}</button>
                      </td>
                      <td v-for="column in periodColumns" :key="'cell-' + column.key" class="rf-col-period rf-num" :class="{ 'is-empty': row.cells[column.key] === null }">{{ fmt(row.cells[column.key], 2) }}</td>
                      <td class="rf-col-total rf-num rf-total">{{ fmt(row.maxVal, 2) }}</td>
                      <td class="rf-col-date">{{ row.maxAt }}</td>
                      <td class="rf-col-max rf-num">{{ fmt(row.minVal, 2) }}</td>
                      <td class="rf-col-max rf-num">{{ fmt(row.avgVal, 2) }}</td>
                      <td class="rf-col-warn rf-num">{{ row.warnText }}</td>
                      <td class="rf-col-status"><a-tag size="small" :color="row.statusColor">{{ row.status }}</a-tag></td>
                    </tr>
                  </tbody>
                </table>

                <!-- ========== 流量宽表 ========== -->
                <table v-else class="rf-table">
                  <thead>
                    <tr>
                      <th scope="col" class="rf-sticky rf-col-region">站点类别</th>
                      <th scope="col" class="rf-sticky rf-col-station">站名</th>
                      <th v-for="column in periodColumns" :key="column.key" scope="col" class="rf-col-period rf-num">{{ column.label }}</th>
                      <th scope="col" class="rf-col-total rf-num">最大(m³/s)</th>
                      <th scope="col" class="rf-col-date">{{ effectiveGranularity === 'hour' ? '峰现时刻' : '出现日期' }}</th>
                      <th scope="col" class="rf-col-max rf-num">最小(m³/s)</th>
                      <th scope="col" class="rf-col-max rf-num">平均(m³/s)</th>
                      <th scope="col" class="rf-col-max rf-num">径流量(万m³)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in tableRows" :key="row.key">
                      <td class="rf-sticky rf-col-region"><span class="rf-region-cell">{{ row.region }}</span></td>
                      <td class="rf-sticky rf-col-station">
                        <button type="button" class="rf-station-link" :title="row.station + '（' + row.code + '） · 点击查看测站详情'" @click="openStationDetail(row)">{{ row.station }}</button>
                      </td>
                      <td v-for="column in periodColumns" :key="'cell-' + column.key" class="rf-col-period rf-num" :class="{ 'is-empty': row.cells[column.key] === null }">{{ fmt(row.cells[column.key], 1) }}</td>
                      <td class="rf-col-total rf-num rf-total">{{ fmt(row.maxVal, 1) }}</td>
                      <td class="rf-col-date">{{ row.maxAt }}</td>
                      <td class="rf-col-max rf-num">{{ fmt(row.minVal, 1) }}</td>
                      <td class="rf-col-max rf-num">{{ fmt(row.avgVal, 1) }}</td>
                      <td class="rf-col-max rf-num">{{ fmt(row.runoffWan, 1) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-else class="rf-empty">
                <a-empty :description="'请在左侧选择测站后查看' + metricMeta.label + '统计'" />
              </div>

              <p v-if="tableRows.length && metric === 'rain'" class="rf-note">
                区域面雨量为该区域已选代表站按权重归一后的加权雨量；点击站名可打开测站过程曲线与详情弹窗。
              </p>
              <p v-else-if="tableRows.length" class="rf-note">
                点击站名可打开测站过程曲线与详情弹窗（默认定位至当前统计时段）。
              </p>
            </div>

            <div class="rf-print" aria-hidden="true">
              <h1 class="rf-print-title">{{ periodTitle }}</h1>
              <div class="rf-print-meta">统计时段 {{ periodRangeText }}</div>
              <div class="rf-print-summary">
                <span>参与统计 {{ summary.regionCount }} 个{{ metric === 'rain' ? '区域' : '类别' }}、{{ summary.stationCount }} 个站；{{ summary.mainText }}。</span>
                <span v-if="summary.topText">{{ summary.topText }}</span>
                <span v-if="summary.extraText">{{ summary.extraText }}</span>
              </div>
              <table class="rf-print-table">
                <thead>
                  <tr v-if="metric === 'rain'">
                    <th>区域</th>
                    <th>站名</th>
                    <th>权重</th>
                    <th v-if="tab !== 'custom'">{{ prevLabel }}</th>
                    <th>统计(mm)</th>
                    <th v-if="effectiveGranularity === 'hour'">最大1小时(mm)</th>
                    <th v-if="effectiveGranularity === 'hour'">最大3小时(mm)</th>
                    <th v-if="effectiveGranularity !== 'hour'">降水天数(天)</th>
                    <th v-if="effectiveGranularity !== 'hour'">最大日雨量(mm)</th>
                    <th v-if="effectiveGranularity !== 'hour'">出现日期</th>
                  </tr>
                  <tr v-else-if="metric === 'level'">
                    <th>类别</th>
                    <th>站名</th>
                    <th>最高水位(m)</th>
                    <th>{{ effectiveGranularity === 'hour' ? '峰现时刻' : '出现日期' }}</th>
                    <th>最低水位(m)</th>
                    <th>平均水位(m)</th>
                    <th>警戒/保证</th>
                    <th>状态</th>
                  </tr>
                  <tr v-else>
                    <th>类别</th>
                    <th>站名</th>
                    <th>最大流量(m³/s)</th>
                    <th>{{ effectiveGranularity === 'hour' ? '峰现时刻' : '出现日期' }}</th>
                    <th>最小流量(m³/s)</th>
                    <th>平均流量(m³/s)</th>
                    <th>径流量(万m³)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in tableRows" :key="'print-' + row.key" :class="{ 'is-region-row': row.kind === 'region' }">
                    <template v-if="metric === 'rain'">
                      <td>{{ row.region }}</td>
                      <td>{{ row.station }}</td>
                      <td>{{ row.kind === 'region' ? '—' : row.weightText }}</td>
                      <td v-if="tab !== 'custom'" class="rf-num">{{ fmt(row.previous, 1) }}</td>
                      <td class="rf-num">{{ fmt(row.total, 1) }}</td>
                      <td v-if="effectiveGranularity === 'hour'" class="rf-num">{{ row.max1Text }}</td>
                      <td v-if="effectiveGranularity === 'hour'" class="rf-num">{{ row.max3Text }}</td>
                      <td v-if="effectiveGranularity !== 'hour'" class="rf-num">{{ row.rainDays }}</td>
                      <td v-if="effectiveGranularity !== 'hour'" class="rf-num">{{ row.maxText }}</td>
                      <td v-if="effectiveGranularity !== 'hour'">{{ row.maxDate || '—' }}</td>
                    </template>
                    <template v-else-if="metric === 'level'">
                      <td>{{ row.region }}</td>
                      <td>{{ row.station }}</td>
                      <td class="rf-num">{{ fmt(row.maxVal, 2) }}</td>
                      <td>{{ row.maxAt }}</td>
                      <td class="rf-num">{{ fmt(row.minVal, 2) }}</td>
                      <td class="rf-num">{{ fmt(row.avgVal, 2) }}</td>
                      <td class="rf-num">{{ row.warnText }}</td>
                      <td>{{ row.status }}</td>
                    </template>
                    <template v-else>
                      <td>{{ row.region }}</td>
                      <td>{{ row.station }}</td>
                      <td class="rf-num">{{ fmt(row.maxVal, 1) }}</td>
                      <td>{{ row.maxAt }}</td>
                      <td class="rf-num">{{ fmt(row.minVal, 1) }}</td>
                      <td class="rf-num">{{ fmt(row.avgVal, 1) }}</td>
                      <td class="rf-num">{{ fmt(row.runoffWan, 1) }}</td>
                    </template>
                  </tr>
                </tbody>
              </table>
            </div>
          </a-card>
        </div>

        <station-detail-modal
          :visible="detailVisible"
          :station="detailStation"
          :initial-range="detailInitialRange"
          :initial-type-tab="detailInitialTypeTab"
          :editable="false"
          @close="closeStationDetail"
        />
      </div>
    `,
  }

  mountProPage({
    pageKey: 'monitoring/rainfall',
    title: '数据查询',
    breadcrumb: true,
    pageComponent: RainfallListPage,
  })
})()
