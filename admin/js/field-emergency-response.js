;(function () {
  const D = window.FieldWorkData
  const Store = window.FieldWarningStore
  const TyphoonStore = window.FieldTyphoonStore
  const cfg = window.FieldWorkPage || { pageKey: 'field/response', title: '应急响应' }

  // 与「预警发布」RESPONSE_LEVELS 完整对齐（含 I~IV 级与紧急应急响应）
  const LEVEL_OPTIONS = [
    { label: 'Ⅳ级应急响应', value: 'Ⅳ' },
    { label: 'Ⅲ级应急响应', value: 'Ⅲ' },
    { label: 'Ⅱ级应急响应', value: 'Ⅱ' },
    { label: 'Ⅰ级应急响应', value: 'Ⅰ' },
    { label: '紧急应急响应', value: '紧急' },
  ]

  const ACTION_OPTIONS = [
    { label: '启动（首次启动）', value: 'start' },
    { label: '升至（升级）', value: 'upgrade' },
    { label: '降至（降级）', value: 'downgrade' },
    { label: '调整至', value: 'adjust' },
    { label: '解除响应', value: 'end' },
  ]

  const ACTION_LABEL = {
    start: '启动',
    upgrade: '升至',
    downgrade: '降至',
    adjust: '调整至',
    end: '解除',
  }

  function formatBriefTime(text) {
    const match = String(text || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/)
    if (!match) return text || ''
    return Number(match[2]) + '月' + Number(match[3]) + '日' + Number(match[4]) + '时'
  }

  function shortLevelText(level) {
    if (!level || level === '—') return '已解除'
    return level === '紧急' ? '紧急' : level + '级'
  }

  function defaultText(action, level) {
    if (action === 'end') return '解除应急响应'
    const lvlStr = level === '紧急' ? '紧急' : level + '级'
    if (action === 'start') return '启动水旱灾害防御' + lvlStr + '应急响应'
    return '应急响应' + (ACTION_LABEL[action] || '调整至') + lvlStr
  }

  function inferAction(rows, index) {
    const row = rows[index]
    if (row.action) return row.action
    if (index === 0) return 'start'
    const prev = Store.shortLevel(rows[index - 1].level)
    const cur = Store.shortLevel(row.level)
    const delta = Store.levelRank(cur) - Store.levelRank(prev)
    if (delta > 0) return 'upgrade'
    if (delta < 0) return 'downgrade'
    return 'adjust'
  }

  function toStamp(value) {
    const text = String(value || '')
    return text.length === 16 ? text + ':00' : text
  }

  function typhoonLabel(item) {
    if (!item) return ''
    if (TyphoonStore && typeof TyphoonStore.eventDisplayLabel === 'function') {
      return TyphoonStore.eventDisplayLabel(item)
    }
    return item.name || ''
  }

  const ResponsePage = {
    name: 'ResponsePage',
    mixins: [D.narrowMixin],
    data() {
      const warnings = Store.read()
      const qs = new URLSearchParams(location.search)
      const reqGroup = qs.get('group') || ''
      const initActive = Store.activeEmergency(warnings)
      const initGroup = reqGroup || (initActive ? Store.responseGroupOf(initActive) : '')
      return {
        levelOptions: LEVEL_OPTIONS,
        actionOptions: ACTION_OPTIONS,
        warnings,
        typhoons: TyphoonStore ? TyphoonStore.read() : [],
        selectedGroupKey: initGroup,
        levelModalVisible: false,
        levelForm: { level: 'Ⅲ', basis: '', time: '', typhoonId: undefined, attachment: '', fileList: [] },
        unitModalVisible: false,
        unitForm: { name: '' },
        unitEditName: '',
        nodeModalVisible: false,
        nodeForm: { time: '', level: 'Ⅳ', action: 'start', text: '', basis: '', typhoonId: undefined, attachment: '', fileList: [] },
        nodePublisher: '',
        nodeEditId: '',
      }
    },
    computed: {
      typhoonOptions() {
        return (this.typhoons || []).map((item) => ({
          label: typhoonLabel(item),
          value: item.id,
        }))
      },
      emergencyList() {
        return Store.emergencyRows(this.warnings)
      },
      /** 按「预警发布」关联的响应主题/单条发布信息分组，供左上角切换，并严格联动下方响应历程 */
      responseGroups() {
        const order = []
        const map = {}
        this.emergencyList.forEach((row) => {
          const gKey = Store.responseGroupOf(row)
          if (!map[gKey]) {
            map[gKey] = []
            order.push(gKey)
          }
          map[gKey].push(row)
        })
        const groups = order.map((key) => {
          const rows = map[key].slice().sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)))
          const activeRows = rows.filter((r) => r.active)
          const localActive = activeRows.filter((r) => r.publisher === Store.LOCAL_PUBLISHER)
          const localAll = rows.filter((r) => r.publisher === Store.LOCAL_PUBLISHER)
          const pickLatest = (arr) => arr.slice().sort((a, b) => String(b.startTime).localeCompare(String(a.startTime)))[0]
          const primary = pickLatest(localActive) || pickLatest(activeRows) || pickLatest(localAll) || pickLatest(rows)
          const isActive = activeRows.length > 0
          const pub = (primary && primary.publisher) || '未填写单位'
          const lvl = primary ? shortLevelText(Store.shortLevel(primary.level)) : '—'
          const tyName = (primary && primary.typhoonName) || (rows.find((r) => r.typhoonName) || {}).typhoonName || ''
          const tyId = (primary && primary.typhoonId) || (rows.find((r) => r.typhoonId) || {}).typhoonId || ''
          const tagSuffix = [tyName, isActive ? '生效中' : '已结束'].filter(Boolean).join(' · ')
          return {
            key,
            rows,
            primary,
            publisher: pub,
            levelText: lvl,
            typhoonId: tyId,
            typhoonName: tyName,
            isActive,
            latestTime: (primary && String(primary.startTime || '').slice(0, 16)) || '',
            label: `${pub} · ${lvl}（${tagSuffix}）`,
          }
        })
        groups.sort((a, b) => {
          if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
          if ((a.publisher === Store.LOCAL_PUBLISHER) !== (b.publisher === Store.LOCAL_PUBLISHER)) {
            return a.publisher === Store.LOCAL_PUBLISHER ? -1 : 1
          }
          return String(b.latestTime).localeCompare(String(a.latestTime))
        })
        return groups
      },
      activeGroup() {
        if (!this.responseGroups.length) return null
        return this.responseGroups.find((g) => g.key === this.selectedGroupKey) || this.responseGroups[0]
      },
      responseSwitchOptions() {
        return this.responseGroups.map((g) => ({
          value: g.key,
          label: g.label,
        }))
      },
      /** 仅展示当前左上角选中的预警发布信息所对应的响应历程 */
      scopedEmergencyRows() {
        return this.activeGroup ? this.activeGroup.rows : []
      },
      unitCards() {
        const names = []
        this.scopedEmergencyRows.forEach((row) => {
          const name = row.publisher || '未填写单位'
          if (names.indexOf(name) === -1) names.push(name)
        })
        return names.map((name) => {
          const rows = this.scopedEmergencyRows
            .filter((row) => (row.publisher || '未填写单位') === name)
            .slice()
            .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)))
          const nodes = rows.map((row, index) => {
            const action = inferAction(rows, index)
            const level = action === 'end' ? '—' : Store.shortLevel(row.level)
            const text = row.text || row.basis || defaultText(action, level)
            return {
              id: row.id,
              time: String(row.startTime || '').slice(0, 16),
              endTime: row.endTime ? String(row.endTime).slice(0, 16) : '',
              level,
              fullLevel: row.level || '',
              action,
              text,
              basis: row.basis && row.basis !== text ? row.basis : '',
              rawBasis: row.basis || '',
              typhoonId: row.typhoonId || '',
              typhoonName: row.typhoonName || '',
              attachment: row.attachment || '',
              active: !!row.active,
            }
          })
          const activeNode = nodes.slice().reverse().find((node) => node.active)
          const latestNode = activeNode || nodes[nodes.length - 1]
          return {
            name,
            nodes,
            nodeCount: nodes.length,
            firstTime: nodes[0] ? nodes[0].time : '—',
            isActive: Boolean(activeNode),
            currentLevel: latestNode && latestNode.action !== 'end' ? latestNode.level : '—',
            latestTime: latestNode ? latestNode.time : '—',
          }
        })
      },
      activeWarning() {
        return this.activeGroup ? this.activeGroup.primary : null
      },
      active() {
        return !!(this.activeWarning && this.activeWarning.active)
      },
      /**
       * 严格对齐「预警发布」字段：publisher / level / active / startTime / endTime / typhoonName / basis / attachment
       */
      current() {
        const row = this.activeWarning
        if (!row) {
          return {
            level: '—',
            fullLevel: '暂无应急响应',
            publisher: Store.LOCAL_PUBLISHER,
            startTime: '—',
            endTime: '',
            typhoonId: '',
            typhoonName: '—',
            basis: '预警发布中暂无生效的应急响应记录',
            attachment: '',
          }
        }
        return {
          level: Store.shortLevel(row.level),
          fullLevel: row.level || '应急响应',
          publisher: row.publisher || '未填写单位',
          startTime: String(row.startTime || '').slice(0, 16),
          endTime: row.endTime ? String(row.endTime).slice(0, 16) : '',
          typhoonId: row.typhoonId || '',
          typhoonName: row.typhoonName || '—',
          basis: row.basis || row.text || '—',
          attachment: row.attachment || '',
        }
      },
      durationHours() {
        if (!this.activeWarning || !this.active) return 0
        return D.hoursBetween(this.activeWarning.startTime)
      },
      briefingText() {
        if (!this.unitCards.length) return '当前所选预警发布信息暂无应急响应历程记录。'
        const parts = []
        this.unitCards.forEach((unit) => {
          unit.nodes.forEach((node) => {
            parts.push(unit.name + '于' + formatBriefTime(node.time) + node.text.replace(/^启动/, '启动').replace(/^应急响应/, ''))
          })
        })
        return '根据气象与水情研判，' + parts.join('；') + '。'
      },
    },
    watch: {
      responseGroups(groups) {
        if (!groups.length) {
          this.selectedGroupKey = ''
          return
        }
        if (!groups.some((g) => g.key === this.selectedGroupKey)) {
          this.selectedGroupKey = groups[0].key
        }
      },
    },
    mounted() {
      this._reload = () => {
        this.warnings = Store.read()
        if (TyphoonStore) this.typhoons = TyphoonStore.read()
      }
      window.addEventListener('focus', this._reload)
      window.addEventListener('storage', this._reload)
    },
    beforeUnmount() {
      if (this._reload) {
        window.removeEventListener('focus', this._reload)
        window.removeEventListener('storage', this._reload)
      }
    },
    methods: {
      persist() {
        Store.write(this.warnings)
      },
      shortLevelText,
      levelClass(level) {
        if (level === 'Ⅰ' || level === '紧急') return 'is-1'
        if (level === 'Ⅱ') return 'is-2'
        if (level === 'Ⅲ') return 'is-3'
        if (level === 'Ⅳ') return 'is-4'
        return 'is-none'
      },
      onSelectGroup(val) {
        this.selectedGroupKey = val
        this.$nextTick(() => {
          const track = this.$refs.unitTrack
          if (track) track.scrollTo({ left: 0, behavior: 'smooth' })
        })
      },
      scrollUnits(dir) {
        const track = this.$refs.unitTrack
        if (!track) return
        track.scrollBy({ left: dir * 360, behavior: 'smooth' })
      },
      copyBriefing() {
        const text = this.briefingText
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text)
            .then(() => ArcoVue.Message.success('简报内容已复制到剪贴板'))
            .catch(() => ArcoVue.Message.info('请手动选中复制简报内容'))
        } else {
          ArcoVue.Message.info('当前浏览器不支持自动复制，请使用下载简报')
        }
      },
      downloadBriefing() {
        const today = (D.nowStamp && D.nowStamp().slice(0, 10)) || '2026-12-21'
        const statusStr = this.active ? `${this.current.fullLevel}（生效中）` : `${this.current.fullLevel}（已结束）`
        const lines = [
          '防汛应急响应简报',
          `生成时间：${D.nowStamp ? D.nowStamp() : today}`,
          `当前关注单位：${this.current.publisher} · ${statusStr}`,
          this.current.typhoonName && this.current.typhoonName !== '—' ? `关联场次：${this.current.typhoonName}` : '',
          '',
          this.briefingText,
        ].filter((line, idx) => line !== '' || idx === 4)
        const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/plain;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `防汛应急响应简报_${today}.txt`
        a.click()
        URL.revokeObjectURL(url)
        ArcoVue.Message.success('已下载防汛应急响应简报')
      },
      viewAttachment(name) {
        if (!name) return
        ArcoVue.Message.info('查看附件：' + name)
      },
      beforeLevelUpload(file) {
        this.levelForm.attachment = file.name
        this.levelForm.fileList = [{ uid: String(Date.now()), name: file.name, status: 'done' }]
        return false
      },
      removeLevelAttachment() {
        this.levelForm.attachment = ''
        this.levelForm.fileList = []
      },
      beforeNodeUpload(file) {
        this.nodeForm.attachment = file.name
        this.nodeForm.fileList = [{ uid: String(Date.now()), name: file.name, status: 'done' }]
        return false
      },
      removeNodeAttachment() {
        this.nodeForm.attachment = ''
        this.nodeForm.fileList = []
      },
      openLevelModal() {
        this.levelForm = {
          level: this.active && this.current.level !== '—' ? this.current.level : 'Ⅳ',
          basis: this.active && this.current.basis !== '—' ? this.current.basis : '',
          time: D.nowStamp(),
          typhoonId: this.current.typhoonId || undefined,
          attachment: this.current.attachment || '',
          fileList: this.current.attachment ? [{ uid: 'init', name: this.current.attachment, status: 'done' }] : [],
        }
        this.levelModalVisible = true
      },
      saveLevel() {
        const form = this.levelForm
        if (!form.level || !String(form.basis || '').trim() || !form.time) {
          ArcoVue.Message.warning('请填写响应等级、依据和开始时间')
          return
        }
        const groupKey = (this.activeGroup && this.activeGroup.key) || ('grp-pub-' + Store.LOCAL_PUBLISHER)
        const publisher = this.current.publisher || Store.LOCAL_PUBLISHER
        const timeText = toStamp(form.time)
        const previous = this.scopedEmergencyRows
          .filter((row) => (row.publisher || '未填写单位') === publisher)
          .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)))
        const last = previous[previous.length - 1]
        const prevLevel = last ? Store.shortLevel(last.level) : ''
        const delta = Store.levelRank(form.level) - Store.levelRank(prevLevel)
        const action = !last || !last.active ? 'start' : (delta > 0 ? 'upgrade' : delta < 0 ? 'downgrade' : 'adjust')
        Store.closePublisherActive(this.warnings, publisher, '', timeText, groupKey)
        const typhoon = (this.typhoons || []).find((item) => item.id === form.typhoonId)
        this.warnings.unshift({
          id: 'wr-' + Date.now(),
          category: '应急响应',
          publisher,
          level: Store.fullResponseLevel(form.level),
          action,
          active: true,
          startTime: timeText,
          endTime: '',
          attachment: form.attachment || '',
          command: '',
          commander: '',
          dutyUnit: '',
          basis: String(form.basis).trim(),
          text: defaultText(action, form.level),
          typhoonId: form.typhoonId || (this.activeGroup && this.activeGroup.typhoonId) || '',
          typhoonName: typhoon ? typhoonLabel(typhoon) : ((this.activeGroup && this.activeGroup.typhoonName) || ''),
          responseGroupId: groupKey,
        })
        this.persist()
        this.levelModalVisible = false
        ArcoVue.Message.success('已同步预警发布：' + publisher + ' · ' + Store.fullResponseLevel(form.level))
      },
      endResponse() {
        const row = this.activeWarning
        if (!row || !row.active) return
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          modalClass: 'pro-confirm-modal',
          width: 400,
          title: '结束应急响应',
          content: '确定结束「' + (row.publisher || '') + '」当前应急响应？预警发布中对应记录将同步改为已结束。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            row.active = false
            row.endTime = D.nowStamp() + ':00'
            this.persist()
            ArcoVue.Message.success('已结束并同步预警发布')
          },
        })
      },
      openAddUnit() {
        this.unitEditName = ''
        this.unitForm = { name: '' }
        this.unitModalVisible = true
      },
      openEditUnit(unit) {
        this.unitEditName = unit.name
        this.unitForm = { name: unit.name }
        this.unitModalVisible = true
      },
      saveUnit() {
        const name = String(this.unitForm.name || '').trim()
        if (!name) {
          ArcoVue.Message.warning('请填写发布单位')
          return
        }
        const groupKey = (this.activeGroup && this.activeGroup.key) || ('grp-pub-' + name)
        if (this.unitEditName) {
          this.warnings.forEach((row) => {
            if (row.category === '应急响应' && Store.responseGroupOf(row) === groupKey && (row.publisher || '未填写单位') === this.unitEditName) {
              row.publisher = name
            }
          })
          this.persist()
          this.unitModalVisible = false
          ArcoVue.Message.success('发布单位已更新')
          return
        }
        this.unitModalVisible = false
        if (this.scopedEmergencyRows.some((row) => (row.publisher || '未填写单位') === name)) {
          ArcoVue.Message.warning('当前响应历程中该发布单位已存在')
          return
        }
        this.nodePublisher = name
        this.nodeEditId = ''
        this.nodeForm = {
          time: D.nowStamp(),
          level: 'Ⅳ',
          action: 'start',
          text: '',
          basis: '',
          typhoonId: (this.activeGroup && this.activeGroup.typhoonId) || undefined,
          attachment: '',
          fileList: [],
        }
        this.nodeModalVisible = true
      },
      removeUnit(unit) {
        const groupKey = (this.activeGroup && this.activeGroup.key) || ''
        ArcoVue.Modal.confirm({
          title: '删除发布单位',
          content: '将同时删除当前响应中「' + unit.name + '」对应的预警发布记录。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.warnings = this.warnings.filter((row) => !(row.category === '应急响应' && Store.responseGroupOf(row) === groupKey && (row.publisher || '未填写单位') === unit.name))
            this.persist()
            ArcoVue.Message.success('已从预警发布中删除')
          },
        })
      },
      openAddNode(unit) {
        this.nodePublisher = unit.name
        this.nodeEditId = ''
        const last = unit.nodes[unit.nodes.length - 1]
        this.nodeForm = {
          time: D.nowStamp(),
          level: last && last.level !== '—' ? last.level : 'Ⅳ',
          action: unit.isActive ? 'upgrade' : 'start',
          text: '',
          basis: '',
          typhoonId: (last && last.typhoonId) || undefined,
          attachment: '',
          fileList: [],
        }
        this.nodeModalVisible = true
      },
      openEditNode(unit, node) {
        this.nodePublisher = unit.name
        this.nodeEditId = node.id
        this.nodeForm = {
          time: node.time,
          level: node.level === '—' ? 'Ⅳ' : node.level,
          action: node.action,
          text: node.text,
          basis: node.rawBasis,
          typhoonId: node.typhoonId || undefined,
          attachment: node.attachment || '',
          fileList: node.attachment ? [{ uid: 'init', name: node.attachment, status: 'done' }] : [],
        }
        this.nodeModalVisible = true
      },
      saveNode() {
        const form = this.nodeForm
        if (!form.time || !form.action || (form.action !== 'end' && !form.level)) {
          ArcoVue.Message.warning('请完整填写时间和动作')
          return
        }
        const timeText = toStamp(form.time)
        const text = String(form.text || '').trim() || defaultText(form.action, form.level)
        const basis = String(form.basis || '').trim()
        const isEnd = form.action === 'end'
        const typhoon = (this.typhoons || []).find((item) => item.id === form.typhoonId)
        if (this.nodeEditId) {
          const target = this.warnings.find((row) => row.id === this.nodeEditId)
          if (!target) return
          target.startTime = timeText
          target.level = isEnd ? target.level : Store.fullResponseLevel(form.level)
          target.action = form.action
          target.text = text
          target.basis = basis
          target.typhoonId = form.typhoonId || ''
          target.typhoonName = typhoon ? typhoonLabel(typhoon) : ''
          target.attachment = form.attachment || ''
          if (isEnd) {
            target.active = false
            if (!target.endTime) target.endTime = timeText
          }
        } else {
          const groupKey = (this.activeGroup && this.activeGroup.key) || ('grp-pub-' + this.nodePublisher)
          if (!isEnd) Store.closePublisherActive(this.warnings, this.nodePublisher, '', timeText, groupKey)
          this.warnings.unshift({
            id: 'wr-' + Date.now(),
            category: '应急响应',
            publisher: this.nodePublisher,
            level: isEnd ? 'IV级应急响应' : Store.fullResponseLevel(form.level),
            action: form.action,
            active: !isEnd,
            startTime: timeText,
            endTime: isEnd ? timeText : '',
            basis,
            text,
            attachment: form.attachment || '',
            command: '',
            commander: '',
            dutyUnit: '',
            typhoonId: form.typhoonId || (this.activeGroup && this.activeGroup.typhoonId) || '',
            typhoonName: typhoon ? typhoonLabel(typhoon) : ((this.activeGroup && this.activeGroup.typhoonName) || ''),
            responseGroupId: groupKey,
          })
          this.selectedGroupKey = groupKey
        }
        this.persist()
        this.nodeModalVisible = false
        ArcoVue.Message.success('已同步到预警发布')
      },
      removeNode(node) {
        ArcoVue.Modal.confirm({
          title: '删除响应节点',
          content: '该节点对应一条预警发布记录，删除后两边同时消失。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.warnings = this.warnings.filter((row) => row.id !== node.id)
            this.persist()
            ArcoVue.Message.success('已删除')
          },
        })
      },
    },
    template: `
      <div class="fw-page fw-response">
        <!-- 顶部双卡：当前响应（严格对齐预警发布） + 简报段落预览 -->
        <div class="fw-head-grid">
          <section class="fw-head-card fw-head-card--resp">
            <div class="fw-head-top">
              <span class="fw-kicker" style="margin:0;flex:none;">当前响应</span>
              <a-select
                :model-value="activeGroup ? activeGroup.key : ''"
                :options="responseSwitchOptions"
                size="small"
                style="flex:1;min-width:0;"
                allow-search
                @change="onSelectGroup"
              />
            </div>

            <div class="fw-resp-hero" :class="active ? levelClass(current.level) : 'is-none'">
              <span class="fw-level fw-level--lg" :class="active ? levelClass(current.level) : 'is-none'">
                {{ active ? shortLevelText(current.level) : '已结束' }}
              </span>
              <div class="fw-head-facts">
                <div class="fw-head-facts-title">
                  <span class="fw-resp-pill" :class="active ? 'is-active' : 'is-ended'">
                    <i></i>{{ active ? '生效中' : '已结束' }}
                  </span>
                  <span v-if="active" class="fw-head-facts-time">已持续 {{ durationHours }} h</span>
                </div>
                <span class="fw-head-facts-time">
                  {{ current.startTime }}<template v-if="!active && current.endTime"> ~ {{ current.endTime }}</template><template v-else-if="active"> 起</template>
                </span>
              </div>
            </div>

            <dl class="fw-fact-grid fw-fact-grid--compact">
              <div>
                <dt>关联场次</dt>
                <dd>{{ current.typhoonName }}</dd>
              </div>
              <div>
                <dt>附件</dt>
                <dd>
                  <a-button v-if="current.attachment" type="text" size="mini" style="padding:0;height:auto;" @click="viewAttachment(current.attachment)">
                    <template #icon><icon-attachment /></template>{{ current.attachment }}
                  </a-button>
                  <span v-else class="fw-muted">无</span>
                </dd>
              </div>
              <div class="is-wide fw-basis-box">
                <dt>启动 / 调整依据</dt>
                <dd>{{ current.basis }}</dd>
              </div>
            </dl>

            <div class="fw-resp-card-foot">
              <a-button size="small" type="primary" @click="openLevelModal">{{ active ? '调整等级' : '启动响应' }}</a-button>
              <a-button size="small" status="danger" :disabled="!active" @click="endResponse">结束响应</a-button>
            </div>
          </section>

          <section class="fw-head-card fw-head-card--brief">
            <div class="fw-brief-head">
              <span class="fw-kicker" style="margin:0;">简报段落预览</span>
              <a-space size="mini">
                <a-button size="mini" type="text" @click="copyBriefing">
                  <template #icon><icon-copy /></template>复制
                </a-button>
                <a-button size="mini" type="outline" @click="downloadBriefing">
                  <template #icon><icon-download /></template>下载简报
                </a-button>
              </a-space>
            </div>
            <div class="fw-brief-box">
              <p class="fw-brief-copy">{{ briefingText }}</p>
            </div>
            <span class="fw-brief-foot">随左上角所选预警发布信息实时汇总响应历程，支持一键复制或下载</span>
          </section>
        </div>

        <!-- 下方响应历程：横向滑动 + 固定高度 + 节点悬停操作 -->
        <a-card class="general-card pro-page-card">
          <div class="pro-toolbar">
            <div class="fw-resp-toolbar-left">
              <h2 class="pro-menu-title">响应历程</h2>
              <span v-if="activeGroup" class="fw-resp-unit-count">
                {{ activeGroup.typhoonName || activeGroup.publisher }} · {{ unitCards.length }} 个发布单位
              </span>
            </div>
            <div class="pro-toolbar-right">
              <a-button-group v-if="unitCards.length > 3" size="small">
                <a-button title="向左滑动" @click="scrollUnits(-1)"><template #icon><icon-left /></template></a-button>
                <a-button title="向右滑动" @click="scrollUnits(1)"><template #icon><icon-right /></template></a-button>
              </a-button-group>
              <a-button type="primary" @click="openAddUnit">
                <template #icon><icon-plus /></template>新增发布单位
              </a-button>
            </div>
          </div>

          <div v-if="unitCards.length" ref="unitTrack" class="fw-col-list">
            <article
              v-for="unit in unitCards"
              :key="unit.name"
              :data-publisher="unit.name"
              class="fw-col"
              :class="{ 'is-selected': unit.name === current.publisher }"
            >
              <header class="fw-col-head">
                <div class="fw-col-title">
                  <span class="fw-col-title-left">
                    <strong>{{ unit.name }}</strong>
                    <span v-if="unit.isActive" class="fw-resp-dot" title="生效中"></span>
                  </span>
                </div>
                <div class="fw-col-meta">{{ unit.nodeCount }} 个节点 · 首次 {{ unit.firstTime }}</div>
                <div class="fw-col-ops" @click.stop>
                  <a-button type="outline" size="mini" @click="openAddNode(unit)">
                    <template #icon><icon-plus /></template>添加节点
                  </a-button>
                  <a-button type="text" size="mini" @click="openEditUnit(unit)">编辑</a-button>
                  <a-button type="text" size="mini" status="danger" @click="removeUnit(unit)">删除</a-button>
                </div>
              </header>

              <div class="fw-col-line">
                <div v-for="node in unit.nodes" :key="node.id" class="fw-col-node" :class="{ 'is-current': node.active }">
                  <div class="fw-col-node-top">
                    <span class="fw-col-time">{{ node.time }}</span>
                    <div class="fw-col-node-right">
                      <div class="fw-col-node-ops">
                        <a-button type="text" size="mini" @click="openEditNode(unit, node)">修改</a-button>
                        <a-button type="text" size="mini" status="danger" @click="removeNode(node)">删除</a-button>
                      </div>
                      <span class="fw-level fw-level--sm" :class="levelClass(node.level)">
                        {{ node.level === '—' ? '解除' : shortLevelText(node.level) }}
                      </span>
                    </div>
                  </div>
                  <p class="fw-col-text">{{ node.text }}</p>
                  <p v-if="node.basis" class="fw-col-basis" :title="node.basis">{{ node.basis }}</p>
                  <div v-if="node.typhoonName || node.attachment" class="fw-col-node-tags">
                    <span v-if="node.typhoonName" class="fw-col-tag">{{ node.typhoonName }}</span>
                    <span v-if="node.attachment" class="fw-col-tag is-att" @click="viewAttachment(node.attachment)">
                      <icon-attachment style="font-size:11px;" /> {{ node.attachment }}
                    </span>
                  </div>
                </div>
              </div>
            </article>
          </div>
          <a-empty v-else description="预警发布中还没有应急响应记录" />
        </a-card>

        <!-- 调整等级 / 启动响应弹窗（字段与预警发布完全一致） -->
        <a-modal v-model:visible="levelModalVisible" :title="(active ? '调整响应等级' : '启动应急响应') + ' · ' + current.publisher" :width="isNarrow ? '96%' : 520" unmount-on-close :mask-closable="false">
          <a-form :model="levelForm" layout="vertical">
            <a-row :gutter="14">
              <a-col :xs="24" :sm="12">
                <a-form-item label="响应等级" required asterisk-position="end">
                  <a-select v-model="levelForm.level" :options="levelOptions" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="开始时间" required asterisk-position="end">
                  <a-date-picker v-model="levelForm.time" show-time value-format="YYYY-MM-DD HH:mm" class="pro-field-block" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="关联场次">
              <a-select v-model="levelForm.typhoonId" :options="typhoonOptions" placeholder="选择台风/洪水场次" allow-search allow-clear />
            </a-form-item>
            <a-form-item label="启动 / 调整依据" required asterisk-position="end">
              <a-textarea v-model="levelForm.basis" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="请输入气象水情研判依据" />
            </a-form-item>
            <a-form-item label="附件">
              <a-upload :file-list="levelForm.fileList" :limit="1" :auto-upload="false" @before-upload="beforeLevelUpload" @before-remove="removeLevelAttachment">
                <template #upload-button>
                  <a-button size="small" type="outline"><template #icon><icon-upload /></template>选择附件</a-button>
                </template>
              </a-upload>
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="levelModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveLevel">确定</a-button>
          </template>
        </a-modal>

        <!-- 新增 / 编辑发布单位 -->
        <a-modal v-model:visible="unitModalVisible" :title="unitEditName ? '编辑发布单位' : '新增发布单位'" :width="isNarrow ? '96%' : 440" unmount-on-close :mask-closable="false">
          <a-form :model="unitForm" layout="vertical">
            <a-form-item label="发布单位" required asterisk-position="end">
              <a-input v-model="unitForm.name" placeholder="如：省水利厅" allow-clear />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="unitModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveUnit">确定</a-button>
          </template>
        </a-modal>

        <!-- 添加 / 修改响应节点 -->
        <a-modal v-model:visible="nodeModalVisible" :title="(nodeEditId ? '修改响应节点' : '添加响应节点') + ' · ' + nodePublisher" :width="isNarrow ? '96%' : 500" unmount-on-close :mask-closable="false">
          <a-form :model="nodeForm" layout="vertical">
            <a-row :gutter="14">
              <a-col :xs="24" :sm="12">
                <a-form-item label="开始时间" required asterisk-position="end">
                  <a-date-picker v-model="nodeForm.time" show-time value-format="YYYY-MM-DD HH:mm" class="pro-field-block" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="动作类型" required asterisk-position="end">
                  <a-select v-model="nodeForm.action" :options="actionOptions" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-row :gutter="14">
              <a-col :xs="24" :sm="12">
                <a-form-item label="响应等级" :required="nodeForm.action !== 'end'" asterisk-position="end">
                  <a-select v-model="nodeForm.level" :options="levelOptions" :disabled="nodeForm.action === 'end'" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="关联场次">
                  <a-select v-model="nodeForm.typhoonId" :options="typhoonOptions" placeholder="可选" allow-search allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="启动 / 调整依据">
              <a-textarea v-model="nodeForm.basis" :auto-size="{ minRows: 2, maxRows: 3 }" allow-clear />
            </a-form-item>
            <a-form-item label="节点说明">
              <a-input v-model="nodeForm.text" placeholder="可留空，按动作与等级自动生成" allow-clear />
            </a-form-item>
            <a-form-item label="附件">
              <a-upload :file-list="nodeForm.fileList" :limit="1" :auto-upload="false" @before-upload="beforeNodeUpload" @before-remove="removeNodeAttachment">
                <template #upload-button>
                  <a-button size="small" type="outline"><template #icon><icon-upload /></template>选择附件</a-button>
                </template>
              </a-upload>
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="nodeModalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveNode">确定</a-button>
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
