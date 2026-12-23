;(function () {
  const P = window.DispatchPreset

  function stamp(date) {
    const pad = value => String(value).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  const DispatchParameterSchemesPage = {
    name: 'DispatchParameterSchemesPage',
    components: {
      DispatchParamForm: window.DispatchParamForm,
      OperationSchemesTab: window.OperationSchemesTab,
    },
    data() {
      const tabParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : ''
      return {
        activePlanTab: tabParam === 'single' ? 'single' : 'joint',
        typeLabel: P.TYPE_LABEL,
        typeColor: P.TYPE_COLOR,
        modeLabel: P.MODE_LABEL,
        store: P.load(),
        keyword: '',
        selectedId: '',
        // 成员工程默认按水库类型显示
        memberTypeTab: 'reservoir',
        memberSchemeRef: '',
        isNarrow: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        scenarioDrawerVisible: false,
        scenarioForm: { id: '', name: '', remark: '' },
        memberDrawerVisible: false,
        memberForm: null,
        memberIndex: -1,
      }
    },
    computed: {
      scenarios() {
        return this.store.scenarios
      },
      filteredScenarios() {
        const keyword = String(this.keyword || '').trim()
        return keyword ? this.scenarios.filter(scenario => scenario.name.includes(keyword)) : this.scenarios
      },
      selected() {
        return this.scenarios.find(scenario => scenario.id === this.selectedId) || null
      },
      // 成员工程按类型切换，统计各类型数量
      memberTypeTabs() {
        const members = (this.selected && this.selected.members) || []
        return P.TYPES.map(type => ({ ...type, count: members.filter(member => member.projectType === type.value).length }))
      },
      memberRows() {
        const members = (this.selected && this.selected.members) || []
        return members
          .map((member, index) => ({ ...member, index, summary: P.summary(member) }))
          .filter(member => member.projectType === this.memberTypeTab)
      },
      scenarioDrawerTitle() {
        return this.scenarioForm.id ? '编辑场景' : '新增场景'
      },
      memberDrawerTitle() {
        return this.memberForm ? '调度参数 · ' + this.memberForm.projectName : '调度参数'
      },
      modeOptions() {
        return P.modesFor('reservoir').map(value => ({ value, label: P.MODE_LABEL[value] }))
      },
      // 窄屏下隐藏"复用的单工程方案"列，保证参数摘要与操作可见
      memberColumns() {
        const columns = [
          { title: '工程', dataIndex: 'projectName', minWidth: this.isNarrow ? 130 : 150, slotName: 'project' },
          { title: '调度模式', dataIndex: 'mode', width: this.isNarrow ? 100 : 118, slotName: 'mode' },
          { title: '默认调度参数', dataIndex: 'summary', minWidth: this.isNarrow ? 200 : 250, slotName: 'summary' },
        ]
        if (!this.isNarrow) columns.push({ title: '复用的单工程方案', dataIndex: 'sourceSchemeName', minWidth: 170, slotName: 'source' })
        columns.push({ title: '操作', dataIndex: 'operations', width: 82, fixed: 'right', slotName: 'operations' })
        return columns
      },
      memberScrollX() {
        return this.isNarrow ? 500 : 786
      },
      // 定开度控制的本库泄洪设施，取自工程档案
      memberFacilityOptions() {
        return this.memberForm && this.memberForm.projectType === 'reservoir' ? P.facilityOptions(this.memberForm.projectName) : []
      },
      // 该工程在单工程调度方案中的全部方案，供场景成员复用
      memberSchemeOptions() {
        if (!this.memberForm) return []
        return P.schemesFor(this.memberForm.projectType, this.memberForm.projectName).map(scheme => ({
          label: scheme.name + (scheme.isDefault ? '（默认）' : '') + (scheme.id === this.memberForm.sourceSchemeId ? '（当前）' : ''),
          value: scheme.id,
        }))
      },
      drawerWidth() {
        return this.isNarrow ? '100%' : 760
      },
    },
    mounted() {
      this._onResize = () => { this.isNarrow = window.innerWidth <= 768 }
      window.addEventListener('resize', this._onResize)
      const wanted = new URLSearchParams(window.location.search).get('scenario')
      const first = this.scenarios.find(scenario => scenario.id === wanted) || this.scenarios[0]
      if (first) this.selectedId = first.id
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      itemMeta(scenario) {
        return (scenario.members || []).length + ' 个工程 · ' + (scenario.updatedAt || '—')
      },
      selectScenario(scenario) {
        this.selectedId = scenario.id
      },
      refresh() {
        this.store = P.load()
        const first = this.scenarios[0]
        if (first && !this.selected) this.selectedId = first.id
        ArcoVue.Message.success('已刷新')
      },
      openCreate() {
        this.scenarioForm = { id: '', name: '', remark: '' }
        this.scenarioDrawerVisible = true
      },
      openEdit() {
        if (!this.selected) return
        this.scenarioForm = { id: this.selected.id, name: this.selected.name, remark: this.selected.remark || '' }
        this.scenarioDrawerVisible = true
      },
      closeScenarioDrawer() {
        this.scenarioDrawerVisible = false
      },
      // 新建场景时带出全量参与工程，并各自复用单工程默认方案参数
      saveScenario() {
        const form = this.scenarioForm
        const name = String(form.name || '').trim()
        if (!name) {
          ArcoVue.Message.warning('请填写场景名称')
          return
        }
        if (form.id) {
          const target = this.scenarios.find(scenario => scenario.id === form.id)
          if (target) {
            target.name = name
            target.remark = String(form.remark || '').trim()
            target.updatedAt = stamp(new Date())
          }
        } else {
          this.store.scenarios.unshift({ id: P.nextId('sc'), name, remark: String(form.remark || '').trim(), updatedAt: stamp(new Date()), members: P.buildMembers(this.store) })
          this.selectedId = this.store.scenarios[0].id
        }
        P.save(this.store)
        this.scenarioDrawerVisible = false
        ArcoVue.Message.success(form.id ? '场景已保存' : '场景已创建，已带入各工程默认方案参数')
      },
      removeScenario() {
        const scenario = this.selected
        if (!scenario) return
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          modalClass: 'pro-confirm-modal',
          width: 360,
          title: '删除联合调度场景',
          content: '确定删除「' + scenario.name + '」？已带入发起页的参数不受影响。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.store.scenarios = this.store.scenarios.filter(item => item.id !== scenario.id)
            this.selectedId = this.store.scenarios[0] ? this.store.scenarios[0].id : ''
            P.save(this.store)
            ArcoVue.Message.success('场景已删除')
          },
        })
      },
      openMember(record) {
        this.memberIndex = record.index
        this.memberForm = P.clone(record)
        this.memberSchemeRef = record.sourceSchemeId || ''
        this.memberDrawerVisible = true
      },
      onMemberModeChange(mode) {
        this.memberForm.params = P.emptyParams(this.memberForm.projectType, mode, this.memberForm.projectName)
      },
      // 复用该工程在单工程调度方案中的其它方案参数，带入后可继续调整
      applyMemberScheme(value) {
        if (!value) return
        const scheme = P.schemesFor(this.memberForm.projectType, this.memberForm.projectName).find(item => item.id === value)
        if (!scheme) return
        this.memberForm.mode = scheme.mode
        this.memberForm.params = P.clone(scheme.params)
        this.memberForm.sourceSchemeId = scheme.id
        this.memberForm.sourceSchemeName = scheme.name
        ArcoVue.Message.success('已带入「' + scheme.name + '」参数，可继续调整')
      },
      closeMemberDrawer() {
        this.memberDrawerVisible = false
      },
      // 场景内的参数独立保存，修改不影响所复用的单工程方案
      saveMember() {
        const form = this.memberForm
        const problems = P.issues(form)
        if (problems.length) {
          ArcoVue.Message.warning(problems[0])
          return
        }
        const { index, summary, ...member } = form
        this.selected.members.splice(this.memberIndex, 1, P.clone(member))
        this.selected.updatedAt = stamp(new Date())
        P.save(this.store)
        this.memberDrawerVisible = false
        ArcoVue.Message.success('默认调度参数已保存')
      },
    },
    template: `
      <div class="dps-page js-page">
        <a-card class="general-card pro-page-card js-plans-tabs-card" :bordered="false">
          <a-tabs v-model:active-key="activePlanTab" type="line" class="js-plans-tabs">
            <a-tab-pane key="joint" title="联合调度预案">
              <div class="dps-layout">
          <div class="dps-master">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="dps-master-header">
                <div class="dps-master-title-row">
                  <span class="dps-master-title">联合调度场景</span>
                  <span class="dps-master-count">{{ scenarios.length }} 个</span>
                </div>
                <a-input-search v-model="keyword" allow-clear placeholder="搜索场景名称" />
              </div>
              <div class="dps-list">
                <div
                  v-for="scenario in filteredScenarios"
                  :key="scenario.id"
                  class="dps-item"
                  :class="{ 'is-active': scenario.id === selectedId }"
                  @click="selectScenario(scenario)"
                >
                  <div class="dps-item-top">
                    <div class="dps-item-title">{{ scenario.name }}</div>
                    <a-tag color="purple" size="small">场景</a-tag>
                  </div>
                  <div class="dps-item-meta">{{ itemMeta(scenario) }}</div>
                </div>
                <div v-if="!filteredScenarios.length" class="dps-list-empty">
                  <a-empty :description="scenarios.length ? '未找到场景' : '暂无联合调度场景'" />
                </div>
              </div>
            </a-card>
          </div>

          <div class="dps-detail">
            <a-card class="general-card" :bordered="false">
              <div v-if="!selected" class="dps-detail-empty">
                <a-empty description="暂无联合调度场景">
                  <a-button type="primary" @click="openCreate">
                    <template #icon><icon-plus /></template>新增场景
                  </a-button>
                </a-empty>
              </div>
              <div v-else class="dps-detail-body">
                <div class="dps-detail-header">
                  <div class="dps-detail-header-main">
                    <div class="dps-detail-heading">
                      <h3 class="dps-detail-title">{{ selected.name }}</h3>
                      <div class="dps-detail-tags">
                        <a-tag color="purple" size="small">联合调度场景</a-tag>
                        <a-tag color="gray" size="small">{{ (selected.members || []).length }} 个工程</a-tag>
                      </div>
                    </div>
                    <a-space class="dps-detail-actions" wrap>
                      <a-button type="primary" @click="openCreate">
                        <template #icon><icon-plus /></template>新增场景
                      </a-button>
                      <a-button @click="openEdit">
                        <template #icon><icon-edit /></template>编辑场景
                      </a-button>
                      <a-button status="danger" @click="removeScenario">
                        <template #icon><icon-delete /></template>删除场景
                      </a-button>
                      <a-button @click="refresh">
                        <template #icon><icon-refresh /></template>刷新
                      </a-button>
                    </a-space>
                  </div>
                </div>

                <div class="dps-detail-stack">
                  <section class="dps-detail-section">
                    <h4 class="dps-detail-section-title">场景说明</h4>
                    <p class="js-remark">{{ selected.remark || '—' }}</p>
                  </section>

                  <section class="dps-detail-section">
                    <div class="dps-section-bar">
                      <h4 class="dps-detail-section-title">成员工程默认调度参数</h4>
                      <a-radio-group v-model="memberTypeTab" type="button" size="small" class="js-type-switch">
                        <a-radio v-for="tab in memberTypeTabs" :key="tab.value" :value="tab.value">{{ tab.label }} {{ tab.count }}</a-radio>
                      </a-radio-group>
                    </div>
                    <a-table
                      v-if="memberRows.length"
                      :columns="memberColumns"
                      :data="memberRows"
                      :pagination="false"
                      :bordered="false"
                      :scroll="{ x: memberScrollX }"
                      row-key="projectId"
                      @row-click="openMember"
                    >
                      <template #project="{ record }">
                        <a-space :size="6">
                          <a-tag :color="typeColor[record.projectType]" size="small">{{ typeLabel[record.projectType] }}</a-tag>
                          <span>{{ record.projectName }}</span>
                        </a-space>
                      </template>
                      <template #mode="{ record }">
                        <a-tag :color="typeColor[record.projectType]" size="small">{{ modeLabel[record.mode] }}</a-tag>
                      </template>
                      <template #summary="{ record }"><span class="dps-summary">{{ record.summary }}</span></template>
                      <template #source="{ record }">{{ record.sourceSchemeName || '未复用' }}</template>
                      <template #operations="{ record }">
                        <a-button type="text" size="small" @click.stop="openMember(record)"><template #icon><icon-edit /></template>编辑</a-button>
                      </template>
                    </a-table>
                    <a-empty v-else :description="'本场景暂无' + typeLabel[memberTypeTab] + '成员'" />
                  </section>
                </div>
              </div>
            </a-card>
          </div>
        </div>

        <a-drawer
          v-if="scenarioDrawerVisible"
          :visible="true"
          :width="drawerWidth"
          :title="scenarioDrawerTitle"
          unmount-on-close
          @cancel="closeScenarioDrawer"
        >
          <a-form :model="scenarioForm" layout="vertical">
            <a-form-item label="场景名称" required asterisk-position="end">
              <a-input v-model="scenarioForm.name" :max-length="40" placeholder="如 台风暴雨联合调度" allow-clear />
            </a-form-item>
            <a-form-item label="场景说明">
              <a-textarea v-model="scenarioForm.remark" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="closeScenarioDrawer">取消</a-button>
            <a-button type="primary" @click="saveScenario">保存</a-button>
          </template>
        </a-drawer>

        <a-drawer
          v-if="memberDrawerVisible"
          :visible="true"
          :width="drawerWidth"
          :title="memberDrawerTitle"
          unmount-on-close
          @cancel="closeMemberDrawer"
        >
          <a-form v-if="memberForm" :model="memberForm" layout="vertical">
            <a-form-item label="复用调度方案">
              <a-select v-model="memberSchemeRef" :options="memberSchemeOptions" placeholder="选择本工程调度方案带入参数" allow-clear @change="applyMemberScheme" />
              <div class="dpf-tip">带入后可继续调整；保存只影响本场景，不改动单工程调度方案。</div>
            </a-form-item>
            <a-form-item label="调度模式" required asterisk-position="end">
              <a-radio-group v-if="memberForm.projectType === 'reservoir'" v-model="memberForm.mode" type="button" @change="onMemberModeChange">
                <a-radio v-for="option in modeOptions" :key="option.value" :value="option.value">{{ option.label }}</a-radio>
              </a-radio-group>
              <span v-else>{{ modeLabel[memberForm.mode] }}</span>
            </a-form-item>
            <h4 class="js-form-title">调度参数</h4>
            <dispatch-param-form :scheme="memberForm" :facility-options="memberFacilityOptions" />
          </a-form>
          <template #footer>
            <a-button @click="closeMemberDrawer">取消</a-button>
            <a-button type="primary" @click="saveMember">保存</a-button>
          </template>
        </a-drawer>
            </a-tab-pane>
            <a-tab-pane key="single" title="单工程调度预案">
              <operation-schemes-tab v-if="activePlanTab === 'single'" />
            </a-tab-pane>
          </a-tabs>
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'schemes/joint',
    title: '调度预案',
    pageComponent: DispatchParameterSchemesPage,
    breadcrumb: true,
  })
})()
