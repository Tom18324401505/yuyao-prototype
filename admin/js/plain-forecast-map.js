;(function () {
  const kinds = {
    station: { label: '水文测站', color: '#237fba', group: 'monitor' },
    tide: { label: '潮位测站', color: '#8352c0', group: 'monitor' },
    reservoir: { label: '水库', color: '#307b79', group: 'monitor' },
    sluice: { label: '水闸', color: '#a15a24', group: 'plan' },
    pump: { label: '泵站', color: '#b04a69', group: 'plan' },
  }
  const layerGroups = [
    { key: 'plan', label: '工程区划', keys: ['sluice', 'pump'] },
    { key: 'monitor', label: '多源监测', keys: ['reservoir', 'station', 'tide'] },
  ]
  const legendBlocks = [
    { title: '水文测站', items: [{ color: '#237fba', text: '水位 / 流量 / 雨量' }] },
    { title: '潮位测站', items: [{ color: '#8352c0', text: '潮位' }] },
    { title: '水库', items: [{ color: '#307b79', text: '库区工程' }] },
    { title: '水闸', items: [{ color: '#a15a24', text: '闸站' }] },
    { title: '泵站', items: [{ color: '#b04a69', text: '排水泵站' }] },
  ]
  const metrics = { level: ['水位', 'm'], flow: ['流量', 'm³/s'], rain: ['雨量', 'mm'], velocity: ['流速', 'm/s'] }
  const dataset = () => window.HydrologyDataset
  const numeric = value => value !== '' && value != null && Number.isFinite(Number(value))
  const pair = (lat, lng) => numeric(lat) && numeric(lng) && +lat >= 29.4 && +lat <= 30.65 && +lng >= 120.5 && +lng <= 122 ? [+lat, +lng] : null
  const latestDay = () => dataset()?.TODAY || ''
  const labels = item => [item.name, item.code, item.place].filter(Boolean).join(' · ')

  function objects() {
    const records = window.MonitoringPrepStore?.loadStations([]) || []
    const stations = records.flatMap(row => {
      const coordinates = pair(row.lat, row.lng)
      const types = [...new Set((row.devices || []).filter(device => device.adopted !== 'no').map(device => device.type).filter(type => metrics[type]))]
      if (!coordinates || row.visible === false || !row.code || !types.length) return []
      const kind = dataset()?.sites.typeOf(row) === 'tide' ? 'tide' : 'station'
      return [{ id: 'station:' + row.code, code: row.code, name: row.name, kind, place: row.town, coordinates, types }]
    })
    const importer = window.WaterAssetImport?.pumps || []
    const imports = new Map(importer.filter(row => row.code).map(row => [row.code, row]))
    const archives = window.EngineeringArchive?.loadActive() || []
    const used = new Set()
    const engineering = archives.flatMap(row => {
      if (!['pump', 'reservoir', 'sluice'].includes(row.type)) return []
      const imported = row.type === 'pump' && imports.get(row.code)
      const coordinates = pair(row.latitude ?? row.lat, row.longitude ?? row.lng) || (imported && pair(imported.latitude, imported.longitude))
      if (!coordinates) return []
      if (imported) used.add(row.code)
      return [{ id: 'engineering:' + row.type + ':' + row.id, code: row.code, name: row.name, kind: row.type, coordinates,
        place: row.location || row.district, archiveStatus: window.EngineeringArchive.runStatusMap[row.runStatus] || row.runStatus || '',
        href: './engineering-detail.html?type=' + encodeURIComponent(row.type) + '&id=' + encodeURIComponent(row.id) }]
    })
    importer.forEach(row => {
      const coordinates = pair(row.latitude, row.longitude)
      if (!row.code || used.has(row.code) || !coordinates) return
      engineering.push({ id: 'pump:' + row.code, code: row.code, name: row.name, kind: 'pump', coordinates,
        place: row.location || row.district, archiveStatus: row.runStatus || '' })
    })
    return [...new Map([...stations, ...engineering].map(row => [row.id, row])).values()]
  }

  function readings(item, at) {
    const day = String(at || '').slice(0, 10) || latestDay()
    const time = String(at || '').slice(11, 16)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > latestDay() || !dataset()) return (item.types || []).map(type => ({ label: metrics[type][0], unit: metrics[type][1], value: null, time: '' }))
    const cutoff = time || '23:59'
    return (item.types || []).map(type => {
      const series = dataset().sites.series(item.code, type, day, day, 60)
      const rows = series.map(row => {
        const date = new Date(row.ts), hhmm = [date.getHours(), date.getMinutes()].map(part => String(part).padStart(2, '0')).join(':')
        return { ...row, hhmm }
      })
      const latest = rows.findLast(row => row.hhmm <= cutoff && numeric(row.value))
      return { label: metrics[type][0], unit: metrics[type][1], value: latest?.value ?? null, time: latest ? day + ' ' + latest.hhmm : '' }
    })
  }

  window.PlainForecastMapData = { objects, readings }
  window.PlainForecastMap = {
    props: { startTime: String },
    data: () => ({
      objects: [], selected: null, selection: '', activeKinds: Object.keys(kinds), kinds, layerGroups, legendBlocks,
      ready: false, latest: false, openPanel: '', toolQuery: '', toolHits: [], measureMode: '', measureHint: '',
    }),
    computed: {
      options() { return this.objects.map(item => ({ label: labels(item), value: item.id })) },
      selectedReadings() { return this.selected ? readings(this.selected, this.latest ? '' : this.startTime) : [] },
    },
    mounted() {
      if (!window.L || !window.PlainMapBoundaries) return
      this.objects = objects()
      this.map = Vue.markRaw(L.map(this.$refs.map, { zoomControl: false, minZoom: 8, maxZoom: 17 }))
      this.markers = new Map()
      this.measureLayer = Vue.markRaw(L.layerGroup().addTo(this.map))
      this.measurePoints = []
      const shapes = window.PlainMapBoundaries
      L.geoJSON(shapes.towns, { interactive: false, style: { color: '#6f9297', weight: 1, dashArray: '4 4', fillColor: '#c4e0d9', fillOpacity: 0.6 } }).addTo(this.map)
      this.city = Vue.markRaw(L.geoJSON(shapes.city, { interactive: false, style: { color: '#356c70', weight: 2, fill: false } }).addTo(this.map))
      this.addRivers()
      L.control.zoom({ position: 'bottomright' }).addTo(this.map)
      L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(this.map)
      this.layers = Vue.markRaw(L.layerGroup().addTo(this.map))
      this.map.on('click', event => this.onMeasureClick(event))
      this.fit()
      this.drawMarkers()
      this.observer = new ResizeObserver(() => this.map.invalidateSize({ pan: false }))
      this.observer.observe(this.$refs.map)
      this.ready = true
    },
    beforeUnmount() { this.observer?.disconnect(); this.map?.remove() },
    methods: {
      addRivers() {
        const records = window.SpatialArchive?.data?.rivers || []
        records.forEach(row => {
          if (row.geometry?.type === 'LineString' || row.geometry?.type === 'MultiLineString') {
            L.geoJSON(row.geometry, { interactive: false, style: { color: '#58a3cb', weight: 2, opacity: 0.8 } }).addTo(this.map)
          }
        })
      },
      fit() { this.map?.fitBounds(this.city.getBounds(), { padding: [24, 24] }) },
      drawMarkers() {
        this.layers.clearLayers()
        this.markers.clear()
        for (const item of this.objects) {
          if (!this.activeKinds.includes(item.kind)) continue
          const icon = L.divIcon({ className: 'pf-map-pin', iconSize: [19, 19], iconAnchor: [9, 9] })
          const marker = L.marker(item.coordinates, { icon, title: labels(item), keyboard: true, alt: labels(item) })
          marker.on('click', () => this.choose(item.id, false))
          this.layers.addLayer(marker)
          const element = marker.getElement()
          element.style.setProperty('--pin', kinds[item.kind].color)
          element.classList.toggle('is-selected', this.selection === item.id)
          element.setAttribute('aria-label', labels(item))
          this.markers.set(item.id, marker)
        }
      },
      setLayers(values) { this.activeKinds = values; this.drawMarkers() },
      toggleKind(kind) {
        const next = this.activeKinds.includes(kind) ? this.activeKinds.filter(item => item !== kind) : this.activeKinds.concat(kind)
        this.setLayers(next)
      },
      toggleGroup(group) {
        const keys = group.keys
        const allOn = keys.every(key => this.activeKinds.includes(key))
        const next = allOn ? this.activeKinds.filter(key => !keys.includes(key)) : [...new Set(this.activeKinds.concat(keys))]
        this.setLayers(next)
      },
      choose(id, center = true) {
        const item = this.objects.find(row => row.id === id)
        const previous = this.markers.get(this.selection)
        previous?.getElement()?.classList.remove('is-selected')
        previous?.setZIndexOffset(0)
        this.selected = item || null
        this.selection = item?.id || ''
        if (!item) return
        if (!this.activeKinds.includes(item.kind)) { this.activeKinds.push(item.kind); this.drawMarkers() }
        const marker = this.markers.get(item.id)
        marker?.getElement()?.classList.add('is-selected')
        marker?.setZIndexOffset(1000)
        if (center) this.map.setView(item.coordinates, Math.max(12, this.map.getZoom()), { animate: false })
      },
      togglePanel(name) {
        this.openPanel = this.openPanel === name ? '' : name
        if (name !== 'tools') this.clearMeasure(false)
      },
      closePanels() { this.openPanel = ''; this.clearMeasure(false) },
      resetView() {
        this.fit()
        this.closePanels()
        ArcoVue?.Message?.info?.('已恢复默认范围，图层勾选保持有效')
      },
      runToolSearch() {
        const query = String(this.toolQuery || '').trim().toLowerCase()
        this.toolHits = this.objects.filter(item => !query || labels(item).toLowerCase().includes(query)).slice(0, 8)
      },
      locateHit(id) {
        this.choose(id, true)
        this.openPanel = ''
      },
      startMeasure(mode) {
        this.measureMode = this.measureMode === mode ? '' : mode
        this.clearMeasure(true)
        this.measureHint = this.measureMode === 'line' ? '测线：依次点选两点' : this.measureMode === 'area' ? '测面：依次点选边界顶点，双击结束' : ''
      },
      clearMeasure(keepMode) {
        this.measureLayer?.clearLayers()
        this.measurePoints = []
        if (!keepMode) { this.measureMode = ''; this.measureHint = '' }
      },
      onMeasureClick(event) {
        if (!this.measureMode) return
        this.measurePoints.push(event.latlng)
        L.circleMarker(event.latlng, { radius: 4, color: '#165dff', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(this.measureLayer)
        if (this.measureMode === 'line' && this.measurePoints.length >= 2) {
          const [a, b] = this.measurePoints.slice(-2)
          L.polyline([a, b], { color: '#165dff', weight: 2 }).addTo(this.measureLayer)
          const meters = this.map.distance(a, b)
          this.measureHint = '测线长度 ' + (meters >= 1000 ? (meters / 1000).toFixed(2) + ' km' : Math.round(meters) + ' m')
          this.measurePoints = []
        } else if (this.measureMode === 'area' && this.measurePoints.length >= 3) {
          L.polygon(this.measurePoints, { color: '#165dff', weight: 2, fillOpacity: 0.12 }).addTo(this.measureLayer)
          this.measureHint = '测面顶点 ' + this.measurePoints.length + ' 个（示意，未接测亩）'
        }
      },
    },
    template: `
      <section class="pf-map" aria-label="余姚监测地图">
        <div class="pf-map-head">
          <strong>余姚监测地图</strong>
          <a-select :model-value="selection" :options="options" allow-search allow-clear placeholder="搜索站点或工程" aria-label="搜索站点或工程" @change="choose($event)" />
        </div>
        <div class="pf-map-stage" @click.self="closePanels">
          <div class="pf-map-canvas" ref="map" aria-label="余姚市及周边站点分布"></div>
          <div v-if="!ready" class="pf-map-unavailable">地图资源不可用</div>
          <div v-if="selected" class="pf-map-record" aria-live="polite">
            <header><span><b>{{ selected.name }}</b><small>{{ kinds[selected.kind].label }} · {{ selected.code || '无编码' }}</small></span><a-button type="text" size="mini" aria-label="关闭站点详情" @click="choose('')">关闭</a-button></header>
            <template v-if="selectedReadings.length">
              <div class="pf-map-note">来源：水雨情监测原型样例<br>{{latest ? '最近资料日' : '截至预报起报时刻'}} · <button type="button" class="pf-map-time-toggle" @click="latest=!latest">{{latest ? '查看起报时' : '查看最近记录'}}</button></div>
              <dl><div v-for="row in selectedReadings" :key="row.label"><dt>{{ row.label }}</dt><dd>{{row.value == null ? '无监测数据' : row.value+' '+row.unit}}<small v-if="row.time">{{ row.time }}</small></dd></div></dl>
            </template>
            <p v-else class="pf-map-note">{{ selected.archiveStatus ? '工程档案运行状态：' + (selected.archiveStatus.label || selected.archiveStatus) : '未提供工程运行状态' }}<br>实时启闭及排水工况未接入</p>
            <a-link v-if="selected.href" :href="selected.href" target="_blank" rel="noopener">工程档案</a-link>
          </div>

          <aside v-if="openPanel==='layers'" class="pf-map-pop pf-map-pop-layers" aria-label="图层控制" @click.stop>
            <header><strong>图层</strong><span>点击修改可见性</span></header>
            <div class="pf-map-pop-body">
              <section v-for="group in layerGroups" :key="group.key" class="pf-layer-group">
                <div class="pf-layer-head"><b>{{ group.label }}</b><button type="button" @click="toggleGroup(group)">全选</button></div>
                <label v-for="key in group.keys" :key="key" class="pf-layer-chk">
                  <input type="checkbox" :checked="activeKinds.includes(key)" @change="toggleKind(key)" />
                  <i :style="{background:kinds[key].color}"></i>{{ kinds[key].label }}
                </label>
              </section>
            </div>
          </aside>

          <aside v-if="openPanel==='legend'" class="pf-map-pop pf-map-pop-legend" aria-label="图例" @click.stop>
            <header><strong>图例</strong><span>符号与状态</span></header>
            <div class="pf-map-pop-body pf-legend-grid">
              <section v-for="block in legendBlocks" :key="block.title" class="pf-legend-block">
                <h4>{{ block.title }}</h4>
                <div v-for="item in block.items" :key="item.text" class="pf-legend-item"><i :style="{background:item.color}"></i>{{ item.text }}</div>
              </section>
            </div>
          </aside>

          <aside v-if="openPanel==='tools'" class="pf-map-pop pf-map-pop-tools" aria-label="工具" @click.stop>
            <header><strong>工具</strong><span>搜索与测量</span></header>
            <div class="pf-map-pop-body">
              <div class="pf-tool-search">
                <input v-model="toolQuery" type="search" placeholder="搜索水库、闸泵或测站" aria-label="站点搜索" @keydown.enter.prevent="runToolSearch" />
                <button type="button" @click="runToolSearch">搜索</button>
              </div>
              <div class="pf-tool-result">
                <button v-for="item in toolHits" :key="item.id" type="button" @click="locateHit(item.id)">{{ labels(item) }}</button>
                <div v-if="toolQuery && !toolHits.length" class="pf-map-note">未找到匹配对象</div>
              </div>
              <div class="pf-tool-list">
                <button type="button" :class="{ 'is-on': measureMode==='line' }" @click="startMeasure('line')">测线</button>
                <button type="button" :class="{ 'is-on': measureMode==='area' }" @click="startMeasure('area')">测面</button>
              </div>
              <p v-if="measureHint" class="pf-map-note">{{ measureHint }}</p>
            </div>
          </aside>

          <div class="pf-map-toolbar" role="toolbar" aria-label="地图工具" @click.stop>
            <button type="button" class="pf-mtb" :class="{ 'is-on': openPanel==='layers' }" :aria-pressed="openPanel==='layers'" @click="togglePanel('layers')">图层</button>
            <button type="button" class="pf-mtb" :class="{ 'is-on': openPanel==='tools' }" :aria-pressed="openPanel==='tools'" @click="togglePanel('tools')">工具</button>
            <button type="button" class="pf-mtb" :disabled="!ready" @click="resetView">复位</button>
            <button type="button" class="pf-mtb" :class="{ 'is-on': openPanel==='legend' }" :aria-pressed="openPanel==='legend'" @click="togglePanel('legend')">图例</button>
          </div>
        </div>
      </section>`,
  }
})()
