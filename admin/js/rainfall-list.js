;(function () {
  // 站点、区域与降雨 / 水位 / 流量时序统一取自 admin/js/hydrology-dataset.js；
  // 本页只负责展示与交互，不再自行生成观测值，接入正式接口时只替换数据模块的实现。
  const H = window.HydrologyDataset
  const TODAY = H.TODAY
  const utils = H.utils
  const round1 = utils.round1
  const dayKey = utils.dayKey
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

  function weightText(value) {
    const weight = Number(value || 0)
    return Math.abs(weight - Math.round(weight)) < 0.001
      ? Math.round(weight) + '%'
      : weight.toFixed(2) + '%'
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

  const RainfallListPage = {
    name: 'RainfallListPage',
    data() {
      const typeGroups = loadRegionGroups()
      const allKeys = []
      typeGroups.forEach(function (group) {
        group.regions.forEach(function (region) {
          region.stations.forEach(function (station) { allKeys.push(station.key) })
        })
      })
      return {
        typeGroups: typeGroups,
        selectedKeys: allKeys.slice(),
        collapsedTypes: [],
        tab: 'day',
        periods: { day: TODAY, month: TODAY.slice(0, 7), year: TODAY.slice(0, 4) },
        drafts: { day: TODAY, month: TODAY.slice(0, 7), year: TODAY.slice(0, 4) },
      }
    },
    computed: {
      allKeys() {
        const keys = []
        this.typeGroups.forEach(function (group) {
          group.regions.forEach(function (region) {
            region.stations.forEach(function (station) { keys.push(station.key) })
          })
        })
        return keys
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
      draftDirty() {
        return this.drafts[this.tab] !== this.periods[this.tab]
      },
      prevLabel() {
        return this.tab === 'day' ? '昨日雨量' : this.tab === 'month' ? '上月雨量' : '去年雨量'
      },
      periodTitle() {
        if (this.tab === 'day') return cnDay(this.periods.day) + ' 逐小时雨量统计'
        if (this.tab === 'month') return cnMonth(this.periods.month) + ' 逐日雨量统计'
        return this.periods.year + '年 逐月雨量统计'
      },
      periodRangeText() {
        if (this.tab === 'day') return this.periods.day + ' 00:00 至 ' + this.periods.day + ' 23:59'
        if (this.tab === 'month') {
          const parts = this.periods.month.split('-')
          const year = Number(parts[0])
          const month = Number(parts[1])
          const isCurrent = this.periods.month === TODAY.slice(0, 7)
          const last = isCurrent
            ? TODAY
            : dateText(year, month, daysInMonth(year, month))
          return this.periods.month + '-01 00:00 至 ' + last + ' 23:59'
        }
        const isCurrentYear = this.periods.year === TODAY.slice(0, 4)
        const last = isCurrentYear ? TODAY : this.periods.year + '-12-31'
        return this.periods.year + '-01-01 00:00 至 ' + last + ' 23:59'
      },
      periodName() {
        return this.periods[this.tab]
      },
      periodColumns() {
        if (this.tab === 'day') {
          return Array.from({ length: 24 }, function (unused, index) {
            return { key: 'h' + index, label: index + '-' + (index + 1) + '时' }
          })
        }
        if (this.tab === 'month') {
          const parts = this.periods.month.split('-')
          const year = Number(parts[0])
          const month = Number(parts[1])
          return Array.from({ length: daysInMonth(year, month) }, function (unused, index) {
            return { key: 'd' + (index + 1), label: month + '-' + (index + 1) }
          })
        }
        return Array.from({ length: 12 }, function (unused, index) {
          return { key: 'm' + (index + 1), label: (index + 1) + '月' }
        })
      },
      tableRows() {
        const rows = []
        const tab = this.tab
        const selectedKeys = this.selectedKeys
        this.typeGroups.forEach((group) => {
          group.regions.forEach((region) => {
            const selected = region.stations.filter(function (station) { return selectedKeys.indexOf(station.key) > -1 })
            if (!selected.length) return
            selected.forEach((station) => {
              rows.push(this.buildStationRow(region, station, tab))
            })
            rows.push(this.buildRegionRow(region, selected, tab))
          })
        })
        return rows
      },
      summary() {
        const selected = []
        const seen = {}
        this.typeGroups.forEach((group) => {
          group.regions.forEach((region) => {
            region.stations.forEach((station) => {
              if (this.selectedKeys.indexOf(station.key) === -1 || seen[station.code]) return
              seen[station.code] = true
              selected.push(station)
            })
          })
        })
        const regionCount = this.typeGroups.reduce((sum, group) => {
          return sum + group.regions.filter((region) => {
            return region.stations.some((station) => this.selectedKeys.indexOf(station.key) > -1)
          }).length
        }, 0)
        if (!selected.length) {
          return { regionCount: 0, stationCount: 0, meanText: '—', topText: '', extraText: '' }
        }
        const totals = selected.map((station) => {
          return { name: station.name, code: station.code, total: this.stationPeriodTotal(station.code) }
        })
        const valid = totals.filter(function (item) { return item.total !== null && item.total !== undefined })
        const mean = valid.length
          ? round1(valid.reduce(function (sum, item) { return sum + Number(item.total) }, 0) / valid.length)
          : null
        const top = totals
          .filter(function (item) { return Number(item.total || 0) > 0 })
          .sort(function (a, b) { return Number(b.total) - Number(a.total) })
          .slice(0, 3)
        let topText = ''
        if (top.length >= 3) {
          topText = '雨量最大 3 站：' + top.map(function (item) { return item.name + ' ' + Number(item.total).toFixed(1) + ' mm' }).join('、') + '。'
        } else if (top.length) {
          topText = '雨量最大：' + top.map(function (item) { return item.name + ' ' + Number(item.total).toFixed(1) + ' mm' }).join('、') + '。'
        } else {
          topText = '统计时段内所选测站无降雨。'
        }
        return {
          regionCount: regionCount,
          stationCount: selected.length,
          meanText: mean === null ? '—' : '站均雨量 ' + mean.toFixed(1) + ' mm',
          topText: topText,
          extraText: this.summaryExtraText(selected),
        }
      },
    },
    methods: {
      fmt(value) {
        if (value === null || value === undefined || value === '') return '—'
        return Number(value).toFixed(1)
      },
      weightText: weightText,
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
        if (this.isTypeCollapsed(type)) {
          this.collapsedTypes = this.collapsedTypes.filter(function (item) { return item !== type })
        } else {
          this.collapsedTypes = this.collapsedTypes.concat([type])
        }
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
      onQuery() {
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
      stationPeriodTotal(code) {
        if (this.tab === 'day') return stationDay(code, this.periods.day).total
        if (this.tab === 'month') {
          const parts = this.periods.month.split('-')
          return stationMonth(code, Number(parts[0]), Number(parts[1])).total
        }
        return stationYear(code, Number(this.periods.year)).total
      },
      summaryExtraText(selected) {
        let best = null
        if (this.tab === 'day') {
          let best1 = null
          let best3 = null
          selected.forEach((station) => {
            const stat = stationDay(station.code, this.periods.day)
            if (stat.max1 !== null && (!best1 || stat.max1 > best1.value)) {
              best1 = { value: stat.max1, name: station.name, start: stat.max1Start }
            }
            if (stat.max3 !== null && (!best3 || stat.max3 > best3.value)) {
              best3 = { value: stat.max3, name: station.name, start: stat.max3Start }
            }
          })
          if (best1 && best1.value > 0) {
            let text = '最大 1 小时：' + best1.name + ' ' + best1.value.toFixed(1) + ' mm（' + hourRange(best1.start, 1) + '）'
            if (best3 && best3.value > 0) {
              text += '；最大 3 小时：' + best3.name + ' ' + best3.value.toFixed(1) + ' mm（' + hourRange(best3.start, 3) + '）'
            }
            return text + '。'
          }
          return ''
        }
        selected.forEach((station) => {
          const stat = this.tab === 'month'
            ? stationMonth(station.code, Number(this.periods.month.split('-')[0]), Number(this.periods.month.split('-')[1]))
            : stationYear(station.code, Number(this.periods.year))
          if (stat.max > 0 && (!best || stat.max > best.value)) {
            best = { value: stat.max, name: station.name, date: stat.maxDate }
          }
        })
        return best ? '最大日雨量：' + best.name + ' ' + best.value.toFixed(1) + ' mm（' + best.date + '）。' : ''
      },
      buildStationRow(region, station, tab) {
        const base = {
          key: station.key,
          kind: 'station',
          region: region.name,
          regionType: region.type,
          station: station.name,
          code: station.code,
          weightText: weightText(station.weight),
        }
        if (tab === 'day') {
          const stat = stationDay(station.code, this.periods.day)
          const cells = {}
          stat.hourly.forEach(function (value, index) { cells['h' + index] = value })
          return Object.assign(base, {
            cells: cells,
            previous: stat.yesterday,
            total: stat.total,
            max1Text: this.fmt(stat.max1),
            max1Range: stat.max1Start >= 0 ? hourRange(stat.max1Start, 1) : '',
            max3Text: this.fmt(stat.max3),
            max3Range: stat.max3Start >= 0 ? hourRange(stat.max3Start, 3) : '',
          })
        }
        if (tab === 'month') {
          const parts = this.periods.month.split('-')
          const year = Number(parts[0])
          const month = Number(parts[1])
          const stat = stationMonth(station.code, year, month)
          const previousMonth = month === 1 ? 12 : month - 1
          const previousYear = month === 1 ? year - 1 : year
          const cells = {}
          stat.daily.forEach(function (value, index) { cells['d' + (index + 1)] = value })
          return Object.assign(base, {
            cells: cells,
            previous: monthTotal(station.code, previousYear, previousMonth),
            total: stat.total,
            rainDays: stat.rainDays,
            maxText: this.fmt(stat.max),
            maxDate: stat.maxDate,
          })
        }
        const year = Number(this.periods.year)
        const stat = stationYear(station.code, year)
        const cells = {}
        stat.monthly.forEach(function (value, index) { cells['m' + (index + 1)] = value })
        return Object.assign(base, {
          cells: cells,
          previous: yearTotal(station.code, year - 1),
          total: stat.total,
          rainDays: stat.rainDays,
          maxText: this.fmt(stat.max),
          maxDate: stat.maxDate,
        })
      },
      buildRegionRow(region, selected, tab) {
        const base = {
          key: region.key + '#areal',
          kind: 'region',
          region: region.name,
          regionType: region.type,
          station: '区域面雨量',
          weightText: '',
        }
        if (tab === 'day') {
          const date = this.periods.day
          const hourly = Array.from({ length: 24 }, (unused, index) => {
            return weightedAreal(selected, function (station) { return stationDay(station.code, date).hourly[index] })
          })
          const total = weightedAreal(selected, function (station) { return stationDay(station.code, date).total })
          const max1 = maxWindow(hourly, 1)
          const max3 = maxWindow(hourly, 3)
          const cells = {}
          hourly.forEach(function (value, index) { cells['h' + index] = value })
          return Object.assign(base, {
            cells: cells,
            previous: weightedAreal(selected, function (station) { return stationDay(station.code, date).yesterday }),
            total: total,
            max1Text: this.fmt(max1.value),
            max1Range: max1.start >= 0 ? hourRange(max1.start, 1) : '',
            max3Text: this.fmt(max3.value),
            max3Range: max3.start >= 0 ? hourRange(max3.start, 3) : '',
          })
        }
        if (tab === 'month') {
          const parts = this.periods.month.split('-')
          const year = Number(parts[0])
          const month = Number(parts[1])
          const size = daysInMonth(year, month)
          const daily = []
          for (let day = 1; day <= size; day++) {
            const date = dateText(year, month, day)
            daily.push(isFuture(date) ? null : weightedAreal(selected, function (station) {
              return stationMonth(station.code, year, month).daily[day - 1]
            }))
          }
          let rainDays = 0
          let max = 0
          let maxDate = ''
          daily.forEach(function (value, index) {
            if (value === null) return
            if (value > 0) rainDays += 1
            if (value > max) {
              max = value
              maxDate = dateText(year, month, index + 1)
            }
          })
          const previousMonth = month === 1 ? 12 : month - 1
          const previousYear = month === 1 ? year - 1 : year
          const cells = {}
          daily.forEach(function (value, index) { cells['d' + (index + 1)] = value })
          return Object.assign(base, {
            cells: cells,
            previous: weightedAreal(selected, function (station) { return monthTotal(station.code, previousYear, previousMonth) }),
            total: weightedAreal(selected, function (station) { return stationMonth(station.code, year, month).total }),
            rainDays: rainDays,
            maxText: this.fmt(max),
            maxDate: maxDate,
          })
        }
        const year = Number(this.periods.year)
        const monthly = Array.from({ length: 12 }, (unused, index) => {
          if (dateText(year, index + 1, 1) > TODAY) return null
          return weightedAreal(selected, function (station) { return stationYear(station.code, year).monthly[index] })
        })
        let rainDays = 0
        let max = 0
        let maxDate = ''
        for (let month = 1; month <= 12; month++) {
          const size = daysInMonth(year, month)
          for (let day = 1; day <= size; day++) {
            const date = dateText(year, month, day)
            if (isFuture(date)) continue
            const value = weightedAreal(selected, function (station) { return dailyRain(station.code, date) })
            if (value === null) continue
            if (value > 0) rainDays += 1
            if (value > max) {
              max = value
              maxDate = date
            }
          }
        }
        const cells = {}
        monthly.forEach(function (value, index) { cells['m' + (index + 1)] = value })
        return Object.assign(base, {
          cells: cells,
          previous: weightedAreal(selected, function (station) { return yearTotal(station.code, year - 1) }),
          total: weightedAreal(selected, function (station) { return stationYear(station.code, year).total }),
          rainDays: rainDays,
          maxText: this.fmt(max),
          maxDate: maxDate,
        })
      },
      onExport() {
        const rows = this.tableRows
        if (!rows.length) return ArcoVue.Message.warning('请先选择测站')
        const header = ['区域', '区域类型', '站名', '权重(%)', this.prevLabel]
          .concat(this.periodColumns.map(function (column) { return column.label }))
          .concat(['统计(mm)'])
        if (this.tab === 'day') header.push('最大1小时(mm)', '最大3小时(mm)')
        else header.push('降水天数(天)', '最大日雨量(mm)', '出现日期')
        const lines = rows.map((row) => {
          const line = [
            row.region,
            row.regionType,
            row.station,
            row.kind === 'region' ? '' : row.weightText.replace('%', ''),
            row.previous === null ? '' : Number(row.previous).toFixed(1),
          ]
          this.periodColumns.forEach((column) => {
            const value = row.cells[column.key]
            line.push(value === null || value === undefined ? '' : Number(value).toFixed(1))
          })
          line.push(row.total === null ? '' : Number(row.total).toFixed(1))
          if (this.tab === 'day') {
            line.push(row.max1Text === '—' ? '' : row.max1Text, row.max3Text === '—' ? '' : row.max3Text)
          } else {
            line.push(row.rainDays, row.maxText === '—' ? '' : row.maxText, row.maxDate || '')
          }
          return line
        })
        downloadCsv('雨情列表_' + this.periodName + '.csv', header, lines)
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
                <div class="rf-panel-meta">{{ regionCount }} 个区域 · 已选 {{ selectedKeys.length }} / {{ allKeys.length }} 项</div>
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
            <div v-if="typeGroups.length" class="rf-tree">
              <section v-for="group in typeGroups" :key="group.type" class="rf-type">
                <button
                  type="button"
                  class="rf-type-head"
                  :aria-expanded="!isTypeCollapsed(group.type)"
                  @click="toggleType(group.type)"
                >
                  <icon-down v-if="!isTypeCollapsed(group.type)" class="rf-type-caret" />
                  <icon-right v-else class="rf-type-caret" />
                  <span class="rf-type-name">{{ group.type }}</span>
                  <span class="rf-type-count">{{ group.regions.length }} 个区域</span>
                </button>
                <div v-show="!isTypeCollapsed(group.type)" class="rf-type-body">
                  <div v-for="region in group.regions" :key="region.key" class="rf-region">
                    <label class="rf-region-head">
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
                      :class="{ 'is-selected': isSelected(station.key) }"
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
                      <span class="rf-station-weight">{{ weightText(station.weight) }}</span>
                    </label>
                  </div>
                </div>
              </section>
            </div>
            <a-empty v-else description="参数预设中尚未配置区域代表站" />
          </a-card>

          <a-card class="general-card rf-main" :bordered="false">
            <div class="rf-screen">
              <div class="rf-main-head">
                <h2 class="pro-menu-title">雨量统计</h2>
              </div>
              <a-tabs v-model:active-key="tab" class="rf-tabs">
                <a-tab-pane key="day" title="日雨量"></a-tab-pane>
                <a-tab-pane key="month" title="月雨量"></a-tab-pane>
                <a-tab-pane key="year" title="年雨量"></a-tab-pane>
              </a-tabs>

              <div class="rf-period-head">
                <h3 class="rf-period-title">{{ periodTitle }}</h3>
                <div class="rf-period-actions">
                  <span v-if="draftDirty" class="rf-dirty">时段已变更，点击查询</span>
                  <a-button :disabled="!tableRows.length" @click="onExport">导出</a-button>
                  <a-button :disabled="!tableRows.length" @click="onPrint">打印</a-button>
                  <a-date-picker
                    v-if="tab === 'day'"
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
                  <a-button type="primary" @click="onQuery">
                    <template #icon><icon-search /></template>查询
                  </a-button>
                </div>
              </div>

              <div v-if="tableRows.length" class="rf-summary">
                <icon-info-circle class="rf-summary-icon" />
                <div class="rf-summary-text">
                  <span>统计时段 {{ periodRangeText }}；参与统计 {{ summary.regionCount }} 个区域、{{ summary.stationCount }} 个站；{{ summary.meanText }}。</span>
                  <span v-if="summary.topText">{{ summary.topText }}</span>
                  <span v-if="summary.extraText">{{ summary.extraText }}</span>
                </div>
              </div>

              <div v-if="tableRows.length" class="rf-table-wrap" :class="'is-' + tab">
                <table class="rf-table">
                  <colgroup>
                    <col class="rf-col-region" />
                    <col class="rf-col-station" />
                    <col class="rf-col-weight" />
                    <col class="rf-col-prev" />
                    <col v-for="column in periodColumns" :key="'col-' + column.key" class="rf-col-period" />
                    <col class="rf-col-total" />
                    <template v-if="tab === 'day'">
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
                      <th scope="col" class="rf-col-prev rf-num">{{ prevLabel }}</th>
                      <th
                        v-for="column in periodColumns"
                        :key="column.key"
                        scope="col"
                        class="rf-col-period rf-num"
                      >{{ column.label }}</th>
                      <th scope="col" class="rf-col-total rf-num">统计(mm)</th>
                      <template v-if="tab === 'day'">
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
                    <tr
                      v-for="row in tableRows"
                      :key="row.key"
                      :class="{ 'is-region-row': row.kind === 'region' }"
                    >
                      <td class="rf-sticky rf-col-region">
                        <span class="rf-region-cell">{{ row.region }}</span>
                      </td>
                      <td class="rf-sticky rf-col-station">
                        <span v-if="row.kind === 'region'" class="rf-areal-label">区域面雨量</span>
                        <span v-else class="rf-station-cell" :title="row.station + '（' + row.code + '）'">{{ row.station }}</span>
                      </td>
                      <td class="rf-sticky rf-col-weight">{{ row.kind === 'region' ? '—' : row.weightText }}</td>
                      <td class="rf-col-prev rf-num">{{ fmt(row.previous) }}</td>
                      <td
                        v-for="column in periodColumns"
                        :key="'cell-' + column.key"
                        class="rf-col-period rf-num"
                        :class="{ 'is-empty': row.cells[column.key] === null }"
                      >{{ fmt(row.cells[column.key]) }}</td>
                      <td class="rf-col-total rf-num rf-total">{{ fmt(row.total) }}</td>
                      <template v-if="tab === 'day'">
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
              </div>
              <div v-else class="rf-empty">
                <a-empty description="请在左侧选择测站后查看雨量统计" />
              </div>

              <p v-if="tableRows.length" class="rf-note">
                区域面雨量为该区域已选代表站按权重归一后的加权雨量；代表站与权重在「参数预设 → 区域雨量站权重」维护。
              </p>
            </div>

            <div class="rf-print" aria-hidden="true">
              <h1 class="rf-print-title">{{ periodTitle }}</h1>
              <div class="rf-print-meta">统计时段 {{ periodRangeText }}</div>
              <div class="rf-print-summary">
                <span>参与统计 {{ summary.regionCount }} 个区域、{{ summary.stationCount }} 个站；{{ summary.meanText }}。</span>
                <span v-if="summary.topText">{{ summary.topText }}</span>
                <span v-if="summary.extraText">{{ summary.extraText }}</span>
              </div>
              <table class="rf-print-table">
                <thead>
                  <tr>
                    <th>区域</th>
                    <th>站名</th>
                    <th>权重</th>
                    <th>{{ prevLabel }}</th>
                    <th>统计(mm)</th>
                    <template v-if="tab === 'day'">
                      <th>最大1小时(mm)</th>
                      <th>最大3小时(mm)</th>
                    </template>
                    <template v-else>
                      <th>降水天数(天)</th>
                      <th>最大日雨量(mm)</th>
                      <th>出现日期</th>
                    </template>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="row in tableRows"
                    :key="'print-' + row.key"
                    :class="{ 'is-region-row': row.kind === 'region' }"
                  >
                    <td>{{ row.region }}</td>
                    <td>{{ row.station }}</td>
                    <td>{{ row.kind === 'region' ? '—' : row.weightText }}</td>
                    <td class="rf-num">{{ fmt(row.previous) }}</td>
                    <td class="rf-num">{{ fmt(row.total) }}</td>
                    <template v-if="tab === 'day'">
                      <td class="rf-num">{{ row.max1Text }}</td>
                      <td class="rf-num">{{ row.max3Text }}</td>
                    </template>
                    <template v-else>
                      <td class="rf-num">{{ row.rainDays }}</td>
                      <td class="rf-num">{{ row.maxText }}</td>
                      <td>{{ row.maxDate || '—' }}</td>
                    </template>
                  </tr>
                </tbody>
              </table>
              <div class="rf-print-foot">区域面雨量为该区域已选代表站按权重归一后的加权雨量。</div>
            </div>
          </a-card>
        </div>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'monitoring/rainfall',
    title: '雨情列表',
    breadcrumb: true,
    pageComponent: RainfallListPage,
  })
})()
