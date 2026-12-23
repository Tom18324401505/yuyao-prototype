// 预报调度 2.0 · 调令管理页面（简洁增删改查 + 全量调度建议单二次编辑与删除）
;(function () {
  const OS = window.Forecast2OrdersStore
  const S = window.Forecast2Store
  const D = window.F2Decision
  const qs = new URLSearchParams(location.search)

  const OrdersPage = {
    name: 'Forecast2OrdersPage',
    data() {
      const events = OS.getFloodEvents()
      const catalog = OS.engineeringCatalog()
      const defaultEv = events.find((e) => e.id === 'ty-5') || events.find((e) => !e.endTime) || events[0]
      const initTab = qs.get('tab') === 'advices' ? 'advices' : 'orders'
      return {
        events,
        catalog,
        orders: OS.loadOrders(),
        advices: OS.loadAdvices(),
        selectedEventId: defaultEv ? defaultEv.id : 'all',
        statusFilter: 'all',
        keyword: '',
        activeTab: initTab, // orders | advices
        page: 1,
        pageSize: 10,

        // 调令详情弹窗
        detailVisible: false,
        detailOrderId: '',

        // 登记 / 编辑调令弹窗
        formVisible: false,
        formMode: 'new', // new | fromAdvice | edit
        editingId: '',
        form: {
          orderNo: '',
          title: '',
          eventId: defaultEv ? defaultEv.id : 'ty-5',
          issuer: '市防汛防台抗旱指挥部',
          issueMethod: '红头文件',
          effectiveTime: '',
          status: 'active',
          linkedAdviceId: '',
          linkedAdviceNo: '',
          linkedTaskId: '',
          linkedRunId: '',
          linkedRunName: '',
          orderText: '',
          remark: '',
          attachments: [],
          items: [],
        },
        uploadTarget: 'form', // form | detail

        // 调度建议单编辑与 A4 公文预览弹窗（与方案比选「生成调度建议单」对齐）
        adviceEditVisible: false,
        adviceEditMode: 'edit', // preview | edit
        editingAdviceId: '',
        adviceEditForm: null,
      }
    },
    computed: {
      eventOptions() {
        const opts = [{ label: '全部场次', value: 'all' }]
        ;(this.events || []).forEach((ev) => {
          const name = ev.name || ev.id
          const tag = ev.endTime ? '已结束' : '进行中'
          opts.push({ label: `${name}（${ev.code || ''} · ${tag}）`, value: ev.id })
        })
        return opts
      },
      activeEventObj() {
        if (!this.selectedEventId || this.selectedEventId === 'all') return null
        return (this.events || []).find((e) => e.id === this.selectedEventId) || null
      },
      projectOptions() {
        return (this.catalog || []).map((p) => ({
          label: `${p.name}（${p.typeLabel}）`,
          value: p.name,
        }))
      },
      issuerOptions() {
        return OS.DEFAULT_ISSUERS.map((u) => ({ label: u, value: u }))
      },
      eventOrders() {
        const list = (this.orders || []).filter((o) => {
          if (this.selectedEventId && this.selectedEventId !== 'all' && o.eventId !== this.selectedEventId) return false
          return true
        })
        return list.slice().sort((a, b) => (OS.parseMs(b.effectiveTime) || 0) - (OS.parseMs(a.effectiveTime) || 0))
      },
      filteredOrders() {
        const kw = String(this.keyword || '').trim().toLowerCase()
        return this.eventOrders.filter((o) => {
          if (this.statusFilter !== 'all' && o.status !== this.statusFilter) return false
          if (kw) {
            const projHit = (o.items || []).some((it) => String(it.projName || '').toLowerCase().includes(kw))
            const textHit = [o.orderNo, o.title, o.issuer, o.orderText, o.remark]
              .some((v) => String(v || '').toLowerCase().includes(kw))
            if (!projHit && !textHit) return false
          }
          return true
        })
      },
      pagedOrders() {
        const start = (this.page - 1) * this.pageSize
        return this.filteredOrders.slice(start, start + this.pageSize)
      },
      adviceList() {
        const kw = String(this.keyword || '').trim().toLowerCase()
        const targetEv = this.activeEventObj
        return (this.advices || []).filter((a) => {
          if (!a || a.kind === 'note') return false
          if (targetEv) {
            const matchId = a.eventId && a.eventId === targetEv.id
            const matchName = a.eventName && a.eventName === targetEv.name
            if (!matchId && !matchName) return false
          }
          if (kw) {
            const hit = [a.docNo, a.title, a.runName, a.toUnit, a.fromUnit, a.externalOrderNo]
              .some((v) => String(v || '').toLowerCase().includes(kw))
            if (!hit) return false
          }
          return true
        })
      },
      kpiStats() {
        const all = this.eventOrders
        const active = all.filter((o) => o.status === 'active')
        const ended = all.filter((o) => o.status === 'ended')
        const projSet = {}
        const typeSet = { reservoir: new Set(), sluice: new Set(), pump: new Set() }
        all.forEach((o) => {
          ;(o.items || []).forEach((it) => {
            if (!it.projName) return
            projSet[it.projName] = true
            if (typeSet[it.projType]) typeSet[it.projType].add(it.projName)
          })
        })
        const advAll = this.adviceList
        const advRegistered = advAll.filter((a) => String(a.externalOrderNo || '').trim()).length
        const advPending = advAll.length - advRegistered
        return {
          activeCount: active.length,
          activeSub: active.length ? active.map((o) => o.orderNo).slice(0, 2).join('、') : '当前无生效中调令',
          totalCount: all.length,
          totalSub: `已结束归档 ${ended.length} 份`,
          projCount: Object.keys(projSet).length,
          projSub: `水库 ${typeSet.reservoir.size} · 水闸 ${typeSet.sluice.size} · 泵站 ${typeSet.pump.size}`,
          adviceTotal: advAll.length,
          adviceSub: `已登记 ${advRegistered} 份 · 待登记 ${advPending} 份`,
          advPending,
        }
      },
      detailOrder() {
        if (!this.detailOrderId) return null
        return (this.orders || []).find((o) => o.id === this.detailOrderId) || null
      },
      formModalTitle() {
        if (this.formMode === 'fromAdvice') return '从调度建议单登记正式调令'
        if (this.formMode === 'edit') return `编辑调令 · ${this.form.orderNo}`
        return '登记调令'
      },
    },
    watch: {
      selectedEventId() {
        this.page = 1
      },
      statusFilter() {
        this.page = 1
      },
      keyword() {
        this.page = 1
      },
    },
    methods: {
      reloadData() {
        this.orders = OS.loadOrders()
        this.advices = OS.loadAdvices()
      },
      statusMeta(status) {
        return OS.ORDER_STATUS[status] || { label: '已结束', color: 'arcoblue' }
      },
      typeColor(type) {
        if (type === 'reservoir') return 'arcoblue'
        if (type === 'sluice') return 'green'
        return 'orange'
      },
      typeLabel(type) {
        return OS.TYPE_LABEL[type] || '工程'
      },
      shortStamp(t) {
        return OS.shortStamp(t)
      },
      adviceSummary(advice) {
        const rCount = (advice.reservoirActions || []).length
        const gCount = (advice.gateActions || []).length
        const pCount = (advice.pumpActions || []).length
        const parts = []
        if (rCount) parts.push(`水库 ${rCount}`)
        if (gCount) parts.push(`水闸 ${gCount}`)
        if (pCount) parts.push(`泵站 ${pCount}`)
        return parts.length ? parts.join(' / ') : '通用会商建议'
      },
      advicePreviewNames(advice) {
        const names = []
        ;(advice.reservoirActions || []).forEach((x) => names.push(x.name))
        ;(advice.gateActions || []).forEach((x) => names.push(x.name))
        ;(advice.pumpActions || []).forEach((x) => names.push(x.name))
        return names.slice(0, 4).join('、') + (names.length > 4 ? ` 等 ${names.length} 项` : '')
      },
      findOrderByNo(orderNo) {
        const no = String(orderNo || '').trim()
        if (!no) return null
        return (this.orders || []).find((o) => o && o.orderNo === no) || null
      },
      nextSuggestedOrderNo(evId) {
        const ev = (this.events || []).find((e) => e.id === evId) || this.activeEventObj
        const now = new Date()
        const pad = (n) => String(n).padStart(2, '0')
        const md = (ev && ev.startTime && /^\d{4}-\d{2}-\d{2}/.test(ev.startTime))
          ? ev.startTime.slice(5, 10).replace('-', '')
          : (pad(now.getMonth() + 1) + pad(now.getDate()))
        const seq = String((this.orders || []).filter((o) => o.eventId === (ev ? ev.id : evId)).length + 1).padStart(2, '0')
        return `余防指〔2026〕${md}-${seq}号`
      },
      openDetail(order) {
        if (!order) return
        this.detailOrderId = order.id
        this.detailVisible = true
      },
      openNewOrder() {
        const evId = this.selectedEventId && this.selectedEventId !== 'all'
          ? this.selectedEventId
          : ((this.events[0] && this.events[0].id) || 'ty-5')
        const firstProj = this.catalog[0]
        this.formMode = 'new'
        this.editingId = ''
        this.form = {
          orderNo: this.nextSuggestedOrderNo(evId),
          title: '',
          eventId: evId,
          issuer: '市防汛防台抗旱指挥部',
          issueMethod: '红头文件',
          effectiveTime: OS.formatStamp(new Date()),
          status: 'active',
          linkedAdviceId: '',
          linkedAdviceNo: '',
          linkedTaskId: '',
          linkedRunId: '',
          linkedRunName: '',
          orderText: '',
          remark: '',
          attachments: [],
          items: firstProj ? [{
            id: 'item-' + Date.now(),
            projId: firstProj.id,
            projName: firstProj.name,
            projType: firstProj.type,
            controlTarget: '',
            execWindow: '按令执行',
            note: '',
          }] : [],
        }
        this.formVisible = true
      },
      openFromAdvice(advice) {
        if (!advice) return
        const ev = (this.events || []).find((e) => e.id === advice.eventId || e.name === advice.eventName) || this.events[0]
        const evId = ev ? ev.id : 'ty-5'
        this.formMode = 'fromAdvice'
        this.editingId = ''
        this.form = {
          orderNo: advice.externalOrderNo || this.nextSuggestedOrderNo(evId),
          title: `${ev ? ev.name : (advice.eventName || '')}场次 ${advice.title || '防洪调度令'}`.trim(),
          eventId: evId,
          issuer: advice.toUnit || '市防汛防台抗旱指挥部',
          issueMethod: '红头文件',
          effectiveTime: OS.formatStamp(new Date()),
          status: 'active',
          linkedAdviceId: advice.id || '',
          linkedAdviceNo: advice.docNo || '',
          linkedTaskId: advice.taskId || '',
          linkedRunId: advice.runId || '',
          linkedRunName: advice.runName || '',
          orderText: advice.decisionText || advice.situationText || '',
          remark: advice.targetText || '',
          attachments: [],
          items: OS.itemsFromAdvice(advice, this.catalog),
        }
        this.formVisible = true
      },
      openEditOrder(order) {
        if (!order) return
        this.formMode = 'edit'
        this.editingId = order.id
        this.form = {
          orderNo: order.orderNo,
          title: order.title,
          eventId: order.eventId,
          issuer: order.issuer,
          issueMethod: order.issueMethod,
          effectiveTime: order.effectiveTime,
          status: order.status || 'active',
          linkedAdviceId: order.linkedAdviceId || '',
          linkedAdviceNo: order.linkedAdviceNo || '',
          linkedTaskId: order.linkedTaskId || '',
          linkedRunId: order.linkedRunId || '',
          linkedRunName: order.linkedRunName || '',
          orderText: order.orderText || '',
          remark: order.remark || '',
          attachments: JSON.parse(JSON.stringify(order.attachments || [])),
          items: JSON.parse(JSON.stringify(order.items || [])),
        }
        this.formVisible = true
      },
      addFormItem() {
        const used = new Set((this.form.items || []).map((it) => it.projName))
        const pick = this.catalog.find((p) => !used.has(p.name)) || this.catalog[0]
        this.form.items.push({
          id: 'item-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          projId: pick ? pick.id : '',
          projName: pick ? pick.name : '',
          projType: pick ? pick.type : 'reservoir',
          controlTarget: '',
          execWindow: '按令执行',
          note: '',
        })
      },
      removeFormItem(idx) {
        this.form.items.splice(idx, 1)
      },
      onItemProjChange(row, projName) {
        const p = this.catalog.find((x) => x.name === projName)
        if (p) {
          row.projId = p.id
          row.projName = p.name
          row.projType = p.type
        }
      },
      submitOrderForm() {
        const f = this.form
        if (!String(f.orderNo || '').trim()) {
          ArcoVue.Message.warning('请填写调令号')
          return
        }
        if (!String(f.title || '').trim()) {
          ArcoVue.Message.warning('请填写调令标题')
          return
        }
        if (!String(f.issuer || '').trim()) {
          ArcoVue.Message.warning('请填写签发单位')
          return
        }
        if (!f.items || !f.items.length || f.items.some((it) => !it.projName || !String(it.controlTarget || '').trim())) {
          ArcoVue.Message.warning('请至少保留一条工程调度指令，并填写工程名称与控制要求')
          return
        }

        const ev = (this.events || []).find((e) => e.id === f.eventId)
        const payload = {
          ...f,
          eventName: ev ? ev.name : '',
        }

        if (this.formMode === 'edit' && this.editingId) {
          OS.updateOrder(this.editingId, payload)
          this.reloadData()
          this.formVisible = false
          ArcoVue.Message.success(`已更新调令 ${payload.orderNo}`)
          return
        }

        const created = OS.registerOrder(payload)
        this.reloadData()
        this.formVisible = false
        this.activeTab = 'orders'
        ArcoVue.Message.success(`已登记调令 ${created.orderNo}`)
      },
      confirmEndOrder(order) {
        if (!order || order.status !== 'active') return
        ArcoVue.Modal.confirm({
          title: '确认结束调令',
          content: `确认将生效中的调令「${order.orderNo}」标记为已结束？`,
          okText: '确认结束',
          onOk: () => {
            OS.endOrder(order.id, OS.formatStamp(new Date()))
            this.reloadData()
            ArcoVue.Message.success(`调令 ${order.orderNo} 已结束`)
          },
        })
      },
      confirmDeleteOrder(order) {
        if (!order) return
        ArcoVue.Modal.confirm({
          title: '确认删除调令',
          content: `确认永久删除调令「${order.orderNo}」？删除后将同步释放其关联建议单的登记标记。`,
          okText: '确认删除',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            if (this.detailOrderId === order.id) this.detailVisible = false
            OS.deleteOrder(order.id)
            this.reloadData()
            ArcoVue.Message.success(`已删除调令 ${order.orderNo}`)
          },
        })
      },
      openAdviceEditor(adv, mode = 'edit') {
        if (!adv) return
        this.editingAdviceId = adv.id
        this.adviceEditMode = mode === 'preview' ? 'preview' : 'edit'
        this.adviceEditForm = {
          docNo: adv.docNo || '',
          title: adv.title || '防洪工程联合调度建议单',
          eventId: adv.eventId || '',
          eventName: adv.eventName || '当前洪水场次',
          taskId: adv.taskId || '',
          taskName: adv.taskName || '',
          runId: adv.runId || '',
          runName: adv.runName || '',
          createdAt: adv.createdAt || adv.savedAt || OS.formatStamp(new Date()),
          toUnit: adv.toUnit || '市防汛防台抗旱指挥部',
          fromUnit: adv.fromUnit || '市水利局（水旱灾害防御中心）',
          ccUnit: adv.ccUnit || '',
          effectiveRange: adv.effectiveRange || '',
          situationText: adv.situationText || '',
          decisionText: adv.decisionText || '',
          targetText: adv.targetText || '',
          riskText: adv.riskText || '',
          drafter: adv.drafter || '',
          reviewer: adv.reviewer || '',
          approver: adv.approver || '',
          flowStatus: adv.flowStatus || '已呈报待下令',
          externalOrderNo: adv.externalOrderNo || '',
          reservoirActions: JSON.parse(JSON.stringify(adv.reservoirActions || [])),
          gateActions: JSON.parse(JSON.stringify(adv.gateActions || [])),
          pumpActions: JSON.parse(JSON.stringify(adv.pumpActions || [])),
        }
        this.adviceEditVisible = true
      },
      saveAdviceEdit() {
        const f = this.adviceEditForm
        if (!f || !this.editingAdviceId) return
        if (!String(f.docNo || '').trim() || !String(f.toUnit || '').trim() || !String(f.fromUnit || '').trim()) {
          ArcoVue.Message.warning('请填写建议单号、主送单位与呈报单位')
          return
        }
        OS.updateAdvice(this.editingAdviceId, f)
        this.reloadData()
        this.adviceEditVisible = false
        ArcoVue.Message.success(`已保存对建议单《${f.docNo}》的修改`)
      },
      printAdviceSheet() {
        const sheet = this.adviceEditForm
        if (!sheet || !D || typeof D.buildAdviceDocHtml !== 'function') return
        const html = D.buildAdviceDocHtml(sheet, false)
        const win = window.open('', '_blank', 'width=900,height=920')
        if (!win) {
          ArcoVue.Message.warning('浏览器拦截了打印弹窗，请允许弹出窗口或改用「导出 Word」')
          return
        }
        win.document.open()
        win.document.write(html)
        win.document.close()
        setTimeout(() => { try { win.focus(); win.print() } catch (_) { /* ignore */ } }, 260)
      },
      exportAdviceWord() {
        const sheet = this.adviceEditForm
        if (!sheet || !D || typeof D.buildAdviceDocHtml !== 'function') return
        const html = D.buildAdviceDocHtml(sheet, true)
        const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${sheet.title || '洪水调度建议单'}-${sheet.docNo || 'draft'}.doc`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        ArcoVue.Message.success('已导出标准公文格式 Word 文档（.doc），可直接用于呈报')
      },
      confirmDeleteAdvice(adv) {
        if (!adv) return
        ArcoVue.Modal.confirm({
          title: '确认删除调度建议单',
          content: `确认删除调度建议单「${adv.docNo}」？该操作不可恢复。`,
          okText: '确认删除',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            OS.deleteAdvice(adv.id)
            this.reloadData()
            ArcoVue.Message.success(`已删除调度建议单 ${adv.docNo}`)
          },
        })
      },
      viewOrderFromAdvice(adv) {
        const ord = this.findOrderByNo(adv && adv.externalOrderNo)
        if (ord) {
          this.openDetail(ord)
        } else {
          this.openFromAdvice(adv)
        }
      },
      triggerUpload(target) {
        this.uploadTarget = target
        if (this.$refs.orderFileInput) {
          this.$refs.orderFileInput.value = ''
          this.$refs.orderFileInput.click()
        }
      },
      onFilesSelected(evt) {
        const files = evt && evt.target && evt.target.files
        if (!files || !files.length) return
        const nowStr = OS.formatStamp(new Date())
        const atts = Array.from(files).map((file) => {
          const kb = Math.max(1, Math.round((file.size || 0) / 1024))
          return {
            id: 'att-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
            name: file.name,
            sizeText: kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB',
            uploadedAt: nowStr,
          }
        })
        if (this.uploadTarget === 'form') {
          this.form.attachments = (this.form.attachments || []).concat(atts)
          ArcoVue.Message.success(`已挂载 ${atts.length} 个附件`)
        } else if (this.uploadTarget === 'detail' && this.detailOrder) {
          const nextAtts = (this.detailOrder.attachments || []).concat(atts)
          OS.updateOrder(this.detailOrder.id, { attachments: nextAtts })
          this.reloadData()
          ArcoVue.Message.success(`已补传 ${atts.length} 个附件`)
        }
      },
      removeFormAtt(attId) {
        this.form.attachments = (this.form.attachments || []).filter((a) => a.id !== attId)
      },
      removeDetailAtt(attId) {
        if (!this.detailOrder) return
        const nextAtts = (this.detailOrder.attachments || []).filter((a) => a.id !== attId)
        OS.updateOrder(this.detailOrder.id, { attachments: nextAtts })
        this.reloadData()
      },
      gotoDiagnosis(taskId, runId) {
        if (!taskId || !runId) return
        if (S && typeof S.navUrl === 'function') {
          location.href = S.navUrl('forecast2-diagnosis.html', taskId, runId)
        } else {
          location.href = `./forecast2-diagnosis.html?task=${encodeURIComponent(taskId)}&run=${encodeURIComponent(runId)}`
        }
      },
      resetDemo() {
        ArcoVue.Modal.confirm({
          title: '重置示例数据',
          content: '将恢复默认调令台账与调度建议单示例数据，当前本地修改将被重置，是否继续？',
          okText: '确认重置',
          onOk: () => {
            const res = OS.resetAll()
            this.orders = res.orders
            this.advices = res.advices
            this.detailVisible = false
            ArcoVue.Message.success('已恢复默认调令与建议单示例数据')
          },
        })
      },
    },
    template: `
      <div class="f2-page">
        <input ref="orderFileInput" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" hidden @change="onFilesSelected" />

        <!-- 顶部场次与筛选栏 -->
        <a-card class="general-card pro-page-card">
          <div class="f2-ord-toolbar">
            <div class="f2-ord-toolbar-left">
              <div class="f2-ord-field">
                <span>关联场次</span>
                <a-select
                  v-model="selectedEventId"
                  :options="eventOptions"
                  allow-search
                  style="width: 240px;"
                />
              </div>
              <div class="f2-ord-field">
                <span>状态</span>
                <a-select v-model="statusFilter" style="width: 118px;">
                  <a-option value="all">全部状态</a-option>
                  <a-option value="active">生效中</a-option>
                  <a-option value="ended">已结束</a-option>
                </a-select>
              </div>
              <a-input-search
                v-model="keyword"
                allow-clear
                placeholder="搜索调令号 / 标题 / 工程名称"
                style="width: 230px;"
              />
            </div>

            <div class="f2-ord-toolbar-right">
              <a-button @click="resetDemo">
                <template #icon><icon-refresh /></template>重置示例
              </a-button>
              <a-button type="primary" @click="openNewOrder">
                <template #icon><icon-plus /></template>登记调令
              </a-button>
            </div>
          </div>
        </a-card>

        <!-- 主体双 Tab：调令台账 + 调度建议单 -->
        <a-card class="general-card pro-page-card">
          <a-tabs v-model:active-key="activeTab" size="medium">
            <a-tab-pane key="orders" :title="'调令台账 (' + filteredOrders.length + ')'">
              <div class="f2-ord-table-wrap">
                <table class="f2-ord-table">
                  <thead>
                    <tr>
                      <th style="width:25%;">调令号 / 标题</th>
                      <th style="width:17%;">签发单位 / 方式</th>
                      <th style="width:14%;">生效 / 结束时间</th>
                      <th style="width:24%;">补充说明</th>
                      <th style="width:74px;">状态</th>
                      <th style="width:155px;text-align:center;">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="o in pagedOrders" :key="o.id">
                      <td>
                        <div>
                          <span class="f2-ord-no-link" @click="openDetail(o)">{{ o.orderNo }}</span>
                        </div>
                        <div class="f2-ord-title">{{ o.title }}</div>
                      </td>
                      <td>
                        <div>{{ o.issuer }}</div>
                        <div class="f2-ord-sub">{{ o.issueMethod }} · {{ (o.attachments || []).length }} 个附件</div>
                      </td>
                      <td>
                        <div>{{ shortStamp(o.effectiveTime) }}</div>
                        <div v-if="o.endedTime" class="f2-ord-sub">{{ shortStamp(o.endedTime) }} 结束</div>
                        <div v-else class="f2-ord-sub">生效中</div>
                      </td>
                      <td>
                        <div class="f2-ord-note-clamp" :title="o.orderText || o.remark || ''">{{ o.orderText || o.remark || '—' }}</div>
                      </td>
                      <td class="f2-ord-nowrap">
                        <a-tag size="small" :color="statusMeta(o.status).color">{{ statusMeta(o.status).label }}</a-tag>
                      </td>
                      <td class="f2-ord-nowrap" style="text-align:center;">
                        <a-button type="text" size="mini" @click="openDetail(o)">详情</a-button>
                        <a-button type="text" size="mini" @click="openEditOrder(o)">编辑</a-button>
                        <a-button v-if="o.status === 'active'" type="text" size="mini" @click="confirmEndOrder(o)">结束</a-button>
                        <a-button type="text" size="mini" status="danger" @click="confirmDeleteOrder(o)">删除</a-button>
                      </td>
                    </tr>
                    <tr v-if="!pagedOrders.length">
                      <td colspan="6" style="text-align:center;padding:32px;color:var(--color-text-3);">
                        当前筛选条件下暂无调令记录，可点击右上角「登记调令」或从「调度建议单」转入
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div v-if="filteredOrders.length > 0" class="f2-ord-pager">
                <a-pagination
                  v-model:current="page"
                  v-model:page-size="pageSize"
                  :total="filteredOrders.length"
                  :page-size-options="[10, 20, 50]"
                  show-total
                  show-page-size
                />
              </div>
            </a-tab-pane>

            <a-tab-pane key="advices" :title="'调度建议单 (' + adviceList.length + ')'">
              <div class="f2-ord-table-wrap">
                <table class="f2-ord-table">
                  <thead>
                    <tr>
                      <th style="width:19%;">建议单号 / 呈报时间</th>
                      <th style="width:17%;">关联预报方案</th>
                      <th style="width:18%;">呈报 / 主送单位</th>
                      <th style="width:19%;">分工程调度建议摘要</th>
                      <th style="width:12%;">登记状态</th>
                      <th style="width:165px;text-align:center;">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="adv in adviceList" :key="adv.id">
                      <td>
                        <div>
                          <span class="f2-ord-no-link" @click="openAdviceEditor(adv, 'preview')">{{ adv.docNo }}</span>
                        </div>
                        <div class="f2-ord-title">{{ adv.title }}</div>
                        <div class="f2-ord-sub">呈报：{{ shortStamp(adv.createdAt || adv.savedAt) }}</div>
                      </td>
                      <td>
                        <a-link v-if="adv.taskId && adv.runId" @click="gotoDiagnosis(adv.taskId, adv.runId)">
                          {{ adv.runName || adv.runId }}
                        </a-link>
                        <span v-else>{{ adv.runName || '—' }}</span>
                        <div class="f2-ord-sub">{{ adv.eventName || '当前场次' }}</div>
                      </td>
                      <td>
                        <div>{{ adv.fromUnit || '市水利局' }}</div>
                        <div class="f2-ord-sub">主送：{{ adv.toUnit || '市防指' }}</div>
                      </td>
                      <td>
                        <div style="font-weight:500;">{{ adviceSummary(adv) }}</div>
                        <div class="f2-ord-sub">{{ advicePreviewNames(adv) }}</div>
                      </td>
                      <td>
                        <template v-if="adv.externalOrderNo">
                          <a-tag size="small" color="green">已登记调令</a-tag>
                          <div class="f2-ord-sub" style="color:rgb(var(--green-7));">{{ adv.externalOrderNo }}</div>
                        </template>
                        <template v-else>
                          <a-tag size="small" :color="adv.flowStatus === '草稿' ? 'gray' : 'arcoblue'">{{ adv.flowStatus || '已呈报待下令' }}</a-tag>
                        </template>
                      </td>
                      <td class="f2-ord-nowrap" style="text-align:center;">
                        <a-button v-if="!adv.externalOrderNo" type="text" size="mini" style="color:rgb(var(--primary-6));font-weight:600;" @click="openFromAdvice(adv)">登记调令</a-button>
                        <a-button v-else type="text" size="mini" @click="viewOrderFromAdvice(adv)">查看调令</a-button>
                        <a-button type="text" size="mini" @click="openAdviceEditor(adv)">编辑</a-button>
                        <a-button type="text" size="mini" status="danger" @click="confirmDeleteAdvice(adv)">删除</a-button>
                      </td>
                    </tr>
                    <tr v-if="!adviceList.length">
                      <td colspan="6" style="text-align:center;padding:32px;color:var(--color-text-3);">
                        当前场次暂无《洪水调度建议单》，可在「方案比选」中生成并归档
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </a-tab-pane>
          </a-tabs>
        </a-card>

        <!-- 弹窗 1：调令详情弹窗 -->
        <a-modal
          v-model:visible="detailVisible"
          :width="920"
          :top="40"
          :align-center="false"
          :footer="false"
          :mask="true"
          :mask-closable="true"
          modal-class="f2-ord-modal"
          unmount-on-close
        >
          <template #title>
            <div v-if="detailOrder" class="f2-ord-modal-head">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:15px;font-weight:600;">{{ detailOrder.orderNo }}</span>
                <a-tag size="small" :color="statusMeta(detailOrder.status).color">{{ statusMeta(detailOrder.status).label }}</a-tag>
                <a-tag size="small" color="arcoblue">{{ detailOrder.issueMethod }}</a-tag>
              </div>
              <a-space size="small">
                <a-button size="mini" @click="openEditOrder(detailOrder)">编辑</a-button>
                <a-button v-if="detailOrder.status === 'active'" size="mini" @click="confirmEndOrder(detailOrder)">结束本令</a-button>
                <a-button size="mini" status="danger" @click="confirmDeleteOrder(detailOrder)">删除</a-button>
              </a-space>
            </div>
          </template>

          <template v-if="detailOrder">
            <div class="f2-ord-meta-grid">
              <div class="f2-ord-meta-item" style="grid-column:span 2;">
                <span>调令标题</span>
                <strong>{{ detailOrder.title }}</strong>
              </div>
              <div class="f2-ord-meta-item">
                <span>所属洪水场次</span>
                <strong>{{ detailOrder.eventName || '—' }}</strong>
              </div>
              <div class="f2-ord-meta-item">
                <span>签发单位</span>
                <strong>{{ detailOrder.issuer }}</strong>
              </div>
              <div class="f2-ord-meta-item">
                <span>生效时间</span>
                <strong>{{ detailOrder.effectiveTime }}</strong>
              </div>
              <div class="f2-ord-meta-item">
                <span>{{ detailOrder.endedTime ? '结束时间' : '登记人 / 登记时间' }}</span>
                <strong>{{ detailOrder.endedTime || ((detailOrder.createdBy || '值班员') + ' · ' + shortStamp(detailOrder.createdAt)) }}</strong>
              </div>
            </div>

            <div v-if="detailOrder.orderText" style="font-weight:600;font-size:12.5px;margin-bottom:6px;">补充说明</div>
            <div v-if="detailOrder.orderText" class="f2-ord-text-box">{{ detailOrder.orderText }}</div>

            <div class="f2-ord-att-row">
              <span style="font-size:12.5px;font-weight:600;color:var(--color-text-1);">令文扫描件 / 附件：</span>
              <span v-for="att in (detailOrder.attachments || [])" :key="att.id" class="f2-ord-att-chip">
                <icon-attachment style="font-size:12px;" />
                <span>{{ att.name }}</span>
                <span v-if="att.sizeText" style="color:var(--color-text-3);">({{ att.sizeText }})</span>
                <button type="button" class="f2-ord-att-del" title="移除附件" @click="removeDetailAtt(att.id)">×</button>
              </span>
              <span v-if="!(detailOrder.attachments || []).length" class="f2-ord-sub">暂无扫描件附件</span>
              <a-button size="mini" type="outline" @click="triggerUpload('detail')">
                <template #icon><icon-upload /></template>补传附件
              </a-button>
            </div>

            <div style="font-weight:600;font-size:12.5px;margin-bottom:6px;">分工程调度指令明细（共 {{ (detailOrder.items || []).length }} 项）</div>
            <div class="f2-ord-table-wrap">
              <table class="f2-ord-table">
                <thead>
                  <tr>
                    <th style="width:150px;">工程名称</th>
                    <th style="width:78px;">类型</th>
                    <th style="min-width:220px;">调度控制要求</th>
                    <th style="width:150px;">要求执行时段</th>
                    <th>备注说明</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(it, idx) in (detailOrder.items || [])" :key="it.id || idx">
                    <td><strong>{{ it.projName }}</strong></td>
                    <td><a-tag size="small" :color="typeColor(it.projType)">{{ typeLabel(it.projType) }}</a-tag></td>
                    <td>{{ it.controlTarget }}</td>
                    <td>{{ it.execWindow || '按令执行' }}</td>
                    <td>{{ it.note || '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
        </a-modal>

        <!-- 弹窗 2：登记 / 编辑调令 -->
        <a-modal
          v-model:visible="formVisible"
          :title="formModalTitle"
          :width="920"
          :top="36"
          :align-center="false"
          :mask="true"
          :mask-closable="false"
          modal-class="f2-ord-modal"
          ok-text="保存"
          @ok="submitOrderForm"
        >
          <a-form :model="form" layout="vertical" size="small">
            <a-alert v-if="formMode === 'fromAdvice'" type="info" :closable="false" style="margin-bottom:12px;">
              已从建议单 <strong>{{ form.linkedAdviceNo }}</strong> 带入工程调度指令，保存后将自动同步回写调令号。
            </a-alert>

            <a-row :gutter="12">
              <a-col :span="8">
                <a-form-item label="调令号" required>
                  <a-input v-model="form.orderNo" placeholder="如：余防指〔2026〕1201-04号" />
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="签发单位" required>
                  <a-select v-model="form.issuer" :options="issuerOptions" allow-search allow-create placeholder="选择或输入签发单位" />
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item label="下发方式" required>
                  <a-select v-model="form.issueMethod">
                    <a-option value="红头文件">红头文件</a-option>
                    <a-option value="传真指令">传真指令</a-option>
                    <a-option value="电话口令补录">电话口令补录</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>

            <a-row :gutter="12">
              <a-col :span="10">
                <a-form-item label="调令标题" required>
                  <a-input v-model="form.title" placeholder="简述本调令调度对象与核心任务" />
                </a-form-item>
              </a-col>
              <a-col :span="7">
                <a-form-item label="所属洪水场次" required>
                  <a-select
                    v-model="form.eventId"
                    :options="eventOptions.filter((o) => o.value !== 'all')"
                    allow-search
                  />
                </a-form-item>
              </a-col>
              <a-col :span="7">
                <a-form-item label="生效时间" required>
                  <a-date-picker
                    v-model="form.effectiveTime"
                    show-time
                    format="YYYY-MM-DD HH:mm"
                    value-format="YYYY-MM-DD HH:mm"
                    style="width:100%;"
                    :allow-clear="false"
                  />
                </a-form-item>
              </a-col>
            </a-row>

            <a-form-item label="补充说明">
              <a-textarea v-model="form.orderText" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="填写补充说明（如调令核心要求或口头指令要点）" />
            </a-form-item>

            <div style="margin-bottom:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
                <span style="font-size:13px;font-weight:600;color:var(--color-text-1);">分工程调度指令明细</span>
                <a-button size="mini" type="outline" @click="addFormItem">
                  <template #icon><icon-plus /></template>添加工程指令
                </a-button>
              </div>
              <table class="f2-ord-edit-items">
                <thead>
                  <tr>
                    <th style="width:190px;">工程名称</th>
                    <th style="width:68px;">类型</th>
                    <th>调度控制要求（控泄流量 / 开度 / 启停条件）</th>
                    <th style="width:165px;">执行时段</th>
                    <th style="width:140px;">备注</th>
                    <th style="width:52px;text-align:center;">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, idx) in form.items" :key="row.id || idx">
                    <td>
                      <a-select
                        :model-value="row.projName"
                        :options="projectOptions"
                        allow-search
                        size="small"
                        placeholder="选择工程"
                        @change="(val) => onItemProjChange(row, val)"
                      />
                    </td>
                    <td><a-tag size="small" :color="typeColor(row.projType)">{{ typeLabel(row.projType) }}</a-tag></td>
                    <td><a-input v-model="row.controlTarget" size="small" placeholder="如：控泄 65 m³/s / 开闸 3 孔" /></td>
                    <td><a-input v-model="row.execWindow" size="small" placeholder="如：12-01 18:00 起" /></td>
                    <td><a-input v-model="row.note" size="small" placeholder="补充说明" /></td>
                    <td style="text-align:center;">
                      <a-button type="text" size="mini" status="danger" :disabled="form.items.length <= 1" @click="removeFormItem(idx)">删</a-button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="f2-ord-att-row" style="margin-bottom:0;">
              <span style="font-size:12.5px;color:var(--color-text-2);">令文扫描件 / 传真附件：</span>
              <a-button size="mini" type="outline" @click="triggerUpload('form')">
                <template #icon><icon-upload /></template>上传附件
              </a-button>
              <span v-for="att in form.attachments" :key="att.id" class="f2-ord-att-chip">
                <icon-attachment style="font-size:12px;" />
                <span>{{ att.name }}</span>
                <button type="button" class="f2-ord-att-del" title="移除附件" @click="removeFormAtt(att.id)">×</button>
              </span>
            </div>
          </a-form>
        </a-modal>

        <!-- 弹窗 3：《洪水调度建议单》预览与编辑（与方案比选「生成调度建议单」弹窗完全对齐） -->
        <a-modal
          v-model:visible="adviceEditVisible"
          :title="adviceEditForm ? ('编辑《' + adviceEditForm.title + '》 · ' + adviceEditForm.docNo) : '编辑洪水调度建议单'"
          width="960px"
          :top="36"
          :align-center="false"
          :mask="true"
          :mask-closable="false"
          :body-style="{ maxHeight: '74vh', overflowY: 'auto', padding: '14px 20px' }"
        >
          <template v-if="adviceEditForm">
            <div class="f2-ord-doc-bar" style="margin-bottom:12px;">
              <a-radio-group v-model="adviceEditMode" type="button" size="small">
                <a-radio value="preview">A4 正式公文预览</a-radio>
                <a-radio value="edit">在线编辑微调</a-radio>
              </a-radio-group>
              <a-space size="small">
                <a-tag color="arcoblue">{{ adviceEditForm.flowStatus }}</a-tag>
                <span class="f2-ord-doc-meta">调度令由外部指挥机构审定下发，本单用于呈报建议</span>
              </a-space>
            </div>

            <div v-if="adviceEditMode === 'preview'" class="f2-ord-doc-preview">
              <h2 class="f2-ord-doc-title">{{ adviceEditForm.title }}</h2>
              <div class="f2-ord-doc-sub">建议单号：{{ adviceEditForm.docNo }}　｜　所属场次：{{ adviceEditForm.eventName }}</div>
              <div class="f2-ord-doc-redline"></div>
              <table class="f2-ord-doc-tbl">
                <tr>
                  <td class="k" style="width:14%;">主送单位</td><td style="width:36%;">{{ adviceEditForm.toUnit }}</td>
                  <td class="k" style="width:14%;">呈报单位</td><td style="width:36%;">{{ adviceEditForm.fromUnit }}</td>
                </tr>
                <tr>
                  <td class="k">抄送单位</td><td>{{ adviceEditForm.ccUnit }}</td>
                  <td class="k">建议生效时段</td><td>{{ adviceEditForm.effectiveRange }}</td>
                </tr>
                <tr>
                  <td class="k">推荐方案</td><td><strong>{{ adviceEditForm.runName || '—' }}</strong></td>
                  <td class="k">呈报时间</td><td>{{ adviceEditForm.createdAt || '—' }}</td>
                </tr>
              </table>
              <div class="f2-ord-doc-sec">一、当前水雨工情与预报边界简述</div>
              <div class="f2-ord-doc-box">{{ adviceEditForm.situationText }}</div>
              <div class="f2-ord-doc-sec">二、分工程具体调度建议清单</div>
              <template v-if="adviceEditForm.reservoirActions && adviceEditForm.reservoirActions.length">
                <div style="font-weight:600;margin:6px 0 4px;font-size:12.5px;">1. 骨干水库群调度建议</div>
                <table class="f2-ord-doc-tbl">
                  <thead><tr><th>水库名称</th><th>起调/汛限</th><th>建议分期动作</th><th>核心控制指标</th><th>预计最高/期末水位</th></tr></thead>
                  <tbody>
                    <tr v-for="(r, ri) in adviceEditForm.reservoirActions" :key="'pr-' + ri">
                      <td>{{ r.name }}</td><td>{{ r.curAndLimit || '—' }}</td><td>{{ r.action }}</td><td>{{ r.control }}</td><td>{{ r.result || '—' }}</td>
                    </tr>
                  </tbody>
                </table>
              </template>
              <template v-if="adviceEditForm.gateActions && adviceEditForm.gateActions.length">
                <div style="font-weight:600;margin:6px 0 4px;font-size:12.5px;">{{ adviceEditForm.reservoirActions?.length ? '2' : '1' }}. 重点水闸调度建议</div>
                <table class="f2-ord-doc-tbl">
                  <thead><tr><th>水闸名称</th><th>类型</th><th>建议启闭策略</th><th>控制参数</th><th>预计自排/挡潮</th></tr></thead>
                  <tbody>
                    <tr v-for="(g, gi) in adviceEditForm.gateActions" :key="'pg-' + gi">
                      <td>{{ g.name }}</td><td>{{ g.type || '—' }}</td><td>{{ g.strategy }}</td><td>{{ g.params }}</td><td>{{ g.effect || '—' }}</td>
                    </tr>
                  </tbody>
                </table>
              </template>
              <template v-if="adviceEditForm.pumpActions && adviceEditForm.pumpActions.length">
                <div style="font-weight:600;margin:6px 0 4px;font-size:12.5px;">{{ (adviceEditForm.reservoirActions?.length ? 1 : 0) + (adviceEditForm.gateActions?.length ? 1 : 0) + 1 }}. 重点泵站调度建议</div>
                <table class="f2-ord-doc-tbl">
                  <thead><tr><th>泵站名称</th><th>建议启停策略</th><th>建议开机水位</th><th>投入流量/机组</th><th>预计运行时长/排量</th></tr></thead>
                  <tbody>
                    <tr v-for="(p, pi) in adviceEditForm.pumpActions" :key="'pp-' + pi">
                      <td>{{ p.name }}</td><td>{{ p.strategy }}</td><td>{{ p.startLevel || '—' }}</td><td>{{ p.capacity }}</td><td>{{ p.effect || '—' }}</td>
                    </tr>
                  </tbody>
                </table>
              </template>
              <div class="f2-ord-doc-sec">三、预计调度成效与关键断面控制目标</div>
              <div class="f2-ord-doc-box">{{ adviceEditForm.targetText }}</div>
              <div class="f2-ord-doc-sec">四、剩余风险提示与现场防控建议</div>
              <div class="f2-ord-doc-box">{{ adviceEditForm.riskText }}</div>
              <div class="f2-ord-doc-sec">五、签核与外部正式调度令衔接</div>
              <table class="f2-ord-doc-tbl">
                <tr>
                  <td><strong>拟稿人：</strong>{{ adviceEditForm.drafter || '____________' }}</td>
                  <td><strong>技术复核：</strong>{{ adviceEditForm.reviewer || '____________' }}</td>
                  <td><strong>审核呈报：</strong>{{ adviceEditForm.approver || '____________' }}</td>
                </tr>
                <tr>
                  <td><strong>流转状态：</strong>{{ adviceEditForm.flowStatus }}</td>
                  <td colspan="2"><strong>外部正式调度令号：</strong>{{ adviceEditForm.externalOrderNo || '（待外部单位下发后于「调令管理」登记回填）' }}</td>
                </tr>
              </table>
            </div>

            <a-form v-else :model="adviceEditForm" layout="vertical" size="small">
              <a-row :gutter="12">
                <a-col :span="8"><a-form-item label="建议单号" required><a-input v-model="adviceEditForm.docNo" /></a-form-item></a-col>
                <a-col :span="8"><a-form-item label="主送单位（调度令下发单位）" required><a-input v-model="adviceEditForm.toUnit" /></a-form-item></a-col>
                <a-col :span="8"><a-form-item label="呈报单位" required><a-input v-model="adviceEditForm.fromUnit" /></a-form-item></a-col>
              </a-row>
              <a-row :gutter="12">
                <a-col :span="12"><a-form-item label="抄送单位"><a-input v-model="adviceEditForm.ccUnit" /></a-form-item></a-col>
                <a-col :span="12"><a-form-item label="建议生效时段"><a-input v-model="adviceEditForm.effectiveRange" /></a-form-item></a-col>
              </a-row>
              <a-form-item label="一、当前水雨工情与预报边界简述"><a-textarea v-model="adviceEditForm.situationText" :auto-size="{ minRows: 2, maxRows: 4 }" /></a-form-item>

              <div v-if="(adviceEditForm.reservoirActions || []).length || (adviceEditForm.gateActions || []).length || (adviceEditForm.pumpActions || []).length" style="margin-bottom:12px;">
                <div style="font-size:13px;font-weight:600;color:var(--color-text-1);margin-bottom:6px;">二、分工程具体调度建议清单</div>
                <div v-if="(adviceEditForm.reservoirActions || []).length" style="margin-bottom:8px;">
                  <div style="font-size:12px;font-weight:600;color:var(--color-text-2);margin-bottom:4px;">1. 骨干水库群调度建议</div>
                  <table class="f2-ord-doc-tbl">
                    <thead><tr><th style="width:120px;">水库名称</th><th style="width:160px;">建议动作</th><th>核心控制指标</th></tr></thead>
                    <tbody>
                      <tr v-for="(r, ri) in adviceEditForm.reservoirActions" :key="'er-' + ri">
                        <td><strong>{{ r.name }}</strong></td>
                        <td><a-input v-model="r.action" size="mini" /></td>
                        <td><a-input v-model="r.control" size="mini" /></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div v-if="(adviceEditForm.gateActions || []).length" style="margin-bottom:8px;">
                  <div style="font-size:12px;font-weight:600;color:var(--color-text-2);margin-bottom:4px;">{{ adviceEditForm.reservoirActions?.length ? '2' : '1' }}. 重点水闸调度建议</div>
                  <table class="f2-ord-doc-tbl">
                    <thead><tr><th style="width:120px;">水闸名称</th><th style="width:190px;">建议启闭策略</th><th>控制参数</th></tr></thead>
                    <tbody>
                      <tr v-for="(g, gi) in adviceEditForm.gateActions" :key="'eg-' + gi">
                        <td><strong>{{ g.name }}</strong></td>
                        <td><a-input v-model="g.strategy" size="mini" /></td>
                        <td><a-input v-model="g.params" size="mini" /></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div v-if="(adviceEditForm.pumpActions || []).length">
                  <div style="font-size:12px;font-weight:600;color:var(--color-text-2);margin-bottom:4px;">{{ (adviceEditForm.reservoirActions?.length ? 1 : 0) + (adviceEditForm.gateActions?.length ? 1 : 0) + 1 }}. 重点泵站调度建议</div>
                  <table class="f2-ord-doc-tbl">
                    <thead><tr><th style="width:120px;">泵站名称</th><th style="width:190px;">建议启停策略</th><th>投入流量/机组</th></tr></thead>
                    <tbody>
                      <tr v-for="(p, pi) in adviceEditForm.pumpActions" :key="'ep-' + pi">
                        <td><strong>{{ p.name }}</strong></td>
                        <td><a-input v-model="p.strategy" size="mini" /></td>
                        <td><a-input v-model="p.capacity" size="mini" /></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <a-form-item label="三、预计调度成效与关键断面控制目标"><a-textarea v-model="adviceEditForm.targetText" :auto-size="{ minRows: 2, maxRows: 4 }" /></a-form-item>
              <a-form-item label="四、剩余风险提示与现场防控建议"><a-textarea v-model="adviceEditForm.riskText" :auto-size="{ minRows: 3, maxRows: 5 }" /></a-form-item>
              <a-row :gutter="12">
                <a-col :span="6"><a-form-item label="拟稿人"><a-input v-model="adviceEditForm.drafter" placeholder="姓名" /></a-form-item></a-col>
                <a-col :span="6"><a-form-item label="技术复核"><a-input v-model="adviceEditForm.reviewer" placeholder="姓名" /></a-form-item></a-col>
                <a-col :span="6"><a-form-item label="审核呈报"><a-input v-model="adviceEditForm.approver" placeholder="姓名" /></a-form-item></a-col>
                <a-col :span="6">
                  <a-form-item label="流转状态">
                    <a-select v-model="adviceEditForm.flowStatus">
                      <a-option value="草稿">草稿</a-option>
                      <a-option value="已呈报待下令">已呈报待下令</a-option>
                      <a-option value="外部已下发调度令">外部已下发调度令</a-option>
                    </a-select>
                  </a-form-item>
                </a-col>
              </a-row>
              <a-form-item label="外部正式调度令号（外部单位下发后回填，非必填）">
                <a-input v-model="adviceEditForm.externalOrderNo" placeholder="例如：余防指调令〔2026〕第12号" />
              </a-form-item>
            </a-form>
          </template>

          <template #footer>
            <div class="f2-ord-doc-bar">
              <a-space size="small">
                <a-button size="small" @click="printAdviceSheet">打印 / 另存 PDF</a-button>
                <a-button size="small" @click="exportAdviceWord">
                  <template #icon><icon-download /></template>
                  导出 Word (.doc)
                </a-button>
              </a-space>
              <a-space size="small">
                <a-button @click="adviceEditVisible = false">关闭</a-button>
                <a-button type="primary" @click="saveAdviceEdit">保存修改</a-button>
              </a-space>
            </div>
          </template>
        </a-modal>
      </div>
    `,
  }

  window.mountProPage({
    pageKey: 'forecast2/orders',
    title: '调令管理',
    pageComponent: OrdersPage,
    breadcrumb: true,
  })
})()
