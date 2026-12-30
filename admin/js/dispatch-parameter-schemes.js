;(function () {
  const P = window.DispatchPreset

  function stamp(date) {
    const pad = value => String(value).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  const VALID_TABS = ['joint', 'single', 'regulations', 'emergency']

  const DispatchParameterSchemesPage = {
    name: 'DispatchParameterSchemesPage',
    components: {
      DispatchParamForm: window.DispatchParamForm,
      OperationSchemesTab: window.OperationSchemesTab,
      RegulationLibraryTab: window.RegulationLibraryTab,
    },
    data() {
      const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
      const tabParam = sp ? sp.get('tab') : ''
      const docParam = sp ? sp.get('doc') : ''
      return {
        activePlanTab: VALID_TABS.includes(tabParam) ? tabParam : 'joint',
        focusRegulationId: docParam || '',
        typeLabel: P.TYPE_LABEL,
        typeColor: P.TYPE_COLOR,
        modeLabel: P.MODE_LABEL,
        seasonOptions: P.SEASON_OPTIONS || ['主汛期（台汛）', '梅汛期', '非汛期', '全年通用'],
        statusMeta: P.STATUS_META || {
          active: { label: '在用', color: 'green' },
          draft: { label: '待审定', color: 'orange' },
          archived: { label: '历史归档', color: 'gray' },
        },
        triggerMetrics: P.TRIGGER_METRICS || [],
        triggerMetricMap: P.TRIGGER_METRIC_MAP || {},
        regulationDocs: P.loadRegulationDocs ? P.loadRegulationDocs() : [],
        store: P.load(),
        keyword: '',
        seasonFilter: '',
        selectedId: '',
        memberTypeTab: 'reservoir',
        memberSchemeRef: '',
        isNarrow: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        scenarioDrawerVisible: false,
        scenarioForm: {
          id: '',
          name: '',
          season: '主汛期（台汛）',
          status: 'active',
          targetDesc: '',
          triggerLogic: 'or',
          triggers: [],
          applicableCond: '',
          prohibitedCond: '',
          regulationId: 'REG-2026-001',
          regulationClause: '',
          remark: '',
          publishNewVer: false,
          bumpKind: 'minor',
          changeLog: '',
        },
        memberDrawerVisible: false,
        memberForm: null,
        memberIndex: -1,
        iterateModalVisible: false,
        iterateForm: {
          bumpKind: 'minor',
          version: 'v1.1',
          sourceTag: '版本迭代',
          author: '市防指调度组',
          changeLog: '',
        },
        versionDrawerVisible: false,
        expandedVersionKey: '',
      }
    },
    computed: {
      scenarios() {
        return this.store.scenarios
      },
      filteredScenarios() {
        const keyword = String(this.keyword || '').trim()
        return this.scenarios.filter(scenario => {
          if (this.seasonFilter && scenario.season !== this.seasonFilter) return false
          if (!keyword) return true
          return (
            String(scenario.name || '').includes(keyword) ||
            String(scenario.targetDesc || '').includes(keyword) ||
            String(scenario.season || '').includes(keyword)
          )
        })
      },
      selected() {
        return this.scenarios.find(scenario => scenario.id === this.selectedId) || null
      },
      statusOptions() {
        return Object.entries(this.statusMeta).map(([value, m]) => ({ value, label: m.label }))
      },
      triggerMetricOptions() {
        return this.triggerMetrics.map(m => ({ value: m.value, label: `${m.label}（${m.unit}）` }))
      },
      regulationOptions() {
        return (this.regulationDocs || []).map(doc => ({
          value: doc.id,
          label: doc.name + (doc.version ? `（${doc.version}）` : ''),
        }))
      },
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
        return this.scenarioForm.id ? '编辑联合调度预案' : '新增联合调度预案'
      },
      scenarioEditNextVer() {
        if (!this.selected) return 'v1.1'
        return P.bumpVersionText(this.selected.version || 'v1.0', this.scenarioForm.bumpKind || 'minor')
      },
      memberDrawerTitle() {
        return this.memberForm ? '调度参数 · ' + this.memberForm.projectName : '调度参数'
      },
      modeOptions() {
        return P.modesFor('reservoir').map(value => ({ value, label: P.MODE_LABEL[value] }))
      },
      memberColumns() {
        const columns = [
          { title: '工程名称', dataIndex: 'projectName', minWidth: this.isNarrow ? 120 : 140, slotName: 'project' },
          { title: '调度模式', dataIndex: 'mode', width: this.isNarrow ? 98 : 114, slotName: 'mode' },
          { title: '默认调度参数', dataIndex: 'summary', minWidth: this.isNarrow ? 200 : 260, slotName: 'summary' },
        ]
        if (!this.isNarrow) columns.push({ title: '复用的单工程预案', dataIndex: 'sourceSchemeName', minWidth: 156, slotName: 'source' })
        columns.push({ title: '操作', dataIndex: 'operations', width: 84, fixed: 'right', slotName: 'operations' })
        return columns
      },
      memberScrollX() {
        return this.isNarrow ? 490 : 760
      },
      memberFacilityOptions() {
        return this.memberForm && this.memberForm.projectType === 'reservoir' ? P.facilityOptions(this.memberForm.projectName) : []
      },
      memberSchemeOptions() {
        if (!this.memberForm) return []
        return P.schemesFor(this.memberForm.projectType, this.memberForm.projectName).map(scheme => ({
          label: `${scheme.name} ${scheme.version || 'v1.0'}` + (scheme.isDefault ? '（默认）' : '') + (scheme.id === this.memberForm.sourceSchemeId ? '（当前）' : ''),
          value: scheme.id,
        }))
      },
      drawerWidth() {
        return this.isNarrow ? '100%' : 760
      },
      selectedTriggers() {
        if (!this.selected || !Array.isArray(this.selected.triggers)) return []
        return this.selected.triggers.map(tr => P.formatTriggerRule(tr)).filter(Boolean)
      },
      selectedVersionList() {
        if (!this.selected || !Array.isArray(this.selected.versions)) return []
        return this.selected.versions.slice().reverse().map(ver => {
          const resList = (ver.members || [])
            .filter(m => m && m.projectType === 'reservoir')
            .map(m => `${m.projectName.replace('水库', '')}：${P.MODE_LABEL[m.mode] || m.mode}（${P.summary(m)}）`)
          const triggerList = (ver.triggers || []).map(tr => P.formatTriggerRule(tr)).filter(Boolean)
          return {
            ...ver,
            key: `${ver.version}-${ver.updatedAt}`,
            reservoirBriefs: resList,
            triggerTexts: triggerList,
          }
        })
      },
      roadmapCards() {
        return [
          {
            code: '01',
            title: 'Ⅰ~Ⅳ级防汛应急响应启动矩阵',
            desc: '衔接《余姚市防汛防台抗旱应急预案》，将台风预警等级、全域面雨量及余姚站/丈亭站/四明湖水位阈值映射为响应等级建议。',
            tags: ['启动阈值配置', '响应升降级研判'],
          },
          {
            code: '02',
            title: '防指成员单位协同职责与行动清单',
            desc: '按响应等级结构化维护水利、应急、气象、住建及属地镇街协同职责，支持在预警发布后派发防御行动清单并跟踪反馈。',
            tags: ['部门职责矩阵', '行动清单闭环'],
          },
          {
            code: '03',
            title: '抢险物资队伍与避险转移空间联动',
            desc: '衔接一图总览应急图层中的防汛仓库、抢险队伍、避灾安置点及山洪易涝风险区，辅助高风险态势下的应急处置决策。',
            tags: ['物资队伍联动', '风险区转移预案'],
          },
        ]
      },
    },
    watch: {
      activePlanTab(tab) {
        if (tab === 'joint') {
          this.regulationDocs = P.loadRegulationDocs ? P.loadRegulationDocs() : []
        }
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
      statusLabel(st) {
        return (this.statusMeta[st] && this.statusMeta[st].label) || '在用'
      },
      statusBadge(st) {
        if (st === 'draft') return 'warning'
        if (st === 'archived') return 'normal'
        return 'success'
      },
      regulationName(regId) {
        if (!regId) return ''
        const hit = (this.regulationDocs || []).find(d => d.id === regId)
        return hit ? hit.name : regId
      },
      jumpToRegulation(regId) {
        this.focusRegulationId = regId || ''
        this.activePlanTab = 'regulations'
      },
      selectScenario(scenario) {
        this.selectedId = scenario.id
      },
      refresh() {
        this.store = P.load()
        this.regulationDocs = P.loadRegulationDocs ? P.loadRegulationDocs() : []
        const first = this.scenarios[0]
        if (first && !this.selected) this.selectedId = first.id
        ArcoVue.Message.success('预案库已刷新')
      },
      openCreate() {
        this.regulationDocs = P.loadRegulationDocs ? P.loadRegulationDocs() : []
        this.scenarioForm = {
          id: '',
          name: '',
          season: '主汛期（台汛）',
          status: 'active',
          targetDesc: '',
          triggerLogic: 'or',
          triggers: [{ metric: 'forecast_rain_24h', op: '>=', value: 100 }],
          applicableCond: '',
          prohibitedCond: '',
          regulationId: 'REG-2026-001',
          regulationClause: '',
          remark: '',
          publishNewVer: false,
          bumpKind: 'minor',
          changeLog: '',
        }
        this.scenarioDrawerVisible = true
      },
      openEdit() {
        if (!this.selected) return
        this.regulationDocs = P.loadRegulationDocs ? P.loadRegulationDocs() : []
        const s = this.selected
        this.scenarioForm = {
          id: s.id,
          name: s.name,
          season: s.season || '主汛期（台汛）',
          status: s.status || 'active',
          targetDesc: s.targetDesc || '',
          triggerLogic: s.triggerLogic === 'and' ? 'and' : 'or',
          triggers: P.clone(s.triggers || []),
          applicableCond: s.applicableCond || '',
          prohibitedCond: s.prohibitedCond || '',
          regulationId: s.regulationId || 'REG-2026-001',
          regulationClause: s.regulationClause || '',
          remark: s.remark || '',
          publishNewVer: false,
          bumpKind: 'minor',
          changeLog: '',
        }
        this.scenarioDrawerVisible = true
      },
      addTriggerRow() {
        const used = new Set((this.scenarioForm.triggers || []).map(t => t.metric))
        const candidate = this.triggerMetrics.find(m => !used.has(m.value)) || this.triggerMetrics[0]
        if (!candidate) return
        this.scenarioForm.triggers.push({
          metric: candidate.value,
          op: candidate.defaultOp || '>=',
          value: candidate.defaultVal != null ? candidate.defaultVal : 100,
        })
      },
      removeTriggerRow(idx) {
        this.scenarioForm.triggers.splice(idx, 1)
      },
      onTriggerMetricChange(tr) {
        const meta = this.triggerMetricMap[tr.metric]
        if (meta) {
          tr.op = meta.defaultOp || '>='
          tr.value = meta.defaultVal != null ? meta.defaultVal : tr.value
        }
      },
      triggerUnit(metric) {
        return (this.triggerMetricMap[metric] && this.triggerMetricMap[metric].unit) || ''
      },
      closeScenarioDrawer() {
        this.scenarioDrawerVisible = false
      },
      saveScenario() {
        const form = this.scenarioForm
        const name = String(form.name || '').trim()
        if (!name) {
          ArcoVue.Message.warning('请填写联合调度预案名称')
          return
        }
        if (form.id && form.publishNewVer && !String(form.changeLog || '').trim()) {
          ArcoVue.Message.warning('开启同步发布新版本时，请填写版本修订说明')
          return
        }
        const cleanTriggers = (form.triggers || [])
          .filter(t => t && t.metric && t.value !== null && t.value !== undefined && t.value !== '')
          .map(t => ({ metric: t.metric, op: t.op || '>=', value: Number(t.value) }))
        const now = stamp(new Date())
        if (form.id) {
          const target = this.scenarios.find(scenario => scenario.id === form.id)
          if (target) {
            target.name = name
            target.regulationId = form.regulationId || ''
            target.regulationClause = String(form.regulationClause || '').trim()
            if (form.publishNewVer) {
              P.iterateScenarioVersion(this.store, target.id, {
                bumpKind: form.bumpKind || 'minor',
                author: '市防指调度组',
                sourceTag: '规则修订',
                changeLog: String(form.changeLog || '').trim(),
                season: form.season,
                status: form.status,
                targetDesc: String(form.targetDesc || '').trim(),
                triggerLogic: form.triggerLogic === 'and' ? 'and' : 'or',
                triggers: cleanTriggers,
                applicableCond: String(form.applicableCond || '').trim(),
                prohibitedCond: String(form.prohibitedCond || '').trim(),
                remark: String(form.remark || '').trim(),
                updatedAt: now,
              })
            } else {
              target.season = form.season
              target.status = form.status
              target.targetDesc = String(form.targetDesc || '').trim()
              target.triggerLogic = form.triggerLogic === 'and' ? 'and' : 'or'
              target.triggers = cleanTriggers
              target.applicableCond = String(form.applicableCond || '').trim()
              target.prohibitedCond = String(form.prohibitedCond || '').trim()
              target.remark = String(form.remark || '').trim()
              target.updatedAt = now
              if (Array.isArray(target.versions)) {
                const curVer = target.versions.find(v => v.version === target.version)
                if (curVer) {
                  curVer.season = target.season
                  curVer.targetDesc = target.targetDesc
                  curVer.triggerLogic = target.triggerLogic
                  curVer.triggers = P.clone(cleanTriggers)
                  curVer.updatedAt = now
                }
              }
            }
          }
        } else {
          const members = P.buildMembers(this.store)
          const triggerLogic = form.triggerLogic === 'and' ? 'and' : 'or'
          const created = {
            id: P.nextId('sc'),
            name,
            season: form.season || '主汛期（台汛）',
            status: form.status || 'active',
            version: 'v1.0',
            sourceTag: '标准编制',
            author: '市防指调度组',
            targetDesc: String(form.targetDesc || '').trim() || '库河闸泵联合削峰错峰，保障控制断面防洪安全。',
            triggerLogic,
            triggers: cleanTriggers,
            applicableCond: String(form.applicableCond || '').trim(),
            prohibitedCond: String(form.prohibitedCond || '').trim(),
            regulationId: form.regulationId || 'REG-2026-001',
            regulationClause: String(form.regulationClause || '').trim(),
            remark: String(form.remark || '').trim(),
            updatedAt: now,
            members,
            versions: [
              {
                version: 'v1.0',
                updatedAt: now,
                author: '市防指调度组',
                sourceTag: '标准编制',
                changeLog: '新建联合调度预案并带入 19 座骨干工程默认调度参数',
                season: form.season || '主汛期（台汛）',
                targetDesc: String(form.targetDesc || '').trim(),
                triggerLogic,
                triggers: P.clone(cleanTriggers),
                members: P.clone(members),
              },
            ],
          }
          this.store.scenarios.unshift(created)
          this.selectedId = created.id
        }
        P.save(this.store)
        this.scenarioDrawerVisible = false
        ArcoVue.Message.success(form.id ? (form.publishNewVer ? '预案已更新并发布新版本' : '预案已保存') : '联合调度预案 v1.0 已创建')
      },
      openIterateScenario() {
        if (!this.selected) return
        this.iterateForm = {
          bumpKind: 'minor',
          version: P.bumpVersionText(this.selected.version || 'v1.0', 'minor'),
          sourceTag: '版本迭代',
          author: '市防指调度组',
          changeLog: '',
        }
        this.iterateModalVisible = true
      },
      onIterateKindChange(kind) {
        if (!this.selected) return
        this.iterateForm.version = P.bumpVersionText(this.selected.version || 'v1.0', kind)
      },
      submitIterateScenario() {
        if (!this.selected) return
        const changeLog = String(this.iterateForm.changeLog || '').trim()
        if (!changeLog) {
          ArcoVue.Message.warning('请填写本次版本迭代修订说明')
          return
        }
        const updated = P.iterateScenarioVersion(this.store, this.selected.id, {
          bumpKind: this.iterateForm.bumpKind,
          version: String(this.iterateForm.version || '').trim(),
          sourceTag: this.iterateForm.sourceTag || '版本迭代',
          author: String(this.iterateForm.author || '市防指调度组').trim() || '市防指调度组',
          changeLog,
        })
        if (!updated) return
        P.save(this.store)
        this.iterateModalVisible = false
        ArcoVue.Message.success(`已发布联合调度预案新版本 ${updated.version}`)
      },
      openScenarioVersions() {
        if (!this.selected) return
        this.expandedVersionKey = ''
        this.versionDrawerVisible = true
      },
      toggleVersionExpand(key) {
        this.expandedVersionKey = this.expandedVersionKey === key ? '' : key
      },
      rollbackScenarioTo(verItem) {
        if (!this.selected || !verItem) return
        const updated = P.rollbackScenarioVersion(this.store, this.selected.id, verItem)
        if (!updated) return
        P.save(this.store)
        ArcoVue.Message.success(`已由 ${verItem.version} 快照恢复参数并生成新版本 ${updated.version}`)
      },
      memberSummaryText(m) {
        return P.summary(m)
      },
      removeScenario() {
        const scenario = this.selected
        if (!scenario) return
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          modalClass: 'pro-confirm-modal',
          width: 360,
          title: '删除联合调度预案',
          content: '确定删除「' + scenario.name + '」及其历史版本记录？已带入方案制作页的参数不受影响。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.store.scenarios = this.store.scenarios.filter(item => item.id !== scenario.id)
            this.selectedId = this.store.scenarios[0] ? this.store.scenarios[0].id : ''
            P.save(this.store)
            ArcoVue.Message.success('预案已删除')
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
      saveMember() {
        const form = this.memberForm
        const problems = P.issues(form)
        if (problems.length) {
          ArcoVue.Message.warning(problems[0])
          return
        }
        const { index, summary, ...member } = form
        const now = stamp(new Date())
        this.selected.members.splice(this.memberIndex, 1, P.clone(member))
        this.selected.updatedAt = now
        if (Array.isArray(this.selected.versions)) {
          const curVer = this.selected.versions.find(v => v.version === this.selected.version)
          if (curVer) {
            curVer.members = P.clone(this.selected.members)
            curVer.updatedAt = now
          }
        }
        P.save(this.store)
        this.memberDrawerVisible = false
        ArcoVue.Message.success('成员工程调度参数已更新')
      },
    },
    template: `
      <div class="dps-hub-page">
        <!-- 顶层独立页签条卡（与全局多页签页面 data-preparation-rules 对齐，下方主体保留 16px 灰画布分栏层次） -->
        <a-card class="general-card dps-tabs-card" :bordered="false">
          <a-tabs v-model:active-key="activePlanTab" type="line" class="dps-main-tabs">
            <a-tab-pane key="joint" title="联合调度预案" />
            <a-tab-pane key="single" title="单工程调度预案" />
            <a-tab-pane key="regulations" title="调度规程库" />
            <a-tab-pane key="emergency">
              <template #title>
                <span>防汛应急预案</span>
                <a-tag size="small" color="gray" class="dps-tab-plan-badge">下期规划</a-tag>
              </template>
            </a-tab-pane>
          </a-tabs>
        </a-card>

        <!-- 页签 1：联合调度预案（标准双白卡主从分栏） -->
        <div v-if="activePlanTab === 'joint'" class="dps-page js-page">
          <div class="dps-layout">
            <div class="dps-master">
              <a-card class="general-card" :bordered="false">
                <div class="dps-master-header">
                  <div class="dps-master-title-row">
                    <span class="dps-master-title">联合调度预案</span>
                    <span class="dps-master-count">{{ filteredScenarios.length }} / {{ scenarios.length }} 套</span>
                  </div>
                  <a-button type="primary" long @click="openCreate">
                    <template #icon><icon-plus /></template>新增联合调度预案
                  </a-button>
                  <a-select v-model="seasonFilter" :options="seasonOptions" allow-clear placeholder="全部适用汛期" />
                  <a-input-search v-model="keyword" allow-clear placeholder="搜索预案名称或调度目标" />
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
                      <a-tag color="arcoblue" size="small" class="dps-ver-tag">{{ scenario.version || 'v1.0' }}</a-tag>
                    </div>
                    <div class="dps-item-meta-line">
                      <a-badge :status="statusBadge(scenario.status)" :text="statusLabel(scenario.status)" class="dps-status-badge" />
                      <span class="dps-meta-dot">·</span>
                      <span>{{ scenario.season || '主汛期（台汛）' }}</span>
                      <span class="dps-meta-dot">·</span>
                      <span>{{ (scenario.members || []).length }} 工程</span>
                      <span class="dps-meta-dot">·</span>
                      <span>{{ (scenario.versions || []).length || 1 }} 版</span>
                    </div>
                  </div>
                  <div v-if="!filteredScenarios.length" class="dps-list-empty">
                    <a-empty :description="scenarios.length ? '未匹配到预案' : '暂无联合调度预案'" />
                  </div>
                </div>
              </a-card>
            </div>

            <div class="dps-detail">
              <a-card class="general-card" :bordered="false">
                <div v-if="!selected" class="dps-detail-empty">
                  <a-empty description="暂无联合调度预案">
                    <a-button type="primary" @click="openCreate">
                      <template #icon><icon-plus /></template>新增预案
                    </a-button>
                  </a-empty>
                </div>
                <div v-else class="dps-detail-body">
                  <div class="dps-detail-header">
                    <div class="dps-detail-header-main">
                      <div class="dps-detail-heading">
                        <h3 class="dps-detail-title">{{ selected.name }}</h3>
                        <div class="dps-detail-tags">
                          <a-tag color="arcoblue" size="small">{{ selected.version || 'v1.0' }}</a-tag>
                          <a-badge :status="statusBadge(selected.status)" :text="statusLabel(selected.status)" class="dps-detail-badge" />
                          <span class="dps-detail-meta-sep">·</span>
                          <span class="dps-detail-meta-text">{{ selected.season || '主汛期（台汛）' }}</span>
                          <template v-if="selected.sourceTag">
                            <span class="dps-detail-meta-sep">·</span>
                            <span class="dps-detail-meta-text">{{ selected.sourceTag }}</span>
                          </template>
                        </div>
                      </div>
                      <a-space class="dps-detail-actions" :size="8" wrap>
                        <a-button type="primary" size="small" @click="openIterateScenario">
                          <template #icon><icon-upload /></template>发布新版本
                        </a-button>
                        <a-button size="small" @click="openEdit">
                          <template #icon><icon-edit /></template>编辑预案
                        </a-button>
                        <a-button size="small" @click="openScenarioVersions">
                          <template #icon><icon-history /></template>版本历史 ({{ (selected.versions || []).length || 1 }})
                        </a-button>
                        <a-button status="danger" size="small" @click="removeScenario">
                          <template #icon><icon-delete /></template>删除
                        </a-button>
                      </a-space>
                    </div>
                  </div>

                  <div class="dps-detail-stack">
                    <section class="dps-detail-section">
                      <h4 class="dps-detail-section-title">启用触发条件与控运边界</h4>
                      <div class="dps-trigger-bar">
                        <span class="dps-trigger-bar-label">触发阈值</span>
                        <template v-if="selectedTriggers.length">
                          <template v-for="(txt, idx) in selectedTriggers" :key="idx">
                            <span v-if="idx > 0" class="dps-trigger-logic">{{ selected.triggerLogic === 'and' ? '且' : '或' }}</span>
                            <a-tag color="orangered" size="small" class="dps-trigger-chip">{{ txt }}</a-tag>
                          </template>
                        </template>
                        <span v-else class="dps-trigger-muted">常态控运 / 人工会商研判启用</span>
                      </div>
                      <div class="pro-detail">
                        <div class="pro-detail-grid dps-meta-grid">
                          <div class="pro-detail-field pro-detail-field--full">
                            <div class="pro-detail-label">调度目标与控制约束</div>
                            <div class="pro-detail-value">{{ selected.targetDesc || selected.remark || '—' }}</div>
                          </div>
                          <div class="pro-detail-field">
                            <div class="pro-detail-label">适用工况条件</div>
                            <div class="pro-detail-value">{{ selected.applicableCond || '—' }}</div>
                          </div>
                          <div class="pro-detail-field">
                            <div class="pro-detail-label">禁用 / 转会商边界</div>
                            <div class="pro-detail-value">{{ selected.prohibitedCond || '—' }}</div>
                          </div>
                          <div class="pro-detail-field">
                            <div class="pro-detail-label">批复规程依据</div>
                            <div class="pro-detail-value">
                              <span>{{ selected.regulationClause || '—' }}</span>
                              <a-link v-if="selected.regulationId" class="dps-reg-jump" @click="jumpToRegulation(selected.regulationId)">
                                查看《{{ regulationName(selected.regulationId) }}》
                              </a-link>
                            </div>
                          </div>
                          <div class="pro-detail-field">
                            <div class="pro-detail-label">维护信息</div>
                            <div class="pro-detail-value">{{ selected.author || '市防指调度组' }} · 更新于 {{ selected.updatedAt || '—' }}</div>
                          </div>
                          <div v-if="selected.remark && selected.remark !== selected.targetDesc" class="pro-detail-field pro-detail-field--full">
                            <div class="pro-detail-label">预案备注</div>
                            <div class="pro-detail-value">{{ selected.remark }}</div>
                          </div>
                        </div>
                      </div>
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
                          <span class="dps-member-name">{{ record.projectName }}</span>
                        </template>
                        <template #mode="{ record }">
                          <a-tag :color="typeColor[record.projectType]" size="small">{{ modeLabel[record.mode] }}</a-tag>
                        </template>
                        <template #summary="{ record }"><span class="dps-summary">{{ record.summary }}</span></template>
                        <template #source="{ record }">{{ record.sourceSchemeName || '预案独立参数' }}</template>
                        <template #operations="{ record }">
                          <a-space class="pro-table-ops" :size="4">
                            <a-button type="text" size="small" @click.stop="openMember(record)"><template #icon><icon-edit /></template>编辑</a-button>
                          </a-space>
                        </template>
                      </a-table>
                      <a-empty v-else :description="'本预案暂无' + typeLabel[memberTypeTab] + '成员'" />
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
              <a-row :gutter="14">
                <a-col :span="isNarrow ? 24 : 12">
                  <a-form-item label="预案名称" required asterisk-position="end">
                    <a-input v-model="scenarioForm.name" :max-length="40" placeholder="如 台风暴雨联合调度" allow-clear />
                  </a-form-item>
                </a-col>
                <a-col :span="isNarrow ? 24 : 7">
                  <a-form-item label="适用汛期">
                    <a-select v-model="scenarioForm.season" :options="seasonOptions" />
                  </a-form-item>
                </a-col>
                <a-col :span="isNarrow ? 24 : 5">
                  <a-form-item label="启用状态">
                    <a-select v-model="scenarioForm.status" :options="statusOptions" />
                  </a-form-item>
                </a-col>
              </a-row>

              <a-form-item label="结构化启用触发阈值">
                <div class="dps-trigger-editor">
                  <div v-if="scenarioForm.triggers.length > 1" class="dps-trigger-logic-bar">
                    <span class="dps-trigger-logic-label">多条件关系：</span>
                    <a-radio-group v-model="scenarioForm.triggerLogic" type="button" size="mini">
                      <a-radio value="or">满足任一（或）</a-radio>
                      <a-radio value="and">同时满足（且）</a-radio>
                    </a-radio-group>
                  </div>
                  <div v-for="(tr, idx) in scenarioForm.triggers" :key="idx" class="dps-trigger-row">
                    <a-select v-model="tr.metric" :options="triggerMetricOptions" style="flex:1; min-width:170px" @change="onTriggerMetricChange(tr)" />
                    <a-select v-model="tr.op" :options="[{ label: '≥', value: '>=' }, { label: '≤', value: '<=' }]" style="width:76px" />
                    <a-input-number v-model="tr.value" :precision="2" style="width:120px" />
                    <span class="dps-trigger-unit">{{ triggerUnit(tr.metric) }}</span>
                    <a-button type="text" status="danger" size="small" @click="removeTriggerRow(idx)"><template #icon><icon-delete /></template></a-button>
                  </div>
                  <a-button type="dashed" size="small" @click="addTriggerRow">
                    <template #icon><icon-plus /></template>添加触发阈值指标
                  </a-button>
                </div>
              </a-form-item>

              <a-form-item label="调度目标与控制约束">
                <a-textarea v-model="scenarioForm.targetDesc" :auto-size="{ minRows: 2, maxRows: 3 }" placeholder="明确骨干水库控蓄/预泄指标与余姚站、丈亭站控制目标" />
              </a-form-item>

              <a-row :gutter="14">
                <a-col :span="isNarrow ? 24 : 12">
                  <a-form-item label="适用工况条件">
                    <a-textarea v-model="scenarioForm.applicableCond" :auto-size="{ minRows: 2, maxRows: 3 }" placeholder="如 24h面雨量≥100mm、台风正面影响期" />
                  </a-form-item>
                </a-col>
                <a-col :span="isNarrow ? 24 : 12">
                  <a-form-item label="禁用 / 转专家会商边界">
                    <a-textarea v-model="scenarioForm.prohibitedCond" :auto-size="{ minRows: 2, maxRows: 3 }" placeholder="如 外海天文大潮超3.5m或泵站检修受限时须动态会商" />
                  </a-form-item>
                </a-col>
              </a-row>

              <a-row :gutter="14">
                <a-col :span="isNarrow ? 24 : 12">
                  <a-form-item label="关联调度规程文件">
                    <a-select v-model="scenarioForm.regulationId" :options="regulationOptions" allow-clear placeholder="选择批复调度规程" />
                  </a-form-item>
                </a-col>
                <a-col :span="isNarrow ? 24 : 12">
                  <a-form-item label="关联规程条款说明">
                    <a-input v-model="scenarioForm.regulationClause" placeholder="如 《姚江平原排涝调度规程》第3章第2条" allow-clear />
                  </a-form-item>
                </a-col>
              </a-row>

              <a-form-item label="预案综合说明">
                <a-textarea v-model="scenarioForm.remark" :auto-size="{ minRows: 2, maxRows: 3 }" />
              </a-form-item>

              <div v-if="scenarioForm.id && selected" class="dps-ver-box">
                <div class="dps-ver-box-head">
                  <a-space :size="8">
                    <a-switch v-model="scenarioForm.publishNewVer" size="small" />
                    <span class="dps-ver-box-title">同步发布为新版本（保留 {{ selected.version || 'v1.0' }} 历史快照）</span>
                  </a-space>
                  <a-tag v-if="scenarioForm.publishNewVer" color="arcoblue" size="small">{{ selected.version || 'v1.0' }} → {{ scenarioEditNextVer }}</a-tag>
                </div>
                <div v-if="scenarioForm.publishNewVer" class="dps-ver-box-body">
                  <a-form-item label="版本升级类型">
                    <a-radio-group v-model="scenarioForm.bumpKind" type="button" size="small">
                      <a-radio value="minor">小版本迭代（阈值/边界微调）</a-radio>
                      <a-radio value="major">大版本换版（跨汛期/规程升级）</a-radio>
                    </a-radio-group>
                  </a-form-item>
                  <a-form-item label="版本修订说明" required asterisk-position="end" style="margin-bottom:0">
                    <a-input v-model="scenarioForm.changeLog" placeholder="请说明本次预案版本修订内容" allow-clear />
                  </a-form-item>
                </div>
              </div>
            </a-form>
            <template #footer>
              <a-button @click="closeScenarioDrawer">取消</a-button>
              <a-button type="primary" @click="saveScenario">{{ scenarioForm.id && scenarioForm.publishNewVer ? '保存并发布 ' + scenarioEditNextVer : '保存' }}</a-button>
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
              <a-form-item label="复用单工程调度预案">
                <a-select v-model="memberSchemeRef" :options="memberSchemeOptions" placeholder="选择本工程单工程预案快速带入参数" allow-clear @change="applyMemberScheme" />
                <div class="dpf-tip">带入后可继续针对本联合预案微调；保存只更新本预案，不改动单工程调度预案。</div>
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

          <a-modal
            v-model:visible="iterateModalVisible"
            title="发布联合调度预案新版本"
            :width="520"
            unmount-on-close
            @ok="submitIterateScenario"
          >
            <a-form :model="iterateForm" layout="vertical">
              <div v-if="selected" class="dps-iter-banner">
                当前预案：<strong>{{ selected.name }}</strong>（现行版本 <a-tag size="small" color="arcoblue">{{ selected.version || 'v1.0' }}</a-tag>），发布后将完整固化当前 {{ (selected.members || []).length }} 座骨干工程参数与触发阈值快照。
              </div>
              <a-form-item label="版本升级类型">
                <a-radio-group v-model="iterateForm.bumpKind" type="button" @change="onIterateKindChange">
                  <a-radio value="minor">小版本迭代（参数微调 / 阈值校准）</a-radio>
                  <a-radio value="major">大版本换版（洪后复盘升级 / 规程换版）</a-radio>
                </a-radio-group>
              </a-form-item>
              <a-row :gutter="12">
                <a-col :span="8">
                  <a-form-item label="新版本号" required>
                    <a-input v-model="iterateForm.version" />
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="迭代来源">
                    <a-select v-model="iterateForm.sourceTag" :options="['版本迭代', '复盘沉淀', '规程修订', '会商审定']" />
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="修订责任人">
                    <a-input v-model="iterateForm.author" />
                  </a-form-item>
                </a-col>
              </a-row>
              <a-form-item label="版本修订说明" required>
                <a-textarea v-model="iterateForm.changeLog" :auto-size="{ minRows: 3, maxRows: 5 }" placeholder="请记录本次调整的工程参数、触发阈值依据或关联复盘场次结论" />
              </a-form-item>
            </a-form>
          </a-modal>

          <a-drawer
            v-if="versionDrawerVisible"
            :visible="true"
            :width="drawerWidth"
            :title="selected ? '预案版本迭代历史 · ' + selected.name : '预案版本历史'"
            unmount-on-close
            @cancel="versionDrawerVisible = false"
          >
            <div v-if="selected" class="dps-ver-drawer">
              <div class="dps-ver-drawer-bar">
                <a-space :size="8" wrap>
                  <span>现行生效版本：</span>
                  <a-tag color="arcoblue">{{ selected.version || 'v1.0' }}</a-tag>
                  <span class="dps-ver-meta">累计迭代 {{ selectedVersionList.length }} 个版本</span>
                </a-space>
                <a-button type="primary" size="small" @click="versionDrawerVisible = false; openIterateScenario()">
                  <template #icon><icon-upload /></template>发布新版本
                </a-button>
              </div>

              <div class="dps-ver-timeline">
                <div
                  v-for="ver in selectedVersionList"
                  :key="ver.key"
                  class="dps-ver-card"
                  :class="{ 'is-current': ver.version === selected.version }"
                >
                  <div class="dps-ver-card-head">
                    <a-space :size="6" wrap>
                      <a-tag :color="ver.version === selected.version ? 'arcoblue' : 'gray'" size="small">{{ ver.version }}</a-tag>
                      <a-tag v-if="ver.version === selected.version" color="green" size="small">当前生效</a-tag>
                      <a-tag v-if="ver.sourceTag" color="cyan" size="small">{{ ver.sourceTag }}</a-tag>
                      <span class="dps-ver-meta">{{ ver.updatedAt }} · {{ ver.author || '市防指调度组' }}</span>
                    </a-space>
                    <a-space :size="6">
                      <a-button type="text" size="mini" @click="toggleVersionExpand(ver.key)">
                        {{ expandedVersionKey === ver.key ? '收起参数快照' : '查看工程快照' }}
                      </a-button>
                      <a-popconfirm
                        v-if="ver.version !== selected.version"
                        :content="'确认回滚至 ' + ver.version + ' 快照并生成新版本？'"
                        @ok="rollbackScenarioTo(ver)"
                      >
                        <a-button type="outline" size="mini">回滚恢复</a-button>
                      </a-popconfirm>
                    </a-space>
                  </div>
                  <div class="dps-ver-changelog">{{ ver.changeLog || '预案版本归档' }}</div>
                  <div v-if="ver.triggerTexts.length" class="dps-ver-triggers">
                    <span class="dps-ver-sublabel">触发阈值：</span>
                    <template v-for="(t, i) in ver.triggerTexts" :key="i">
                      <span v-if="i > 0" class="dps-trigger-logic">{{ ver.triggerLogic === 'and' ? '且' : '或' }}</span>
                      <a-tag size="small" color="orangered">{{ t }}</a-tag>
                    </template>
                  </div>
                  <div v-if="ver.reservoirBriefs.length" class="dps-ver-res-brief">
                    <div v-for="(line, i) in ver.reservoirBriefs" :key="i" class="dps-ver-res-item">{{ line }}</div>
                  </div>
                  <div v-if="expandedVersionKey === ver.key && (ver.members || []).length" class="dps-ver-member-table">
                    <table class="dps-mini-table">
                      <thead>
                        <tr>
                          <th>工程名称</th>
                          <th>类型</th>
                          <th>调度模式</th>
                          <th>参数快照</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="m in ver.members" :key="m.projectId + m.projectName">
                          <td>{{ m.projectName }}</td>
                          <td>{{ typeLabel[m.projectType] }}</td>
                          <td>{{ modeLabel[m.mode] || m.mode }}</td>
                          <td>{{ memberSummaryText(m) }}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
            <template #footer>
              <a-button @click="versionDrawerVisible = false">关闭</a-button>
            </template>
          </a-drawer>
        </div>

        <!-- 页签 2：单工程调度预案（独立双白卡） -->
        <operation-schemes-tab v-else-if="activePlanTab === 'single'" />

        <!-- 页签 3：调度规程库（独立双白卡，左栏宽度 320px 对齐） -->
        <regulation-library-tab v-else-if="activePlanTab === 'regulations'" :initial-doc-id="focusRegulationId" />

        <!-- 页签 4：防汛应急预案（下期规划独立白卡） -->
        <a-card v-else-if="activePlanTab === 'emergency'" class="general-card dps-roadmap-shell" :bordered="false">
          <div class="dps-roadmap-head">
            <div>
              <div class="dps-roadmap-title-row">
                <h3 class="dps-roadmap-title">防汛防台应急预案协同管理</h3>
                <a-tag size="small" color="gray">下期规划</a-tag>
              </div>
              <p class="dps-roadmap-desc">
                本期聚焦「预报—预警—预演—工程调度预案」决策闭环；行政防汛应急响应（Ⅰ~Ⅳ级）组织指挥与跨部门抢险协同纳入下期建设，预留与现行联合调度预案及一图总览应急图层的联动接口。
              </p>
            </div>
          </div>
          <div class="dps-roadmap-body">
            <div class="dps-roadmap-grid">
              <div v-for="card in roadmapCards" :key="card.code" class="dps-roadmap-card">
                <div class="dps-roadmap-card-head">
                  <span class="dps-roadmap-card-code">规划模块 {{ card.code }}</span>
                </div>
                <h4 class="dps-roadmap-card-title">{{ card.title }}</h4>
                <p class="dps-roadmap-card-desc">{{ card.desc }}</p>
                <div class="dps-roadmap-card-tags">
                  <a-tag v-for="tag in card.tags" :key="tag" size="small" color="gray">{{ tag }}</a-tag>
                </div>
              </div>
            </div>
          </div>
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'schemes/joint',
    title: '预案管理',
    pageComponent: DispatchParameterSchemesPage,
    breadcrumb: true,
  })
})()
