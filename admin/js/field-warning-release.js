;(function () {
  const D = window.FieldWorkData
  const Store = window.FieldWarningStore
  const TyphoonStore = window.FieldTyphoonStore
  const cfg = window.FieldWorkPage || { pageKey: 'field/warning-release', title: '预警发布' }

  const CATEGORY_OPTIONS = [
    { label: '暴雨预警', value: '暴雨预警' },
    { label: '台风预警', value: '台风预警' },
    { label: '洪水预警', value: '洪水预警' },
    { label: '应急响应', value: '应急响应' },
  ]

  const COLOR_LEVELS = [
    { label: '红色预警', value: '红色预警' },
    { label: '橙色预警', value: '橙色预警' },
    { label: '黄色预警', value: '黄色预警' },
    { label: '蓝色预警', value: '蓝色预警' },
  ]

  // 仅「应急响应」类别使用：I~IV 级 + 紧急应急响应
  const RESPONSE_LEVELS = [
    { label: 'I级应急响应', value: 'I级应急响应' },
    { label: 'II级应急响应', value: 'II级应急响应' },
    { label: 'III级应急响应', value: 'III级应急响应' },
    { label: 'IV级应急响应', value: 'IV级应急响应' },
    { label: '紧急应急响应', value: '紧急应急响应' },
  ]

  const STATUS_OPTIONS = [
    { label: '生效中', value: 'active' },
    { label: '已结束', value: 'ended' },
  ]

  function levelsForCategory(category) {
    if (category === '应急响应') return RESPONSE_LEVELS.slice()
    if (category === '暴雨预警' || category === '台风预警' || category === '洪水预警') return COLOR_LEVELS.slice()
    return []
  }

  function emptyEditor() {
    return {
      category: undefined,
      level: undefined,
      startTime: '',
      endTime: '',
      basis: '',
      publisher: '',
      typhoonId: undefined,
      attachment: '',
      fileList: [],
    }
  }

  function typhoonLabel(item) {
    if (!item) return ''
    const store = window.FieldTyphoonStore
    if (store && typeof store.eventDisplayLabel === 'function') return store.eventDisplayLabel(item)
    return item.name || ''
  }

  const WarningReleasePage = {
    name: 'WarningReleasePage',
    mixins: [D.narrowMixin],
    data() {
      return {
        categoryOptions: CATEGORY_OPTIONS,
        statusOptions: STATUS_OPTIONS,
        list: Store.read(),
        typhoons: TyphoonStore ? TyphoonStore.read() : [],
        form: { category: undefined, status: undefined },
        query: { category: undefined, status: undefined },
        page: 1,
        pageSize: 20,
        modalVisible: false,
        editor: emptyEditor(),
      }
    },
    computed: {
      levelOptions() {
        return levelsForCategory(this.editor.category)
      },
      typhoonOptions() {
        return (this.typhoons || []).map((item) => ({
          label: typhoonLabel(item),
          value: item.id,
        }))
      },
      filtered() {
        return this.list.filter((row) => {
          if (this.query.category && row.category !== this.query.category) return false
          if (this.query.status === 'active' && !row.active) return false
          if (this.query.status === 'ended' && row.active) return false
          return true
        })
      },
      pagedRows() {
        const start = (this.page - 1) * this.pageSize
        return this.filtered.slice(start, start + this.pageSize)
      },
      rangeText() {
        return '共 ' + this.filtered.length + ' 条数据'
      },
    },
    methods: {
      search() {
        this.query = { ...this.form }
        this.page = 1
      },
      reset() {
        this.form = { category: undefined, status: undefined }
        this.query = { category: undefined, status: undefined }
        this.page = 1
      },
      onPageSizeChange(size) {
        this.pageSize = size
        this.page = 1
      },
      onCategoryChange() {
        this.editor.level = undefined
      },
      openCreate() {
        this.editor = emptyEditor()
        this.modalVisible = true
      },
      beforeUpload(file) {
        this.editor.attachment = file.name
        this.editor.fileList = [{ uid: String(Date.now()), name: file.name, status: 'done' }]
        ArcoVue.Message.success('已选择附件：' + file.name)
        return false
      },
      removeAttachment() {
        this.editor.attachment = ''
        this.editor.fileList = []
      },
      saveRow() {
        const form = this.editor
        if (!form.category) {
          ArcoVue.Message.warning('请选择预警类别')
          return
        }
        if (!form.level) {
          ArcoVue.Message.warning('请选择预警级别')
          return
        }
        if (form.category === '应急响应' && !String(form.publisher || '').trim()) {
          ArcoVue.Message.warning('应急响应请填写发布单位')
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
        const active = !form.endTime
        const publisher = String(form.publisher || '').trim()
        if (active && form.category === '应急响应') {
          Store.closePublisherActive(this.list, publisher, '', form.startTime)
        }
        const typhoon = (this.typhoons || []).find((item) => item.id === form.typhoonId)
        this.list.unshift({
          id: 'wr-' + Date.now(),
          category: form.category,
          publisher: publisher,
          level: form.level,
          active: active,
          startTime: form.startTime,
          endTime: form.endTime || '',
          basis: String(form.basis || '').trim(),
          text: '',
          action: '',
          typhoonId: form.typhoonId || '',
          typhoonName: typhoon ? typhoonLabel(typhoon) : '',
          attachment: form.attachment || '',
        })
        Store.write(this.list)
        this.modalVisible = false
        this.page = 1
        ArcoVue.Message.success('已新增预警发布')
      },
      onToggleActive(row, value) {
        if (value && row.category === '应急响应') {
          Store.closePublisherActive(this.list, row.publisher || '', row.id, D.nowStamp() + ':00')
        }
        row.active = value
        if (!value && !row.endTime) {
          row.endTime = D.nowStamp() + ':00'
        }
        if (value) {
          row.endTime = ''
        }
        Store.write(this.list)
        ArcoVue.Message.success(value ? '已设为生效中' : '已结束')
      },
      viewAttachment(row) {
        if (!row.attachment) return
        ArcoVue.Message.info('查看附件：' + row.attachment)
      },
      viewEmergencyResponse(row) {
        if (!row) return
        const groupKey = Store && typeof Store.responseGroupOf === 'function' ? Store.responseGroupOf(row) : ''
        const url = groupKey
          ? `./field-emergency-response.html?group=${encodeURIComponent(groupKey)}`
          : './field-emergency-response.html'
        location.href = url
      },
      removeRow(row) {
        ArcoVue.Modal.confirm({
          title: '删除确认',
          content: '确定删除该条预警发布记录？',
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.list = this.list.filter((item) => item.id !== row.id)
            Store.write(this.list)
            ArcoVue.Message.success('已删除')
          },
        })
      },
    },
    template: `
      <div class="fw-page fw-warning-release">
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
                  <a-col :xs="24" :sm="12" :md="10">
                    <a-form-item field="category" label="预警类别">
                      <a-select
                        v-model="form.category"
                        :options="categoryOptions"
                        placeholder="请选择"
                        allow-clear
                      />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="10">
                    <a-form-item field="status" label="状态">
                      <a-select
                        v-model="form.status"
                        :options="statusOptions"
                        placeholder="请选择"
                        allow-clear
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
            <h2 class="pro-menu-title">预警发布</h2>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="openCreate"><template #icon><icon-plus /></template>新增</a-button>
            </div>
          </div>

          <a-table
            :columns="[
              { title: '预警类别', dataIndex: 'category', width: 110 },
              { title: '发布单位', dataIndex: 'publisher', width: 130, slotName: 'publisher' },
              { title: '级别', dataIndex: 'level', minWidth: 130 },
              { title: '状态', dataIndex: 'active', width: 90, slotName: 'active' },
              { title: '启动调整依据', dataIndex: 'basis', minWidth: 180, ellipsis: true, tooltip: true, slotName: 'basis' },
              { title: '关联场次', dataIndex: 'typhoonName', width: 140, slotName: 'typhoon' },
              { title: '开始时间', dataIndex: 'startTime', width: 170 },
              { title: '结束时间', dataIndex: 'endTime', width: 170, slotName: 'endTime' },
              { title: '附件', dataIndex: 'attachment', width: 80, slotName: 'attachment' },
              { title: '操作', dataIndex: 'operations', width: 120, fixed: 'right', slotName: 'operations' }
            ]"
            :data="pagedRows"
            :pagination="false"
            :bordered="false"
            :scroll="{ x: isNarrow ? 900 : 1280 }"
            row-key="id"
          >
            <template #active="{ record }">
              <a-switch
                :model-value="record.active"
                size="small"
                @change="(value) => onToggleActive(record, value)"
              />
            </template>
            <template #publisher="{ record }">{{ record.publisher || '—' }}</template>
            <template #basis="{ record }">{{ record.basis || '—' }}</template>
            <template #typhoon="{ record }">{{ record.typhoonName || '—' }}</template>
            <template #endTime="{ record }">{{ record.endTime || '' }}</template>
            <template #attachment="{ record }">
              <a-button
                v-if="record.attachment"
                type="text"
                size="mini"
                class="fw-btn-edit"
                @click="viewAttachment(record)"
              >查看</a-button>
              <span v-else class="fw-muted">无</span>
            </template>
            <template #operations="{ record }">
              <div class="pro-table-ops">
                <a-button v-if="record.category === '应急响应'" type="text" size="mini" @click="viewEmergencyResponse(record)">查看</a-button>
                <a-button type="text" size="mini" status="danger" @click="removeRow(record)">删除</a-button>
              </div>
            </template>
          </a-table>

          <div class="fw-list-footer">
            <span class="fw-list-total">{{ rangeText }}</span>
            <a-pagination
              v-model:current="page"
              :total="filtered.length"
              :page-size="pageSize"
              show-total
              show-page-size
              show-jumper
              :page-size-options="[10, 20, 50]"
              @page-size-change="onPageSizeChange"
            />
          </div>
        </a-card>

        <a-modal
          v-model:visible="modalVisible"
          title="新增"
          :width="isNarrow ? '96%' : 560"
          unmount-on-close
          :mask-closable="false"
        >
          <a-form
            :model="editor"
            :layout="isNarrow ? 'vertical' : 'horizontal'"
            :label-col-props="isNarrow ? undefined : { flex: '8em' }"
            :wrapper-col-props="isNarrow ? undefined : { flex: 1 }"
            label-align="right"
          >
            <a-form-item field="publisher" label="发布单位" :required="editor.category === '应急响应'">
              <a-input v-model="editor.publisher" placeholder="如：余姚市水利局" allow-clear />
            </a-form-item>
            <a-form-item field="category" label="预警类别" required>
              <a-select
                v-model="editor.category"
                :options="categoryOptions"
                placeholder="请选择"
                @change="onCategoryChange"
              />
            </a-form-item>
            <a-form-item field="level" label="预警级别" required>
              <a-select
                v-model="editor.level"
                :options="levelOptions"
                :disabled="!editor.category"
                placeholder="请选择"
              />
            </a-form-item>
            <a-form-item field="basis" label="启动调整依据">
              <a-textarea
                v-model="editor.basis"
                :auto-size="{ minRows: 2, maxRows: 4 }"
                placeholder="如：姚江上游控制断面超警，气象预报仍有强降雨"
                allow-clear
              />
            </a-form-item>
            <a-form-item field="typhoonId" label="关联洪水场次">
              <a-select
                v-model="editor.typhoonId"
                :options="typhoonOptions"
                placeholder="可选，关联洪水场次"
                allow-clear
                allow-search
              />
            </a-form-item>
            <a-form-item field="startTime" label="开始时间">
              <a-date-picker
                v-model="editor.startTime"
                show-time
                format="YYYY-MM-DD HH:mm:ss"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="请选择"
                style="width: 100%"
              />
            </a-form-item>
            <a-form-item field="endTime" label="结束时间">
              <a-date-picker
                v-model="editor.endTime"
                show-time
                format="YYYY-MM-DD HH:mm:ss"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="请选择"
                style="width: 100%"
                allow-clear
              />
            </a-form-item>
            <a-form-item field="attachment" label="上传附件">
              <a-upload
                :file-list="editor.fileList"
                :auto-upload="false"
                :limit="1"
                @before-upload="beforeUpload"
                @remove="removeAttachment"
              >
                <template #upload-button>
                  <a-button type="primary"><template #icon><icon-upload /></template>上传附件</a-button>
                </template>
              </a-upload>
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

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: WarningReleasePage,
    breadcrumb: true,
  })
})()
