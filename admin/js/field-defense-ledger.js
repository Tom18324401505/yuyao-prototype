/**
 * 现场工作 · 防御台账共用页（城市内涝 / 小流域山洪 / 在建工程）
 * 字段：台风、内容、生效时间、创建时间；筛选与新增/修改/复制/删除对齐附件。
 * 布局沿用现有 pro-search-panel + pro-toolbar（左标题右操作）。
 */
;(function (global) {
  const D = global.FieldWorkData

  function clone(value) {
    return JSON.parse(JSON.stringify(value))
  }

  function pad(value) {
    return String(value).padStart(2, '0')
  }

  /** Date → YYYY-MM-DD HH:mm:ss */
  function stampFull(date) {
    const d = date || new Date()
    return (
      d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
    )
  }

  /** YYYY-MM-DD HH:mm[:ss] → YYYY-MM-DD HH时 */
  function formatEffective(text) {
    if (!text) return '—'
    const match = String(text).match(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2})/)
    if (!match) return text
    return match[1] + ' ' + pad(match[2]) + '时'
  }

  function emptyForm() {
    return { typhoonId: undefined, keyword: '', dateRange: [] }
  }

  function emptyEditor(defaults) {
    return {
      id: '',
      typhoonId: defaults && defaults.typhoonId ? defaults.typhoonId : undefined,
      content: defaults && defaults.content ? defaults.content : '',
      effectiveTime: defaults && defaults.effectiveTime ? defaults.effectiveTime : '',
    }
  }

  /**
   * @param {object} options
   * @param {string} options.pageKey
   * @param {string} options.title 页面标题 / 面包屑
   * @param {Array<{key:string,title:string,listTitle:string,modalTitle:string,alertTitle?:string,alertText:string,contentTemplate:string,seed:Array}>} options.tabs
   */
  function mountDefenseLedger(options) {
    const tabs = (options.tabs || []).map((tab) => ({
      alertTitle: '内容参考说明（仅供录入参考，非实际数据）',
      ...tab,
      seed: clone(tab.seed || []),
    }))

    const Page = {
      name: 'FieldDefenseLedgerPage',
      mixins: [D.narrowMixin],
      data() {
        const first = tabs[0]
        const initTyphoonId = global.FieldTyphoonStore && typeof global.FieldTyphoonStore.resolvePageEventId === 'function'
          ? global.FieldTyphoonStore.resolvePageEventId({ allowAll: true })
          : ''
        return {
          pageTitle: options.title,
          tabs,
          activeTab: first ? first.key : '',
          lists: tabs.reduce((map, tab) => {
            map[tab.key] = clone(tab.seed)
            return map
          }, {}),
          typhoons: global.FieldTyphoonStore ? global.FieldTyphoonStore.read() : [],
          form: { typhoonId: initTyphoonId, keyword: '', dateRange: [] },
          query: { typhoonId: initTyphoonId, keyword: '', dateRange: [] },
          selectedKeys: [],
          page: 1,
          pageSize: 10,
          modalVisible: false,
          modalMode: 'create',
          editor: emptyEditor(),
        }
      },
      computed: {
        currentTab() {
          return this.tabs.find((item) => item.key === this.activeTab) || this.tabs[0] || null
        },
        typhoonOptions() {
          const labelOf = (item) => (window.FieldTyphoonStore && FieldTyphoonStore.eventDisplayLabel ? FieldTyphoonStore.eventDisplayLabel(item) : item.name)
          return this.typhoons.map((item) => ({
            label: labelOf(item),
            value: item.id,
          }))
        },
        typhoonFilterOptions() {
          const labelOf = (item) => (window.FieldTyphoonStore && FieldTyphoonStore.eventDisplayLabel ? FieldTyphoonStore.eventDisplayLabel(item) : item.name)
          return [{ label: '全部场次', value: '' }].concat(
            this.typhoons.map((item) => ({ label: labelOf(item), value: item.id }))
          )
        },
        list() {
          return this.currentTab ? this.lists[this.currentTab.key] || [] : []
        },
        filtered() {
          const keyword = String(this.query.keyword || '').trim()
          const range = this.query.dateRange || []
          const start = range[0] || ''
          const end = range[1] || ''
          return this.list.filter((row) => {
            if (this.query.typhoonId && row.typhoonId !== this.query.typhoonId) return false
            if (keyword && !String(row.content || '').includes(keyword)) return false
            if (start && String(row.effectiveTime || '') < start) return false
            if (end && String(row.effectiveTime || '').slice(0, 10) > end) return false
            return true
          })
        },
        pagedRows() {
          const start = (this.page - 1) * this.pageSize
          return this.filtered.slice(start, start + this.pageSize).map((row, index) => ({
            ...row,
            index: start + index + 1,
          }))
        },
        rangeText() {
          if (!this.filtered.length) return '当前显示 0 条 / 共 0 条'
          const start = (this.page - 1) * this.pageSize + 1
          const end = Math.min(start + this.pageSize - 1, this.filtered.length)
          return '当前显示 ' + start + ' - ' + end + ' 条 / 共 ' + this.filtered.length + ' 条'
        },
        modalTitle() {
          if (!this.currentTab) return '新增'
          if (this.modalMode === 'edit') return '修改' + this.currentTab.modalTitle
          if (this.modalMode === 'copy') return '复制' + this.currentTab.modalTitle
          return '新增' + this.currentTab.modalTitle
        },
        columns() {
          return [
            { title: '序号', dataIndex: 'index', width: 70 },
            { title: '洪水场次', dataIndex: 'typhoon', width: 140, slotName: 'typhoon' },
            { title: '内容', dataIndex: 'content', minWidth: 280, ellipsis: true, tooltip: true },
            { title: '生效时间', dataIndex: 'effectiveTime', width: 150, slotName: 'effectiveTime' },
            { title: '创建时间', dataIndex: 'createdAt', width: 180 },
            { title: '操作', dataIndex: 'operations', width: 180, fixed: 'right', slotName: 'operations' },
          ]
        },
      },
      methods: {
        typhoonName(row) {
          const hit = this.typhoons.find((item) => item.id === row.typhoonId)
          return hit ? hit.name : row.typhoon || '—'
        },
        formatEffective,
        onTabChange(key) {
          this.activeTab = key
          this.selectedKeys = []
          this.page = 1
          const ctxId = global.FieldTyphoonStore && typeof global.FieldTyphoonStore.getActiveEventId === 'function'
            ? global.FieldTyphoonStore.getActiveEventId({ allowAll: true })
            : ''
          this.form = { typhoonId: ctxId, keyword: '', dateRange: [] }
          this.query = { typhoonId: ctxId, keyword: '', dateRange: [] }
        },
        onFilterTyphoonChange(val) {
          const nextId = val || ''
          this.form.typhoonId = nextId
          this.query = { ...this.query, typhoonId: nextId }
          this.page = 1
          this.selectedKeys = []
          if (global.FieldTyphoonStore && typeof global.FieldTyphoonStore.setActiveEventId === 'function') {
            global.FieldTyphoonStore.setActiveEventId(nextId)
          }
        },
        search() {
          const nextId = this.form.typhoonId || ''
          this.query = {
            typhoonId: nextId,
            keyword: this.form.keyword,
            dateRange: (this.form.dateRange || []).slice(),
          }
          if (global.FieldTyphoonStore && typeof global.FieldTyphoonStore.setActiveEventId === 'function') {
            global.FieldTyphoonStore.setActiveEventId(nextId)
          }
          this.page = 1
          this.selectedKeys = []
        },
        reset() {
          this.form = { typhoonId: '', keyword: '', dateRange: [] }
          this.query = { typhoonId: '', keyword: '', dateRange: [] }
          if (global.FieldTyphoonStore && typeof global.FieldTyphoonStore.setActiveEventId === 'function') {
            global.FieldTyphoonStore.setActiveEventId('')
          }
          this.page = 1
          this.selectedKeys = []
        },
        refresh() {
          if (!this.currentTab) return
          this.lists[this.currentTab.key] = clone(this.currentTab.seed)
          this.typhoons = global.FieldTyphoonStore ? global.FieldTyphoonStore.read() : []
          this.selectedKeys = []
          this.page = 1
          ArcoVue.Message.success('已刷新')
        },
        onPageSizeChange(size) {
          this.pageSize = size
          this.page = 1
        },
        defaultTyphoonId() {
          if (global.FieldTyphoonStore && typeof global.FieldTyphoonStore.getActiveEventId === 'function') {
            const active = global.FieldTyphoonStore.getActiveEventId({ allowAll: false })
            if (active) return active
          }
          const prefer = this.typhoons.find((item) => item.id === 'ty-1') || this.typhoons[0]
          return prefer ? prefer.id : undefined
        },
        openCreate() {
          if (!this.currentTab) return
          this.modalMode = 'create'
          this.editor = emptyEditor({
            typhoonId: this.defaultTyphoonId(),
            content: this.currentTab.contentTemplate,
            effectiveTime: '',
          })
          this.modalVisible = true
        },
        openEdit(row) {
          this.modalMode = 'edit'
          this.editor = {
            id: row.id,
            typhoonId: row.typhoonId,
            content: row.content,
            effectiveTime: row.effectiveTime,
          }
          this.modalVisible = true
        },
        openCopy(row) {
          this.modalMode = 'copy'
          this.editor = {
            id: '',
            typhoonId: row.typhoonId,
            content: row.content,
            effectiveTime: row.effectiveTime,
          }
          this.modalVisible = true
        },
        openBatchEdit() {
          if (this.selectedKeys.length !== 1) {
            ArcoVue.Message.warning('请先勾选一条记录再修改')
            return
          }
          const row = this.list.find((item) => item.id === this.selectedKeys[0])
          if (!row) {
            ArcoVue.Message.warning('未找到选中记录')
            return
          }
          this.openEdit(row)
        },
        removeRows(ids) {
          if (!ids.length || !this.currentTab) return
          ArcoVue.Modal.confirm({
            title: '删除确认',
            content: '确定删除选中的 ' + ids.length + ' 条记录？',
            okText: '删除',
            cancelText: '取消',
            okButtonProps: { status: 'danger' },
            onOk: () => {
              const key = this.currentTab.key
              this.lists[key] = this.lists[key].filter((item) => ids.indexOf(item.id) < 0)
              this.selectedKeys = []
              ArcoVue.Message.success('已删除')
            },
          })
        },
        removeOne(row) {
          this.removeRows([row.id])
        },
        removeSelected() {
          if (!this.selectedKeys.length) {
            ArcoVue.Message.warning('请先勾选要删除的记录')
            return
          }
          this.removeRows(this.selectedKeys.slice())
        },
        saveRow() {
          const form = this.editor
          if (!this.currentTab) return
          if (!form.typhoonId) {
            ArcoVue.Message.warning('请选择洪水场次')
            return
          }
          if (!String(form.content || '').trim()) {
            ArcoVue.Message.warning('请填写内容')
            return
          }
          if (!form.effectiveTime) {
            ArcoVue.Message.warning('请选择生效时间')
            return
          }
          const typhoon = this.typhoons.find((item) => item.id === form.typhoonId)
          const key = this.currentTab.key
          if (this.modalMode === 'edit' && form.id) {
            const target = this.lists[key].find((item) => item.id === form.id)
            if (!target) {
              ArcoVue.Message.error('记录不存在')
              return
            }
            target.typhoonId = form.typhoonId
            target.typhoon = typhoon ? typhoon.name : ''
            target.content = String(form.content).trim()
            target.effectiveTime = form.effectiveTime
            ArcoVue.Message.success('已保存修改')
          } else {
            this.lists[key].unshift({
              id: key + '-' + Date.now(),
              typhoonId: form.typhoonId,
              typhoon: typhoon ? typhoon.name : '',
              content: String(form.content).trim(),
              effectiveTime: form.effectiveTime,
              createdAt: stampFull(),
            })
            ArcoVue.Message.success(this.modalMode === 'copy' ? '已复制新增' : '已新增')
            this.page = 1
          }
          this.modalVisible = false
          this.selectedKeys = []
        },
      },
      template: `
        <div class="fw-page fw-defense-ledger">
          <a-card v-if="tabs.length > 1" class="general-card pro-page-card fw-defense-tabs-card">
            <a-tabs :active-key="activeTab" type="rounded" @change="onTabChange">
              <a-tab-pane v-for="tab in tabs" :key="tab.key" :title="tab.title" />
            </a-tabs>
          </a-card>

          <a-alert v-if="currentTab" class="fw-defense-alert" type="info" show-icon>
            <template #title>{{ currentTab.alertTitle }}</template>
            <div class="fw-defense-alert-text">{{ currentTab.alertText }}</div>
          </a-alert>

          <a-card class="general-card pro-page-card">
            <a-row class="pro-search-panel pro-search-panel--single">
              <a-col :flex="isNarrow ? '100%' : 1">
                <a-form
                  class="pro-search-form is-collapsed"
                  :model="form"
                  :layout="isNarrow ? 'vertical' : 'horizontal'"
                  :label-col-props="isNarrow ? undefined : { flex: '6em' }"
                  :wrapper-col-props="isNarrow ? undefined : { flex: 1 }"
                  label-align="left"
                >
                  <a-row :gutter="16">
                    <a-col :xs="24" :sm="12" :md="8">
                      <a-form-item field="typhoonId" label="洪水场次">
                        <a-select
                          v-model="form.typhoonId"
                          :options="typhoonFilterOptions"
                          placeholder="全部场次"
                          allow-clear
                          allow-search
                          @change="onFilterTyphoonChange"
                        />
                      </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="12" :md="8">
                      <a-form-item field="keyword" label="内容">
                        <a-input
                          v-model="form.keyword"
                          placeholder="请输入内容关键字"
                          allow-clear
                          @press-enter="search"
                        />
                      </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="12" :md="8">
                      <a-form-item field="dateRange" label="生效日期">
                        <a-range-picker
                          v-model="form.dateRange"
                          style="width: 100%"
                          value-format="YYYY-MM-DD"
                        />
                      </a-form-item>
                    </a-col>
                  </a-row>
                </a-form>
              </a-col>
              <a-col :flex="isNarrow ? '100%' : 'none'" class="pro-search-actions is-collapsed" :class="{ 'is-mobile': isNarrow }">
                <a-button type="primary" @click="search"><template #icon><icon-search /></template>查询</a-button>
                <a-button @click="reset">重置</a-button>
              </a-col>
            </a-row>
          </a-card>

          <a-card class="general-card pro-page-card">
            <div class="pro-toolbar">
              <h2 class="pro-menu-title">{{ currentTab ? currentTab.listTitle : pageTitle }}</h2>
              <div class="pro-toolbar-right">
                <a-button type="primary" @click="openCreate"><template #icon><icon-plus /></template>新增</a-button>
                <a-button status="success" @click="openBatchEdit"><template #icon><icon-edit /></template>修改</a-button>
                <a-button status="danger" @click="removeSelected"><template #icon><icon-delete /></template>删除</a-button>
                <a-button @click="refresh"><template #icon><icon-refresh /></template>刷新</a-button>
              </div>
            </div>

            <a-table
              v-model:selected-keys="selectedKeys"
              row-key="id"
              :columns="columns"
              :data="pagedRows"
              :pagination="false"
              :bordered="false"
              :scroll="{ x: isNarrow ? 860 : 1100 }"
              :row-selection="{ type: 'checkbox', showCheckedAll: true }"
            >
              <template #typhoon="{ record }">{{ typhoonName(record) }}</template>
              <template #effectiveTime="{ record }">{{ formatEffective(record.effectiveTime) }}</template>
              <template #operations="{ record }">
                <div class="pro-table-ops">
                  <a-button type="text" size="mini" class="fw-btn-edit" @click="openEdit(record)">
                    <template #icon><icon-edit /></template>修改
                  </a-button>
                  <a-button type="text" size="mini" @click="openCopy(record)">
                    <template #icon><icon-copy /></template>复制
                  </a-button>
                  <a-button type="text" size="mini" status="danger" @click="removeOne(record)">
                    <template #icon><icon-delete /></template>删除
                  </a-button>
                </div>
              </template>
            </a-table>

            <div class="fw-list-footer">
              <span class="fw-list-total">{{ rangeText }}</span>
              <a-pagination
                v-model:current="page"
                :total="filtered.length"
                :page-size="pageSize"
                show-page-size
                :page-size-options="[10, 20, 50]"
                @page-size-change="onPageSizeChange"
              />
            </div>
          </a-card>

          <a-modal
            v-model:visible="modalVisible"
            :title="modalTitle"
            :width="isNarrow ? '96%' : 640"
            unmount-on-close
            :mask-closable="false"
          >
            <a-form
              :model="editor"
              :layout="isNarrow ? 'vertical' : 'horizontal'"
              :label-col-props="isNarrow ? undefined : { flex: '6em' }"
              :wrapper-col-props="isNarrow ? undefined : { flex: 1 }"
              label-align="right"
            >
              <a-form-item field="typhoonId" label="洪水场次">
                <a-select
                  v-model="editor.typhoonId"
                  :options="typhoonOptions"
                  placeholder="请选择洪水场次"
                  allow-search
                />
              </a-form-item>
              <a-form-item field="content" label="内容" required>
                <a-textarea
                  v-model="editor.content"
                  :auto-size="{ minRows: 6, maxRows: 12 }"
                  placeholder="请输入内容"
                />
              </a-form-item>
              <a-form-item field="effectiveTime" label="生效时间">
                <a-date-picker
                  v-model="editor.effectiveTime"
                  show-time
                  format="YYYY-MM-DD HH时"
                  value-format="YYYY-MM-DD HH:mm"
                  placeholder="请选择日期"
                  style="width: 100%"
                />
              </a-form-item>
            </a-form>
            <template #footer>
              <a-button @click="modalVisible = false">取消</a-button>
              <a-button type="primary" @click="saveRow">确定</a-button>
            </template>
          </a-modal>
        </div>
      `,
    }

    global.mountProPage({
      pageKey: options.pageKey,
      title: options.title,
      pageComponent: Page,
      breadcrumb: true,
    })
  }

  global.FieldDefenseLedger = {
    mount: mountDefenseLedger,
    formatEffective,
    stampFull,
  }
})(window)
