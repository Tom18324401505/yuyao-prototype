;(function () {
  // 统一汇总门户各模块与其他系统的操作记录；仅记录操作元数据
  const SYSTEM_META = {
    portal: { label: '统一门户', color: 'arcoblue' },
    business: { label: '防洪调度业务平台', color: 'green' },
    iot: { label: '物联感知平台', color: 'cyan' },
    data: { label: '数据整编平台', color: 'orange' },
    knowledge: { label: '水利知识平台', color: 'gold' },
    model: { label: '模型平台', color: 'purple' },
    roaming: { label: '工程漫游', color: 'gray' },
    gate: { label: '闸站管控系统', color: 'magenta' },
  }

  const MODULE_MAP = {
    portal: ['组织机构', '统一用户', '角色分组与授权', '菜单管理', '认证与安全'],
    business: ['洪水预报', '调度模拟', '工程档案'],
    iot: ['设备管理', '感知数据接入'],
    data: ['数据整编'],
    knowledge: ['知识库'],
    model: ['模型版本管理'],
    roaming: ['场景管理'],
    gate: ['闸站运行'],
  }

  const RESULT_META = {
    success: { label: '成功', color: 'green' },
    fail: { label: '失败', color: 'red' },
  }

  const RECORDS = [
    { id: 'op-0001', time: '2026-11-15 10:24:18', system: 'portal', module: '组织机构', operator: '王志远', object: '姚江流域', action: '编辑组织', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0002', time: '2026-11-15 10:08:52', system: 'portal', module: '组织机构', operator: '王志远', object: '信息化处', action: '停用组织', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0003', time: '2026-11-15 09:56:41', system: 'portal', module: '统一用户', operator: '李海燕', object: 'wangjg', action: '新增用户', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0004', time: '2026-11-15 09:42:07', system: 'portal', module: '统一用户', operator: '李海燕', object: 'chengong', action: '密码重置', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0005', time: '2026-11-15 09:35:26', system: 'portal', module: '角色分组与授权', operator: '王志远', object: '防汛调度组', action: '保存菜单授权', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0006', time: '2026-11-15 09:20:14', system: 'portal', module: '角色分组与授权', operator: '王志远', object: '只读访客组', action: '新增角色组', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0007', time: '2026-11-15 09:12:03', system: 'portal', module: '菜单管理', operator: '李海燕', object: '操作记录', action: '新增菜单', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0008', time: '2026-11-15 08:55:41', system: 'portal', module: '认证与安全', operator: '系统管理员', object: 'sess-8192…e7f8', action: '撤销会话', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0009', time: '2026-11-15 08:48:22', system: 'business', module: '洪水预报', operator: '张工', object: '调度 20261115-001', action: '确认调度参数', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0010', time: '2026-11-15 08:32:10', system: 'business', module: '调度模拟', operator: '李工', object: '方案比选 20261115-A', action: '审核通过', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0011', time: '2026-11-15 08:20:36', system: 'business', module: '工程档案', operator: '赵工', object: '四明湖水库', action: '编辑工程档案', result: 'fail', ip: '10.12.*.*' },
    { id: 'op-0012', time: '2026-11-15 08:12:05', system: 'iot', module: '设备管理', operator: '陈工', object: '余姚水位站-01', action: '更新点位绑定', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0013', time: '2026-11-15 08:03:47', system: 'data', module: '数据整编', operator: '孙工', object: '2026-10 水情月报', action: '提交整编成果', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0014', time: '2026-11-15 07:58:12', system: 'knowledge', module: '知识库', operator: '郑工', object: '调度规程汇编', action: '上传知识文档', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0015', time: '2026-11-15 07:45:33', system: 'model', module: '模型版本管理', operator: '周工', object: '新安江模型 v2.1', action: '发布模型版本', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0016', time: '2026-11-15 07:36:50', system: 'roaming', module: '场景管理', operator: '冯工', object: '四明湖库区场景', action: '更新场景配置', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0017', time: '2026-11-15 07:22:18', system: 'gate', module: '闸站运行', operator: '吴工', object: '蜀山大闸', action: '调整闸门开度', result: 'success', ip: '10.12.*.*' },
    { id: 'op-0018', time: '2026-11-15 07:15:02', system: 'gate', module: '闸站运行', operator: '吴工', object: '陶家路江泵站', action: '启停机组', result: 'fail', ip: '10.12.*.*' },
    { id: 'op-0019', time: '2026-11-14 18:20:41', system: 'portal', module: '组织机构', operator: '王志远', object: '河道管理组', action: '删除组织', result: 'fail', ip: '10.12.*.*' },
    { id: 'op-0020', time: '2026-11-14 17:55:12', system: 'business', module: '洪水预报', operator: '张工', object: '平原预报 20261114-003', action: '提交模型计算', result: 'success', ip: '10.12.*.*' },
  ]

  // 使用明细：随操作记录模块合并，登录记录与模块访问记录作为页签
  const USAGE_PLATFORMS = [
    { label: '统一门户（WEB）', value: 'portal' },
    { label: '移动端', value: 'mobile' },
    { label: '大屏', value: 'screen' },
  ]

  const USAGE_MODULE_MAP = {
    portal: ['防汛态势', '方案编制', '指令下发', '预警发布'],
    mobile: ['移动巡查', '移动审批', '汛情快报'],
    screen: ['综合监视', '流域概览'],
  }

  const USAGE_PLATFORM_LABELS = {
    portal: '统一门户（WEB）',
    mobile: '移动端',
    screen: '大屏',
  }

  const LOGIN_RESULT_META = {
    success: { label: '成功', color: 'green' },
    fail: { label: '失败', color: 'red' },
  }

  const DEDUP_META = {
    first: { label: '首报', color: 'arcoblue' },
    duplicate: { label: '重复已忽略', color: 'gray' },
    conflict: { label: '冲突', color: 'orange' },
  }

  const EVENT_STATUS_META = {
    normal: { label: '正常', color: 'green' },
    backfill: { label: '迟到已回算', color: 'arcoblue' },
    outOfOrder: { label: '乱序', color: 'orange' },
    outlier: { label: '异常剔除', color: 'red' },
  }

  // 原型示意：匿名失败行的用户与组织快照为「未知」
  const LOGIN_RECORDS = [
    { id: 'AUTH-20261108-0001', occurredAt: '2026-11-08 09:35:02', user: '张工', org: '余姚市水利局', result: 'success', reason: '—', dedup: 'first' },
    { id: 'AUTH-20261108-0002', occurredAt: '2026-11-08 09:31:48', user: '李工', org: '余姚市防汛抗旱指挥部', result: 'success', reason: '—', dedup: 'first' },
    { id: 'AUTH-20261108-0003', occurredAt: '2026-11-08 09:28:31', user: '王工', org: '余姚市水利局', result: 'fail', reason: '口令错误', dedup: 'first' },
    { id: 'AUTH-20261108-0004', occurredAt: '2026-11-08 09:26:12', user: '赵工', org: '余姚市水利局', result: 'fail', reason: '账号已禁用', dedup: 'first' },
    { id: 'AUTH-20261108-0005', occurredAt: '2026-11-08 09:22:55', user: '未知', org: '未知', result: 'fail', reason: '账号不存在', dedup: 'first' },
    { id: 'AUTH-20261108-0006', occurredAt: '2026-11-08 09:20:40', user: '陈工', org: '余姚市河道管理中心', result: 'success', reason: '—', dedup: 'first' },
    { id: 'AUTH-20261108-0007', occurredAt: '2026-11-08 09:18:03', user: '未知', org: '未知', result: 'fail', reason: '凭据无效', dedup: 'first' },
    { id: 'AUTH-20261108-0008', occurredAt: '2026-11-08 09:15:27', user: '孙工', org: '余姚市水利局', result: 'success', reason: '—', dedup: 'duplicate' },
    { id: 'AUTH-20261108-0009', occurredAt: '2026-11-08 09:12:14', user: '周工', org: '余姚市水文站', result: 'fail', reason: '口令错误', dedup: 'conflict' },
    { id: 'AUTH-20261108-0010', occurredAt: '2026-11-08 09:08:52', user: '吴工', org: '余姚市水利局', result: 'success', reason: '—', dedup: 'first' },
    { id: 'AUTH-20261108-0011', occurredAt: '2026-11-08 09:04:39', user: '郑工', org: '余姚市水利局', result: 'fail', reason: '多因素校验未通过', dedup: 'first' },
    { id: 'AUTH-20261108-0012', occurredAt: '2026-11-08 08:58:20', user: '冯工', org: '余姚市防汛抗旱指挥部', result: 'success', reason: '—', dedup: 'first' },
  ]

  // 原型示意：duration 为有效前台可见时长（秒）
  const VISIT_RECORDS = [
    { id: 'VISIT-20261108-0001', occurredAt: '2026-11-08 09:34:10', user: '张工', org: '余姚市水利局', platform: 'portal', module: '防汛态势', menuEntry: '首页-汛情总览', duration: 1122, status: 'normal' },
    { id: 'VISIT-20261108-0002', occurredAt: '2026-11-08 09:29:03', user: '李工', org: '余姚市防汛抗旱指挥部', platform: 'portal', module: '方案编制', menuEntry: '调度方案-编制', duration: 1635, status: 'normal' },
    { id: 'VISIT-20261108-0003', occurredAt: '2026-11-08 09:24:37', user: '王工', org: '余姚市水利局', platform: 'portal', module: '指令下发', menuEntry: '指令中心-待下发', duration: 591, status: 'normal' },
    { id: 'VISIT-20261108-0004', occurredAt: '2026-11-08 09:21:12', user: '赵工', org: '余姚市水利局', platform: 'mobile', module: '移动巡查', menuEntry: '巡查任务-待办', duration: 846, status: 'normal' },
    { id: 'VISIT-20261108-0005', occurredAt: '2026-11-08 09:17:55', user: '陈工', org: '余姚市河道管理中心', platform: 'portal', module: '预警发布', menuEntry: '预警管理-发布', duration: 393, status: 'backfill' },
    { id: 'VISIT-20261108-0006', occurredAt: '2026-11-08 09:14:20', user: '孙工', org: '余姚市水利局', platform: 'screen', module: '综合监视', menuEntry: '大屏-总览', duration: 1338, status: 'normal' },
    { id: 'VISIT-20261108-0007', occurredAt: '2026-11-08 09:11:08', user: '周工', org: '余姚市水文站', platform: 'portal', module: '防汛态势', menuEntry: '首页-河道水情', duration: 707, status: 'outOfOrder' },
    { id: 'VISIT-20261108-0008', occurredAt: '2026-11-08 09:07:41', user: '吴工', org: '余姚市水利局', platform: 'mobile', module: '移动审批', menuEntry: '审批中心-待办', duration: 299, status: 'normal' },
    { id: 'VISIT-20261108-0009', occurredAt: '2026-11-08 09:03:16', user: '郑工', org: '余姚市水利局', platform: 'portal', module: '方案编制', menuEntry: '调度方案-版本对比', duration: 984, status: 'outlier' },
    { id: 'VISIT-20261108-0010', occurredAt: '2026-11-08 08:59:52', user: '冯工', org: '余姚市防汛抗旱指挥部', platform: 'screen', module: '流域概览', menuEntry: '大屏-流域', duration: 1865, status: 'normal' },
    { id: 'VISIT-20261108-0011', occurredAt: '2026-11-08 08:55:30', user: '张工', org: '余姚市水利局', platform: 'mobile', module: '汛情快报', menuEntry: '快报-填报', duration: 432, status: 'normal' },
    { id: 'VISIT-20261108-0012', occurredAt: '2026-11-08 08:51:09', user: '李工', org: '余姚市防汛抗旱指挥部', platform: 'portal', module: '指令下发', menuEntry: '指令中心-历史', duration: 838, status: 'normal' },
  ]

  const PLATFORM_ACCESS = [
    { label: '统一门户（WEB）', value: 'portal', status: '已接入', color: 'green' },
    { label: '移动端', value: 'mobile', status: '数据不完整', color: 'orange' },
    { label: '大屏', value: 'screen', status: '已接入', color: 'green' },
    { label: '第三方报表', value: 'report', status: '未接入', color: 'gray' },
  ]

  function emptyForm() {
    return { keyword: '', system: '', module: '', result: '', timeRange: [] }
  }

  function emptyUsageForm() {
    return { timeRange: [], org: '', user: '', platform: '', module: '' }
  }

  const PortalOperationLogsPage = {
    name: 'PortalOperationLogsPage',
    data() {
      return {
        activeTab: 'operations',
        systemMeta: SYSTEM_META,
        resultMeta: RESULT_META,
        loginResultMap: LOGIN_RESULT_META,
        dedupMap: DEDUP_META,
        eventStatusMap: EVENT_STATUS_META,
        platformLabels: USAGE_PLATFORM_LABELS,
        platformAccess: PLATFORM_ACCESS,
        systemOptions: Object.keys(SYSTEM_META).map((key) => ({
          label: SYSTEM_META[key].label,
          value: key,
        })),
        resultOptions: [
          { label: '成功', value: 'success' },
          { label: '失败', value: 'fail' },
        ],
        platforms: USAGE_PLATFORMS,
        orgOptions: [
          { label: '余姚市水利局', value: '余姚市水利局' },
          { label: '余姚市防汛抗旱指挥部', value: '余姚市防汛抗旱指挥部' },
          { label: '余姚市河道管理中心', value: '余姚市河道管理中心' },
          { label: '余姚市水文站', value: '余姚市水文站' },
        ],
        form: emptyForm(),
        usageForm: emptyUsageForm(),
        records: RECORDS.map((record) => ({ ...record })),
        loginRecords: LOGIN_RECORDS.map((record) => ({ ...record })),
        visitRecords: VISIT_RECORDS.map((record) => ({ ...record })),
        page: { current: 1, pageSize: 10 },
        loginPage: { current: 1, pageSize: 10 },
        visitPage: { current: 1, pageSize: 10 },
        columns: [
          { title: '时间', dataIndex: 'time', width: 170 },
          { title: '所属系统', dataIndex: 'system', width: 170, slotName: 'system' },
          { title: '模块', dataIndex: 'module', width: 140 },
          { title: '操作人', dataIndex: 'operator', width: 110 },
          { title: '操作对象', dataIndex: 'object', minWidth: 180, ellipsis: true, tooltip: true },
          { title: '动作', dataIndex: 'action', width: 150 },
          { title: '结果', dataIndex: 'result', width: 90, slotName: 'result' },
          { title: '来源 IP（脱敏）', dataIndex: 'ip', width: 140 },
        ],
        loginColumns: [
          { title: '认证尝试 ID', dataIndex: 'id', width: 170, slotName: 'idCell' },
          { title: '发生时间', dataIndex: 'occurredAt', width: 180 },
          { title: '用户', dataIndex: 'user', width: 100 },
          { title: '组织快照', dataIndex: 'org', width: 200, ellipsis: true, tooltip: true },
          { title: '结果', dataIndex: 'result', width: 90, slotName: 'loginResult' },
          { title: '失败原因分类', dataIndex: 'reason', width: 150, ellipsis: true, tooltip: true },
          { title: '去重状态', dataIndex: 'dedup', width: 120, slotName: 'dedup' },
        ],
        visitColumns: [
          { title: '访问 ID', dataIndex: 'id', width: 170, slotName: 'idCell' },
          { title: '发生时间', dataIndex: 'occurredAt', width: 180 },
          { title: '用户', dataIndex: 'user', width: 100 },
          { title: '组织快照', dataIndex: 'org', width: 200, ellipsis: true, tooltip: true },
          { title: '平台', dataIndex: 'platform', width: 130, slotName: 'platform' },
          { title: '模块', dataIndex: 'module', width: 110 },
          { title: '菜单入口', dataIndex: 'menuEntry', width: 180, ellipsis: true, tooltip: true },
          { title: '有效前台时长', dataIndex: 'duration', width: 130, slotName: 'duration' },
          { title: '事件状态', dataIndex: 'status', width: 130, slotName: 'eventStatus' },
        ],
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
      }
    },
    computed: {
      moduleOptions() {
        const sources = this.form.system ? [this.form.system] : Object.keys(MODULE_MAP)
        const list = []
        sources.forEach((system) => {
          ;(MODULE_MAP[system] || []).forEach((name) => {
            if (list.indexOf(name) === -1) list.push(name)
          })
        })
        return list.map((name) => ({ label: name, value: name }))
      },
      usageModuleOptions() {
        const sources = this.usageForm.platform ? [this.usageForm.platform] : Object.keys(USAGE_MODULE_MAP)
        const list = []
        sources.forEach((platform) => {
          ;(USAGE_MODULE_MAP[platform] || []).forEach((name) => {
            if (list.indexOf(name) === -1) list.push(name)
          })
        })
        return list.map((name) => ({ label: name, value: name }))
      },
      filteredRecords() {
        const f = this.form
        const keyword = String(f.keyword || '').trim().toLowerCase()
        return this.records.filter((record) => {
          if (f.system && record.system !== f.system) return false
          if (f.module && record.module !== f.module) return false
          if (f.result && record.result !== f.result) return false
          if (keyword) {
            const operator = String(record.operator || '').toLowerCase()
            const object = String(record.object || '').toLowerCase()
            const action = String(record.action || '').toLowerCase()
            if (!operator.includes(keyword) && !object.includes(keyword) && !action.includes(keyword)) return false
          }
          if (!this.inRange(record.time, f.timeRange)) return false
          return true
        })
      },
      pagedRecords() {
        const start = (this.page.current - 1) * this.page.pageSize
        return this.filteredRecords.slice(start, start + this.page.pageSize)
      },
      filteredLogin() {
        const f = this.usageForm
        const user = String(f.user || '').trim()
        return this.loginRecords.filter((record) => {
          if (f.org && record.org !== f.org) return false
          if (user && String(record.user || '').indexOf(user) === -1) return false
          if (!this.inRange(record.occurredAt, f.timeRange)) return false
          return true
        })
      },
      pagedLogin() {
        const start = (this.loginPage.current - 1) * this.loginPage.pageSize
        return this.filteredLogin.slice(start, start + this.loginPage.pageSize)
      },
      filteredVisit() {
        const f = this.usageForm
        const user = String(f.user || '').trim()
        return this.visitRecords.filter((record) => {
          if (f.org && record.org !== f.org) return false
          if (user && String(record.user || '').indexOf(user) === -1) return false
          if (f.platform && record.platform !== f.platform) return false
          if (f.module && record.module !== f.module) return false
          if (!this.inRange(record.occurredAt, f.timeRange)) return false
          return true
        })
      },
      pagedVisit() {
        const start = (this.visitPage.current - 1) * this.visitPage.pageSize
        return this.filteredVisit.slice(start, start + this.visitPage.pageSize)
      },
    },
    watch: {
      'usageForm.platform'() {
        if (!this.usageForm.module) return
        const exists = this.usageModuleOptions.some((opt) => opt.value === this.usageForm.module)
        if (!exists) this.usageForm.module = ''
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      inRange(value, range) {
        if (!range || range.length !== 2) return true
        const day = String(value || '').slice(0, 10)
        return day >= range[0] && day <= range[1]
      },
      shortId(id) {
        const value = String(id || '')
        if (value.length <= 16) return value
        return value.slice(0, 14) + '…' + value.slice(-4)
      },
      formatDuration(seconds) {
        const total = Number(seconds) || 0
        return Math.floor(total / 60) + ' 分 ' + (total % 60) + ' 秒'
      },
      onSystemChange() {
        this.form.module = ''
      },
      onSearch() {
        this.page.current = 1
      },
      onReset() {
        this.form = emptyForm()
        this.page.current = 1
      },
      onRefresh() {
        ArcoVue.Message.success('操作记录已刷新（原型示意）')
      },
      onPageChange(page) {
        this.page.current = page
      },
      onPageSizeChange(pageSize) {
        this.page.pageSize = pageSize
        this.page.current = 1
      },
      onUsageSearch() {
        this.loginPage.current = 1
        this.visitPage.current = 1
      },
      onUsageReset() {
        this.usageForm = emptyUsageForm()
        this.loginPage.current = 1
        this.visitPage.current = 1
      },
      onUsageExport() {
        ArcoVue.Message.info('已创建异步导出任务，与查询使用同一数据范围（原型演示）')
      },
      onUsageRefresh() {
        ArcoVue.Message.success('使用明细已刷新（原型示意）')
      },
      onLoginPageChange(page) {
        this.loginPage.current = page
      },
      onLoginPageSizeChange(pageSize) {
        this.loginPage.pageSize = pageSize
        this.loginPage.current = 1
      },
      onVisitPageChange(page) {
        this.visitPage.current = page
      },
      onVisitPageSizeChange(pageSize) {
        this.visitPage.pageSize = pageSize
        this.visitPage.current = 1
      },
    },
    template: `
      <div class="list-search-table-page pol-page">
        <a-card class="general-card" :bordered="false">
          <div class="pol-page-head">
            <h2 class="pro-menu-title">操作记录</h2>
            <p class="pol-page-desc">统一查看门户各模块与其他系统的操作记录，以及登录记录和模块访问记录；不展示凭证与业务表单原文。</p>
          </div>

          <a-tabs v-model:active-key="activeTab" type="rounded" class="pol-tabs">
            <a-tab-pane key="operations" title="操作记录">
              <div class="pol-filter-row">
                <a-row class="pro-search-panel">
                  <a-col :flex="isMobile ? '100%' : 1">
                    <a-form
                      class="pro-search-form pol-filter-form"
                      :model="form"
                      :layout="isMobile ? 'vertical' : 'horizontal'"
                      :label-col-props="isMobile ? undefined : { flex: '5.5em' }"
                      :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                      label-align="left"
                    >
                      <a-row :gutter="16">
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="keyword" label="关键字">
                            <a-input
                              v-model="form.keyword"
                              placeholder="操作人 / 对象 / 动作"
                              allow-clear
                              @press-enter="onSearch"
                            />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="system" label="所属系统">
                            <a-select
                              v-model="form.system"
                              :options="systemOptions"
                              placeholder="全部系统"
                              allow-clear
                              @change="onSystemChange"
                            />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="module" label="模块">
                            <a-select
                              v-model="form.module"
                              :options="moduleOptions"
                              placeholder="全部模块"
                              allow-clear
                            />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="result" label="结果">
                            <a-select
                              v-model="form.result"
                              :options="resultOptions"
                              placeholder="全部"
                              allow-clear
                            />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="10">
                          <a-form-item field="timeRange" label="时间范围">
                            <a-range-picker v-model="form.timeRange" class="pro-field-block" />
                          </a-form-item>
                        </a-col>
                      </a-row>
                    </a-form>
                  </a-col>
                  <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
                  <a-col
                    :flex="isMobile ? '100%' : 'none'"
                    class="pro-search-actions is-collapsed"
                    :class="{ 'is-mobile': isMobile }"
                  >
                    <a-button type="primary" @click="onSearch">
                      <template #icon><icon-search /></template>查询
                    </a-button>
                    <a-button @click="onReset">
                      <template #icon><icon-refresh /></template>重置
                    </a-button>
                  </a-col>
                </a-row>
              </div>

              <div class="pro-toolbar">
                <h2 class="pro-menu-title">操作记录</h2>
                <div class="pro-toolbar-right">
                  <span class="pol-toolbar-hint">共 {{ filteredRecords.length }} 条记录 · 来源 IP 已脱敏</span>
                  <a-button @click="onRefresh">
                    <template #icon><icon-refresh /></template>刷新
                  </a-button>
                </div>
              </div>

              <a-table
                :columns="columns"
                :data="pagedRecords"
                :pagination="false"
                :bordered="false"
                :scroll="{ x: 1200 }"
                row-key="id"
              >
                <template #system="{ record }">
                  <a-tag :color="systemMeta[record.system].color" size="small">
                    {{ systemMeta[record.system].label }}
                  </a-tag>
                </template>
                <template #result="{ record }">
                  <a-tag :color="resultMeta[record.result].color" size="small">
                    {{ resultMeta[record.result].label }}
                  </a-tag>
                </template>
              </a-table>

              <div class="pro-table-footer">
                <div class="pro-table-note">数据为原型示意</div>
                <a-pagination
                  v-model:current="page.current"
                  :total="filteredRecords.length"
                  :page-size="page.pageSize"
                  show-total
                  show-page-size
                  @change="onPageChange"
                  @page-size-change="onPageSizeChange"
                />
              </div>
            </a-tab-pane>

            <a-tab-pane key="login" title="登录记录">
              <div class="pol-filter-row">
                <a-row class="pro-search-panel">
                  <a-col :flex="isMobile ? '100%' : 1">
                    <a-form
                      class="pro-search-form pol-filter-form"
                      :model="usageForm"
                      :layout="isMobile ? 'vertical' : 'horizontal'"
                      :label-col-props="isMobile ? undefined : { flex: '5.5em' }"
                      :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                      label-align="left"
                    >
                      <a-row :gutter="16">
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="timeRange" label="时间">
                            <a-range-picker v-model="usageForm.timeRange" class="pro-field-block" />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="org" label="组织">
                            <a-select v-model="usageForm.org" :options="orgOptions" placeholder="全部" allow-clear />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="user" label="用户">
                            <a-input v-model="usageForm.user" placeholder="姓名或账号" allow-clear @press-enter="onUsageSearch" />
                          </a-form-item>
                        </a-col>
                      </a-row>
                    </a-form>
                  </a-col>
                  <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
                  <a-col
                    :flex="isMobile ? '100%' : 'none'"
                    class="pro-search-actions is-collapsed"
                    :class="{ 'is-mobile': isMobile }"
                  >
                    <a-button type="primary" @click="onUsageSearch">
                      <template #icon><icon-search /></template>查询
                    </a-button>
                    <a-button @click="onUsageReset">
                      <template #icon><icon-refresh /></template>重置
                    </a-button>
                    <a-button @click="onUsageExport">
                      <template #icon><icon-download /></template>导出
                    </a-button>
                  </a-col>
                </a-row>
              </div>

              <a-alert class="pol-tab-alert" type="info" show-icon :closable="false">
                匿名失败只计入次数与成功率，不增加人数或活跃。
              </a-alert>
              <div class="pro-toolbar">
                <h2 class="pro-menu-title">登录记录</h2>
                <div class="pro-toolbar-right">
                  <span class="pol-toolbar-hint">数据范围与上方筛选一致</span>
                  <a-button @click="onUsageRefresh">
                    <template #icon><icon-refresh /></template>刷新
                  </a-button>
                </div>
              </div>
              <a-table
                :columns="loginColumns"
                :data="pagedLogin"
                :bordered="false"
                :pagination="false"
                :scroll="{ x: 1010 }"
                row-key="id"
              >
                <template #idCell="{ record }">
                  <span class="pol-id-cell">{{ shortId(record.id) }}</span>
                </template>
                <template #loginResult="{ record }">
                  <a-tag :color="loginResultMap[record.result].color" size="small">{{ loginResultMap[record.result].label }}</a-tag>
                </template>
                <template #dedup="{ record }">
                  <a-tag :color="dedupMap[record.dedup].color" size="small">{{ dedupMap[record.dedup].label }}</a-tag>
                </template>
              </a-table>
              <div class="pro-table-footer">
                <div class="pro-table-note">共 {{ filteredLogin.length }} 条 · 数据为原型示意</div>
                <a-pagination
                  v-model:current="loginPage.current"
                  :total="filteredLogin.length"
                  :page-size="loginPage.pageSize"
                  show-total
                  show-page-size
                  @change="onLoginPageChange"
                  @page-size-change="onLoginPageSizeChange"
                />
              </div>
            </a-tab-pane>

            <a-tab-pane key="visit" title="模块访问记录">
              <div class="pol-filter-row">
                <a-row class="pro-search-panel">
                  <a-col :flex="isMobile ? '100%' : 1">
                    <a-form
                      class="pro-search-form pol-filter-form"
                      :model="usageForm"
                      :layout="isMobile ? 'vertical' : 'horizontal'"
                      :label-col-props="isMobile ? undefined : { flex: '5.5em' }"
                      :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                      label-align="left"
                    >
                      <a-row :gutter="16">
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="timeRange" label="时间">
                            <a-range-picker v-model="usageForm.timeRange" class="pro-field-block" />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="org" label="组织">
                            <a-select v-model="usageForm.org" :options="orgOptions" placeholder="全部" allow-clear />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="user" label="用户">
                            <a-input v-model="usageForm.user" placeholder="姓名或账号" allow-clear @press-enter="onUsageSearch" />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="platform" label="平台">
                            <a-select v-model="usageForm.platform" :options="platforms" placeholder="全部" allow-clear />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="module" label="模块">
                            <a-select v-model="usageForm.module" :options="usageModuleOptions" placeholder="全部模块" allow-clear />
                          </a-form-item>
                        </a-col>
                      </a-row>
                    </a-form>
                  </a-col>
                  <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
                  <a-col
                    :flex="isMobile ? '100%' : 'none'"
                    class="pro-search-actions is-collapsed"
                    :class="{ 'is-mobile': isMobile }"
                  >
                    <a-button type="primary" @click="onUsageSearch">
                      <template #icon><icon-search /></template>查询
                    </a-button>
                    <a-button @click="onUsageReset">
                      <template #icon><icon-refresh /></template>重置
                    </a-button>
                    <a-button @click="onUsageExport">
                      <template #icon><icon-download /></template>导出
                    </a-button>
                  </a-col>
                </a-row>
              </div>

              <a-alert class="pol-tab-alert" type="info" show-icon :closable="false">
                同模块多菜单入口按模块归并；时长只累计有效前台可见区间。
              </a-alert>
              <div class="pro-toolbar">
                <h2 class="pro-menu-title">模块访问记录</h2>
                <div class="pro-toolbar-right">
                  <span class="pol-toolbar-hint">数据范围与上方筛选一致</span>
                  <a-button @click="onUsageRefresh">
                    <template #icon><icon-refresh /></template>刷新
                  </a-button>
                </div>
              </div>
              <a-table
                :columns="visitColumns"
                :data="pagedVisit"
                :bordered="false"
                :pagination="false"
                :scroll="{ x: 1330 }"
                row-key="id"
              >
                <template #idCell="{ record }">
                  <span class="pol-id-cell">{{ shortId(record.id) }}</span>
                </template>
                <template #platform="{ record }">{{ platformLabels[record.platform] }}</template>
                <template #duration="{ record }">{{ formatDuration(record.duration) }}</template>
                <template #eventStatus="{ record }">
                  <a-tag :color="eventStatusMap[record.status].color" size="small">{{ eventStatusMap[record.status].label }}</a-tag>
                </template>
              </a-table>
              <div class="pro-table-footer">
                <div class="pro-table-note">共 {{ filteredVisit.length }} 条 · 数据为原型示意</div>
                <a-pagination
                  v-model:current="visitPage.current"
                  :total="filteredVisit.length"
                  :page-size="visitPage.pageSize"
                  show-total
                  show-page-size
                  @change="onVisitPageChange"
                  @page-size-change="onVisitPageSizeChange"
                />
              </div>
            </a-tab-pane>
          </a-tabs>
        </a-card>

        <a-card v-if="activeTab !== 'operations'" class="general-card pol-quality-card" :bordered="false">
          <h3 class="pol-section-title">数据质量说明</h3>
          <a-descriptions :column="isMobile ? 1 : 2" size="medium">
            <a-descriptions-item label="事件发生截至时间">2026-11-08 09:00</a-descriptions-item>
            <a-descriptions-item label="接收截至时间">2026-11-08 09:06</a-descriptions-item>
            <a-descriptions-item label="平台接入状态" :span="isMobile ? 1 : 2">
              <a-space wrap :size="8">
                <a-tag
                  v-for="item in platformAccess"
                  :key="item.value"
                  :color="item.color"
                  size="small"
                >{{ item.label }} {{ item.status }}</a-tag>
              </a-space>
            </a-descriptions-item>
            <a-descriptions-item label="缺报提示" :span="isMobile ? 1 : 2">
              移动端 2026-11-08 08:55–09:00 批次缺报 1 批，待补报。
            </a-descriptions-item>
          </a-descriptions>
          <a-alert class="pol-quality-alert" type="warning" show-icon :closable="false">
            缺报显示未接入/数据不完整，不以 0 代替。
          </a-alert>
        </a-card>

        <p class="pol-page-note">注：数据为原型示意；不展示按钮、API、请求体与业务表单内容。</p>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'portal/operation-logs',
    title: '操作记录',
    breadcrumb: true,
    pageComponent: PortalOperationLogsPage,
  })
})()
