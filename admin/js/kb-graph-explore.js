;(function () {
  const topo = window.KbTopology
  const mock = window.KbMock || { docs: [], rules: [] }
  const ACCESS = {
    inherit: '一期继承',
    direct: '直接工情接入',
    sensor: '感知接入',
    excluded: '明确排除',
    associated: '空间关联',
    conditional: '重点关联，接入待清单',
    external: '外部平台',
    'sensor+excluded': '感知可接入，整治闸站工情排除',
    'sensor+associated': '感知接入并保留空间关联',
    'external+associated': '外部平台并保留空间关联',
  }
  const COLORS = {
    水库: '#7C5CBF',
    闸坝: '#F0B429',
    泵站: '#4C6EF5',
    泵闸: '#2F9E8F',
    河道堤防: '#5C7CFA',
    潮位站: '#F06595',
    河段: '#748FFC',
    去向: '#15AABF',
    水文站: '#F08C00',
    保护对象: '#868E96',
  }
  const CLUSTERS = {
    C01: { x: 240, y: 150 },
    C02: { x: 170, y: 360 },
    C03: { x: 520, y: 320 },
    C04: { x: 460, y: 540 },
    C05: { x: 820, y: 170 },
    C06: { x: 760, y: 500 },
    C07: { x: 140, y: 90 },
    TIDE: { x: 880, y: 360 },
  }

  function layoutGraph(sourceNodes, sourceEdges) {
    const width = 1000
    const height = 680
    const degree = {}
    sourceEdges.forEach((edge) => {
      degree[edge.from] = (degree[edge.from] || 0) + 1
      degree[edge.to] = (degree[edge.to] || 0) + 1
    })
    const points = sourceNodes.map((node, index) => {
      const key = (node.channels && node.channels[0]) || 'C03'
      const cluster = CLUSTERS[key] || { x: 500, y: 340 }
      const angle = (index % 8) * 0.8
      const spread = 28 + (index % 5) * 10
      const links = degree[node.id] || 0
      return {
        id: node.id,
        name: node.name,
        type: node.type,
        x: cluster.x + Math.cos(angle) * spread,
        y: cluster.y + Math.sin(angle) * spread,
        r: 18 + Math.min(16, links * 5),
        color: COLORS[node.type] || '#868E96',
        cluster: key,
      }
    })
    const indexOf = {}
    points.forEach((point, index) => {
      indexOf[point.id] = index
    })
    for (let step = 0; step < 220; step += 1) {
      for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
          let dx = points[j].x - points[i].x
          let dy = points[j].y - points[i].y
          let dist = Math.hypot(dx, dy) || 0.1
          const gap = points[i].r + points[j].r + 46
          const push = ((gap * gap) / (dist * dist)) * 0.42
          const fx = (dx / dist) * push
          const fy = (dy / dist) * push
          points[i].x -= fx
          points[i].y -= fy
          points[j].x += fx
          points[j].y += fy
        }
      }
      sourceEdges.forEach((edge) => {
        const from = points[indexOf[edge.from]]
        const to = points[indexOf[edge.to]]
        if (!from || !to) return
        const dx = to.x - from.x
        const dy = to.y - from.y
        const dist = Math.hypot(dx, dy) || 0.1
        const pull = (dist - 128) * 0.045
        from.x += (dx / dist) * pull
        from.y += (dy / dist) * pull
        to.x -= (dx / dist) * pull
        to.y -= (dy / dist) * pull
      })
      points.forEach((point) => {
        const cluster = CLUSTERS[point.cluster] || { x: 500, y: 340 }
        point.x += (cluster.x - point.x) * 0.025
        point.y += (cluster.y - point.y) * 0.025
        point.x = Math.max(48, Math.min(width - 48, point.x))
        point.y = Math.max(42, Math.min(height - 42, point.y))
      })
    }
    return points
  }

  const Page = {
    name: 'KbGraphExplorePage',
    data() {
      const params = new URLSearchParams(window.location.search)
      return {
        channel: params.get('channel') || '',
        type: '',
        keyword: '',
        selectedId: params.get('node') || '',
        version: topo.version,
        nodes: topo.nodes,
        edges: topo.edges,
        channels: topo.channels,
        placed: [],
        view: { x: 0, y: 0, w: 1000, h: 680 },
        dragId: '',
        colors: COLORS,
      }
    },
    computed: {
      types() {
        return Array.from(new Set(this.nodes.map((node) => node.type)))
      },
      legend() {
        return Object.keys(COLORS).map((type) => ({ type: type, color: COLORS[type] }))
      },
      filteredNodes() {
        const keyword = this.keyword.trim().toLowerCase()
        return this.nodes.filter((node) => {
          if (this.channel && !(node.channels || []).includes(this.channel)) return false
          if (this.type && node.type !== this.type) return false
          if (!keyword) return true
          return (node.name + node.id + (node.alias || '')).toLowerCase().includes(keyword)
        })
      },
      filteredIds() {
        return new Set(this.filteredNodes.map((node) => node.id))
      },
      filteredEdges() {
        return this.edges.filter((edge) => this.filteredIds.has(edge.from) && this.filteredIds.has(edge.to))
      },
      visibleCount() {
        return this.filteredNodes.length
      },
      edgeCount() {
        return this.filteredEdges.length
      },
      placedMap() {
        const map = {}
        this.placed.forEach((node) => {
          map[node.id] = node
        })
        return map
      },
      drawEdges() {
        const hot = new Set(this.relatedEdges.map((edge) => edge.id))
        return this.filteredEdges
          .map((edge) => {
            const from = this.placedMap[edge.from]
            const to = this.placedMap[edge.to]
            if (!from || !to) return null
            return {
              id: edge.id,
              relation: edge.relation,
              x1: from.x,
              y1: from.y,
              x2: to.x,
              y2: to.y,
              hot: hot.has(edge.id),
              showLabel: !this.selectedId || hot.has(edge.id) || this.filteredEdges.length <= 16,
            }
          })
          .filter(Boolean)
      },
      selected() {
        return this.nodes.find((node) => node.id === this.selectedId) || null
      },
      neighborIds() {
        const ids = new Set()
        if (!this.selected) return ids
        ids.add(this.selected.id)
        this.relatedEdges.forEach((edge) => {
          ids.add(edge.from)
          ids.add(edge.to)
        })
        return ids
      },
      relatedEdges() {
        if (!this.selected) return []
        return this.edges.filter((edge) => edge.from === this.selected.id || edge.to === this.selected.id)
      },
      relatedDocs() {
        if (!this.selected) return []
        return (mock.docs || []).filter((doc) => (doc.nodeIds || []).includes(this.selected.id))
      },
      relatedRules() {
        if (!this.selected) return []
        return (mock.rules || []).filter((rule) => (rule.nodeIds || []).includes(this.selected.id))
      },
      viewBox() {
        const view = this.view
        return view.x + ' ' + view.y + ' ' + view.w + ' ' + view.h
      },
    },
    watch: {
      channel() {
        this.relayout()
      },
      type() {
        this.relayout()
      },
      keyword() {
        this.relayout()
      },
    },
    mounted() {
      this.relayout()
    },
    methods: {
      relayout() {
        this.placed = layoutGraph(this.filteredNodes, this.filteredEdges)
        if (this.selectedId && !this.filteredIds.has(this.selectedId)) {
          this.selectedId = this.filteredNodes[0] ? this.filteredNodes[0].id : ''
        }
      },
      accessLabel(key) {
        return ACCESS[key] || key || '—'
      },
      nodeById(id) {
        return this.nodes.find((node) => node.id === id) || null
      },
      select(node) {
        this.selectedId = this.selectedId === node.id ? '' : node.id
      },
      isDim(node) {
        return !!this.selectedId && !this.neighborIds.has(node.id)
      },
      labelOf(node) {
        return node.name.length > 6 ? node.name.slice(0, 6) : node.name
      },
      labelInside(node) {
        return node.r >= 26 || node.name.length <= 4
      },
      resetView() {
        this.channel = ''
        this.type = ''
        this.keyword = ''
        this.selectedId = ''
        this.view = { x: 0, y: 0, w: 1000, h: 680 }
      },
      focusNorth() {
        this.channel = 'C03'
        this.type = ''
        this.keyword = ''
        this.selectedId = 'P01'
        this.view = { x: 0, y: 0, w: 1000, h: 680 }
      },
      channelName(key) {
        const found = this.channels.find((item) => item.key === key)
        return found ? found.key + ' ' + found.name : key
      },
      otherEnd(edge) {
        const id = edge.from === this.selected.id ? edge.to : edge.from
        return this.nodeById(id)
      },
      focusNode(node) {
        if (!node) return
        this.selectedId = node.id
        if (this.channel && !(node.channels || []).includes(this.channel)) this.channel = node.channels[0] || ''
      },
      openDoc(doc) {
        window.location.href =
          'kb-documents.html?id=' + encodeURIComponent(doc.id) + '&domain=' + encodeURIComponent(doc.domain)
      },
      openRule(rule) {
        window.location.href = 'kb-rules.html?code=' + encodeURIComponent(rule.code)
      },
      svgPoint(event) {
        const svg = this.$refs.net
        if (!svg || !svg.createSVGPoint) return { x: 0, y: 0 }
        const point = svg.createSVGPoint()
        point.x = event.clientX
        point.y = event.clientY
        const matrix = svg.getScreenCTM()
        if (!matrix) return { x: 0, y: 0 }
        return point.matrixTransform(matrix.inverse())
      },
      startDrag(node, event) {
        this.dragId = node.id
        this.selectedId = node.id
        if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId)
      },
      onMove(event) {
        if (!this.dragId) return
        const point = this.svgPoint(event)
        const node = this.placed.find((item) => item.id === this.dragId)
        if (!node) return
        node.x = point.x
        node.y = point.y
      },
      onUp() {
        this.dragId = ''
      },
      onWheel(event) {
        const point = this.svgPoint(event)
        const view = this.view
        const factor = event.deltaY > 0 ? 1.08 : 0.92
        const nextW = Math.min(1600, Math.max(360, view.w * factor))
        const nextH = Math.min(1100, Math.max(240, view.h * factor))
        const rx = (point.x - view.x) / view.w
        const ry = (point.y - view.y) / view.h
        this.view = {
          x: point.x - rx * nextW,
          y: point.y - ry * nextH,
          w: nextW,
          h: nextH,
        }
      },
    },
    template: `
      <div class="kb-graph-explore-page">
        <a-card class="general-card" :bordered="false">
          <div class="kb-graph-toolbar">
            <a-input-search v-model="keyword" allow-clear placeholder="搜索工程 / 编码 / 别名" style="width:220px" />
            <a-select v-model="channel" allow-clear placeholder="全部通道" style="width:220px">
              <a-option v-for="item in channels" :key="item.key" :value="item.key">{{ item.key }} {{ item.name }}</a-option>
            </a-select>
            <a-select v-model="type" allow-clear placeholder="对象类型" style="width:140px">
              <a-option v-for="item in types" :key="item" :value="item">{{ item }}</a-option>
            </a-select>
            <a-button @click="focusNorth">北排主线</a-button>
            <a-button @click="resetView">全图</a-button>
            <span class="kb-graph-count">{{ visibleCount }} 个对象 · {{ edgeCount }} 条关系 · 拓扑 v{{ version }}</span>
          </div>
          <div class="kb-legend">
            <span v-for="item in legend" :key="item.type" class="kb-legend-item">
              <i :style="{ background: item.color }"></i>{{ item.type }}
            </span>
          </div>
          <div class="kb-graph-layout">
            <div class="kb-net-wrap">
              <svg
                v-if="placed.length"
                ref="net"
                class="kb-net"
                :viewBox="viewBox"
                @pointermove="onMove"
                @pointerup="onUp"
                @pointerleave="onUp"
                @wheel.prevent="onWheel"
              >
                <g v-for="edge in drawEdges" :key="edge.id">
                  <line
                    :x1="edge.x1"
                    :y1="edge.y1"
                    :x2="edge.x2"
                    :y2="edge.y2"
                    :class="edge.hot ? 'is-hot' : (selectedId ? 'is-dim' : '')"
                  />
                  <text
                    v-if="edge.showLabel"
                    class="kb-net-rel"
                    :x="(edge.x1 + edge.x2) / 2"
                    :y="(edge.y1 + edge.y2) / 2"
                  >{{ edge.relation }}</text>
                </g>
                <g
                  v-for="node in placed"
                  :key="node.id"
                  class="kb-net-node"
                  :class="{ 'is-active': node.id === selectedId, 'is-dim': isDim(node) }"
                  @pointerdown.stop="startDrag(node, $event)"
                >
                  <title>{{ node.name }} · {{ node.id }} · {{ node.type }}</title>
                  <circle :cx="node.x" :cy="node.y" :r="node.r" :fill="node.color" />
                  <text
                    v-if="labelInside(node)"
                    class="kb-net-label is-inside"
                    :x="node.x"
                    :y="node.y"
                  >{{ labelOf(node) }}</text>
                  <text
                    v-else
                    class="kb-net-label"
                    :x="node.x"
                    :y="node.y + node.r + 14"
                  >{{ labelOf(node) }}</text>
                </g>
              </svg>
              <a-empty v-else description="当前筛选下没有拓扑对象" />
            </div>
            <aside class="kb-graph-side">
              <template v-if="selected">
                <div class="kb-side-title">{{ selected.name }}</div>
                <div v-if="selected.alias" class="kb-side-alias">别名：{{ selected.alias }}</div>
                <a-descriptions :column="1" size="medium">
                  <a-descriptions-item label="编码">{{ selected.id }}</a-descriptions-item>
                  <a-descriptions-item label="类型">{{ selected.type }}</a-descriptions-item>
                  <a-descriptions-item label="区域">{{ selected.region || '—' }}</a-descriptions-item>
                  <a-descriptions-item label="格局">{{ selected.pattern || '—' }}</a-descriptions-item>
                  <a-descriptions-item label="职能">{{ selected.role || '—' }}</a-descriptions-item>
                  <a-descriptions-item label="通道">{{ selected.channels.map(channelName).join('；') }}</a-descriptions-item>
                  <a-descriptions-item label="接入边界">{{ accessLabel(selected.access) }}</a-descriptions-item>
                  <a-descriptions-item label="来源">{{ selected.src || '—' }}</a-descriptions-item>
                </a-descriptions>
                <div class="kb-side-block">
                  <div class="kb-side-label">拓扑关系</div>
                  <a-empty v-if="!relatedEdges.length" description="文档未记录关系边" />
                  <button
                    v-for="edge in relatedEdges"
                    :key="edge.id"
                    type="button"
                    class="kb-rel"
                    @click="focusNode(otherEnd(edge))"
                  >
                    <span>{{ edge.id }} · {{ edge.relation }} · {{ edge.channel }}</span>
                    <strong>{{ otherEnd(edge) ? otherEnd(edge).name : '' }}</strong>
                  </button>
                </div>
                <div class="kb-side-block">
                  <div class="kb-side-label">关联文档</div>
                  <a-empty v-if="!relatedDocs.length" description="暂无关联文档" />
                  <button v-for="doc in relatedDocs" :key="doc.id" type="button" class="kb-rel" @click="openDoc(doc)">
                    <span>{{ doc.version }} · {{ doc.baseTm }}</span>
                    <strong>{{ doc.name }}</strong>
                  </button>
                </div>
                <div class="kb-side-block">
                  <div class="kb-side-label">关联条款</div>
                  <a-empty v-if="!relatedRules.length" description="暂无关联条款" />
                  <button v-for="rule in relatedRules" :key="rule.code" type="button" class="kb-rel" @click="openRule(rule)">
                    <span>{{ rule.code }} · {{ rule.status === 'passed' ? '已通过' : '未核验' }}</span>
                    <strong>{{ rule.summary }}</strong>
                  </button>
                </div>
              </template>
              <a-empty v-else description="点选圆点查看拓扑属性" />
            </aside>
          </div>
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/graph-explore',
    title: '图谱可视化探索',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
