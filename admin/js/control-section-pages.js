/* Static prototype data is stored in this browser only; values are not engineering observations. */
;(function (global) {
  const store = global.SpatialArchive
  const storageKey = 'spatial-control-sections-page-v3'
  try {
    if (!localStorage.getItem('yy.spatial.v1.records')) {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const saved = JSON.parse(raw)
        if (Array.isArray(saved)) {
          const valid = saved.filter(r => r && typeof r.key === 'string' && r.water && typeof r.water === 'object')
          if (valid.length || saved.length === 0) store.data.sections.splice(0, store.data.sections.length, ...valid)
        }
      }
    }
  } catch (_) { /* Invalid cached prototype data falls back to the source records. */ }

  const Profile = {
    props: ['record'],
    computed: {
      elevations() { return [this.record.leftCrest, this.record.bed, this.record.rightCrest] },
      // 横剖面按左右堤顶与河底三个高程绘制；对应河段缺失时仍按数值出图，方向提示保留“待补”
      ready() { return !!this.record.datum && this.elevations.every(v => typeof v === 'number' && Number.isFinite(v)) },
      values() { return [...this.elevations, this.record.water.warn, this.record.water.ensure].filter(v => typeof v === 'number' && Number.isFinite(v)) },
      limits() { const lo = Math.min(...this.values); const hi = Math.max(...this.values); const pad = Math.max((hi - lo) * .2, .5); return [lo - pad, hi + pad] },
      leftY() { return this.y(this.record.leftCrest) },
      rightY() { return this.y(this.record.rightCrest) },
      bedY() { return this.y(this.record.bed) },
      points() { return [100, this.leftY, 320, this.bedY, 660, this.bedY, 880, this.rightY].join(',') },
      ticks() { return Array.from({ length: 5 }, (_, i) => this.limits[0] + (this.limits[1] - this.limits[0]) * i / 4) },
      levels() { return [{ key: 'warn', name: '警戒水位', color: '#d48806' }, { key: 'ensure', name: '保证水位', color: '#cf1322' }].filter(l => typeof this.record.water[l.key] === 'number' && Number.isFinite(this.record.water[l.key])) },
    },
    methods: { y(v) { return 258 - (v - this.limits[0]) / (this.limits[1] - this.limits[0]) * 205 }, fmt(v) { return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) : '—' } },
    template: `<div class="section-profile">
      <div class="section-profile-meta"><span>{{ record.datum || '高程基准待补' }}</span><span>面向水流下游区分左右岸</span><a-tag>示意横剖面</a-tag></div>
      <svg v-if="ready" viewBox="0 0 980 320" role="img" aria-label="断面示意横剖面，含左右岸堤顶、河底及警戒保证水位">
        <text x="18" y="24">高程（m）</text>
        <g v-for="tick in ticks" :key="tick"><line x1="95" x2="805" :y1="y(tick)" :y2="y(tick)" stroke="#e5e6eb"/><text x="80" :y="y(tick)+5" text-anchor="end">{{ tick.toFixed(2) }}</text></g>
        <polygon :points="points" fill="#eef1f5" stroke="#697586" stroke-width="3" stroke-linejoin="round"/>
        <g v-for="level in levels" :key="level.key"><line x1="110" x2="805" :y1="y(record.water[level.key])" :y2="y(record.water[level.key])" :stroke="level.color" stroke-width="2" stroke-dasharray="7 5"/><text x="820" :y="y(record.water[level.key])+5" :fill="level.color">{{level.name}} {{fmt(record.water[level.key])}}</text></g>
        <rect :x="70" :y="leftY-4" width="60" height="8" rx="2" fill="#94a3b8"/>
        <rect :x="850" :y="rightY-4" width="60" height="8" rx="2" fill="#94a3b8"/>
        <circle cx="100" :cy="leftY" r="5" fill="#165dff"/><text x="100" :y="leftY-16" text-anchor="middle">左岸堤顶 {{fmt(record.leftCrest)}}</text><text x="100" y="298" text-anchor="middle">左岸</text>
        <circle cx="880" :cy="rightY" r="5" fill="#165dff"/><text x="880" :y="rightY-16" text-anchor="middle">右岸堤顶 {{fmt(record.rightCrest)}}</text><text x="880" y="298" text-anchor="middle">右岸</text>
        <circle cx="490" :cy="bedY" r="5" fill="#165dff"/><text x="490" :y="bedY-14" text-anchor="middle">河底 {{fmt(record.bed)}}</text>
      </svg>
      <a-empty v-else description="左右岸堤顶、河底高程或基准资料不完整，暂不能绘制横剖面" />
      <div class="section-profile-note">横向位置仅作示意；河底高程为按警戒水位推算的示意值，实测横剖面需提供距离—高程测点。</div>
    </div>`,
  }

  function mount(cfg) {
    const detail = cfg.view === 'detail'
    const creating = cfg.mode === 'create'
    const id = store.query().get('id')
    const source = store.byKey(store.data.sections, id)
    const defaults = { key: '', name: '', code: '', status: 'enabled', datum: '1985国家高程基准', source: '', measuredOn: '', leftCrest: null, rightCrest: null, bed: null, profileReachKey: '', water: { warn: null, ensure: null }, reachLinks: [], stations: [] }
    const initial = Object.assign(defaults, store.clone(source || {}))
    initial.water = { warn: initial.water.warn ?? null, ensure: initial.water.ensure ?? null }
    if (!initial.profileReachKey && initial.reachLinks.length === 1) initial.profileReachKey = initial.reachLinks[0].reachKey
    const Page = {
      components: { SectionProfile: Profile },
      data() { return { detail, creating, missing: !creating && !source, record: initial, reachKeys: initial.reachLinks.map(r => r.reachKey), dirty: false, saving: false, leaving: false,
        rules: { name: [{ required: true, message: '请输入断面名称' }], code: [{ required: true, message: '请输入断面编码' }] },
        elevationFields: [{ key: 'leftCrest', label: '左岸堤顶高程（m）' }, { key: 'bed', label: '河底高程（m）' }, { key: 'rightCrest', label: '右岸堤顶高程（m）' }] } },
      computed: { title() { return detail ? '断面详情' : creating ? '新增断面' : '编辑断面' }, reachOptions() { return this.reachKeys.map(key => ({ value: key, label: store.nameOf('reach', key) })) } },
      watch: { record: { deep: true, handler() { if (!this.detail) this.dirty = true } }, reachKeys(keys) { this.record.reachLinks = keys.map(key => this.record.reachLinks.find(r => r.reachKey === key) || { reachKey: key, stake: '', role: '' }); if (!keys.includes(this.record.profileReachKey)) this.record.profileReachKey = keys.length === 1 ? keys[0] : '' } },
      methods: {
        fmt(v) { return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) + ' m' : '—' },
        name(key) { return store.nameOf('reach', key) },
        go(view, key) { global.location.href = store.href('section', view, key ? { id: key } : {}) },
        leave() { if (!this.dirty) return this.discard(); this.leaving = true; this.$nextTick(() => this.$el.querySelector('[role="dialog"] button')?.focus()) },
        resume() { this.leaving = false; this.$nextTick(() => this.$el.querySelector('.spatial-detail-bar button')?.focus()) },
        trapDialog(event) { const buttons = [...event.currentTarget.querySelectorAll('button')]; if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons.at(-1)?.focus() } else if (!event.shiftKey && document.activeElement === buttons.at(-1)) { event.preventDefault(); buttons[0]?.focus() } },
        discard() { this.go(creating ? 'list' : 'detail', creating ? '' : id) },
        async save() {
          this.record.name = this.record.name.trim(); this.record.code = this.record.code.trim()
          if (await this.$refs.form.validate()) return
          if (store.data.sections.some(r => r.key !== this.record.key && r.code === this.record.code.trim())) { global.ArcoVue.Message.error('断面编码已存在'); return }
          if (this.reachKeys.length && !this.record.profileReachKey) { global.ArcoVue.Message.error('请选择剖面对应河段，明确左右岸方向'); return }
          this.saving = true
          const result = store.clone(this.record)
          result.name = result.name.trim(); result.code = result.code.trim()
          result.key ||= 'section-' + Date.now()
          result.water = { warn: result.water.warn, ensure: result.water.ensure }
          const records = store.data.sections.map(r => store.clone(r))
          const index = records.findIndex(r => r.key === result.key)
          if (index < 0) records.push(result); else records[index] = result
          store.data.sections.splice(0, store.data.sections.length, ...records)
          if (typeof store.persistRecords === 'function') store.persistRecords()
          this.dirty = false; this.go('detail', result.key)
        },
      },
      template: `<div class="spatial-page section-page">
        <div class="spatial-detail-bar"><div class="spatial-detail-title"><h2>{{title}}</h2><a-tag v-if="detail && !missing" :color="record.status === 'enabled' ? 'green' : 'gray'">{{record.status === 'enabled' ? '启用' : '停用'}}</a-tag></div><a-space><a-button @click="detail ? go('list') : leave()">{{detail ? '返回列表' : '取消'}}</a-button><a-button v-if="detail && !missing" type="primary" @click="go('edit',record.key)">编辑</a-button><a-button v-if="!detail && !missing" type="primary" :loading="saving" @click="save">保存</a-button></a-space></div>
        <a-card v-if="missing" class="general-card"><a-empty description="未找到断面" /></a-card>
        <template v-else>
          <a-card v-if="detail" class="general-card" title="基本信息"><div class="pro-detail"><div class="pro-detail-grid"><div v-for="item in [{label:'断面名称',value:record.name},{label:'断面编码',value:record.code},{label:'高程基准',value:record.datum},{label:'资料来源',value:record.source},{label:'测量日期',value:record.measuredOn}]" :key="item.label" class="pro-detail-field"><div class="pro-detail-label">{{item.label}}</div><div class="pro-detail-value">{{item.value || '—'}}</div></div></div></div></a-card>
          <a-form v-else ref="form" :model="record" :rules="rules" layout="vertical" class="section-form">
            <a-card class="general-card" title="基本信息"><a-row :gutter="24"><a-col :xs="24" :md="12"><a-form-item label="断面名称" field="name"><a-input v-model="record.name" placeholder="输入断面名称" /></a-form-item></a-col><a-col :xs="24" :md="12"><a-form-item label="断面编码" field="code"><a-input v-model="record.code" placeholder="输入断面编码" /></a-form-item></a-col><a-col :xs="24" :md="12"><a-form-item label="状态"><a-select v-model="record.status" :options="[{value:'enabled',label:'启用'},{value:'disabled',label:'停用'}]" /></a-form-item></a-col><a-col :xs="24" :md="12"><a-form-item label="高程基准"><a-input v-model="record.datum" /></a-form-item></a-col><a-col :xs="24" :md="12"><a-form-item label="资料来源"><a-input v-model="record.source" placeholder="填写资料依据" /></a-form-item></a-col><a-col :xs="24" :md="12"><a-form-item label="测量日期"><a-date-picker v-model="record.measuredOn" style="width:100%" allow-clear /></a-form-item></a-col></a-row></a-card>
            <a-card class="general-card" title="关联河段"><a-form-item label="河段"><a-select v-model="reachKeys" :options="SpatialArchive.options('reach')" multiple allow-clear placeholder="选择已有河段" /></a-form-item><div v-for="link in record.reachLinks" :key="link.reachKey" class="spatial-link-row"><span>{{name(link.reachKey)}}</span><a-input v-model="link.stake" placeholder="河段桩号" /><a-input v-model="link.role" placeholder="作用说明" /></div><a-form-item label="剖面对应河段"><a-select v-model="record.profileReachKey" :options="reachOptions" placeholder="明确本组高程的左右岸方向" /></a-form-item></a-card>
            <a-card class="general-card" title="断面高程与水位界限"><a-row :gutter="24"><a-col v-for="field in elevationFields" :key="field.key" :xs="24" :md="8"><a-form-item :label="field.label"><a-input-number v-model="record[field.key]" :precision="2" placeholder="未测可留空" style="width:100%" /></a-form-item></a-col><a-col :xs="24" :md="12"><a-form-item label="警戒水位（m）"><a-input-number v-model="record.water.warn" :precision="2" placeholder="可留空" style="width:100%" /></a-form-item></a-col><a-col :xs="24" :md="12"><a-form-item label="保证水位（m）"><a-input-number v-model="record.water.ensure" :precision="2" placeholder="可留空" style="width:100%" /></a-form-item></a-col></a-row></a-card>
          </a-form>
          <a-card v-if="detail" class="general-card" title="关联河段"><a-table :bordered="false" :pagination="false" row-key="reachKey" :data="record.reachLinks" :columns="[{title:'河段',slotName:'reach'},{title:'桩号',dataIndex:'stake'},{title:'作用',dataIndex:'role'}]"><template #reach="{record:link}">{{name(link.reachKey)}}</template></a-table></a-card>
          <a-card v-if="detail" class="general-card" title="断面高程与水位界限"><div class="section-level-grid"><div v-for="field in elevationFields" :key="field.key"><span>{{field.label}}</span><strong>{{fmt(record[field.key])}}</strong></div><div><span>警戒水位</span><strong>{{fmt(record.water.warn)}}</strong></div><div><span>保证水位</span><strong>{{fmt(record.water.ensure)}}</strong></div></div></a-card>
          <a-card class="general-card" title="横剖面"><template #extra>{{record.profileReachKey ? name(record.profileReachKey) : '对应河段待补'}}</template><section-profile :record="record" /></a-card>
          <a-card v-if="detail && record.stations.length" class="general-card" title="关联测站"><a-table :bordered="false" :pagination="false" :data="record.stations" :columns="[{title:'站点编码',dataIndex:'code'},{title:'站点名称',dataIndex:'name'},{title:'用途',dataIndex:'purpose'},{title:'监测指标',dataIndex:'point'}]" /></a-card>
        </template>
        <div v-if="leaving" class="section-leave-mask" @keydown.esc="resume" @keydown.tab="trapDialog"><section role="dialog" aria-modal="true" aria-labelledby="section-leave-title" class="section-leave-dialog"><h3 id="section-leave-title">放弃未保存内容？</h3><p>当前修改尚未保存。</p><a-space><a-button @click="resume">继续编辑</a-button><a-button type="primary" @click="discard">放弃修改</a-button></a-space></section></div>
      </div>`,
      setup() { return { SpatialArchive: store } },
    }
    global.mountProPage({ pageKey: store.PAGE_KEYS.section, title: detail ? '断面详情' : creating ? '新增断面' : '编辑断面', pageComponent: Page, breadcrumb: true })
  }
  global.ControlSectionPages = { mount }
  // 列表页启用/停用、删除也写回同一缓存，避免刷新后回退
  global.ControlSectionStore = {
    save(records) {
      if (Array.isArray(records)) store.data.sections.splice(0, store.data.sections.length, ...records)
      if (typeof store.persistRecords === 'function') store.persistRecords()
    },
  }
})(window)
