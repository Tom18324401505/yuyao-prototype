;(function () {
  const cfg = window.FieldWorkPage || { pageKey: 'field/typhoon', title: '台风/洪水场次' }
  const Store = window.FieldTyphoonStore
  const Forecast = window.FieldForecastStore

  const TyphoonPage = {
    name: 'TyphoonPage',
    mixins: [window.FieldWorkData.narrowMixin],
    data() {
      return {
        searchForm: {
          keyword: '',
          type: 'all',
          status: 'all',
        },
        appliedQuery: {
          keyword: '',
          type: 'all',
          status: 'all',
        },
        list: Store.read(),
        eventTypeOptions: Store.EVENT_TYPES || [
          { label: '暴雨', value: 'rainstorm' },
          { label: '台风', value: 'typhoon' },
        ],
        intervalOptions: Forecast.INTERVAL_OPTIONS,
        modalVisible: false,
        modalMode: 'create',
        editingId: '',
        editor: this.emptyEditor(),
      }
    },
    computed: {
      filtered() {
        const kw = String(this.appliedQuery.keyword || '').trim().toLowerCase()
        const tp = this.appliedQuery.type || 'all'
        const st = this.appliedQuery.status || 'all'
        return (this.list || []).filter((item) => {
          if (kw) {
            const nm = String(item.name || '').toLowerCase()
            const cd = String(item.code || '').toLowerCase()
            if (!nm.includes(kw) && !cd.includes(kw)) return false
          }
          if (tp !== 'all' && (item.type || 'rainstorm') !== tp) return false
          if (st === 'active' && !!item.endTime) return false
          if (st === 'ended' && !item.endTime) return false
          return true
        })
      },
      modalTitle() {
        return this.modalMode === 'create' ? '新增台风/洪水场次' : '修改台风/洪水场次'
      },
    },
    methods: {
      emptyEditor() {
        return { name: '', code: '', type: 'rainstorm', startTime: '', endTime: '', autoForecast: false, intervalHours: 6 }
      },
      typeLabel(type) {
        return Store.eventTypeLabel ? Store.eventTypeLabel(type) : (type === 'typhoon' ? '台风' : '暴雨')
      },
      applySearch() {
        this.appliedQuery = {
          keyword: this.searchForm.keyword,
          type: this.searchForm.type,
          status: this.searchForm.status,
        }
      },
      resetSearch() {
        this.searchForm = { keyword: '', type: 'all', status: 'all' }
        this.appliedQuery = { keyword: '', type: 'all', status: 'all' }
      },
      taskCount(item) {
        return Forecast.countForTyphoon(item.id)
      },
      refresh() {
        this.list = Store.read()
        this.resetSearch()
        ArcoVue.Message.success('已刷新')
      },
      openCreate() {
        this.modalMode = 'create'
        this.editingId = ''
        this.editor = this.emptyEditor()
        this.modalVisible = true
      },
      openEdit(item) {
        this.modalMode = 'edit'
        this.editingId = item.id
        this.editor = {
          name: item.name,
          code: item.code,
          type: item.type === 'typhoon' ? 'typhoon' : 'rainstorm',
          startTime: item.startTime,
          endTime: item.endTime,
          autoForecast: !!item.autoForecast,
          intervalHours: item.intervalHours || 6,
        }
        this.modalVisible = true
      },
      saveTyphoon() {
        const form = this.editor
        if (!String(form.name || '').trim()) {
          ArcoVue.Message.warning('请填写场次名称')
          return
        }
        if (!String(form.code || '').trim()) {
          ArcoVue.Message.warning('请填写场次编号')
          return
        }
        if (!form.startTime) {
          ArcoVue.Message.warning('请选择开始时间')
          return
        }
        if (form.endTime && form.endTime < form.startTime) {
          ArcoVue.Message.warning('结束时间不能早于开始时间')
          return
        }
        const values = {
          name: String(form.name).trim(),
          code: String(form.code).trim(),
          type: form.type === 'typhoon' ? 'typhoon' : 'rainstorm',
          startTime: form.startTime,
          endTime: form.endTime || '',
          autoForecast: !!form.autoForecast,
          intervalHours: form.autoForecast ? Number(form.intervalHours) || 6 : null,
        }
        let saved = null
        if (this.modalMode === 'create') {
          saved = { id: 'ty-' + Date.now(), completion: '--', ...values }
          this.list.unshift(saved)
          this.resetSearch()
        } else {
          saved = this.list.find((item) => item.id === this.editingId) || null
          if (saved) Object.assign(saved, values)
        }
        Store.write(this.list)
        const generated = saved && values.autoForecast ? Forecast.generateForTyphoon(saved) : 0
        ArcoVue.Message.success(
          (this.modalMode === 'create' ? '场次已新增' : '场次已保存') +
          (generated ? '，已自动生成 ' + generated + ' 个预报任务，待审批' : '')
        )
        this.modalVisible = false
      },
      removeTyphoon(item) {
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          modalClass: 'pro-confirm-modal',
          width: 380,
          title: '删除台风/洪水场次',
          content: '确定删除「' + item.name + '（' + item.code + '）」？删除后不可恢复。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.list = this.list.filter((row) => row.id !== item.id)
            Store.write(this.list)
            ArcoVue.Message.success('场次已删除')
          },
        })
      },
      openBriefing(item) {
        window.location.href = './field-rainfall-briefing.html?typhoon=' + encodeURIComponent(item.id)
      },
      openForecast(item) {
        window.location.href = './forecast2-tasks.html?eventId=' + encodeURIComponent(item.id)
      },
    },
    template: `
      <div class="fw-page fw-typhoon list-search-table-page">
        <!-- 顶部独立查询筛选卡片（遵循全局 Arco Pro pro-search-panel 规范） -->
        <a-card class="general-card">
          <a-row class="pro-search-panel" :gutter="16">
            <a-col :flex="1">
              <a-form :model="searchForm" layout="horizontal" class="pro-search-form" auto-label-width>
                <a-row :gutter="[16, 12]">
                  <a-col :xs="24" :sm="12" :lg="8">
                    <a-form-item label="场次名称" style="margin-bottom:0;">
                      <a-input
                        v-model="searchForm.keyword"
                        placeholder="请输入场次名称或编号"
                        allow-clear
                        @press-enter="applySearch"
                        @clear="applySearch"
                      />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :lg="8">
                    <a-form-item label="场次类型" style="margin-bottom:0;">
                      <a-select v-model="searchForm.type" @change="applySearch">
                        <a-option value="all">全部类型</a-option>
                        <a-option value="rainstorm">暴雨</a-option>
                        <a-option value="typhoon">台风</a-option>
                      </a-select>
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :lg="8">
                    <a-form-item label="场次状态" style="margin-bottom:0;">
                      <a-select v-model="searchForm.status" @change="applySearch">
                        <a-option value="all">全部状态</a-option>
                        <a-option value="active">进行中</a-option>
                        <a-option value="ended">已结束</a-option>
                      </a-select>
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
            </a-col>
            <a-col flex="188px" class="pro-search-actions" style="display:flex;">
              <a-button type="primary" @click="applySearch"><template #icon><icon-search /></template>查询</a-button>
              <a-button @click="resetSearch"><template #icon><icon-refresh /></template>重置</a-button>
            </a-col>
          </a-row>
        </a-card>

        <!-- 下方主内容卡片：标题与操作按钮 + 场次卡片网格 -->
        <a-card class="general-card">
          <div class="pro-toolbar">
            <div class="pro-toolbar-main">
              <h2 class="pro-menu-title">台风/洪水场次</h2>
            </div>
            <div class="pro-toolbar-right">
              <a-button @click="refresh"><template #icon><icon-refresh /></template>刷新</a-button>
              <a-button type="primary" @click="openCreate"><template #icon><icon-plus /></template>新增场次</a-button>
            </div>
          </div>

          <div v-if="filtered.length" class="fw-typhoon-grid">
            <article v-for="item in filtered" :key="item.id" class="fw-typhoon-card">
              <div class="fw-typhoon-head">
                <a-space size="mini" style="min-width:0;">
                  <h4 class="fw-typhoon-name">{{ item.name }}</h4>
                  <a-tag size="small" :color="item.type === 'typhoon' ? 'purple' : 'arcoblue'">{{ typeLabel(item.type) }}</a-tag>
                </a-space>
                <span class="fw-status-dot" :class="item.endTime ? 'is-ended' : 'is-active'">
                  <i></i>{{ item.endTime ? '已结束' : '进行中' }}
                </span>
              </div>
              <div class="fw-typhoon-lines">
                <div class="fw-typhoon-line">编号：{{ item.code }}</div>
                <div class="fw-typhoon-line fw-typhoon-line-split">
                  <span>开始：{{ item.startTime }}</span>
                  <span>结束：{{ item.endTime || '进行中' }}</span>
                </div>
                <div class="fw-typhoon-line">
                  自动触发预报：
                  <template v-if="item.autoForecast">已开启 · 每 {{ item.intervalHours || 6 }} 小时</template>
                  <template v-else>未开启</template>
                </div>
              </div>
              <div class="fw-typhoon-progress">
                <div class="fw-typhoon-progress-row">
                  <span>数据完成度 <b>{{ item.completion }}/12</b></span>
                  <a class="fw-brief-link" title="查看关联水雨情简报" @click="openBriefing(item)">一份简报</a>
                </div>
                <div class="fw-typhoon-progress-row">
                  <span>预报任务 <b>{{ taskCount(item).total }}</b> 个</span>
                  <a class="fw-brief-link" title="查看该场次关联预报调度方案" @click="openForecast(item)">更多</a>
                </div>
              </div>
              <div class="fw-typhoon-foot">
                <a-button type="text" size="small" class="fw-btn-edit" @click="openEdit(item)">
                  <template #icon><icon-edit /></template>修改
                </a-button>
                <a-button type="text" size="small" status="danger" @click="removeTyphoon(item)">
                  <template #icon><icon-delete /></template>删除
                </a-button>
              </div>
            </article>
          </div>
          <a-empty v-else description="暂无符合条件的台风/洪水场次">
            <a-button type="primary" @click="openCreate">新增场次</a-button>
          </a-empty>
        </a-card>

        <a-modal
          v-model:visible="modalVisible"
          :title="modalTitle"
          :width="isNarrow ? '96%' : 560"
          unmount-on-close
          :mask-closable="false"
        >
          <a-form :model="editor" layout="vertical">
            <a-row :gutter="16">
              <a-col :span="24">
                <a-form-item label="场次类型" required>
                  <a-radio-group v-model="editor.type" type="button">
                    <a-radio value="rainstorm">暴雨</a-radio>
                    <a-radio value="typhoon">台风</a-radio>
                  </a-radio-group>
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="场次名称" required>
                  <a-input v-model="editor.name" :placeholder="editor.type === 'typhoon' ? '如：10号梅花' : '如：2026年梅汛期强暴雨'" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="场次编号" required>
                  <a-input v-model="editor.code" placeholder="如：202610" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="开始时间" required>
                  <a-date-picker
                    v-model="editor.startTime"
                    show-time
                    value-format="YYYY-MM-DD HH:mm"
                    style="width: 100%"
                    placeholder="请选择开始时间"
                  />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="结束时间（可选）">
                  <a-date-picker
                    v-model="editor.endTime"
                    show-time
                    value-format="YYYY-MM-DD HH:mm"
                    style="width: 100%"
                    placeholder="请选择结束时间"
                  />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="自动触发预报">
                  <a-space>
                    <a-switch v-model="editor.autoForecast" aria-label="自动触发预报" />
                    <span>{{ editor.autoForecast ? '已开启' : '未开启' }}</span>
                  </a-space>
                </a-form-item>
              </a-col>
              <a-col v-if="editor.autoForecast" :xs="24" :sm="12">
                <a-form-item label="触发间隔">
                  <a-select v-model="editor.intervalHours" :options="intervalOptions" />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="modalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveTyphoon">确定</a-button>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: TyphoonPage,
    breadcrumb: true,
  })
})()
