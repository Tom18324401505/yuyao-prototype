;(function () {
  const P = window.DispatchPreset

  function stamp(date) {
    const pad = value => String(value).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  // 工程档案中与调度相关的特征值，只读展示
  function archiveFields(project) {
    const a = project.archive
    const withUnit = (value, unit) => (value !== null && value !== undefined && value !== '' ? value + ' ' + unit : '—')
    if (!a) return []
    if (a.type === 'reservoir') {
      return [
        { label: '汛限水位', value: withUnit(a.floodLimitLevel, 'm') },
        { label: '正常蓄水位', value: withUnit(a.normalPoolLevel, 'm') },
        { label: '防洪高水位', value: withUnit(a.floodControlHighLevel, 'm') },
        { label: '设计洪水位', value: withUnit(a.designFloodLevel, 'm') },
        { label: '校核洪水位', value: withUnit(a.checkFloodLevel, 'm') },
        { label: '最大泄流能力', value: withUnit(a.maxDischarge, 'm³/s') },
      ]
    }
    if (a.type === 'sluice') {
      return [
        { label: '闸孔数', value: withUnit(a.gateCount, '孔') },
        { label: '设计流量', value: withUnit(a.designFlow, 'm³/s') },
        { label: '校核流量', value: withUnit(a.checkFlow, 'm³/s') },
        { label: '闸孔清单', value: (a.gates || []).length ? a.gates.map(gate => gate.name).join('、') : '—' },
      ]
    }
    if (a.type === 'pump') {
      return [
        { label: '装机台数', value: withUnit(a.unitCount, '台') },
        { label: '设计流量', value: withUnit(a.designFlow, 'm³/s') },
        { label: '设计扬程', value: withUnit(a.designHead, 'm') },
        { label: '用途', value: a.purpose || '—' },
      ]
    }
    return []
  }

  const OperationSchemesPage = {
    name: 'OperationSchemesPage',
    components: { DispatchParamForm: window.DispatchParamForm },
    data() {
      return {
        typeLabel: P.TYPE_LABEL,
        typeColor: P.TYPE_COLOR,
        modeLabel: P.MODE_LABEL,
        store: P.load(),
        keyword: '',
        // 左侧默认按水库筛选
        typeFilter: 'reservoir',
        onlyConfigurable: false,
        selectedId: '',
        isNarrow: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        drawerVisible: false,
        drawerMode: 'create',
        form: null,
        paramDrawerVisible: false,
        paramScheme: null,
      }
    },
    computed: {
      projects() {
        return P.projects()
      },
      typeTabs() {
        return P.TYPES.map(type => ({ ...type, count: this.projects.filter(project => project.type === type.value).length }))
      },
      // 左侧按工程类型筛选，可进一步只看可配置工程
      visibleProjects() {
        const keyword = String(this.keyword || '').trim()
        return this.projects
          .filter(project => project.type === this.typeFilter)
          .filter(project => !this.onlyConfigurable || project.configurable)
          .filter(project => !keyword || project.name.includes(keyword))
      },
      selected() {
        return this.projects.find(project => project.id === this.selectedId) || null
      },
      schemesByProject() {
        const map = {}
        this.store.schemes.forEach(scheme => { (map[scheme.projectId] = map[scheme.projectId] || []).push(scheme) })
        return map
      },
      projectSchemes() {
        return this.selected ? this.schemesByProject[this.selected.id] || [] : []
      },
      schemeRows() {
        return this.projectSchemes.map(scheme => ({ ...scheme, summary: P.summary(scheme) }))
      },
      archiveFields() {
        return this.selected ? archiveFields(this.selected) : []
      },
      // 定开度控制的本库泄洪设施，取自工程档案
      facilityOptions() {
        return this.selected && this.selected.type === 'reservoir' ? P.facilityOptions(this.selected.name) : []
      },
      paramFacilityOptions() {
        return this.paramScheme && this.paramScheme.projectType === 'reservoir' ? P.facilityOptions(this.paramScheme.projectName) : []
      },
      modeOptions() {
        return P.modesFor('reservoir').map(value => ({ value, label: P.MODE_LABEL[value] }))
      },
      // 窄屏下隐藏参数摘要列，保证方案名称与操作按钮同时可见
      schemeColumns() {
        const columns = [
          { title: '默认', dataIndex: 'isDefault', width: 64, align: 'center', slotName: 'isDefault' },
          { title: '方案名称', dataIndex: 'name', minWidth: this.isNarrow ? 130 : 150, slotName: 'name' },
          { title: '调度模式', dataIndex: 'mode', width: this.isNarrow ? 100 : 110, slotName: 'mode' },
        ]
        if (!this.isNarrow) columns.push({ title: '参数摘要', dataIndex: 'summary', minWidth: 240, slotName: 'summary' })
        columns.push({ title: '操作', dataIndex: 'operations', width: this.isNarrow ? 176 : 186, fixed: 'right', slotName: 'operations' })
        return columns
      },
      schemeScrollX() {
        return this.isNarrow ? 500 : 780
      },
      drawerWidth() {
        return this.isNarrow ? '100%' : 760
      },
      paramDrawerWidth() {
        return this.isNarrow ? '100%' : 680
      },
      drawerTitle() {
        if (this.drawerMode === 'create') return '新增方案 · ' + (this.selected ? this.selected.name : '')
        return '编辑方案 · ' + (this.form ? this.form.projectName : '')
      },
      paramDrawerTitle() {
        return this.paramScheme ? '方案参数 · ' + this.paramScheme.name : '方案参数'
      },
    },
    watch: {
      onlyConfigurable() {
        this.ensureSelection()
      },
    },
    mounted() {
      this._onResize = () => { this.isNarrow = window.innerWidth <= 768 }
      window.addEventListener('resize', this._onResize)
      const wanted = new URLSearchParams(window.location.search).get('project')
      const first = this.visibleProjects.find(project => project.name === wanted) || this.visibleProjects[0]
      if (first) this.selectProject(first)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      ensureSelection() {
        if (this.visibleProjects.some(project => project.id === this.selectedId)) return
        const first = this.visibleProjects[0]
        this.selectedId = first ? first.id : ''
      },
      onTypeFilterChange() {
        this.ensureSelection()
      },
      itemMeta(project) {
        if (!project.configurable) return '调度参数仅查看'
        const list = this.schemesByProject[project.id] || []
        const defaults = list.find(scheme => scheme.id === this.store.defaults[project.id])
        return list.length ? list.length + ' 套方案' + (defaults ? ' · 默认：' + defaults.name : '') : '暂无方案'
      },
      selectProject(project) {
        this.selectedId = project.id
      },
      isDefault(record) {
        return this.store.defaults[record.projectId] === record.id
      },
      // 每个工程最多一个默认方案；首套方案保存后自动成为默认
      setDefault(record) {
        if (this.isDefault(record)) return
        this.store.defaults[record.projectId] = record.id
        P.save(this.store)
        ArcoVue.Message.success('已将「' + record.name + '」设为默认方案')
      },
      refresh() {
        this.store = P.load()
        ArcoVue.Message.success('已刷新')
      },
      openCreate() {
        if (!this.selected || !this.selected.configurable) return
        this.drawerMode = 'create'
        this.form = P.emptyScheme(this.selected)
        this.drawerVisible = true
      },
      openEdit(scheme) {
        this.drawerMode = 'edit'
        this.form = P.clone(scheme)
        this.drawerVisible = true
      },
      openParam(record) {
        this.paramScheme = P.clone(record)
        this.paramDrawerVisible = true
      },
      closeParamDrawer() {
        this.paramDrawerVisible = false
      },
      onModeChange(mode) {
        this.form.params = P.emptyParams(this.form.projectType, mode, this.form.projectName)
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      saveScheme() {
        const form = this.form
        if (!String(form.name || '').trim()) {
          ArcoVue.Message.warning('请填写方案名称')
          return
        }
        const problems = P.issues(form)
        if (problems.length) {
          ArcoVue.Message.warning(problems[0])
          return
        }
        form.name = form.name.trim()
        form.updatedAt = stamp(new Date())
        const index = this.store.schemes.findIndex(scheme => scheme.id === form.id)
        if (index >= 0) this.store.schemes.splice(index, 1, P.clone(form))
        else this.store.schemes.unshift(P.clone(form))
        if (!this.store.defaults[form.projectId]) this.store.defaults[form.projectId] = form.id
        P.save(this.store)
        this.drawerVisible = false
        ArcoVue.Message.success('调度方案已保存')
      },
      removeScheme(scheme) {
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          modalClass: 'pro-confirm-modal',
          width: 360,
          title: '删除调度方案',
          content: '确定删除「' + scheme.name + '」？已带入发起页的参数不受影响。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.store.schemes = this.store.schemes.filter(item => item.id !== scheme.id)
            // 删除默认方案后，其余方案中的第一套成为默认
            const rest = this.schemesByProject[scheme.projectId] || []
            if (this.isDefault(scheme)) {
              if (rest.length) this.store.defaults[scheme.projectId] = rest[0].id
              else delete this.store.defaults[scheme.projectId]
            }
            P.save(this.store)
            ArcoVue.Message.success('调度方案已删除')
          },
        })
      },
    },
    template: `
      <div class="dps-page sp-page">
        <div class="dps-layout">
          <div class="dps-master">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="dps-master-header">
                <div class="dps-master-title-row">
                  <span class="dps-master-title">工程</span>
                  <span class="dps-master-count">{{ visibleProjects.length }} 个</span>
                </div>
                <a-radio-group v-model="typeFilter" type="button" size="small" class="sp-type-switch" @change="onTypeFilterChange">
                  <a-radio v-for="tab in typeTabs" :key="tab.value" :value="tab.value">{{ tab.label }} {{ tab.count }}</a-radio>
                </a-radio-group>
                <a-input-search v-model="keyword" allow-clear placeholder="搜索工程名称" />
                <div class="sp-filter-row">
                  <a-switch v-model="onlyConfigurable" size="small" />
                  <span class="sp-filter-label">只显示可配置工程</span>
                </div>
              </div>
              <div class="dps-list">
                <div class="dps-group-label">{{ typeLabel[typeFilter] }} · {{ visibleProjects.length }}</div>
                <div
                  v-for="project in visibleProjects"
                  :key="project.id"
                  class="dps-item"
                  :class="{ 'is-active': project.id === selectedId }"
                  @click="selectProject(project)"
                >
                  <div class="dps-item-top">
                    <div class="dps-item-title">{{ project.name }}</div>
                    <a-tag v-if="project.configurable" color="arcoblue" size="small">可配置</a-tag>
                  </div>
                  <div class="dps-item-meta">{{ itemMeta(project) }}</div>
                </div>
                <div v-if="!visibleProjects.length" class="dps-list-empty">
                  <a-empty :description="onlyConfigurable ? '当前类型暂无可配置工程' : '未找到工程'" />
                </div>
              </div>
            </a-card>
          </div>

          <div class="dps-detail">
            <a-card class="general-card" :bordered="false">
              <div v-if="!selected" class="dps-detail-empty">
                <a-empty description="请选择工程" />
              </div>
              <div v-else class="dps-detail-body">
                <div class="dps-detail-header">
                  <div class="dps-detail-header-main">
                    <div class="dps-detail-heading">
                      <h3 class="dps-detail-title">{{ selected.name }}</h3>
                      <div class="dps-detail-tags">
                        <a-tag :color="typeColor[selected.type]" size="small">{{ typeLabel[selected.type] }}</a-tag>
                        <a-tag :color="selected.configurable ? 'arcoblue' : 'gray'" size="small">{{ selected.configurable ? '可配置多套方案' : '调度参数仅查看' }}</a-tag>
                      </div>
                    </div>
                    <a-space class="dps-detail-actions" wrap>
                      <a-button v-if="selected.configurable" type="primary" @click="openCreate">
                        <template #icon><icon-plus /></template>新增方案
                      </a-button>
                      <a-button @click="refresh">
                        <template #icon><icon-refresh /></template>刷新
                      </a-button>
                    </a-space>
                  </div>
                </div>

                <div class="dps-detail-stack">
                  <section class="dps-detail-section">
                    <div class="dps-section-bar">
                      <h4 class="dps-detail-section-title">调度特征值</h4>
                      <span class="dps-section-note">取自工程档案</span>
                    </div>
                    <div v-if="archiveFields.length" class="pro-detail">
                      <div class="pro-detail-grid">
                        <div v-for="field in archiveFields" :key="field.label" class="pro-detail-field">
                          <div class="pro-detail-label">{{ field.label }}</div>
                          <div class="pro-detail-value">{{ field.value }}</div>
                        </div>
                      </div>
                    </div>
                    <a-empty v-else description="工程档案未建立" />
                  </section>

                  <section class="dps-detail-section">
                    <h4 class="dps-detail-section-title">调度参数方案</h4>
                    <template v-if="selected.configurable">
                      <a-table
                        v-if="schemeRows.length"
                        :columns="schemeColumns"
                        :data="schemeRows"
                        :pagination="false"
                        :bordered="false"
                        :scroll="{ x: schemeScrollX }"
                        row-key="id"
                      >
                        <template #isDefault="{ record }">
                          <a-radio :model-value="isDefault(record)" @change="setDefault(record)" />
                        </template>
                        <template #name="{ record }">
                          <span :class="{ 'sp-default-name': isDefault(record) }">{{ record.name }}</span>
                        </template>
                        <template #mode="{ record }">
                          <a-tag :color="typeColor[record.projectType]" size="small">{{ modeLabel[record.mode] }}</a-tag>
                        </template>
                        <template #summary="{ record }"><span class="dps-summary">{{ record.summary }}</span></template>
                        <template #operations="{ record }">
                          <a-space class="pro-table-ops" :size="2">
                            <a-button type="text" size="small" @click="openParam(record)"><template #icon><icon-eye /></template>参数</a-button>
                            <a-button type="text" size="small" @click="openEdit(record)"><template #icon><icon-edit /></template>编辑</a-button>
                            <a-button type="text" size="small" status="danger" @click="removeScheme(record)"><template #icon><icon-delete /></template>删除</a-button>
                          </a-space>
                        </template>
                      </a-table>
                      <div v-else class="sp-empty">
                        <a-empty description="暂无调度参数方案" />
                      </div>
                    </template>
                    <a-empty v-else description="该工程未纳入预报调度，不支持配置调度参数方案" />
                  </section>
                </div>
              </div>
            </a-card>
          </div>
        </div>

        <a-drawer
          v-if="paramDrawerVisible"
          :visible="true"
          :width="paramDrawerWidth"
          :title="paramDrawerTitle"
          unmount-on-close
          @cancel="closeParamDrawer"
        >
          <div v-if="paramScheme">
            <div class="dps-detail-tags sp-param-tags">
              <a-tag :color="typeColor[paramScheme.projectType]" size="small">{{ typeLabel[paramScheme.projectType] }}</a-tag>
              <a-tag :color="typeColor[paramScheme.projectType]" size="small">{{ modeLabel[paramScheme.mode] }}</a-tag>
              <a-tag v-if="isDefault(paramScheme)" color="green" size="small">默认方案</a-tag>
            </div>
            <dispatch-param-form :scheme="paramScheme" :facility-options="paramFacilityOptions" readonly />
            <div class="dpf-tip">更新时间：{{ paramScheme.updatedAt || '—' }}</div>
            <div v-if="paramScheme.remark" class="dpf-tip">备注：{{ paramScheme.remark }}</div>
          </div>
          <template #footer>
            <a-button @click="closeParamDrawer">关闭</a-button>
            <a-button type="primary" @click="closeParamDrawer(); openEdit(paramScheme)">编辑方案</a-button>
          </template>
        </a-drawer>

        <a-drawer
          v-if="drawerVisible"
          :visible="true"
          :width="drawerWidth"
          :title="drawerTitle"
          unmount-on-close
          @cancel="closeDrawer"
        >
          <a-form v-if="form" :model="form" layout="vertical">
            <a-form-item label="方案名称" required asterisk-position="end">
              <a-input v-model="form.name" :max-length="40" placeholder="如 主汛期规则调度" allow-clear />
            </a-form-item>
            <a-form-item label="调度模式" required asterisk-position="end">
              <a-radio-group v-if="form.projectType === 'reservoir'" v-model="form.mode" type="button" @change="onModeChange">
                <a-radio v-for="option in modeOptions" :key="option.value" :value="option.value">{{ option.label }}</a-radio>
              </a-radio-group>
              <span v-else>{{ modeLabel[form.mode] }}</span>
            </a-form-item>
            <h4 class="sp-form-title">调度参数</h4>
            <dispatch-param-form :scheme="form" :facility-options="facilityOptions" />
            <a-form-item label="备注">
              <a-textarea v-model="form.remark" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="closeDrawer">取消</a-button>
            <a-button type="primary" @click="saveScheme">保存</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  window.OperationSchemesTab = OperationSchemesPage
  if (!window.__SCHEMES_TAB_HOST__) {
    mountProPage({
      pageKey: 'schemes/single',
      title: '单工程调度预案',
      pageComponent: OperationSchemesPage,
      breadcrumb: true,
    })
  }
})()
