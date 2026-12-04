;(function () {
  const store = window.EngineeringArchive
  const CURVE_TYPE_MAP = {
    'level-capacity': { label: '水位—库容', color: 'arcoblue', x: '水位 (m)', y: '库容 (万m³)' },
    discharge: { label: '泄流能力', color: 'purple', x: '水位 (m)', y: '泄流流量 (m³/s)' },
    'flow-head': { label: '流量—扬程', color: 'orange', x: '流量 (m³/s)', y: '扬程 (m)' },
  }

  function emptyQuery() {
    return { keyword: '', engType: '' }
  }

  function collectEngineerings() {
    return store
      .load()
      .filter((item) => item.type !== 'levee')
      .map((eng) => {
        const curves = store.curvesOf(eng.id).map((curve) => {
          const meta = CURVE_TYPE_MAP[curve.type]
          return {
            id: curve.id,
            type: curve.type,
            typeLabel: meta ? meta.label : (curve.type || '—'),
            color: meta ? meta.color : 'gray',
            name: curve.name || '—',
            fileName: curve.fileName || '—',
            uploader: curve.uploader || '—',
            uploadTime: curve.uploadTime || '—',
            points: Array.isArray(curve.points) ? curve.points.slice() : [],
          }
        })
        const typeTags = []
        const seen = {}
        curves.forEach((curve) => {
          if (seen[curve.type]) return
          seen[curve.type] = true
          typeTags.push({ type: curve.type, label: curve.typeLabel, color: curve.color })
        })
        return {
          id: String(eng.id),
          name: eng.name || '—',
          code: eng.code || '—',
          engType: eng.type,
          engTypeLabel: store.typeConfig[eng.type] ? store.typeConfig[eng.type].label : eng.type,
          curves,
          typeTags,
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  }

  const EngineeringCurvesPage = {
    name: 'EngineeringCurvesPage',
    data() {
      const list = collectEngineerings()
      const first = list.find((item) => item.curves.length) || list[0] || null
      return {
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        form: emptyQuery(),
        list,
        selectedId: first ? first.id : '',
        activeCurveType: first && first.typeTags[0] ? first.typeTags[0].type : '',
        _curveChart: null,
      }
    },
    computed: {
      engTypeOptions() {
        return [
          { label: '全部类型', value: '' },
          { label: '水库', value: 'reservoir' },
          { label: '水闸', value: 'sluice' },
          { label: '泵站', value: 'pump' },
        ]
      },
      filteredList() {
        const keyword = String(this.form.keyword || '').trim().toLowerCase()
        const engType = this.form.engType || ''
        return this.list.filter((item) => {
          if (engType && item.engType !== engType) return false
          if (!keyword) return true
          const haystack = [item.name, item.code, item.engTypeLabel]
            .concat(item.typeTags.map((tag) => tag.label))
            .join(' ')
            .toLowerCase()
          return haystack.includes(keyword)
        })
      },
      selected() {
        return this.list.find((item) => item.id === this.selectedId) || null
      },
      curveTabs() {
        if (!this.selected) return []
        return this.selected.typeTags.map((tag) => ({
          key: tag.type,
          title: tag.label,
        }))
      },
      activeCurve() {
        if (!this.selected || !this.activeCurveType) return null
        return this.selected.curves.find((item) => item.type === this.activeCurveType) || null
      },
      pointColumns() {
        const meta = this.activeCurve && CURVE_TYPE_MAP[this.activeCurve.type]
        return [
          { title: '序号', dataIndex: 'seq', width: 70 },
          { title: meta ? meta.x : 'X', dataIndex: 'x' },
          { title: meta ? meta.y : 'Y', dataIndex: 'y' },
        ]
      },
      pointRows() {
        if (!this.activeCurve) return []
        return (this.activeCurve.points || []).map((point, index) => ({
          seq: index + 1,
          x: point[0],
          y: point[1],
        }))
      },
    },
    watch: {
      filteredList(list) {
        if (!list.length) {
          this.selectedId = ''
          this.activeCurveType = ''
          return
        }
        if (!list.some((item) => item.id === this.selectedId)) {
          this.selectEngineering(list[0])
        }
      },
      activeCurve() {
        this.$nextTick(() => this.renderCurveChart())
      },
    },
    mounted() {
      this._onResize = () => { this.isMobile = window.innerWidth <= 768 }
      window.addEventListener('resize', this._onResize)
      this.$nextTick(() => this.renderCurveChart())
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
      this.destroyCurveChart()
    },
    methods: {
      selectEngineering(item) {
        if (!item) {
          this.selectedId = ''
          this.activeCurveType = ''
          return
        }
        this.selectedId = item.id
        this.activeCurveType = item.typeTags[0] ? item.typeTags[0].type : ''
      },
      onCurveTabChange(key) {
        this.activeCurveType = key
      },
      openArchive() {
        if (!this.selected) return
        window.location.href = store.detailUrl(this.selected.engType, this.selected.id) + '&tab=curves'
      },
      downloadCurve() {
        const curve = this.activeCurve
        const points = curve && curve.points
        if (!points || !points.length) {
          ArcoVue.Message.warning('暂无曲线点可下载')
          return
        }
        const meta = CURVE_TYPE_MAP[curve.type] || { x: 'X', y: 'Y' }
        const lines = [meta.x + ',' + meta.y].concat(points.map((point) => point[0] + ',' + point[1]))
        const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
        const rawName = String(curve.fileName || '特征曲线.csv')
        const name = /\.csv$/i.test(rawName) ? rawName : rawName.replace(/\.[^.]+$/, '') + '.csv'
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = name
        link.click()
        URL.revokeObjectURL(url)
      },
      destroyCurveChart() {
        if (this._curveChart && window.ProShadcnCharts) ProShadcnCharts.destroy(this._curveChart)
        this._curveChart = null
      },
      renderCurveChart() {
        this.destroyCurveChart()
        const curve = this.activeCurve
        if (!window.ProShadcnCharts || !this.$refs.curveChart || !curve || !(curve.points || []).length) return
        const meta = CURVE_TYPE_MAP[curve.type]
        this._curveChart = ProShadcnCharts.mountLineChart(this.$refs.curveChart, {
          data: curve.points.map((point) => ({ x: point[0], y: point[1] })),
          height: 320,
          margin: { top: 6, bottom: 22, right: 8 },
          autoMargin: false,
          yLabelMinWidth: 36,
          yLabelMaxWidth: 56,
          curveType: 'linear',
          lineWidth: 2,
          series: [{ key: 'y', label: meta ? meta.y : 'Y', color: 'var(--chart-1)' }],
        })
      },
    },
    template: `
      <div class="list-master-detail-page eng-curves-page">
        <div class="list-md-layout">
          <div class="list-md-master">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-md-master-header">
                <div class="list-md-master-title-row">
                  <span class="list-md-master-title">工程</span>
                  <span class="list-md-master-count">{{ filteredList.length }} 座</span>
                </div>
                <a-input v-model="form.keyword" allow-clear placeholder="名称／编码">
                  <template #prefix><icon-search /></template>
                </a-input>
                <a-select v-model="form.engType" :options="engTypeOptions" allow-clear placeholder="工程类型" />
              </div>
              <div class="list-md-list">
                <div
                  v-for="item in filteredList"
                  :key="item.id"
                  class="list-md-item"
                  :class="{ 'is-active': item.id === selectedId }"
                  @click="selectEngineering(item)"
                >
                  <div class="list-md-item-top">
                    <div class="list-md-item-title">{{ item.name }}</div>
                    <a-tag size="small">{{ item.engTypeLabel }}</a-tag>
                  </div>
                  <div class="list-md-item-meta">
                    <span>{{ item.code }}</span>
                    <span>{{ item.curves.length ? item.curves.length + ' 条曲线' : '未上传' }}</span>
                  </div>
                  <div v-if="item.typeTags.length" class="eng-curve-tags">
                    <a-tag v-for="tag in item.typeTags" :key="tag.type" size="small" :color="tag.color">{{ tag.label }}</a-tag>
                  </div>
                </div>
                <a-empty v-if="!filteredList.length" description="无匹配工程" />
              </div>
            </a-card>
          </div>

          <div class="list-md-detail">
            <a-card class="general-card" :bordered="false">
              <div v-if="!selected" class="list-md-detail-empty">
                <a-empty description="请选择左侧工程" />
              </div>
              <div v-else class="list-md-detail-body">
                <div class="list-md-detail-header">
                  <div class="list-md-detail-header-main">
                    <div class="list-md-detail-heading">
                      <h3 class="list-md-detail-title">{{ selected.name }}</h3>
                      <div class="list-md-detail-tags">
                        <a-tag size="small" color="arcoblue">{{ selected.engTypeLabel }}</a-tag>
                        <span class="list-md-detail-id">{{ selected.code }}</span>
                      </div>
                    </div>
                  </div>
                  <a-button @click="openArchive">打开工程档案</a-button>
                </div>

                <div v-if="!curveTabs.length" class="list-md-detail-empty eng-curve-empty-inline">
                  <a-empty description="该工程尚未上传特征曲线" />
                </div>
                <template v-else>
                  <a-tabs :active-key="activeCurveType" type="rounded" @change="onCurveTabChange">
                    <a-tab-pane v-for="tab in curveTabs" :key="tab.key" :title="tab.title" />
                  </a-tabs>
                  <template v-if="activeCurve">
                    <div class="eng-curve-meta">
                      <div class="eng-curve-meta-item"><strong>曲线名称</strong><span>{{ activeCurve.name }}</span></div>
                      <div class="eng-curve-meta-item"><strong>文件</strong><button type="button" class="eng-curve-file" @click="downloadCurve">{{ activeCurve.fileName }}</button></div>
                      <div class="eng-curve-meta-item"><strong>更新时间</strong><span>{{ activeCurve.uploadTime }}</span></div>
                    </div>
                    <div class="eng-curve-board">
                      <div class="eng-curve-chart-pane">
                        <div v-if="pointRows.length" ref="curveChart" class="shadcn-chart-host eng-curve-chart"></div>
                        <a-empty v-else description="暂无曲线点" />
                      </div>
                      <div class="eng-curve-point-pane">
                        <div class="eng-curve-point-head">
                          <span>曲线点（{{ pointRows.length }}）</span>
                        </div>
                        <a-table
                          v-if="pointRows.length"
                          row-key="seq"
                          size="small"
                          :columns="pointColumns"
                          :data="pointRows"
                          :pagination="false"
                          :bordered="false"
                          :scroll="{ y: 320 }"
                        />
                        <a-empty v-else description="暂无曲线点" />
                      </div>
                    </div>
                  </template>
                </template>
              </div>
            </a-card>
          </div>
        </div>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'engineering/curves',
    title: '特征曲线',
    pageComponent: EngineeringCurvesPage,
    breadcrumb: true,
  })
})()
