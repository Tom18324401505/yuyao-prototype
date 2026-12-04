;(function () {
  const store = window.EngineeringArchive
  const currentType = store.currentType()
  const config = store.typeConfig[currentType]

  function emptyForm() {
    const form = {
      code: '',
      name: '',
      basin: '',
      district: '',
      manageUnit: '',
      runStatus: '',
    }
    config.filters.forEach((field) => { form[field.key] = '' })
    return form
  }

  const EngineeringListPage = {
    name: 'EngineeringListPage',
    components: { AdministrativeSelect: SpatialArchive.AdministrativeSelect },
    data() {
      return {
        currentType,
        config,
        commonFields: store.commonFields,
        structureConfigs: store.structureConfigs,
        runStatusMap: store.runStatusMap,
        basinOptions: (() => {
          const spatial = window.SpatialArchive
          const list = spatial && spatial.data && Array.isArray(spatial.data.basins)
            ? spatial.data.basins.map((item) => ({ label: item.name, value: item.name }))
            : []
          return list.concat([{ label: '其他流域', value: '其他流域' }])
        })(),
        runStatusOptions: Object.entries(store.runStatusMap).map(([value, item]) => ({ label: item.label, value })),
        form: emptyForm(),
        searchExpanded: false,
        isMobile: window.innerWidth <= 768,
        mockList: store.load(),
        data: [],
        loading: false,
        pagination: { current: 1, pageSize: 10, total: 0 },
        drawerVisible: false,
        drawerMode: 'create',
        editorTab: 'master',
        editorOnly: false,
        editorBack: '',
        editor: store.emptyRecord(currentType),
        saving: false,
      }
    },
    computed: {
      typeLabel() {
        return config.label
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 780
      },
      drawerTitle() {
        if (this.editorOnly) {
          const names = { master: '基础信息', typed: '工程特征', gates: '闸孔明细', dam: '挡水建筑物', discharge: '泄水建筑物' }
          return '编辑' + (names[this.editorTab] || this.typeLabel)
        }
        return (this.drawerMode === 'create' ? '新增' : '编辑') + this.typeLabel
      },
      hasAdvancedFilters() {
        return ['district', 'manageUnit', 'runStatus']
          .concat(config.filters.map((field) => field.key))
          .some((key) => !!this.form[key])
      },
      spatialFields() {
        return store.spatialFields.filter((field) => field.hideFor !== this.currentType)
      },
      columns() {
        const commonBefore = [
          { title: '工程名称', dataIndex: 'name', width: 175, ellipsis: true, tooltip: true },
        ]
        const typed = config.listFields.map((field) => ({
          title: field.label + (field.unit ? '（' + field.unit + '）' : ''),
          dataIndex: field.key,
          width: field.width || 120,
          slotName: 'typed',
        }))
        const commonAfter = [
          { title: '管理单位', dataIndex: 'manageUnit', width: 190, ellipsis: true, tooltip: true },
          { title: '运行状态', dataIndex: 'runStatus', width: 95, slotName: 'runStatus' },
          { title: '启用', dataIndex: 'enabled', width: 80, slotName: 'enabled' },
          { title: '操作', dataIndex: 'operations', width: 220, fixed: 'right', slotName: 'operations' },
        ]
        return commonBefore.concat(typed, commonAfter)
      },
      tableScrollX() {
        return this.columns.reduce((total, column) => total + (column.width || 140), 0)
      },
      gateDetailComplete() {
        return Number(this.editor.gateCount) === (this.editor.gates || []).length
      },
    },
    mounted() {
      this._onResize = () => { this.isMobile = window.innerWidth <= 768 }
      window.addEventListener('resize', this._onResize)
      this.fetchData(1, this.pagination.pageSize)
      const query = new URLSearchParams(window.location.search)
      const editId = query.get('edit')
      const target = editId && this.mockList.find((record) => record.id === editId && record.type === this.currentType)
      if (target) this.openEdit(target, query.get('tab'), query.get('only') === '1', query.get('back') || '')
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      fieldOptions(field) {
        return store.fieldOptions(field)
      },
      changeAdministrativeRegion(value) {
        this.editor.district = value
        const region = SpatialArchive.administrativeRegions().find(r => r.name === value)
        this.editor.adminRegionKey = region ? region.key : ''
      },
      displayField(record, dataIndex) {
        const field = config.listFields.find((item) => item.key === dataIndex) || { key: dataIndex }
        return store.display(record, field)
      },
      toggleSearchExpand() {
        this.searchExpanded = !this.searchExpanded
      },
      filterRows() {
        const f = this.form
        return this.mockList.filter((record) => {
          if (record.type !== this.currentType) return false
          if (f.code && record.code.indexOf(f.code.trim()) === -1) return false
          if (f.name && record.name.indexOf(f.name.trim()) === -1) return false
          if (f.basin && record.basin !== f.basin) return false
          if (f.district) {
            const district = String(record.district || '')
            const selected = SpatialArchive.administrativeRegions().find(r => r.name === f.district)
            const candidates = selected && selected.key === 'city' ? SpatialArchive.administrativeRegions().map(r => r.name) : [f.district]
            if (!candidates.some(name => district.includes(name))) return false
          }
          if (f.manageUnit && record.manageUnit.indexOf(f.manageUnit.trim()) === -1) return false
          if (f.runStatus && record.runStatus !== f.runStatus) return false
          for (const field of config.filters) {
            if (f[field.key] && record[field.key] !== f[field.key]) return false
          }
          return true
        })
      },
      fetchData(page, pageSize) {
        this.loading = true
        setTimeout(() => {
          const list = this.filterRows()
          const size = pageSize || this.pagination.pageSize
          const start = (page - 1) * size
          this.data = list.slice(start, start + size)
          this.pagination = { current: page, pageSize: size, total: list.length }
          this.loading = false
        }, 160)
      },
      onSearch() {
        this.fetchData(1, this.pagination.pageSize)
      },
      onReset() {
        this.form = emptyForm()
        this.searchExpanded = false
        this.fetchData(1, this.pagination.pageSize)
      },
      onPageChange(page) {
        this.fetchData(page, this.pagination.pageSize)
      },
      onPageSizeChange(pageSize) {
        this.fetchData(1, pageSize)
      },
      onRefreshTable() {
        this.mockList = store.load()
        this.fetchData(this.pagination.current, this.pagination.pageSize)
        ArcoVue.Message.success('已刷新')
      },
      ensureStructures() {
        if (this.currentType !== 'reservoir') return
        Object.values(this.structureConfigs).forEach((structure) => {
          if (!Array.isArray(this.editor[structure.recordKey])) this.editor[structure.recordKey] = []
        })
      },
      openCreate() {
        this.drawerMode = 'create'
        this.editorTab = 'master'
        this.editorOnly = false
        this.editorBack = ''
        this.editor = store.emptyRecord(this.currentType)
        this.drawerVisible = true
      },
      openEdit(record, tab, only, back) {
        this.drawerMode = 'edit'
        this.editorTab = tab || 'master'
        this.editorOnly = !!only
        this.editorBack = back || ''
        this.editor = store.clone(record)
        if (this.currentType === 'sluice' && !this.editor.gates) this.editor.gates = []
        this.ensureStructures()
        this.drawerVisible = true
      },
      closeDrawer() {
        if (this.editorOnly && this.editorBack && this.editor && this.editor.id) {
          window.location.href = store.detailUrl(this.currentType, this.editor.id) + '&tab=' + encodeURIComponent(this.editorBack)
          return
        }
        this.drawerVisible = false
      },
      addGate() {
        const sequence = (this.editor.gates || []).length + 1
        const gateId = 'GATE-NEW-' + Date.now()
        this.editor.gates.push({
          gateId,
          code: gateId,
          name: '第 ' + sequence + ' 孔',
          order: sequence,
          width: null,
          maxOpening: null,
          gateType: '',
          hoistType: '',
          deviceRef: '',
          bottomElevation: null,
        })
      },
      removeGate(index) {
        this.editor.gates.splice(index, 1)
      },
      addStructure(structureKey) {
        const structure = this.structureConfigs[structureKey]
        if (!structure || this.currentType !== 'reservoir') return
        this.ensureStructures()
        const record = { structureId: structureKey.toUpperCase() + '-NEW-' + Date.now() }
        structure.fields.forEach((field) => {
          record[field.key] = field.kind === 'number' ? null : ''
        })
        this.editor[structure.recordKey].push(record)
      },
      removeStructure(structureKey, index) {
        const structure = this.structureConfigs[structureKey]
        if (structure) this.editor[structure.recordKey].splice(index, 1)
      },
      onSave() {
        const editor = this.editor
        const requiredFields = this.commonFields.concat(config.editorFields).filter((field) => field.required)
        const missingField = requiredFields.find((field) => {
          const value = editor[field.key]
          return value === null || value === undefined || String(value).trim() === ''
        })
        if (missingField) {
          this.editorTab = this.commonFields.some((field) => field.key === missingField.key) ? 'master' : 'typed'
          ArcoVue.Message.warning('请填写' + missingField.label)
          return
        }
        const duplicated = this.mockList.some((record) => record.code === editor.code && record.id !== editor.id)
        if (duplicated) {
          this.editorTab = 'master'
          ArcoVue.Message.warning('工程代码已存在，请使用全平台唯一代码')
          return
        }
        this.saving = true
        setTimeout(() => {
          if (this.drawerMode === 'create') {
            const record = store.clone(editor)
            record.id = String(Date.now())
            record.type = this.currentType
            this.mockList.unshift(record)
          } else {
            const index = this.mockList.findIndex((record) => record.id === editor.id)
            if (index !== -1) {
              const record = store.clone(editor)
              record.type = this.currentType
              this.mockList.splice(index, 1, record)
            }
          }
          store.save(this.mockList)
          this.saving = false
          this.drawerVisible = false
          if (this.editorOnly && this.editorBack) {
            window.location.href = store.detailUrl(this.currentType, editor.id) + '&tab=' + encodeURIComponent(this.editorBack)
            return
          }
          this.fetchData(1, this.pagination.pageSize)
          ArcoVue.Message.success(this.typeLabel + '档案已保存，列表与详情同步更新')
        }, 200)
      },
      onToggleStatus(record) {
        const enable = record.enabled === false
        record.enabled = enable
        store.save(this.mockList)
        ArcoVue.Message.success((enable ? '已启用：' : '已停用：') + record.name + (enable ? '，已恢复在相关页面和下拉中显示' : '，相关页面和下拉中不再显示'))
        this.fetchData(this.pagination.current, this.pagination.pageSize)
      },
      onDelete(record) {
        ArcoVue.Modal.confirm({
          title: '删除' + this.typeLabel,
          content: record.referenced
            ? '该工程被方案或任务引用。确定删除「' + record.name + '」？'
            : '确定删除「' + record.name + '」？',
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.mockList = this.mockList.filter((item) => item.id !== record.id)
            store.save(this.mockList)
            const total = this.mockList.filter((item) => item.type === this.currentType).length
            const maxPage = Math.max(1, Math.ceil(total / this.pagination.pageSize) || 1)
            this.fetchData(Math.min(this.pagination.current, maxPage), this.pagination.pageSize)
            ArcoVue.Message.success('已删除')
          },
        })
      },
      goDetail(record) {
        window.location.href = store.detailUrl(this.currentType, record.id)
      },
      onRowDblClick(record) {
        this.goDetail(record)
      },
    },
    template: `
      <div class="list-search-table-page engineering-list-page">
        <a-card class="general-card pro-page-card">
          <a-row class="pro-search-panel">
            <a-col :flex="isMobile ? '100%' : 1">
              <a-form
                class="pro-search-form"
                :class="{ 'is-collapsed': !searchExpanded }"
                :model="form"
                :layout="isMobile ? 'vertical' : 'horizontal'"
                :label-col-props="isMobile ? undefined : { flex: '7em' }"
                :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                label-align="left"
              >
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="code" label="工程代码">
                      <a-input v-model="form.code" placeholder="请输入工程代码" allow-clear @press-enter="onSearch" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="name" label="工程名称">
                      <a-input v-model="form.name" placeholder="请输入名称" allow-clear @press-enter="onSearch" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="basin" label="空间关联">
                      <a-select v-model="form.basin" :options="basinOptions" placeholder="全部流域" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="district" label="行政区划">
                      <administrative-select v-model="form.district" value-mode="name" placeholder="全部" />
                    </a-form-item>
                  </a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="manageUnit" label="管理单位">
                      <a-input v-model="form.manageUnit" placeholder="请输入管理单位" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col v-show="searchExpanded" :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item field="runStatus" label="运行状态">
                      <a-select v-model="form.runStatus" :options="runStatusOptions" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                  <a-col v-for="field in config.filters" v-show="searchExpanded" :key="field.key" :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                    <a-form-item :field="field.key" :label="field.label">
                      <a-select v-model="form[field.key]" :options="fieldOptions(field)" placeholder="全部" allow-clear />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
            </a-col>
            <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
            <a-col
              :flex="isMobile ? '100%' : searchExpanded ? '86px' : 'none'"
              class="pro-search-actions"
              :class="{ 'is-collapsed': !searchExpanded || isMobile, 'is-mobile': isMobile }"
            >
              <a-button type="primary" @click="onSearch"><template #icon><icon-search /></template>查询</a-button>
              <a-button @click="onReset"><template #icon><icon-refresh /></template>重置</a-button>
              <a-button type="text" class="pro-search-toggle" @click="toggleSearchExpand">
                <span class="pro-search-toggle-text">
                  {{ searchExpanded ? '收起' : '展开' }}
                  <span v-if="!searchExpanded && hasAdvancedFilters" class="pro-search-toggle-dot"></span>
                </span>
                <icon-up v-if="searchExpanded" class="pro-search-toggle-icon" />
                <icon-down v-else class="pro-search-toggle-icon" />
              </a-button>
            </a-col>
          </a-row>
        </a-card>

        <a-card class="general-card">
          <div class="pro-toolbar">
            <h2 class="pro-menu-title">{{ typeLabel }}档案</h2>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="openCreate"><template #icon><icon-plus /></template>新增{{ typeLabel }}</a-button>
              <a-tooltip content="刷新">
                <a-button class="pro-toolbar-icon-btn" @click="onRefreshTable"><template #icon><icon-refresh /></template></a-button>
              </a-tooltip>
            </div>
          </div>
          <a-table
            :columns="columns"
            :data="data"
            :loading="loading"
            :bordered="false"
            :pagination="false"
            :scroll="{ x: tableScrollX }"
            row-key="id"
            @row-dblclick="onRowDblClick"
          >
            <template #typed="{ record, column }">
              <a-tag v-if="column.dataIndex === 'gateDetailStatus'" :color="record.gateCount === (record.gates || []).length ? 'green' : 'orange'" size="small">
                {{ displayField(record, column.dataIndex) }}
              </a-tag>
              <span v-else>{{ displayField(record, column.dataIndex) }}</span>
            </template>
            <template #runStatus="{ record }">
              <a-tag :color="runStatusMap[record.runStatus].color" size="small">{{ runStatusMap[record.runStatus].label }}</a-tag>
            </template>
            <template #enabled="{ record }">
              <a-tag :color="record.enabled === false ? 'gray' : 'green'" size="small">{{ record.enabled === false ? '停用' : '启用' }}</a-tag>
            </template>
            <template #operations="{ record }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click.stop="goDetail(record)"><template #icon><icon-more /></template>更多</a-button>
                <a-popconfirm
                  :content="record.enabled === false ? '启用后，该工程恢复在相关页面和下拉选择中显示。' : '停用后，该工程不在相关页面和下拉选择中显示，档案本身仍保留。'"
                  position="left"
                  @ok="onToggleStatus(record)"
                >
                  <a-button type="text" size="small" @click.stop><template #icon><icon-poweroff /></template>{{ record.enabled === false ? '启用' : '停用' }}</a-button>
                </a-popconfirm>
                <a-button type="text" status="danger" size="small" @click.stop="onDelete(record)"><template #icon><icon-delete /></template>删除</a-button>
              </a-space>
            </template>
          </a-table>
          <div class="pro-table-footer">
            <div class="pro-table-note">当前为{{ typeLabel }}固定列表；缺失资料显示“—”，不以 0 代替。</div>
            <a-pagination
              v-model:current="pagination.current"
              :total="pagination.total"
              :page-size="pagination.pageSize"
              show-total
              show-page-size
              @change="onPageChange"
              @page-size-change="onPageSizeChange"
            />
          </div>
        </a-card>

        <a-drawer
          v-if="drawerVisible"
          :visible="true"
          :width="drawerWidth"
          :title="drawerTitle"
          unmount-on-close
          @cancel="closeDrawer"
        >
          <a-alert class="engineering-editor-alert" type="info">
            字段按 V3.1 字段表及附件对齐；数据为原型示意，工程信息按当前档案维护，不设版本管理。
          </a-alert>
          <a-tabs v-model:active-key="editorTab" type="line" :class="{ 'engineering-editor-single': editorOnly }">
            <a-tab-pane v-if="!editorOnly || editorTab === 'master'" key="master" title="基础信息">
              <a-form :model="editor" layout="vertical">
                <a-row :gutter="16">
                  <a-col v-for="field in commonFields" :key="field.key" :span="field.span || 12" :xs="24" :sm="field.span || 12">
                    <a-form-item :label="field.label" :required="field.required" asterisk-position="end">
                      <administrative-select v-if="field.key === 'district'" :model-value="editor.district" value-mode="name" @change="changeAdministrativeRegion" />
                      <a-select v-else-if="field.kind === 'runStatus'" v-model="editor[field.key]" :options="runStatusOptions" />
                      <a-input v-else v-model="editor[field.key]" :placeholder="field.kind === 'date' ? 'YYYY-MM-DD' : '请输入' + field.label" allow-clear />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
            </a-tab-pane>
            <a-tab-pane v-if="!editorOnly || editorTab === 'typed'" key="typed" :title="typeLabel + '工程特征'">
              <a-form :model="editor" layout="vertical">
                <a-row :gutter="16">
                  <a-col v-for="field in config.editorFields" :key="field.key" :span="12" :xs="24" :sm="12">
                    <a-form-item :label="field.label + (field.unit ? '（' + field.unit + '）' : '')" :required="field.required" asterisk-position="end">
                      <a-select v-if="field.kind === 'select'" v-model="editor[field.key]" :options="fieldOptions(field)" allow-clear />
                      <div v-else-if="field.kind === 'number'" class="engineering-unit-input">
                        <a-input-number v-model="editor[field.key]" :precision="field.precision" :min="field.min" placeholder="未填报" />
                      </div>
                      <a-input v-else v-model="editor[field.key]" :placeholder="field.kind === 'date' ? 'YYYY-MM-DD' : '请输入' + field.label" allow-clear />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
              <p v-if="currentType === 'levee'" class="eng-note">已有沿程资料时，不以单一堤顶高程代替；详细堤段与河段映射待 E-05。</p>
            </a-tab-pane>
            <a-tab-pane v-if="currentType === 'sluice' && (!editorOnly || editorTab === 'gates')" key="gates" title="闸孔明细">
              <div class="engineering-subsection-heading">
                <span>逐孔资料</span>
                <a-button type="text" @click="addGate"><template #icon><icon-plus /></template>新增闸孔</a-button>
              </div>
              <a-alert :type="gateDetailComplete ? 'success' : 'warning'" class="engineering-gate-status">
                闸孔数量 {{ editor.gateCount || 0 }}，有效明细 {{ editor.gates.length }} 条；数量不一致时标记不完整，不自动虚构闸孔。
              </a-alert>
              <div v-for="(gate, index) in editor.gates" :key="gate.gateId" class="engineering-gate-card">
                <div class="engineering-subsection-heading">
                  <span>{{ gate.name }}<small>稳定 ID：{{ gate.gateId }}</small></span>
                  <a-button type="text" status="danger" size="small" @click="removeGate(index)">移除</a-button>
                </div>
                <a-form :model="gate" layout="vertical">
                  <a-row :gutter="12">
                    <a-col :span="12"><a-form-item label="闸孔编码"><a-input v-model="gate.code" /></a-form-item></a-col>
                    <a-col :span="12"><a-form-item label="闸孔名称"><a-input v-model="gate.name" /></a-form-item></a-col>
                    <a-col :span="12"><a-form-item label="顺序"><a-input-number v-model="gate.order" :min="1" :precision="0" /></a-form-item></a-col>
                    <a-col :span="12"><a-form-item label="净宽（m）"><a-input-number v-model="gate.width" :min="0" :precision="2" /></a-form-item></a-col>
                    <a-col :span="12"><a-form-item label="最大开度（m）"><a-input-number v-model="gate.maxOpening" :min="0" :precision="2" /></a-form-item></a-col>
                    <a-col :span="12"><a-form-item label="闸底高程（m）"><a-input-number v-model="gate.bottomElevation" :precision="2" /></a-form-item></a-col>
                    <a-col :span="12"><a-form-item label="闸门型式"><a-input v-model="gate.gateType" /></a-form-item></a-col>
                    <a-col :span="12"><a-form-item label="启闭机型式"><a-input v-model="gate.hoistType" /></a-form-item></a-col>
                    <a-col :span="24"><a-form-item label="设备引用"><a-input v-model="gate.deviceRef" placeholder="仅引用本工程设备" /></a-form-item></a-col>
                  </a-row>
                </a-form>
              </div>
            </a-tab-pane>
            <a-tab-pane v-if="currentType === 'reservoir' && (!editorOnly || editorTab === 'dam')" key="dam" title="挡水建筑物">
              <div class="engineering-subsection-heading">
                <span>挡水建筑物明细</span>
                <a-button type="text" @click="addStructure('dam')"><template #icon><icon-plus /></template>新增挡水建筑物</a-button>
              </div>
              <a-empty v-if="!editor.damStructures.length" description="暂无挡水建筑物，点击右上角新增" />
              <div v-for="(record, index) in editor.damStructures" :key="record.structureId" class="engineering-gate-card">
                <div class="engineering-subsection-heading">
                  <span>{{ record.name || '未命名挡水建筑物' }}<small>稳定 ID：{{ record.structureId }}</small></span>
                  <a-button type="text" status="danger" size="small" @click="removeStructure('dam', index)">移除</a-button>
                </div>
                <a-form :model="record" layout="vertical">
                  <a-row :gutter="12">
                    <a-col v-for="field in structureConfigs.dam.fields" :key="field.key" :span="field.span || 12" :xs="24" :sm="field.span || 12">
                      <a-form-item :label="field.label + (field.unit ? '（' + field.unit + '）' : '')">
                        <a-input-number v-if="field.kind === 'number'" v-model="record[field.key]" :precision="field.precision" :min="field.min" placeholder="未填报" />
                        <a-input v-else v-model="record[field.key]" :placeholder="'请输入' + field.label" allow-clear />
                      </a-form-item>
                    </a-col>
                  </a-row>
                </a-form>
              </div>
            </a-tab-pane>
            <a-tab-pane v-if="currentType === 'reservoir' && (!editorOnly || editorTab === 'discharge')" key="discharge" title="泄水建筑物">
              <div class="engineering-subsection-heading">
                <span>泄水建筑物明细</span>
                <a-button type="text" @click="addStructure('discharge')"><template #icon><icon-plus /></template>新增泄水建筑物</a-button>
              </div>
              <a-empty v-if="!editor.dischargeStructures.length" description="暂无泄水建筑物，点击右上角新增" />
              <div v-for="(record, index) in editor.dischargeStructures" :key="record.structureId" class="engineering-gate-card">
                <div class="engineering-subsection-heading">
                  <span>{{ record.name || '未命名泄水建筑物' }}<small>稳定 ID：{{ record.structureId }}</small></span>
                  <a-button type="text" status="danger" size="small" @click="removeStructure('discharge', index)">移除</a-button>
                </div>
                <a-form :model="record" layout="vertical">
                  <a-row :gutter="12">
                    <a-col v-for="field in structureConfigs.discharge.fields" :key="field.key" :span="field.span || 12" :xs="24" :sm="field.span || 12">
                      <a-form-item :label="field.label + (field.unit ? '（' + field.unit + '）' : '')">
                        <a-input-number v-if="field.kind === 'number'" v-model="record[field.key]" :precision="field.precision" :min="field.min" placeholder="未填报" />
                        <a-input v-else v-model="record[field.key]" :placeholder="'请输入' + field.label" allow-clear />
                      </a-form-item>
                    </a-col>
                  </a-row>
                </a-form>
              </div>
            </a-tab-pane>
          </a-tabs>
          <template #footer>
            <a-button @click="closeDrawer">取消</a-button>
            <a-button type="primary" :loading="saving" @click="onSave">保存</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'engineering/' + currentType,
    title: config.label + '档案',
    pageComponent: EngineeringListPage,
    breadcrumb: true,
  })
})()
