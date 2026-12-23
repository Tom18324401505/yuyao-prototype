/**
 * 空间关系运行时
 * 控制断面详情／新增／编辑使用独立页面；其他模块沿用既有承载方式，字段由 FIELD_SCHEMAS 对齐。
 */
;(function (global) {
  const ArcoVue = global.ArcoVue
  const store = global.SpatialArchive

  function openConfirm(options) {
    return ArcoVue.Modal.confirm({
      simple: true,
      titleAlign: 'start',
      modalClass: 'pro-confirm-modal',
      width: 360,
      ...options,
    })
  }

  function entityTitle(entity) {
    return {
      township: '项目行政区划',
      basin: '流域',
      subBasin: '子流域',
      river: '河流',
      reach: '河段',
      section: '断面',
      riverZone: '河区',
      spatialZone: '分区',
    }[entity] || '空间对象'
  }

  function moduleTitle(entity) {
    return {
      township: '项目行政区划',
      basin: '流域与河区',
      subBasin: '流域与河区',
      river: '河流管理',
      reach: '河流管理',
      section: '断面管理',
      riverZone: '流域与河区',
      spatialZone: '分区管理',
    }[entity] || '空间关系'
  }

  function listEntityOf(entity) {
    if (entity === 'subBasin') return 'basin'
    if (entity === 'reach') return 'river'
    return entity
  }

  function collectionOf(entity) {
    return {
      township: store.administrativeRegions(),
      basin: store.data.basins,
      subBasin: store.data.subBasins,
      river: store.data.rivers,
      reach: store.data.reaches,
      section: store.data.sections,
      riverZone: store.data.riverZones,
      spatialZone: store.data.spatialZones,
    }[entity] || []
  }

  function displayFieldValue(entity, record, field) {
    if (!record) return '—'
    const value = record[field.key]
    if (field.type === 'status') return store.statusText(value)
    if (field.type === 'number') {
      if (value === null || value === undefined || value === '') return '—'
      return Number.isFinite(Number(value)) ? Number(value).toFixed(2) : '—'
    }
    if (field.type === 'catalogType') return value === 'city' ? '市级' : value === 'street' ? '街道' : value === 'township' ? '乡镇' : (value || '—')
    if (field.type === 'zoneType') return value || '—'
    if (field.type === 'select') return value ? store.nameOf(field.options, value) : '—'
    if (field.type === 'multi') {
      return (value || []).map((k) => store.nameOf(field.options, k)).filter(Boolean).join('、') || '—'
    }
    if (field.type === 'zoneRef') {
      return value ? store.nameOf('riverZone', value) : '未划区'
    }
    if (field.type === 'riverParents') {
      const info = store.riverAutoParents(record)
      const parts = []
      if (info.tags.length) parts.push(info.tags.map((tag) => tag.label).join('、'))
      if (info.orphanZones.length) parts.push('所选河区未归属子流域：' + info.orphanZones.join('、'))
      return parts.length ? parts.join('；') : '—'
    }
    if (field.type === 'linkedRivers') {
      return store.riversLinkedTo(entity, record.key).map((river) => river.name).join('、') || '—'
    }
    if (field.type === 'water') {
      const w = value || {}
      return [
        '警戒 ' + store.formatWater(w.warn),
        '保证 ' + store.formatWater(w.ensure),
      ].join('　')
    }
    if (field.type === 'reachLinks') {
      return (value || [])
        .map((link) => store.nameOf('reach', link.reachKey) + (link.stake ? '（' + link.stake + '）' : ''))
        .join('、') || '—'
    }
    if (field.key === 'code') {
      const code = store.publicCode(value)
      return code || '—'
    }
    if (field.type === 'stations') {
      return (value || []).map((s) => s.name + '/' + (s.purpose || '—') + '/' + (s.point || '—')).join('；') || '—'
    }
    return value === null || value === undefined || value === '' ? '—' : value
  }

  function emptyForm(entity, parentKey) {
    const base = {
      key: '',
      code: '',
      name: '',
      status: 'enabled',
      source: '人工维护',
      basinKey: entity === 'subBasin' ? (parentKey || undefined) : undefined,
      riverKey: entity === 'reach' ? (parentKey || undefined) : undefined,
      subBasinKey: entity === 'riverZone' ? (parentKey || '') : undefined,
      basinKeys: [],
      subBasinKeys: [],
      riverZoneKeys: [],
      townshipKeys: [],
      reachKeys: [],
      reachLinks: [],
      zoneKey: '',
      zoneType: '分区',
      parentKey: undefined,
      datum: '1985国家高程基准',
      bed: null,
      water: { warn: null, ensure: null },
      stations: [],
      stationsText: '',
    }
    return base
  }

  function recordToForm(entity, record) {
    const form = Object.assign(emptyForm(entity), store.clone(record || {}))
    if (entity === 'section') {
      form.reachKeys = (record.reachLinks || []).map((l) => l.reachKey)
      form.reachLinks = store.clone(record.reachLinks || [])
      form.stationsText = (record.stations || []).map((s) => s.name + '/' + (s.purpose || '') + '/' + (s.point || '')).join('\n')
    }
    if (entity === 'spatialZone') {
      form.stationsText = (record.stations || []).map((s) => s.name + '/' + (s.purpose || '') + '/' + (s.point || '')).join('\n')
    }
    return form
  }

  function parseLines(text, mapper) {
    return String(text || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map(mapper)
  }

  function formToRecord(entity, form) {
    const payload = store.clone(form)
    if (!payload.key) payload.key = entity + '-' + Date.now()
    if (entity === 'section') {
      payload.reachLinks = (payload.reachLinks || []).map((link) => ({
        reachKey: link.reachKey,
        stake: link.stake || '',
        role: link.role || '',
      }))
      payload.stations = parseLines(payload.stationsText, (line) => {
        const [name, purpose, point] = line.split('/')
        return { name: name || line, purpose: purpose || '—', point: point || '—' }
      })
      delete payload.reachKeys
      delete payload.stationsText
    }
    if (entity === 'spatialZone') {
      payload.zoneType = '分区'
      payload.stations = parseLines(payload.stationsText, (line) => {
        const [name, purpose, point] = line.split('/')
        return { name: name || line, purpose: purpose || '—', point: point || '—' }
      })
      delete payload.stationsText
      delete payload.source
    }
    delete payload.stationsText
    return payload
  }

  function saveRecord(entity, form, editingKey) {
    if (entity === 'river') {
      const linkCount = (form.basinKeys || []).length + (form.subBasinKeys || []).length + (form.riverZoneKeys || []).length
      if (!linkCount) {
        ArcoVue.Message.error('请至少直接关联一个流域、子流域或河区')
        return null
      }
    }
    const payload = formToRecord(entity, form)
    if (entity === 'basin' && editingKey) {
      const existing = store.byKey(store.data.basins, editingKey)
      if (existing) {
        payload.name = existing.name
        payload.code = existing.code
      }
    }
    const regions = entity === 'township' ? store.administrativeRegions() : collectionOf(entity)
    const duplicated = regions.some((item) => item.code === payload.code && item.key !== (payload.key || editingKey))
    if (duplicated) {
      ArcoVue.Message.error('编码已存在')
      return null
    }
    if (entity === 'township' && (payload.catalogType === 'city' || payload.key === 'city')) {
      Object.assign(store.data.administrativeRoot, payload)
      store.persistRecords()
      return store.data.administrativeRoot
    }
    const list = entity === 'township' ? store.data.townships : regions
    const index = list.findIndex((item) => item.key === payload.key)
    if (index >= 0) list.splice(index, 1, payload)
    else list.push(payload)
    store.persistRecords()
    return payload
  }

  const overlayTemplates = {
    detailBody: `
      <div class="spatial-overlay-body" v-if="detailRecord">
        <div class="pro-detail">
          <div class="pro-detail-grid">
            <div
              class="pro-detail-field"
              v-for="field in detailFields"
              :key="field.key"
              :class="{ 'is-full': field.span === 24 || field.type === 'water' || field.type === 'reachLinks' || field.type === 'stations' || field.type === 'riverParents' || field.type === 'linkedRivers' }"
            >
              <div class="pro-detail-label">
                {{ field.label }}
                <span v-if="field.detailOnly" class="spatial-field-tag">只读</span>
              </div>
              <div class="pro-detail-value">{{ displayField(detailEntity, detailRecord, field) }}</div>
            </div>
          </div>
        </div>
        <template v-if="detailRelationRows.length">
          <div class="form-section-title" style="margin-top:16px">{{ detailRelationTitle }}</div>
          <a-table
            row-key="key"
            size="small"
            :pagination="false"
            :bordered="false"
            :columns="detailRelationColumns"
            :data="detailRelationRows"
          >
            <template #operations="{ record }">
              <a-button type="text" @click="openDetail(record.entity, record.key)"><template #icon><icon-eye /></template>查看</a-button>
            </template>
          </a-table>
        </template>
      </div>
      <a-empty v-else description="未找到对象" />
    `,
    editorBody: `
      <a-form ref="editorFormRef" layout="vertical" :model="editor" :rules="editorRules">
        <a-row :gutter="16">
          <template v-for="field in editorFields" :key="field.key">
            <a-col :span="field.span === 24 || isMobile ? 24 : 12">
              <a-form-item
                v-if="field.type === 'text'"
                :label="field.label"
                :field="field.key"
                :required="!!field.required"
                asterisk-position="end"
              >
                <a-input v-model="editor[field.key]" :disabled="!!field.formReadonly" :placeholder="'请输入' + field.label" allow-clear />
              </a-form-item>
              <a-form-item v-else-if="field.type === 'number'" :label="field.label" :field="field.key">
                <a-input-number
                  v-model="editor[field.key]"
                  :precision="2"
                  style="width:100%"
                  placeholder="未测可留空"
                  :disabled="!!field.formReadonly"
                />
              </a-form-item>
              <a-form-item v-else-if="field.type === 'status'" :label="field.label" :field="field.key">
                <a-select v-model="editor.status" :options="statusEditOptions" :disabled="!!field.formReadonly" />
              </a-form-item>
              <a-form-item
                v-else-if="field.type === 'select'"
                :label="field.label"
                :field="field.key"
                :required="!!field.required"
                asterisk-position="end"
              >
                <a-select
                  v-model="editor[field.key]"
                  :options="selectOptions(field)"
                  :placeholder="'请选择' + field.label"
                  allow-clear
                  allow-search
                  :disabled="!!field.formReadonly"
                />
              </a-form-item>
              <a-form-item v-else-if="field.type === 'multi'" :label="field.label" :field="field.key">
                <administrative-select v-if="field.options === 'township'" v-model="editor[field.key]" multiple township-only placeholder="选择覆盖乡镇街道" />
                <a-select
                  v-else
                  v-model="editor[field.key]"
                  :options="selectOptions(field)"
                  multiple
                  allow-clear
                  allow-search
                  :placeholder="'请选择' + field.label"
                />
              </a-form-item>
              <a-form-item v-else-if="field.type === 'riverParents'" :label="field.label">
                <div class="spatial-auto-parents">
                  <a-space wrap>
                    <a-tag v-for="tag in riverAutoParentInfo.tags" :key="tag.level + ':' + tag.key" size="small" color="arcoblue">{{ tag.label }}</a-tag>
                    <span v-if="!riverAutoParentInfo.tags.length" class="spatial-auto-empty">—</span>
                  </a-space>
                  <p v-if="riverAutoParentInfo.orphanZones.length" class="spatial-form-tip">所选河区未归属子流域：{{ riverAutoParentInfo.orphanZones.join('、') }}，暂无法自动关联上级。</p>
                </div>
              </a-form-item>
              <a-form-item v-else-if="field.type === 'zoneRef'" :label="field.label">
                <a-input :model-value="editor.zoneKey ? store.nameOf('riverZone', editor.zoneKey) : '未划区（河区管理维护）'" disabled />
              </a-form-item>
              <a-form-item v-else-if="field.type === 'reachLinks'" :label="field.label">
                <a-select
                  v-model="editor.reachKeys"
                  :options="store.options('reach')"
                  multiple
                  allow-clear
                  placeholder="可多选河段"
                  style="margin-bottom:8px"
                />
                <div v-for="link in editor.reachLinks" :key="link.reachKey" class="spatial-link-row">
                  <div class="spatial-link-name">{{ store.nameOf('reach', link.reachKey) }}</div>
                  <a-input v-model="link.stake" placeholder="桩号" allow-clear />
                  <a-input v-model="link.role" placeholder="作用说明" allow-clear />
                </div>
              </a-form-item>
              <a-form-item v-else-if="field.type === 'water'" :label="field.label + '（单位 m，缺资料不补 0）'">
                <a-row :gutter="12">
                  <a-col :span="12"><a-form-item label="警戒" hide-label><a-input-number v-model="editor.water.warn" :precision="2" style="width:100%" placeholder="可留空" /></a-form-item></a-col>
                  <a-col :span="12"><a-form-item label="保证" hide-label><a-input-number v-model="editor.water.ensure" :precision="2" style="width:100%" placeholder="可留空" /></a-form-item></a-col>
                </a-row>
              </a-form-item>
              <a-form-item v-else-if="field.type === 'stations'" :label="field.label">
                <a-textarea v-model="editor.stationsText" :auto-size="{ minRows: 2, maxRows: 5 }" placeholder="每行：站点/用途/测点" />
              </a-form-item>
            </a-col>
          </template>
        </a-row>
      </a-form>
    `,
  }

  function createOverlayState() {
    return {
      detailVisible: false,
      detailEntity: '',
      detailRecord: null,
      editorVisible: false,
      editorMode: 'create',
      editorEntity: '',
      editor: emptyForm('basin'),
      editorDirty: false,
      saving: false,
      suppressDirty: false,
    }
  }

  function createOverlayComputed() {
    return {
      detailFields() {
        return store.fieldsOf(this.detailEntity, 'detail').filter((field) => {
          if (field.key !== 'code') return true
          return !!store.publicCode(this.detailRecord && this.detailRecord.code)
        })
      },
      editorFields() {
        return store.fieldsOf(this.editorEntity, 'form')
      },
      detailTitle() {
        return entityTitle(this.detailEntity) + '详情'
      },
      editorTitle() {
        return (this.editorMode === 'create' ? '新增' : '编辑') + entityTitle(this.editorEntity)
      },
      statusEditOptions() {
        return [
          { label: '启用', value: 'enabled' },
          { label: '停用', value: 'disabled' },
        ]
      },
      editorRules() {
        const rules = {}
        store.fieldsOf(this.editorEntity, 'form').forEach((field) => {
          if (field.required && field.editable) {
            rules[field.key] = [{ required: true, message: '请填写' + field.label }]
          }
        })
        return rules
      },
      riverAutoParentInfo() {
        if (this.editorEntity !== 'river' || !this.editor) return { tags: [], orphanZones: [] }
        return store.riverAutoParents(this.editor)
      },
      detailRelationTitle() {
        return {
          basin: '下属子流域',
          subBasin: '关联河流',
          river: '所属河段',
          reach: '关联断面',
          section: '关联河段明细',
          riverZone: '已划区河段',
          township: '覆盖河区',
        }[this.detailEntity] || ''
      },
      detailRelationColumns() {
        if (this.detailEntity === 'section') {
          return [
            { title: '河段', dataIndex: 'name', minWidth: 140 },
            { title: '所属河流', dataIndex: 'river', width: 120 },
            { title: '桩号', dataIndex: 'stake', width: 110 },
            { title: '操作', dataIndex: 'operations', width: 80, slotName: 'operations' },
          ]
        }
        if (this.detailEntity === 'reach') {
          return [
            { title: '断面', dataIndex: 'name', minWidth: 140 },
            { title: '桩号', dataIndex: 'stake', width: 110 },
            { title: '作用', dataIndex: 'role', width: 110 },
            { title: '操作', dataIndex: 'operations', width: 80, slotName: 'operations' },
          ]
        }
        return [
          { title: '名称', dataIndex: 'name', minWidth: 140 },
          { title: '编码', dataIndex: 'code', width: 110 },
          { title: '操作', dataIndex: 'operations', width: 80, slotName: 'operations' },
        ]
      },
      detailRelationRows() {
        const r = this.detailRecord
        const entity = this.detailEntity
        if (!r) return []
        if (entity === 'basin') {
          return store.data.subBasins.filter((i) => i.basinKey === r.key).map((i) => ({ key: i.key, name: i.name, code: i.code, entity: 'subBasin' }))
        }
        if (entity === 'subBasin') {
          return store.data.rivers.filter((i) => store.riverEffectiveSubBasinKeys(i).includes(r.key)).map((i) => ({ key: i.key, name: i.name, code: i.code, entity: 'river' }))
        }
        if (entity === 'river') {
          return store.data.reaches.filter((i) => i.riverKey === r.key).map((i) => ({ key: i.key, name: i.name, code: i.code, entity: 'reach' }))
        }
        if (entity === 'reach') {
          return store.data.sections
            .filter((sec) => (sec.reachLinks || []).some((l) => l.reachKey === r.key))
            .map((sec) => {
              const link = (sec.reachLinks || []).find((l) => l.reachKey === r.key) || {}
              return { key: sec.key, name: sec.name, stake: link.stake || '—', role: link.role || '—', entity: 'section' }
            })
        }
        if (entity === 'section') {
          return (r.reachLinks || []).map((link) => {
            const reach = store.byKey(store.data.reaches, link.reachKey)
            return {
              key: link.reachKey,
              name: reach?.name || link.reachKey,
              river: reach ? store.nameOf('river', reach.riverKey) : '—',
              stake: link.stake || '—',
              entity: 'reach',
            }
          })
        }
        if (entity === 'riverZone') {
          return (r.reachKeys || []).map((key) => {
            const reach = store.byKey(store.data.reaches, key)
            return { key, name: reach?.name || key, code: reach?.code || '—', entity: 'reach' }
          })
        }
        if (entity === 'township') {
          return (r.coverZones || []).map((key) => ({ key, name: store.nameOf('riverZone', key), code: '', entity: 'riverZone' }))
        }
        return []
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 640
      },
      modalWidth() {
        return this.isMobile ? 'calc(100vw - 32px)' : 720
      },
    }
  }

  function createOverlayMethods(hostEntity) {
    return {
      displayField: displayFieldValue,
      selectOptions(field) {
        if (field.options === 'spatialZone') {
          return store.options('spatialZone', (item) => item.key !== this.editor.key)
        }
        return store.options(field.options)
      },
      openDetail(entity, key) {
        if (entity === 'river') { global.location.href = store.href('river', 'detail', { id: key }); return }
        if (entity === 'section') { global.location.href = store.href(entity, 'detail', { id: key }); return }
        const record = store.byKey(collectionOf(entity), key)
        this.detailEntity = entity
        this.detailRecord = record ? store.clone(record) : null
        this.detailVisible = true
      },
      openCreate(entity, parentKey) {
        if (entity === 'basin') {
          ArcoVue.Message.warning('八大流域为内置数据，不支持新增')
          return
        }
        if (entity === 'river') { global.location.href = store.href('river', 'create'); return }
        if (entity === 'section') { global.location.href = store.href(entity, 'create'); return }
        this.suppressDirty = true
        this.editorMode = 'create'
        this.editorEntity = entity
        this.editor = emptyForm(entity, parentKey)
        this.editorDirty = false
        this.editorVisible = true
        this.$nextTick(() => { this.suppressDirty = false })
      },
      openEdit(entity, key) {
        if (entity === 'river') { global.location.href = store.href('river', 'edit', { id: key }); return }
        if (entity === 'section') { global.location.href = store.href(entity, 'edit', { id: key }); return }
        const record = store.byKey(collectionOf(entity), key)
        if (!record) {
          ArcoVue.Message.warning('未找到对象')
          return
        }
        this.suppressDirty = true
        this.editorMode = 'edit'
        this.editorEntity = entity
        this.editor = recordToForm(entity, record)
        this.editorDirty = false
        this.editorVisible = true
        this.$nextTick(() => { this.suppressDirty = false })
      },
      closeDetail() {
        this.detailVisible = false
      },
      closeEditor() {
        const leave = () => {
          this.editorVisible = false
          this.editorDirty = false
        }
        if (!this.editorDirty) return leave()
        openConfirm({
          title: '放弃未保存内容？',
          content: '当前表单有未保存修改。',
          okText: '放弃',
          cancelText: '继续编辑',
          onOk: leave,
        })
      },
      openEditFromDetail() {
        if (!this.detailRecord) return
        const entity = this.detailEntity
        const key = this.detailRecord.key
        this.detailVisible = false
        this.openEdit(entity, key)
      },
      onSaveEditor() {
        const formRef = this.$refs.editorFormRef
        const run = () => {
          this.saving = true
          global.setTimeout(() => {
            const saved = saveRecord(this.editorEntity, this.editor, this.editor.key)
            this.saving = false
            if (!saved) return
            this.editorDirty = false
            this.editorVisible = false
            ArcoVue.Message.success(this.editorMode === 'create' ? '新增成功' : '保存成功')
            if (typeof this.afterSave === 'function') this.afterSave(saved)
            this.openDetail(this.editorEntity, saved.key)
          }, 220)
        }
        if (!formRef || typeof formRef.validate !== 'function') return run()
        formRef.validate((errors) => {
          if (errors) {
            ArcoVue.Message.error('请完善必填项后再提交')
            return
          }
          run()
        })
      },
      syncReachLinks() {
        if (this.editorEntity !== 'section') return
        const keys = this.editor.reachKeys || []
        this.editor.reachLinks = keys.map((reachKey) => {
          const old = (this.editor.reachLinks || []).find((l) => l.reachKey === reachKey)
          return old || { reachKey, stake: '', role: '' }
        })
      },
      consumePanelQuery() {
        const q = store.query()
        const panel = q.get('panel')
        const id = q.get('id') || ''
        const child = q.get('child')
        const parent = q.get('parent') || ''
        if (!panel) return
        const entity = child || hostEntity
        if (panel === 'detail' && id) this.openDetail(entity, id)
        if (panel === 'edit' && id) this.openEdit(entity, id)
        if (panel === 'create') this.openCreate(entity, parent)
        if (global.history && global.history.replaceState) {
          const url = global.location.pathname + global.location.hash
          global.history.replaceState({}, '', url)
        }
      },
    }
  }

  function overlayChrome(readonlyHost) {
    return `
      <a-drawer
        v-model:visible="detailVisible"
        :width="drawerWidth"
        unmount-on-close
        :footer="false"
        @cancel="closeDetail"
      >
        <template #title>{{ detailTitle }}</template>
        <div class="spatial-detail-bar" style="margin-top:0">
          <a-space>
            <a-tag v-if="detailRecord" :color="detailRecord.status === 'enabled' ? 'green' : 'gray'" size="small">
              {{ store.statusText(detailRecord.status) }}
            </a-tag>
          </a-space>
          <a-button v-if="detailRecord && !${readonlyHost ? 'true' : 'false'} && detailEntity !== 'township'" type="primary" size="small" @click="openEditFromDetail">编辑</a-button>
        </div>
        ${overlayTemplates.detailBody}
      </a-drawer>

      <a-modal
        v-model:visible="editorVisible"
        :title="editorTitle"
        :width="modalWidth"
        unmount-on-close
        :mask-closable="false"
        :footer="true"
        @cancel="closeEditor"
      >
        ${overlayTemplates.editorBody}
        <template #footer>
          <a-button @click="closeEditor">取消</a-button>
          <a-button type="primary" :loading="saving" @click="onSaveEditor">保存</a-button>
        </template>
      </a-modal>
    `
  }

  /* ---------- Flat list ---------- */
  function createFlatListPage(cfg) {
    const entity = cfg.entity
    const readonly = !!cfg.readonly

    return {
      name: 'SpatialFlatListPage',
      components: { AdministrativeSelect: store.AdministrativeSelect },
      data() {
        const saved = store.loadListState(entity)
        return Object.assign(createOverlayState(), {
          form: {
            keyword: saved.keyword || '',
            status: saved.status || '',
            catalogType: saved.catalogType || '',
            basinKey: saved.basinKey || '',
            riverKey: saved.riverKey || '',
            zoneKey: saved.zoneKey || '',
          },
          isMobile: global.innerWidth <= 768,
          data: [],
          loading: false,
          administrativeExpandedKeys: ['city'],
          pagination: {
            current: saved.page || 1,
            pageSize: saved.pageSize || 10,
            total: 0,
          },
        })
      },
      computed: Object.assign(createOverlayComputed(), {
        statusOptions() {
          return [
            { label: '全部', value: '' },
            { label: '启用', value: 'enabled' },
            { label: '停用', value: 'disabled' },
          ]
        },
        basinOptions() {
          return store.data.basins.map((item) => ({ label: item.name, value: item.key }))
        },
        riverOptions() {
          const basinKey = this.form.basinKey
          return store.data.rivers
            .filter((river) => !basinKey || store.riverEffectiveBasinKeys(river).indexOf(basinKey) >= 0)
            .map((river) => ({ label: river.name, value: river.key }))
        },
        zoneOptions() {
          const riverKey = this.form.riverKey
          const zones = store.data.riverZones
          if (!riverKey) return zones.map((zone) => ({ label: zone.name, value: zone.key }))
          const used = store.data.reaches
            .filter((reach) => reach.riverKey === riverKey && reach.zoneKey)
            .map((reach) => reach.zoneKey)
          return zones.filter((zone) => used.indexOf(zone.key) !== -1).map((zone) => ({ label: zone.name, value: zone.key }))
        },
        catalogTypeOptions() {
          return [
            { label: '全部', value: '' },
            { label: '市级', value: 'city' },
            { label: '乡镇', value: 'township' },
            { label: '街道', value: 'street' },
          ]
        },
        columns() {
          if (entity === 'township') {
            return [
              { title: '名称', dataIndex: 'name', width: 180 },
              { title: '编码', dataIndex: 'code', width: 120 },
              { title: '目录类型', dataIndex: 'catalogTypeLabel', width: 110 },
              { title: '来源', dataIndex: 'source', width: 120 },
              { title: '状态', dataIndex: 'status', width: 90, slotName: 'status' },
              { title: '操作', dataIndex: 'operations', width: 140, slotName: 'operations' },
            ]
          }
          if (entity === 'section') {
            return [
              { title: '断面名称', dataIndex: 'name', width: 140 },
              { title: '左岸堤顶（m）', dataIndex: 'leftCrestText', width: 125 },
              { title: '右岸堤顶（m）', dataIndex: 'rightCrestText', width: 125 },
              { title: '河底高程（m）', dataIndex: 'bedText', width: 125 },
              { title: '警戒水位（m）', dataIndex: 'warnText', width: 120 },
              { title: '保证水位（m）', dataIndex: 'ensureText', width: 120 },
              { title: '关联测站', dataIndex: 'stationsText', width: 185, ellipsis: true, tooltip: true },
              { title: '关联河段', dataIndex: 'reachText', width: 170, ellipsis: true, tooltip: true },
              { title: '状态', dataIndex: 'status', width: 95, slotName: 'status' },
              { title: '操作', dataIndex: 'operations', width: 170, slotName: 'operations' },
            ]
          }
          if (entity === 'river') {
            return [
              { title: '河流名称', dataIndex: 'name', width: 200 },
              { title: '河流编码', dataIndex: 'code', width: 130 },
              { title: '所属流域河区', dataIndex: 'lineageText', width: 260, ellipsis: true, tooltip: true },
              { title: '长度（km）', dataIndex: 'lengthText', width: 110 },
              { title: '状态', dataIndex: 'status', width: 100, slotName: 'status' },
              { title: '操作', dataIndex: 'operations', width: 140, slotName: 'operations' },
            ]
          }
          return [
            { title: '名称', dataIndex: 'name', width: 180 },
            { title: '编码', dataIndex: 'code', width: 120 },
            { title: '上级分区', dataIndex: 'parentName', width: 140 },
            { title: '状态', dataIndex: 'status', width: 90, slotName: 'status' },
            { title: '操作', dataIndex: 'operations', width: 180, slotName: 'operations' },
          ]
        },
      }),
      watch: {
        editor: {
          deep: true,
          handler() {
            if (!this.suppressDirty && this.editorVisible) this.editorDirty = true
          },
        },
        'editor.reachKeys'() {
          this.syncReachLinks()
        },
      },
      mounted() {
        this._onResize = () => { this.isMobile = global.innerWidth <= 768 }
        global.addEventListener('resize', this._onResize)
        this.fetchData(this.pagination.current, this.pagination.pageSize)
        this.consumePanelQuery()
      },
      beforeUnmount() {
        global.removeEventListener('resize', this._onResize)
      },
      methods: Object.assign(createOverlayMethods(entity), {
        persist() {
          store.saveListState(entity, {
            keyword: this.form.keyword,
            status: this.form.status,
            catalogType: this.form.catalogType,
            basinKey: this.form.basinKey,
            riverKey: this.form.riverKey,
            zoneKey: this.form.zoneKey,
            page: this.pagination.current,
            pageSize: this.pagination.pageSize,
          })
        },
        // 断面按所属河段归到河流、子流域与河区，支持流域—河流—河区筛选
        matchSectionScope(item) {
          const f = this.form
          if (!f.basinKey && !f.riverKey && !f.zoneKey) return true
          const reachKeys = (item.reachLinks || []).map((link) => link.reachKey)
          if (!reachKeys.length) return false
          const reachOf = (key) => store.byKey(store.data.reaches, key)
          if (f.riverKey && !reachKeys.some((key) => {
            const reach = reachOf(key)
            return reach && reach.riverKey === f.riverKey
          })) return false
          if (f.basinKey && !reachKeys.some((key) => {
            const reach = reachOf(key)
            const river = reach && store.byKey(store.data.rivers, reach.riverKey)
            return river && store.riverEffectiveBasinKeys(river).indexOf(f.basinKey) >= 0
          })) return false
          if (f.zoneKey && !reachKeys.some((key) => {
            const reach = reachOf(key)
            return reach && reach.zoneKey === f.zoneKey
          })) return false
          return true
        },
        onBasinChange() {
          if (!this.riverOptions.some((option) => option.value === this.form.riverKey)) this.form.riverKey = ''
          this.onRiverChange()
        },
        onRiverChange() {
          if (!this.zoneOptions.some((option) => option.value === this.form.zoneKey)) this.form.zoneKey = ''
        },
        onToggleSectionStatus(record, value) {
          const target = store.byKey(store.data.sections, record.key)
          if (!target) return
          target.status = value ? 'enabled' : 'disabled'
          record.status = target.status
          this.persistSections()
          ArcoVue.Message.success(value ? '已启用' : '已停用')
        },
        onDeleteSection(record) {
          ArcoVue.Modal.confirm({
            title: '删除断面',
            content: '确定删除「' + record.name + '」？关联该断面的测站将显示为未关联。',
            okText: '删除',
            cancelText: '取消',
            okButtonProps: { status: 'danger' },
            onOk: () => {
              const list = store.data.sections
              const index = list.findIndex((item) => item.key === record.key)
              if (index >= 0) list.splice(index, 1)
              this.persistSections()
              const total = Math.max(0, this.pagination.total - 1)
              const maxPage = Math.max(1, Math.ceil(total / this.pagination.pageSize))
              this.fetchData(Math.min(this.pagination.current, maxPage), this.pagination.pageSize)
              ArcoVue.Message.success('断面已删除')
            },
          })
        },
        persistSections() {
          if (global.ControlSectionStore) global.ControlSectionStore.save(store.data.sections)
        },
        fetchData(page, pageSize) {
          this.loading = true
          if (entity === 'township') {
            const tree = store.administrativeTree({keyword: this.form.keyword, predicate: item => store.matchStatus(item, this.form.status) && (!this.form.catalogType || item.catalogType === this.form.catalogType)})
            let count = 0
            const decorate = nodes => nodes.map(item => {
              count += 1
              return { ...item, catalogTypeLabel: item.catalogType === 'city' ? '市级' : item.catalogType === 'street' ? '街道' : '乡镇', ...(item.children ? {children: decorate(item.children)} : {}) }
            })
            this.data = decorate(tree)
            this.pagination = {current:1, pageSize, total:count}
            if (this.form.keyword || this.form.catalogType || this.form.status) this.administrativeExpandedKeys = tree.map(r => r.key)
            this.persist()
            this.loading = false
            return
          }
          const all = collectionOf(entity).filter((item) => {
            if (!store.matchKeyword(item, this.form.keyword)) return false
            if (!store.matchStatus(item, this.form.status)) return false
            if (entity === 'section' && !this.matchSectionScope(item)) return false
            if (entity === 'township' && this.form.catalogType && item.catalogType !== this.form.catalogType) return false
            if (entity === 'spatialZone' && this.form.catalogType && item.zoneType !== this.form.catalogType) return false
            return true
          }).map((item) => {
            const row = store.clone(item)
            row.code = store.publicCode(item.code)
            row.catalogTypeLabel = item.catalogType === 'street' ? '街道' : item.catalogType === 'township' ? '乡镇' : (item.zoneType || '—')
            row.parentName = item.parentKey ? store.nameOf('spatialZone', item.parentKey) : '—'
            if (entity === 'river') {
              row.lineageText = store.riverLineageText(item)
              row.lengthText = item.lengthKm === null || item.lengthKm === undefined || item.lengthKm === '' || !Number.isFinite(Number(item.lengthKm))
                ? '—'
                : Number(item.lengthKm).toFixed(2)
            }
            if (entity === 'section') {
              row.reachText = (item.reachLinks || []).map((link) => store.nameOf('reach', link.reachKey)).filter(Boolean).join('、') || '—'
              row.stationsText = (item.stations || []).map((s) => (s.name || '—') + (s.code ? '（' + s.code + '）' : '')).join('、') || '—'
              const numText = (value) => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? '—' : Number(value).toFixed(2))
              row.leftCrestText = numText(item.leftCrest)
              row.rightCrestText = numText(item.rightCrest)
              row.bedText = numText(item.bed)
              row.warnText = numText(item.water && item.water.warn)
              row.ensureText = numText(item.water && item.water.ensure)
            }
            return row
          })
          this.pagination.total = all.length
          this.pagination.current = page
          this.pagination.pageSize = pageSize
          const start = (page - 1) * pageSize
          this.data = all.slice(start, start + pageSize)
          this.persist()
          this.loading = false
        },
        afterSave() {
          this.fetchData(this.pagination.current, this.pagination.pageSize)
        },
        onSearch() { this.fetchData(1, this.pagination.pageSize) },
        onReset() {
          this.form = { keyword: '', status: '', catalogType: '', basinKey: '', riverKey: '', zoneKey: '' }
          this.fetchData(1, this.pagination.pageSize)
        },
        onPageChange(page) { this.fetchData(page, this.pagination.pageSize) },
        onPageSizeChange(pageSize) { this.fetchData(1, pageSize) },
      }),
      template: `
        <div class="list-search-table-page spatial-page">
          <a-card class="general-card pro-page-card">
            <a-row class="pro-search-panel pro-search-panel--single">
              <a-col :flex="isMobile ? '100%' : 1">
                <a-form class="pro-search-form is-collapsed" :model="form" :layout="isMobile ? 'vertical' : 'horizontal'" :label-col-props="isMobile ? undefined : { flex: '6em' }" :wrapper-col-props="isMobile ? undefined : { flex: 1 }" label-align="left">
                  <a-row :gutter="16">
                    <a-col :xs="24" :sm="12" :md="8">
                      <a-form-item field="keyword" :label="entity === 'section' ? '说明／编码' : '名称／编码'">
                        <a-input v-model="form.keyword" placeholder="输入查询内容" allow-clear @press-enter="onSearch" />
                      </a-form-item>
                    </a-col>
                    <a-col v-if="entity === 'township'" :xs="24" :sm="12" :md="8">
                      <a-form-item field="catalogType" label="目录类型">
                        <a-select v-model="form.catalogType" :options="catalogTypeOptions" allow-clear />
                      </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="12" :md="8">
                      <a-form-item field="status" label="状态">
                        <a-select v-model="form.status" :options="statusOptions" allow-clear />
                      </a-form-item>
                    </a-col>
                    <template v-if="entity === 'section'">
                      <a-col :xs="24" :sm="12" :md="8">
                        <a-form-item field="basinKey" label="流域">
                          <a-select v-model="form.basinKey" :options="basinOptions" placeholder="全部" allow-clear @change="onBasinChange" />
                        </a-form-item>
                      </a-col>
                      <a-col :xs="24" :sm="12" :md="8">
                        <a-form-item field="riverKey" label="河流">
                          <a-select v-model="form.riverKey" :options="riverOptions" placeholder="全部" allow-clear @change="onRiverChange" />
                        </a-form-item>
                      </a-col>
                      <a-col :xs="24" :sm="12" :md="8">
                        <a-form-item field="zoneKey" label="河区">
                          <a-select v-model="form.zoneKey" :options="zoneOptions" placeholder="全部" allow-clear />
                        </a-form-item>
                      </a-col>
                    </template>
                  </a-row>
                </a-form>
              </a-col>
              <a-col :flex="isMobile ? '100%' : 'none'" class="pro-search-actions is-collapsed" :class="{ 'is-mobile': isMobile }">
                <a-button type="primary" @click="onSearch"><template #icon><icon-search /></template>查询</a-button>
                <a-button @click="onReset"><template #icon><icon-refresh /></template>重置</a-button>
              </a-col>
            </a-row>
          </a-card>

          <a-card class="general-card">
            <div class="pro-toolbar">
              <h2 class="pro-menu-title">{{ menuTitle }}</h2>
              <div class="pro-toolbar-right" v-if="!readonly">
                <a-button type="primary" @click="openCreate(entity)"><template #icon><icon-plus /></template>{{ createLabel }}</a-button>
              </div>
            </div>
            <a-table row-key="key" :loading="loading" :columns="columns" :data="data" :pagination="false" :bordered="false" size="medium" :expanded-keys="entity==='township'?administrativeExpandedKeys:undefined" @update:expanded-keys="keys=>{if(entity==='township')administrativeExpandedKeys=keys}" :scroll="entity==='section'?{x:1300}:(entity==='township'?{x:760}:undefined)">
              <template #status="{ record }">
                <a-switch v-if="entity === 'section'" :model-value="record.status === 'enabled'" size="small" @change="(value) => onToggleSectionStatus(record, value)" />
                <a-tag v-else :color="record.status === 'enabled' ? 'green' : 'gray'" size="small">{{ store.statusText(record.status) }}</a-tag>
              </template>
              <template #operations="{ record }">
                <div class="pro-table-ops">
                  <a-button type="text" @click="openDetail(entity, record.key)"><template #icon><icon-eye /></template>查看</a-button>
                  <a-button v-if="!readonly" type="text" @click="openEdit(entity, record.key)"><template #icon><icon-edit /></template>编辑</a-button>
                  <a-button v-if="entity === 'section' && !readonly" type="text" status="danger" @click="onDeleteSection(record)">删除</a-button>
                </div>
              </template>
            </a-table>
            <div class="pro-table-footer">
              <span v-if="entity==='township'">共 {{pagination.total}} 项</span>
              <a-pagination
                v-if="entity!=='township'"
                :current="pagination.current"
                :page-size="pagination.pageSize"
                :total="pagination.total"
                show-total
                show-page-size
                @change="onPageChange"
                @page-size-change="onPageSizeChange"
              />
            </div>
          </a-card>
          ${overlayChrome(readonly)}
        </div>
      `,
      setup() {
        return {
          store,
          entity,
          readonly,
          menuTitle: moduleTitle(entity),
          createLabel: entity === 'section' ? '新增断面' : entity === 'spatialZone' ? '新增分区' : entity === 'river' ? '新增河流' : '新增',
        }
      },
    }
  }

  /* ---------- Hierarchy list ---------- */
  function createHierarchyPage(cfg) {
    const entity = cfg.entity
    const childEntity = cfg.childEntity
    const levels = Array.isArray(cfg.levels) && cfg.levels.length ? cfg.levels.slice() : [entity, childEntity].filter(Boolean)
    const rootEntity = levels[0]
    const supportsZones = levels.indexOf('riverZone') >= 0
    const focusChild = !!cfg.focusChild

    return {
      name: 'SpatialHierarchyPage',
      components: { AdministrativeSelect: store.AdministrativeSelect },
      data() {
        const saved = store.loadListState(entity)
        const q = store.query()
        const expand = q.get('expand') || ''
        const defaultExpanded = saved.expandedKeys && saved.expandedKeys.length
          ? saved.expandedKeys
          : (expand ? [expand] : (entity === 'basin' ? collectionOf(entity).map((item) => item.key) : []))
        return Object.assign(createOverlayState(), {
          form: { keyword: saved.keyword || '', status: saved.status || '' },
          isMobile: global.innerWidth <= 768,
          data: [],
          loading: false,
          expandedKeys: defaultExpanded,
          pagination: { current: saved.page || 1, pageSize: saved.pageSize || 10, total: 0 },
        })
      },
      computed: Object.assign(createOverlayComputed(), {
        statusOptions() {
          return [
            { label: '全部', value: '' },
            { label: '启用', value: 'enabled' },
            { label: '停用', value: 'disabled' },
          ]
        },
        columns() {
          const cols = [
            { title: '层级对象', dataIndex: 'name', width: 200, slotName: 'name' },
            { title: '类型', dataIndex: 'typeLabel', width: 96 },
          ]
          if (entity === 'river') cols.push({ title: '归属空间', dataIndex: 'linkText', width: 240, ellipsis: true, tooltip: true })
          cols.push({ title: '状态／归属', dataIndex: 'statusText', width: 140, slotName: 'statusText' })
          cols.push({ title: '操作', dataIndex: 'operations', width: levels.length > 2 ? 340 : 280, slotName: 'operations' })
          return cols
        },
      }),
      watch: {
        expandedKeys() { this.persist() },
        editor: {
          deep: true,
          handler() {
            if (!this.suppressDirty && this.editorVisible) this.editorDirty = true
          },
        },
        'editor.reachKeys'() {
          this.syncReachLinks()
        },
      },
      mounted() {
        this._onResize = () => { this.isMobile = global.innerWidth <= 768 }
        global.addEventListener('resize', this._onResize)
        if (focusChild && !this.expandedKeys.length) {
          this.expandedKeys = collectionOf(entity).map((item) => item.key)
        }
        this.fetchData(this.pagination.current, this.pagination.pageSize)
        this.consumePanelQuery()
      },
      beforeUnmount() {
        global.removeEventListener('resize', this._onResize)
      },
      methods: Object.assign(createOverlayMethods(entity), {
        persist() {
          store.saveListState(entity, {
            keyword: this.form.keyword,
            status: this.form.status,
            page: this.pagination.current,
            pageSize: this.pagination.pageSize,
            expandedKeys: this.expandedKeys,
          })
        },
        childLevelOf(level) {
          const index = levels.indexOf(level)
          return index >= 0 ? (levels[index + 1] || '') : ''
        },
        childrenOf(parentKey, parentLevel) {
          const childLevel = this.childLevelOf(parentLevel)
          if (childLevel === 'subBasin') return store.data.subBasins.filter((item) => item.basinKey === parentKey)
          if (childLevel === 'riverZone') return store.data.riverZones.filter((item) => item.subBasinKey === parentKey)
          if (childLevel === 'reach') return store.data.reaches.filter((item) => item.riverKey === parentKey)
          return []
        },
        rowOf(item, level) {
          const childLevel = this.childLevelOf(level)
          const children = childLevel ? this.childrenOf(item.key, level).map((child) => this.rowOf(child, childLevel)) : []
          const row = {
            key: item.key,
            name: item.name,
            code: store.publicCode(item.code),
            typeLabel: store.TYPE_LABEL[level],
            entity: level,
            level,
            isChild: level !== rootEntity,
            status: item.status,
            statusText: store.statusText(item.status),
            subBasinKey: item.subBasinKey || '',
            linkText: level === 'river' ? store.riverLineageText(item) : '',
          }
          if (children.length) row.children = children
          return row
        },
        buildTree() {
          const rows = collectionOf(entity).map((item) => this.rowOf(item, entity))
          if (supportsZones) {
            const validSubKeys = store.data.subBasins.map((item) => item.key)
            const orphans = store.data.riverZones.filter((zone) => !zone.subBasinKey || validSubKeys.indexOf(zone.subBasinKey) < 0)
            if (orphans.length) {
              rows.push({
                key: '__unassigned-river-zones__',
                name: '未归属子流域的河区',
                code: '',
                typeLabel: '分组',
                entity: 'group',
                level: 'group',
                isChild: false,
                status: '',
                statusText: '待归属',
                children: orphans.map((zone) => this.rowOf(zone, 'riverZone')),
              })
            }
          }
          return rows
        },
        pruneRows(rows) {
          const keyword = this.form.keyword
          const status = this.form.status
          const out = []
          ;(rows || []).forEach((row) => {
            const selfMatch = store.matchKeyword(row, keyword) && (row.entity === 'group' ? !status : store.matchStatus(row, status))
            const allChildren = row.children || []
            const matchedChildren = this.pruneRows(allChildren)
            if (selfMatch) out.push(Object.assign({}, row, allChildren.length ? { children: allChildren } : {}))
            else if (matchedChildren.length) out.push(Object.assign({}, row, { children: matchedChildren }))
          })
          return out
        },
        allKeys(rows) {
          return (rows || []).reduce((keys, row) => keys.concat(row.key, this.allKeys(row.children || [])), [])
        },
        fetchData(page, pageSize) {
          this.loading = true
          const tree = this.pruneRows(this.buildTree())
          this.pagination.total = tree.length
          this.pagination.current = page
          this.pagination.pageSize = pageSize
          const start = (page - 1) * pageSize
          this.data = tree.slice(start, start + pageSize)
          if (this.form.keyword || this.form.status) this.expandedKeys = this.allKeys(this.data)
          this.persist()
          this.loading = false
        },
        afterSave(saved) {
          if (saved) {
            const keys = [saved.key]
            if (saved.basinKey) keys.push(saved.basinKey)
            if (saved.subBasinKey) {
              keys.push(saved.subBasinKey)
              const sub = store.byKey(store.data.subBasins, saved.subBasinKey)
              if (sub && sub.basinKey) keys.push(sub.basinKey)
            }
            if (saved.riverKey) keys.push(saved.riverKey)
            if (store.data.riverZones.some((zone) => zone.key === saved.key) && !saved.subBasinKey) keys.push('__unassigned-river-zones__')
            this.expandedKeys = Array.from(new Set(this.expandedKeys.concat(keys.filter(Boolean))))
          }
          this.fetchData(this.pagination.current, this.pagination.pageSize)
        },
        onSearch() { this.fetchData(1, this.pagination.pageSize) },
        onReset() {
          this.form = { keyword: '', status: '' }
          this.fetchData(1, this.pagination.pageSize)
        },
        expandAll() { this.expandedKeys = this.allKeys(this.data) },
        collapseAll() { this.expandedKeys = [] },
        onPageChange(page) { this.fetchData(page, this.pagination.pageSize) },
        onPageSizeChange(pageSize) { this.fetchData(1, pageSize) },
        onDeleteRiverZone(record) {
          const reaches = store.data.reaches.filter((reach) => reach.zoneKey === record.key)
          const engineering = Object.keys(store.data.engineeringSpatial || {})
            .map((id) => store.data.engineeringSpatial[id])
            .filter((item) => item && item.riverZoneKey === record.key)
          const townships = store.administrativeRegions().filter((region) => (region.coverZones || []).indexOf(record.key) >= 0)
          if (reaches.length || engineering.length || townships.length) {
            const parts = []
            if (reaches.length) parts.push(reaches.length + ' 个河段')
            if (engineering.length) parts.push(engineering.length + ' 个工程档案')
            if (townships.length) parts.push(townships.length + ' 个行政区')
            ArcoVue.Modal.warning({
              title: '无法删除河区',
              content: '「' + record.name + '」仍被 ' + parts.join('、') + ' 引用，暂不能删除。请先解除关联，或将河区改为停用。',
              okText: '知道了',
            })
            return
          }
          ArcoVue.Modal.confirm({
            title: '删除河区',
            content: '确定删除「' + record.name + '」？删除后不可恢复。',
            okText: '删除',
            cancelText: '取消',
            okButtonProps: { status: 'danger' },
            onOk: () => {
              const list = store.data.riverZones
              const index = list.findIndex((zone) => zone.key === record.key)
              if (index >= 0) list.splice(index, 1)
              store.persistRecords()
              ArcoVue.Message.success('河区已删除')
              this.fetchData(this.pagination.current, this.pagination.pageSize)
            },
          })
        },
      }),
      template: `
        <div class="list-search-table-page spatial-page">
          <a-card class="general-card pro-page-card">
            <a-row class="pro-search-panel pro-search-panel--single">
              <a-col :flex="isMobile ? '100%' : 1">
                <a-form class="pro-search-form is-collapsed" :model="form" :layout="isMobile ? 'vertical' : 'horizontal'" :label-col-props="isMobile ? undefined : { flex: '6em' }" :wrapper-col-props="isMobile ? undefined : { flex: 1 }" label-align="left">
                  <a-row :gutter="16">
                    <a-col :xs="24" :sm="12" :md="8">
                      <a-form-item field="keyword" label="名称／编码">
                        <a-input v-model="form.keyword" placeholder="输入查询内容" allow-clear @press-enter="onSearch" />
                      </a-form-item>
                    </a-col>
                    <a-col :xs="24" :sm="12" :md="8">
                      <a-form-item field="status" label="状态">
                        <a-select v-model="form.status" :options="statusOptions" allow-clear />
                      </a-form-item>
                    </a-col>
                  </a-row>
                </a-form>
              </a-col>
              <a-col :flex="isMobile ? '100%' : 'none'" class="pro-search-actions is-collapsed" :class="{ 'is-mobile': isMobile }">
                <a-button type="primary" @click="onSearch"><template #icon><icon-search /></template>查询</a-button>
                <a-button @click="onReset"><template #icon><icon-refresh /></template>重置</a-button>
              </a-col>
            </a-row>
          </a-card>

          <a-card class="general-card">
            <div class="pro-toolbar">
              <h2 class="pro-menu-title">{{ menuTitle }}</h2>
              <div class="pro-toolbar-right">
                <a-button @click="expandAll">展开全部</a-button>
                <a-button @click="collapseAll">收起全部</a-button>
                <a-button v-if="entity !== 'basin'" type="primary" @click="openCreate(entity)">
                  <template #icon><icon-plus /></template>{{ createLabel }}
                </a-button>
              </div>
            </div>
            <a-table
              row-key="key"
              :loading="loading"
              :columns="columns"
              :data="data"
              :pagination="false"
              :bordered="false"
              size="medium"
              v-model:expanded-keys="expandedKeys"
            >
              <template #name="{ record }">
                <span>{{ record.name }}</span>
                <span v-if="record.code" class="spatial-code">{{ record.code }}</span>
                <a-tag v-if="record.entity === 'riverZone' && !record.subBasinKey" size="small" color="orange" style="margin-left:8px">未归属子流域</a-tag>
              </template>
              <template #statusText="{ record }">
                <a-tag v-if="record.entity === 'group'" size="small" color="orange">{{ record.statusText }}</a-tag>
                <a-tag v-else :color="record.status === 'enabled' ? 'green' : 'gray'" size="small">{{ record.statusText }}</a-tag>
              </template>
              <template #operations="{ record }">
                <div class="pro-table-ops">
                  <template v-if="record.entity === 'basin'">
                    <a-button type="text" @click="openDetail(record.entity, record.key)"><template #icon><icon-eye /></template>查看</a-button>
                    <a-button type="text" @click="openEdit(record.entity, record.key)"><template #icon><icon-edit /></template>编辑</a-button>
                    <a-button type="text" @click="openCreate('subBasin', record.key)"><template #icon><icon-plus /></template>新增子流域</a-button>
                  </template>
                  <template v-else-if="record.entity === 'subBasin'">
                    <a-button type="text" @click="openDetail(record.entity, record.key)"><template #icon><icon-eye /></template>查看</a-button>
                    <a-button type="text" @click="openEdit(record.entity, record.key)"><template #icon><icon-edit /></template>编辑</a-button>
                    <a-button type="text" @click="openCreate('riverZone', record.key)"><template #icon><icon-plus /></template>新增河区</a-button>
                  </template>
                  <template v-else-if="record.entity === 'riverZone'">
                    <a-button type="text" @click="openDetail(record.entity, record.key)"><template #icon><icon-eye /></template>查看</a-button>
                    <a-button type="text" @click="openEdit(record.entity, record.key)"><template #icon><icon-edit /></template>编辑</a-button>
                    <a-button type="text" status="danger" @click="onDeleteRiverZone(record)">删除</a-button>
                  </template>
                  <template v-else-if="record.entity === 'river'">
                    <a-button type="text" @click="openDetail(record.entity, record.key)"><template #icon><icon-eye /></template>查看</a-button>
                    <a-button type="text" @click="openEdit(record.entity, record.key)"><template #icon><icon-edit /></template>编辑</a-button>
                    <a-button type="text" @click="openCreate('reach', record.key)"><template #icon><icon-plus /></template>新增河段</a-button>
                  </template>
                  <template v-else-if="record.entity === 'reach'">
                    <a-button type="text" @click="openDetail(record.entity, record.key)"><template #icon><icon-eye /></template>查看</a-button>
                    <a-button type="text" @click="openEdit(record.entity, record.key)"><template #icon><icon-edit /></template>编辑</a-button>
                  </template>
                </div>
              </template>
            </a-table>
            <div class="pro-table-footer">
              <a-pagination
                :current="pagination.current"
                :page-size="pagination.pageSize"
                :total="pagination.total"
                show-total
                show-page-size
                @change="onPageChange"
                @page-size-change="onPageSizeChange"
              />
            </div>
          </a-card>
          ${overlayChrome(false)}
        </div>
      `,
      setup() {
        return {
          store,
          entity,
          menuTitle: moduleTitle(entity),
          createLabel: entity === 'basin' ? '新增流域' : entity === 'river' ? '新增河流' : '新增',
        }
      },
    }
  }

  function redirectToListHost(cfg) {
    const entity = cfg.entity
    const view = cfg.view
    const mode = cfg.mode
    const q = store.query()
    const params = new URLSearchParams()
    if (view === 'detail') {
      params.set('panel', 'detail')
      if (q.get('id')) params.set('id', q.get('id'))
    } else if (view === 'form') {
      params.set('panel', mode === 'edit' ? 'edit' : 'create')
      if (q.get('id')) params.set('id', q.get('id'))
      if (q.get('parent')) params.set('parent', q.get('parent'))
    }
    if (entity === 'subBasin' || entity === 'reach' || entity === 'riverZone') params.set('child', entity)
    const listEntity = listEntityOf(entity)
    const file = store.FILES[listEntity].list
    global.location.replace('./' + file + '?' + params.toString())
  }

  function pageMeta(cfg) {
    const entity = cfg.entity
    const view = cfg.view
    return {
      pageKey: store.PAGE_KEYS[entity] || 'spatial/township',
      title: view === 'hierarchy' || view === 'list' ? moduleTitle(entity) + ' · 列表' : moduleTitle(entity),
    }
  }

  function mount(cfg) {
    if (!store) {
      console.error('[SpatialRuntime] SpatialArchive missing')
      return
    }
    if (cfg.entity === 'section' && (cfg.view === 'detail' || cfg.view === 'form')) {
      global.ControlSectionPages.mount(cfg)
      return
    }
    if (cfg.view === 'detail' || cfg.view === 'form') {
      redirectToListHost(cfg)
      return
    }
    let pageComponent
    if (cfg.view === 'hierarchy') pageComponent = createHierarchyPage(cfg)
    else pageComponent = createFlatListPage(cfg)
    const meta = pageMeta(cfg)
    global.mountProPage({
      pageKey: meta.pageKey,
      title: meta.title,
      pageComponent,
      breadcrumb: true,
    })
  }

  global.SpatialRuntime = { mount, entityTitle, fieldsOf: store.fieldsOf }
})(window)
