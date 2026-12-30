;(function () {
  const VS = window.VideoStore

  function sceneSvg(cam) {
    const offline = cam.onlineStatus !== 'online'
    const palette = {
      dam: ['#0f2942', '#1e4976', '#2563eb'],
      spillway: ['#102a43', '#1d4ed8', '#38bdf8'],
      sluice: ['#132a3e', '#0e7490', '#22d3ee'],
      river: ['#0d2838', '#0f766e', '#2dd4bf'],
      room: ['#1e293b', '#334155', '#64748b'],
      construction: ['#1c1917', '#44403c', '#f59e0b'],
    }[cam.sceneType || 'dam'] || ['#0f2942', '#1e4976', '#2563eb']
    if (offline) {
      return `
        <svg class="vm-cam-thumb-svg" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="180" fill="#181e29" />
          <g stroke="#2c3545" stroke-width="1">
            <line x1="0" y1="60" x2="320" y2="60" />
            <line x1="0" y1="120" x2="320" y2="120" />
            <line x1="106" y1="0" x2="106" y2="180" />
            <line x1="213" y1="0" x2="213" y2="180" />
          </g>
          <text x="160" y="88" text-anchor="middle" fill="#94a3b8" font-size="13" font-weight="600">设备离线 · 暂无实时画面</text>
          <text x="160" y="108" text-anchor="middle" fill="#64748b" font-size="11">${cam.selfCheckMsg || '等待视频聚合平台重连'}</text>
        </svg>
      `
    }
    return `
      <svg class="vm-cam-thumb-svg" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="bg-${cam.id}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${palette[0]}" />
            <stop offset="60%" stop-color="${palette[1]}" />
            <stop offset="100%" stop-color="#0b1526" />
          </linearGradient>
        </defs>
        <rect width="320" height="180" fill="url(#bg-${cam.id})" />
        <path d="M0 112 Q80 94 160 108 T320 102 L320 180 L0 180 Z" fill="rgba(15,23,42,0.58)" />
        <path d="M0 128 Q60 120 120 128 T240 128 T320 124" fill="none" stroke="${palette[2]}" stroke-width="2" opacity="0.65" />
        <path d="M0 144 Q70 136 140 144 T280 142 T320 140" fill="none" stroke="${palette[2]}" stroke-width="1.4" opacity="0.45" />
        <rect x="18" y="88" width="90" height="24" rx="2" fill="rgba(226,232,240,0.18)" />
        <rect x="210" y="82" width="84" height="30" rx="2" fill="rgba(226,232,240,0.14)" />
        <g stroke="rgba(255,255,255,0.22)" stroke-width="1" fill="none">
          <path d="M12 24 L12 12 L24 12" />
          <path d="M296 12 L308 12 L308 24" />
          <path d="M12 156 L12 168 L24 168" />
          <path d="M296 168 L308 168 L308 156" />
        </g>
      </svg>
    `
  }

  const VideoManagementPage = {
    name: 'VideoManagementPage',
    components: {
      MediaViewerModal: window.MediaViewerModal,
    },
    data() {
      const store = VS.load()
      return {
        store,
        treeDim: 'business', // 'business' | 'group' | 'focus'
        treeKeyword: '',
        expandedTowns: ['梁弄镇', '兰江街道', '丈亭镇'],
        selectedNodeKey: 'all',
        selectedNodeMeta: { kind: 'all' },
        filters: {
          keyword: '',
          onlineStatus: '',
          selfCheckStatus: '',
          deviceType: '',
          located: '',
          frontendVisible: '',
        },
        viewMode: 'table', // 'table' | 'card'
        selectedRowKeys: [],
        syncing: false,
        // 地图模式补标坐标状态
        pickingCameraId: '',
        // 编辑抽屉
        editVisible: false,
        editForm: null,
        bindDraftType: 'reservoir',
        bindDraftIds: [],
        bindDraftLeveeId: '',
        bindDraftSegmentKeys: [],
        bindDraftCustom: '',
        // 分区维护弹窗
        groupModalVisible: false,
        groupForm: { id: '', name: '', groupType: '防洪专题', remark: '' },
        // 批量分配分区弹窗
        batchGroupVisible: false,
        batchGroupIds: [],
        // 下拉字典
        objectTypes: VS.OBJECT_TYPES,
        deviceTypes: VS.DEVICE_TYPES,
        videoCategories: VS.VIDEO_CATEGORIES,
        riverZones: VS.riverZoneOptions(),
        townships: VS.townshipOptions(),
        stationOptions: VS.stationOptions(),
      }
    },
    computed: {
      cameras() {
        return this.store.cameras || []
      },
      groups() {
        return this.store.groups || []
      },
      kpis() {
        const list = this.cameras
        const total = list.length
        const online = list.filter((c) => c.onlineStatus === 'online').length
        const offline = total - online
        const unlocated = list.filter((c) => !VS.isLocated(c)).length
        const visible = list.filter((c) => c.isFrontendVisible).length
        const focus = list.filter((c) => c.isFocus).length
        return { total, online, offline, unlocated, visible, focus }
      },
      // 维度 1：按「乡镇/街道 -> 所属业务对象」自动聚合（支持单路视频关联多个对象）
      businessTree() {
        const kw = String(this.treeKeyword || '').trim()
        const townMap = new Map()
        this.cameras.forEach((cam) => {
          const town = cam.townshipName || '未分配乡镇'
          if (!townMap.has(town)) townMap.set(town, { town, cameras: [], objects: new Map() })
          const tNode = townMap.get(town)
          tNode.cameras.push(cam)
          const binds = VS.cameraBindings(cam)
          const objNames = binds.length
            ? binds.map((b) => b.objectName).filter(Boolean)
            : [cam.orgName || '未绑定对象']
          const seenNames = new Set()
          objNames.forEach((obj) => {
            if (!obj || seenNames.has(obj)) return
            seenNames.add(obj)
            if (!tNode.objects.has(obj)) tNode.objects.set(obj, [])
            tNode.objects.get(obj).push(cam)
          })
        })
        const result = []
        townMap.forEach((tNode) => {
          const children = []
          tNode.objects.forEach((cams, objName) => {
            if (kw && !tNode.town.includes(kw) && !objName.includes(kw)) return
            const online = cams.filter((c) => c.onlineStatus === 'online').length
            const offline = cams.length - online
            const unlocated = cams.filter((c) => !VS.isLocated(c)).length
            children.push({
              key: 'obj:' + tNode.town + '::' + objName,
              town: tNode.town,
              objectName: objName,
              total: cams.length,
              online,
              offline,
              unlocated,
              warnTip: this.buildWarnTip(offline, unlocated),
            })
          })
          if (kw && !tNode.town.includes(kw) && !children.length) return
          const online = tNode.cameras.filter((c) => c.onlineStatus === 'online').length
          const offline = tNode.cameras.length - online
          const unlocated = tNode.cameras.filter((c) => !VS.isLocated(c)).length
          result.push({
            key: 'town:' + tNode.town,
            town: tNode.town,
            total: tNode.cameras.length,
            online,
            offline,
            unlocated,
            warnTip: this.buildWarnTip(offline, unlocated),
            children,
          })
        })
        return result
      },
      // 维度 2：自定义视频分区
      groupTree() {
        const kw = String(this.treeKeyword || '').trim()
        return this.groups
          .filter((g) => !kw || g.name.includes(kw) || (g.groupType && g.groupType.includes(kw)))
          .map((g) => {
            const cams = this.cameras.filter((c) => Array.isArray(c.groupIds) && c.groupIds.includes(g.id))
            const online = cams.filter((c) => c.onlineStatus === 'online').length
            const offline = cams.length - online
            const unlocated = cams.filter((c) => !VS.isLocated(c)).length
            return {
              ...g,
              key: 'group:' + g.id,
              total: cams.length,
              online,
              offline,
              unlocated,
              warnTip: this.buildWarnTip(offline, unlocated),
            }
          })
      },
      // 维度 3：重点关注按对象类型聚合
      focusTree() {
        const kw = String(this.treeKeyword || '').trim()
        const focusCams = this.cameras.filter((c) => c.isFocus)
        return VS.OBJECT_TYPES
          .map((t) => {
            const cams = focusCams.filter((c) => {
              const binds = VS.cameraBindings(c)
              return binds.length ? binds.some((b) => b.objectType === t.value) : c.objectType === t.value
            })
            const online = cams.filter((c) => c.onlineStatus === 'online').length
            return {
              key: 'focusType:' + t.value,
              value: t.value,
              label: t.label,
              total: cams.length,
              online,
            }
          })
          .filter((item) => item.total > 0 && (!kw || item.label.includes(kw)))
      },
      filteredCameras() {
        const meta = this.selectedNodeMeta || { kind: 'all' }
        const f = this.filters
        const kw = String(f.keyword || '').trim().toLowerCase()
        return this.cameras.filter((cam) => {
          const binds = VS.cameraBindings(cam)
          if (this.treeDim === 'focus' && !cam.isFocus) return false
          if (meta.kind === 'town' && (cam.townshipName || '未分配乡镇') !== meta.town) return false
          if (meta.kind === 'object') {
            if ((cam.townshipName || '未分配乡镇') !== meta.town) return false
            const matched = binds.length
              ? binds.some((b) => b.objectName === meta.objectName)
              : (cam.orgName || '未绑定对象') === meta.objectName
            if (!matched) return false
          }
          if (meta.kind === 'group' && !(Array.isArray(cam.groupIds) && cam.groupIds.includes(meta.groupId))) return false
          if (meta.kind === 'focusType') {
            const hasType = binds.length ? binds.some((b) => b.objectType === meta.objectType) : cam.objectType === meta.objectType
            if (!hasType) return false
          }
          if (kw) {
            const bindText = binds.map((b) => [b.objectName, b.segmentName].filter(Boolean).join(' ')).join(' ')
            const hay = [cam.videoName, cam.externalCode, cam.objectName, bindText, cam.orgName, cam.townshipName, cam.riverZoneName].join(' ').toLowerCase()
            if (!hay.includes(kw)) return false
          }
          if (f.onlineStatus && cam.onlineStatus !== f.onlineStatus) return false
          if (f.selfCheckStatus && cam.selfCheckStatus !== f.selfCheckStatus) return false
          if (f.deviceType && cam.deviceType !== f.deviceType) return false
          if (f.located === 'yes' && !VS.isLocated(cam)) return false
          if (f.located === 'no' && VS.isLocated(cam)) return false
          if (f.frontendVisible === 'yes' && !cam.isFrontendVisible) return false
          if (f.frontendVisible === 'no' && cam.isFrontendVisible) return false
          return true
        })
      },
      unlocatedCameras() {
        return this.filteredCameras.filter((c) => !VS.isLocated(c))
      },
      pickingCamera() {
        return this.cameras.find((c) => c.id === this.pickingCameraId) || null
      },
      editObjectOptions() {
        return VS.engineeringOptionsByType(this.bindDraftType)
      },
      editLeveeSegmentOptions() {
        if (this.bindDraftType !== 'levee' || !this.bindDraftLeveeId) return []
        return typeof VS.leveeSegmentOptions === 'function' ? VS.leveeSegmentOptions(this.bindDraftLeveeId) : []
      },
      columns() {
        return [
          { title: '视频名称', dataIndex: 'videoName', minWidth: 230, slotName: 'videoName' },
          { title: '设备类型', dataIndex: 'deviceType', width: 105, slotName: 'deviceType' },
          { title: '所在河区', dataIndex: 'riverZoneName', width: 105, slotName: 'riverZone' },
          { title: '所在乡镇', dataIndex: 'townshipName', width: 100 },
          { title: '在线状态', dataIndex: 'onlineStatus', width: 88, slotName: 'onlineStatus' },
          { title: '自检信息', dataIndex: 'selfCheckStatus', width: 88, slotName: 'selfCheck' },
          { title: '是否标记点位', dataIndex: 'located', width: 112, slotName: 'located' },
          { title: '是否前端显示', dataIndex: 'isFrontendVisible', width: 116, slotName: 'frontendVisible' },
          { title: '管理人', dataIndex: 'managerName', width: 86 },
          { title: '操作', dataIndex: 'operations', width: 122, fixed: 'right', slotName: 'operations' },
        ]
      },
    },
    watch: {
      editVisible(val) {
        if (val) {
          this.$nextTick(() => window.setTimeout(() => this.initPickerMap(), 120))
        } else {
          this.destroyPickerMap()
        }
      },
    },
    beforeUnmount() {
      this.destroyOverviewMap()
      this.destroyPickerMap()
    },
    methods: {
      isLocated: VS.isLocated,
      objectTypeLabel: VS.objectTypeLabel,
      objectTypeColor: VS.objectTypeColor,
      deviceTypeLabel: VS.deviceTypeLabel,
      sceneSvg,
      buildWarnTip(offline, unlocated) {
        const parts = []
        if (offline > 0) parts.push(offline + ' 路离线')
        if (unlocated > 0) parts.push(unlocated + ' 路未标点')
        return parts.join('，')
      },
      switchDim(dim) {
        this.treeDim = dim
        this.selectedNodeKey = 'all'
        this.selectedNodeMeta = { kind: 'all' }
      },
      toggleTownExpand(town) {
        const idx = this.expandedTowns.indexOf(town)
        if (idx >= 0) this.expandedTowns.splice(idx, 1)
        else this.expandedTowns.push(town)
      },
      selectAllNode() {
        this.selectedNodeKey = 'all'
        this.selectedNodeMeta = { kind: 'all' }
      },
      selectTownNode(node) {
        this.selectedNodeKey = node.key
        this.selectedNodeMeta = { kind: 'town', town: node.town }
        if (!this.expandedTowns.includes(node.town)) this.expandedTowns.push(node.town)
      },
      selectObjectNode(child) {
        this.selectedNodeKey = child.key
        this.selectedNodeMeta = { kind: 'object', town: child.town, objectName: child.objectName }
      },
      selectGroupNode(group) {
        this.selectedNodeKey = group.key
        this.selectedNodeMeta = { kind: 'group', groupId: group.id }
      },
      selectFocusTypeNode(item) {
        this.selectedNodeKey = item.key
        this.selectedNodeMeta = { kind: 'focusType', objectType: item.value }
      },
      resetFilters() {
        this.filters = {
          keyword: '',
          onlineStatus: '',
          selfCheckStatus: '',
          deviceType: '',
          located: '',
          frontendVisible: '',
        }
      },
      persist() {
        VS.save(this.store)
      },
      toggleFocus(cam) {
        cam.isFocus = !cam.isFocus
        this.persist()
        ArcoVue.Message.success(cam.isFocus ? '已标记为重点关注站点' : '已取消重点关注')
      },
      toggleFrontendVisible(cam, val) {
        cam.isFrontendVisible = Boolean(val)
        this.persist()
        ArcoVue.Message.success(cam.isFrontendVisible ? '已开启一张图与大屏前端显示' : '已关闭前端显示（不影响后台监控墙查看）')
      },
      handleSyncPlatform() {
        if (this.syncing) return
        this.syncing = true
        window.setTimeout(() => {
          const res = VS.syncFromAggregationPlatform(this.store)
          this.syncing = false
          const msg = res.addedCount
            ? `已从${VS.SOURCE_PLATFORM}同步：新增 ${res.addedCount} 路，刷新 ${res.updatedCount} 路状态（已保留全部业务绑定）`
            : `已从${VS.SOURCE_PLATFORM}刷新 ${res.updatedCount} 路在线与自检状态（未覆盖业务配置）`
          ArcoVue.Message.success(msg)
        }, 450)
      },
      handleBatchAction(action) {
        if (!this.selectedRowKeys.length) {
          ArcoVue.Message.warning('请先勾选至少一路视频')
          return
        }
        const targets = this.cameras.filter((c) => this.selectedRowKeys.includes(c.id))
        if (action === 'show') {
          targets.forEach((c) => { c.isFrontendVisible = true })
          this.persist()
          ArcoVue.Message.success(`已将 ${targets.length} 路视频设为前端显示`)
        } else if (action === 'hide') {
          targets.forEach((c) => { c.isFrontendVisible = false })
          this.persist()
          ArcoVue.Message.success(`已将 ${targets.length} 路视频设为前端隐藏`)
        } else if (action === 'focus') {
          targets.forEach((c) => { c.isFocus = true })
          this.persist()
          ArcoVue.Message.success(`已将 ${targets.length} 路视频标记为重点关注`)
        } else if (action === 'unfocus') {
          targets.forEach((c) => { c.isFocus = false })
          this.persist()
          ArcoVue.Message.success(`已取消 ${targets.length} 路视频的重点关注`)
        } else if (action === 'group') {
          this.batchGroupIds = []
          this.batchGroupVisible = true
        }
      },
      confirmBatchGroup() {
        if (!this.batchGroupIds.length) {
          ArcoVue.Message.warning('请选择至少一个视频分区')
          return
        }
        const targets = this.cameras.filter((c) => this.selectedRowKeys.includes(c.id))
        targets.forEach((c) => {
          const set = new Set([...(c.groupIds || []), ...this.batchGroupIds])
          c.groupIds = Array.from(set)
        })
        this.persist()
        this.batchGroupVisible = false
        ArcoVue.Message.success(`已为 ${targets.length} 路视频分配分区`)
      },
      openVideoWall(cameraId) {
        if (this.$refs.mediaViewer) {
          this.$refs.mediaViewer.open({
            tab: 'cam',
            cameraId: cameraId || '',
            layout: cameraId ? 1 : 4,
          })
        }
      },
      reloadFromStore() {
        this.store = VS.load()
        if (this.viewMode === 'map') this.renderOverviewMarkers()
      },
      // ---------- 分区维护 ----------
      openGroupCreate() {
        this.groupForm = { id: '', name: '', groupType: '防洪专题', remark: '' }
        this.groupModalVisible = true
      },
      openGroupEdit(group) {
        this.groupForm = { id: group.id, name: group.name, groupType: group.groupType || '防洪专题', remark: group.remark || '' }
        this.groupModalVisible = true
      },
      saveGroup() {
        const name = String(this.groupForm.name || '').trim()
        if (!name) {
          ArcoVue.Message.warning('请输入分区名称')
          return
        }
        if (this.groupForm.id) {
          const hit = this.groups.find((g) => g.id === this.groupForm.id)
          if (hit) {
            hit.name = name
            hit.groupType = this.groupForm.groupType
            hit.remark = this.groupForm.remark
          }
          ArcoVue.Message.success('分区已更新')
        } else {
          this.store.groups.push({
            id: 'grp-' + Date.now(),
            name,
            groupType: this.groupForm.groupType,
            sort: this.store.groups.length + 1,
            remark: this.groupForm.remark,
          })
          ArcoVue.Message.success('已新增视频分区')
        }
        this.persist()
        this.groupModalVisible = false
      },
      removeGroup(group) {
        ArcoVue.Modal.confirm({
          simple: true,
          title: '删除视频分区',
          content: `确认删除分区「${group.name}」？删除分区不会删除视频点位主档。`,
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.store.groups = this.store.groups.filter((g) => g.id !== group.id)
            this.store.cameras.forEach((c) => {
              if (Array.isArray(c.groupIds)) c.groupIds = c.groupIds.filter((id) => id !== group.id)
            })
            if (this.selectedNodeMeta.kind === 'group' && this.selectedNodeMeta.groupId === group.id) {
              this.selectAllNode()
            }
            this.persist()
            ArcoVue.Message.success('已删除分区')
          },
        })
      },
      // ---------- 编辑抽屉 ----------
      cameraBindings(cam) {
        return VS.cameraBindings(cam)
      },
      bindingLabel(b) {
        return typeof VS.bindingDisplayLabel === 'function' ? VS.bindingDisplayLabel(b) : ((b && b.objectName) || '')
      },
      cameraBindingsSummary(cam) {
        const list = VS.cameraBindings(cam)
        if (!list.length) return '未绑定对象'
        return list.map((b) => this.bindingLabel(b)).filter(Boolean).join('、')
      },
      openEdit(cam) {
        this.editForm = VS.clone(cam)
        if (!Array.isArray(this.editForm.bindings) || !this.editForm.bindings.length) {
          this.editForm.bindings = VS.cameraBindings(this.editForm)
        }
        VS.syncCamBindings(this.editForm)
        if (!Array.isArray(this.editForm.groupIds)) this.editForm.groupIds = []
        this.bindDraftType = (this.editForm.bindings[0] && this.editForm.bindings[0].objectType) || this.editForm.objectType || 'reservoir'
        this.bindDraftIds = []
        this.bindDraftLeveeId = ''
        this.bindDraftSegmentKeys = []
        this.bindDraftCustom = ''
        this.editVisible = true
      },
      onBindTypeChange() {
        this.bindDraftIds = []
        this.bindDraftLeveeId = ''
        this.bindDraftSegmentKeys = []
        this.bindDraftCustom = ''
      },
      addSelectedBindings() {
        if (!this.editForm) return 0
        if (!Array.isArray(this.editForm.bindings)) this.editForm.bindings = []
        const opts = this.editObjectOptions || []
        let added = 0
        if (this.bindDraftType === 'levee' && opts.length) {
          const leveeId = String(this.bindDraftLeveeId || '').trim()
          if (leveeId) {
            const hit = opts.find((opt) => String(opt.value) === leveeId)
            const leveeName = (hit && hit.label) || leveeId
            const segKeys = Array.isArray(this.bindDraftSegmentKeys) ? this.bindDraftSegmentKeys.filter(Boolean) : []
            if (segKeys.length) {
              const segOpts = this.editLeveeSegmentOptions || []
              segKeys.forEach((sk) => {
                const segHit = segOpts.find((s) => String(s.value) === String(sk))
                this.editForm.bindings.push({
                  objectType: 'levee',
                  objectId: leveeId,
                  objectName: leveeName,
                  segmentKey: String(sk),
                  segmentName: (segHit && segHit.label) || String(sk),
                })
                added += 1
              })
            } else {
              this.editForm.bindings.push({
                objectType: 'levee',
                objectId: leveeId,
                objectName: leveeName,
              })
              added += 1
            }
            if (hit && hit.org && !this.editForm.orgName) this.editForm.orgName = hit.org
            this.bindDraftLeveeId = ''
            this.bindDraftSegmentKeys = []
          }
        } else if (opts.length) {
          const ids = Array.isArray(this.bindDraftIds) ? this.bindDraftIds : []
          ids.forEach((val) => {
            const hit = opts.find((opt) => String(opt.value) === String(val))
            if (!hit) return
            const name = (this.bindDraftType === 'station' ? (hit.name || hit.label) : hit.label) || String(val)
            this.editForm.bindings.push({
              objectType: this.bindDraftType,
              objectId: String(hit.value),
              objectName: name,
            })
            added += 1
            if (hit.org && !this.editForm.orgName) this.editForm.orgName = hit.org
            if (this.bindDraftType === 'station') {
              if (!this.editForm.riverZoneKey && hit.basin) {
                const zHit = this.riverZones.find((r) => r.label === hit.basin)
                if (zHit) {
                  this.editForm.riverZoneKey = zHit.value
                  this.editForm.riverZoneName = zHit.label
                }
              }
              if (!this.editForm.townshipKey && hit.town) {
                const tHit = this.townships.find((t) => t.label === hit.town)
                if (tHit) {
                  this.editForm.townshipKey = tHit.value
                  this.editForm.townshipName = tHit.label
                }
              }
            }
          })
          this.bindDraftIds = []
        } else {
          const txt = String(this.bindDraftCustom || '').trim()
          if (txt) {
            this.editForm.bindings.push({
              objectType: this.bindDraftType || 'other',
              objectId: '',
              objectName: txt,
            })
            added += 1
            this.bindDraftCustom = ''
          }
        }
        VS.syncCamBindings(this.editForm)
        return added
      },
      removeBinding(idx) {
        if (!this.editForm || !Array.isArray(this.editForm.bindings)) return
        this.editForm.bindings.splice(idx, 1)
        VS.syncCamBindings(this.editForm)
      },
      onEditRiverZoneChange(val) {
        const hit = this.riverZones.find((r) => r.value === val)
        if (hit) this.editForm.riverZoneName = hit.label
      },
      onEditTownshipChange(val) {
        const hit = this.townships.find((t) => t.value === val)
        if (hit) this.editForm.townshipName = hit.label
      },
      clearEditCoords() {
        if (!this.editForm) return
        this.editForm.longitude = null
        this.editForm.latitude = null
        if (this._pickerMarker && this._pickerMap) {
          this._pickerMap.removeLayer(this._pickerMarker)
          this._pickerMarker = null
        }
      },
      syncPickerMarkerFromInputs() {
        if (!this._pickerMap || !this.editForm) return
        const lng = Number(this.editForm.longitude)
        const lat = Number(this.editForm.latitude)
        if (Number.isFinite(lng) && Number.isFinite(lat) && lng > 118 && lng < 124 && lat > 28 && lat < 32) {
          this.placePickerMarker(lat, lng, true)
        }
      },
      saveEdit() {
        const f = this.editForm
        if (!f || !String(f.videoName || '').trim()) {
          ArcoVue.Message.warning('请填写视频名称')
          return
        }
        this.addSelectedBindings()
        VS.syncCamBindings(f)
        const idx = this.store.cameras.findIndex((c) => c.id === f.id)
        if (idx >= 0) {
          const orig = this.store.cameras[idx]
          // 上游视频聚合平台只读字段不可被表单篡改，严格保留原值
          const merged = {
            ...f,
            videoName: String(f.videoName).trim(),
            externalCode: orig.externalCode,
            sourcePlatform: orig.sourcePlatform,
            deviceType: orig.deviceType,
            capabilities: orig.capabilities,
            onlineStatus: orig.onlineStatus,
            selfCheckStatus: orig.selfCheckStatus,
            selfCheckMsg: orig.selfCheckMsg,
            lastSyncAt: orig.lastSyncAt,
            longitude: f.longitude === '' || f.longitude == null ? null : Number(Number(f.longitude).toFixed(6)),
            latitude: f.latitude === '' || f.latitude == null ? null : Number(Number(f.latitude).toFixed(6)),
          }
          this.store.cameras.splice(idx, 1, merged)
          this.persist()
          ArcoVue.Message.success('视频点位业务绑定已保存')
        }
        this.editVisible = false
      },
      // ---------- 快捷预览 ----------
      openPreview(cam) {
        this.openVideoWall(cam && cam.id ? cam.id : '')
      },
      // ---------- Leaflet 地图（本地矢量底图，离线可用） ----------
      loadLocalYuyaoGeo(map) {
        fetch('./data/yuyao-boundary.json')
          .then((r) => r.json())
          .then((geo) => {
            if (!map || !map._container) return
            const boundary = L.geoJSON(geo, {
              interactive: false,
              style: { color: '#165DFF', weight: 2, fillColor: '#dbeafe', fillOpacity: 0.32 },
            }).addTo(map)
            map.fitBounds(boundary.getBounds().pad(0.06), { animate: false })
          })
          .catch(() => {})
        fetch('./data/yuyao-towns.json')
          .then((r) => r.json())
          .then((geo) => {
            if (!map || !map._container) return
            L.geoJSON(geo, {
              interactive: false,
              style: { color: '#94a3b8', weight: 1, dashArray: '3 3', fillOpacity: 0 },
            }).addTo(map)
          })
          .catch(() => {})
      },
      makePinIcon(cam) {
        const cls = [
          'vm-leaflet-pin',
          cam.onlineStatus === 'online' ? 'is-online' : 'is-offline',
          cam.isFocus ? 'is-focus' : '',
        ].join(' ')
        return L.divIcon({
          className: '',
          html: `<div class="${cls}"><span>${cam.isFocus ? '★' : '●'}</span></div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 28],
          popupAnchor: [0, -26],
        })
      },
      initOverviewMap() {
        const host = this.$refs.overviewMap
        if (!host || this._overviewMap) return
        const map = Vue.markRaw(L.map(host, {
          center: [29.99, 121.18],
          zoom: 11,
          minZoom: 9,
          maxZoom: 17,
          attributionControl: false,
        }))
        this._overviewMap = map
        this._overviewLayer = Vue.markRaw(L.layerGroup().addTo(map))
        this.loadLocalYuyaoGeo(map)
        map.on('click', (ev) => {
          if (!this.pickingCameraId) return
          const target = this.cameras.find((c) => c.id === this.pickingCameraId)
          if (!target) return
          target.longitude = Number(ev.latlng.lng.toFixed(6))
          target.latitude = Number(ev.latlng.lat.toFixed(6))
          this.persist()
          ArcoVue.Message.success(`已为「${target.videoName}」标记坐标（${target.longitude}, ${target.latitude}）`)
          this.pickingCameraId = ''
          this.renderOverviewMarkers()
        })
        this.renderOverviewMarkers()
        window.setTimeout(() => map.invalidateSize(), 100)
      },
      renderOverviewMarkers() {
        if (!this._overviewMap || !this._overviewLayer) return
        this._overviewLayer.clearLayers()
        this.filteredCameras.forEach((cam) => {
          if (!VS.isLocated(cam)) return
          const marker = L.marker([Number(cam.latitude), Number(cam.longitude)], {
            icon: this.makePinIcon(cam),
          })
          const html = `
            <div style="min-width:200px;font-size:12px;line-height:1.6;">
              <div style="font-weight:600;font-size:13px;margin-bottom:4px;">${cam.videoName}</div>
              <div>关联对象：${this.cameraBindingsSummary(cam)}</div>
              <div>区域：${cam.townshipName || '—'} · ${cam.riverZoneName || '—'}</div>
              <div>状态：<span style="color:${cam.onlineStatus === 'online' ? '#00b42a' : '#f53f3f'};font-weight:600;">${cam.onlineStatus === 'online' ? '在线' : '离线'}</span> · ${VS.deviceTypeLabel(cam.deviceType)}</div>
              <div>坐标：${cam.longitude}, ${cam.latitude}</div>
              <div style="margin-top:8px;display:flex;gap:8px;">
                <a href="javascript:;" data-vm-act="preview" data-vm-id="${cam.id}" style="color:#165dff;">预览画面</a>
                <a href="javascript:;" data-vm-act="edit" data-vm-id="${cam.id}" style="color:#165dff;">编辑绑定</a>
              </div>
            </div>
          `
          marker.bindPopup(html)
          marker.on('popupopen', (ev) => {
            const el = ev.popup.getElement()
            if (!el) return
            el.querySelectorAll('[data-vm-act]').forEach((a) => {
              a.onclick = () => {
                const act = a.getAttribute('data-vm-act')
                const id = a.getAttribute('data-vm-id')
                const hit = this.cameras.find((c) => c.id === id)
                if (!hit) return
                if (act === 'preview') this.openPreview(hit)
                else if (act === 'edit') this.openEdit(hit)
              }
            })
          })
          marker.addTo(this._overviewLayer)
        })
      },
      destroyOverviewMap() {
        if (this._overviewMap) {
          this._overviewMap.remove()
          this._overviewMap = null
          this._overviewLayer = null
        }
      },
      initPickerMap() {
        const host = this.$refs.pickerMap
        if (!host) return
        this.destroyPickerMap()
        const hasPos = VS.isLocated(this.editForm)
        const center = hasPos ? [Number(this.editForm.latitude), Number(this.editForm.longitude)] : [29.99, 121.18]
        const map = Vue.markRaw(L.map(host, {
          center,
          zoom: hasPos ? 13 : 11,
          minZoom: 9,
          maxZoom: 17,
          attributionControl: false,
        }))
        this._pickerMap = map
        this.loadLocalYuyaoGeo(map)
        if (hasPos) {
          this.placePickerMarker(center[0], center[1], false)
        }
        map.on('click', (ev) => {
          this.placePickerMarker(ev.latlng.lat, ev.latlng.lng, false)
          if (this.editForm) {
            this.editForm.longitude = Number(ev.latlng.lng.toFixed(6))
            this.editForm.latitude = Number(ev.latlng.lat.toFixed(6))
          }
        })
        window.setTimeout(() => map.invalidateSize(), 80)
      },
      placePickerMarker(lat, lng, pan) {
        if (!this._pickerMap) return
        if (this._pickerMarker) {
          this._pickerMarker.setLatLng([lat, lng])
        } else {
          const marker = L.marker([lat, lng], {
            draggable: true,
            icon: this.makePinIcon(this.editForm || { onlineStatus: 'online', isFocus: false }),
          }).addTo(this._pickerMap)
          marker.on('dragend', () => {
            const p = marker.getLatLng()
            if (this.editForm) {
              this.editForm.longitude = Number(p.lng.toFixed(6))
              this.editForm.latitude = Number(p.lat.toFixed(6))
            }
          })
          this._pickerMarker = Vue.markRaw(marker)
        }
        if (pan) this._pickerMap.setView([lat, lng], Math.max(this._pickerMap.getZoom(), 13))
      },
      destroyPickerMap() {
        if (this._pickerMap) {
          this._pickerMap.remove()
          this._pickerMap = null
          this._pickerMarker = null
        }
      },
    },
    template: `
      <div class="pro-page vm-page">
        <div class="vm-layout">
          <!-- 左侧：多维可切换目录树 -->
          <div class="vm-sidebar">
            <a-card class="general-card" :bordered="false">
              <div class="vm-dim-tabs" role="tablist">
                <button type="button" class="vm-dim-btn" :class="{ 'is-active': treeDim === 'business' }" @click="switchDim('business')">业务归属</button>
                <button type="button" class="vm-dim-btn" :class="{ 'is-active': treeDim === 'group' }" @click="switchDim('group')">自定义分区</button>
                <button type="button" class="vm-dim-btn" :class="{ 'is-active': treeDim === 'focus' }" @click="switchDim('focus')">重点关注({{ kpis.focus }})</button>
              </div>
              <a-input-search v-model="treeKeyword" size="small" allow-clear :placeholder="treeDim === 'group' ? '搜索视频分区' : '搜索乡镇 / 工程名称'" />

              <div class="vm-tree-scroll">
                <!-- 维度 1：业务归属树 -->
                <template v-if="treeDim === 'business'">
                  <div class="vm-tree-node" :class="{ 'is-active': selectedNodeKey === 'all' }" @click="selectAllNode">
                    <div class="vm-tree-left">
                      <span class="vm-tree-label">全部视频点位</span>
                    </div>
                    <span class="vm-tree-count">{{ kpis.online }}/{{ kpis.total }}</span>
                  </div>
                  <template v-for="tNode in businessTree" :key="tNode.key">
                    <div class="vm-tree-node" :class="{ 'is-active': selectedNodeKey === tNode.key }" @click="selectTownNode(tNode)">
                      <div class="vm-tree-left">
                        <span class="vm-tree-arrow" @click.stop="toggleTownExpand(tNode.town)">{{ expandedTowns.includes(tNode.town) ? '▾' : '▸' }}</span>
                        <span class="vm-tree-label">{{ tNode.town }}</span>
                      </div>
                      <div class="vm-tree-right">
                        <a-tooltip v-if="tNode.warnTip" :content="tNode.warnTip"><span class="vm-tree-warn">!</span></a-tooltip>
                        <span class="vm-tree-count">{{ tNode.online }}/{{ tNode.total }}</span>
                      </div>
                    </div>
                    <template v-if="expandedTowns.includes(tNode.town)">
                      <div
                        v-for="child in tNode.children"
                        :key="child.key"
                        class="vm-tree-node vm-tree-node--child"
                        :class="{ 'is-active': selectedNodeKey === child.key }"
                        @click="selectObjectNode(child)"
                      >
                        <div class="vm-tree-left">
                          <span class="vm-tree-label">{{ child.objectName }}</span>
                        </div>
                        <div class="vm-tree-right">
                          <a-tooltip v-if="child.warnTip" :content="child.warnTip"><span class="vm-tree-warn">!</span></a-tooltip>
                          <span class="vm-tree-count">{{ child.online }}/{{ child.total }}</span>
                        </div>
                      </div>
                    </template>
                  </template>
                </template>

                <!-- 维度 2：自定义视频分区 -->
                <template v-else-if="treeDim === 'group'">
                  <div class="vm-tree-node" :class="{ 'is-active': selectedNodeKey === 'all' }" @click="selectAllNode">
                    <div class="vm-tree-left"><span class="vm-tree-label">全部分区</span></div>
                    <span class="vm-tree-count">{{ kpis.online }}/{{ kpis.total }}</span>
                  </div>
                  <div
                    v-for="g in groupTree"
                    :key="g.key"
                    class="vm-tree-node"
                    :class="{ 'is-active': selectedNodeKey === g.key }"
                    @click="selectGroupNode(g)"
                  >
                    <div class="vm-tree-left">
                      <span class="vm-tree-label" :title="g.name">{{ g.name }}</span>
                    </div>
                    <div class="vm-tree-right">
                      <a-tooltip v-if="g.warnTip" :content="g.warnTip"><span class="vm-tree-warn">!</span></a-tooltip>
                      <span class="vm-tree-count vm-tree-count--hide-hover">{{ g.online }}/{{ g.total }}</span>
                      <span class="vm-group-ops" @click.stop>
                        <a-button type="text" size="mini" @click="openGroupEdit(g)"><template #icon><icon-edit /></template></a-button>
                        <a-button type="text" size="mini" status="danger" @click="removeGroup(g)"><template #icon><icon-delete /></template></a-button>
                      </span>
                    </div>
                  </div>
                </template>

                <!-- 维度 3：重点关注 -->
                <template v-else>
                  <div class="vm-tree-node" :class="{ 'is-active': selectedNodeKey === 'all' }" @click="selectAllNode">
                    <div class="vm-tree-left"><span class="vm-tree-label">全部重点关注</span></div>
                    <span class="vm-tree-count">{{ kpis.focus }} 路</span>
                  </div>
                  <div
                    v-for="item in focusTree"
                    :key="item.key"
                    class="vm-tree-node"
                    :class="{ 'is-active': selectedNodeKey === item.key }"
                    @click="selectFocusTypeNode(item)"
                  >
                    <div class="vm-tree-left"><span class="vm-tree-label">{{ item.label }}</span></div>
                    <span class="vm-tree-count">{{ item.online }}/{{ item.total }}</span>
                  </div>
                  <a-empty v-if="!focusTree.length" description="暂无重点关注点位" />
                </template>
              </div>

              <div v-if="treeDim === 'group'" class="vm-sidebar-footer">
                <a-button long size="small" type="dashed" @click="openGroupCreate">
                  <template #icon><icon-plus /></template>新增视频分区
                </a-button>
              </div>
            </a-card>
          </div>

          <!-- 右侧：主管理区 -->
          <div class="vm-main">
            <!-- 汇总指标与数据源状态 -->
            <div class="vm-summary-bar">
              <div class="vm-kpi-group">
                <div class="vm-kpi-item"><span>点位总数</span><span class="vm-kpi-num">{{ kpis.total }}</span></div>
                <div class="vm-kpi-item"><span>在线</span><span class="vm-kpi-num is-online">{{ kpis.online }}</span></div>
                <div class="vm-kpi-item"><span>离线</span><span class="vm-kpi-num is-offline">{{ kpis.offline }}</span></div>
                <div class="vm-kpi-item"><span>待标点</span><span class="vm-kpi-num is-warn">{{ kpis.unlocated }}</span></div>
                <div class="vm-kpi-item"><span>重点关注</span><span class="vm-kpi-num is-focus">{{ kpis.focus }}</span></div>
              </div>
              <div class="vm-source-badge">
                <span class="vm-source-dot"></span>
                <span>数据源：{{ store.cameras[0] ? store.cameras[0].sourcePlatform : '视频聚合平台' }} · 最近同步 {{ store.lastPlatformSyncAt }}</span>
              </div>
            </div>

            <!-- 筛选条件栏 -->
            <a-card class="general-card vm-filter-card" :bordered="false">
              <div class="vm-filter-row">
                <a-input v-model="filters.keyword" style="width: 220px" allow-clear placeholder="搜索视频名称 / 编码 / 工程" />
                <a-select v-model="filters.onlineStatus" style="width: 112px" allow-clear placeholder="在线状态">
                  <a-option value="online">在线</a-option>
                  <a-option value="offline">离线</a-option>
                </a-select>
                <a-select v-model="filters.selfCheckStatus" style="width: 112px" allow-clear placeholder="自检状态">
                  <a-option value="normal">正常</a-option>
                  <a-option value="warning">异常</a-option>
                </a-select>
                <a-select v-model="filters.deviceType" style="width: 112px" allow-clear placeholder="设备类型">
                  <a-option v-for="d in deviceTypes" :key="d.value" :value="d.value">{{ d.label }}</a-option>
                </a-select>
                <a-select v-model="filters.located" style="width: 120px" allow-clear placeholder="点位标记">
                  <a-option value="yes">已标记点位</a-option>
                  <a-option value="no">未标记点位</a-option>
                </a-select>
                <a-select v-model="filters.frontendVisible" style="width: 120px" allow-clear placeholder="前端显示">
                  <a-option value="yes">前端显示</a-option>
                  <a-option value="no">前端隐藏</a-option>
                </a-select>
                <a-button @click="resetFilters">重置</a-button>
              </div>
            </a-card>

            <!-- 列表 / 卡片 / 地图内容卡 -->
            <a-card class="general-card vm-content-card" :bordered="false">
              <div class="vm-toolbar">
                <a-space wrap>
                  <a-button type="primary" :loading="syncing" @click="handleSyncPlatform">
                    <template #icon><icon-refresh /></template>同步视频聚合平台
                  </a-button>
                  <a-dropdown @select="handleBatchAction">
                    <a-button :disabled="!selectedRowKeys.length">
                      批量操作{{ selectedRowKeys.length ? '（已选 ' + selectedRowKeys.length + '）' : '' }}
                      <icon-down style="margin-left: 4px" />
                    </a-button>
                    <template #content>
                      <a-doption value="show">批量设为前端显示</a-doption>
                      <a-doption value="hide">批量设为前端隐藏</a-doption>
                      <a-doption value="focus">批量标记重点关注</a-doption>
                      <a-doption value="unfocus">批量取消重点关注</a-doption>
                      <a-doption value="group">批量分配视频分区</a-doption>
                    </template>
                  </a-dropdown>
                  <a-button @click="openVideoWall()">
                    <template #icon><icon-video-camera /></template>视频 / 无人机预览
                  </a-button>
                </a-space>

                <a-radio-group v-model="viewMode" type="button" size="small">
                  <a-radio value="table">表格</a-radio>
                  <a-radio value="card">卡片</a-radio>
                </a-radio-group>
              </div>

              <!-- 视图 1：表格 -->
              <a-table
                v-if="viewMode === 'table'"
                v-model:selected-keys="selectedRowKeys"
                :row-selection="{ type: 'checkbox', showCheckedAll: true }"
                :columns="columns"
                :data="filteredCameras"
                :bordered="false"
                :pagination="{ pageSize: 10, showTotal: true }"
                :scroll="{ x: 1260 }"
                row-key="id"
              >
                <template #videoName="{ record }">
                  <div class="vm-name-cell">
                    <a-tooltip :content="record.isFocus ? '已重点关注（点击取消）' : '点击设为重点关注'">
                      <button type="button" class="vm-star-btn" :class="{ 'is-focus': record.isFocus }" @click.stop="toggleFocus(record)">
                        {{ record.isFocus ? '★' : '☆' }}
                      </button>
                    </a-tooltip>
                    <div class="vm-name-main">
                      <div class="vm-name-title">
                        {{ record.videoName }}
                        <a-tag v-if="record.isFocus" size="small" color="gold" style="margin-left: 4px">重点</a-tag>
                      </div>
                      <div class="vm-name-sub">{{ record.externalCode }}</div>
                    </div>
                  </div>
                </template>
                <template #deviceType="{ record }">
                  <span>{{ deviceTypeLabel(record.deviceType) }}</span>
                  <span v-if="record.capabilities && record.capabilities.ptz" class="vm-ptz-pill">云台</span>
                </template>
                <template #object="{ record }">
                  <a-space :size="6">
                    <a-tag size="small" :color="objectTypeColor(record.objectType)">{{ objectTypeLabel(record.objectType) }}</a-tag>
                    <span>{{ record.objectName || '—' }}</span>
                  </a-space>
                </template>
                <template #riverZone="{ record }">{{ record.riverZoneName || '—' }}</template>
                <template #onlineStatus="{ record }">
                  <a-tag size="small" :color="record.onlineStatus === 'online' ? 'green' : 'red'">
                    {{ record.onlineStatus === 'online' ? '在线' : '离线' }}
                  </a-tag>
                </template>
                <template #selfCheck="{ record }">
                  <a-tooltip :content="record.selfCheckMsg || '正常'">
                    <a-tag size="small" :color="record.selfCheckStatus === 'normal' ? 'green' : 'orangered'">
                      {{ record.selfCheckStatus === 'normal' ? '正常' : '异常' }}
                    </a-tag>
                  </a-tooltip>
                </template>
                <template #located="{ record }">
                  <a-tag size="small" :color="isLocated(record) ? 'green' : 'red'">
                    {{ isLocated(record) ? '是' : '否' }}
                  </a-tag>
                </template>
                <template #frontendVisible="{ record }">
                  <a-switch
                    size="small"
                    :model-value="record.isFrontendVisible"
                    checked-text="显示"
                    unchecked-text="隐藏"
                    @change="(val) => toggleFrontendVisible(record, val)"
                  />
                </template>
                <template #operations="{ record }">
                  <a-space :size="2">
                    <a-button type="text" size="small" @click="openPreview(record)">预览</a-button>
                    <a-button type="text" size="small" @click="openEdit(record)">编辑</a-button>
                  </a-space>
                </template>
              </a-table>

              <!-- 视图 2：卡片 -->
              <div v-else>
                <div v-if="filteredCameras.length" class="vm-card-grid">
                  <div v-for="cam in filteredCameras" :key="cam.id" class="vm-cam-card">
                    <div class="vm-cam-thumb" :class="{ 'is-offline': cam.onlineStatus !== 'online' }" @click="openPreview(cam)">
                      <div v-html="sceneSvg(cam)" style="width:100%;height:100%"></div>
                      <div class="vm-cam-thumb-top">
                        <a-space :size="4">
                          <a-tag size="small" :color="cam.onlineStatus === 'online' ? 'green' : 'red'">{{ cam.onlineStatus === 'online' ? '在线' : '离线' }}</a-tag>
                          <a-tag size="small" color="arcoblue">{{ deviceTypeLabel(cam.deviceType) }}</a-tag>
                        </a-space>
                        <button type="button" class="vm-star-btn" :class="{ 'is-focus': cam.isFocus }" @click.stop="toggleFocus(cam)">
                          {{ cam.isFocus ? '★' : '☆' }}
                        </button>
                      </div>
                      <div class="vm-cam-thumb-bottom">
                        <span>{{ cameraBindingsSummary(cam) }}</span>
                        <span>{{ isLocated(cam) ? '已标点' : '待标点' }}</span>
                      </div>
                    </div>
                    <div class="vm-cam-card-body">
                      <div class="vm-cam-card-title" :title="cam.videoName">{{ cam.videoName }}</div>
                      <div class="vm-cam-card-meta">
                        <a-tag v-for="(b, bi) in cameraBindings(cam).slice(0, 2)" :key="bi" size="small" :color="objectTypeColor(b.objectType)">{{ bindingLabel(b) }}</a-tag>
                        <span v-if="cameraBindings(cam).length > 2">+{{ cameraBindings(cam).length - 2 }}</span>
                        <span>{{ cam.townshipName || '—' }}</span>
                        <span>·</span>
                        <span>{{ cam.riverZoneName || '—' }}</span>
                      </div>
                      <div class="vm-cam-card-foot">
                        <a-switch
                          size="small"
                          :model-value="cam.isFrontendVisible"
                          checked-text="显示"
                          unchecked-text="隐藏"
                          @change="(val) => toggleFrontendVisible(cam, val)"
                        />
                        <a-space :size="4">
                          <a-button size="mini" @click="openPreview(cam)">预览</a-button>
                          <a-button size="mini" type="primary" @click="openEdit(cam)">编辑</a-button>
                        </a-space>
                      </div>
                    </div>
                  </div>
                </div>
                <a-empty v-else description="当前筛选条件下暂无视频点位" />
              </div>
            </a-card>
          </div>
        </div>

        <!-- 编辑抽屉：上游基础信息（只读）+ 业务绑定 + 地图拾点 -->
        <a-drawer
          v-if="editVisible && editForm"
          :visible="true"
          :width="740"
          title="编辑视频点位与业务绑定"
          unmount-on-close
          @cancel="editVisible = false"
        >
          <div class="vm-drawer-section">
            <h4 class="vm-drawer-section-title">
              <span>基础信息</span>
              <span class="vm-drawer-section-note">数据源来自视频聚合平台，基础信息不可自行修改，如需变更请联系聚合平台运维</span>
            </h4>
            <div class="vm-upstream-box">
              <div class="vm-upstream-row"><span class="vm-upstream-label">视频编码：</span><span class="vm-upstream-val">{{ editForm.externalCode }}</span></div>
              <div class="vm-upstream-row"><span class="vm-upstream-label">来源平台：</span><span class="vm-upstream-val">{{ editForm.sourcePlatform }}</span></div>
              <div class="vm-upstream-row"><span class="vm-upstream-label">设备类型：</span><span class="vm-upstream-val">{{ deviceTypeLabel(editForm.deviceType) }}</span></div>
              <div class="vm-upstream-row">
                <span class="vm-upstream-label">上游能力：</span>
                <span class="vm-upstream-val">
                  {{ [editForm.capabilities?.ptz ? '云台PTZ' : '', editForm.capabilities?.playback ? '录像回放' : '', editForm.capabilities?.audio ? '语音' : ''].filter(Boolean).join(' / ') || '仅实时预览' }}
                </span>
              </div>
              <div class="vm-upstream-row">
                <span class="vm-upstream-label">在线状态：</span>
                <a-tag size="small" :color="editForm.onlineStatus === 'online' ? 'green' : 'red'">{{ editForm.onlineStatus === 'online' ? '在线' : '离线' }}</a-tag>
              </div>
              <div class="vm-upstream-row">
                <span class="vm-upstream-label">自检信息：</span>
                <span class="vm-upstream-val">{{ editForm.selfCheckMsg || '正常' }}</span>
              </div>
            </div>
          </div>

          <div class="vm-drawer-section">
            <h4 class="vm-drawer-section-title">
              <span>业务归属与关联绑定</span>
              <span class="vm-drawer-section-note">支持关联多个工程及水雨情测站，左侧「业务归属」目录树按「所在乡镇 → 关联对象」自动聚合</span>
            </h4>
            <a-form :model="editForm" layout="vertical">
              <a-row :gutter="16">
                <a-col :span="12">
                  <a-form-item label="视频名称" required>
                    <a-input v-model="editForm.videoName" allow-clear placeholder="如 四明湖水库-溢洪道球机" />
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item label="管理组织 / 单位">
                    <a-input v-model="editForm.orgName" allow-clear placeholder="如 四明湖水库管理站" />
                  </a-form-item>
                </a-col>
                <a-col :span="24">
                  <a-form-item label="关联业务对象（可按类型多选追加工程、断面或水雨情测站）">
                    <div style="width:100%;display:flex;flex-direction:column;gap:8px;">
                      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                        <a-select v-model="bindDraftType" style="width:136px;flex:none;" @change="onBindTypeChange">
                          <a-option v-for="t in objectTypes" :key="t.value" :value="t.value">{{ t.label }}</a-option>
                        </a-select>
                        <template v-if="bindDraftType === 'levee' && editObjectOptions.length">
                          <a-select
                            v-model="bindDraftLeveeId"
                            allow-clear
                            allow-search
                            placeholder="选择堤防工程"
                            style="flex:1;min-width:170px;"
                            @change="bindDraftSegmentKeys = []"
                          >
                            <a-option v-for="opt in editObjectOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-option>
                          </a-select>
                          <a-select
                            v-model="bindDraftSegmentKeys"
                            multiple
                            allow-clear
                            allow-search
                            :max-tag-count="1"
                            :disabled="!bindDraftLeveeId"
                            placeholder="所属堤段（留空为整堤通用）"
                            style="flex:1.15;min-width:190px;"
                          >
                            <a-option v-for="seg in editLeveeSegmentOptions" :key="seg.value" :value="seg.value">{{ seg.label }}</a-option>
                          </a-select>
                        </template>
                        <a-select
                          v-else-if="editObjectOptions.length"
                          v-model="bindDraftIds"
                          multiple
                          allow-clear
                          allow-search
                          :max-tag-count="2"
                          :placeholder="bindDraftType === 'station' ? '可多选搜索水雨情测站，点击右侧添加' : '可多选工程/对象档案，点击右侧添加'"
                          style="flex:1;min-width:0;"
                        >
                          <a-option v-for="opt in editObjectOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</a-option>
                        </a-select>
                        <a-input v-else v-model="bindDraftCustom" allow-clear placeholder="输入自定义对象名称" style="flex:1;min-width:0;" />
                        <a-button type="outline" style="flex:none;" @click="addSelectedBindings">添加关联</a-button>
                      </div>
                      <div style="min-height:36px;padding:6px 8px;border:1px solid var(--color-border-2);border-radius:4px;background:var(--color-fill-1);display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                        <span v-if="!editForm.bindings || !editForm.bindings.length" style="font-size:12px;color:var(--color-text-3);">暂未关联业务对象，可从上方选择一种或多种对象添加</span>
                        <a-tag
                          v-for="(b, bi) in editForm.bindings"
                          :key="b.objectType + ':' + (b.objectId || b.objectName) + ':' + (b.segmentKey || '')"
                          size="small"
                          closable
                          :color="objectTypeColor(b.objectType)"
                          @close="removeBinding(bi)"
                        >
                          {{ objectTypeLabel(b.objectType) }}：{{ bindingLabel(b) }}
                        </a-tag>
                      </div>
                    </div>
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item label="所在河区">
                    <a-select v-model="editForm.riverZoneKey" allow-clear allow-search placeholder="选择所属河区" @change="onEditRiverZoneChange">
                      <a-option v-for="r in riverZones" :key="r.value" :value="r.value">{{ r.label }}</a-option>
                    </a-select>
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item label="所在乡镇 / 街道">
                    <a-select v-model="editForm.townshipKey" allow-clear allow-search placeholder="选择所属乡镇" @change="onEditTownshipChange">
                      <a-option v-for="t in townships" :key="t.value" :value="t.value">{{ t.label }}</a-option>
                    </a-select>
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item label="视频分区（可多选）">
                    <a-select v-model="editForm.groupIds" multiple allow-clear placeholder="加入自定义分区/防洪专题">
                      <a-option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</a-option>
                    </a-select>
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item label="视频分类 / 部位">
                    <a-select v-model="editForm.category" allow-clear allow-create placeholder="选择或输入部位分类">
                      <a-option v-for="cat in videoCategories" :key="cat" :value="cat">{{ cat }}</a-option>
                    </a-select>
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item label="设备管理人">
                    <a-input v-model="editForm.managerName" allow-clear placeholder="如 张明远" />
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item label="是否前端显示（控制一张图与大屏图层）">
                    <a-switch v-model="editForm.isFrontendVisible" checked-text="显示" unchecked-text="隐藏" />
                  </a-form-item>
                </a-col>
                <a-col :span="12">
                  <a-form-item label="是否重点关注">
                    <a-switch v-model="editForm.isFocus" checked-text="重点关注" unchecked-text="常规" />
                  </a-form-item>
                </a-col>
                <a-col :span="24">
                  <a-form-item label="备注">
                    <a-textarea v-model="editForm.remark" :auto-size="{ minRows: 2, maxRows: 3 }" placeholder="请输入补充说明" />
                  </a-form-item>
                </a-col>
              </a-row>
            </a-form>
          </div>

          <div class="vm-drawer-section">
            <h4 class="vm-drawer-section-title">
              <span>点位坐标（CGCS2000）</span>
              <span class="vm-drawer-section-note">点击或拖拽下方地图标点自动回填经纬度</span>
            </h4>
            <a-row :gutter="12" align="center">
              <a-col :span="9">
                <a-input-number v-model="editForm.longitude" :precision="6" placeholder="经度，如 121.101435" style="width: 100%" @change="syncPickerMarkerFromInputs" />
              </a-col>
              <a-col :span="9">
                <a-input-number v-model="editForm.latitude" :precision="6" placeholder="纬度，如 29.986232" style="width: 100%" @change="syncPickerMarkerFromInputs" />
              </a-col>
              <a-col :span="6">
                <a-button long @click="clearEditCoords">清除标点</a-button>
              </a-col>
            </a-row>
            <div ref="pickerMap" class="vm-picker-map"></div>
          </div>

          <template #footer>
            <a-button @click="editVisible = false">取消</a-button>
            <a-button type="primary" @click="saveEdit">保存配置</a-button>
          </template>
        </a-drawer>

        <!-- 新增 / 编辑视频分区弹窗 -->
        <a-modal
          :visible="groupModalVisible"
          :title="groupForm.id ? '编辑视频分区' : '新增视频分区'"
          :width="440"
          @ok="saveGroup"
          @cancel="groupModalVisible = false"
        >
          <a-form :model="groupForm" layout="vertical">
            <a-form-item label="分区名称" required>
              <a-input v-model="groupForm.name" placeholder="如 重点堤段 / 北排二通道工地" />
            </a-form-item>
            <a-form-item label="分区类别">
              <a-select v-model="groupForm.groupType">
                <a-option value="防洪专题">防洪专题</a-option>
                <a-option value="日常巡检">日常巡检</a-option>
                <a-option value="工程建设">工程建设</a-option>
              </a-select>
            </a-form-item>
            <a-form-item label="备注">
              <a-textarea v-model="groupForm.remark" :auto-size="{ minRows: 2, maxRows: 3 }" />
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 批量分配分区弹窗 -->
        <a-modal
          :visible="batchGroupVisible"
          title="批量分配视频分区"
          :width="420"
          @ok="confirmBatchGroup"
          @cancel="batchGroupVisible = false"
        >
          <a-form layout="vertical">
            <a-form-item :label="'将已选的 ' + selectedRowKeys.length + ' 路视频加入以下分区'">
              <a-select v-model="batchGroupIds" multiple placeholder="请选择视频分区">
                <a-option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</a-option>
              </a-select>
            </a-form-item>
          </a-form>
        </a-modal>

        <!-- 统一视频与无人机查看弹窗 -->
        <media-viewer-modal ref="mediaViewer" @updated="reloadFromStore" />
      </div>
    `,
  }

  mountProPage({
    pageKey: 'monitoring/videos',
    title: '视频监控配置',
    pageComponent: VideoManagementPage,
    breadcrumb: true,
  })
})()
