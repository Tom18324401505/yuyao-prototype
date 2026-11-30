;(function () {
  const mock = window.KbMock

  const Page = {
    name: 'KbQaPage',
    data() {
      return {
        input: '',
        sending: false,
        messages: [
          {
            role: 'agent',
            text: '可询问规程条款、工程关系与历史场景。回答将附带版本与基准时点；无依据时拒答。',
            cites: [],
          },
        ],
      }
    },
    methods: {
      send() {
        const text = String(this.input || '').trim()
        if (!text || this.sending) return
        this.messages.push({ role: 'user', text, cites: [] })
        this.input = ''
        this.sending = true
        setTimeout(() => {
          const answer = this.buildAnswer(text)
          this.messages.push(answer)
          this.sending = false
          this.$nextTick(() => {
            const el = this.$refs.stream
            if (el) el.scrollTop = el.scrollHeight
          })
        }, 280)
      },
      buildAnswer(text) {
        const lower = text.toLowerCase()
        if (/开闸|东排|姚江大闸/.test(text)) {
          return {
            role: 'agent',
            text: '依据调度规程：当姚江预报水位达到或超过约定阈值时，应按条款开启东排相关工程，并核对下游承泄与潮位顶托条件。\n最终启闭判断由值班调度人员确认，本平台仅提供知识依据。',
            cites: [
              { doc: '姚江平原排涝调度规程（2026 版）', version: 'v3.0', baseTm: '2026-04-01', path: 'G03 → C04' },
              { doc: '一大三中水库群联合调度运用要点', version: 'v2.1', baseTm: '2025-12-01', path: 'R01 → C01' },
            ],
          }
        }
        if (/北排|泗门|潮位|陶家路/.test(text)) {
          return {
            role: 'agent',
            text: '北排外排需关注陶家路闸下潮位窗口，并与泗门泵站、出海口泵站接力协同。图谱路径可沿 C02 西分接入 C03 北排二通道查看。',
            cites: [
              { doc: '北排二通道工程运维与故障排查手册', version: 'v1.2', baseTm: '2026-01-15', path: 'P01 → P02 → T05' },
            ],
          }
        }
        if (/菲特|烟花|相似/.test(text)) {
          return {
            role: 'agent',
            text: '知识库收录“菲特”“烟花”等历史场景案例，可用于对照雨型与处置经验。业务侧相似场次推演请在业务平台 / 大屏智能体发起；本平台提供可检索案例与依据。',
            cites: mock.cases.map((c) => ({
              doc: c.name + '处置复盘',
              version: 'v1.0',
              baseTm: c.id.includes('2013') ? '2013-10-20' : '2021-08-01',
              path: c.tags.join(' / '),
            })),
          }
        }
        if (!lower) {
          return { role: 'agent', text: '请输入问题。', cites: [] }
        }
        return {
          role: 'agent',
          text: '当前知识库与图谱未命中足够依据，无法回答该问题。可补充工程名称、规程条款或场次后再问，或到「全域知识检索」核对是否已入库。',
          cites: [],
          refused: true,
        }
      },
      openDoc() {
        window.location.href = 'kb-documents.html'
      },
      openGraph() {
        window.location.href = 'kb-graph-explore.html'
      },
      fillSample() {
        this.input = '姚江大闸什么条件开闸东排？'
      },
    },
    mounted() {
      const q = new URLSearchParams(window.location.search).get('q')
      if (!q) return
      this.input = q
      this.$nextTick(() => this.send())
    },
    template: `
      <div class="kb-qa-page">
        <a-row :gutter="16">
          <a-col :xs="24" :lg="15">
            <a-card class="general-card" title="知识问答" :bordered="false">
              <div class="kb-chat">
                <div ref="stream" class="kb-chat-stream">
                  <div
                    v-for="(msg, idx) in messages"
                    :key="idx"
                    class="kb-msg"
                    :class="msg.role === 'user' ? 'is-user' : 'is-agent'"
                  >
                    <div class="kb-msg-bubble">{{ msg.text }}</div>
                    <div v-if="msg.refused" class="kb-cite">状态：无依据拒答</div>
                  </div>
                </div>
                <a-textarea
                  v-model="input"
                  :auto-size="{ minRows: 2, maxRows: 4 }"
                  placeholder="例如：姚江大闸什么条件开闸东排？"
                  @press-enter.exact.prevent="send"
                />
                <div style="display:flex;justify-content:flex-end;gap:8px">
                  <a-button @click="fillSample">示例问句</a-button>
                  <a-button type="primary" :loading="sending" @click="send">发送</a-button>
                </div>
              </div>
            </a-card>
          </a-col>
          <a-col :xs="24" :lg="9">
            <a-card class="general-card" title="溯源面板" :bordered="false">
              <template v-if="messages.length && messages[messages.length-1].role==='agent'">
                <a-empty
                  v-if="!(messages[messages.length-1].cites || []).length"
                  description="本轮无引用切片"
                />
                <a-space v-else direction="vertical" fill style="width:100%">
                  <a-card
                    v-for="(c, i) in messages[messages.length-1].cites"
                    :key="i"
                    size="small"
                    :bordered="true"
                  >
                    <div style="font-weight:600">{{ c.doc }}</div>
                    <div class="kb-cite">版本 {{ c.version }} · BASE_TM {{ c.baseTm }}</div>
                    <div class="kb-cite">图谱路径：{{ c.path }}</div>
                    <a-space style="margin-top:8px">
                      <a-button size="mini" type="outline" @click="openDoc">打开原文</a-button>
                      <a-button size="mini" type="text" @click="openGraph">图谱查看</a-button>
                    </a-space>
                  </a-card>
                </a-space>
              </template>
            </a-card>
          </a-col>
        </a-row>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/qa',
    title: '知识问答与溯源',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
