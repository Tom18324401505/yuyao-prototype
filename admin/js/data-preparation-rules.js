;(function () {
  const VERSION_STATE_MAP = {
    effective: { label: '生效', color: 'green' },
    draft: { label: '草稿', color: 'orange' },
    retired: { label: '已停用', color: 'gray' },
  }

  const DataPreparationRulesPage = {
    name: 'DataPreparationRulesPage',
    components: { StationPicker: RainfallPageTools.StationPicker },
    data() {
      return {
        versionStateMap: VERSION_STATE_MAP,
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        activeTab: 'rainfall',
        regionType: '行政区划', regionKeyword: '', selectedRegionId: 'admin:330281',
        regionCatalog: RainfallPageTools.catalog(), regionDraft: [], stationPickerVisible: false,
        adminExpandedKeys: ['admin:330281'],
        // 当前区域的默认参数草稿：面雨量系数、雨强调整系数、映射的计算分区。
        // 区域权重为默认页签，首屏即渲染表单，草稿在 data 中直接带入，不能等到 mounted。
        regionParamDraft: RainfallDataset.clone(RainfallDataset.regionParam('admin:330281')),
        // 计算分区集合：场次汇总只采用不重叠且完整覆盖范围的分区；原型中由维护人员登记面积与校核结果。
        partitionSet: RainfallDataset.loadPartitions(),
        partitionDraft: [],
        partitionCheck: 'pending',
        partitionCheckOptions: Object.keys(RainfallDataset.CHECK).map((key) => ({ label: RainfallDataset.CHECK[key].label, value: key })),
        partitionColumns: [
          { title: '分区编码', dataIndex: 'code', width: 160, slotName: 'code' },
          { title: '分区名称', dataIndex: 'name', minWidth: 160, slotName: 'name' },
          { title: '边界引用', dataIndex: 'boundaryRef', minWidth: 200, slotName: 'boundaryRef' },
          { title: '面积（km²）', dataIndex: 'area', width: 160, slotName: 'area' },
          { title: '已映射区域', dataIndex: 'regions', minWidth: 200, slotName: 'regions' },
          { title: '操作', dataIndex: 'ops', width: 80, slotName: 'ops' },
        ],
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
          { title: '控制断面', dataIndex: 'section', minWidth: 180, ellipsis: true, tooltip: true },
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
          { code: 'ZONE-CITY', name: '城区内河分区', type: '平原分区', scope: '城区内河、东排闸及相关控制断面' },
          { code: 'ZONE-MSH', name: '牟山湖片分区', type: '平原分区', scope: '牟山湖、牟山湖泵站及配套排水河段' },
        ],
        riverSectionVersion: 'v2.3',
        riverSectionVersionOptions: [
          { label: 'v2.3（当前同步版）', value: 'v2.3' },
          { label: 'v2.2（历史版）', value: 'v2.2' },
        ],
        riverSections: [
          { river: '姚江干流', reach: '姚江干流上游河段', section: '四明湖出库控制断面', code: 'SEC-SMH-OUT', version: 'v2.3', state: 'effective' },
          { river: '姚江干流', reach: '姚江干流中游河段', section: '丈亭控制断面', code: 'SEC-ZT-01', version: 'v2.3', state: 'effective' },
          { river: '城区内河', reach: '城区东排河段', section: '东排闸前控制断面', code: 'SEC-DP-01', version: 'v2.3', state: 'effective' },
          { river: '姚江干流', reach: '姚江干流上游河段', section: '四明湖出库控制断面', code: 'SEC-SMH-OUT', version: 'v2.2', state: 'retired' },
          { river: '姚江干流', reach: '姚江干流中游河段', section: '丈亭控制断面', code: 'SEC-ZT-01', version: 'v2.2', state: 'retired' },
        ],
        initialDefaultRows: window.LandSurfaceInitials.read().rows,
        initialDefaultsUpdatedAt: window.LandSurfaceInitials.read().updatedAt,
        initialDefaultSaving: false,
        initialSoilStates: window.LandSurfaceInitials.STATES,
        initialActiveState: 'humid',
        regionMappings: window.RainfallStationUtils.loadMappings().map((row, index) => ({ ...row, _key: 'rg-' + index + '-' + Date.now() })),
        regionStationColumns: [
          
          { title: '雨量站编码', dataIndex: 'code', width: 150, slotName: 'code' },
          { title: '雨量站名称', dataIndex: 'name', width: 160, slotName: 'name' },
          { title: '权重（%）', dataIndex: 'weight', width: 150, slotName: 'weight' },
          { title: '操作', dataIndex: 'ops', width: 80, slotName: 'ops' },
        ],
        initialDefaultColumns: [
          { title: '水库名称', dataIndex: 'engineering', width: 140, fixed: 'left' },
          { title: '工程规模', dataIndex: 'scale', width: 100 },
          ...window.LandSurfaceInitials.FIELDS.map((field) => ({
            title: field.label + '（' + field.symbol + (field.unit ? '，' + field.unit : '') + '）',
            dataIndex: field.key,
            slotName: field.key,
            minWidth: field.key === 's0' ? 250 : 215,
          })),
          { title: '配置状态', dataIndex: 'status', width: 100, slotName: 'initialDefaultStatus' },
        ],
      }
    },
    computed: {
      filteredRiverSections() {
        return this.riverSections.filter((item) => item.version === this.riverSectionVersion)
      },
      filteredInitialDefaultRows() {
        return this.initialDefaultRows.filter((item) => item.state === this.initialActiveState)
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
      partitionOptions() { return this.partitionSet.rows.map(r => ({ label: r.name + '（' + r.code + '）', value: r.id })) },
      partitionDirty() { return JSON.stringify(this.partitionDraft) !== JSON.stringify(this.partitionSet.rows) || this.partitionCheck !== this.partitionSet.checkStatus },
      regionTotals() {
        const totals = {}
        this.regionMappings.forEach((row) => {
          const key = row.region || '未命名区域'
          totals[key] = (totals[key] || 0) + Number(row.weight || 0)
        })
        return totals
      },
    },
    mounted() {
      this.loadRegionDraft()
      this.loadPartitionDraft()
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      initialDefaultComplete(record) {
        return window.LandSurfaceInitials.isComplete(record)
      },
      saveInitialDefaults() {
        this.initialDefaultSaving = true
        try {
          const result = window.LandSurfaceInitials.save(this.initialDefaultRows)
          this.initialDefaultRows = result.rows
          this.initialDefaultsUpdatedAt = result.updatedAt
          ArcoVue.Message.success('下垫面初值默认值已保存，新发起预报将按土壤状态与对应水库带入')
        } catch (error) {
          ArcoVue.Message.warning(error.message || '默认值保存失败，请检查输入')
        } finally {
          this.initialDefaultSaving = false
        }
      },
      versionTag(record) {
        return this.versionStateMap[record.state] || this.versionStateMap.draft
      },
      paramKey(param) {
        const row = param || {}
        return JSON.stringify({ areaCoef: row.areaCoef === '' || row.areaCoef === null || row.areaCoef === undefined ? '' : Number(row.areaCoef), intensityCoef: row.intensityCoef === '' || row.intensityCoef === null || row.intensityCoef === undefined ? '' : Number(row.intensityCoef), partitionId: row.partitionId || '' })
      },
      loadRegionDraft() {
        this.regionDraft = this.selectedRainRegion ? this.regionMappings.filter(r => RainfallPageTools.matches(r, this.selectedRainRegion)).map(r => ({...r})) : []
        this.regionParamDraft = RainfallDataset.clone(RainfallDataset.regionParam(this.selectedRainRegion ? this.selectedRainRegion.id : ''))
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
        if (param.partitionId && !this.partitionSet.rows.some(r => r.id === param.partitionId)) { ArcoVue.Message.warning('所选计算分区不存在，请重新选择'); return false }
        // 只固化已显式保存过的区域：其余区域带入的预置（preset 标记）不随本次保存写成已保存配置，之后仍以预置为准。
        const kept = this.regionMappings.filter(r => !RainfallPageTools.matches(r, region) && !r.preset)
        this.regionMappings = kept.concat(this.regionDraft.map(r => ({ code: r.code, name: r.name, weight: r.weight, region: region.name, regionId: region.id, regionType: region.type })))
        MonitoringPrepStore.save(MonitoringPrepStore.KEYS.regionRainfall, this.regionMappings)
        RainfallDataset.saveRegionParams({ [region.id]: { areaCoef, intensityCoef, partitionId: param.partitionId || '' } })
        // 记录本区域已显式保存（含保存为空），再重新载入：未保存过的区域继续带入预置。
        RainfallDataset.markRegionConfigured(region.id)
        this.regionMappings = window.RainfallStationUtils.loadMappings().map((row, index) => ({ ...row, _key: 'rg-' + index + '-' + Date.now() }))
        this.loadRegionDraft()
        ArcoVue.Message.success(this.regionDraft.length ? '区域权重与默认参数已保存' : '区域默认参数已保存')
        return true
      },
      resetRegionMappings() { this.loadRegionDraft() },
      loadPartitionDraft() { this.partitionDraft = RainfallDataset.clone(this.partitionSet.rows); this.partitionCheck = this.partitionSet.checkStatus },
      addPartition() { this.partitionDraft.push({ id: 'cp-' + Date.now(), code: '', name: '', boundaryRef: '', area: '' }) },
      removePartition(index) { this.partitionDraft.splice(index, 1) },
      // 项目分区信息为模型平台同步的只读资料；带入编码、名称与分区类型，面积不推定，须人工补充。
      importPartitions() {
        const rows = this.projectZones.filter(z => !this.partitionDraft.some(r => r.code === z.code)).map(z => ({ id: 'cp-' + z.code, code: z.code, name: z.name, boundaryRef: z.type, area: '' }))
        if (!rows.length) return ArcoVue.Message.warning('项目分区信息已全部带入')
        this.partitionDraft = this.partitionDraft.concat(rows)
      },
      // 已映射区域：含已保存的区域参数与预置映射（余姚市 → 余姚市全域）。
      partitionMapped(id) {
        const params = RainfallDataset.loadRegionParams()
        return this.regionCatalog.filter(r => (params[r.id] || RainfallDataset.PRESET_REGION_PARAMS[r.id] || {}).partitionId === id).map(r => r.name)
      },
      savePartitionSet() {
        const empty = value => value === null || value === undefined || value === ''
        for (const row of this.partitionDraft) {
          if (!String(row.code || '').trim()) return ArcoVue.Message.warning('请填写分区编码')
          if (!String(row.name || '').trim()) return ArcoVue.Message.warning('请填写分区名称')
          if (!empty(row.area) && !(Number(row.area) > 0)) return ArcoVue.Message.warning(row.name + '：面积须大于 0，或留空待补')
        }
        if (new Set(this.partitionDraft.map(r => String(r.code).trim())).size !== this.partitionDraft.length) return ArcoVue.Message.warning('分区编码重复')
        const removed = this.partitionSet.rows.filter(r => !this.partitionDraft.some(d => d.id === r.id))
        this.partitionSet = RainfallDataset.savePartitions({ checkStatus: this.partitionCheck, rows: this.partitionDraft.map(r => ({ id: r.id, code: String(r.code).trim(), name: String(r.name).trim(), boundaryRef: String(r.boundaryRef || '').trim(), area: empty(r.area) ? '' : Number(r.area) })) })
        // 被移除分区的区域映射同步解除；已保存资料持有自己的分区快照，不受影响。
        if (removed.length) {
          const params = RainfallDataset.loadRegionParams(), patch = {}
          Object.keys(params).forEach(key => { if (removed.some(r => r.id === params[key].partitionId)) patch[key] = Object.assign({}, params[key], { partitionId: '' }) })
          RainfallDataset.saveRegionParams(patch)
          this.loadRegionDraft()
        }
        ArcoVue.Message.success('计算分区已保存')
      },
    },
    template: `
      <div class="list-search-table-page dpr-page">
        <a-card class="general-card dpr-tabs-card">
          <a-tabs v-model:active-key="activeTab" class="dpr-main-tabs">
            <a-tab-pane key="rainfall" title="区域雨量站权重"></a-tab-pane>
            <a-tab-pane key="partitions" title="计算分区"></a-tab-pane>
            <a-tab-pane key="initials" title="下垫面初值默认值"></a-tab-pane>
            <a-tab-pane key="model" title="数据同步与模型"></a-tab-pane>
          </a-tabs>
        </a-card>

        <div v-if="activeTab === 'model'" class="dpr-model-view">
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
          <a-card class="general-card dpr-rain-content" :bordered="false">
            <template v-if="selectedRainRegion">
              <div class="dpr-model-section-head">
                <div><h3 class="dpr-rain-title">{{selectedRainRegion.name}}</h3><div class="dpr-rain-meta">{{selectedRainRegion.code}} <a-divider direction="vertical" /> {{selectedRainRegion.type}}</div></div>
                <a-button @click="addRegionStation"><template #icon><icon-plus /></template>添加雨量站</a-button>
              </div>
              <a-table :columns="regionStationColumns" :data="regionDraft" :bordered="false" :pagination="false" row-key="code" :scroll="{x:600}">
                <template #code="{record}">{{record.code}}</template><template #name="{record}">{{record.name}}</template>
                <template #weight="{record}"><a-input-number v-model="record.weight" :min="0" :max="100" :precision="2" style="width:130px" /></template>
                <template #ops="{rowIndex}"><a-button type="text" status="danger" @click="removeRegionStation(rowIndex)">移除</a-button></template>
              </a-table>
              <div class="dpr-region-params">
                <div class="dpr-region-params-title">区域默认参数</div>
                <a-form :model="regionParamDraft" :layout="isMobile ? 'vertical' : 'inline'">
                  <a-form-item label="面雨量系数"><a-input-number v-model="regionParamDraft.areaCoef" :min="0" :step="0.01" :precision="2" class="dpr-region-param-input" /></a-form-item>
                  <a-form-item label="雨强调整系数"><a-input-number v-model="regionParamDraft.intensityCoef" :min="0.01" :step="0.1" :precision="2" class="dpr-region-param-input" /></a-form-item>
                  <a-form-item label="计算分区"><a-select v-model="regionParamDraft.partitionId" :options="partitionOptions" placeholder="不参与场次汇总" allow-clear class="dpr-region-partition-select" /></a-form-item>
                </a-form>
              </div>
              <div class="dpr-rain-footer">
                <span v-if="regionDraft.length" :class="{'dpr-rain-error':Math.abs(regionWeightTotal-100)>0.000001}">权重合计 <strong>{{regionWeightTotal.toFixed(2)}}%</strong></span>
                <span v-else class="dpr-rain-muted">尚未配置代表站</span>
                <a-space><a-button :disabled="!regionDirty" @click="resetRegionMappings">取消修改</a-button><a-button type="primary" @click="saveRegionMappings">保存配置</a-button></a-space>
              </div>
            </template>
            <a-empty v-else description="请选择区域" />
          </a-card>
          <station-picker v-model:visible="stationPickerVisible" :excluded="regionDraft.map(r=>r.code)" @select="pickedRainStations" />
          <a-modal v-model:visible="regionSwitchVisible" title="当前区域尚未保存" :width="460">
            当前区域的站点或权重已修改，请选择处理方式。
            <template #footer><a-button @click="regionSwitchVisible=false">留在当前</a-button><a-button @click="finishRegionSwitch(false)">放弃并切换</a-button><a-button type="primary" @click="finishRegionSwitch(true)">保存并切换</a-button></template>
          </a-modal>
        </div>

        <div v-else-if="activeTab === 'partitions'" class="dpr-model-view">
          <a-card class="general-card dpr-model-card">
            <div class="dpr-model-section-head">
              <div class="dpr-model-section-title">计算分区</div>
              <a-space>
                <a-button @click="importPartitions">从项目分区信息带入</a-button>
                <a-button type="primary" @click="addPartition"><template #icon><icon-plus /></template>新增分区</a-button>
              </a-space>
            </div>
            <a-table :columns="partitionColumns" :data="partitionDraft" :bordered="false" :pagination="false" :scroll="{ x: 1000 }" row-key="id">
              <template #code="{ record }"><a-input v-model="record.code" placeholder="如 ZONE-YJ-UP" allow-clear /></template>
              <template #name="{ record }"><a-input v-model="record.name" placeholder="分区名称" allow-clear /></template>
              <template #boundaryRef="{ record }"><a-input v-model="record.boundaryRef" placeholder="空间档案 / 模型配置的边界标识" allow-clear /></template>
              <template #area="{ record }"><a-input-number v-model="record.area" :min="0" :precision="2" placeholder="待补充" class="dpr-region-param-input" /></template>
              <template #regions="{ record }">{{ partitionMapped(record.id).join('、') || '—' }}</template>
              <template #ops="{ rowIndex }"><a-button type="text" status="danger" @click="removePartition(rowIndex)">移除</a-button></template>
            </a-table>
            <div class="dpr-partition-foot">
              <span class="dpr-partition-check">分区校核结果 <a-select v-model="partitionCheck" :options="partitionCheckOptions" class="dpr-region-partition-select" /></span>
              <a-space><a-button :disabled="!partitionDirty" @click="loadPartitionDraft">取消修改</a-button><a-button type="primary" @click="savePartitionSet">保存</a-button></a-space>
            </div>
          </a-card>
        </div>

        <div v-else class="dpr-model-view dpr-initial-view">
          <a-alert type="info" show-icon class="dpr-model-alert">
            此处按土壤状态与水库分别维护下垫面初值默认值，不修改模型平台同步参数。新发起预报逐库带入，当前场次的人工修改不回写本页。
          </a-alert>

          <a-card class="general-card dpr-model-card">
            <div class="dpr-model-section-head">
              <div>
                <div class="dpr-model-section-title">下垫面初值默认值</div>
              </div>
              <a-button type="primary" :loading="initialDefaultSaving" @click="saveInitialDefaults">保存默认值</a-button>
            </div>
            <a-tabs v-model:active-key="initialActiveState" class="dpr-initial-state-tabs">
              <a-tab-pane v-for="state in initialSoilStates" :key="state.value" :title="state.label" />
            </a-tabs>
            <a-table
              :columns="initialDefaultColumns"
              :data="filteredInitialDefaultRows"
              :bordered="false"
              :pagination="false"
              :scroll="{ x: 1540 }"
              row-key="key"
            >
              <template #wu0="{ record }"><a-input-number v-model="record.wu0" class="dpr-initial-input" :precision="2" :min="0" size="small" placeholder="未配置" /></template>
              <template #wl0="{ record }"><a-input-number v-model="record.wl0" class="dpr-initial-input" :precision="2" :min="0" size="small" placeholder="未配置" /></template>
              <template #wd0="{ record }"><a-input-number v-model="record.wd0" class="dpr-initial-input" :precision="2" :min="0" size="small" placeholder="未配置" /></template>
              <template #s0="{ record }"><a-input-number v-model="record.s0" class="dpr-initial-input" :precision="2" :min="0" size="small" placeholder="未配置" /></template>
              <template #fr0="{ record }"><a-input-number v-model="record.fr0" class="dpr-initial-input" :precision="2" :min="0" size="small" placeholder="未配置" /></template>
              <template #initialDefaultStatus="{ record }">
                <a-tag :color="initialDefaultComplete(record) ? 'green' : 'gray'" size="small">
                  {{ initialDefaultComplete(record) ? '已配置' : '未配置' }}
                </a-tag>
              </template>
            </a-table>
            <div class="dpr-initial-foot">
              <span>每座水库五项全填或全空；同一状态四库全部配置完整后，才供预报选择。FR0 单位待模型接口确认，不预设 0—1 范围。</span>
              <span class="dpr-initial-time">{{ initialDefaultsUpdatedAt ? '最近保存：' + initialDefaultsUpdatedAt : '偏湿润四库暂沿用附件示意值，可逐库修改' }}</span>
            </div>
          </a-card>
        </div>

      </div>
    `,
  }

  mountProPage({
    pageKey: 'preparation/rules',
    title: '准备规则',
    breadcrumb: true,
    pageComponent: DataPreparationRulesPage,
  })
})()
