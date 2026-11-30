(function () {
  const catalog = window.EmergencyObjectStore
  const ORDER = catalog.ORDER
  const TYPES = catalog.TYPES

  function readType() {
    const value = new URLSearchParams(window.location.search).get('type')
    return TYPES[value] ? value : 'warehouse'
  }

  function emptyQuery() {
    return { name: '', town: '', basin: '', manager: '', code: '', region: '' }
  }

  const EmergencyObjectsPage = {
    name: 'EmergencyObjectsPage',
    components: { AdministrativeSelect: window.SpatialArchive.AdministrativeSelect },
    data() {
      const typeKey = readType()
      return {
        typeKey,
        order: ORDER,
        types: TYPES,
        isMobile: window.innerWidth <= 768,
        searchExpanded: false,
        store: catalog.load(),
        form: emptyQuery(),
        applied: emptyQuery(),
        data: [],
        loading: false,
        pagination: { current: 1, pageSize: 20, total: 0 },
        drawerVisible: false,
        drawerMode: 'create',
        editor: catalog.emptyRecord(typeKey),
        saving: false,
      }
    },
    computed: {
      config() {
        return this.types[this.typeKey]
      },
      queryFields() {
        if (this.typeKey === 'warehouse') {
          return [
            { key: 'name', label: '仓库名称', placeholder: '物资仓库名称' },
            { key: 'town', label: '行政区划', placeholder: '请选择行政区划', source: 'adminTown' },
            { key: 'basin', label: '所在河区', placeholder: '请选择河区', source: 'riverZone' },
          ]
        }
        if (this.typeKey === 'shelter') {
          return [
            { key: 'name', label: '避灾点名称', placeholder: '避灾点名称' },
            { key: 'town', label: '行政区划', placeholder: '请选择行政区划', source: 'adminTown' },
            { key: 'manager', label: '管理人员', placeholder: '管理人员' },
          ]
        }
        if (this.typeKey === 'flood') {
          return [
            { key: 'name', label: '易涝点名称', placeholder: '易涝点名称' },
            { key: 'town', label: '行政区划', placeholder: '请选择行政区划', source: 'adminTown' },
            { key: 'basin', label: '所在河区', placeholder: '请选择河区', source: 'riverZone' },
            { key: 'level', label: '风险等级', placeholder: '请选择风险等级', options: ['高', '中', '低'] },
          ]
        }
        return [
          { key: 'name', label: this.config.nameLabel, placeholder: this.config.nameLabel },
          { key: 'code', label: '编码', placeholder: '编码' },
          { key: 'region', label: '行政区划', placeholder: '请选择行政区划', source: 'admin' },
        ]
      },
      columns() {
        const fields = this.config.fields.map((field) => ({
          title: field.label,
          dataIndex: field.key,
          minWidth: field.key === 'name' ? 220 : 120,
          ellipsis: true,
          tooltip: true,
          slotName: 'cell',
        }))
        fields.push({ title: '操作', dataIndex: 'ops', width: 140, fixed: 'right', slotName: 'ops' })
        return fields
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 560
      },
      drawerTitle() {
        return (this.drawerMode === 'create' ? '新增' : '编辑') + this.config.label
      },
      hasAdvancedFilters() {
        return this.queryFields.slice(1).some((field) => !!this.form[field.key])
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
      this.fetchData(1, this.pagination.pageSize)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      typeIcon(type) {
        return window.EmergencyObjectStore.iconSvg(type)
      },
      spatialOptions(source) {
        const entity = source === 'township' ? 'township' : 'riverZone'
        return window.SpatialArchive.options(entity).map((item) => ({ label: item.label, value: item.value }))
      },
      spatialText(source, value) {
        if (value === undefined || value === null || value === '') return '—'
        const archive = window.SpatialArchive
        if (source === 'admin' || source === 'adminTown') {
          const row = archive.administrativeRegions().find((item) => item.code === value || item.key === value || item.name === value)
          if (!row) return value
          if (source === 'adminTown' && row.parentAdmin) return row.parentAdmin + ' / ' + row.name
          return row.name
        }
        const entity = source === 'township' ? 'township' : 'riverZone'
        const named = archive.nameOf(entity, value)
        if (named && named !== '—') return named
        return value
      },
      sameSpatial(source, rowValue, queryValue) {
        if (!queryValue) return true
        if (rowValue === queryValue) return true
        return this.spatialText(source, rowValue) === this.spatialText(source, queryValue)
      },
      bindSpatial(record) {
        const next = JSON.parse(JSON.stringify(record))
        const archive = window.SpatialArchive
        this.config.fields.forEach((field) => {
          if (!field.source || !next[field.key]) return
          if (field.source === 'admin' || field.source === 'adminTown') {
            const row = archive.administrativeRegions().find((item) => item.code === next[field.key] || item.key === next[field.key] || item.name === next[field.key])
            if (row) next[field.key] = field.source === 'admin' ? row.code : row.key
            return
          }
          const list = field.source === 'township' ? archive.data.townships : archive.data.riverZones
          const hit = list.find((item) => item.key === next[field.key] || item.name === next[field.key])
          if (hit) next[field.key] = hit.key
        })
        return next
      },
      rows() {
        const list = this.store[this.typeKey] || []
        const query = this.applied
        return list.filter((row) => this.queryFields.every((field) => {
          const text = String(query[field.key] || '').trim()
          if (!text) return true
          if (field.source) return this.sameSpatial(field.source, row[field.key], text)
          return String(row[field.key] || '').indexOf(text) !== -1
        }))
      },
      fetchData(page, pageSize) {
        this.loading = true
        const list = this.rows()
        const size = pageSize || this.pagination.pageSize
        const maxPage = Math.max(1, Math.ceil(list.length / size) || 1)
        const current = Math.min(page, maxPage)
        const start = (current - 1) * size
        this.data = list.slice(start, start + size)
        this.pagination = { current, pageSize: size, total: list.length }
        this.loading = false
      },
      onSearch() {
        this.applied = { ...this.form }
        this.fetchData(1, this.pagination.pageSize)
      },
      onReset() {
        this.form = emptyQuery()
        this.applied = emptyQuery()
        this.fetchData(1, this.pagination.pageSize)
      },
      toggleSearchExpand() {
        this.searchExpanded = !this.searchExpanded
      },
      switchType(key) {
        if (!this.types[key] || key === this.typeKey) return
        this.typeKey = key
        const url = new URL(window.location.href)
        url.searchParams.set('type', key)
        window.history.replaceState(null, '', url)
        this.searchExpanded = false
        this.onReset()
      },
      onPageChange(page) {
        this.fetchData(page, this.pagination.pageSize)
      },
      onPageSizeChange(pageSize) {
        this.fetchData(1, pageSize)
      },
      cellText(record, column) {
        const field = this.config.fields.find((item) => item.key === column.dataIndex)
        if (field && field.source) return this.spatialText(field.source, record[field.key])
        const value = record[column.dataIndex]
        return value === undefined || value === null || value === '' ? '—' : value
      },
      persist() {
        catalog.save(this.store)
      },
      nextId() {
        const list = this.store[this.typeKey] || []
        const numbers = list.map((row) => Number(String(row.code || '').replace(/\D/g, ''))).filter((value) => value > 0)
        return String((numbers.length ? Math.max.apply(null, numbers) : 10250000) + 1)
      },
      openCreate() {
        this.editor = this.bindSpatial(catalog.emptyRecord(this.typeKey))
        if (this.config.fields.some((field) => field.key === 'code')) this.editor.code = this.nextId()
        if (this.typeKey === 'warehouse') this.editor.city = '余姚市'
        this.editor.id = 'new-' + Date.now()
        this.drawerMode = 'create'
        this.drawerVisible = true
      },
      openEdit(record) {
        this.editor = this.bindSpatial(record)
        this.drawerMode = 'edit'
        this.drawerVisible = true
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      onSave() {
        const missing = this.config.fields.find((field) => field.required && !String(this.editor[field.key] || '').trim())
        if (missing) {
          ArcoVue.Message.warning('请填写' + missing.label)
          return
        }
        const list = this.store[this.typeKey]
        const next = JSON.parse(JSON.stringify(this.editor))
        const index = list.findIndex((row) => row.id === next.id)
        if (index >= 0) list.splice(index, 1, next)
        else list.unshift(next)
        this.persist()
        this.drawerVisible = false
        this.fetchData(this.drawerMode === 'create' ? 1 : this.pagination.current, this.pagination.pageSize)
        ArcoVue.Message.success('已保存')
      },
      removeRow(record) {
        ArcoVue.Modal.confirm({
          title: '删除' + this.config.label,
          content: '确定删除「' + (record.name || '未命名') + '」？',
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.store[this.typeKey] = (this.store[this.typeKey] || []).filter((row) => row.id !== record.id)
            this.persist()
            this.fetchData(this.pagination.current, this.pagination.pageSize)
            ArcoVue.Message.success('已删除')
          },
        })
      },
    },
    template: `
      <div class="list-search-table-page eo-page">
        <a-card class="general-card eo-tabs-card">
          <a-tabs :active-key="typeKey" class="eo-main-tabs" @change="switchType">
            <a-tab-pane v-for="key in order" :key="key">
              <template #title><span class="eo-tab-title"><span class="eo-type-icon" v-html="typeIcon(key)"></span>{{ types[key].label }}</span></template>
            </a-tab-pane>
          </a-tabs>
        </a-card>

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
                  <a-col
                    v-for="(field, index) in queryFields"
                    v-show="index === 0 || searchExpanded"
                    :key="field.key"
                    :xs="24"
                    :sm="isMobile ? 24 : 12"
                    :md="8"
                  >
                    <a-form-item :field="field.key" :label="field.label">
                      <administrative-select v-if="field.source === 'admin'" v-model="form[field.key]" value-mode="code" :placeholder="field.placeholder" />
                      <administrative-select v-else-if="field.source === 'adminTown'" v-model="form[field.key]" value-mode="key" township-only :placeholder="field.placeholder" />
                      <a-select v-else-if="field.options" v-model="form[field.key]" :options="field.options" :placeholder="field.placeholder" allow-clear />
                      <a-select v-else-if="field.source" v-model="form[field.key]" :options="spatialOptions(field.source)" :placeholder="field.placeholder" allow-search allow-clear />
                      <a-input v-else v-model="form[field.key]" :placeholder="field.placeholder" allow-clear @press-enter="onSearch" />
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
              <a-button type="primary" @click="onSearch">
                <template #icon><icon-search /></template>查询
              </a-button>
              <a-button @click="onReset">
                <template #icon><icon-refresh /></template>重置
              </a-button>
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
            <h2 class="pro-menu-title">{{ config.label }}</h2>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="openCreate">
                <template #icon><icon-plus /></template>新增
              </a-button>
            </div>
          </div>
          <a-table
            :columns="columns"
            :data="data"
            :loading="loading"
            :bordered="false"
            :pagination="false"
            :scroll="{ x: 1100 }"
            row-key="id"
          >
            <template #cell="{ record, column }">
              <a-tag v-if="column.dataIndex === 'level' && record.level" :color="record.level === '高' ? 'red' : record.level === '中' ? 'orangered' : 'green'" size="small">{{ record.level }}</a-tag>
              <span v-else-if="column.dataIndex === 'type'" class="eo-type-cell"><span class="eo-type-icon" v-html="typeIcon(typeKey)"></span>{{ cellText(record, column) }}</span>
              <template v-else>{{ cellText(record, column) }}</template>
            </template>
            <template #ops="{ record }">
              <a-space class="pro-table-ops" :size="4">
                <a-button type="text" size="small" @click="openEdit(record)">编辑</a-button>
                <a-button type="text" size="small" status="danger" @click="removeRow(record)">删除</a-button>
              </a-space>
            </template>
          </a-table>
          <div class="pro-table-footer">
            <a-pagination
              v-model:current="pagination.current"
              :total="pagination.total"
              :page-size="pagination.pageSize"
              show-total
              show-page-size
              :page-size-options="[10, 20, 30, 40, 50]"
              @change="onPageChange"
              @page-size-change="onPageSizeChange"
            />
          </div>
        </a-card>

        <a-drawer
          :visible="drawerVisible"
          :width="drawerWidth"
          :title="drawerTitle"
          unmount-on-close
          @cancel="closeDrawer"
        >
          <a-form :model="editor" layout="vertical">
            <a-form-item
              v-for="field in config.fields"
              :key="field.key"
              :label="field.label"
              :required="!!field.required"
            >
              <administrative-select v-if="field.source === 'admin'" v-model="editor[field.key]" value-mode="code" />
              <administrative-select v-else-if="field.source === 'adminTown'" v-model="editor[field.key]" value-mode="key" township-only />
              <a-select v-else-if="field.options" v-model="editor[field.key]" :options="field.options" placeholder="请选择" allow-clear />
              <a-select v-else-if="field.source" v-model="editor[field.key]" :options="spatialOptions(field.source)" placeholder="请选择" allow-search allow-clear />
              <a-input v-else v-model="editor[field.key]" :placeholder="'请输入' + field.label" allow-clear />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="closeDrawer">取消</a-button>
            <a-button type="primary" :loading="saving" @click="onSave">保存</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'emergency/objects',
    title: '应急对象管理',
    breadcrumb: true,
    pageComponent: EmergencyObjectsPage,
  })
})()
