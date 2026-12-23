/**
 * 典型洪水场次页面（融合原「历史暴雨」+「历史洪水」，上游承接「洪后复盘」一键入库，下游直通「方案制作」演练推演）
 */
;(function () {
  const T = window.TypicalFloodStore
  const qs = new URLSearchParams(location.search)

  const PROJ_TYPE_LABEL = { reservoir: '水库', sluice: '水闸', pump: '泵站' }
  const PROJ_TYPE_COLOR = { reservoir: 'arcoblue', sluice: 'green', pump: 'orange' }

  function round(v, d = 2) {
    const n = Number(v)
    if (!Number.isFinite(n)) return 0
    const p = Math.pow(10, d)
    return Math.round(n * p) / p
  }

  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const Page = {
    name: 'TypicalFloodsPage',
    components: {
      Forecast2G2Chart: window.Forecast2G2Chart,
    },
    data() {
      if (qs.get('reset') === '1' && T && typeof T.reset === 'function') {
        T.reset()
      }
      const list = T.load()
      const reqId = qs.get('id') || ''
      const activeId = (reqId && list.some((x) => x.id === reqId))
        ? reqId
        : (list[0] ? list[0].id : '')
      return {
        records: list,
        activeId,
        activeTab: 'rain', // rain | hydro | dispatch | lessons
        searchKw: '',
        typeFilter: 'all',
        sourceFilter: 'all',
        masterPage: 1,
        masterPageSize: 10,
        eventTypeMeta: T.EVENT_TYPE_META,
        statusMeta: T.STATUS_META,
        sourceOptions: T.SOURCE_OPTIONS,
        // 降雨 Tab 状态（统一空间口径：全市 + 六大河区 + 四大水库库区）
        rainZoneView: 'basin', // basin | reservoir
        rainBasinKey: 'city',
        rainEditModal: {
          visible: false,
          rows: [],
          page: 1,
          pageSize: 10,
        },
        // 相似场次检索模式：current（按当前场次） | custom（按自定义雨潮条件）
        similarMode: 'current',
        customQuery: {
          eventType: 'typhoon',
          cityObsRainMm: 180,
          durationHours: 72,
          yuyaoObsPeak: 2.65,
          tidePeak: 3.05,
        },
        // 两场典型洪水同屏对比弹窗
        compareModal: {
          visible: false,
          targetId: '',
          chartMode: 'rain', // rain | yuyao | smh | tide
        },
        // 水文响应 Tab 状态
        hydroCat: 'river', // river | reservoir | tide
        hydroStationKey: 'st-yy',
        resChartView: 'level', // level | flow
        hydroTableCat: 'all',
        hydroSearch: '',
        hydroPage: 1,
        hydroPageSize: 10,
        hydroAddModal: {
          visible: false,
          name: '',
          code: '',
          category: 'river',
          startVal: 1.45,
          peakVal: 2.35,
          warn: 2.10,
          ensure: 2.60,
          quality: '已整编',
        },
        // 工程调度筛选与分页
        dispatchTypeFilter: 'all',
        dispatchPage: 1,
        dispatchPageSize: 10,
        dispatchAddModal: {
          visible: false,
          projName: '',
          projType: 'reservoir',
          opCount: 3,
          maxFlow: 70,
          totalVol: 680,
          note: '',
        },
        // 相似场次分页
        similarPage: 1,
        similarPageSize: 10,
        // 场次新建 / 编辑弹窗
        eventModal: {
          visible: false,
          isEdit: false,
          form: null,
        },
        // 经验总结编辑弹窗
        lessonModal: {
          visible: false,
          form: {
            rainFeature: '',
            dispatchHighlight: '',
            weakPoints: '',
            modelAdvice: '',
          },
        },
      }
    },
    computed: {
      filteredRecords() {
        const kw = String(this.searchKw || '').trim().toLowerCase()
        return (this.records || []).filter((r) => {
          if (!r) return false
          if (this.typeFilter !== 'all' && r.eventType !== this.typeFilter) return false
          if (this.sourceFilter !== 'all' && r.source !== this.sourceFilter) return false
          if (kw) {
            const hay = `${r.name} ${r.code} ${r.returnPeriod} ${(r.tags || []).join(' ')} ${r.summary || ''}`.toLowerCase()
            if (!hay.includes(kw)) return false
          }
          return true
        })
      },
      masterTotalPages() {
        return Math.max(1, Math.ceil(this.filteredRecords.length / this.masterPageSize))
      },
      pagedRecords() {
        const list = this.filteredRecords
        if (list.length <= this.masterPageSize) return list
        const page = Math.min(Math.max(1, this.masterPage), this.masterTotalPages)
        const start = (page - 1) * this.masterPageSize
        return list.slice(start, start + this.masterPageSize)
      },
      activeRecord() {
        return (this.records || []).find((x) => x.id === this.activeId) || this.filteredRecords[0] || null
      },
      filteredHydroStations() {
        const r = this.activeRecord
        const all = (r && Array.isArray(r.hydroStations)) ? r.hydroStations : []
        const kw = String(this.hydroSearch || '').trim().toLowerCase()
        return all.filter((s) => {
          if (!s) return false
          if (this.hydroTableCat !== 'all' && s.category !== this.hydroTableCat) return false
          if (kw && !`${s.name} ${s.code || ''} ${s.categoryLabel || ''}`.toLowerCase().includes(kw)) return false
          return true
        })
      },
      hydroTablePagination() {
        const total = this.filteredHydroStations.length
        if (total <= 10) return false
        return {
          current: this.hydroPage,
          pageSize: this.hydroPageSize,
          total,
          showTotal: true,
          showPageSize: true,
          pageSizeOptions: [10, 20, 50],
          size: 'small',
        }
      },
      filteredDispatchList() {
        const r = this.activeRecord
        const all = (r && Array.isArray(r.dispatchList)) ? r.dispatchList : []
        if (this.dispatchTypeFilter === 'all') return all
        return all.filter((d) => d && d.projType === this.dispatchTypeFilter)
      },
      dispatchTablePagination() {
        const total = this.filteredDispatchList.length
        if (total <= 10) return false
        return {
          current: this.dispatchPage,
          pageSize: this.dispatchPageSize,
          total,
          showTotal: true,
          showPageSize: true,
          pageSizeOptions: [10, 20, 50],
          size: 'small',
        }
      },
      yuyaoStatusInfo() {
        const r = this.activeRecord
        if (!r || r.yuyaoObsPeak == null) return { text: '—', cls: '' }
        const v = Number(r.yuyaoObsPeak)
        if (v >= 2.60) return { text: `超保证 +${round(v - 2.60, 2)} m`, cls: 'is-danger' }
        if (v >= 2.10) return { text: `超警戒 +${round(v - 2.10, 2)} m`, cls: 'is-warning' }
        return { text: '低于警戒水位', cls: 'is-primary' }
      },
      smhStatusInfo() {
        const r = this.activeRecord
        if (!r || r.smhObsPeak == null) return { cls: '' }
        const v = Number(r.smhObsPeak)
        if (v >= 17.28) return { cls: 'is-danger' }
        if (v >= 15.28) return { cls: 'is-warning' }
        return { cls: 'is-primary' }
      },
      rainBasinOptions() {
        const r = this.activeRecord
        const opts = [{ label: '余姚市（全市面雨量）', value: 'city' }]
        if (r && Array.isArray(r.basinRain)) {
          r.basinRain.forEach((b) => {
            opts.push({ label: `[河区] ${b.name}（${b.totalMm} mm）`, value: 'basin:' + b.key })
          })
        }
        if (r && Array.isArray(r.reservoirRain)) {
          r.reservoirRain.forEach((rv) => {
            opts.push({ label: `[库区] ${rv.name}（${rv.totalMm} mm）`, value: 'res:' + rv.key })
          })
        }
        return opts
      },
      // 当前视角分区雨量数组（六大河区 / 四大水库库区）
      activeRainZones() {
        const r = this.activeRecord
        if (!r) return []
        return this.rainZoneView === 'reservoir'
          ? (r.reservoirRain || [])
          : (r.basinRain || [])
      },
      // 按所选河区或水库库区缩放展示逐时雨量过程
      activeHourlyRain() {
        const r = this.activeRecord
        if (!r || !Array.isArray(r.hourlyRain)) return []
        if (this.rainBasinKey === 'city') return r.hourlyRain
        const [grp, key] = String(this.rainBasinKey).split(':')
        const pool = grp === 'res' ? (r.reservoirRain || []) : (r.basinRain || [])
        const b = pool.find((x) => x.key === (key || this.rainBasinKey))
        if (!b || !r.cityObsRainMm) return r.hourlyRain
        const ratio = Number(b.totalMm) / Math.max(0.1, Number(r.cityObsRainMm))
        let cum = 0
        return r.hourlyRain.map((p) => {
          const mm = round(Number(p.mm) * ratio, 1)
          cum = round(cum + mm, 1)
          return { ...p, mm, cumMm: cum }
        })
      },
      basinRainChartSpec() {
        const zones = this.activeRainZones
        if (!zones.length) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', secondary: '#0FC6C2' }
        const data = []
        zones.forEach((b) => {
          data.push({ basin: b.name, series: '过程总雨量', mm: b.totalMm })
          data.push({ basin: b.name, series: '最大24h雨量', mm: b.max24hMm })
        })
        return {
          type: 'interval',
          data,
          encode: { x: 'basin', y: 'mm', color: 'series' },
          transform: [{ type: 'dodgeX' }],
          scale: {
            y: { domainMin: 0, nice: true },
            color: { domain: ['过程总雨量', '最大24h雨量'], range: [pal.primary, pal.secondary] },
          },
          axis: { x: { title: false }, y: { title: '降雨量 (mm)' } },
          legend: { color: { position: 'top' } },
          style: { radiusTopLeft: 3, radiusTopRight: 3 },
          tooltip: {
            title: 'basin',
            items: [{ channel: 'y', valueFormatter: (v) => `${v} mm` }],
          },
        }
      },
      hourlyRainChartSpec() {
        const arr = this.activeHourlyRain
        if (!arr.length) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', warning: '#FF7D00' }
        const stepLabel = arr.length > 48 ? 12 : (arr.length > 24 ? 6 : 2)
        const timeMap = {}
        arr.forEach((p) => { timeMap[p.hour] = p.shortTime })
        return {
          type: 'view',
          data: arr,
          axis: {
            x: {
              title: false,
              labelFormatter: (v) => {
                const n = Number(v)
                if (n === 1 || n === arr.length || n % stepLabel === 0) return timeMap[n] || ''
                return ''
              },
            },
          },
          interaction: { tooltip: { shared: true } },
          children: [
            {
              type: 'interval',
              encode: { x: 'hour', y: 'mm' },
              scale: { y: { domainMin: 0, nice: true, key: 'rainY' } },
              axis: { y: { title: '时段雨量 (mm)', position: 'left' } },
              style: { fill: pal.primary, fillOpacity: 0.78, radiusTopLeft: 2, radiusTopRight: 2 },
              tooltip: {
                title: (d) => d.time,
                items: [{ channel: 'y', name: '时段雨量', valueFormatter: (v) => `${v} mm` }],
              },
            },
            {
              type: 'line',
              encode: { x: 'hour', y: 'cumMm' },
              scale: { y: { domainMin: 0, nice: true, independent: true, key: 'cumY' } },
              axis: { y: { title: '累计雨量 (mm)', position: 'right', grid: null } },
              style: { stroke: pal.warning || '#FF7D00', lineWidth: 2.2 },
              tooltip: {
                items: [{ channel: 'y', name: '累计雨量', valueFormatter: (v) => `${v} mm` }],
              },
            },
          ],
        }
      },
      hydroStationsByCat() {
        const r = this.activeRecord
        if (!r || !Array.isArray(r.hydroStations)) return []
        return r.hydroStations.filter((s) => s && s.category === this.hydroCat)
      },
      activeHydroStation() {
        const list = this.hydroStationsByCat
        return list.find((s) => s.key === this.hydroStationKey) || list[0] || null
      },
      hydroChartSpec() {
        const st = this.activeHydroStation
        if (!st || !Array.isArray(st.series) || !st.series.length) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', secondary: '#0FC6C2', danger: '#F53F3F', warning: '#FF7D00' }
        const arr = st.series
        const stepLabel = arr.length > 48 ? 12 : (arr.length > 24 ? 6 : 2)
        const timeMap = {}
        arr.forEach((p) => { timeMap[p.hour] = p.shortTime })

        // 水库入出库流量视图
        if (st.category === 'reservoir' && this.resChartView === 'flow') {
          const data = []
          arr.forEach((p) => {
            data.push({ hour: p.hour, time: p.time, series: '入库流量', value: Number(p.inflow || 0) })
            data.push({ hour: p.hour, time: p.time, series: '出库流量', value: Number(p.outflow || 0) })
          })
          return {
            type: 'view',
            data,
            scale: {
              y: { domainMin: 0, nice: true },
              color: { domain: ['入库流量', '出库流量'], range: [pal.primary, pal.warning || '#FF7D00'] },
            },
            axis: {
              x: {
                title: false,
                labelFormatter: (v) => {
                  const n = Number(v)
                  if (n === 1 || n === arr.length || n % stepLabel === 0) return timeMap[n] || ''
                  return ''
                },
              },
              y: { title: '流量 (m³/s)' },
            },
            legend: { color: { position: 'top' } },
            interaction: { tooltip: { shared: true } },
            children: [
              {
                type: 'line',
                encode: { x: 'hour', y: 'value', color: 'series' },
                style: { lineWidth: 2.2 },
                tooltip: { title: (d) => d.time, items: [{ channel: 'y', valueFormatter: (v) => `${v} m³/s` }] },
              },
            ],
          }
        }

        // 水位 / 潮位过程图 + 警戒/保证（或汛限/防洪高）参考虚线
        const vals = arr.map((p) => Number(p.value || 0))
        if (st.warn) vals.push(Number(st.warn))
        if (st.ensure) vals.push(Number(st.ensure))
        const minY = round(Math.max(0, Math.min(...vals) - 0.35), 1)
        const maxY = round(Math.max(...vals) + 0.35, 1)
        const warnText = st.category === 'reservoir' ? `汛限 ${st.warn}m` : (st.category === 'tide' ? `警戒 ${st.warn}m` : `警戒 ${st.warn}m`)
        const ensureText = st.category === 'reservoir' ? `防洪高 ${st.ensure}m` : `保证 ${st.ensure}m`
        const children = [
          {
            type: 'area',
            encode: { x: 'hour', y: 'value' },
            style: { fill: pal.primary, fillOpacity: 0.14 },
            tooltip: false,
          },
          {
            type: 'line',
            encode: { x: 'hour', y: 'value' },
            style: { stroke: pal.primary, lineWidth: 2.4 },
            tooltip: {
              title: (d) => d.time,
              items: [{ channel: 'y', name: st.category === 'tide' ? '实测潮位' : '实测水位', valueFormatter: (v) => `${v} m` }],
            },
          },
        ]
        if (st.warn) {
          children.push({
            type: 'lineY',
            data: [Number(st.warn)],
            style: { stroke: pal.warning || '#FF7D00', lineWidth: 1.4, lineDash: [5, 4] },
            labels: [{ text: warnText, position: 'right', dy: -6, style: { fill: pal.warning || '#FF7D00', fontSize: 11, textAlign: 'right' } }],
            tooltip: false,
          })
        }
        if (st.ensure) {
          children.push({
            type: 'lineY',
            data: [Number(st.ensure)],
            style: { stroke: pal.danger || '#F53F3F', lineWidth: 1.4, lineDash: [5, 4] },
            labels: [{ text: ensureText, position: 'right', dy: -6, style: { fill: pal.danger || '#F53F3F', fontSize: 11, textAlign: 'right' } }],
            tooltip: false,
          })
        }
        return {
          type: 'view',
          data: arr,
          scale: { y: { domainMin: minY, domainMax: maxY } },
          axis: {
            x: {
              title: false,
              labelFormatter: (v) => {
                const n = Number(v)
                if (n === 1 || n === arr.length || n % stepLabel === 0) return timeMap[n] || ''
                return ''
              },
            },
            y: { title: st.category === 'tide' ? '潮位 (m)' : '水位 (m)' },
          },
          interaction: { tooltip: { shared: true } },
          children,
        }
      },
      similarFloods() {
        if (this.similarMode === 'custom') {
          return T.computeSimilarFloods({ id: '__custom__', ...this.customQuery }, this.records)
        }
        return T.computeSimilarFloods(this.activeRecord, this.records)
      },
      compareTargetRecord() {
        const tid = this.compareModal && this.compareModal.targetId
        return (this.records || []).find((x) => x && x.id === tid) || null
      },
      compareOptions() {
        const cur = this.activeRecord
        return (this.records || [])
          .filter((x) => x && (!cur || x.id !== cur.id))
          .map((x) => ({ value: x.id, label: `${x.name}（雨 ${x.cityObsRainMm}mm · 余姚 ${x.yuyaoObsPeak}m）` }))
      },
      compareChartSpec() {
        const a = this.activeRecord
        const b = this.compareTargetRecord
        if (!a || !b) return null
        const pal = window.Forecast2ChartPalette ? window.Forecast2ChartPalette() : { primary: '#165DFF', warning: '#FF7D00' }
        const mode = this.compareModal.chartMode || 'rain'
        const nameA = a.name.slice(0, 14)
        const nameB = b.name.slice(0, 14)
        const data = []
        let yTitle = '水位 (m)'
        let unit = 'm'
        if (mode === 'rain') {
          yTitle = '逐时面雨量 (mm)'
          unit = 'mm'
          ;(a.hourlyRain || []).forEach((p) => data.push({ hour: p.hour, series: nameA, value: Number(p.mm || 0) }))
          ;(b.hourlyRain || []).forEach((p) => data.push({ hour: p.hour, series: nameB, value: Number(p.mm || 0) }))
        } else {
          const stKey = mode === 'yuyao' ? 'st-yy' : (mode === 'smh' ? 'res-smh' : 'td-zh')
          yTitle = mode === 'tide' ? '外江潮位 (m)' : (mode === 'smh' ? '四明湖水位 (m)' : '余姚站水位 (m)')
          const sA = (a.hydroStations || []).find((s) => s.key === stKey)
          const sB = (b.hydroStations || []).find((s) => s.key === stKey)
          ;((sA && sA.series) || []).forEach((p) => data.push({ hour: p.hour, series: nameA, value: Number(p.value || 0) }))
          ;((sB && sB.series) || []).forEach((p) => data.push({ hour: p.hour, series: nameB, value: Number(p.value || 0) }))
        }
        if (!data.length) return null
        const maxH = Math.max(...data.map((d) => d.hour))
        const step = maxH > 72 ? 12 : (maxH > 24 ? 6 : 2)
        return {
          type: 'line',
          data,
          encode: { x: 'hour', y: 'value', color: 'series' },
          scale: {
            y: { nice: true },
            color: { domain: [nameA, nameB], range: [pal.primary, pal.warning || '#FF7D00'] },
          },
          axis: {
            x: { title: '相对历时 (h)', labelFormatter: (v) => { const n = Number(v); return (n === 1 || n === maxH || n % step === 0) ? `+${n}h` : '' } },
            y: { title: yTitle },
          },
          legend: { color: { position: 'top' } },
          style: { lineWidth: 2.2 },
          interaction: { tooltip: { shared: true } },
          tooltip: { title: (d) => `第 ${d.hour} 小时`, items: [{ channel: 'y', valueFormatter: (v) => `${v} ${unit}` }] },
        }
      },
      similarTablePagination() {
        const total = this.similarFloods.length
        if (total <= 10) return false
        return {
          current: this.similarPage,
          pageSize: this.similarPageSize,
          total,
          showTotal: true,
          showPageSize: true,
          pageSizeOptions: [10, 20, 50],
          size: 'small',
        }
      },
      rainEditPagination() {
        const rows = (this.rainEditModal && this.rainEditModal.rows) || []
        if (rows.length <= 10) return false
        return {
          current: this.rainEditModal.page || 1,
          pageSize: this.rainEditModal.pageSize || 10,
          total: rows.length,
          showTotal: true,
          showPageSize: true,
          pageSizeOptions: [10, 24, 50],
          size: 'small',
        }
      },
      rainEditSum() {
        const rows = (this.rainEditModal && this.rainEditModal.rows) || []
        const m = T.calcRainMetrics(rows)
        return m
      },
    },
    watch: {
      searchKw() { this.masterPage = 1 },
      typeFilter() { this.masterPage = 1 },
      sourceFilter() { this.masterPage = 1 },
      filteredRecords(list) {
        const maxP = Math.max(1, Math.ceil((list || []).length / this.masterPageSize))
        if (this.masterPage > maxP) this.masterPage = maxP
      },
      hydroTableCat() { this.hydroPage = 1 },
      hydroSearch() { this.hydroPage = 1 },
      dispatchTypeFilter() { this.dispatchPage = 1 },
      activeRecord(rec) {
        if (!rec) return
        this.rainBasinKey = 'city'
        this.hydroTableCat = 'all'
        this.hydroSearch = ''
        this.hydroPage = 1
        this.dispatchTypeFilter = 'all'
        this.dispatchPage = 1
        this.similarPage = 1
        const list = (rec.hydroStations || []).filter((s) => s.category === this.hydroCat)
        if (list.length && !list.some((s) => s.key === this.hydroStationKey)) {
          this.hydroStationKey = list[0].key
        }
      },
      hydroCat() {
        const list = this.hydroStationsByCat
        this.hydroStationKey = list[0] ? list[0].key : ''
        this.resChartView = 'level'
      },
    },
    methods: {
      projTypeLabel(t) { return PROJ_TYPE_LABEL[t] || t },
      projTypeColor(t) { return PROJ_TYPE_COLOR[t] || 'gray' },
      persist() {
        T.save(this.records)
      },
      selectRecord(id) {
        this.activeId = id
        const idx = this.filteredRecords.findIndex((x) => x && x.id === id)
        if (idx >= 0) {
          this.masterPage = Math.floor(idx / this.masterPageSize) + 1
        }
      },
      goDrillInQuick(rec) {
        if (!rec) return
        // 确保最新档案（含逐时雨型、潮位、初态及已记录工程调度）已落库供「方案制作」完整复现
        T.upsert(rec)
        location.href = `./forecast2-quick.html?scope=coupled&fromTypical=${encodeURIComponent(rec.id)}&_v=20261223.02`
      },
      goSourceReplay(rec) {
        if (!rec || !rec.replayId) return
        location.href = `./forecast2-replay.html?replay=${encodeURIComponent(rec.replayId)}&_v=20261223.02`
      },
      openCompareModal(targetId) {
        const cur = this.activeRecord
        if (!cur) return
        let picked = typeof targetId === 'string' && targetId ? targetId : ''
        if (!picked) {
          const sims = T.computeSimilarFloods(cur, this.records)
          picked = (sims[0] && sims[0].id) || (this.compareOptions[0] && this.compareOptions[0].value) || ''
        }
        if (!picked) {
          ArcoVue.Message.warning('当前库中暂无其他场次可供对比')
          return
        }
        this.compareModal = { visible: true, targetId: picked, chartMode: 'rain' }
      },
      exportHydroCsv() {
        const st = this.activeHydroStation
        const r = this.activeRecord
        if (!st || !r) return
        downloadBlob(`${r.code}-${st.name}-实测过程.csv`, T.toHydroCsv(st), 'text/csv;charset=utf-8')
        ArcoVue.Message.success(`已导出「${st.name}」水文过程 CSV`)
      },
      triggerHydroCsvImport() {
        const el = this.$refs.hydroCsvInput
        if (el) { el.value = ''; el.click() }
      },
      onHydroCsvSelected(e) {
        const file = e && e.target && e.target.files && e.target.files[0]
        const st = this.activeHydroStation
        const r = this.activeRecord
        if (!file || !st || !r) return
        const reader = new FileReader()
        reader.onload = () => {
          try {
            const parsed = T.parseHydroCsv(String(reader.result || ''), r.startTime, st.category === 'reservoir')
            st.series = parsed
            const maxPt = parsed.reduce((a, b) => (b.value > a.value ? b : a), parsed[0])
            st.startVal = parsed[0].value
            st.peakVal = maxPt.value
            st.peakTime = maxPt.time
            st.overWarnHrs = st.warn ? parsed.filter((x) => x.value >= st.warn).length : 0
            st.overEnsureHrs = st.ensure ? parsed.filter((x) => x.value >= st.ensure).length : 0
            st.seriesSource = '实测导入'
            st.quality = '实测导入'
            if (st.key === 'st-yy') r.yuyaoObsPeak = st.peakVal
            if (st.key === 'res-smh') r.smhObsPeak = st.peakVal
            if (st.key === 'td-zh') r.tidePeak = st.peakVal
            this.persist()
            ArcoVue.Message.success(`已导入「${st.name}」${parsed.length} 条实测过程数据（峰值 ${st.peakVal} m）`)
          } catch (err) {
            ArcoVue.Message.error(err.message || '水文过程 CSV 解析失败')
          }
        }
        reader.readAsText(file, 'utf-8')
      },
      dispatchParamLabel(d) {
        if (!d) return '—'
        if (d.projType === 'reservoir') return `控泄 ${d.controlFlow ?? d.maxFlow} m³/s`
        if (d.projType === 'sluice') return `开 ${d.holes ?? '—'} 孔 · 开度 ${d.opening ?? 1.5}m`
        if (d.projType === 'pump') return `${d.startLevel ?? 1.5}m 开机 · ${d.maxFlow} m³/s`
        return '—'
      },
      exportArchiveJson(rec) {
        if (!rec) return
        downloadBlob(`${rec.code}-${rec.name}.json`, JSON.stringify(rec, null, 2), 'application/json;charset=utf-8')
        ArcoVue.Message.success(`已导出典型洪水档案「${rec.name}」`)
      },
      exportRainCsv() {
        const r = this.activeRecord
        if (!r) return
        downloadBlob(`${r.code}-逐小时面雨量.csv`, T.toRainCsv(r), 'text/csv;charset=utf-8')
        ArcoVue.Message.success('已导出逐小时面雨量 CSV')
      },
      triggerCsvImport() {
        const el = this.$refs.rainCsvInput
        if (el) {
          el.value = ''
          el.click()
        }
      },
      onRainCsvSelected(e) {
        const file = e && e.target && e.target.files && e.target.files[0]
        const r = this.activeRecord
        if (!file || !r) return
        const reader = new FileReader()
        reader.onload = () => {
          try {
            const parsed = T.parseRainCsv(String(reader.result || ''), r.startTime)
            r.hourlyRain = parsed
            r.durationHours = parsed.length
            r.endTime = parsed[parsed.length - 1].time
            const rm = T.calcRainMetrics(parsed)
            r.cityObsRainMm = rm.totalMm
            r.max1hMm = rm.max1hMm
            r.max3hMm = rm.max3hMm
            r.max24hMm = rm.max24hMm
            r.basinRain = T.buildBasinRainFromTotal(rm.totalMm, rm.max24hMm, r.eventType)
            r.reservoirRain = T.buildReservoirRainFromTotal(rm.totalMm, rm.max24hMm, r.eventType)
            this.persist()
            ArcoVue.Message.success(`已导入 ${parsed.length} 条逐时雨量（累计 ${rm.totalMm} mm）`)
          } catch (err) {
            ArcoVue.Message.error(err.message || 'CSV 解析失败')
          }
        }
        reader.readAsText(file, 'utf-8')
      },
      openRainEditor() {
        const r = this.activeRecord
        if (!r) return
        this.rainEditModal = {
          visible: true,
          rows: (r.hourlyRain || []).map((p) => ({ ...p })),
          page: 1,
          pageSize: 10,
        }
      },
      saveRainEditor() {
        const r = this.activeRecord
        if (!r) return
        let cum = 0
        r.hourlyRain = (this.rainEditModal.rows || []).map((p, idx) => {
          const mm = Math.max(0, round(Number(p.mm) || 0, 1))
          cum = round(cum + mm, 1)
          return { ...p, hour: idx + 1, mm, cumMm: cum }
        })
        const rm = T.calcRainMetrics(r.hourlyRain)
        r.cityObsRainMm = rm.totalMm
        r.max1hMm = rm.max1hMm
        r.max3hMm = rm.max3hMm
        r.max24hMm = rm.max24hMm
        r.basinRain = T.buildBasinRainFromTotal(rm.totalMm, rm.max24hMm, r.eventType)
        r.reservoirRain = T.buildReservoirRainFromTotal(rm.totalMm, rm.max24hMm, r.eventType)
        if (r.basinRain.length) {
          const top = r.basinRain.reduce((a, b) => (b.totalMm > a.totalMm ? b : a), r.basinRain[0])
          r.rainCenter = `${top.name}（${top.totalMm} mm）`
        }
        this.persist()
        this.rainEditModal.visible = false
        ArcoVue.Message.success(`已更新逐时面雨量过程（总计 ${rm.totalMm} mm，最大 1h ${rm.max1hMm} mm）`)
      },
      pickHydroStation(st) {
        if (!st) return
        this.hydroCat = st.category
        this.$nextTick(() => {
          this.hydroStationKey = st.key
        })
      },
      openHydroAddModal() {
        this.hydroAddModal = {
          visible: true,
          name: '',
          code: '',
          category: this.hydroCat || 'river',
          startVal: 1.45,
          peakVal: 2.35,
          warn: 2.10,
          ensure: 2.60,
          quality: '已整编',
        }
      },
      submitHydroAdd() {
        const r = this.activeRecord
        const m = this.hydroAddModal
        if (!r || !String(m.name || '').trim()) {
          ArcoVue.Message.warning('请填写测站名称')
          return
        }
        const hrs = Math.max(12, Number(r.durationHours) || 72)
        const baseMs = Date.parse(String(r.startTime || '').replace(' ', 'T')) || Date.now()
        const pIdx = Math.round(hrs * 0.56)
        const sVal = Number(m.startVal || 1.4)
        const pVal = Number(m.peakVal || 2.3)
        const series = []
        for (let i = 0; i < hrs; i += 1) {
          const d = i - pIdx
          const rise = Math.exp(-Math.pow(d / Math.max(3, hrs * 0.24), 2))
          const v = round(sVal + (pVal - sVal) * rise, 2)
          const ts = T.formatStamp(new Date(baseMs + i * 3600000))
          series.push({ hour: i + 1, time: ts, shortTime: ts.slice(5, 16), value: v, inflow: 45, outflow: 30 })
        }
        const catMap = { river: '河道水位站', reservoir: '重点水库', tide: '外江潮位站' }
        const warn = Number(m.warn || 0)
        const ensure = Number(m.ensure || 0)
        const key = 'st-custom-' + Date.now().toString(36)
        r.hydroStations.push({
          key,
          code: String(m.code || '').trim() || ('703' + String(Date.now()).slice(-5)),
          name: m.name.trim(),
          category: m.category,
          categoryLabel: catMap[m.category] || '河道水位站',
          unit: 'm',
          datum: '85国家高程',
          startVal: sVal,
          peakVal: pVal,
          peakTime: series[pIdx].time,
          warn,
          ensure,
          warnLabel: m.category === 'reservoir' ? `汛限 ${warn} / 防洪高 ${ensure}` : `警戒 ${warn} / 保证 ${ensure}`,
          overWarnHrs: warn ? series.filter((x) => x.value >= warn).length : 0,
          overEnsureHrs: ensure ? series.filter((x) => x.value >= ensure).length : 0,
          quality: m.quality || '已整编',
          seriesSource: '概化推算',
          series,
        })
        this.persist()
        this.hydroCat = m.category
        this.hydroStationKey = key
        this.hydroAddModal.visible = false
        ArcoVue.Message.success(`已补录测站「${m.name.trim()}」水文响应过程`)
      },
      openDispatchAddModal() {
        this.dispatchAddModal = {
          visible: true,
          projName: '',
          projType: 'reservoir',
          opCount: 3,
          maxFlow: 70,
          totalVol: 680,
          note: '',
        }
      },
      submitDispatchAdd() {
        const r = this.activeRecord
        const m = this.dispatchAddModal
        if (!r || !String(m.projName || '').trim()) {
          ArcoVue.Message.warning('请填写工程名称')
          return
        }
        r.dispatchList.push({
          id: 'dp-' + Date.now().toString(36),
          projName: m.projName.trim(),
          projType: m.projType,
          opCount: Number(m.opCount || 1),
          maxFlow: round(Number(m.maxFlow || 0), 1),
          totalVol: round(Number(m.totalVol || 0), 1),
          note: String(m.note || '').trim() || '按调度指令执行',
        })
        this.persist()
        this.dispatchAddModal.visible = false
        ArcoVue.Message.success(`已添加「${m.projName.trim()}」调度记录`)
      },
      removeDispatchRow(record) {
        const r = this.activeRecord
        if (!r || !Array.isArray(r.dispatchList) || !record) return
        const idx = r.dispatchList.findIndex((x) => x && (x.id ? x.id === record.id : x === record))
        if (idx >= 0) r.dispatchList.splice(idx, 1)
        const maxP = Math.max(1, Math.ceil(this.filteredDispatchList.length / this.dispatchPageSize))
        if (this.dispatchPage > maxP) this.dispatchPage = maxP
        this.persist()
      },
      openCreateModal() {
        const seq = (this.records || []).length + 1
        this.eventModal = {
          visible: true,
          isEdit: false,
          form: {
            id: '',
            code: `TF-2026-${String(seq).padStart(2, '0')}`,
            name: '',
            eventType: 'typhoon',
            status: 'available',
            source: '手工建档',
            returnPeriod: '约20年一遇',
            returnPeriodRain: '约20年一遇',
            returnPeriodFlood: '约20年一遇',
            returnPeriodTide: '约10年一遇',
            soilState: '湿润',
            yuyaoInitLevel: 1.42,
            smhInitLevel: 14.95,
            lunarDate: '常态潮汛',
            startTime: '2026-08-10 08:00',
            endTime: '2026-08-13 08:00',
            cityObsRainMm: 165.0,
            yuyaoObsPeak: 2.65,
            smhObsPeak: 16.35,
            tidePeak: 2.95,
            responsePeak: '余姚市防指 Ⅱ 级应急响应',
            tagsText: '台风型, 库河联调',
            summary: '',
          },
        }
      },
      openEditModal(rec) {
        const r = rec || this.activeRecord
        if (!r) return
        this.eventModal = {
          visible: true,
          isEdit: true,
          form: {
            id: r.id,
            code: r.code,
            name: r.name,
            eventType: r.eventType,
            status: r.status,
            source: r.source,
            returnPeriod: r.returnPeriod,
            returnPeriodRain: r.returnPeriodRain || r.returnPeriod,
            returnPeriodFlood: r.returnPeriodFlood || r.returnPeriod,
            returnPeriodTide: r.returnPeriodTide || '约10年一遇',
            soilState: (r.initialState && r.initialState.soilState) || '湿润',
            yuyaoInitLevel: (r.initialState && r.initialState.yuyaoInitLevel) || 1.42,
            smhInitLevel: (r.initialState && r.initialState.reservoirInitLevels && r.initialState.reservoirInitLevels.smh) || 14.95,
            lunarDate: (r.initialState && r.initialState.lunarDate) || '常态潮汛',
            startTime: r.startTime,
            endTime: r.endTime,
            cityObsRainMm: r.cityObsRainMm,
            yuyaoObsPeak: r.yuyaoObsPeak,
            smhObsPeak: r.smhObsPeak,
            tidePeak: r.tidePeak,
            responsePeak: r.responsePeak,
            tagsText: (r.tags || []).join('，'),
            summary: r.summary,
          },
        }
      },
      submitEventModal() {
        const f = this.eventModal.form
        if (!f || !String(f.name || '').trim()) {
          ArcoVue.Message.warning('请填写典型洪水场次名称')
          return
        }
        const tags = String(f.tagsText || '')
          .split(/[,，、\s]+/)
          .map((x) => x.trim())
          .filter(Boolean)
        const dur = T.diffHours(f.startTime, f.endTime)
        const soilPresetMap = { '饱和': 'wet', '湿润': 'humid', '偏干': 'dry' }
        const initStatePatch = {
          soilState: f.soilState || '湿润',
          soilPreset: soilPresetMap[f.soilState] || 'humid',
          prior7dRainMm: f.soilState === '饱和' ? 98.0 : (f.soilState === '偏干' ? 15.0 : 42.0),
          yuyaoInitLevel: Number(f.yuyaoInitLevel || 1.42),
          lunarDate: String(f.lunarDate || '常态潮汛').trim(),
          reservoirInitLevels: {
            smh: Number(f.smhInitLevel || 14.95),
            lh: 40.90,
            lb: 45.65,
            sxk: 59.50,
          },
        }
        if (this.eventModal.isEdit) {
          const old = this.records.find((x) => x.id === f.id)
          if (old) {
            const rainChanged = Math.abs(Number(old.cityObsRainMm) - Number(f.cityObsRainMm)) > 0.2 || old.durationHours !== dur
            const hydroChanged = Math.abs(Number(old.yuyaoObsPeak) - Number(f.yuyaoObsPeak)) > 0.01 || Math.abs(Number(old.smhObsPeak) - Number(f.smhObsPeak)) > 0.01 || Math.abs(Number(old.tidePeak) - Number(f.tidePeak)) > 0.01
            const next = T.normalizeRecord({
              ...old,
              code: String(f.code || old.code).trim(),
              name: f.name.trim(),
              eventType: f.eventType,
              status: f.status,
              source: f.source,
              returnPeriod: f.returnPeriodFlood || f.returnPeriod,
              returnPeriodRain: f.returnPeriodRain || f.returnPeriod,
              returnPeriodFlood: f.returnPeriodFlood || f.returnPeriod,
              returnPeriodTide: f.returnPeriodTide || '常遇潮汛',
              initialState: {
                ...(old.initialState || {}),
                ...initStatePatch,
                reservoirInitLevels: {
                  ...((old.initialState && old.initialState.reservoirInitLevels) || {}),
                  smh: initStatePatch.reservoirInitLevels.smh,
                },
              },
              startTime: f.startTime,
              endTime: f.endTime,
              durationHours: dur,
              cityObsRainMm: Number(f.cityObsRainMm),
              yuyaoObsPeak: Number(f.yuyaoObsPeak),
              smhObsPeak: Number(f.smhObsPeak),
              tidePeak: Number(f.tidePeak),
              responsePeak: f.responsePeak,
              tags,
              summary: f.summary,
              hourlyRain: rainChanged ? [] : old.hourlyRain,
              basinRain: rainChanged ? [] : old.basinRain,
              reservoirRain: rainChanged ? [] : old.reservoirRain,
              hydroStations: (rainChanged || hydroChanged) ? [] : old.hydroStations,
            })
            const idx = this.records.findIndex((x) => x.id === next.id)
            if (idx >= 0) this.records.splice(idx, 1, next)
            this.persist()
            ArcoVue.Message.success(`已更新典型洪水场次「${next.name}」`)
          }
        } else {
          const created = T.upsert({
            code: String(f.code || '').trim(),
            name: f.name.trim(),
            eventType: f.eventType,
            status: f.status,
            source: f.source,
            returnPeriod: f.returnPeriodFlood || f.returnPeriod,
            returnPeriodRain: f.returnPeriodRain || f.returnPeriod,
            returnPeriodFlood: f.returnPeriodFlood || f.returnPeriod,
            returnPeriodTide: f.returnPeriodTide || '常遇潮汛',
            initialState: initStatePatch,
            startTime: f.startTime,
            endTime: f.endTime,
            durationHours: dur,
            cityObsRainMm: Number(f.cityObsRainMm),
            yuyaoObsPeak: Number(f.yuyaoObsPeak),
            smhObsPeak: Number(f.smhObsPeak),
            tidePeak: Number(f.tidePeak),
            responsePeak: f.responsePeak,
            tags,
            summary: f.summary,
          })
          this.records = T.load()
          this.activeId = created.id
          ArcoVue.Message.success(`已新建典型洪水场次「${created.name}」`)
        }
        this.eventModal.visible = false
      },
      deleteRecord(rec) {
        if (!rec) return
        this.records = T.remove(rec.id)
        if (this.activeId === rec.id) {
          this.activeId = this.records[0] ? this.records[0].id : ''
        }
        ArcoVue.Message.success(`已删除「${rec.name}」`)
      },
      openLessonModal() {
        const r = this.activeRecord
        if (!r) return
        const ls = r.lessons || {}
        this.lessonModal = {
          visible: true,
          form: {
            rainFeature: ls.rainFeature || '',
            dispatchHighlight: ls.dispatchHighlight || '',
            weakPoints: ls.weakPoints || '',
            modelAdvice: ls.modelAdvice || '',
          },
        }
      },
      saveLessonModal() {
        const r = this.activeRecord
        if (!r) return
        r.lessons = { ...this.lessonModal.form }
        this.persist()
        this.lessonModal.visible = false
        ArcoVue.Message.success('已保存本场次复盘经验与模型建议')
      },
    },
    template: `
      <div class="list-master-detail-page dc-replay-page tf-page">
        <div class="list-md-layout">
          <!-- 左栏：典型洪水场次清单 -->
          <aside class="list-md-master" aria-label="典型洪水场次清单">
            <a-card class="general-card" :bordered="false">
              <div class="list-md-master-header">
                <div class="list-md-master-title-row">
                  <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                    <span class="list-md-master-title">典型洪水场次</span>
                    <span class="list-md-master-count">共 {{ filteredRecords.length }} 场</span>
                  </div>
                  <a-button type="primary" size="mini" @click="openCreateModal">
                    <template #icon><icon-plus /></template>
                    新建
                  </a-button>
                </div>
                <a-input-search
                  v-model="searchKw"
                  size="small"
                  allow-clear
                  placeholder="搜索场次名称 / 编号 / 标签"
                  style="width:100%;"
                />
                <div class="tf-filter-row">
                  <a-select v-model="typeFilter" size="small">
                    <a-option value="all">全部成因</a-option>
                    <a-option value="typhoon">台风型</a-option>
                    <a-option value="meiyu">梅雨型</a-option>
                    <a-option value="convective">短历时强对流</a-option>
                  </a-select>
                  <a-select v-model="sourceFilter" size="small">
                    <a-option value="all">全部来源</a-option>
                    <a-option value="洪后复盘归档">洪后复盘</a-option>
                    <a-option value="水文年鉴整编">水文年鉴</a-option>
                    <a-option value="实测整编">实测整编</a-option>
                    <a-option value="档案移交">档案移交</a-option>
                    <a-option value="手工建档">手工建档</a-option>
                  </a-select>
                </div>
              </div>

              <div class="list-md-list">
                <div
                  v-for="item in pagedRecords"
                  :key="item.id"
                  class="list-md-item"
                  :class="{ 'is-active': activeRecord && activeRecord.id === item.id }"
                  @click="selectRecord(item.id)"
                >
                  <div class="list-md-item-top">
                    <span class="list-md-item-title">{{ item.name }}</span>
                    <a-tag size="small" :color="(eventTypeMeta[item.eventType] || {}).color || 'arcoblue'" style="flex-shrink:0;">
                      {{ (eventTypeMeta[item.eventType] || {}).label || item.eventType }}
                    </a-tag>
                  </div>
                  <div class="list-md-item-meta">
                    <span class="list-md-item-id">{{ item.code }}</span>
                    <span>{{ item.returnPeriod }}</span>
                    <a-tag v-if="item.source === '洪后复盘归档'" size="small" color="cyan">来自复盘</a-tag>
                  </div>
                  <div class="tf-master-card-foot">
                    <span class="tf-master-metrics">雨 {{ item.cityObsRainMm }}mm · 余姚 {{ item.yuyaoObsPeak }}m</span>
                    <a-popconfirm content="确认删除该典型洪水场次？" type="warning" @ok="deleteRecord(item)">
                      <a-button class="tf-item-del" size="mini" type="text" status="danger" @click.stop>删除</a-button>
                    </a-popconfirm>
                  </div>
                </div>
                <a-empty v-if="!filteredRecords.length" description="暂无匹配的典型洪水场次" />
              </div>

              <div v-if="filteredRecords.length > masterPageSize" class="tf-master-pager" aria-label="典型洪水场次分页">
                <span>第 {{ masterPage }}/{{ masterTotalPages }} 页</span>
                <a-pagination
                  size="mini"
                  simple
                  :current="masterPage"
                  :page-size="masterPageSize"
                  :total="filteredRecords.length"
                  @change="(p) => masterPage = p"
                />
              </div>
            </a-card>
          </aside>

          <!-- 右栏：典型洪水全要素详情工作区 -->
          <main class="list-md-detail" aria-label="典型洪水场次详情">
            <a-card v-if="activeRecord" class="general-card" :bordered="false">
              <div class="list-md-detail-body">
                <div class="list-md-detail-header">
                  <div class="list-md-detail-header-main">
                    <div class="list-md-detail-heading">
                      <h3 class="list-md-detail-title">{{ activeRecord.name }}</h3>
                      <a-space size="mini" wrap>
                        <a-tag size="small" :color="(eventTypeMeta[activeRecord.eventType] || {}).color || 'arcoblue'">
                          {{ (eventTypeMeta[activeRecord.eventType] || {}).label || activeRecord.eventType }}
                        </a-tag>
                        <a-tag size="small" :color="(statusMeta[activeRecord.status] || {}).color || 'green'">
                          {{ (statusMeta[activeRecord.status] || {}).label || activeRecord.status }}
                        </a-tag>
                        <a-tag size="small" color="purple">洪峰 {{ activeRecord.returnPeriodFlood || activeRecord.returnPeriod }}</a-tag>
                        <a-tag size="small" color="arcoblue">雨量 {{ activeRecord.returnPeriodRain || activeRecord.returnPeriod }}</a-tag>
                        <a-tag size="small" color="cyan">潮位 {{ activeRecord.returnPeriodTide || '常遇潮汛' }}</a-tag>
                        <a-tag size="small" :color="activeRecord.dataQualityTag === '实测整编' ? 'green' : 'orange'">{{ activeRecord.dataQualityTag || '实测整编' }}</a-tag>
                      </a-space>
                    </div>

                    <a-space size="small" wrap class="list-md-detail-actions">
                      <a-button v-if="activeRecord.replayId" size="small" @click="goSourceReplay(activeRecord)">
                        查看原复盘
                      </a-button>
                      <a-button size="small" type="outline" @click="openCompareModal()">场次对比</a-button>
                      <a-button size="small" @click="openEditModal(activeRecord)">编辑</a-button>
                      <a-button size="small" @click="exportArchiveJson(activeRecord)">导出档案</a-button>
                      <a-button size="small" type="primary" @click="goDrillInQuick(activeRecord)">
                        <template #icon><icon-play-arrow /></template>
                        用于演练推演
                      </a-button>
                    </a-space>
                  </div>
                  <div class="tf-detail-meta-bar">
                    <span>编号 {{ activeRecord.code }}</span>
                    <span class="tf-meta-sep">｜</span>
                    <span>{{ activeRecord.startTime }} ~ {{ activeRecord.endTime }}（{{ activeRecord.durationHours }}h）</span>
                    <span class="tf-meta-sep">｜</span>
                    <span>{{ activeRecord.source }}</span>
                  </div>
                </div>

                <div class="list-md-detail-stack">
                  <!-- 场次概述与特征标签 -->
                  <div class="tf-summary-box">
                    <div>{{ activeRecord.summary }}</div>
                    <div class="tf-tag-row">
                      <a-tag v-for="tg in (activeRecord.tags || [])" :key="tg" size="small" bordered>{{ tg }}</a-tag>
                      <span class="dc-caption" style="margin-left:auto;">最高响应：{{ activeRecord.responsePeak }}</span>
                    </div>
                  </div>

                  <!-- 前期水情初态条（土壤湿润度 / 河网底水 / 四大水库起调水位 / 潮汛属性） -->
                  <div v-if="activeRecord.initialState" class="tf-init-strip" aria-label="前期水情初态">
                    <span class="tf-init-item"><span class="tf-init-k">前期土壤</span><strong>{{ activeRecord.initialState.soilState }}</strong>（前7d {{ activeRecord.initialState.prior7dRainMm }}mm）</span>
                    <span class="tf-init-item"><span class="tf-init-k">河网底水</span>余姚站 <strong>{{ activeRecord.initialState.yuyaoInitLevel }}m</strong></span>
                    <span class="tf-init-item"><span class="tf-init-k">四库起调</span>四明湖 <strong>{{ activeRecord.initialState.reservoirInitLevels.smh }}m</strong> · 梁辉 {{ activeRecord.initialState.reservoirInitLevels.lh }}m · 陆埠 {{ activeRecord.initialState.reservoirInitLevels.lb }}m · 双溪口 {{ activeRecord.initialState.reservoirInitLevels.sxk }}m</span>
                    <span class="tf-init-item"><span class="tf-init-k">潮汛</span><strong>{{ activeRecord.initialState.lunarDate }}</strong></span>
                  </div>

                  <!-- 4 格核心防洪特征 KPI -->
                  <div class="tf-kpi-grid" aria-label="场次核心特征指标">
                    <div class="tf-kpi-card">
                      <div class="tf-kpi-label">全市过程面雨量</div>
                      <div class="tf-kpi-val is-primary">{{ activeRecord.cityObsRainMm }}<span class="tf-kpi-unit">mm</span></div>
                      <div class="tf-kpi-sub">1h {{ activeRecord.max1hMm }} · 24h {{ activeRecord.max24hMm }} mm</div>
                    </div>
                    <div class="tf-kpi-card">
                      <div class="tf-kpi-label">余姚站最高水位</div>
                      <div class="tf-kpi-val" :class="yuyaoStatusInfo.cls">{{ activeRecord.yuyaoObsPeak }}<span class="tf-kpi-unit">m</span></div>
                      <div class="tf-kpi-sub">{{ yuyaoStatusInfo.text }}（警2.1 / 保2.6）</div>
                    </div>
                    <div class="tf-kpi-card">
                      <div class="tf-kpi-label">四明湖水库最高水位</div>
                      <div class="tf-kpi-val" :class="smhStatusInfo.cls">{{ activeRecord.smhObsPeak }}<span class="tf-kpi-unit">m</span></div>
                      <div class="tf-kpi-sub">拦蓄 {{ activeRecord.resStorageWan }} 万m³ · 削峰 {{ activeRecord.peakReductionPct }}%</div>
                    </div>
                    <div class="tf-kpi-card">
                      <div class="tf-kpi-label">外江最高潮位</div>
                      <div class="tf-kpi-val">{{ activeRecord.tidePeak }}<span class="tf-kpi-unit">m</span></div>
                      <div class="tf-kpi-sub">{{ activeRecord.tideStation }} · 顶托约 {{ activeRecord.backwaterHrs }}h</div>
                    </div>
                  </div>

                  <!-- 4 个业务明细页签（降雨过程 / 水文响应 / 工程调度与灾情 / 经验总结与相似场次） -->
                  <a-tabs v-model:active-key="activeTab" size="small" class="tf-tabs">
                <!-- TAB 1：降雨过程（融合原历史暴雨） -->
                <a-tab-pane key="rain" title="降雨过程">
                  <div class="tf-section">
                    <a-card size="small" :bordered="true">
                      <template #title>
                        <div class="tf-card-head-flex">
                          <span>逐小时面雨量与累计过程</span>
                          <a-space size="mini" wrap>
                            <a-select v-model="rainBasinKey" size="mini" :options="rainBasinOptions" style="width:190px;" />
                            <a-button size="mini" @click="openRainEditor">编辑逐时雨量</a-button>
                            <a-button size="mini" @click="triggerCsvImport">导入 CSV</a-button>
                            <a-button size="mini" @click="exportRainCsv">导出 CSV</a-button>
                          </a-space>
                        </div>
                      </template>
                      <forecast2-g2-chart
                        v-if="hourlyRainChartSpec"
                        :spec="hourlyRainChartSpec"
                        :height="245"
                        aria-label="典型洪水逐小时降雨过程图"
                      />
                      <input ref="rainCsvInput" type="file" accept=".csv,.txt" style="display:none;" @change="onRainCsvSelected" />
                    </a-card>

                    <div class="tf-two-col">
                      <a-card size="small" :bordered="true">
                        <template #title>
                          <div class="tf-card-head-flex">
                            <span>{{ rainZoneView === 'reservoir' ? '四大水库库区面雨量（库群调度视角）' : ('六大河区面雨量（中心：' + activeRecord.rainCenter + '）') }}</span>
                            <a-radio-group v-model="rainZoneView" type="button" size="mini">
                              <a-radio value="basin">六大河区</a-radio>
                              <a-radio value="reservoir">四大库区</a-radio>
                            </a-radio-group>
                          </div>
                        </template>
                        <forecast2-g2-chart
                          v-if="basinRainChartSpec"
                          :spec="basinRainChartSpec"
                          :height="220"
                          aria-label="分区面雨量分布柱图"
                        />
                      </a-card>

                      <a-card size="small" :bordered="true" :title="rainZoneView === 'reservoir' ? '四大库区降雨特征统计' : '六大河区降雨特征统计'">
                        <a-table
                          :data="activeRainZones"
                          :bordered="false"
                          :pagination="false"
                          size="small"
                          row-key="key"
                        >
                          <template #columns>
                            <a-table-column :title="rainZoneView === 'reservoir' ? '水库库区' : '河区 / 分区'" data-index="name" />
                            <a-table-column title="过程总雨量 (mm)" :width="125" align="right">
                              <template #cell="{ record }"><strong>{{ record.totalMm }}</strong></template>
                            </a-table-column>
                            <a-table-column title="最大 24h (mm)" :width="115" align="right">
                              <template #cell="{ record }">{{ record.max24hMm }}</template>
                            </a-table-column>
                          </template>
                        </a-table>
                      </a-card>
                    </div>
                  </div>
                </a-tab-pane>

                <!-- TAB 2：水文响应（融合原历史洪水） -->
                <a-tab-pane key="hydro" title="水文响应">
                  <div class="tf-section">
                    <a-card size="small" :bordered="true">
                      <template #title>
                        <div class="tf-card-head-flex">
                          <span>代表站实测过程曲线</span>
                          <a-space size="mini">
                            <a-radio-group v-model="hydroCat" type="button" size="mini">
                              <a-radio value="river">河道水位站</a-radio>
                              <a-radio value="reservoir">重点水库</a-radio>
                              <a-radio value="tide">外江潮位站</a-radio>
                            </a-radio-group>
                            <a-radio-group v-if="hydroCat === 'reservoir'" v-model="resChartView" type="button" size="mini">
                              <a-radio value="level">库水位</a-radio>
                              <a-radio value="flow">出入库流量</a-radio>
                            </a-radio-group>
                            <a-button size="mini" @click="triggerHydroCsvImport">导入 CSV</a-button>
                            <a-button size="mini" @click="exportHydroCsv">导出 CSV</a-button>
                          </a-space>
                        </div>
                      </template>
                      <input ref="hydroCsvInput" type="file" accept=".csv,.txt" style="display:none;" @change="onHydroCsvSelected" />

                      <div class="tf-station-pills">
                        <button
                          v-for="st in hydroStationsByCat"
                          :key="st.key"
                          type="button"
                          class="tf-station-pill"
                          :class="{ 'is-active': activeHydroStation && activeHydroStation.key === st.key }"
                          @click="hydroStationKey = st.key"
                        >
                          <span>{{ st.name }}</span>
                          <strong>{{ st.peakVal }}m</strong>
                        </button>
                      </div>

                      <forecast2-g2-chart
                        v-if="hydroChartSpec"
                        :spec="hydroChartSpec"
                        :height="245"
                        aria-label="代表站实测水文响应过程图"
                      />
                    </a-card>

                    <a-card size="small" :bordered="true">
                      <template #title>
                        <div class="tf-card-head-flex">
                          <span>水文特征要素统计（{{ filteredHydroStations.length }} 站）</span>
                          <a-space size="mini" wrap>
                            <a-select v-model="hydroTableCat" size="mini" style="width:116px;">
                              <a-option value="all">全部类别</a-option>
                              <a-option value="river">河道水位站</a-option>
                              <a-option value="reservoir">重点水库</a-option>
                              <a-option value="tide">外江潮位站</a-option>
                            </a-select>
                            <a-input-search v-model="hydroSearch" size="mini" allow-clear placeholder="搜索站点名称" style="width:150px;" />
                            <a-button size="mini" type="outline" @click="openHydroAddModal">补录测站</a-button>
                          </a-space>
                        </div>
                      </template>
                      <a-table
                        :data="filteredHydroStations"
                        :bordered="false"
                        :scroll="{ x: 760 }"
                        :pagination="hydroTablePagination"
                        :row-class="(rec) => (activeHydroStation && rec && rec.key === activeHydroStation.key ? 'tf-row-active' : '')"
                        @page-change="(p) => hydroPage = p"
                        @page-size-change="(sz) => { hydroPageSize = sz; hydroPage = 1 }"
                        size="small"
                        row-key="key"
                      >
                        <template #columns>
                          <a-table-column title="站点名称" :width="120">
                            <template #cell="{ record }"><strong>{{ record.name }}</strong></template>
                          </a-table-column>
                          <a-table-column title="类别" :width="92">
                            <template #cell="{ record }">
                              <a-tag size="small" :color="record.category === 'reservoir' ? 'arcoblue' : (record.category === 'tide' ? 'purple' : 'green')">
                                {{ record.categoryLabel }}
                              </a-tag>
                            </template>
                          </a-table-column>
                          <a-table-column title="起涨 / 峰值" :width="115">
                            <template #cell="{ record }">
                              {{ record.startVal }} → <strong>{{ record.peakVal }} {{ record.unit }}</strong>
                            </template>
                          </a-table-column>
                          <a-table-column title="峰现时刻" :width="110">
                            <template #cell="{ record }">{{ String(record.peakTime || '').slice(5, 16) }}</template>
                          </a-table-column>
                          <a-table-column title="特征基准" data-index="warnLabel" />
                          <a-table-column title="超警 / 顶托" :width="88" align="right">
                            <template #cell="{ record }">{{ record.overWarnHrs || 0 }} h</template>
                          </a-table-column>
                          <a-table-column title="资料性质" :width="86">
                            <template #cell="{ record }">
                              <a-tag size="small" :color="record.seriesSource === '概化推算' ? 'orange' : 'green'">{{ record.seriesSource || record.quality || '实测整编' }}</a-tag>
                            </template>
                          </a-table-column>
                          <a-table-column title="操作" :width="76" align="right">
                            <template #cell="{ record }">
                              <a-button size="mini" type="text" @click="pickHydroStation(record)">看过程</a-button>
                            </template>
                          </a-table-column>
                        </template>
                      </a-table>
                    </a-card>
                  </div>
                </a-tab-pane>

                <!-- TAB 3：工程调度与灾情 -->
                <a-tab-pane key="dispatch" title="工程调度与灾情">
                  <div class="tf-section">
                    <a-card size="small" :bordered="true">
                      <template #title>
                        <div class="tf-card-head-flex">
                          <span>骨干工程调度运行汇总（{{ filteredDispatchList.length }} 座）</span>
                          <a-space size="mini" wrap>
                            <a-radio-group v-model="dispatchTypeFilter" type="button" size="mini">
                              <a-radio value="all">全部</a-radio>
                              <a-radio value="reservoir">水库</a-radio>
                              <a-radio value="sluice">水闸</a-radio>
                              <a-radio value="pump">泵站</a-radio>
                            </a-radio-group>
                            <a-button size="mini" type="outline" @click="openDispatchAddModal">新增工程记录</a-button>
                          </a-space>
                        </div>
                      </template>
                      <a-table
                        :data="filteredDispatchList"
                        :bordered="false"
                        :scroll="{ x: 780 }"
                        :pagination="dispatchTablePagination"
                        @page-change="(p) => dispatchPage = p"
                        @page-size-change="(sz) => { dispatchPageSize = sz; dispatchPage = 1 }"
                        size="small"
                        row-key="id"
                      >
                        <template #columns>
                          <a-table-column title="工程名称" :width="135">
                            <template #cell="{ record }"><strong>{{ record.projName }}</strong></template>
                          </a-table-column>
                          <a-table-column title="类型" :width="72">
                            <template #cell="{ record }">
                              <a-tag size="small" :color="projTypeColor(record.projType)">{{ projTypeLabel(record.projType) }}</a-tag>
                            </template>
                          </a-table-column>
                          <a-table-column title="启闭次数" :width="84" align="right">
                            <template #cell="{ record }">{{ record.opCount }} 次</template>
                          </a-table-column>
                          <a-table-column title="最大流量" :width="102" align="right">
                            <template #cell="{ record }">{{ record.maxFlow }} m³/s</template>
                          </a-table-column>
                          <a-table-column title="累计下泄/排量" :width="115" align="right">
                            <template #cell="{ record }"><strong>{{ record.totalVol }}</strong> 万m³</template>
                          </a-table-column>
                          <a-table-column title="演练带入参数" :width="142">
                            <template #cell="{ record }"><span class="dc-caption">{{ dispatchParamLabel(record) }}</span></template>
                          </a-table-column>
                          <a-table-column title="调度要点与备注" data-index="note" />
                          <a-table-column title="操作" :width="60" align="right">
                            <template #cell="{ record }">
                              <a-popconfirm content="确认删除该条记录？" type="warning" @ok="removeDispatchRow(record)">
                                <a-button size="mini" type="text" status="danger">删除</a-button>
                              </a-popconfirm>
                            </template>
                          </a-table-column>
                        </template>
                      </a-table>
                    </a-card>

                    <a-card v-if="activeRecord.warningRecords && activeRecord.warningRecords.length" size="small" :bordered="true" :title="'历史告警记录（' + activeRecord.warningRecords.length + ' 条）'">
                      <a-table :data="activeRecord.warningRecords" :bordered="false" :pagination="false" size="small" row-key="id">
                        <template #columns>
                          <a-table-column title="预警类别" data-index="category" :width="102" />
                          <a-table-column title="预警等级" :width="96">
                            <template #cell="{ record }">
                              <a-tag size="small" :color="record.levelColor || 'orange'">{{ record.level }}</a-tag>
                            </template>
                          </a-table-column>
                          <a-table-column title="发布单位" data-index="publisher" :width="122" />
                          <a-table-column title="有效时段" data-index="timeRange" :width="210" ellipsis tooltip />
                          <a-table-column title="预警内容" data-index="text" ellipsis tooltip />
                        </template>
                      </a-table>
                    </a-card>

                    <a-card size="small" :bordered="true" title="应急响应与洪涝影响摘要">
                      <a-descriptions :column="2" bordered size="small">
                        <a-descriptions-item label="最高应急响应">{{ activeRecord.responsePeak }}</a-descriptions-item>
                        <a-descriptions-item label="归档登记">{{ activeRecord.archivedBy }} · {{ activeRecord.archivedAt }}</a-descriptions-item>
                        <a-descriptions-item label="主要受影响区域" :span="2">{{ activeRecord.impactSummary.affectedArea }}</a-descriptions-item>
                        <a-descriptions-item label="积水与退水情况" :span="2">{{ activeRecord.impactSummary.maxFloodDepth }}</a-descriptions-item>
                        <a-descriptions-item label="工程减灾效益" :span="2">{{ activeRecord.impactSummary.benefitNote }}</a-descriptions-item>
                      </a-descriptions>
                    </a-card>
                  </div>
                </a-tab-pane>

                <!-- TAB 4：经验总结与相似场次 -->
                <a-tab-pane key="lessons" title="经验总结与相似场次">
                  <div class="tf-section">
                    <a-card size="small" :bordered="true">
                      <template #title>
                        <div class="tf-card-head-flex">
                          <span>防洪调度经验与模型率定建议</span>
                          <a-button size="mini" type="outline" @click="openLessonModal">编辑经验</a-button>
                        </div>
                      </template>
                      <div class="tf-lesson-grid">
                        <div class="tf-lesson-card">
                          <div class="tf-lesson-title"><span class="tf-lesson-dot" style="background:#165DFF;"></span>雨情与产汇流特征</div>
                          <div class="tf-lesson-body">{{ activeRecord.lessons.rainFeature }}</div>
                        </div>
                        <div class="tf-lesson-card">
                          <div class="tf-lesson-title"><span class="tf-lesson-dot" style="background:#00B42A;"></span>有效调度亮点</div>
                          <div class="tf-lesson-body">{{ activeRecord.lessons.dispatchHighlight }}</div>
                        </div>
                        <div class="tf-lesson-card">
                          <div class="tf-lesson-title"><span class="tf-lesson-dot" style="background:#FF7D00;"></span>薄弱环节与问题</div>
                          <div class="tf-lesson-body">{{ activeRecord.lessons.weakPoints }}</div>
                        </div>
                        <div class="tf-lesson-card">
                          <div class="tf-lesson-title"><span class="tf-lesson-dot" style="background:#722ED1;"></span>模型率定与预案建议</div>
                          <div class="tf-lesson-body">{{ activeRecord.lessons.modelAdvice }}</div>
                        </div>
                      </div>
                    </a-card>

                    <a-card size="small" :bordered="true">
                      <template #title>
                        <div class="tf-card-head-flex">
                          <span>历史相似典型洪水匹配（共 {{ similarFloods.length }} 场）</span>
                          <a-radio-group v-model="similarMode" type="button" size="mini">
                            <a-radio value="current">按当前场次</a-radio>
                            <a-radio value="custom">按水雨潮条件检索</a-radio>
                          </a-radio-group>
                        </div>
                      </template>
                      <div v-if="similarMode === 'custom'" class="tf-sim-query-bar">
                        <a-select v-model="customQuery.eventType" size="mini" style="width:116px;">
                          <a-option value="typhoon">台风型</a-option>
                          <a-option value="meiyu">梅雨型</a-option>
                          <a-option value="convective">短历时强对流</a-option>
                        </a-select>
                        <span class="dc-caption">面雨量</span>
                        <a-input-number v-model="customQuery.cityObsRainMm" size="mini" :min="20" :max="500" :step="10" style="width:94px;"><template #suffix>mm</template></a-input-number>
                        <span class="dc-caption">历时</span>
                        <a-input-number v-model="customQuery.durationHours" size="mini" :min="6" :max="168" :step="6" style="width:82px;"><template #suffix>h</template></a-input-number>
                        <span class="dc-caption">余姚峰</span>
                        <a-input-number v-model="customQuery.yuyaoObsPeak" size="mini" :min="1.2" :max="4.0" :step="0.1" :precision="2" style="width:86px;"><template #suffix>m</template></a-input-number>
                        <span class="dc-caption">潮位</span>
                        <a-input-number v-model="customQuery.tidePeak" size="mini" :min="1.8" :max="4.2" :step="0.1" :precision="2" style="width:86px;"><template #suffix>m</template></a-input-number>
                      </div>
                      <a-table
                        :data="similarFloods"
                        :bordered="false"
                        :scroll="{ x: 760 }"
                        :pagination="similarTablePagination"
                        @page-change="(p) => similarPage = p"
                        @page-size-change="(sz) => { similarPageSize = sz; similarPage = 1 }"
                        size="small"
                        row-key="id"
                      >
                        <template #columns>
                          <a-table-column title="相似度" :width="68" align="center">
                            <template #cell="{ record }">
                              <span
                                class="tf-sim-score"
                                :class="record.similarity >= 78 ? 'is-high' : (record.similarity >= 60 ? 'is-mid' : 'is-low')"
                              >{{ record.similarity }}%</span>
                            </template>
                          </a-table-column>
                          <a-table-column title="相似典型场次" :width="200">
                            <template #cell="{ record }">
                              <strong>{{ record.name }}</strong>
                              <div class="dc-caption">{{ record.reasonText }}</div>
                            </template>
                          </a-table-column>
                          <a-table-column title="成因" :width="84">
                            <template #cell="{ record }">
                              <a-tag size="small" :color="(eventTypeMeta[record.eventType] || {}).color || 'arcoblue'">
                                {{ (eventTypeMeta[record.eventType] || {}).label }}
                              </a-tag>
                            </template>
                          </a-table-column>
                          <a-table-column title="面雨量" :width="82" align="right">
                            <template #cell="{ record }">{{ record.cityObsRainMm }} mm</template>
                          </a-table-column>
                          <a-table-column title="历时" :width="56" align="right">
                            <template #cell="{ record }">{{ record.durationHours }}h</template>
                          </a-table-column>
                          <a-table-column title="余姚峰" :width="70" align="right">
                            <template #cell="{ record }"><strong>{{ record.yuyaoObsPeak }}m</strong></template>
                          </a-table-column>
                          <a-table-column title="潮位" :width="66" align="right">
                            <template #cell="{ record }">{{ record.tidePeak }}m</template>
                          </a-table-column>
                          <a-table-column title="操作" :width="102" align="right" fixed="right">
                            <template #cell="{ record }">
                              <a-space size="mini">
                                <a-button size="mini" type="text" @click="openCompareModal(record.id)">对比</a-button>
                                <a-button size="mini" type="text" @click="selectRecord(record.id)">查看</a-button>
                              </a-space>
                            </template>
                          </a-table-column>
                        </template>
                      </a-table>
                    </a-card>
                  </div>
                </a-tab-pane>
                  </a-tabs>
                </div>
              </div>
            </a-card>

            <a-card v-else class="general-card" :bordered="false">
              <div class="list-md-detail-empty">
                <a-empty description="请选择或新建典型洪水场次" />
              </div>
            </a-card>
          </main>
        </div>

        <!-- 弹窗1：新建 / 编辑典型洪水场次 -->
        <a-modal
          v-model:visible="eventModal.visible"
          :title="eventModal.isEdit ? '编辑典型洪水场次' : '新建典型洪水场次'"
          width="660px"
          ok-text="保存场次"
          @ok="submitEventModal"
        >
          <a-form v-if="eventModal.form" layout="vertical" size="small">
            <a-row :gutter="12">
              <a-col :span="14">
                <a-form-item label="场次名称" required>
                  <a-input v-model="eventModal.form.name" placeholder="例如：2025·8·12 台风「XX」流域洪水" />
                </a-form-item>
              </a-col>
              <a-col :span="10">
                <a-form-item label="档案编号">
                  <a-input v-model="eventModal.form.code" placeholder="如 TF-2026-06" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="8">
                <a-form-item label="成因类型" required>
                  <a-select v-model="eventModal.form.eventType">
                    <a-option value="typhoon">台风型</a-option>
                    <a-option value="meiyu">梅雨型</a-option>
                    <a-option value="convective">短历时强对流</a-option>
                    <a-option value="rainstorm">流域暴雨型</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="数据来源">
                  <a-select v-model="eventModal.form.source">
                    <a-option v-for="s in sourceOptions" :key="s" :value="s">{{ s }}</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="可用状态">
                  <a-select v-model="eventModal.form.status">
                    <a-option value="available">可复用</a-option>
                    <a-option value="checking">待校核</a-option>
                    <a-option value="archived">已封存</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="开始时间" required>
                  <a-date-picker v-model="eventModal.form.startTime" show-time format="YYYY-MM-DD HH:mm" value-format="YYYY-MM-DD HH:mm" style="width:100%;" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="结束时间" required>
                  <a-date-picker v-model="eventModal.form.endTime" show-time format="YYYY-MM-DD HH:mm" value-format="YYYY-MM-DD HH:mm" style="width:100%;" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="6">
                <a-form-item label="全市面雨量 (mm)" required>
                  <a-input-number v-model="eventModal.form.cityObsRainMm" :min="0" :max="800" :step="5" :precision="1" style="width:100%;" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="余姚最高水位 (m)">
                  <a-input-number v-model="eventModal.form.yuyaoObsPeak" :min="0.5" :max="4.5" :step="0.05" :precision="2" style="width:100%;" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="四明湖最高水位 (m)">
                  <a-input-number v-model="eventModal.form.smhObsPeak" :min="12" :max="18.5" :step="0.05" :precision="2" style="width:100%;" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="外江最高潮位 (m)">
                  <a-input-number v-model="eventModal.form.tidePeak" :min="1.0" :max="4.5" :step="0.05" :precision="2" style="width:100%;" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="8">
                <a-form-item label="降雨重现期">
                  <a-input v-model="eventModal.form.returnPeriodRain" placeholder="如 约20年一遇" />
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="洪峰水位重现期">
                  <a-input v-model="eventModal.form.returnPeriodFlood" placeholder="如 约20年一遇" />
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="外江潮位重现期">
                  <a-input v-model="eventModal.form.returnPeriodTide" placeholder="如 约10年一遇" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="6">
                <a-form-item label="前期土壤状态">
                  <a-select v-model="eventModal.form.soilState">
                    <a-option value="饱和">饱和</a-option>
                    <a-option value="湿润">湿润</a-option>
                    <a-option value="偏干">偏干</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="余姚起涨底水 (m)">
                  <a-input-number v-model="eventModal.form.yuyaoInitLevel" :min="0.8" :max="2.5" :step="0.05" :precision="2" style="width:100%;" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="四明湖起调 (m)">
                  <a-input-number v-model="eventModal.form.smhInitLevel" :min="12" :max="17" :step="0.05" :precision="2" style="width:100%;" />
                </a-form-item>
              </a-col>
              <a-col :span="6">
                <a-form-item label="潮汛特征">
                  <a-input v-model="eventModal.form.lunarDate" placeholder="如 天文大潮" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="最高应急响应">
                  <a-input v-model="eventModal.form.responsePeak" placeholder="如 余姚市防指 Ⅱ 级应急响应" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="特征标签（逗号分隔）">
                  <a-input v-model="eventModal.form.tagsText" placeholder="台风倒槽, 天文大潮顶托" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="场次概述" style="margin-bottom:0;">
              <a-textarea v-model="eventModal.form.summary" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="简述该场次暴雨洪水成因、核心极值与防洪防御特征" />
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 弹窗2：编辑逐小时面雨量 -->
        <a-modal v-model:visible="rainEditModal.visible" title="编辑逐小时全市面雨量" width="580px" ok-text="保存并重算" @ok="saveRainEditor">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-size:12px;color:var(--color-text-2);">
            <span>共 {{ rainEditModal.rows.length }} 个时段</span>
            <span>合计 <strong>{{ rainEditSum.totalMm }}</strong> mm ｜ 最大 1h <strong>{{ rainEditSum.max1hMm }}</strong> mm ｜ 最大 24h <strong>{{ rainEditSum.max24hMm }}</strong> mm</span>
          </div>
          <a-table
            :data="rainEditModal.rows"
            :bordered="true"
            :pagination="rainEditPagination"
            @page-change="(p) => rainEditModal.page = p"
            @page-size-change="(sz) => { rainEditModal.pageSize = sz; rainEditModal.page = 1 }"
            size="small"
            row-key="hour"
          >
            <template #columns>
              <a-table-column title="时段" :width="64" align="center">
                <template #cell="{ record }">+{{ record.hour }}h</template>
              </a-table-column>
              <a-table-column title="时间" data-index="time" />
              <a-table-column title="面雨量 (mm)" :width="150">
                <template #cell="{ record }">
                  <a-input-number v-model="record.mm" size="mini" :min="0" :max="150" :step="0.5" :precision="1" style="width:120px;" />
                </template>
              </a-table-column>
            </template>
          </a-table>
        </a-modal>

        <!-- 弹窗3：补录水文响应测站 -->
        <a-modal v-model:visible="hydroAddModal.visible" title="补录代表站水文响应" width="500px" ok-text="添加测站" @ok="submitHydroAdd">
          <a-form layout="vertical" size="small">
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="测站名称" required>
                  <a-input v-model="hydroAddModal.name" placeholder="如 菁江渡站 / 河姆渡站" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="测站编码">
                  <a-input v-model="hydroAddModal.code" placeholder="选填，默认自动生成" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="站点类别">
                  <a-select v-model="hydroAddModal.category">
                    <a-option value="river">河道水位站</a-option>
                    <a-option value="reservoir">重点水库</a-option>
                    <a-option value="tide">外江潮位站</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="资料质量">
                  <a-select v-model="hydroAddModal.quality">
                    <a-option value="已整编">已整编</a-option>
                    <a-option value="待校核">待校核</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="起涨水位 (m)"><a-input-number v-model="hydroAddModal.startVal" :step="0.05" :precision="2" style="width:100%;" /></a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="实测最高水位 (m)"><a-input-number v-model="hydroAddModal.peakVal" :step="0.05" :precision="2" style="width:100%;" /></a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="12">
                <a-form-item label="警戒 / 汛限水位 (m)" style="margin-bottom:0;"><a-input-number v-model="hydroAddModal.warn" :step="0.05" :precision="2" style="width:100%;" /></a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="保证 / 防洪高水位 (m)" style="margin-bottom:0;"><a-input-number v-model="hydroAddModal.ensure" :step="0.05" :precision="2" style="width:100%;" /></a-form-item>
              </a-col>
            </a-row>
          </a-form>
        </a-modal>

        <!-- 弹窗4：新增工程调度记录 -->
        <a-modal v-model:visible="dispatchAddModal.visible" title="新增骨干工程调度记录" width="500px" ok-text="添加" @ok="submitDispatchAdd">
          <a-form layout="vertical" size="small">
            <a-row :gutter="12">
              <a-col :span="14">
                <a-form-item label="工程名称" required><a-input v-model="dispatchAddModal.projName" placeholder="如 临海浦闸 / 慈江泵站" /></a-form-item>
              </a-col>
              <a-col :span="10">
                <a-form-item label="工程类型">
                  <a-select v-model="dispatchAddModal.projType">
                    <a-option value="reservoir">水库</a-option>
                    <a-option value="sluice">水闸</a-option>
                    <a-option value="pump">泵站</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="12">
              <a-col :span="8">
                <a-form-item label="启闭次数"><a-input-number v-model="dispatchAddModal.opCount" :min="1" :max="50" style="width:100%;" /></a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="最大流量 (m³/s)"><a-input-number v-model="dispatchAddModal.maxFlow" :min="0" :max="2000" :step="5" style="width:100%;" /></a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="累计水量 (万m³)"><a-input-number v-model="dispatchAddModal.totalVol" :min="0" :max="20000" :step="10" style="width:100%;" /></a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="调度要点与备注" style="margin-bottom:0;">
              <a-textarea v-model="dispatchAddModal.note" :auto-size="{ minRows: 2, maxRows: 3 }" placeholder="简述预泄/拦蓄/抢排关键措施" />
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 弹窗5：编辑经验总结 -->
        <a-modal v-model:visible="lessonModal.visible" title="编辑复盘经验与模型率定建议" width="600px" ok-text="保存经验" @ok="saveLessonModal">
          <a-form layout="vertical" size="small">
            <a-form-item label="雨情与产汇流特征">
              <a-textarea v-model="lessonModal.form.rainFeature" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
            <a-form-item label="有效调度亮点">
              <a-textarea v-model="lessonModal.form.dispatchHighlight" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
            <a-form-item label="薄弱环节与问题">
              <a-textarea v-model="lessonModal.form.weakPoints" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
            <a-form-item label="模型率定与预案建议" style="margin-bottom:0;">
              <a-textarea v-model="lessonModal.form.modelAdvice" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 弹窗6：两场典型洪水同屏对比 -->
        <a-modal v-model:visible="compareModal.visible" title="典型洪水场次同屏对比" width="960px" :footer="false" :unmount-on-close="true">
          <template v-if="activeRecord && compareTargetRecord">
            <div class="tf-cmp-bar">
              <span>基准场次：<strong>{{ activeRecord.name }}</strong></span>
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="dc-caption">对比场次：</span>
                <a-select v-model="compareModal.targetId" :options="compareOptions" allow-search size="small" style="width:320px;" />
              </div>
            </div>

            <a-table
              :data="[
                { item: '成因与历时', a: ((eventTypeMeta[activeRecord.eventType] || {}).label || '') + ' · ' + activeRecord.durationHours + 'h', b: ((eventTypeMeta[compareTargetRecord.eventType] || {}).label || '') + ' · ' + compareTargetRecord.durationHours + 'h' },
                { item: '面雨量 / 1h / 24h', a: activeRecord.cityObsRainMm + ' / ' + activeRecord.max1hMm + ' / ' + activeRecord.max24hMm + ' mm', b: compareTargetRecord.cityObsRainMm + ' / ' + compareTargetRecord.max1hMm + ' / ' + compareTargetRecord.max24hMm + ' mm' },
                { item: '分口径重现期（雨/洪/潮）', a: (activeRecord.returnPeriodRain || '—') + ' / ' + (activeRecord.returnPeriodFlood || '—') + ' / ' + (activeRecord.returnPeriodTide || '—'), b: (compareTargetRecord.returnPeriodRain || '—') + ' / ' + (compareTargetRecord.returnPeriodFlood || '—') + ' / ' + (compareTargetRecord.returnPeriodTide || '—') },
                { item: '前期初态（土壤 / 余姚底水 / 四明湖起调）', a: (activeRecord.initialState.soilState) + ' / ' + activeRecord.initialState.yuyaoInitLevel + 'm / ' + activeRecord.initialState.reservoirInitLevels.smh + 'm', b: (compareTargetRecord.initialState.soilState) + ' / ' + compareTargetRecord.initialState.yuyaoInitLevel + 'm / ' + compareTargetRecord.initialState.reservoirInitLevels.smh + 'm' },
                { item: '余姚站最高 / 四明湖最高 / 外江潮位', a: activeRecord.yuyaoObsPeak + 'm / ' + activeRecord.smhObsPeak + 'm / ' + activeRecord.tidePeak + 'm（顶托' + activeRecord.backwaterHrs + 'h）', b: compareTargetRecord.yuyaoObsPeak + 'm / ' + compareTargetRecord.smhObsPeak + 'm / ' + compareTargetRecord.tidePeak + 'm（顶托' + compareTargetRecord.backwaterHrs + 'h）' },
                { item: '库群拦蓄 / 削峰率 / 最高响应', a: activeRecord.resStorageWan + ' 万m³ · ' + activeRecord.peakReductionPct + '% · ' + activeRecord.responsePeak, b: compareTargetRecord.resStorageWan + ' 万m³ · ' + compareTargetRecord.peakReductionPct + '% · ' + compareTargetRecord.responsePeak },
              ]"
              :bordered="true"
              :pagination="false"
              size="small"
              style="margin-bottom:12px;"
            >
              <template #columns>
                <a-table-column title="对照指标" data-index="item" :width="210" />
                <a-table-column :title="activeRecord.name" data-index="a" />
                <a-table-column :title="compareTargetRecord.name" data-index="b" />
              </template>
            </a-table>

            <a-card size="small" :bordered="true" style="margin-bottom:12px;">
              <template #title>
                <div class="tf-card-head-flex">
                  <span>双场次过程线叠加对比（按相对历时对齐）</span>
                  <a-radio-group v-model="compareModal.chartMode" type="button" size="mini">
                    <a-radio value="rain">逐时面雨量</a-radio>
                    <a-radio value="yuyao">余姚站水位</a-radio>
                    <a-radio value="smh">四明湖水位</a-radio>
                    <a-radio value="tide">外江潮位</a-radio>
                  </a-radio-group>
                </div>
              </template>
              <forecast2-g2-chart v-if="compareChartSpec" :spec="compareChartSpec" :height="235" aria-label="两场典型洪水过程线对比图" />
            </a-card>

            <div class="tf-lesson-grid">
              <div class="tf-lesson-card">
                <div class="tf-lesson-title">{{ activeRecord.name }} · 调度亮点与问题</div>
                <div class="tf-lesson-body"><strong>亮点：</strong>{{ activeRecord.lessons.dispatchHighlight }}
<strong>问题：</strong>{{ activeRecord.lessons.weakPoints }}</div>
              </div>
              <div class="tf-lesson-card">
                <div class="tf-lesson-title">{{ compareTargetRecord.name }} · 调度亮点与问题</div>
                <div class="tf-lesson-body"><strong>亮点：</strong>{{ compareTargetRecord.lessons.dispatchHighlight }}
<strong>问题：</strong>{{ compareTargetRecord.lessons.weakPoints }}</div>
              </div>
            </div>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'preparation/typical-floods',
    title: '典型洪水场次',
    pageComponent: Page,
    breadcrumb: true,
  })
})()
