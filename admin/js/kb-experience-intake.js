;(function () {
  const KB_INTAKE_KEY = 'yy.kb.experienceIntake.v1'
  const SEED = [
    {
      id: 'E1',
      event: '2021·烟花',
      summary: '北排提前开机对丈亭峰值影响的经验摘要',
      detail: '台风「烟花」期间，乐安湖、泗门及陶家路等北排通道提前 0.25 m 开机强排，有效缓解姚江干流及丈亭段高潮顶托压力。',
      target: '历史场景',
      status: 'pending',
      pushedBy: '王立群',
      pushedAt: '2026-08-15 10:00',
    },
    {
      id: 'E2',
      event: '演练-2026春',
      summary: '潮位缺测导致计算失败的排障要点',
      detail: '镇海站或陶家路潮位站遥测中断时，需优先切至主备潮位源核验高程基准后再提交模拟，避免默认填零导致外排偏大。',
      target: '工程运维',
      status: 'pending',
      pushedBy: '陈工',
      pushedAt: '2026-05-12 14:20',
    },
  ]

  function loadList() {
    try {
      const raw = JSON.parse(localStorage.getItem(KB_INTAKE_KEY) || 'null')
      if (Array.isArray(raw) && raw.length) return raw
    } catch (_) { /* ignore */ }
    const copy = JSON.parse(JSON.stringify(SEED))
    try { localStorage.setItem(KB_INTAKE_KEY, JSON.stringify(copy)) } catch (_) { /* ignore */ }
    return copy
  }

  function saveList(list) {
    try { localStorage.setItem(KB_INTAKE_KEY, JSON.stringify(list || [])) } catch (_) { /* ignore */ }
  }

  const STATUS_META = {
    pending: { label: '待审核', color: 'arcoblue' },
    approved: { label: '已入库', color: 'green' },
    rejected: { label: '已退回', color: 'orange' },
  }

  const Page = {
    name: 'kb-experience-intakePage',
    data() {
      return {
        list: loadList(),
        statusFilter: 'all',
        detailModal: null,
        statusMeta: STATUS_META,
      }
    },
    computed: {
      filteredList() {
        if (this.statusFilter === 'all') return this.list
        return (this.list || []).filter((x) => (x.status || 'pending') === this.statusFilter)
      },
    },
    methods: {
      persist() { saveList(this.list) },
      openDetail(record) { this.detailModal = record },
      approve(record) {
        record.status = 'approved'
        this.persist()
        ArcoVue.Message.success(`「${record.event}」经验候选已审核入库`)
      },
      reject(record) {
        record.status = 'rejected'
        this.persist()
        ArcoVue.Message.info(`「${record.event}」经验候选已退回`)
      },
      goSourceReplay(record) {
        if (!record || !record.replayId) return
        location.href = `./forecast2-replay.html?replay=${encodeURIComponent(record.replayId)}&_v=20261223.02`
      },
    },
    template: `
      <div class="kb-experience-intake-page">
        <a-card class="general-card" :bordered="false">
          <template #title>复盘经验回流审核（共 {{ filteredList.length }} 条）</template>
          <template #extra>
            <a-radio-group v-model="statusFilter" type="button" size="small">
              <a-radio value="all">全部</a-radio>
              <a-radio value="pending">待审核</a-radio>
              <a-radio value="approved">已入库</a-radio>
              <a-radio value="rejected">已退回</a-radio>
            </a-radio-group>
          </template>
          <a-table row-key="id" :bordered="false" :data="filteredList" size="small">
            <template #columns>
              <a-table-column title="来源场次" data-index="event" :width="175" />
              <a-table-column title="经验摘要" data-index="summary" ellipsis tooltip />
              <a-table-column title="建议入库" data-index="target" :width="104">
                <template #cell="{ record }">
                  <a-tag size="small" color="cyan">{{ record.target || '历史场景' }}</a-tag>
                </template>
              </a-table-column>
              <a-table-column title="推送人 / 时间" :width="165">
                <template #cell="{ record }">{{ record.pushedBy || '王立群' }} · {{ (record.pushedAt || '—').slice(5, 16) }}</template>
              </a-table-column>
              <a-table-column title="状态" :width="86">
                <template #cell="{ record }">
                  <a-tag size="small" :color="(statusMeta[record.status || 'pending'] || {}).color || 'gray'">
                    {{ (statusMeta[record.status || 'pending'] || {}).label || '待审核' }}
                  </a-tag>
                </template>
              </a-table-column>
              <a-table-column title="操作" :width="210" align="right">
                <template #cell="{ record }">
                  <a-space size="mini">
                    <a-button type="text" size="mini" @click="openDetail(record)">详情</a-button>
                    <a-button v-if="record.replayId" type="text" size="mini" @click="goSourceReplay(record)">原复盘</a-button>
                    <a-button v-if="(record.status || 'pending') === 'pending'" type="text" size="mini" @click="approve(record)">入库</a-button>
                    <a-button v-if="(record.status || 'pending') === 'pending'" type="text" size="mini" status="warning" @click="reject(record)">退回</a-button>
                  </a-space>
                </template>
              </a-table-column>
            </template>
          </a-table>
        </a-card>

        <a-modal :visible="Boolean(detailModal)" :title="detailModal ? ('经验候选详情 · ' + detailModal.event) : ''" width="620px" :footer="false" @cancel="detailModal = null">
          <template v-if="detailModal">
            <a-descriptions :column="2" bordered size="small">
              <a-descriptions-item label="来源场次">{{ detailModal.event }}</a-descriptions-item>
              <a-descriptions-item label="建议归类">{{ detailModal.target }}</a-descriptions-item>
              <a-descriptions-item label="推送人 / 时间" :span="2">{{ detailModal.pushedBy || '王立群' }} · {{ detailModal.pushedAt || '—' }}</a-descriptions-item>
              <a-descriptions-item label="经验摘要" :span="2">{{ detailModal.summary }}</a-descriptions-item>
              <a-descriptions-item label="证据与详细内容" :span="2">
                <div style="white-space:pre-wrap;line-height:1.65;">{{ detailModal.detail || detailModal.summary }}</div>
              </a-descriptions-item>
            </a-descriptions>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/experience-intake',
    title: '复盘经验回流审核',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
