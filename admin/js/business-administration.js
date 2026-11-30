;(function () {
  const DICT_STATUS = {
    enabled: { label: '启用', color: 'green' },
    disabled: { label: '停用', color: 'gray' },
  }

  // 原型示意数据：基础字典与字典项
  const MOCK_DICTS = [
    {
      id: 'DICT-STAGE',
      type: '阶段类型',
      status: 'enabled',
      updatedAt: '2026-09-12 09:30',
      items: [
        { code: 'STAGE-01', name: '预报预警', sort: 1, status: 'enabled' },
        { code: 'STAGE-02', name: '预演分析', sort: 2, status: 'enabled' },
        { code: 'STAGE-03', name: '方案生成', sort: 3, status: 'enabled' },
        { code: 'STAGE-04', name: '调度执行', sort: 4, status: 'enabled' },
        { code: 'STAGE-05', name: '复盘评估', sort: 5, status: 'enabled' },
        { code: 'STAGE-06', name: '应急响应', sort: 6, status: 'enabled' },
      ],
    },
    {
      id: 'DICT-FEEDBACK',
      type: '反馈类型',
      status: 'enabled',
      updatedAt: '2026-09-18 14:05',
      items: [
        { code: 'FB-01', name: '执行确认', sort: 1, status: 'enabled' },
        { code: 'FB-02', name: '执行偏差', sort: 2, status: 'enabled' },
        { code: 'FB-03', name: '异常上报', sort: 3, status: 'enabled' },
        { code: 'FB-04', name: '完成反馈', sort: 4, status: 'enabled' },
      ],
    },
    {
      id: 'DICT-METRIC',
      type: '指标分类',
      status: 'enabled',
      updatedAt: '2026-10-08 11:20',
      items: [
        { code: 'METRIC-01', name: '水位', sort: 1, status: 'enabled' },
        { code: 'METRIC-02', name: '流量', sort: 2, status: 'enabled' },
        { code: 'METRIC-03', name: '库容', sort: 3, status: 'enabled' },
        { code: 'METRIC-04', name: '降雨', sort: 4, status: 'enabled' },
        { code: 'METRIC-05', name: '工情', sort: 5, status: 'enabled' },
        { code: 'METRIC-06', name: '设备状态', sort: 6, status: 'enabled' },
        { code: 'METRIC-07', name: '预警等级', sort: 7, status: 'enabled' },
        { code: 'METRIC-08', name: '调度指令', sort: 8, status: 'enabled' },
      ],
    },
  ]

  const BusinessAdministrationPage = {
    name: 'BusinessAdministrationPage',
    data() {
      return {
        dictStatusMap: DICT_STATUS,
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,

        dictList: MOCK_DICTS,
        dictColumns: [
          { title: '字典类型', dataIndex: 'type', width: 160 },
          { title: '字典项数', dataIndex: 'items', width: 100, slotName: 'itemCount' },
          { title: '状态', dataIndex: 'status', width: 100, slotName: 'status' },
          { title: '更新时间', dataIndex: 'updatedAt', width: 170 },
          { title: '操作', dataIndex: 'operations', width: 140, slotName: 'operations' },
        ],
        dictItemColumns: [
          { title: '字典项编码', dataIndex: 'code', width: 140 },
          { title: '字典项名称', dataIndex: 'name' },
          { title: '排序', dataIndex: 'sort', width: 80 },
          { title: '状态', dataIndex: 'status', width: 100, slotName: 'status' },
        ],
        dictDrawerVisible: false,
        dictDetail: null,

        apiForm: { batch: '', task: '', platform: '', range: [] },
        platformOptions: [
          { label: '统一门户', value: 'portal' },
          { label: '预报模型', value: 'forecast' },
          { label: '调度模型', value: 'dispatch' },
          { label: '水情数据平台', value: 'hydro' },
        ],
      }
    },
    computed: {
      drawerWidth() {
        return this.isMobile ? '100%' : 560
      },
      dictDrawerTitle() {
        return this.dictDetail ? this.dictDetail.type + ' · 字典项' : '字典项'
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
      // 基础字典与接口异常
      openDictionary(record) {
        this.dictDetail = record
        this.dictDrawerVisible = true
      },
      closeDictionary() {
        this.dictDrawerVisible = false
      },
      onViewApiErrors() {
        ArcoVue.Message.info('第 30 屏消息与接口异常中心不在本次调度原型范围')
      },
    },
    // 接口异常筛选表：两列一行，超宽屏四列一行，避免时间范围选择器被压缩
    template: `
      <div class="list-search-table-page">
        <a-card class="general-card pro-page-card bizadmin-head-card">
          <div class="bizadmin-head">
            <h2 class="bizadmin-head-title">基础配置</h2>
          </div>
        </a-card>

        <a-card class="general-card bizadmin-main-card">
          <div class="bizadmin-section-head">
            <h3 class="bizadmin-section-title">基础字典</h3>
          </div>

          <a-table
            :columns="dictColumns"
            :data="dictList"
            :bordered="false"
            :pagination="false"
            row-key="id"
          >
            <template #itemCount="{ record }">{{ record.items.length }} 项</template>
            <template #status="{ record }">
              <a-tag :color="dictStatusMap[record.status].color" size="small">
                {{ dictStatusMap[record.status].label }}
              </a-tag>
            </template>
            <template #operations="{ record }">
              <a-button type="text" size="small" @click="openDictionary(record)">查看字典项</a-button>
            </template>
          </a-table>

          <div class="pro-table-footer">
            <div class="pro-table-note">共 {{ dictList.length }} 类基础字典</div>
          </div>

          <div class="bizadmin-api-panel">
            <div class="bizadmin-section-head">
              <h3 class="bizadmin-section-title">接口异常入口</h3>
            </div>
            <a-row class="pro-search-panel pro-search-panel--single">
              <a-col :flex="isMobile ? '100%' : 1">
                <a-form
                  class="pro-search-form is-collapsed"
                  :model="apiForm"
                  :layout="isMobile ? 'vertical' : 'horizontal'"
                  :label-col-props="isMobile ? undefined : { flex: '6em' }"
                  :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                  label-align="left"
                >
                  <a-row :gutter="16">
                    <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xxl="6">
                      <a-form-item field="batch" label="业务调度">
                        <a-input v-model="apiForm.batch" placeholder="请输入业务调度" allow-clear />
                      </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xxl="6">
                      <a-form-item field="task" label="模型任务">
                        <a-input v-model="apiForm.task" placeholder="请输入模型任务" allow-clear />
                      </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xxl="6">
                      <a-form-item field="platform" label="来源平台">
                        <a-select
                          v-model="apiForm.platform"
                          :options="platformOptions"
                          placeholder="全部"
                          allow-clear
                        />
                      </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xxl="6">
                      <a-form-item field="range" label="时间范围">
                        <a-range-picker v-model="apiForm.range" class="pro-field-block" />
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
                <a-button type="primary" @click="onViewApiErrors">
                  <template #icon><icon-exclamation-circle /></template>查看接口异常
                </a-button>
              </a-col>
            </a-row>
          </div>
        </a-card>

        <div class="bizadmin-footnote">注：数据为原型示意；配置项边界待确认</div>

        <a-drawer
          v-if="dictDrawerVisible"
          :visible="true"
          :title="dictDrawerTitle"
          :width="drawerWidth"
          unmount-on-close
          @cancel="closeDictionary"
        >
          <div class="bizadmin-drawer">
            <a-table
              v-if="dictDetail"
              :columns="dictItemColumns"
              :data="dictDetail.items"
              :bordered="false"
              :pagination="false"
              row-key="code"
            >
              <template #status="{ record }">
                <a-tag :color="dictStatusMap[record.status].color" size="small">
                  {{ dictStatusMap[record.status].label }}
                </a-tag>
              </template>
            </a-table>
            <p class="bizadmin-note">字典项为原型示意。</p>
          </div>
          <template #footer>
            <a-button @click="closeDictionary">关闭</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'business/administration',
    title: '基础配置',
    pageComponent: BusinessAdministrationPage,
    breadcrumb: true,
  })
})()
