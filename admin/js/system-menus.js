;(function () {
  const ArcoVue = window.ArcoVue
  const Store = window.PortalSystemStore
  const PAGE_KEY = 'system/menus'
  // 菜单只属于本应用，数据整包存取于 PortalSystemStore
  const APP_KEY = 'business'

  // 应用名与面包屑首级、顶栏系统切换同源
  const systemKey = window.ArcoProRoutes.getSystemOfPageKey(PAGE_KEY)
  const APP_NAME = ((window.ArcoProSystems || []).find((item) => item.key === systemKey) || {}).name || '防洪调度业务平台'

  const t = {
    title: '菜单管理',
    listTitle: '菜单',
    countUnit: '个',
    emptyTree: '暂无菜单',
    emptyDetail: '请选择左侧菜单查看信息',
    refresh: '刷新',
    refreshOk: '已刷新',
    edit: '编辑',
    enable: '启用',
    disable: '停用',
    save: '保存',
    cancel: '取消',
    statusEnabled: '启用',
    statusDisabled: '停用',
    typeDir: '目录',
    typeEntry: '页面',
    addDir: '新增目录',
    addEntry: '新增页面',
    // 菜单信息
    sectionInfo: '菜单信息',
    fieldName: '菜单名称',
    fieldType: '菜单类型',
    fieldParent: '上级菜单',
    fieldRoute: '路由',
    fieldModule: '统计模块',
    fieldSort: '排序',
    fieldStatus: '状态',
    fieldCode: '菜单编码',
    // 抽屉
    dirCreateTitle: '新增目录',
    entryCreateTitle: '新增页面',
    menuEditTitle: '编辑菜单',
    phName: '如 调度值班台',
    phParent: '请选择上级目录',
    phRoute: '如 dashboard.html',
    phModule: '请选择统计模块',
    nameRequired: '请输入菜单名称',
    parentInvalid: '上级菜单必须是目录',
    routeRequired: '页面必须填写路由',
    nameDuplicated: '同一上级下菜单名称不能重复',
    createOk: '新增成功',
    saveOk: '保存成功',
    enableOk: '已启用',
    disableOk: '已停用',
    enableConfirm: '启用后该菜单在本应用中恢复可用。确认启用？',
    disableConfirm: '停用后该菜单在本应用中不再开放。确认停用？',
  }

  const TYPE_MAP = {
    dir: { label: t.typeDir, color: 'orange' },
    entry: { label: t.typeEntry, color: 'arcoblue' },
  }

  function emptyEditor() {
    return { id: '', parentId: '', name: '', type: 'dir', route: '', moduleCode: '', sort: 1, enabled: true }
  }

  function openConfirm(options) {
    return ArcoVue.Modal.confirm({
      simple: true,
      titleAlign: 'start',
      modalClass: 'pro-confirm-modal',
      width: 380,
      ...options,
    })
  }

  const SystemMenusPage = {
    name: 'SystemMenusPage',
    data() {
      return {
        t,
        appName: APP_NAME,
        typeMap: TYPE_MAP,
        loading: false,
        // 本地响应式副本，改动后整包保存
        mgmt: { modules: [], menus: [] },
        selectedKeys: [],
        expandedKeys: [],
        drawerVisible: false,
        // dir=新增目录 entry=新增页面 edit=编辑
        drawerMode: 'edit',
        saving: false,
        editor: emptyEditor(),
        editorRules: {
          name: [{ required: true, message: t.nameRequired }],
        },
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
      }
    },
    computed: {
      menus() {
        return this.mgmt.menus || []
      },
      treeData() {
        return Store.menuTree(this.menus)
      },
      selectedMenu() {
        const key = this.selectedKeys[0]
        return this.menus.find((menu) => menu.id === key) || null
      },
      selectedDir() {
        const menu = this.selectedMenu
        return menu && menu.type === 'dir' ? menu : null
      },
      parentName() {
        const menu = this.selectedMenu
        if (!menu || !menu.parentId) return ''
        const parent = this.menus.find((item) => item.id === menu.parentId)
        return parent ? parent.name : ''
      },
      // 上级只能选目录
      dirOptions() {
        return this.menus.filter((menu) => menu.type === 'dir').map((menu) => ({ key: menu.id, title: menu.name }))
      },
      moduleOptions() {
        const list = (this.mgmt.modules || []).filter((item) => item.enabled !== false)
        // 菜单仍在用的非启用模块补回选项，避免回显成编码
        const current = this.editor.moduleCode
        if (current && !list.some((item) => item.code === current)) {
          const hit = Store.findModule(this.mgmt.modules, current)
          if (hit) list.unshift(hit)
        }
        return list.map((item) => ({ label: item.name + '（' + item.code + '）', value: item.code }))
      },
      isEditing() {
        return this.editor.id !== ''
      },
      drawerTitle() {
        if (this.drawerMode === 'dir') return t.dirCreateTitle
        if (this.drawerMode === 'entry') return t.entryCreateTitle
        return t.menuEditTitle
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 480
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
      this.fetchList()
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      fetchList() {
        this.loading = true
        setTimeout(() => {
          const mgmt = Store.loadMgmt(APP_KEY)
          this.mgmt = mgmt
          const current = this.menus.find((menu) => menu.id === this.selectedKeys[0]) || this.menus[0] || null
          this.selectedKeys = current ? [current.id] : []
          this.expandedKeys = this.menus.filter((menu) => menu.type === 'dir').map((menu) => menu.id)
          this.loading = false
        }, 180)
      },
      // 任何改动后整包保存
      persist() {
        Store.saveMgmt(APP_KEY, this.mgmt)
      },
      moduleName(code) {
        const module = Store.findModule(this.mgmt.modules, code)
        return module ? module.name : ''
      },
      onSelect(keys) {
        this.selectedKeys = keys.slice()
      },
      onRefresh() {
        this.fetchList()
        ArcoVue.Message.success(t.refreshOk)
      },
      nextSort(parentId) {
        return this.menus.filter((menu) => (menu.parentId || '') === (parentId || '')).length + 1
      },
      openDrawer(mode, menu) {
        this.drawerMode = mode
        const ed = emptyEditor()
        if (mode === 'edit' && menu) {
          ed.id = menu.id
          ed.parentId = menu.parentId || ''
          ed.name = menu.name
          ed.type = menu.type
          ed.route = menu.route || ''
          ed.moduleCode = menu.moduleCode || ''
          ed.sort = menu.sort
          ed.enabled = menu.enabled
        } else if (mode === 'entry') {
          ed.type = 'entry'
          ed.parentId = this.selectedDir ? this.selectedDir.id : ''
          ed.sort = this.nextSort(ed.parentId)
        } else {
          ed.sort = this.nextSort('')
        }
        this.editor = ed
        this.drawerVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.menuFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openCreateDir() {
        this.openDrawer('dir')
      },
      openCreateEntry() {
        if (!this.selectedDir) return
        this.openDrawer('entry')
      },
      openEdit(menu) {
        this.openDrawer('edit', menu)
      },
      closeEditor() {
        this.drawerVisible = false
        this.saving = false
      },
      submitEditor() {
        const formRef = this.$refs.menuFormRef
        const run = () => {
          const ed = this.editor
          const name = String(ed.name || '').trim()
          const parentId = ed.type === 'dir' ? '' : ed.parentId || ''
          const route = String(ed.route || '').trim()
          if (ed.type === 'entry' && !route) {
            ArcoVue.Message.error(t.routeRequired)
            return
          }
          if (parentId) {
            const parent = this.menus.find((menu) => menu.id === parentId)
            if (!parent || parent.type !== 'dir') {
              ArcoVue.Message.error(t.parentInvalid)
              return
            }
          }
          const duplicated = this.menus.some(
            (menu) =>
              menu.id !== ed.id &&
              (menu.parentId || '') === parentId &&
              String(menu.name || '').trim() === name
          )
          if (duplicated) {
            ArcoVue.Message.error(t.nameDuplicated)
            return
          }
          this.saving = true
          setTimeout(() => {
            const stamp = Date.now()
            if (ed.id) {
              const menu = this.menus.find((item) => item.id === ed.id)
              if (menu) {
                menu.name = name
                if (menu.type === 'entry') {
                  menu.parentId = parentId
                  menu.route = route
                  menu.moduleCode = ed.moduleCode || ''
                }
                menu.sort = Number(ed.sort) || 1
                menu.enabled = ed.enabled
              }
            } else {
              const isEntry = ed.type === 'entry'
              const menu = {
                id: 'menu-' + stamp,
                parentId,
                name,
                type: isEntry ? 'entry' : 'dir',
                route: isEntry ? route : '',
                moduleCode: isEntry ? ed.moduleCode || '' : '',
                code: 'BIZ-' + stamp,
                sort: Number(ed.sort) || 1,
                enabled: ed.enabled,
              }
              this.menus.push(menu)
              this.selectedKeys = [menu.id]
              if (parentId && this.expandedKeys.indexOf(parentId) === -1) {
                this.expandedKeys = this.expandedKeys.concat(parentId)
              }
            }
            this.saving = false
            this.drawerVisible = false
            this.persist()
            ArcoVue.Message.success(ed.id ? t.saveOk : t.createOk)
          }, 200)
        }
        if (formRef && typeof formRef.validate === 'function') {
          formRef.validate((errors) => {
            if (errors) return
            run()
          })
        } else {
          run()
        }
      },
      toggleEnabled(menu) {
        const next = !menu.enabled
        openConfirm({
          title: next ? t.enable : t.disable,
          content: next ? t.enableConfirm : t.disableConfirm,
          okText: next ? t.enable : t.disable,
          cancelText: t.cancel,
          onOk: () => {
            menu.enabled = next
            this.persist()
            ArcoVue.Message.success(next ? t.enableOk : t.disableOk)
          },
        })
      },
    },
    template: `
      <div class="list-master-detail-page sm-page">
        <div class="list-md-layout">
          <div class="list-md-master">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-md-master-header">
                <div class="list-md-master-title-row">
                  <div class="sm-master-heading">
                    <span class="list-md-master-title">{{ t.listTitle }}</span>
                    <a-tag class="sm-app-tag" size="small" color="arcoblue">{{ appName }}</a-tag>
                  </div>
                  <span class="list-md-master-count">{{ menus.length }} {{ t.countUnit }}</span>
                </div>
                <div class="sm-toolbar">
                  <a-button type="primary" long @click="openCreateDir">
                    <template #icon><icon-plus /></template>{{ t.addDir }}
                  </a-button>
                  <a-button long :disabled="!selectedDir" @click="openCreateEntry">
                    <template #icon><icon-plus /></template>{{ t.addEntry }}
                  </a-button>
                </div>
              </div>
              <div class="list-md-list" :class="{ 'is-loading': loading }">
                <div v-if="loading" class="list-md-list-loading">
                  <a-spin />
                </div>
                <template v-else>
                  <a-tree
                    v-if="treeData.length"
                    block-node
                    :data="treeData"
                    v-model:selected-keys="selectedKeys"
                    v-model:expanded-keys="expandedKeys"
                  >
                    <template #title="node">
                      <div class="sm-tree-node" :class="{ 'is-disabled': !node.enabled }">
                        <span class="sm-tree-node-name">{{ node.title }}</span>
                        <a-tag v-if="!node.enabled" size="small" color="gray">{{ t.statusDisabled }}</a-tag>
                      </div>
                    </template>
                  </a-tree>
                  <a-empty v-else :description="t.emptyTree" />
                </template>
              </div>
            </a-card>
          </div>

          <div class="list-md-detail">
            <a-card class="general-card" :bordered="false">
              <div v-if="!selectedMenu" class="list-md-detail-empty">
                <a-empty :description="t.emptyDetail" />
              </div>
              <div v-else class="list-md-detail-body">
                <div class="list-md-detail-header">
                  <div class="list-md-detail-header-main">
                    <div class="list-md-detail-heading">
                      <h3 class="list-md-detail-title">{{ selectedMenu.name }}</h3>
                      <div class="list-md-detail-tags">
                        <span class="list-md-detail-id">{{ selectedMenu.code }}</span>
                        <a-tag size="small" :color="typeMap[selectedMenu.type].color">
                          {{ typeMap[selectedMenu.type].label }}
                        </a-tag>
                        <a-badge
                          v-if="selectedMenu.enabled"
                          status="success"
                          :text="t.statusEnabled"
                        />
                        <a-badge v-else color="gray" :text="t.statusDisabled" />
                      </div>
                    </div>
                    <a-space wrap class="list-md-detail-actions">
                      <a-button @click="onRefresh">
                        <template #icon><icon-refresh /></template>{{ t.refresh }}
                      </a-button>
                      <a-button type="primary" @click="openEdit(selectedMenu)">{{ t.edit }}</a-button>
                      <a-button
                        :status="selectedMenu.enabled ? 'warning' : 'success'"
                        @click="toggleEnabled(selectedMenu)"
                      >{{ selectedMenu.enabled ? t.disable : t.enable }}</a-button>
                    </a-space>
                  </div>
                </div>

                <div class="list-md-detail-stack">
                  <section class="list-md-detail-section">
                    <h4 class="list-md-detail-section-title">{{ t.sectionInfo }}</h4>
                    <div class="list-md-field-grid">
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldName }}</div>
                        <div class="list-md-field-value">{{ selectedMenu.name }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldType }}</div>
                        <div class="list-md-field-value">
                          <a-tag size="small" :color="typeMap[selectedMenu.type].color">
                            {{ typeMap[selectedMenu.type].label }}
                          </a-tag>
                        </div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldParent }}</div>
                        <div class="list-md-field-value">{{ parentName || '—' }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldRoute }}</div>
                        <div class="list-md-field-value">
                          {{ selectedMenu.type === 'entry' ? (selectedMenu.route || '-') : '—' }}
                        </div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldModule }}</div>
                        <div class="list-md-field-value">
                          {{
                            selectedMenu.type === 'entry' && moduleName(selectedMenu.moduleCode)
                              ? moduleName(selectedMenu.moduleCode) + '（' + selectedMenu.moduleCode + '）'
                              : '—'
                          }}
                        </div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldSort }}</div>
                        <div class="list-md-field-value">{{ selectedMenu.sort }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldStatus }}</div>
                        <div class="list-md-field-value">
                          {{ selectedMenu.enabled ? t.statusEnabled : t.statusDisabled }}
                        </div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">{{ t.fieldCode }}</div>
                        <div class="list-md-field-value">{{ selectedMenu.code }}</div>
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </a-card>
          </div>
        </div>

        <a-drawer
          v-if="drawerVisible"
          :visible="true"
          :width="drawerWidth"
          :title="drawerTitle"
          unmount-on-close
          @cancel="closeEditor"
        >
          <a-form ref="menuFormRef" :model="editor" :rules="editorRules" layout="vertical">
            <a-form-item
              v-if="editor.type === 'entry'"
              :label="t.fieldParent"
              field="parentId"
            >
              <a-tree-select
                v-model="editor.parentId"
                :data="dirOptions"
                :placeholder="t.phParent"
                allow-search
                allow-clear
              />
            </a-form-item>
            <a-form-item :label="t.fieldName" field="name" required asterisk-position="end">
              <a-input v-model="editor.name" :placeholder="t.phName" allow-clear />
            </a-form-item>
            <a-form-item :label="t.fieldType" field="type">
              <a-radio-group v-model="editor.type" :disabled="isEditing">
                <a-radio value="dir">{{ t.typeDir }}</a-radio>
                <a-radio value="entry">{{ t.typeEntry }}</a-radio>
              </a-radio-group>
            </a-form-item>
            <template v-if="editor.type === 'entry'">
              <a-form-item :label="t.fieldRoute" field="route">
                <a-input v-model="editor.route" :placeholder="t.phRoute" allow-clear />
              </a-form-item>
              <a-form-item :label="t.fieldModule" field="moduleCode">
                <a-select
                  v-model="editor.moduleCode"
                  :options="moduleOptions"
                  :placeholder="t.phModule"
                  allow-search
                  allow-clear
                />
              </a-form-item>
            </template>
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item :label="t.fieldSort" field="sort">
                  <a-input-number v-model="editor.sort" :min="1" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item :label="t.fieldStatus" field="enabled">
                  <a-select
                    v-model="editor.enabled"
                    :options="[{ label: t.statusEnabled, value: true }, { label: t.statusDisabled, value: false }]"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="closeEditor">{{ t.cancel }}</a-button>
            <a-button type="primary" :loading="saving" @click="submitEditor">{{ t.save }}</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: PAGE_KEY,
    title: t.title,
    breadcrumb: true,
    pageComponent: SystemMenusPage,
  })
})()
