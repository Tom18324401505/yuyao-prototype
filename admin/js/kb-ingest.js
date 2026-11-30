;(function () {
  const mock = window.KbMock

  const Page = {
    name: 'KbIngestPage',
    data() {
      return {
        domains: mock.domains,
        tasks: [
          { id: 'ING-01', name: '姚江平原排涝调度规程（2026 版）.pdf', domain: 'dispatch', status: '切片完成', progress: 100 },
          { id: 'ING-02', name: '北排运维手册.docx', domain: 'ops', status: '解析中', progress: 62 },
        ],
        form: {
          name: '',
          domain: 'dispatch',
          version: '',
          baseTm: '',
        },
        slices: [
          { id: 'S1', title: '第3章 启闭条件', chars: 860, selected: true },
          { id: 'S2', title: '第3.2条 泵站联动', chars: 420, selected: true },
          { id: 'S3', title: '第4章 泄量约束', chars: 510, selected: false },
        ],
      }
    },
    methods: {
      pickFile() {
        ArcoVue.Message.info('原型示意：暂不拉起真实文件选择')
      },
      submit() {
        if (!this.form.name || !this.form.version || !this.form.baseTm) {
          ArcoVue.Message.warning('请填写文档名称、版本与基准时点 BASE_TM')
          return
        }
        ArcoVue.Message.success('已提交待核验队列（原型）')
        window.location.href = 'kb-clause-review.html'
      },
      domainName(key) {
        return (mock.domains.find((d) => d.key === key) || {}).name || key
      },
    },
    template: `
      <div class="kb-ingest-page">
        <a-row :gutter="16">
          <a-col :xs="24" :lg="10">
            <a-card class="general-card" title="新建入库" :bordered="false">
              <a-form :model="form" layout="vertical">
                <a-form-item label="文档名称" required>
                  <a-input v-model="form.name" placeholder="请输入文档名称" />
                </a-form-item>
                <a-form-item label="知识分类" required>
                  <a-select v-model="form.domain">
                    <a-option v-for="d in domains" :key="d.key" :value="d.key">{{ d.name }}</a-option>
                  </a-select>
                </a-form-item>
                <a-form-item label="版本" required>
                  <a-input v-model="form.version" placeholder="如 v1.0" />
                </a-form-item>
                <a-form-item label="基准时点 BASE_TM" required>
                  <a-input v-model="form.baseTm" placeholder="如 2026-04-01" />
                </a-form-item>
                <a-form-item label="文件">
                  <a-button long @click="pickFile">上传 PDF / Word / 表格</a-button>
                </a-form-item>
                <a-button type="primary" long @click="submit">提交待核验</a-button>
              </a-form>
            </a-card>
          </a-col>
          <a-col :xs="24" :lg="14">
            <a-card class="general-card" title="切片预览" :bordered="false">
              <a-table
                row-key="id"
                :bordered="false"
                :pagination="false"
                :data="slices"
                :columns="[
                  { title: '选用', slotName: 'sel', width: 70 },
                  { title: '章节', dataIndex: 'title' },
                  { title: '字数', dataIndex: 'chars', width: 90 },
                ]"
              >
                <template #sel="{ record }">
                  <a-checkbox v-model="record.selected" />
                </template>
              </a-table>
            </a-card>
            <a-card class="general-card" title="入库任务" :bordered="false" style="margin-top:16px">
              <a-table
                row-key="id"
                :bordered="false"
                :pagination="false"
                :data="tasks"
                :columns="[
                  { title: '任务', dataIndex: 'name', ellipsis: true },
                  { title: '分类', slotName: 'domain', width: 100 },
                  { title: '状态', dataIndex: 'status', width: 100 },
                  { title: '进度', slotName: 'progress', width: 140 },
                ]"
              >
                <template #domain="{ record }">{{ domainName(record.domain) }}</template>
                <template #progress="{ record }">
                  <a-progress :percent="record.progress" size="small" />
                </template>
              </a-table>
            </a-card>
          </a-col>
        </a-row>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/ingest',
    title: '文档采集与切片',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
