;(function () {
  const VERSION_STATE_MAP = {
    effective: { label: '生效', color: 'green' },
    draft: { label: '草稿', color: 'orange' },
    retired: { label: '已停用', color: 'gray' },
  }

  const TAB_KEYS = ['rainfall', 'inflow', 'outflow', 'model']

  function readActiveTab() {
    const tab = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : ''
    return TAB_KEYS.indexOf(tab) > -1 ? tab : 'rainfall'
  }

  const DataPreparationRulesPage = {
    name: 'DataPreparationRulesPage',
    components: {
      StationPicker: RainfallPageTools.StationPicker,
      ThiessenMap: window.ThiessenMap,
      InflowSchemesPage: window.InflowSchemesPage,
      OutflowSchemesPage: window.OutflowSchemesPage,
    },
    data() {
      return {
        versionStateMap: VERSION_STATE_MAP,
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        activeTab: readActiveTab(),
        regionType: '行政区划', regionKeyword: '', selectedRegionId: 'admin:330281',
        regionCatalog: RainfallPageTools.catalog(), regionDraft: [], stationPickerVisible: false,
        adminExpandedKeys: ['admin:330281'],
        weightPanelCollapsed: false,
        activeStationCode: '',
        // 当前区域的默认参数草稿：面雨量系数、雨强调整系数、控制面积。
        // 区域权重为默认页签，首屏即渲染表单，草稿在 data 中直接带入，不能等到 mounted。
        regionParamDraft: RainfallDataset.clone(RainfallDataset.regionParam('admin:330281')),
        regionSwitchVisible: false, pendingRegion: null,
        modelSync: {
          modelName: '新安江模型',
          modelVersion: 'v2.3',
          source: '模型平台',
          syncedAt: '2026-11-10 16:30',
        },
        modelParameterColumns: [
          { title: '计算分组', dataIndex: 'group', width: 130 },
          { title: '参数', dataIndex: 'code', width: 100 },
          { title: '参数值', dataIndex: 'value', width: 100, align: 'right' },
          { title: '参数名称', dataIndex: 'name', minWidth: 300, ellipsis: true, tooltip: true },
          { title: '单位', dataIndex: 'unit', width: 90 },
        ],
        stationColumns: [
          { title: '闸泵站名称', dataIndex: 'name', minWidth: 180, ellipsis: true, tooltip: true },
          { title: '类型', dataIndex: 'type', width: 100 },
          { title: '所在河流', dataIndex: 'river', width: 140 },
          { title: '所属分区', dataIndex: 'zone', width: 160 },
          { title: '模型对象编码', dataIndex: 'modelCode', width: 150 },
          { title: '同步状态', dataIndex: 'status', width: 110, slotName: 'stationStatus' },
        ],
        zoneColumns: [
          { title: '分区编码', dataIndex: 'code', width: 140 },
          { title: '分区名称', dataIndex: 'name', minWidth: 180 },
          { title: '分区类型', dataIndex: 'type', width: 140 },
          { title: '涉及范围', dataIndex: 'scope', minWidth: 280, ellipsis: true, tooltip: true },
        ],
        riverSectionColumns: [
          { title: '河流', dataIndex: 'river', width: 140 },
          { title: '河段', dataIndex: 'reach', minWidth: 180, ellipsis: true, tooltip: true },
          { title: '断面', dataIndex: 'section', minWidth: 180, ellipsis: true, tooltip: true },
          { title: '断面编码', dataIndex: 'code', width: 150 },
          { title: '资料版本', dataIndex: 'version', width: 110 },
          { title: '状态', dataIndex: 'state', width: 100, slotName: 'riverSectionState' },
        ],
        modelParameters: [
          { group: '蒸散发计算', code: 'KE', value: 1.5, name: '流域蒸散发折算系数', unit: '—' },
          { group: '蒸散发计算', code: 'WUM', value: 0.3, name: '上层张力水容量', unit: 'mm' },
          { group: '蒸散发计算', code: 'WLM', value: 0.399, name: '下层张力水容量', unit: 'mm' },
          { group: '蒸散发计算', code: 'C', value: 0.2975, name: '深层蒸散发折算系数', unit: '—' },
          { group: '产流计算', code: 'WM', value: 200, name: '流域平均张力水容量', unit: 'mm' },
          { group: '产流计算', code: 'B', value: 0.965, name: '张力水蓄水容量曲线次方', unit: '—' },
          { group: '产流计算', code: 'IMP', value: 0.001, name: '不透水面积占全流域面积的比例', unit: '—' },
          { group: '水源划分', code: 'SM', value: 39.725, name: '表层自由水蓄水容量', unit: 'mm' },
          { group: '水源划分', code: 'EX', value: 0.69, name: '表层自由水蓄水容量曲线次方', unit: '—' },
          { group: '水源划分', code: 'CI', value: 0.06, name: '表层自由水蓄水库对壤中流的日出流系数', unit: '—' },
          { group: '水源划分', code: 'CG', value: 0.04, name: '表层自由水蓄水库对地下水的日出流系数', unit: '—' },
          { group: '水源划分', code: 'KI', value: 0.7961, name: '壤中流消退系数', unit: '—' },
          { group: '水源划分', code: 'KG', value: 0.9891, name: '地下水消退系数', unit: '—' },
          { group: '汇流计算', code: 'N', value: 1.2337, name: '纳什瞬时单位线串联线性水库个数', unit: '—' },
          { group: '汇流计算', code: 'NK', value: 2.2866, name: '纳什瞬时单位线线性水库调节系数', unit: '—' },
        ],
        importantStations: [
          { name: '蜀山大闸', type: '水闸', river: '姚江干流', zone: '姚江上游分区', modelCode: 'GATE-SS-01', status: '已接入' },
          { name: '丈亭闸', type: '水闸', river: '姚江干流', zone: '姚江中游分区', modelCode: 'GATE-ZT-01', status: '已接入' },
          { name: '东排闸', type: '水闸', river: '城区内河', zone: '城区内河分区', modelCode: 'GATE-DP-01', status: '已接入' },
          { name: '牟山湖泵站', type: '泵站', river: '牟山湖排水河', zone: '牟山湖片分区', modelCode: 'PUMP-MSH-01', status: '待核对' },
        ],
        projectZones: [
          { code: 'ZONE-YJ-UP', name: '姚江上游分区', type: '流域分区', scope: '四明湖水库、梁辉水库及姚江上游河段' },
          { code: 'ZONE-CITY', name: '城区内河分区', type: '平原分区', scope: '城区内河、东排闸及相关断面' },
          { code: 'ZONE-MSH', name: '牟山湖片分区', type: '平原分区', scope: '牟山湖、牟山湖泵站及配套排水河段' },
        ],
        riverSectionVersion: 'v2.3',
        riverSectionVersionOptions: [
          { label: 'v2.3（当前同步版）', value: 'v2.3' },
          { label: 'v2.2（历史版）', value: 'v2.2' },
        ],
        riverSections: [
          { river: '姚江干流', reach: '姚江干流上游河段', section: '四明湖出库断面', code: 'SEC-SMH-OUT', version: 'v2.3', state: 'effective' },
          { river: '姚江干流', reach: '姚江干流中游河段', section: '丈亭断面', code: 'SEC-ZT-01', version: 'v2.3', state: 'effective' },
          { river: '城区内河', reach: '城区东排河段', section: '东排闸前断面', code: 'SEC-DP-01', version: 'v2.3', state: 'effective' },
          { river: '姚江干流', reach: '姚江干流上游河段', section: '四明湖出库断面', code: 'SEC-SMH-OUT', version: 'v2.2', state: 'retired' },
          { river: '姚江干流', reach: '姚江干流中游河段', section: '丈亭断面', code: 'SEC-ZT-01', version: 'v2.2', state: 'retired' },
        ],
        regionMappings: window.RainfallStationUtils.loadMappings().map((row, index) => ({ ...row, _key: 'rg-' + index + '-' + Date.now() })),
        regionStationColumns: [
          { title: '站点编码', dataIndex: 'code', width: 92, ellipsis: true, tooltip: true, slotName: 'code' },
          { title: '站点名称', dataIndex: 'name', minWidth: 76, ellipsis: true, tooltip: true, slotName: 'name' },
          { title: '权重(%)', dataIndex: 'weight', width: 92, slotName: 'weight' },
          { title: '操作', dataIndex: 'ops', width: 52, align: 'center', slotName: 'ops' },
        ],
      }
    },
    computed: {
      filteredRiverSections() {
        return this.riverSections.filter((item) => item.version === this.riverSectionVersion)
      },
      regionOptions() {
        const list = []
        this.regionMappings.forEach((row) => {
          if (row.region && list.indexOf(row.region) === -1) list.push(row.region)
        })
        return list.map((value) => ({ label: value, value: value }))
      },
      selectedRainRegion() { return this.regionCatalog.find(r => r.id === this.selectedRegionId) || null },
      visibleRainRegions() { return this.regionCatalog.filter(r => r.type === this.regionType && r.name.includes(this.regionKeyword.trim())) },
      adminRegionTree() { return RainfallPageTools.adminTree(this.regionCatalog, this.regionKeyword) },
      visibleAdminExpandedKeys() {
        if (!this.regionKeyword.trim()) return this.adminExpandedKeys
        const keys = []
        const visit = nodes => nodes.forEach(n => { if (n.children) { keys.push(n.key); visit(n.children) } })
        visit(this.adminRegionTree)
        return keys
      },
      regionWeightTotal() { return this.regionDraft.reduce((sum, r) => sum + Number(r.weight || 0), 0) },
      regionDirty() {
        if (!this.selectedRainRegion) return false
        const saved = this.regionMappings.filter(r => RainfallPageTools.matches(r, this.selectedRainRegion))
        const simple = rows => rows.map(r => ({code:r.code, name:r.name, weight:r.weight}))
        return JSON.stringify(simple(saved)) !== JSON.stringify(simple(this.regionDraft)) || this.paramKey(this.regionParamDraft) !== this.paramKey(RainfallDataset.regionParam(this.selectedRainRegion.id))
      },
      regionTotals() {
        const totals = {}
        this.regionMappings.forEach((row) => {
          const key = row.region || '未命名区域'
          totals[key] = (totals[key] || 0) + Number(row.weight || 0)
        })
        return totals
      },
    },
    watch: {
      activeTab(value) {
        this.syncTabQuery(value)
      },
    },
    mounted() {
      this.loadRegionDraft()
      this.syncTabQuery(this.activeTab)
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      syncTabQuery(tab) {
        if (typeof window === 'undefined' || !window.history || !window.history.replaceState) return
        const url = new URL(window.location.href)
        if (tab && tab !== 'rainfall') url.searchParams.set('tab', tab)
        else url.searchParams.delete('tab')
        window.history.replaceState(null, '', url.pathname + url.search + url.hash)
      },
      versionTag(record) {
        return this.versionStateMap[record.state] || this.versionStateMap.draft
      },
      paramKey(param) {
        const row = param || {}
        const area = row.area === '' || row.area === null || row.area === undefined ? '' : Number(row.area)
        return JSON.stringify({ areaCoef: row.areaCoef === '' || row.areaCoef === null || row.areaCoef === undefined ? '' : Number(row.areaCoef), intensityCoef: row.intensityCoef === '' || row.intensityCoef === null || row.intensityCoef === undefined ? '' : Number(row.intensityCoef), area })
      },
      loadRegionDraft() {
        this.regionDraft = this.selectedRainRegion ? this.regionMappings.filter(r => RainfallPageTools.matches(r, this.selectedRainRegion)).map(r => ({...r})) : []
        this.regionParamDraft = RainfallDataset.clone(RainfallDataset.regionParam(this.selectedRainRegion ? this.selectedRainRegion.id : ''))
        this.activeStationCode = ''
      },
      onSelectMapStation(code) {
        this.activeStationCode = code || ''
        if (!code) return
        if (this.weightPanelCollapsed) this.weightPanelCollapsed = false
        this.$nextTick(() => {
          const panel = this.$refs.weightPanelBody
          if (!panel) return
          const rowEl = panel.querySelector('[data-station-code="' + code + '"]')
          if (rowEl && typeof rowEl.scrollIntoView === 'function') {
            rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
          }
        })
      },
      stationRowClass(record) {
        return this.activeStationCode && record && record.code === this.activeStationCode ? 'dpr-station-row-active' : ''
      },
      stationRowProps(record) {
        return {
          'data-station-code': record && record.code ? record.code : '',
          onMouseenter: () => { this.activeStationCode = (record && record.code) || '' },
          onMouseleave: () => { this.activeStationCode = '' },
        }
      },
      changeRainRegion(id, type) {
        const apply = () => { this.selectedRegionId = id; if (type) this.regionType = type; this.loadRegionDraft() }
        if (!this.regionDirty) return apply()
        this.pendingRegion = {id, type}
        this.regionSwitchVisible = true
      },
      finishRegionSwitch(save) {
        if (save && !this.saveRegionMappings()) return
        const next = this.pendingRegion
        this.selectedRegionId = next.id
        if (next.type) this.regionType = next.type
        this.loadRegionDraft()
        this.regionSwitchVisible = false
        this.pendingRegion = null
      },
      changeRainType(type) {
        const first = this.regionCatalog.find(r => r.type === type)
        this.changeRainRegion(first ? first.id : '', type)
      },
      addRegionStation() { this.stationPickerVisible = true },
      pickedRainStations(rows) {
        rows.forEach(r => { if (!this.regionDraft.some(s => s.code === r.code)) this.regionDraft.push({code:r.code, name:r.name, weight:0}) })
      },
      removeRegionStation(index) { this.regionDraft.splice(index, 1) },
      saveRegionMappings() {
        const region = this.selectedRainRegion
        if (!region) return false
        const param = this.regionParamDraft || {}
        // 配置了代表站时权重须合计 100%；未配置代表站的区域允许只保存区域默认参数。
        if (this.regionDraft.length) { try { RainfallPageTools.validateWeights(this.regionDraft) } catch (error) { ArcoVue.Message.warning(error.message); return false } }
        const areaCoef = Number(param.areaCoef), intensityCoef = Number(param.intensityCoef)
        const empty = value => value === null || value === undefined || value === ''
        if (empty(param.areaCoef) || !Number.isFinite(areaCoef) || areaCoef < 0) { ArcoVue.Message.warning('面雨量系数须为不小于 0 的数值'); return false }
        if (empty(param.intensityCoef) || !Number.isFinite(intensityCoef) || !(intensityCoef > 0)) { ArcoVue.Message.warning('雨强调整系数须大于 0'); return false }
        const area = empty(param.area) ? null : Number(param.area)
        if (area !== null && (!Number.isFinite(area) || !(area > 0))) { ArcoVue.Message.warning('控制面积须大于 0，或留空'); return false }
        // 只固化已显式保存过的区域：其余区域带入的预置（preset 标记）不随本次保存写成已保存配置，之后仍以预置为准。
        const kept = this.regionMappings.filter(r => !RainfallPageTools.matches(r, region) && !r.preset)
        this.regionMappings = kept.concat(this.regionDraft.map(r => ({ code: r.code, name: r.name, weight: r.weight, region: region.name, regionId: region.id, regionType: region.type })))
        MonitoringPrepStore.save(MonitoringPrepStore.KEYS.regionRainfall, this.regionMappings)
        RainfallDataset.saveRegionParams({ [region.id]: { areaCoef, intensityCoef, area } })
        // 记录本区域已显式保存（含保存为空），再重新载入：未保存过的区域继续带入预置。
        RainfallDataset.markRegionConfigured(region.id)
        this.regionMappings = window.RainfallStationUtils.loadMappings().map((row, index) => ({ ...row, _key: 'rg-' + index + '-' + Date.now() }))
        this.loadRegionDraft()
        ArcoVue.Message.success(this.regionDraft.length ? '区域权重与默认参数已保存' : '区域默认参数已保存')
        return true
      },
      resetRegionMappings() { this.loadRegionDraft() },
    },
    template: `
      <div class="list-search-table-page dpr-page">
        <a-card class="general-card dpr-tabs-card">
          <a-tabs v-model:active-key="activeTab" class="dpr-main-tabs">
            <a-tab-pane key="rainfall" title="区域雨量站权重"></a-tab-pane>
            <a-tab-pane key="inflow" title="入库流量"></a-tab-pane>
            <a-tab-pane key="outflow" title="出库流量"></a-tab-pane>
            <a-tab-pane key="model" title="数据同步与模型"></a-tab-pane>
          </a-tabs>
        </a-card>

        <div v-if="activeTab === 'inflow'" class="dpr-inflow-view">
          <inflow-schemes-page />
        </div>

        <div v-else-if="activeTab === 'outflow'" class="dpr-inflow-view">
          <outflow-schemes-page />
        </div>

        <div v-else-if="activeTab === 'model'" class="dpr-model-view">
          <a-alert type="info" show-icon class="dpr-model-alert">
            本页只读展示模型平台同步资料，不在业务平台维护。
          </a-alert>

          <a-card class="general-card dpr-model-card">
            <div class="dpr-model-section-head">
              <div>
                <div class="dpr-model-section-title">模型预设参数</div>
              </div>
              <a-tag color="green" size="small">同步成功</a-tag>
            </div>
            <a-descriptions :column="isMobile ? 1 : 4" size="small">
              <a-descriptions-item label="模型名称">{{ modelSync.modelName }}</a-descriptions-item>
              <a-descriptions-item label="模型版本">{{ modelSync.modelVersion }}</a-descriptions-item>
              <a-descriptions-item label="来源平台">{{ modelSync.source }}</a-descriptions-item>
              <a-descriptions-item label="最近同步">{{ modelSync.syncedAt }}</a-descriptions-item>
            </a-descriptions>
            <a-divider />
            <a-table
              :columns="modelParameterColumns"
              :data="modelParameters"
              :bordered="false"
              :pagination="false"
              :scroll="{ x: 900 }"
              row-key="code"
            />
          </a-card>

          <a-card class="general-card dpr-model-card">
            <div class="dpr-model-section-head">
              <div>
                <div class="dpr-model-section-title">重要闸泵站</div>
              </div>
            </div>
            <a-table
              :columns="stationColumns"
              :data="importantStations"
              :bordered="false"
              :pagination="false"
              :scroll="{ x: 1000 }"
              row-key="modelCode"
            >
              <template #stationStatus="{ record }">
                <a-tag :color="record.status === '已接入' ? 'green' : 'orange'" size="small">{{ record.status }}</a-tag>
              </template>
            </a-table>
          </a-card>

          <a-card class="general-card dpr-model-card">
            <div class="dpr-model-section-head">
              <div>
                <div class="dpr-model-section-title">项目分区信息</div>
              </div>
            </div>
            <a-table
              :columns="zoneColumns"
              :data="projectZones"
              :bordered="false"
              :pagination="false"
              :scroll="{ x: 850 }"
              row-key="code"
            />
          </a-card>

          <a-card class="general-card dpr-model-card">
            <div class="dpr-model-section-head">
              <div>
                <div class="dpr-model-section-title">河流断面信息</div>
              </div>
              <a-select
                v-model="riverSectionVersion"
                :options="riverSectionVersionOptions"
                class="dpr-model-version-select"
                aria-label="河流断面资料版本"
              />
            </div>
            <a-table
              :columns="riverSectionColumns"
              :data="filteredRiverSections"
              :bordered="false"
              :pagination="false"
              :scroll="{ x: 1000 }"
              row-key="code"
            >
              <template #riverSectionState="{ record }">
                <a-tag :color="versionTag(record).color" size="small">{{ versionTag(record).label }}</a-tag>
              </template>
            </a-table>
            <p class="dpr-model-note">历史版本仅供查看，不覆盖当前同步资料。</p>
          </a-card>
        </div>

        <div v-else-if="activeTab === 'rainfall'" class="dpr-rain-layout">
          <aside class="dpr-rain-directory">
            <label class="dpr-rain-label">区域类型</label>
            <a-select :model-value="regionType" :options="['行政区划','河区','库区']" @change="changeRainType" />
            <a-input-search v-model="regionKeyword" placeholder="搜索区域" allow-clear />
            <div class="dpr-rain-tree">
              <a-tree v-if="regionType==='行政区划' && adminRegionTree.length" class="dpr-admin-tree" block-node :auto-expand-parent="false" :data="adminRegionTree" :selected-keys="[selectedRegionId]" :expanded-keys="visibleAdminExpandedKeys" @update:expanded-keys="keys=>{if(!regionKeyword.trim())adminExpandedKeys=keys}" @select="keys=>keys.length && changeRainRegion(keys[0])">
                <template #title="node"><span class="dpr-admin-node"><span>{{node.title}}</span><small>{{node.code}}</small></span></template>
              </a-tree>
              <button v-for="region in (regionType==='行政区划'?[]:visibleRainRegions)" :key="region.id" class="dpr-rain-region" :class="{'is-active':selectedRegionId===region.id}" @click="changeRainRegion(region.id)">
                <span>{{region.name}}</span><small>{{region.code}}</small>
              </button>
              <a-empty v-if="regionType==='行政区划'?!adminRegionTree.length:!visibleRainRegions.length" description="暂无匹配区域" />
            </div>
          </aside>
          <div class="dpr-rain-workspace" :class="{ 'is-panel-collapsed': weightPanelCollapsed }">
            <div class="dpr-rain-map-stage">
              <thiessen-map
                v-if="selectedRainRegion"
                :region="selectedRainRegion"
                :stations="regionDraft"
                :active-code="activeStationCode"
                :panel-collapsed="weightPanelCollapsed"
                @select-station="onSelectMapStation"
                @hover-station="code => activeStationCode = code"
              />
              <div v-else class="dpr-rain-map-empty"><a-empty description="请选择区域" /></div>
              <button
                v-if="selectedRainRegion && weightPanelCollapsed"
                type="button"
                class="dpr-panel-expand-btn"
                @click="weightPanelCollapsed = false"
              >展开站点权重（{{ regionDraft.length }}）</button>
            </div>
            <a-card v-show="!weightPanelCollapsed" class="general-card dpr-rain-panel" :bordered="false">
              <template v-if="selectedRainRegion">
                <div class="dpr-panel-head">
                  <div class="dpr-panel-heading">
                    <h3 class="dpr-rain-title">{{selectedRainRegion.name}}</h3>
                    <div class="dpr-rain-meta"><span>{{selectedRainRegion.code}}</span><a-tag size="small" color="arcoblue">{{selectedRainRegion.type}}</a-tag></div>
                  </div>
                  <div class="dpr-panel-head-actions">
                    <a-button size="small" @click="addRegionStation"><template #icon><icon-plus /></template>添加雨量站</a-button>
                    <a-button size="small" type="text" class="dpr-panel-collapse-btn" @click="weightPanelCollapsed = true">收起</a-button>
                  </div>
                </div>
                <div ref="weightPanelBody" class="dpr-panel-body">
                  <a-table
                    class="dpr-station-table"
                    :columns="regionStationColumns"
                    :data="regionDraft"
                    :bordered="false"
                    :pagination="false"
                    row-key="code"
                    size="small"
                    :row-class="stationRowClass"
                    :row-props="stationRowProps"
                  >
                    <template #code="{record}">{{record.code}}</template>
                    <template #name="{record}">{{record.name}}</template>
                    <template #weight="{record}"><a-input-number v-model="record.weight" :min="0" :max="100" :precision="2" size="small" style="width:78px" /></template>
                    <template #ops="{rowIndex}"><a-button type="text" status="danger" size="small" class="dpr-station-remove-btn" @click="removeRegionStation(rowIndex)">移除</a-button></template>
                  </a-table>
                  <div class="dpr-region-params">
                    <div class="dpr-region-params-title">区域默认参数</div>
                    <a-form :model="regionParamDraft" layout="vertical" class="dpr-region-params-grid">
                      <a-form-item label="面雨量系数"><a-input-number v-model="regionParamDraft.areaCoef" :min="0" :step="0.01" :precision="2" class="dpr-region-param-input" /></a-form-item>
                      <a-form-item label="雨强调整系数"><a-input-number v-model="regionParamDraft.intensityCoef" :min="0.2" :max="5" :step="0.1" :precision="2" class="dpr-region-param-input" /></a-form-item>
                      <a-form-item label="控制面积（km²）" class="dpr-region-param-full"><a-input-number v-model="regionParamDraft.area" :min="0.01" :step="1" :precision="2" placeholder="可选，用于闭合分配" class="dpr-region-param-input" /></a-form-item>
                    </a-form>
                  </div>
                </div>
                <div class="dpr-rain-footer">
                  <span v-if="regionDraft.length" :class="{'dpr-rain-error':Math.abs(regionWeightTotal-100)>0.000001}">权重合计 <strong>{{regionWeightTotal.toFixed(2)}}%</strong></span>
                  <span v-else class="dpr-rain-muted">尚未配置代表站</span>
                  <a-space size="small"><a-button size="small" :disabled="!regionDirty" @click="resetRegionMappings">取消修改</a-button><a-button size="small" type="primary" @click="saveRegionMappings">保存配置</a-button></a-space>
                </div>
              </template>
              <a-empty v-else description="请选择区域" />
            </a-card>
          </div>
          <station-picker v-model:visible="stationPickerVisible" :excluded="regionDraft.map(r=>r.code)" @select="pickedRainStations" />
          <a-modal v-model:visible="regionSwitchVisible" title="当前区域尚未保存" :width="460">
            当前区域的站点或权重已修改，请选择处理方式。
            <template #footer><a-button @click="regionSwitchVisible=false">留在当前</a-button><a-button @click="finishRegionSwitch(false)">放弃并切换</a-button><a-button type="primary" @click="finishRegionSwitch(true)">保存并切换</a-button></template>
          </a-modal>
        </div>

      </div>
    `,
  }

  mountProPage({
    pageKey: 'preparation/rules',
    title: '预报计算参数',
    breadcrumb: true,
    pageComponent: DataPreparationRulesPage,
  })
})()
