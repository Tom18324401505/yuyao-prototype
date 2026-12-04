;(function () {
  const cfg = window.FieldWorkPage || { pageKey: 'field/typhoon', title: '台风管理' }
  const Store = window.FieldTyphoonStore
  const Forecast = window.FieldForecastStore

  const TyphoonPage = {
    name: 'TyphoonPage',
    mixins: [window.FieldWorkData.narrowMixin],
    data() {
      return {
        tab: 'all',
        list: Store.read(),
        intervalOptions: Forecast.INTERVAL_OPTIONS,
        modalVisible: false,
        modalMode: 'create',
        editingId: '',
        editor: this.emptyEditor(),
      }
    },
    computed: {
      tabs() {
        return [
          { key: 'all', title: '全部' },
          { key: 'active', title: '进行中' },
          { key: 'ended', title: '已结束' },
        ]
      },
      filtered() {
        if (this.tab === 'active') return this.list.filter((item) => !item.endTime)
        if (this.tab === 'ended') return this.list.filter((item) => !!item.endTime)
        return this.list
      },
      modalTitle() {
        return this.modalMode === 'create' ? '新增台风事件' : '修改台风事件'
      },
    },
    methods: {
      emptyEditor() {
        return { name: '', code: '', startTime: '', endTime: '', autoForecast: false, intervalHours: 6 }
      },
      taskCount(item) {
        return Forecast.countForTyphoon(item.id)
      },
      refresh() {
        this.list = Store.read()
        this.tab = 'all'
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
          ArcoVue.Message.warning('请填写台风名称')
          return
        }
        if (!String(form.code || '').trim()) {
          ArcoVue.Message.warning('请填写台风编号')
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
          startTime: form.startTime,
          endTime: form.endTime || '',
          autoForecast: !!form.autoForecast,
          intervalHours: form.autoForecast ? Number(form.intervalHours) || 6 : null,
        }
        let saved = null
        if (this.modalMode === 'create') {
          saved = { id: 'ty-' + Date.now(), completion: '--', ...values }
          this.list.unshift(saved)
          this.tab = 'all'
        } else {
          saved = this.list.find((item) => item.id === this.editingId) || null
          if (saved) Object.assign(saved, values)
        }
        Store.write(this.list)
        // 开启自动触发时，在台风起止时间内按间隔补齐尚未生成的预报任务
        const generated = saved && values.autoForecast ? Forecast.generateForTyphoon(saved) : 0
        ArcoVue.Message.success(
          (this.modalMode === 'create' ? '台风事件已新增' : '台风事件已保存') +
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
          title: '删除台风事件',
          content: '确定删除「' + item.name + '（' + item.code + '）」？删除后不可恢复。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.list = this.list.filter((row) => row.id !== item.id)
            Store.write(this.list)
            ArcoVue.Message.success('台风事件已删除')
          },
        })
      },
      openBriefing(item) {
        window.location.href = './field-rainfall-briefing.html?typhoon=' + encodeURIComponent(item.id)
      },
      openForecast(item) {
        window.location.href = './field-forecast-result.html?typhoon=' + encodeURIComponent(item.id)
      },
    },
    template: `
      <div class="fw-page fw-typhoon">
        <a-card class="general-card pro-page-card">
          <div class="pro-toolbar">
            <div class="pro-toolbar-main">
              <h2 class="pro-menu-title">台风管理</h2>
              <a-tabs v-model:active-key="tab" type="text" size="small" class="fw-typhoon-tabs">
                <a-tab-pane v-for="item in tabs" :key="item.key" :title="item.title" />
              </a-tabs>
            </div>
            <div class="pro-toolbar-right">
              <a-button @click="refresh"><template #icon><icon-refresh /></template>刷新</a-button>
              <a-button type="primary" @click="openCreate"><template #icon><icon-plus /></template>新增台风</a-button>
            </div>
          </div>

          <div v-if="filtered.length" class="fw-typhoon-grid">
            <article v-for="item in filtered" :key="item.id" class="fw-typhoon-card">
              <div class="fw-typhoon-head">
                <h4 class="fw-typhoon-name">{{ item.name }}</h4>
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
                  <span>台风预报任务 <b>{{ taskCount(item).total }}</b> 个</span>
                  <a class="fw-brief-link" title="查看预报成果并审批" @click="openForecast(item)">预报成果</a>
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
          <a-empty v-else :description="tab === 'active' ? '暂无进行中的台风事件' : '暂无已结束的台风事件'">
            <a-button type="primary" @click="openCreate">新增台风</a-button>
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
              <a-col :xs="24" :sm="12">
                <a-form-item label="台风名称" required>
                  <a-input v-model="editor.name" placeholder="如：10号梅花" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="台风编号" required>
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
              <a-col :span="24">
                <a-form-item label="结束时间（可选）">
                  <a-date-picker
                    v-model="editor.endTime"
                    show-time
                    value-format="YYYY-MM-DD HH:mm"
                    style="width: 100%"
                    placeholder="请选择日期"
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
