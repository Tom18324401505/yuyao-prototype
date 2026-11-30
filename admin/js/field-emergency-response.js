;(function () {
  const D = window.FieldWorkData
  const cfg = window.FieldWorkPage || { pageKey: 'field/response', title: '应急响应' }

  const LEVEL_OPTIONS = [
    { label: 'Ⅳ级（蓝色）', value: 'Ⅳ' },
    { label: 'Ⅲ级（黄色）', value: 'Ⅲ' },
    { label: 'Ⅱ级（橙色）', value: 'Ⅱ' },
    { label: 'Ⅰ级（红色）', value: 'Ⅰ' },
  ]

  const MEASURE_STATUS = {
    done: { label: '已完成', color: 'green' },
    doing: { label: '推进中', color: 'arcoblue' },
    pending: { label: '未开始', color: 'gray' },
  }

  // 原型示意数据：响应过程与措施落实情况用于演示，不代表真实调度指令
  const SEED_CURRENT = {
    level: 'Ⅲ',
    command: '余防指〔2026〕18号',
    startTime: '2026-11-26 06:00',
    commander: '市防指常务副指挥长',
    dutyUnit: '市防指办（应急管理局）',
    basis: '姚江上游控制断面超警，气象预报未来 24 小时仍有 20～40 mm 降雨',
    active: true,
  }

  const SEED_HISTORY = [
    { time: '2026-11-25 16:00', level: 'Ⅳ', text: '启动防汛防台Ⅳ级应急响应', note: '余防指〔2026〕17号 · 预计未来 24 小时面雨量 50 mm 以上', tone: 'warning' },
    { time: '2026-11-26 06:00', level: 'Ⅲ', text: '应急响应升级为Ⅲ级', note: '余防指〔2026〕18号 · 姚江上游控制断面水位超警', tone: 'danger' },
  ]

  const SEED_MEASURES = [
    { id: 'm-1', category: '监测预警', requirement: '加密水雨情监测，重点站点 1 小时一报', owner: '市水文站', deadline: '2026-11-26 08:00', status: 'done', feedback: '监测频次已调整为 1 小时一报，超警信息即时推送', feedbackTime: '2026-11-26 07:30' },
    { id: 'm-2', category: '工程调度', requirement: '四明湖水库按 80 m³/s 预泄，腾出防洪库容', owner: '市水利局', deadline: '2026-11-26 10:00', status: 'doing', feedback: '已下达调度指令，当前下泄流量 65 m³/s', feedbackTime: '2026-11-26 09:10' },
    { id: 'm-3', category: '人员转移', requirement: '小流域山洪危险区人员按预案转移', owner: '梁弄镇、大岚镇', deadline: '2026-11-26 12:00', status: 'doing', feedback: '已转移 186 人，剩余人员正在组织转移', feedbackTime: '2026-11-26 10:20' },
    { id: 'm-4', category: '抢险准备', requirement: '抢险队伍、物资前置到重点堤段', owner: '市应急管理局', deadline: '2026-11-26 10:00', status: 'done', feedback: '2 支抢险队伍、3 台排涝设备已前置到位', feedbackTime: '2026-11-26 09:40' },
    { id: 'm-5', category: '值班值守', requirement: '市防指办 24 小时双岗值班，领导带班', owner: '市防指办', deadline: '2026-11-26 08:00', status: 'done', feedback: '值班表已调整，双岗值班已落实', feedbackTime: '2026-11-26 07:50' },
  ]

  const clone = (value) => JSON.parse(JSON.stringify(value))

  const ResponsePage = {
    name: 'ResponsePage',
    mixins: [D.narrowMixin],
    data() {
      return {
        levelOptions: LEVEL_OPTIONS,
        statusMap: MEASURE_STATUS,
        current: clone(SEED_CURRENT),
        history: clone(SEED_HISTORY),
        measures: clone(SEED_MEASURES),
        levelModalVisible: false,
        levelForm: { level: 'Ⅲ', basis: '', time: '', commander: '', note: '' },
        feedbackVisible: false,
        feedbackTargetId: '',
        feedbackForm: { status: 'doing', feedback: '' },
      }
    },
    computed: {
      active() {
        return this.current.active
      },
      durationHours() {
        if (!this.active) return 0
        return D.hoursBetween(this.current.startTime)
      },
      doneCount() {
        return this.measures.filter((item) => item.status === 'done').length
      },
      stats() {
        return [
          { label: '当前响应等级', value: this.active ? this.current.level + '级' : '已结束', unit: '', extra: this.active ? this.current.command : '响应已解除', tone: this.active ? 'danger' : 'success' },
          { label: '响应时长', value: this.active ? this.durationHours : 0, unit: 'h', extra: '自 ' + this.current.startTime + ' 起', tone: 'warning' },
          { label: '措施落实', value: this.doneCount + '/' + this.measures.length, unit: '', extra: '已完成 / 全部措施', tone: 'primary' },
          { label: '转移人员', value: 186, unit: '人', extra: '小流域山洪危险区累计转移', tone: 'success' },
        ]
      },
      measureColumns() {
        return [
          { title: '类别', dataIndex: 'category', width: 100, slotName: 'category' },
          { title: '措施要求', dataIndex: 'requirement', minWidth: 250 },
          { title: '责任单位', dataIndex: 'owner', width: 150 },
          { title: '完成时限', dataIndex: 'deadline', width: 150 },
          { title: '完成情况', dataIndex: 'status', width: 100, slotName: 'status' },
          { title: '反馈时间', dataIndex: 'feedbackTime', width: 150, slotName: 'feedbackTime' },
          { title: '操作', dataIndex: 'operations', width: 80, fixed: 'right', slotName: 'operations' },
        ]
      },
      measureScrollX() {
        return 980
      },
    },
    methods: {
      levelClass(level) {
        return 'is-' + level
      },
      openLevelModal() {
        this.levelForm = {
          level: this.current.level,
          basis: this.current.basis,
          time: D.nowStamp(),
          commander: this.current.commander,
          note: '',
        }
        this.levelModalVisible = true
      },
      saveLevel() {
        const form = this.levelForm
        if (!form.level) {
          ArcoVue.Message.warning('请选择响应等级')
          return
        }
        if (!String(form.basis || '').trim()) {
          ArcoVue.Message.warning('请填写启动或调整依据')
          return
        }
        if (!form.time) {
          ArcoVue.Message.warning('请选择生效时间')
          return
        }
        this.current.level = form.level
        this.current.startTime = form.time
        this.current.basis = String(form.basis).trim()
        this.current.commander = String(form.commander || '').trim() || this.current.commander
        this.current.active = true
        this.history.push({
          time: form.time,
          level: form.level,
          text: '应急响应调整为' + form.level + '级',
          note: String(form.basis).trim() + (form.note ? ' · ' + form.note : ''),
          tone: form.level === 'Ⅰ' || form.level === 'Ⅱ' ? 'danger' : 'warning',
        })
        this.levelModalVisible = false
        ArcoVue.Message.success('响应等级已更新为' + form.level + '级')
      },
      endResponse() {
        if (!this.active) return
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          modalClass: 'pro-confirm-modal',
          width: 400,
          title: '结束应急响应',
          content: '确定结束当前' + this.current.level + '级应急响应？结束后响应历时停止累计。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.current.active = false
            this.history.push({
              time: D.nowStamp(),
              level: '—',
              text: '应急响应结束',
              note: '市防指研判汛情趋缓，决定结束响应',
              tone: 'success',
            })
            ArcoVue.Message.success('应急响应已结束')
          },
        })
      },
      openFeedback(record) {
        this.feedbackTargetId = record.id
        this.feedbackForm = { status: record.status, feedback: record.feedback || '' }
        this.feedbackVisible = true
      },
      saveFeedback() {
        const target = this.measures.find((item) => item.id === this.feedbackTargetId)
        if (!target) return
        if (!String(this.feedbackForm.feedback || '').trim()) {
          ArcoVue.Message.warning('请填写反馈说明')
          return
        }
        target.status = this.feedbackForm.status
        target.feedback = String(this.feedbackForm.feedback).trim()
        target.feedbackTime = D.nowStamp()
        this.feedbackVisible = false
        ArcoVue.Message.success('措施落实情况已反馈')
      },
    },
    template: `
      <div class="fw-page fw-response">
        <a-card class="general-card pro-page-card">
          <div class="fw-stats">
            <div v-for="(s, index) in stats" :key="index" class="fw-stat" :class="s.tone ? 'is-' + s.tone : ''">
              <span class="fw-stat-label"><i class="fw-stat-dot"></i>{{ s.label }}</span>
              <span class="fw-stat-value">{{ s.value }}<em>{{ s.unit }}</em></span>
              <span class="fw-stat-extra">{{ s.extra }}</span>
            </div>
          </div>
        </a-card>

        <a-card class="general-card pro-page-card">
          <div class="fw-response-banner">
            <div class="fw-response-main">
              <span class="fw-response-label">当前响应</span>
              <span class="fw-level" :class="active ? levelClass(current.level) : 'is-none'">{{ active ? current.level + '级' : '已结束' }}</span>
              <div class="fw-response-meta">
                <span>命令：<b>{{ current.command }}</b></span>
                <span>启动：<b>{{ current.startTime }}</b></span>
                <span>指挥长：<b>{{ current.commander }}</b></span>
                <span>值班：<b>{{ current.dutyUnit }}</b></span>
                <span v-if="active">已持续：<b>{{ durationHours }} h</b></span>
              </div>
            </div>
            <div class="fw-card-extra">
              <a-button @click="openLevelModal">{{ active ? '调整等级' : '启动响应' }}</a-button>
              <a-button status="danger" :disabled="!active" @click="endResponse">结束响应</a-button>
            </div>
          </div>
          <div class="fw-tip">响应依据：{{ current.basis }}</div>
        </a-card>

        <a-card class="general-card pro-page-card">
          <div class="fw-card-head">
            <h3 class="fw-card-title">响应历程</h3>
          </div>
          <div v-if="history.length" class="fw-timeline">
            <div v-for="(item, index) in history" :key="index" class="fw-timeline-item" :class="'is-' + item.tone">
              <div class="fw-timeline-time">{{ item.time }}</div>
              <div class="fw-timeline-text">{{ item.text }}</div>
              <div class="fw-timeline-note">{{ item.note }}</div>
            </div>
          </div>
          <a-empty v-else description="暂无响应记录" />
        </a-card>

        <a-card class="general-card pro-page-card">
          <div class="fw-card-head">
            <h3 class="fw-card-title">措施落实<span class="fw-count">{{ doneCount }}/{{ measures.length }} 已完成</span></h3>
          </div>
          <a-table
            :columns="measureColumns"
            :data="measures"
            :pagination="false"
            :bordered="false"
            :scroll="{ x: measureScrollX }"
            row-key="id"
          >
            <template #category="{ record }">
              <a-tag color="arcoblue" size="small">{{ record.category }}</a-tag>
            </template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">{{ statusMap[record.status].label }}</a-tag>
            </template>
            <template #feedbackTime="{ record }">{{ record.feedbackTime || '—' }}</template>
            <template #operations="{ record }">
              <a-button type="text" size="small" @click="openFeedback(record)">反馈</a-button>
            </template>
          </a-table>
        </a-card>

        <a-modal v-model:visible="levelModalVisible" :title="active ? '调整响应等级' : '启动应急响应'" :width="isNarrow ? '96%' : 560" unmount-on-close :mask-closable="false">
          <a-form :model="levelForm" layout="vertical">
            <a-form-item label="响应等级" required>
              <a-select v-model="levelForm.level" :options="levelOptions" />
            </a-form-item>
            <a-form-item label="启动 / 调整依据" required>
              <a-textarea v-model="levelForm.basis" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="如：姚江上游控制断面超警，气象预报仍有强降雨" />
            </a-form-item>
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12">
                <a-form-item label="生效时间" required>
                  <a-date-picker v-model="levelForm.time" show-time value-format="YYYY-MM-DD HH:mm" style="width: 100%" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="指挥长">
                  <a-input v-model="levelForm.commander" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="备注">
              <a-input v-model="levelForm.note" placeholder="可填写响应命令文号或补充说明" allow-clear />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="levelModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveLevel">确定</a-button>
          </template>
        </a-modal>

        <a-modal v-model:visible="feedbackVisible" title="措施落实反馈" :width="isNarrow ? '96%' : 520" unmount-on-close :mask-closable="false">
          <a-form :model="feedbackForm" layout="vertical">
            <a-form-item label="完成情况" required>
              <a-select v-model="feedbackForm.status">
                <a-option value="done">已完成</a-option>
                <a-option value="doing">推进中</a-option>
                <a-option value="pending">未开始</a-option>
              </a-select>
            </a-form-item>
            <a-form-item label="反馈说明" required>
              <a-textarea v-model="feedbackForm.feedback" :auto-size="{ minRows: 3, maxRows: 5 }" placeholder="填写落实情况、存在问题与下一步安排" />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="feedbackVisible = false">取消</a-button>
            <a-button type="primary" @click="saveFeedback">提交反馈</a-button>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: ResponsePage,
    breadcrumb: true,
  })
})()
