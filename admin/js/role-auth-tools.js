/**
 * 角色菜单授权 / 成员管理弹窗：门户「角色分组与授权」与子应用「角色分组与角色」两页共用。
 * - 授权树三级：目录 → 页面 → 功能。树开启 check-strictly，勾选联动在此自行处理：
 *   勾目录联动勾其下页面；勾页面只授予页面访问，不连带功能；勾功能自动带上所属页面；
 *   取消目录或页面联动取消其下功能；目录仅在全部页面勾选时显示为勾选。
 * - 成员弹窗只负责展示与选择，成员的读写由页面完成（门户按用户的门户角色，子应用按本应用成员）。
 * 授权树的页面 / 功能节点由 PortalSystemStore.authTree 生成，需在其之后、ArcoVue 之后加载。
 */
;(function () {
  const ArcoVue = window.ArcoVue

  /**
   * 扁平化授权树：
   * type=key→节点类型；pagesOf=目录→其下页面；funcsOf=页面→其下功能；pageOf=功能→所属页面
   */
  function indexTree(nodes, index, dirKey) {
    const out = index || { type: {}, pagesOf: {}, funcsOf: {}, pageOf: {} }
    ;(nodes || []).forEach((node) => {
      out.type[node.key] = node.type
      if (node.type === 'dir') {
        out.pagesOf[node.key] = []
        indexTree(node.children || [], out, node.key)
      } else if (node.type === 'entry') {
        if (dirKey) out.pagesOf[dirKey].push(node.key)
        out.funcsOf[node.key] = (node.children || []).map((child) => {
          out.type[child.key] = child.type
          out.pageOf[child.key] = node.key
          return child.key
        })
      }
    })
    return out
  }

  /** 目录勾选态跟随页面：其下页面全部勾选才算勾选；没有页面的目录保持用户的勾选 */
  function syncDirKeys(keys, index) {
    const next = keys.slice()
    Object.keys(index.pagesOf).forEach((dir) => {
      const pages = index.pagesOf[dir]
      if (!pages.length) return
      const all = pages.every((key) => next.indexOf(key) > -1)
      const pos = next.indexOf(dir)
      if (all && pos === -1) next.push(dir)
      if (!all && pos > -1) next.splice(pos, 1)
    })
    return next
  }

  /** 勾选单个节点后按规则联动，返回新的已选 key 列表（node 为被点击的节点数据） */
  function cascadeCheckedKeys(keys, node, treeData) {
    const index = indexTree(treeData)
    const next = keys.slice()
    const setKeys = (list, on) => {
      list.forEach((key) => {
        const pos = next.indexOf(key)
        if (on && pos === -1) next.push(key)
        if (!on && pos > -1) next.splice(pos, 1)
      })
    }
    const checked = next.indexOf(node.key) > -1
    if (node.type === 'dir') {
      const pages = index.pagesOf[node.key] || []
      setKeys(pages, checked)
      if (!checked) {
        setKeys(
          pages.reduce((out, page) => out.concat(index.funcsOf[page] || []), []),
          false
        )
      }
    } else if (node.type === 'entry') {
      // 取消页面时联动取消其功能；勾选页面不连带功能
      if (!checked) setKeys(index.funcsOf[node.key] || [], false)
    } else if (checked && index.pageOf[node.key]) {
      // 勾选功能时带上所属页面
      setKeys([index.pageOf[node.key]], true)
    }
    return syncDirKeys(next, index)
  }

  /** 打开弹窗时的回显：按角色已存的菜单 / 功能 key 补齐目录勾选态 */
  function completeDirKeys(keys, treeData) {
    return syncDirKeys(keys.slice(), indexTree(treeData))
  }

  /** 已选 key 拆分为页面菜单与功能；目录 key 与已不存在的 key 不保存 */
  function splitCheckedKeys(keys, treeData) {
    const index = indexTree(treeData)
    const menuKeys = []
    const funcKeys = []
    keys.forEach((key) => {
      if (index.type[key] === 'entry') menuKeys.push(key)
      else if (index.type[key] === 'func') funcKeys.push(key)
    })
    return { menuKeys, funcKeys }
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

  const RoleAuthModal = {
    name: 'RoleAuthModal',
    props: {
      visible: Boolean,
      // 待授权角色：{ name, code }
      role: { type: Object, default: null },
      treeData: { type: Array, default: () => [] },
      checkedKeys: { type: Array, default: () => [] },
      expandedKeys: { type: Array, default: () => [] },
      // 统计模块编码 → 名称，用于页面节点的模块标签
      moduleNames: { type: Object, default: () => ({}) },
      // 勾选规则等提示，由页面传入
      tip: { type: String, default: '' },
      isMobile: Boolean,
    },
    emits: ['update:visible', 'update:checkedKeys', 'update:expandedKeys', 'save'],
    computed: {
      modalWidth() {
        return this.isMobile ? 'calc(100vw - 32px)' : 720
      },
      modalTitle() {
        return this.role ? '菜单授权 · ' + this.role.name : '菜单授权'
      },
      selected() {
        return splitCheckedKeys(this.checkedKeys, this.treeData)
      },
    },
    methods: {
      onCheck(keys, event) {
        this.$emit('update:checkedKeys', cascadeCheckedKeys(keys, event.node, this.treeData))
      },
      onExpand(keys) {
        this.$emit('update:expandedKeys', keys)
      },
      close() {
        this.$emit('update:visible', false)
      },
    },
    template: `
      <a-modal
        :visible="visible"
        :title="modalTitle"
        title-align="start"
        :width="modalWidth"
        :footer="false"
        unmount-on-close
        @cancel="close"
      >
        <div v-if="role" class="rg-auth-summary">
          <span class="rg-auth-summary-code">{{ role.code }}</span>
          <span class="rg-auth-summary-count">已选 {{ selected.menuKeys.length }} 个菜单、{{ selected.funcKeys.length }} 项功能</span>
        </div>
        <div class="rg-tree-panel">
          <a-tree
            class="rg-tree"
            block-node
            checkable
            check-strictly
            :data="treeData"
            :checked-keys="checkedKeys"
            :expanded-keys="expandedKeys"
            @check="onCheck"
            @update:expanded-keys="onExpand"
          >
            <template #title="node">
              <div class="rg-tree-node">
                <span class="rg-tree-node-name">{{ node.title }}</span>
                <span
                  v-if="node.type === 'entry' && moduleNames[node.moduleCode]"
                  class="rg-tree-node-module"
                >{{ moduleNames[node.moduleCode] }}</span>
                <span v-else-if="node.type === 'func'" class="rg-tree-node-func">功能</span>
              </div>
            </template>
          </a-tree>
        </div>
        <div v-if="tip" class="rg-tip">
          <icon-info-circle />
          <span>{{ tip }}</span>
        </div>
        <div class="pro-modal-footer-actions">
          <a-space>
            <a-button @click="close">取消</a-button>
            <a-button type="primary" @click="$emit('save')">保存</a-button>
          </a-space>
        </div>
      </a-modal>
    `,
  }

  const RoleMemberModal = {
    name: 'RoleMemberModal',
    props: {
      visible: Boolean,
      // 角色：{ name, code }
      role: { type: Object, default: null },
      // 角色附加说明，如业务数据范围
      description: { type: String, default: '' },
      // 当前成员：[{ id, account, name, org, dept }]
      members: { type: Array, default: () => [] },
      // 可添加的用户（不含已有成员）：[{ id, account, name, org }]
      candidates: { type: Array, default: () => [] },
      // 是否显示「科室」列（科室为子应用自维护数据，门户用户无科室）
      showDept: Boolean,
      isMobile: Boolean,
    },
    emits: ['update:visible', 'add', 'remove'],
    data() {
      return {
        addVisible: false,
        pickedIds: [],
      }
    },
    computed: {
      modalWidth() {
        return this.isMobile ? 'calc(100vw - 32px)' : 720
      },
      modalTitle() {
        return this.role ? '成员管理 · ' + this.role.name : '成员管理'
      },
      candidateOptions() {
        return this.candidates.map((user) => ({
          label: user.name + '（' + user.account + ' · ' + (user.org || '—') + '）',
          value: user.id,
        }))
      },
      columns() {
        const cols = [
          { title: '账号', dataIndex: 'account', width: 120 },
          { title: '姓名', dataIndex: 'name', width: 100 },
          { title: '机构单位', dataIndex: 'org', ellipsis: true, tooltip: true },
        ]
        if (this.showDept) cols.push({ title: '科室', slotName: 'dept', width: 130 })
        cols.push({ title: '操作', slotName: 'op', width: 80 })
        return cols
      },
    },
    methods: {
      close() {
        this.$emit('update:visible', false)
      },
      openAdd() {
        this.pickedIds = []
        this.addVisible = true
      },
      confirmAdd() {
        if (!this.pickedIds.length) return
        this.$emit('add', this.pickedIds.slice())
        this.addVisible = false
      },
      removeMember(member) {
        openConfirm({
          title: '移除成员',
          content: '确认将「' + member.name + '」从角色「' + (this.role ? this.role.name : '') + '」移除？',
          okText: '移除',
          okButtonProps: { status: 'danger' },
          cancelText: '取消',
          onOk: () => this.$emit('remove', member),
        })
      },
    },
    template: `
      <a-modal
        :visible="visible"
        :title="modalTitle"
        title-align="start"
        :width="modalWidth"
        :footer="false"
        unmount-on-close
        @cancel="close"
      >
        <div v-if="role" class="rg-auth-summary">
          <span class="rg-auth-summary-code">{{ role.code }}</span>
          <span v-if="description">{{ description }}</span>
        </div>
        <div class="pro-toolbar">
          <span class="rg-members-count">{{ members.length }} 人</span>
          <a-button type="primary" size="small" :disabled="!candidates.length" @click="openAdd">
            <template #icon><icon-plus /></template>添加成员
          </a-button>
        </div>
        <a-table
          v-if="members.length"
          row-key="id"
          :columns="columns"
          :data="members"
          :pagination="false"
          :bordered="false"
          :scroll="{ x: showDept ? 640 : 510 }"
        >
          <template #dept="{ record }">
            <span>{{ record.dept || '—' }}</span>
          </template>
          <template #op="{ record }">
            <a-button type="text" size="mini" status="danger" @click="removeMember(record)">移除</a-button>
          </template>
        </a-table>
        <div v-else class="rg-empty-tip">
          <a-empty description="该角色暂无成员" />
        </div>
        <div class="pro-modal-footer-actions">
          <a-button type="primary" @click="close">完成</a-button>
        </div>
      </a-modal>

      <!-- 添加成员弹窗须与成员弹窗平级：嵌套在弹窗内会被渲染进父弹窗，导致不居中、下拉错位 -->
      <a-modal
        v-if="addVisible"
        :visible="true"
        title="添加成员"
        title-align="start"
        :width="isMobile ? 'calc(100vw - 48px)' : 480"
        :footer="false"
        unmount-on-close
        @cancel="addVisible = false"
      >
        <a-select
          v-model="pickedIds"
          :options="candidateOptions"
          :trigger-props="{ position: 'tl' }"
          placeholder="请选择用户，可多选"
          multiple
          allow-clear
          allow-search
          :max-tag-count="3"
        />
        <div class="pro-modal-footer-actions">
          <a-space>
            <a-button @click="addVisible = false">取消</a-button>
            <a-button type="primary" :disabled="!pickedIds.length" @click="confirmAdd">确定</a-button>
          </a-space>
        </div>
      </a-modal>
    `,
  }

  window.RoleAuthTools = {
    RoleAuthModal,
    RoleMemberModal,
    cascadeCheckedKeys,
    completeDirKeys,
    splitCheckedKeys,
  }
})()
