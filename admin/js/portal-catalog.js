;(function () {
  const ArcoVue = window.ArcoVue
  const Store = window.PortalSystemStore
  const PAGE_KEY = 'portal/catalog'

  const TYPE_MAP = {
    dir: { label: '目录', color: 'orange' },
    entry: { label: '页面', color: 'arcoblue' },
  }

  function emptyMenuEditor() {
    return {
      id: '',
      parentId: '',
      name: '',
      type: 'dir',
      route: '',
      moduleCode: '',
      sort: 1,
      enabled: true,
    }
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

  /** 按名称 / 编码 / 路由过滤菜单树，命中子节点时保留其祖先目录 */
  function filterMenuTree(nodes, keyword) {
    const kw = String(keyword || '')
      .trim()
      .toLowerCase()
    if (!kw) return nodes
    const walk = (list) => {
      const out = []
      ;(list || []).forEach((node) => {
        const children = walk(node.children || [])
        const hit =
          String(node.name || '').toLowerCase().includes(kw) ||
          String(node.code || '').toLowerCase().includes(kw) ||
          String(node.route || '').toLowerCase().includes(kw)
        if (hit || children.length) {
          out.push({ ...node, children })
        }
      })
      return out
    }
    return walk(nodes)
  }

  const PortalCatalogPage = {
    name: 'PortalCatalogPage',
    data() {
      return {
        typeMap: TYPE_MAP,
        loading: false,
        // 仅维护统一门户自身菜单；子应用菜单由各子应用自行维护
        portal: { modules: [], menus: [] },
        menuKeyword: '',
        selectedKeys: [],
        expandedKeys: [],
        menuDrawerVisible: false,
        menuDrawerMode: 'edit',
        menuSaving: false,
        menuEditor: emptyMenuEditor(),
        menuRules: {
          name: [{ required: true, message: '请输入菜单名称' }],
        },
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
      }
    },
    computed: {
      menus() {
        return this.portal.menus || []
      },
      fullTreeData() {
        return Store.menuTree(this.menus)
      },
      treeData() {
        return filterMenuTree(this.fullTreeData, this.menuKeyword)
      },
      selectedMenu() {
        const key = this.selectedKeys[0]
        return this.menus.find((menu) => menu.id === key) || null
      },
      parentName() {
        const menu = this.selectedMenu
        if (!menu || !menu.parentId) return ''
        const parent = this.menus.find((item) => item.id === menu.parentId)
        return parent ? parent.name : ''
      },
      childMenus() {
        const menu = this.selectedMenu
        if (!menu || menu.type !== 'dir') return []
        return this.menus
          .filter((item) => (item.parentId || '') === menu.id)
          .slice()
          .sort((a, b) => (a.sort || 0) - (b.sort || 0))
      },
      // 上级目录选项：仅目录且排除自身及后代，避免成环
      dirOptions() {
        const excludeId = this.menuEditor.id || ''
        const build = (parentId) =>
          this.menus
            .filter(
              (menu) =>
                menu.type === 'dir' &&
                (menu.parentId || '') === (parentId || '') &&
                (!excludeId || !Store.isMenuDescendant(this.menus, excludeId, menu.id))
            )
            .slice()
            .sort((a, b) => (a.sort || 0) - (b.sort || 0))
            .map((menu) => ({
              key: menu.id,
              title: menu.name,
              children: build(menu.id),
            }))
        return build('')
      },
      portalModuleOptions() {
        const list = (this.portal.modules || []).filter((item) => item.enabled !== false)
        const current = this.menuEditor.moduleCode
        if (current && !list.some((item) => item.code === current)) {
          const hit = Store.findModule(this.portal.modules, current)
          if (hit) list.unshift(hit)
        }
        return list.map((item) => ({
          label: item.name + '（' + item.code + '）',
          value: item.code,
        }))
      },
      menuDrawerTitle() {
        if (this.menuDrawerMode === 'dir') return '新增目录'
        if (this.menuDrawerMode === 'entry') return '新增页面'
        return '编辑菜单'
      },
      isMenuEditing() {
        return this.menuEditor.id !== ''
      },
      childColumns() {
        return [
          { title: '菜单名称', dataIndex: 'name', width: 140, ellipsis: true, tooltip: true },
          { title: '类型', slotName: 'type', width: 72 },
          { title: '页面路由', slotName: 'route', ellipsis: true, tooltip: true },
          { title: '排序', dataIndex: 'sort', width: 64, align: 'center' },
          { title: '状态', slotName: 'status', width: 76 },
          { title: '操作', slotName: 'op', width: 148, fixed: 'right' },
        ]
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
      this.fetchData()
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      fetchData() {
        this.loading = true
        setTimeout(() => {
          this.portal = Store.loadPortal()
          const current =
            this.menus.find((menu) => menu.id === this.selectedKeys[0]) || this.menus[0] || null
          this.selectedKeys = current ? [current.id] : []
          this.expandedKeys = this.menus
            .filter((menu) => menu.type === 'dir')
            .map((menu) => menu.id)
          this.loading = false
        }, 160)
      },
      persistPortal() {
        Store.savePortal(this.portal)
      },
      moduleName(code) {
        const mod = Store.findModule(this.portal.modules, code)
        return mod ? mod.name : ''
      },
      onRefresh() {
        this.fetchData()
        ArcoVue.Message.success('已刷新')
      },
      nextSort(parentId) {
        return this.menus.filter((menu) => (menu.parentId || '') === (parentId || '')).length + 1
      },
      defaultParentForEntry() {
        const cur = this.selectedMenu
        if (!cur) return ''
        return cur.type === 'dir' ? cur.id : cur.parentId || ''
      },
      openMenuDrawer(mode, menu, presetParentId) {
        this.menuDrawerMode = mode
        const ed = emptyMenuEditor()
        if (mode === 'edit' && menu) {
          ed.id = menu.id
          ed.parentId = menu.parentId || ''
          ed.name = menu.name
          ed.type = menu.type
          ed.route = menu.route || ''
          ed.moduleCode = menu.moduleCode || ''
          ed.sort = menu.sort || 1
          ed.enabled = menu.enabled !== false
        } else if (mode === 'entry') {
          ed.type = 'entry'
          ed.parentId = presetParentId !== undefined ? presetParentId : this.defaultParentForEntry()
          ed.sort = this.nextSort(ed.parentId)
        } else {
          ed.type = 'dir'
          ed.parentId = ''
          ed.sort = this.nextSort('')
        }
        this.menuEditor = ed
        this.menuDrawerVisible = true
        this.$nextTick(() => {
          const formRef = this.$refs.menuFormRef
          if (formRef && typeof formRef.clearValidate === 'function') formRef.clearValidate()
        })
      },
      openCreateDir() {
        this.openMenuDrawer('dir')
      },
      openCreateEntry(parentId) {
        this.openMenuDrawer('entry', null, parentId)
      },
      openEditMenu(menu) {
        this.openMenuDrawer('edit', menu)
      },
      closeMenuEditor() {
        this.menuDrawerVisible = false
        this.menuSaving = false
      },
      submitMenuEditor() {
        const formRef = this.$refs.menuFormRef
        const run = () => {
          const ed = this.menuEditor
          const name = String(ed.name || '').trim()
          const parentId = ed.parentId || ''
          const route = String(ed.route || '').trim()
          if (!name) {
            ArcoVue.Message.error('请输入菜单名称')
            return
          }
          if (ed.type === 'entry' && !route) {
            ArcoVue.Message.error('页面必须填写路由')
            return
          }
          if (parentId) {
            const parent = this.menus.find((menu) => menu.id === parentId)
            if (!parent || parent.type !== 'dir') {
              ArcoVue.Message.error('上级菜单必须是目录')
              return
            }
            if (ed.id && Store.isMenuDescendant(this.menus, ed.id, parentId)) {
              ArcoVue.Message.error('上级菜单不能是自身或其下级目录')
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
            ArcoVue.Message.error('同一上级下菜单名称不能重复')
            return
          }
          this.menuSaving = true
          setTimeout(() => {
            const stamp = Date.now()
            if (ed.id) {
              const menu = this.menus.find((item) => item.id === ed.id)
              if (menu) {
                menu.name = name
                menu.parentId = parentId
                if (menu.type === 'entry') {
                  menu.route = route
                  menu.moduleCode = ed.moduleCode || ''
                }
                menu.sort = Number(ed.sort) || 1
                menu.enabled = ed.enabled
              }
            } else {
              const isEntry = ed.type === 'entry'
              const menu = {
                id: 'portal-menu-' + stamp,
                parentId,
                name,
                type: isEntry ? 'entry' : 'dir',
                route: isEntry ? route : '',
                moduleCode: isEntry ? ed.moduleCode || '' : '',
                code: 'PT-' + stamp,
                sort: Number(ed.sort) || 1,
                enabled: ed.enabled,
              }
              this.portal.menus.push(menu)
              this.selectedKeys = [menu.id]
              if (parentId && this.expandedKeys.indexOf(parentId) === -1) {
                this.expandedKeys = this.expandedKeys.concat(parentId)
              }
            }
            this.menuSaving = false
            this.menuDrawerVisible = false
            this.persistPortal()
            ArcoVue.Message.success(ed.id ? '保存成功' : '新增成功')
          }, 180)
        }
        if (formRef && typeof formRef.validate === 'function') {
          formRef.validate((errors) => {
            if (!errors) run()
          })
        } else {
          run()
        }
      },
      toggleMenuEnabled(menu) {
        if (!menu) return
        const next = menu.enabled === false
        openConfirm({
          title: next ? '启用菜单' : '停用菜单',
          content: next
            ? '启用后「' + menu.name + '」将在门户菜单与角色授权中恢复可用。确认启用？'
            : '停用后「' + menu.name + '」将在门户菜单中不再开放。确认停用？',
          okText: next ? '启用' : '停用',
          cancelText: '取消',
          onOk: () => {
            menu.enabled = next
            this.persistPortal()
            ArcoVue.Message.success(next ? '已启用' : '已停用')
          },
        })
      },
      deleteMenu(menu) {
        if (!menu) return
        const hasChildren = this.menus.some((item) => (item.parentId || '') === menu.id)
        if (hasChildren) {
          ArcoVue.Message.warning('该目录下仍有下级菜单，请先移除下级菜单后再删除')
          return
        }
        openConfirm({
          title: '删除菜单',
          content: '确认删除菜单「' + menu.name + '」？删除后门户角色授权树将不再展示该项。',
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            const idx = this.portal.menus.findIndex((item) => item.id === menu.id)
            if (idx > -1) this.portal.menus.splice(idx, 1)
            this.persistPortal()
            if (this.selectedKeys[0] === menu.id) {
              const fallback = this.portal.menus[0] || null
              this.selectedKeys = fallback ? [fallback.id] : []
            }
            ArcoVue.Message.success('已删除')
          },
        })
      },
    },
    template: `
      <div class="list-master-detail-page cat-page">
        <div class="list-md-layout">
          <div class="list-md-master">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-md-master-header">
                <div class="list-md-master-title-row">
                  <div class="cat-master-heading">
                    <span class="list-md-master-title">菜单管理</span>
                    <a-tag class="cat-app-tag" size="small" color="arcoblue">统一门户</a-tag>
                  </div>
                  <span class="list-md-master-count">{{ menus.length }} 个</span>
                </div>
                <a-input-search v-model="menuKeyword" allow-clear placeholder="搜索菜单名称 / 编码" />
                <div class="cat-toolbar">
                  <a-button type="primary" long @click="openCreateDir">
                    <template #icon><icon-plus /></template>新增目录
                  </a-button>
                  <a-button long @click="openCreateEntry()">
                    <template #icon><icon-plus /></template>新增页面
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
                      <div class="cat-tree-row" :class="{ 'is-disabled': node.enabled === false }">
                        <span class="cat-tree-row-name">{{ node.title }}</span>
                        <a-tag v-if="node.enabled === false" size="small" color="gray">停用</a-tag>
                      </div>
                    </template>
                  </a-tree>
                  <a-empty v-else description="暂无匹配菜单" />
                </template>
              </div>
            </a-card>
          </div>

          <div class="list-md-detail">
            <a-card class="general-card" :bordered="false">
              <div v-if="!selectedMenu" class="list-md-detail-empty">
                <a-empty description="请选择左侧菜单查看详情" />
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
                          v-if="selectedMenu.enabled !== false"
                          status="success"
                          text="启用"
                        />
                        <a-badge v-else color="gray" text="停用" />
                      </div>
                    </div>
                    <a-space wrap class="list-md-detail-actions">
                      <a-button @click="onRefresh">
                        <template #icon><icon-refresh /></template>刷新
                      </a-button>
                      <a-button type="primary" @click="openEditMenu(selectedMenu)">编辑</a-button>
                      <a-button
                        :status="selectedMenu.enabled !== false ? 'warning' : 'success'"
                        @click="toggleMenuEnabled(selectedMenu)"
                      >{{ selectedMenu.enabled !== false ? '停用' : '启用' }}</a-button>
                      <a-button status="danger" @click="deleteMenu(selectedMenu)">删除</a-button>
                    </a-space>
                  </div>
                </div>

                <div class="list-md-detail-stack">
                  <section class="list-md-detail-section">
                    <h4 class="list-md-detail-section-title">菜单信息</h4>
                    <div class="list-md-field-grid">
                      <div class="list-md-field">
                        <div class="list-md-field-label">菜单名称</div>
                        <div class="list-md-field-value">{{ selectedMenu.name }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">菜单类型</div>
                        <div class="list-md-field-value">
                          <a-tag size="small" :color="typeMap[selectedMenu.type].color">
                            {{ typeMap[selectedMenu.type].label }}
                          </a-tag>
                        </div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">上级菜单</div>
                        <div class="list-md-field-value">{{ parentName || '—' }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">页面路由</div>
                        <div class="list-md-field-value">
                          <span v-if="selectedMenu.type === 'entry'" class="cat-entry-addr">{{ selectedMenu.route || '-' }}</span>
                          <template v-else>—</template>
                        </div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">统计模块</div>
                        <div class="list-md-field-value">
                          {{
                            selectedMenu.type === 'entry' && moduleName(selectedMenu.moduleCode)
                              ? moduleName(selectedMenu.moduleCode) + '（' + selectedMenu.moduleCode + '）'
                              : '—'
                          }}
                        </div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">排序</div>
                        <div class="list-md-field-value">{{ selectedMenu.sort }}</div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">状态</div>
                        <div class="list-md-field-value">
                          {{ selectedMenu.enabled !== false ? '启用' : '停用' }}
                        </div>
                      </div>
                      <div class="list-md-field">
                        <div class="list-md-field-label">菜单编码</div>
                        <div class="list-md-field-value">{{ selectedMenu.code }}</div>
                      </div>
                    </div>
                  </section>

                  <section v-if="selectedMenu.type === 'dir'" class="list-md-detail-section">
                    <div class="cat-section-head">
                      <h4 class="list-md-detail-section-title">下级菜单（{{ childMenus.length }}）</h4>
                      <a-button type="outline" size="small" @click="openCreateEntry(selectedMenu.id)">
                        <template #icon><icon-plus /></template>新增页面
                      </a-button>
                    </div>
                    <div class="list-md-table-wrap">
                      <a-table
                        v-if="childMenus.length"
                        row-key="id"
                        :columns="childColumns"
                        :data="childMenus"
                        :pagination="false"
                        :bordered="false"
                        :scroll="{ x: 640 }"
                      >
                        <template #type="{ record }">
                          <a-tag size="small" :color="typeMap[record.type].color">
                            {{ typeMap[record.type].label }}
                          </a-tag>
                        </template>
                        <template #route="{ record }">
                          <span class="cat-entry-addr" :title="record.route || ''">{{ record.route || '—' }}</span>
                        </template>
                        <template #status="{ record }">
                          <a-tag size="small" :color="record.enabled !== false ? 'green' : 'gray'">
                            {{ record.enabled !== false ? '启用' : '停用' }}
                          </a-tag>
                        </template>
                        <template #op="{ record }">
                          <a-space class="pro-table-ops">
                            <a-button type="text" size="mini" @click="openEditMenu(record)">编辑</a-button>
                            <a-button
                              type="text"
                              size="mini"
                              :status="record.enabled !== false ? 'warning' : 'success'"
                              @click="toggleMenuEnabled(record)"
                            >{{ record.enabled !== false ? '停用' : '启用' }}</a-button>
                            <a-button type="text" size="mini" status="danger" @click="deleteMenu(record)">删除</a-button>
                          </a-space>
                        </template>
                      </a-table>
                      <div v-else class="cat-empty-tip">
                        <a-empty description="该目录下暂无下级菜单" />
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </a-card>
          </div>
        </div>

        <a-drawer
          v-if="menuDrawerVisible"
          :visible="true"
          :width="drawerWidth"
          :title="menuDrawerTitle"
          unmount-on-close
          @cancel="closeMenuEditor"
        >
          <a-form ref="menuFormRef" :model="menuEditor" :rules="menuRules" layout="vertical">
            <a-form-item label="上级菜单" field="parentId">
              <a-tree-select
                v-model="menuEditor.parentId"
                :data="dirOptions"
                placeholder="不选则作为顶级菜单"
                allow-search
                allow-clear
              />
            </a-form-item>
            <a-form-item label="菜单名称" field="name" required asterisk-position="end">
              <a-input v-model="menuEditor.name" placeholder="如 组织机构" allow-clear />
            </a-form-item>
            <a-form-item label="菜单类型" field="type">
              <a-radio-group v-model="menuEditor.type" :disabled="isMenuEditing">
                <a-radio value="dir">目录</a-radio>
                <a-radio value="entry">页面</a-radio>
              </a-radio-group>
            </a-form-item>
            <template v-if="menuEditor.type === 'entry'">
              <a-form-item label="页面路由" field="route" required asterisk-position="end">
                <a-input v-model="menuEditor.route" placeholder="如 portal-organizations.html" allow-clear />
              </a-form-item>
              <a-form-item label="统计模块" field="moduleCode">
                <a-select
                  v-model="menuEditor.moduleCode"
                  :options="portalModuleOptions"
                  placeholder="请选择统计模块"
                  allow-search
                  allow-clear
                />
              </a-form-item>
            </template>
            <a-row :gutter="16">
              <a-col :span="12">
                <a-form-item label="排序" field="sort">
                  <a-input-number v-model="menuEditor.sort" :min="1" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="状态" field="enabled">
                  <a-select
                    v-model="menuEditor.enabled"
                    :options="[{ label: '启用', value: true }, { label: '停用', value: false }]"
                  />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="closeMenuEditor">取消</a-button>
            <a-button type="primary" :loading="menuSaving" @click="submitMenuEditor">保存</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: PAGE_KEY,
    title: '菜单管理',
    breadcrumb: true,
    pageComponent: PortalCatalogPage,
  })
})()
