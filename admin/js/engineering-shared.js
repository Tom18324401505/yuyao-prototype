;(function () {
  // v5：统一四库坝型及挡水/泄水建筑物、补全 9 座重点水闸与 6 座重点泵站（含侯青江）、1985 基准堤防与多对多测站角色映射。
  const STORAGE_KEY = 'arco-pro-engineering-archives-v5'
  const SPATIAL_REASSOCIATION_KEY = 'arco-pro-engineering-spatial-v5'
  let spatialReassociationChecked = false
  const runStatusMap = {
    unknown: { label: '未知', color: 'gray' },
    running: { label: '运行', color: 'green' },
    stopped: { label: '停运', color: 'gray' },
    maintenance: { label: '检修', color: 'orange' },
  }
  const archiveStatusMap = {
    normal: { label: '正常', color: 'green' },
    archived: { label: '已归档', color: 'arcoblue' },
    imperfect: { label: '待完善', color: 'orange' },
  }
  const reservoirScaleOptions = ['大(1)型', '大(2)型', '中型', '小(1)型', '小(2)型']
  const scaleOptions = ['大型', '中型', '小型']
  const purposeOptions = ['防洪', '排涝', '灌溉', '挡潮']
  const sluiceTypeOptions = ['节制闸', '分洪闸', '排水（涝）闸', '挡潮闸', '进水闸']
  const regulationOptions = ['多年调节', '年调节', '季调节', '日调节', '无调节']
  const reservoirGradeOptions = ['Ⅰ等', 'Ⅱ等', 'Ⅲ等', 'Ⅳ等', 'Ⅴ等']

  const typeConfig = {
    reservoir: {
      label: '水库',
      color: 'arcoblue',
      codePrefix: 'SK-YY',
      filters: [
        { key: 'scale', label: '规模', options: reservoirScaleOptions },
        { key: 'grade', label: '等别', options: reservoirGradeOptions },
        { key: 'regulation', label: '调节性能', options: regulationOptions },
      ],
      listFields: [
        { key: 'scale', label: '规模', width: 100 },
        { key: 'grade', label: '等别', width: 90 },
        { key: 'totalCapacity', label: '总库容', unit: '万 m³', width: 135 },
        { key: 'floodLimitLevel', label: '汛限水位', unit: 'm', width: 125 },
        { key: 'normalPoolLevel', label: '正常蓄水位', unit: 'm', width: 140 },
        { key: 'regulation', label: '调节性能', width: 110 },
      ],
      editorFields: [
        { key: 'scale', label: '工程规模', kind: 'select', options: reservoirScaleOptions },
        { key: 'grade', label: '工程等别', kind: 'select', options: reservoirGradeOptions },
        { key: 'totalCapacity', label: '总库容', kind: 'number', unit: '万 m³', precision: 4, min: 0, required: true },
        { key: 'floodControlCapacity', label: '防洪库容', kind: 'number', unit: '万 m³', precision: 4, min: 0 },
        { key: 'floodRegulationCapacity', label: '调洪库容', kind: 'number', unit: '万 m³', precision: 4, min: 0 },
        { key: 'beneficialCapacity', label: '兴利库容（调节库容）', kind: 'number', unit: '万 m³', precision: 4, min: 0 },
        { key: 'deadCapacity', label: '死库容', kind: 'number', unit: '万 m³', precision: 4, min: 0 },
        { key: 'checkFloodLevel', label: '校核洪水位', kind: 'number', unit: 'm', precision: 3 },
        { key: 'designFloodLevel', label: '设计洪水位', kind: 'number', unit: 'm', precision: 3 },
        { key: 'floodControlHighLevel', label: '防洪高水位', kind: 'number', unit: 'm', precision: 3 },
        { key: 'normalPoolLevel', label: '正常蓄水位', kind: 'number', unit: 'm', precision: 3 },
        { key: 'floodLimitLevel', label: '防洪限制水位（汛限水位）', kind: 'number', unit: 'm', precision: 3, required: true },
        { key: 'deadWaterLevel', label: '死水位', kind: 'number', unit: 'm', precision: 3 },
        { key: 'designFloodStandard', label: '设计洪水标准', kind: 'number', unit: '年', precision: 0, min: 0 },
        { key: 'checkFloodStandard', label: '校核洪水标准', kind: 'number', unit: '年', precision: 0, min: 0 },
        { key: 'floodControlHighStandard', label: '防洪高水位相应洪水标准', kind: 'number', unit: '年', precision: 0, min: 0 },
        { key: 'regulation', label: '调节性能', kind: 'select', options: regulationOptions },
        { key: 'damType', label: '主坝坝型' },
        { key: 'maxDischarge', label: '最大泄流能力', kind: 'number', unit: 'm³/s', precision: 3, min: 0 },
        { key: 'designMaxDischarge', label: '设计洪水时最大泄量', kind: 'number', unit: 'm³/s', precision: 3, min: 0 },
        { key: 'checkMaxDischarge', label: '校核洪水位时最大泄量', kind: 'number', unit: 'm³/s', precision: 3, min: 0 },
        { key: 'normalPoolArea', label: '正常蓄水位相应水面面积', kind: 'number', unit: 'km²', precision: 3, min: 0 },
        { key: 'controlledCatchmentArea', label: '控制流域面积', kind: 'number', unit: 'km²', precision: 3, min: 0 },
        { key: 'catchmentArea', label: '集雨面积', kind: 'number', unit: 'km²', precision: 3, min: 0 },
        { key: 'meanAnnualRunoff', label: '多年平均径流量', kind: 'number', unit: 'm³/s', precision: 3, min: 0 },
        { key: 'runoffCoefficient', label: '集雨区径流系数', kind: 'number', precision: 3, min: 0 },
        { key: 'floodLimitStartDate', label: '汛期限制水位开始日期', kind: 'date' },
        { key: 'floodLimitEndDate', label: '汛期限制水位结束日期', kind: 'date' },
        { key: 'damRegistrationCode', label: '大坝注册登记号' },
        // 调度约束与供水能力：取值依据业务提供的「参与计算」特征参数表。
        { key: 'levelChangeRateLimit', label: '库水位升降速率上限', kind: 'number', unit: 'm/h', precision: 2, min: 0 },
        { key: 'dailySupplyCapacity', label: '日供水能力', kind: 'number', unit: '万 m³', precision: 2, min: 0 },
        { key: 'downstreamSafeDischarge', label: '下游河道安全泄量', kind: 'number', unit: 'm³/s', precision: 2, min: 0 },
        { key: 'minEcoDischarge', label: '最小生态下泄流量', kind: 'number', unit: 'm³/s', precision: 2, min: 0 },
      ],
    },
    sluice: {
      label: '水闸',
      color: 'green',
      codePrefix: 'ZA-YY',
      filters: [
        { key: 'sluiceType', label: '水闸类型', options: sluiceTypeOptions },
        { key: 'scale', label: '规模', options: scaleOptions },
      ],
      listFields: [
        { key: 'sluiceType', label: '水闸类型', width: 125 },
        { key: 'scale', label: '规模', width: 90 },
        { key: 'designFlow', label: '设计流量', unit: 'm³/s', width: 130 },
        { key: 'checkFlow', label: '校核流量', unit: 'm³/s', width: 130 },
        { key: 'gateCount', label: '闸孔数量', unit: '孔', width: 105 },
        { key: 'gateDetailStatus', label: '明细状态', width: 105 },
      ],
      editorFields: [
        { key: 'sluiceType', label: '水闸类型', kind: 'select', options: sluiceTypeOptions },
        { key: 'scale', label: '工程规模', kind: 'select', options: scaleOptions },
        { key: 'designFlow', label: '设计（过闸）流量', kind: 'number', unit: 'm³/s', precision: 3, min: 0 },
        { key: 'checkFlow', label: '校核（加大）流量', kind: 'number', unit: 'm³/s', precision: 3, min: 0 },
        { key: 'gateCount', label: '闸孔数量', kind: 'number', unit: '孔', precision: 0, min: 0 },
        { key: 'singleGateClearWidth', label: '单孔净宽', kind: 'number', unit: 'm', precision: 2, min: 0 },
        { key: 'sillElevation', label: '闸底板高程', kind: 'number', unit: 'm', precision: 3 },
        { key: 'gateType', label: '闸门型式' },
        { key: 'hoistType', label: '启闭机型式' },
      ],
    },
    pump: {
      label: '泵站',
      color: 'orange',
      codePrefix: 'BZ-YY',
      filters: [
        { key: 'purpose', label: '用途', options: purposeOptions },
        { key: 'scale', label: '规模', options: scaleOptions },
      ],
      listFields: [
        { key: 'purpose', label: '用途', width: 90 },
        { key: 'scale', label: '规模', width: 90 },
        { key: 'designFlow', label: '设计流量', unit: 'm³/s', width: 130 },
        { key: 'designHead', label: '设计扬程', unit: 'm', width: 120 },
        { key: 'unitCount', label: '机组台数', unit: '台', width: 105 },
        { key: 'installedPower', label: '总装机功率', unit: 'kW', width: 140 },
      ],
      editorFields: [
        { key: 'purpose', label: '用途', kind: 'select', options: purposeOptions },
        { key: 'scale', label: '工程规模', kind: 'select', options: scaleOptions },
        { key: 'designFlow', label: '设计（提排）流量', kind: 'number', unit: 'm³/s', precision: 3, min: 0 },
        { key: 'designHead', label: '设计扬程', kind: 'number', unit: 'm', precision: 2 },
        { key: 'unitCount', label: '机组台数', kind: 'number', unit: '台', precision: 0, min: 0 },
        { key: 'installedPower', label: '总装机功率', kind: 'number', unit: 'kW', precision: 1, min: 0 },
        { key: 'startLevel', label: '开机水位', kind: 'number', unit: 'm', precision: 2 },
        { key: 'stopLevel', label: '停机水位', kind: 'number', unit: 'm', precision: 2 },
        { key: 'pumpType', label: '水泵型式', kind: 'select', options: ['竖井贯流泵', '轴流泵', '混流泵', '离心泵'] },
      ],
    },
    levee: {
      label: '堤防',
      color: 'purple',
      codePrefix: 'DF-YY',
      filters: [
        { key: 'leveeType', label: '堤防类型', options: ['河堤', '圩堤', '湖堤'] },
        { key: 'level', label: '堤防级别', options: ['1级', '2级', '3级', '4级', '5级'] },
        { key: 'planningStandard', label: '规划标准', options: ['20年一遇', '50年一遇', '100年一遇'] },
      ],
      listFields: [
        { key: 'leveeType', label: '类型', width: 90 },
        { key: 'level', label: '级别', width: 90 },
        { key: 'planningStandard', label: '规划标准', width: 120 },
        { key: 'length', label: '堤长', unit: 'km', width: 105 },
        { key: 'designFloodLevel', label: '设计洪水位', unit: 'm', width: 140 },
        { key: 'stakeSystem', label: '桩号体系', width: 130 },
      ],
      editorFields: [
        { key: 'leveeType', label: '堤防类型', kind: 'select', options: ['河堤', '圩堤', '湖堤'] },
        { key: 'level', label: '堤防级别', kind: 'select', options: ['1级', '2级', '3级', '4级', '5级'] },
        { key: 'planningStandard', label: '规划防洪标准', kind: 'select', options: ['20年一遇', '50年一遇', '100年一遇'] },
        { key: 'designFloodLevel', label: '设计洪水位', kind: 'number', unit: 'm', precision: 3 },
        { key: 'protectedArea', label: '保护面积', kind: 'number', unit: 'km²', precision: 2, min: 0 },
        { key: 'protectedPopulation', label: '保护人口', kind: 'number', unit: '万人', precision: 0, min: 0 },
        { key: 'statisticsDate', label: '统计日期', kind: 'date' },
        { key: 'statisticsSource', label: '统计来源' },
        { key: 'startStake', label: '起点桩号' },
        { key: 'endStake', label: '终点桩号' },
        { key: 'stakeSystem', label: '桩号体系' },
        { key: 'length', label: '堤长', kind: 'number', unit: 'km', precision: 2, min: 0 },
        { key: 'crestElevation', label: '堤顶高程（无沿程资料时）', kind: 'number', unit: 'm', precision: 3 },
      ],
    },
  }

  const structureConfigs = {
    dam: {
      title: '挡水建筑物',
      recordKey: 'damStructures',
      fields: [
        { key: 'code', label: '大坝代码' },
        { key: 'name', label: '建筑物名称' },
        { key: 'damType', label: '坝型' },
        { key: 'structureLevel', label: '主要挡水建筑物级别' },
        { key: 'auxiliaryDamCount', label: '副坝座数', kind: 'number', unit: '座', precision: 0, min: 0 },
        { key: 'length', label: '坝长', kind: 'number', unit: 'm', precision: 2, min: 0 },
        { key: 'maxHeight', label: '最大坝高', kind: 'number', unit: 'm', precision: 2, min: 0 },
        { key: 'crestLength', label: '坝顶长度', kind: 'number', unit: 'm', precision: 2, min: 0 },
        { key: 'crestWidth', label: '坝顶宽度', kind: 'number', unit: 'm', precision: 2, min: 0 },
        { key: 'crestElevation', label: '坝顶高程', kind: 'number', unit: 'm', precision: 3 },
        { key: 'waveWallElevation', label: '防浪墙顶高程', kind: 'number', unit: 'm', precision: 3 },
        { key: 'antiSeepageType', label: '坝体防渗形式' },
        { key: 'foundationSeepageType', label: '坝基防渗型式' },
        { key: 'catchmentArea', label: '坝址以上集雨面积', kind: 'number', unit: 'km²', precision: 3, min: 0 },
        { key: 'address', label: '坝址地址', span: 24 },
        { key: 'monitoringFacilities', label: '安全监测设施', span: 24 },
      ],
    },
    discharge: {
      title: '泄水建筑物',
      recordKey: 'dischargeStructures',
      fields: [
        { key: 'code', label: '建筑物编码' },
        { key: 'name', label: '建筑物名称' },
        { key: 'structureType', label: '主要泄洪建筑物型式' },
        { key: 'structureLevel', label: '泄水建筑物级别' },
        { key: 'location', label: '建筑物位置' },
        { key: 'maxDischarge', label: '最大泄洪流量', kind: 'number', unit: 'm³/s', precision: 3, min: 0 },
        { key: 'openingCount', label: '孔数（条数）', kind: 'number', unit: '孔', precision: 0, min: 0 },
        { key: 'crestElevation', label: '堰顶高程', kind: 'number', unit: 'm', precision: 3 },
        { key: 'crestClearWidth', label: '堰顶净宽', kind: 'number', unit: 'm', precision: 2, min: 0 },
        { key: 'releaseFacilityType', label: '放水设施形式' },
      ],
    },
  }

  const commonFields = [
    { key: 'code', label: '工程代码', required: true },
    { key: 'objectCode', label: '水利对象代码', required: true },
    { key: 'name', label: '工程名称', required: true },
    { key: 'manageUnit', label: '运行管理单位' },
    { key: 'ownerUnit', label: '产权单位' },
    { key: 'supervisingUnit', label: '主管部门' },
    { key: 'district', label: '行政区划' },
    { key: 'location', label: '位置说明', span: 24 },
    { key: 'longitude', label: '经度', unit: '°' },
    { key: 'latitude', label: '纬度', unit: '°' },
    { key: 'builtDate', label: '建成日期', kind: 'date' },
    { key: 'operationDate', label: '投运日期', kind: 'date' },
    { key: 'runStatus', label: '运行状态', kind: 'runStatus' },
  ]

  const spatialFields = [
    { key: 'basin', label: '所属流域' },
    { key: 'river', label: '关联河段' },
    { key: 'section', label: '关联断面' },
    { key: 'relationRole', label: '位置 / 作用说明', span: 24 },
    { key: 'relationSource', label: '关系来源' },
    { key: 'hubName', label: '所属枢纽', hideFor: 'levee' },
  ]

  function common(data) {
    return Object.assign({
      basin: '甬江流域',
      section: '—',
      relationRole: '防洪调度工程',
      relationSource: '工程档案',
      hubName: '—',
      ownerUnit: '余姚市水利设施产权单位',
      supervisingUnit: '余姚市水利局',
      district: '余姚市',
      location: '',
      longitude: '',
      latitude: '',
      builtDate: '',
      operationDate: '',
      runStatus: 'running',
      archiveStatus: 'normal',
      objectCode: '',
      dataSource: '管理单位上报',
      referenced: false,
    }, data)
  }

  function buildGates(idPrefix, count, width, bottomElevation, maxOpening, gateType, hoistType) {
    const list = []
    for (let i = 1; i <= count; i += 1) {
      const code = idPrefix + '-' + String(i).padStart(2, '0')
      list.push({
        gateId: code,
        code,
        name: '第 ' + i + ' 孔',
        order: i,
        width,
        maxOpening: maxOpening || 8,
        gateType: gateType || '平面钢闸门',
        hoistType: hoistType || '卷扬式启闭机',
        deviceRef: 'HOIST-' + code,
        bottomElevation,
      })
    }
    return list
  }

  const EXTRA_RESERVOIRS_SPEC = [
    ['7011BG04', '横泾', '小(二)型', '大岚镇', 411.77, '121.1525', '29.8054'],
    ['70205085', '宓家山', '小(二)型', '四明山镇', 249.38, '121.0098', '29.7061'],
    ['70205170', '茅湾', '小(二)型', '四明山镇', 691.01, '121.0556', '29.7437'],
    ['70205220', '峡口', '小(二)型', '四明山镇', 638.50, '121.0186', '29.7413'],
    ['70206020', '龙潭', '小(二)型', '大岚镇', 302.19, '121.0867', '29.7751'],
    ['70206202', '后路田', '小(二)型', '大岚镇', 576.42, '121.1365', '29.8331'],
    ['70206204', '纺车岩', '小(二)型', '大岚镇', 438.62, '121.1172', '29.8238'],
    ['70301410', '下寺坑', '小(二)型', '四明山镇', 539.38, '121.0749', '29.6977'],
    ['70301470', '茶培', '小(二)型', '四明山镇', 476.04, '121.1371', '29.7249'],
    ['70301480', '大横山', '小(一)型', '四明山镇', 422.48, '121.1390', '29.7515'],
    ['70302065', '幸福', '小(二)型', '四明山镇', 582.05, '121.1181', '29.6946'],
    ['70302070', '唐田二级', '小(二)型', '四明山镇', 539.40, '121.1295', '29.7092'],
    ['70302115', '百丈', '小(二)型', '鹿亭乡', 477.30, '121.1685', '29.8376'],
    ['70302120', '龙溪', '小(二)型', '鹿亭乡', 390.14, '121.1413', '29.8727'],
    ['70302122', '小黄泥岭', '小(二)型', '鹿亭乡', 1012.83, '121.1753', '29.8351'],
    ['70305850', '黄纸厂', '小(二)型', '梁弄镇', 156.80, '121.0934', '29.8594'],
    ['70305940', '后杨岙', '小(二)型', '梁弄镇', 87.30, '121.0947', '29.9179'],
    ['70305960', '横岙', '小(一)型', '梁弄镇', 173.57, '121.0370', '29.8923'],
    ['70309000', '牟山湖', '其他', '牟山镇', 3.58, '121.0186', '30.0697'],
    ['70309040', '前溪湖', '小(一)型', '兰江街道', 9.09, '121.0843', '30.0269'],
    ['70309060', '向家弄', '小(一)型', '梨洲街道', 38.49, '121.1213', '29.9896'],
    ['70310250', '大湖底', '小(二)型', '低塘街道', 29.72, '121.1714', '30.1335'],
    ['70310650', '黄明', '小(二)型', '梨洲街道', 182.34, '121.1251', '29.9301'],
    ['70310750', '穴湖', '小(一)型', '凤山街道', 23.65, '121.1954', '30.0634'],
    ['70310780', '串水岩', '小(二)型', '陆埠镇', 300.61, '121.2358', '29.8875'],
    ['70311512', '张公岭', '小(二)型', '梨洲街道', 588.42, '121.1825', '29.9596'],
    ['70311514', '友谊', '小(二)型', '丈亭镇', 19.37, '121.2458', '30.0490'],
    ['70311515', '姚岭', '小(一)型', '丈亭镇', 55.83, '121.2990', '30.0477'],
    ['70311880', '相岙', '小(一)型', '三七市镇', 26.52, '121.4010', '30.0378'],
    ['7031BG7C', '黄湖', '小(二)型', '低塘街道', 18.35, '121.1939', '30.1354'],
    ['7031BG80', '棠溪', '小(二)型', '四明山镇', 560.17, '121.0417', '29.7257'],
    ['7031BG81', '桃花岭', '小(二)型', '梁弄镇', 105.61, '121.0939', '29.9541'],
    ['7031BG82', '下坑', '小(二)型', '四明山镇', 543.74, '121.0813', '29.7631'],
    ['7031BG91', '屏风山', '小(二)型', '四明山镇', 258.14, '121.0325', '29.7462'],
    ['70326300', '百丈岗', '小(一)型', '梁弄镇', 88.82, '121.0740', '29.8814'],
  ]

  function buildExtraReservoir(spec, index) {
    const [stationCode, baseName, scale, town, histMax, lng, lat] = spec
    const num = 101 + index
    const id = String(num)
    const seq = String(num).padStart(3, '0')
    const name = baseName.endsWith('水库') || baseName === '牟山湖' ? baseName : baseName + '水库'
    const isSmall1 = scale === '小(一)型'
    const isOther = scale === '其他'
    const r2 = (n) => Math.round(n * 100) / 100
    const floodLimit = histMax < 5 ? r2(histMax - 0.65) : r2(histMax - 0.80)
    const normalPool = histMax < 5 ? r2(floodLimit + 0.35) : r2(floodLimit + 0.60)
    const deadLevel = histMax < 5 ? r2(Math.max(0.5, floodLimit - 1.5)) : r2(Math.max(1.0, floodLimit - 4.2))
    const floodHigh = histMax < 5 ? r2(histMax + 0.05) : r2(histMax + 0.18)
    const designLevel = histMax < 5 ? r2(histMax + 0.12) : r2(histMax + 0.35)
    const checkLevel = histMax < 5 ? r2(designLevel + 0.25) : r2(designLevel + 0.55)
    const totalCap = isOther ? 520 : (isSmall1 ? 260 + (index % 5) * 45 : 42 + (index % 6) * 12)
    const deadCap = Math.round(totalCap * 0.10)
    const floodCtrlCap = Math.round(totalCap * 0.28)
    const beneficialCap = Math.round(totalCap * 0.62)
    const areaKm2 = isOther ? 12.5 : (isSmall1 ? r2(4.2 + (index % 4) * 1.1) : r2(1.4 + (index % 4) * 0.55))
    const maxQ = isOther ? 48 : (isSmall1 ? 65 + (index % 4) * 12 : 24 + (index % 5) * 6)
    return common({
      id,
      code: 'SK-YY-' + seq,
      objectCode: 'RES-YY-0' + seq,
      name,
      type: 'reservoir',
      river: baseName + '溪',
      manageUnit: '余姚市' + town + '水利站',
      archiveStatus: 'archived',
      referenced: true,
      location: town + baseName + '库区',
      longitude: lng,
      latitude: lat,
      scale,
      grade: isSmall1 ? 'Ⅳ等' : 'Ⅴ等',
      totalCapacity: totalCap,
      deadCapacity: deadCap,
      floodControlCapacity: floodCtrlCap,
      beneficialCapacity: beneficialCap,
      floodLimitLevel: floodLimit,
      normalPoolLevel: normalPool,
      deadWaterLevel: deadLevel,
      floodControlHighLevel: floodHigh,
      designFloodLevel: designLevel,
      checkFloodLevel: checkLevel,
      designFloodStandard: isSmall1 ? 20 : 10,
      checkFloodStandard: isSmall1 ? 200 : 100,
      damType: index % 2 === 0 ? '粘土心墙土石坝' : '浆砌石重力坝',
      maxDischarge: maxQ,
      catchmentArea: areaKm2,
      controlledCatchmentArea: areaKm2,
      runoffCoefficient: 0.58,
      regulation: isSmall1 ? '季调节' : '日调节',
      damRegistrationCode: 'DAM-YY-' + stationCode,
      levelChangeRateLimit: 0.35,
      dailySupplyCapacity: isSmall1 ? 2.5 : 0.8,
      downstreamSafeDischarge: Math.round(maxQ * 0.75),
      minEcoDischarge: 0.2,
      damStructures: [{ structureId: 'DAM-' + seq, code: 'DAM-' + seq, name: baseName + '主坝', damType: index % 2 === 0 ? '粘土心墙土石坝' : '浆砌石重力坝', structureLevel: isSmall1 ? '4级' : '5级', auxiliaryDamCount: 0, length: 95 + (index % 5) * 18, maxHeight: 18 + (index % 6) * 2.5, crestElevation: r2(checkLevel + 0.8), catchmentArea: areaKm2, address: town + baseName + '库区', monitoringFacilities: '水位、雨量自动遥测' }],
      dischargeStructures: [{ structureId: 'DIS-' + seq, code: 'DIS-' + seq, name: baseName + '溢洪道', structureType: '开敞式溢洪道', structureLevel: isSmall1 ? '4级' : '5级', location: '主坝侧', maxDischarge: maxQ, openingCount: 1, maxOpening: 2.0, crestElevation: normalPool, crestClearWidth: 6, releaseFacilityType: '自由溢流 / 闸门辅助' }],
    })
  }

  // 一大三中四库水位与坝型严格按余姚工程基准统一；9 座重点水闸与 6 座重点泵站全量建档（完好示意）；堤防高程统一 1985 国家高程基准。
  const SEED = [
    common({
      id: '1', code: 'SK-YY-001', objectCode: 'RES-YY-0001', name: '四明湖水库', type: 'reservoir', river: '梁弄溪', manageUnit: '余姚市四明湖水库管理站', archiveStatus: 'archived', referenced: true, builtDate: '1965-06-01', operationDate: '1966-05-01', location: '梁弄镇四明湖库区', scale: '大(2)型', grade: 'Ⅱ等', totalCapacity: 11500, deadCapacity: 1200, floodControlCapacity: 1800, floodRegulationCapacity: 2450, beneficialCapacity: 7600, floodLimitLevel: 15.28, normalPoolLevel: 16.28, deadWaterLevel: 11.5, checkFloodLevel: 18.42, designFloodLevel: 17.88, floodControlHighLevel: 17.28, designFloodStandard: 100, checkFloodStandard: 1000, floodControlHighStandard: 50, damType: '粘土斜墙坝', maxDischarge: 520, designMaxDischarge: 420, checkMaxDischarge: 520, normalPoolArea: 15.2, controlledCatchmentArea: 103.1, catchmentArea: 103.1, meanAnnualRunoff: 2.85, runoffCoefficient: 0.56, floodLimitStartDate: '2026-04-15', floodLimitEndDate: '2026-10-15', damRegistrationCode: 'DAM-YY-SMH-001', regulation: '年调节', hubName: '四明湖水利枢纽', levelChangeRateLimit: 0.3, dailySupplyCapacity: 15, downstreamSafeDischarge: 80, minEcoDischarge: 2.5,
      damStructures: [{ structureId: 'DAM-SMH-01', code: 'DAM-SMH-01', name: '四明湖主坝', damType: '粘土斜墙坝', structureLevel: '2级', auxiliaryDamCount: 0, length: 280, maxHeight: 32.5, crestLength: 280, crestWidth: 6, crestElevation: 19.6, waveWallElevation: 20.5, antiSeepageType: '粘土斜墙防渗体', foundationSeepageType: '帷幕灌浆', catchmentArea: 103.1, address: '梁弄镇四明湖库区', monitoringFacilities: '位移、渗压监测设施' }],
      dischargeStructures: [{ structureId: 'DIS-SMH-01', code: 'DIS-SMH-01', name: '四明湖溢洪道', structureType: '正常溢洪道（溢流坝）', structureLevel: '2级', location: '主坝右岸', maxDischarge: 520, openingCount: 3, maxOpening: 4.0, crestElevation: 16.28, crestClearWidth: 12, releaseFacilityType: '闸门控制泄洪' }],
    }),
    common({
      id: '2', code: 'SK-YY-002', objectCode: 'RES-YY-0002', name: '梁辉水库', type: 'reservoir', river: '梁辉溪', manageUnit: '余姚市梁辉水库管理站', archiveStatus: 'archived', referenced: true, builtDate: '1998-10-01', operationDate: '1999-06-01', location: '梨洲街道梁辉溪上游', scale: '中型', grade: 'Ⅲ等', totalCapacity: 4200, deadCapacity: 400, floodControlCapacity: 1100, beneficialCapacity: 2600, floodLimitLevel: 41.5, normalPoolLevel: 45.2, deadWaterLevel: 36.2, checkFloodLevel: 48.05, designFloodLevel: 47.08, floodControlHighLevel: 46.68, designFloodStandard: 50, checkFloodStandard: 500, maxDischarge: 210, catchmentArea: 35.6, runoffCoefficient: 0.6, regulation: '年调节', damType: '混凝土面板堆石坝', damRegistrationCode: 'DAM-YY-LH-001', levelChangeRateLimit: 1, dailySupplyCapacity: 12, downstreamSafeDischarge: 100, minEcoDischarge: 1.5,
      damStructures: [{ structureId: 'DAM-LH-01', code: 'DAM-LH-01', name: '梁辉主坝', damType: '混凝土面板堆石坝', structureLevel: '3级', auxiliaryDamCount: 0, length: 245, maxHeight: 53.0, crestLength: 245, crestWidth: 6.5, crestElevation: 49.5, waveWallElevation: 50.4, antiSeepageType: '钢筋混凝土面板', foundationSeepageType: '趾板帷幕灌浆', catchmentArea: 35.6, address: '梨洲街道梁辉水库库区', monitoringFacilities: '面板接缝、渗流与沉降监测' }],
      dischargeStructures: [{ structureId: 'DIS-LH-01', code: 'DIS-LH-01', name: '梁辉溢洪道', structureType: '开敞式溢洪道', structureLevel: '3级', location: '主坝左岸', maxDischarge: 210, openingCount: 2, maxOpening: 3.2, crestElevation: 45.2, crestClearWidth: 10, releaseFacilityType: '闸门控制泄洪' }],
    }),
    common({
      id: '3', code: 'SK-YY-003', objectCode: 'RES-YY-0003', name: '车厩水库', type: 'reservoir', river: '车厩溪', manageUnit: '余姚市车厩水库管理站', archiveStatus: 'archived', referenced: true, location: '大隐镇车厩溪上游', scale: '中型', grade: 'Ⅲ等', totalCapacity: 2800, deadCapacity: 300, floodControlCapacity: 860, beneficialCapacity: 1750, floodLimitLevel: 36.4, normalPoolLevel: 38.2, deadWaterLevel: 30.8, checkFloodLevel: 42.1, designFloodLevel: 41.2, floodControlHighLevel: 40.6, designFloodStandard: 50, checkFloodStandard: 500, maxDischarge: 185, catchmentArea: 26.8, runoffCoefficient: 0.58, regulation: '季调节', damType: '粘土心墙土石坝', damRegistrationCode: 'DAM-YY-CJ-001', levelChangeRateLimit: 0.5, dailySupplyCapacity: 6, downstreamSafeDischarge: 90, minEcoDischarge: 1.0,
      damStructures: [{ structureId: 'DAM-CJ-01', code: 'DAM-CJ-01', name: '车厩主坝', damType: '粘土心墙土石坝', structureLevel: '3级', auxiliaryDamCount: 0, length: 210, maxHeight: 41.5, crestLength: 210, crestWidth: 5.5, crestElevation: 43.2, waveWallElevation: 44.0, antiSeepageType: '粘土心墙', foundationSeepageType: '帷幕灌浆', catchmentArea: 26.8, address: '大隐镇车厩水库库区', monitoringFacilities: '浸润线测压管、位移及渗流监测' }],
      dischargeStructures: [{ structureId: 'DIS-CJ-01', code: 'DIS-CJ-01', name: '车厩溢洪道', structureType: '开敞式溢洪道', structureLevel: '3级', location: '主坝左岸', maxDischarge: 185, openingCount: 2, maxOpening: 2.8, crestElevation: 38.2, crestClearWidth: 9, releaseFacilityType: '闸门控制泄洪' }],
    }),
    common({
      id: '4', code: 'SK-YY-004', objectCode: 'RES-YY-0004', name: '陆埠水库', type: 'reservoir', river: '陆埠溪', manageUnit: '余姚市陆埠镇水利站', runStatus: 'running', archiveStatus: 'archived', referenced: true, location: '陆埠镇南雷山麓', scale: '中型', grade: 'Ⅲ等', totalCapacity: 800, deadCapacity: 60, floodControlCapacity: 260, beneficialCapacity: 500, floodLimitLevel: 46.19, normalPoolLevel: 47.2, deadWaterLevel: 42.3, checkFloodLevel: 49.1, designFloodLevel: 48.59, floodControlHighLevel: 48.19, designFloodStandard: 20, checkFloodStandard: 200, maxDischarge: 120, catchmentArea: 21.4, runoffCoefficient: 0.6, regulation: '日调节', damType: '粘土心墙砂壳坝', damRegistrationCode: 'DAM-YY-LB-001', levelChangeRateLimit: 0.08, dailySupplyCapacity: 4, downstreamSafeDischarge: 100, minEcoDischarge: 0.8,
      damStructures: [{ structureId: 'DAM-LB-01', code: 'DAM-LB-01', name: '陆埠主坝', damType: '粘土心墙砂壳坝', structureLevel: '3级', auxiliaryDamCount: 0, length: 196, maxHeight: 38.5, crestLength: 196, crestWidth: 5.5, crestElevation: 50.2, waveWallElevation: 51.0, antiSeepageType: '粘土心墙', foundationSeepageType: '防渗墙+帷幕灌浆', catchmentArea: 21.4, address: '陆埠镇陆埠水库坝址', monitoringFacilities: '浸润线测压管、位移监测' }],
      dischargeStructures: [{ structureId: 'DIS-LB-01', code: 'DIS-LB-01', name: '陆埠溢洪道', structureType: '岸边溢洪道', structureLevel: '3级', location: '主坝右岸', maxDischarge: 120, openingCount: 2, maxOpening: 2.5, crestElevation: 47.2, crestClearWidth: 8, releaseFacilityType: '闸门控制泄洪' }],
    }),
    common({
      id: '13', code: 'SK-YY-013', objectCode: 'RES-YY-0013', name: '双溪口水库', type: 'reservoir', river: '隐溪河', manageUnit: '余姚市双溪口水库管理站', archiveStatus: 'archived', referenced: true, location: '大隐镇隐溪河上游', scale: '中型', grade: 'Ⅲ等', totalCapacity: 3200, deadCapacity: 320, floodControlCapacity: 1200, beneficialCapacity: 1900, floodLimitLevel: 60.1, normalPoolLevel: 63.0, deadWaterLevel: 54.6, checkFloodLevel: 68.35, designFloodLevel: 67.6, floodControlHighLevel: 67.2, designFloodStandard: 50, checkFloodStandard: 500, maxDischarge: 240, catchmentArea: 40.2, runoffCoefficient: 0.62, regulation: '年调节', damType: '混凝土重力坝', damRegistrationCode: 'DAM-YY-SXK-001', levelChangeRateLimit: 1, dailySupplyCapacity: 9, downstreamSafeDischarge: 167, minEcoDischarge: 1.2,
      damStructures: [{ structureId: 'DAM-SXK-01', code: 'DAM-SXK-01', name: '双溪口主坝', damType: '混凝土重力坝', structureLevel: '3级', auxiliaryDamCount: 0, length: 218, maxHeight: 52.0, crestLength: 218, crestWidth: 6.0, crestElevation: 69.8, waveWallElevation: 70.6, antiSeepageType: '碾压混凝土坝体防渗面板', foundationSeepageType: '固结及帷幕灌浆', catchmentArea: 40.2, address: '大隐镇双溪口库区', monitoringFacilities: '坝体扬压力、变形与渗漏监测' }],
      dischargeStructures: [{ structureId: 'DIS-SXK-01', code: 'DIS-SXK-01', name: '双溪口溢洪道', structureType: '坝顶溢流表孔', structureLevel: '3级', location: '主坝溢流段', maxDischarge: 240, openingCount: 3, maxOpening: 3.5, crestElevation: 63.0, crestClearWidth: 11.4, releaseFacilityType: '弧形闸门控泄' }],
    }),
    ...EXTRA_RESERVOIRS_SPEC.map(buildExtraReservoir),
    // 水闸档案（含原有水闸及 9 座重点预报调度水闸，全部完好示意）
    common({ id: '5',  code: 'ZA-YY-001', objectCode: 'SLU-YY-0001', name: '蜀山大闸',     type: 'sluice', river: '姚江干流', manageUnit: '宁波市河道管理中心', archiveStatus: 'archived', referenced: true, sluiceType: '节制闸', scale: '大型', designFlow: 280, checkFlow: 360, gateCount: 3, singleGateClearWidth: 6.0,  sillElevation: -1.2, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: buildGates('GATE-SS', 3, 6.0, -1.2, 6), hubName: '蜀山水利枢纽' }),
    common({ id: '6',  code: 'ZA-YY-002', objectCode: 'SLU-YY-0002', name: '丈亭闸',       type: 'sluice', river: '姚江干流', manageUnit: '宁波市河道管理中心', archiveStatus: 'archived', sluiceType: '挡潮闸', scale: '中型', designFlow: 160, checkFlow: 210, gateCount: 2, singleGateClearWidth: 5.0,  sillElevation: -0.8, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: buildGates('GATE-ZT', 2, 5.0, -0.8, 5) }),
    common({ id: '7',  code: 'ZA-YY-003', objectCode: 'SLU-YY-0003', name: '双溪口水闸',   type: 'sluice', river: '双溪河',   manageUnit: '余姚市水利局', sluiceType: '进水闸', scale: '中型', designFlow: 90,  checkFlow: 120, gateCount: 2, singleGateClearWidth: 4.5,  sillElevation: -0.5, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: buildGates('GATE-SXK', 2, 4.5, -0.5, 5) }),
    common({ id: '8',  code: 'ZA-YY-004', objectCode: 'SLU-YY-0004', name: '后横江闸',     type: 'sluice', river: '后横江',   manageUnit: '余姚市水利局', archiveStatus: 'normal', sluiceType: '排水（涝）闸', scale: '小型', designFlow: 65, checkFlow: 80, gateCount: 3, singleGateClearWidth: 4.0, sillElevation: -0.3, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: buildGates('GATE-HHJ', 3, 4.0, -0.3, 4.5) }),
    common({ id: '14', code: 'ZA-YY-005', objectCode: 'SLU-YY-0005', name: '姚江大闸',     type: 'sluice', river: '姚江干流', manageUnit: '宁波市河道管理中心', archiveStatus: 'archived', referenced: true, location: '宁波市江北区姚江入口', sluiceType: '挡潮闸', scale: '大型', designFlow: 820, checkFlow: 960, gateCount: 36, singleGateClearWidth: 3.3,  sillElevation: -1.6, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: buildGates('GATE-YJ', 36, 3.3, -1.6, 5.5), hubName: '姚江大闸枢纽' }),
    common({ id: '15', code: 'ZA-YY-006', objectCode: 'SLU-YY-0006', name: '陶家路闸',     type: 'sluice', river: '姚江干流', manageUnit: '余姚市姚西北水闸管理所', archiveStatus: 'archived', referenced: true, location: '小曹娥镇陶家路江出海口', sluiceType: '挡潮闸', scale: '大型', designFlow: 320, checkFlow: 400, gateCount: 7,  singleGateClearWidth: 8.0,  sillElevation: -1.2, gateType: '平面钢闸门', hoistType: '液压启闭机',   gates: buildGates('GATE-TJL', 7, 8.0, -1.2, 6.0), hubName: '陶家路排涝枢纽' }),
    common({ id: '16', code: 'ZA-YY-007', objectCode: 'SLU-YY-0007', name: '临海浦闸',     type: 'sluice', river: '姚江干流', manageUnit: '余姚市姚西北水闸管理所', archiveStatus: 'archived', referenced: true, location: '黄家埠镇临海浦入海口（完好示意）', sluiceType: '挡潮闸', scale: '中型', designFlow: 240, checkFlow: 300, gateCount: 6,  singleGateClearWidth: 6.0,  sillElevation: -1.0, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: buildGates('GATE-LHP', 6, 6.0, -1.0, 5.5), hubName: '临海浦排涝枢纽' }),
    common({ id: '17', code: 'ZA-YY-008', objectCode: 'SLU-YY-0008', name: '后海舍节制闸', type: 'sluice', river: '姚江干流', manageUnit: '余姚市姚西北水闸管理所', archiveStatus: 'archived', referenced: true, location: '泗门镇北排二通道', sluiceType: '节制闸', scale: '中型', designFlow: 260, checkFlow: 320, gateCount: 7,  singleGateClearWidth: 8.0,  sillElevation: -0.9, gateType: '平面钢闸门', hoistType: '液压启闭机',   gates: buildGates('GATE-HHS', 7, 8.0, -0.9, 5.5) }),
    common({ id: '18', code: 'ZA-YY-009', objectCode: 'SLU-YY-0009', name: '侯青江节制闸', type: 'sluice', river: '后横江',   manageUnit: '余姚市河道管理中心', archiveStatus: 'archived', referenced: true, location: '城区侯青江汇入姚江口', sluiceType: '节制闸', scale: '中型', designFlow: 80,  checkFlow: 110, gateCount: 6,  singleGateClearWidth: 10.0, sillElevation: -0.8, gateType: '平面钢闸门', hoistType: '液压启闭机',   gates: buildGates('GATE-HQJ', 6, 10.0, -0.8, 5.0), hubName: '侯青江枢纽' }),
    common({ id: '19', code: 'ZA-YY-010', objectCode: 'SLU-YY-0010', name: '慈江大闸',     type: 'sluice', river: '慈江',     manageUnit: '余姚市慈江流域管理所', archiveStatus: 'archived', referenced: true, location: '丈亭镇慈江汇入姚江口', sluiceType: '节制闸', scale: '中型', designFlow: 134, checkFlow: 170, gateCount: 4,  singleGateClearWidth: 8.25, sillElevation: -1.1, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: buildGates('GATE-CJ', 4, 8.25, -1.1, 5.5), hubName: '慈江闸站枢纽' }),
    common({ id: '20', code: 'ZA-YY-011', objectCode: 'SLU-YY-0011', name: '斗门闸',       type: 'sluice', river: '姚江干流', manageUnit: '余姚市河道管理中心', archiveStatus: 'archived', referenced: true, location: '马渚镇姚江干流北侧', sluiceType: '节制闸', scale: '中型', designFlow: 150, checkFlow: 195, gateCount: 3,  singleGateClearWidth: 6.0,  sillElevation: -0.6, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: buildGates('GATE-DM', 3, 6.0, -0.6, 5.0) }),
    common({ id: '21', code: 'ZA-YY-012', objectCode: 'SLU-YY-0012', name: '上虞枢纽闸',   type: 'sluice', river: '姚江干流', manageUnit: '余姚上虞交界联调站', archiveStatus: 'archived', referenced: true, location: '梁湖西排通道枢纽（完好示意）', sluiceType: '节制闸', scale: '中型', designFlow: 220, checkFlow: 280, gateCount: 6,  singleGateClearWidth: 8.0,  sillElevation: -0.8, gateType: '平面钢闸门', hoistType: '液压启闭机',   gates: buildGates('GATE-SY', 6, 8.0, -0.8, 5.5), hubName: '梁湖西排枢纽' }),
    common({ id: '22', code: 'ZA-YY-013', objectCode: 'SLU-YY-0013', name: '通明闸',       type: 'sluice', river: '姚江干流', manageUnit: '余姚市河道管理中心', archiveStatus: 'archived', referenced: true, location: '姚江上游通明段（完好示意）', sluiceType: '节制闸', scale: '小型', designFlow: 95,  checkFlow: 120, gateCount: 4,  singleGateClearWidth: 5.0,  sillElevation: -0.5, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: buildGates('GATE-TM', 4, 5.0, -0.5, 4.5) }),
    // 泵站档案（保留既有记录并补全 6 座重点预报调度泵站，含启停控制水位阈值，统一「侯青江」）
    common({ id: '9',  code: 'BZ-YY-001', objectCode: 'PUMP-YY-0001', name: '梁辉泵站',   type: 'pump', river: '梁辉溪',     manageUnit: '余姚市防汛抗旱指挥部', archiveStatus: 'archived', referenced: true, purpose: '排涝', scale: '中型', designFlow: 15,  designHead: 5.2, unitCount: 4, installedPower: 3600,  startLevel: 2.15, stopLevel: 1.65, pumpType: '轴流泵', hubName: '梁辉排涝枢纽' }),
    common({ id: '10', code: 'BZ-YY-002', objectCode: 'PUMP-YY-0002', name: '牟山湖泵站', type: 'pump', river: '牟山北干河', manageUnit: '余姚市水利局',         archiveStatus: 'normal',   purpose: '灌溉', scale: '小型', designFlow: 8.5, designHead: 4.6, unitCount: 2, installedPower: 1600,  startLevel: 2.25, stopLevel: 1.70, pumpType: '轴流泵' }),
    common({ id: '23', code: 'BZ-YY-003', objectCode: 'PUMP-YY-0003', name: '陶家路泵站', type: 'pump', river: '姚江干流',   manageUnit: '余姚市姚西北水闸管理所', archiveStatus: 'archived', referenced: true, location: '小曹娥镇陶家路出海口', purpose: '排涝', scale: '大型', designFlow: 200, designHead: 4.2, unitCount: 5, installedPower: 16000, startLevel: 2.15, stopLevel: 1.60, pumpType: '竖井贯流泵', hubName: '陶家路排涝枢纽', longitude: '121.005605', latitude: '30.258426' }),
    common({ id: '24', code: 'BZ-YY-004', objectCode: 'PUMP-YY-0004', name: '泗门泵站',   type: 'pump', river: '姚江干流',   manageUnit: '余姚市姚西北水闸管理所', archiveStatus: 'archived', referenced: true, location: '泗门镇北排二通道',     purpose: '排涝', scale: '大型', designFlow: 100, designHead: 4.0, unitCount: 4, installedPower: 9600,  startLevel: 2.20, stopLevel: 1.60, pumpType: '竖井贯流泵', hubName: '泗门排涝枢纽',   longitude: '121.031300', latitude: '30.178000' }),
    common({ id: '25', code: 'BZ-YY-005', objectCode: 'PUMP-YY-0005', name: '乐安湖泵站', type: 'pump', river: '牟山北干河', manageUnit: '余姚市河道管理中心',     archiveStatus: 'archived', referenced: true, location: '朗霞街道乐安湖通道',   purpose: '排涝', scale: '大型', designFlow: 120, designHead: 4.5, unitCount: 6, installedPower: 17400, startLevel: 2.20, stopLevel: 1.65, pumpType: '竖井贯流泵', hubName: '乐安湖排涝枢纽', longitude: '121.032000', latitude: '30.042000' }),
    common({ id: '26', code: 'BZ-YY-006', objectCode: 'PUMP-YY-0006', name: '侯青江泵站', type: 'pump', river: '后横江',     manageUnit: '余姚市河道管理中心',     archiveStatus: 'archived', referenced: true, location: '城区侯青江排涝站',     purpose: '排涝', scale: '中型', designFlow: 80,  designHead: 4.4, unitCount: 4, installedPower: 4800,  startLevel: 2.10, stopLevel: 1.55, pumpType: '轴流泵',     hubName: '侯青江枢纽',     longitude: '121.170093', latitude: '30.046836' }),
    common({ id: '27', code: 'BZ-YY-007', objectCode: 'PUMP-YY-0007', name: '上虞枢纽泵', type: 'pump', river: '姚江干流',   manageUnit: '余姚上虞交界联调站',     archiveStatus: 'archived', referenced: true, location: '梁湖西排通道枢纽',     purpose: '排涝', scale: '大型', designFlow: 165, designHead: 4.8, unitCount: 6, installedPower: 13200, startLevel: 2.30, stopLevel: 1.70, pumpType: '轴流泵',     hubName: '梁湖西排枢纽',   longitude: '120.962000', latitude: '29.969000' }),
    common({ id: '28', code: 'BZ-YY-008', objectCode: 'PUMP-YY-0008', name: '慈江泵站',   type: 'pump', river: '慈江',       manageUnit: '余姚市慈江流域管理所',   archiveStatus: 'archived', referenced: true, location: '慈江闸站通道',         purpose: '排涝', scale: '大型', designFlow: 100, designHead: 4.1, unitCount: 4, installedPower: 9200,  startLevel: 2.00, stopLevel: 1.50, pumpType: '竖井贯流泵', hubName: '慈江闸站枢纽',   longitude: '121.366128', latitude: '29.991473' }),
    // 堤防档案（统一调整到 1985 国家高程基准，与 13 处控制断面特征参数表一致）
    common({ id: '11', code: 'DF-YY-001', objectCode: 'LEVEE-YY-0001', name: '姚江干流左岸堤防', type: 'levee', river: '姚江干流', manageUnit: '余姚市河道管理中心', archiveStatus: 'archived', referenced: true, leveeType: '河堤', level: '2级', planningStandard: '50年一遇', designFloodLevel: 3.40, protectedArea: 86.5, protectedPopulation: 21, statisticsDate: '2026-08-01', statisticsSource: '2026年防洪保护对象与控制断面台账(1985基准)', startStake: 'K0+000', endStake: 'K38+200', stakeSystem: '姚江左岸桩号', length: 38.2, crestElevation: 3.69, relationRole: '左岸；K0+000—K38+200（含河姆渡最低点 3.69m）', section: '余姚、丈亭、姚江大闸' }),
    common({ id: '29', code: 'DF-YY-003', objectCode: 'LEVEE-YY-0003', name: '姚江干流右岸堤防', type: 'levee', river: '姚江干流', manageUnit: '余姚市河道管理中心', archiveStatus: 'archived', referenced: true, leveeType: '河堤', level: '2级', planningStandard: '50年一遇', designFloodLevel: 3.40, protectedArea: 78.2, protectedPopulation: 18, statisticsDate: '2026-08-01', statisticsSource: '2026年防洪保护对象与控制断面台账(1985基准)', startStake: 'K0+000', endStake: 'K38+200', stakeSystem: '姚江右岸桩号', length: 38.2, crestElevation: 3.73, relationRole: '右岸；K0+000—K38+200（含丈亭低洼段 3.73m）', section: '菁江渡、余姚、蜀山、丈亭' }),
    common({ id: '12', code: 'DF-YY-002', objectCode: 'LEVEE-YY-0002', name: '慈江右岸堤防',     type: 'levee', basin: '甬江流域', river: '慈江', manageUnit: '余姚市慈江流域管理所', archiveStatus: 'archived', leveeType: '河堤', level: '3级', planningStandard: '20年一遇', designFloodLevel: 3.00, protectedArea: 32.8, protectedPopulation: 6, statisticsDate: '2026-08-01', statisticsSource: '慈江流域保护对象台账(1985基准)', startStake: 'CJ-K2+000', endStake: 'CJ-K14+300', stakeSystem: '慈江右岸桩号', length: 12.3, crestElevation: 3.73, relationRole: '右岸；CJ-K2+000—CJ-K14+300（1985基准）', section: '丈亭、东山河闸下' }),
  ]

  // 多对多「工程 ↔ 业务角色 ↔ 水雨情站点」统一口径注册表
  const MONITOR_ROLES = [
    { value: 'primary-station', label: '主站' },
    { value: 'reservoir-main', label: '水库主站（坝前水位）' },
    { value: 'reservoir-level', label: '坝前水位' },
    { value: 'reservoir-inflow', label: '入库流量站' },
    { value: 'reservoir-outflow', label: '出库流量站' },
    { value: 'upstream-level', label: '闸上/内河水位' },
    { value: 'downstream-level', label: '闸下/外江潮水位' },
    { value: 'sluice-flow', label: '过闸流量' },
    { value: 'intake-level', label: '站前/进水池水位' },
    { value: 'outlet-level', label: '出水池/外河水位' },
    { value: 'pump-flow', label: '抽排流量' },
    { value: 'levee-rep-level', label: '代表水位站' },
    { value: 'section-level', label: '沿线断面水位站' },
    { value: 'reference', label: '参考/备用测站' },
  ]
  // 方案 A：按工程类型固化核心判定角色槽位 + 可选扩展测站槽位
  // - 水库：库区面雨量统一由「预报计算参数 → 区域权重（库区）」维护，档案侧不设重复雨量槽位；提供可选「入库流量站」
  // - 水闸：闸下/外江潮水位同时兼容潮位站类别（allowTide: true）
  // - 泵站：抽排流量可选，未关联时按开机台数折算
  // - 堤防：「代表水位站」已下沉至堤防分段（堤段沿程资料）粒度维护，整堤仅维护沿线及参考测站
  const MONITOR_ROLE_SCHEMAS = {
    reservoir: {
      primaryRole: 'reservoir-main',
      coreSlots: [
        { role: 'reservoir-main', label: '水库主站（坝前水位）', required: true, pointType: 'level', isPrimary: true, placeholder: '必选，用于实时水位与超汛限/超设计判定' },
        { role: 'reservoir-outflow', label: '出库流量站', required: false, pointType: 'flow', placeholder: '可选，用于出库流量过程展示' },
        { role: 'reservoir-inflow', label: '入库流量站', required: false, pointType: 'flow', placeholder: '可选，无实测站时按库容变化反推入库' },
      ],
      extraSlots: [
        { role: 'reference', label: '参考 / 备用测站', multiple: true, placeholder: '可选，关联下游对照站或其他备用测站' },
      ],
    },
    sluice: {
      primaryRole: 'upstream-level',
      coreSlots: [
        { role: 'upstream-level', label: '闸上 / 内河水位', required: true, pointType: 'level', isPrimary: true, placeholder: '必选，用于闸上内河水位与水头差计算' },
        { role: 'downstream-level', label: '闸下 / 外江潮水位', required: false, pointType: 'level', allowTide: true, placeholder: '可选，支持水位站或外江潮位站' },
        { role: 'sluice-flow', label: '过闸流量', required: false, pointType: 'flow', placeholder: '可选，用于过闸流量监测' },
      ],
      extraSlots: [
        { role: 'reference', label: '参考 / 备用测站', multiple: true, placeholder: '可选，补充关联其他参考测站' },
      ],
    },
    pump: {
      primaryRole: 'intake-level',
      coreSlots: [
        { role: 'intake-level', label: '站前 / 进水池水位', required: true, pointType: 'level', isPrimary: true, placeholder: '必选，用于站前水位与启停阈值校核' },
        { role: 'outlet-level', label: '出水池 / 外河水位', required: false, pointType: 'level', allowTide: true, placeholder: '可选，用于出水池水位与实时扬程计算' },
        { role: 'pump-flow', label: '抽排流量', required: false, pointType: 'flow', placeholder: '可选；未关联时按开机台数折算' },
      ],
      extraSlots: [
        { role: 'reference', label: '参考 / 备用测站', multiple: true, placeholder: '可选，补充关联其他参考测站' },
      ],
    },
    levee: {
      primaryRole: '',
      coreSlots: [],
      extraSlots: [
        { role: 'section-level', label: '沿线断面水位站', multiple: true, pointType: 'level', preferSection: true, placeholder: '可选，关联整堤沿线监测断面测站' },
        { role: 'reference', label: '参考 / 备用测站', multiple: true, placeholder: '可选，补充关联其他参考测站' },
      ],
    },
  }
  // 堤防分段（堤段沿程资料）统一真源：代表水位站下沉至分段粒度，与一图总览 5 段 1:1 对齐
  const LEVEE_SEGMENTS_SEED = {
    '11': [
      {
        key: 'lv-1',
        segment: '姚江上游—余姚城区堤段',
        startStake: 'K0+000',
        endStake: 'K12+600',
        lengthKm: 12.6,
        protectedArea: 42.5,
        protectedPop: 14.2,
        indicator: '设计 / 实测(1985基准)',
        designCrest: 4.13,
        actualCrest: 4.11,
        floodLevel: 3.20,
        surveyDate: '2026-08-01',
        repStationCode: '70304400',
        sectionKeys: ['sec-yj-01', 'sec-yj-02', 'sec-yj-03', 'sec-yj-04'],
      },
      {
        key: 'lv-4',
        segment: '河姆渡—姚江大闸上游堤段',
        startStake: 'K27+600',
        endStake: 'K38+200',
        lengthKm: 10.6,
        protectedArea: 36.2,
        protectedPop: 8.1,
        indicator: '设计 / 实测(1985基准)',
        designCrest: 3.87,
        actualCrest: 3.69,
        floodLevel: 2.60,
        surveyDate: '2026-08-01',
        repStationCode: '70305000',
        sectionKeys: ['sec-yj-08', 'sec-yj-09', 'sec-yj-10'],
      },
    ],
    '29': [
      {
        key: 'lv-2',
        segment: '蜀山枢纽上下游堤段',
        startStake: 'K12+600',
        endStake: 'K19+400',
        lengthKm: 6.8,
        protectedArea: 28.4,
        protectedPop: 6.8,
        indicator: '设计 / 实测(1985基准)',
        designCrest: 4.13,
        actualCrest: 4.13,
        floodLevel: 2.60,
        surveyDate: '2026-08-01',
        repStationCode: '70304700',
        sectionKeys: ['sec-yj-05', 'sec-yj-06'],
      },
      {
        key: 'lv-3',
        segment: '丈亭镇沿江低洼堤段',
        startStake: 'K19+400',
        endStake: 'K27+600',
        lengthKm: 8.2,
        protectedArea: 31.6,
        protectedPop: 7.4,
        indicator: '设计 / 实测(1985基准)',
        designCrest: 3.78,
        actualCrest: 3.73,
        floodLevel: 2.50,
        surveyDate: '2026-08-01',
        repStationCode: '70311600',
        sectionKeys: ['sec-yj-07', 'sec-yj-08'],
      },
    ],
    '12': [
      {
        key: 'lv-5',
        segment: '姚江下游—北渡/慈江堤段',
        startStake: 'CJ-K2+000',
        endStake: 'CJ-K14+300',
        lengthKm: 12.3,
        protectedArea: 32.8,
        protectedPop: 6.0,
        indicator: '设计 / 实测(1985基准)',
        designCrest: 4.13,
        actualCrest: 4.13,
        floodLevel: 3.00,
        surveyDate: '2026-08-01',
        repStationCode: '70300800',
        sectionKeys: ['sec-yj-11', 'sec-yj-12', 'sec-yj-13'],
      },
    ],
  }
  const LEGACY_RESERVOIR_CODES = ['70205050', '70304820', '70304910']
  const MONITOR_BINDINGS_SEED = {
    '1':  [
      { code: '70305900', role: 'reservoir-main', isPrimary: true, note: '四明湖水库主站' },
      { code: '73300105', role: 'reservoir-outflow', isPrimary: false, note: '四明湖出库测流站' },
    ],
    '2':  [
      { code: '70309080', role: 'reservoir-main', isPrimary: true, note: '梁辉水库主站' },
      { code: '7030BG43', role: 'reservoir-outflow', isPrimary: false, note: '梁辉出库测流站' },
    ],
    '3':  [
      { code: '70311530', role: 'reservoir-main', isPrimary: true, note: '车厩水库主站' },
    ],
    '4':  [
      { code: '70311300', role: 'reservoir-main', isPrimary: true, note: '陆埠水库主站' },
      { code: '73300104', role: 'reservoir-outflow', isPrimary: false, note: '陆埠出库测流站' },
    ],
    '13': [
      { code: '70311550', role: 'reservoir-main', isPrimary: true, note: '双溪口水库主站' },
      { code: '7030BG05', role: 'reservoir-outflow', isPrimary: false, note: '双溪口出库测流站' },
    ],
    ...Object.fromEntries(EXTRA_RESERVOIRS_SPEC.map((spec, index) => [
      String(101 + index),
      [{ code: spec[0], role: 'reservoir-main', isPrimary: true, note: spec[1] + '水库主站' }],
    ])),
    '5':  [{ code: '70304700', role: 'upstream-level', isPrimary: true, note: '蜀山大闸上(DM-YJ-05)' }, { code: '70304701', role: 'downstream-level', note: '蜀山大闸下(DM-YJ-06)' }, { code: '7030BG30', role: 'sluice-flow', note: '蜀山闸下水位流量站' }],
    '6':  [{ code: '70311600', role: 'upstream-level', isPrimary: true, note: '丈亭闸上控制水位' }],
    '14': [{ code: '70305000', role: 'upstream-level', isPrimary: true, note: '姚江大闸上(内河控制)' }, { code: '70301200', role: 'downstream-level', note: '宁波三江口(外江潮位)' }],
    '15': [{ code: '7010BG03', role: 'upstream-level', isPrimary: true, note: '陶家路闸上(内河)' }, { code: '7010BG04', role: 'downstream-level', note: '陶家路闸下(杭州湾外潮)' }],
    '16': [{ code: '7010BG01', role: 'upstream-level', isPrimary: true, note: '临海浦闸上(内河)' }, { code: '7010BG02', role: 'downstream-level', note: '临海浦闸下(杭州湾外潮)' }],
    '17': [{ code: '7010BG05', role: 'upstream-level', isPrimary: true, note: '后海舍闸上' }, { code: '7010BG06', role: 'downstream-level', note: '后海舍闸下' }],
    '18': [{ code: '7030BG11', role: 'upstream-level', isPrimary: true, note: '侯青江闸上' }, { code: '7030BG12', role: 'downstream-level', note: '侯青江闸下' }],
    '19': [{ code: '7030BB01', role: 'upstream-level', isPrimary: true, note: '慈江大闸控制站' }],
    '20': [{ code: '7030BG09', role: 'upstream-level', isPrimary: true, note: '斗门闸上' }],
    '21': [{ code: '7030BG01', role: 'upstream-level', isPrimary: true, note: '梁湖/上虞枢纽上' }],
    '22': [{ code: '7030BG02', role: 'upstream-level', isPrimary: true, note: '通明闸上' }],
    '23': [{ code: '7010BG03', role: 'intake-level', isPrimary: true, note: '陶家路内河进水侧' }, { code: '7010BG04', role: 'outlet-level', note: '陶家路外海出水侧' }],
    '24': [{ code: '7010BG05', role: 'intake-level', isPrimary: true, note: '北排二通道进水侧' }, { code: '7010BG03', role: 'outlet-level', note: '陶家路外排通道' }],
    '25': [{ code: '7030BG09', role: 'intake-level', isPrimary: true, note: '乐安湖/西分通道进水侧' }],
    '26': [{ code: '7030BG11', role: 'intake-level', isPrimary: true, note: '侯青江内河进水侧' }, { code: '70304400', role: 'outlet-level', note: '余姚站姚江干流侧' }],
    '27': [{ code: '7030BG01', role: 'intake-level', isPrimary: true, note: '上虞西排进水侧' }],
    '28': [{ code: '7030BG12', role: 'intake-level', isPrimary: true, note: '慈江内河进水侧' }, { code: '7031BG92', role: 'outlet-level', note: '河姆渡外河出口' }],
    '11': [
      { code: '7030BG08', role: 'section-level', note: '永思桥（典型断面01）' },
      { code: '70304100', role: 'section-level', note: '开丰桥（典型断面03）' },
      { code: '70304400', role: 'section-level', note: '余姚（典型断面04）' },
      { code: '70304700', role: 'section-level', note: '蜀山大闸上（典型断面05）' },
      { code: '70311600', role: 'section-level', note: '丈亭（典型断面07）' },
      { code: '7031BG92', role: 'section-level', note: '河姆渡（典型断面08）' },
      { code: '70305000', role: 'section-level', note: '姚江大闸上（典型断面10）' },
    ],
    '29': [
      { code: '7031BG76', role: 'section-level', note: '菁江渡（典型断面02）' },
      { code: '70304400', role: 'section-level', note: '余姚（典型断面04）' },
      { code: '70304700', role: 'section-level', note: '蜀山大闸上（典型断面05）' },
      { code: '70311600', role: 'section-level', note: '丈亭（典型断面07）' },
    ],
    '12': [
      { code: '70300800', role: 'section-level', note: '北渡（典型断面12）' },
      { code: '70311600', role: 'section-level', note: '丈亭（典型断面07）' },
      { code: '73300115', role: 'section-level', note: '东山河闸下（典型断面09）' },
    ],
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value))
  }

  function currentType() {
    const type = new URLSearchParams(window.location.search).get('type')
    return typeConfig[type] ? type : 'reservoir'
  }

  // 按工程档案的河流字段重建空间关联：统一挂甬江/姚江，河流匹配时关联其全部河段。
  function ensureSpatialAssociations(records) {
    if (spatialReassociationChecked) return
    spatialReassociationChecked = true
    const spatial = window.SpatialArchive
    if (!spatial || !spatial.data) return
    try {
      if (window.localStorage.getItem(SPATIAL_REASSOCIATION_KEY) === '1') return
    } catch (error) {
      /* 存储不可用时仍允许本次页面内重建 */
    }
    const rivers = spatial.data.rivers || []
    const reaches = spatial.data.reaches || []
    const riverByName = {}
    rivers.forEach((river) => { riverByName[river.name] = river })
    const spatialByKey = spatial.data.engineeringSpatial || {}
    records.forEach((record) => {
      const id = String(record.id)
      const previous = spatialByKey[id] || {}
      const river = riverByName[record.river]
      const reachKeys = river
        ? reaches.filter((reach) => reach.riverKey === river.key).map((reach) => reach.key)
        : []
      const zoneKeys = []
      reachKeys.forEach((key) => {
        const reach = spatial.byKey(reaches, key)
        if (reach && reach.zoneKey && zoneKeys.indexOf(reach.zoneKey) < 0) zoneKeys.push(reach.zoneKey)
      })
      spatialByKey[id] = {
        id,
        name: record.name,
        type: record.type,
        townshipKey: previous.townshipKey || record.townshipKey || '',
        adminRegionKey: previous.adminRegionKey || record.adminRegionKey || '',
        basinKey: 'basin-yj',
        subBasinKey: 'sub-yao',
        riverZoneKey: zoneKeys.length === 1 ? zoneKeys[0] : '',
        reachLinks: reachKeys.map((key) => ({ reachKey: key, role: '工程所在河段', source: '工程档案' })),
      }
    })
    spatial.data.engineeringSpatial = spatialByKey
    spatial.persistRecords()
    try {
      window.localStorage.setItem(SPATIAL_REASSOCIATION_KEY, '1')
    } catch (error) {
      /* 存储不可用时忽略 */
    }
  }

  function load() {
    let records = clone(SEED)
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY))
      if (Array.isArray(saved) && saved.length) records = saved
    } catch (error) {
      // file:// 下存储不可用时继续使用本次页面内存数据。
    }
    // 流域层级调整后，原姚江/慈江流域统一归到甬江流域；仅整理工程档案的所属流域文本字段。
    const basinAlias = { '姚江流域': '甬江流域', '慈江流域': '甬江流域' }
    // 若本地已缓存旧版工程档案，补充新增的水库种子记录（不覆盖已存在记录）
    SEED.forEach((seedItem) => {
      if (seedItem && seedItem.type === 'reservoir') {
        const exists = records.some((r) => r && (String(r.id) === String(seedItem.id) || r.code === seedItem.code || r.name === seedItem.name))
        if (!exists) records.push(clone(seedItem))
      }
    })
    records.forEach((record) => {
      if (record && basinAlias[record.basin]) record.basin = basinAlias[record.basin]
      // 补齐已缓存泵站的启停控制水位默认阈值（不覆盖用户手工维护值）
      if (record && record.type === 'pump') {
        const seedHit = SEED.find((s) => s.type === 'pump' && (String(s.id) === String(record.id) || s.name === record.name))
        if (seedHit) {
          if (record.startLevel === undefined || record.startLevel === null || record.startLevel === '') record.startLevel = seedHit.startLevel
          if (record.stopLevel === undefined || record.stopLevel === null || record.stopLevel === '') record.stopLevel = seedHit.stopLevel
        }
      }
    })
    const incoming = window.WaterAssetImport
    if (incoming && Array.isArray(incoming.pumps)) {
      incoming.pumps.forEach((pump) => {
        const index = records.findIndex((item) => item.type === 'pump' && (item.code === pump.code || item.name === pump.name))
        if (index < 0) records.push(Object.assign({}, pump, { sourceImportRevision: incoming.revision }))
        else if (records[index].sourceImportRevision !== incoming.revision) {
          // 仅补充经纬度与导入来源，不覆盖已建档泵站的机组/流量参数与名称
          records[index] = Object.assign({}, records[index], {
            longitude: pump.longitude || records[index].longitude,
            latitude: pump.latitude || records[index].latitude,
            sourceFile: pump.sourceFile || records[index].sourceFile,
            sourceRow: pump.sourceRow || records[index].sourceRow,
            sourceImportRevision: incoming.revision,
          })
        }
      })
    }
    ensureSpatialAssociations(records)
    return records
  }

  function isEnabled(record) {
    return !record || record.enabled !== false
  }

  function loadActive() {
    return load().filter(isEnabled)
  }

  function save(records) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
    } catch (error) {
      // 原型在禁用本地存储时仍保留当前页面内的编辑结果。
    }
  }

  function emptyRecord(type) {
    const config = typeConfig[type]
    const record = common({
      id: '',
      code: '',
      name: '',
      type,
      river: '',
      manageUnit: '',
    })
    config.editorFields.forEach((field) => {
      record[field.key] = field.kind === 'number' ? null : ''
    })
    if (type === 'sluice') record.gates = []
    if (type === 'reservoir') {
      record.damStructures = []
      record.dischargeStructures = []
    }
    return record
  }

  function fieldOptions(field) {
    return (field.options || []).map((value) => ({ label: value, value }))
  }

  function display(record, field) {
    if (field.key === 'gateDetailStatus') {
      const complete = Number(record.gateCount) === (record.gates || []).length
      return complete ? '完整' : '不完整'
    }
    const value = record[field.key]
    if (value === null || value === undefined || value === '') return '—'
    return String(value) + (field.unit ? ' ' + field.unit : '')
  }

  function listUrl(type, editId, editTab, detailTab) {
    return './engineering-list.html?type=' + type
      + (editId ? '&edit=' + encodeURIComponent(editId) : '')
      + (editTab ? '&tab=' + encodeURIComponent(editTab) : '')
      + (detailTab ? '&only=1&back=' + encodeURIComponent(detailTab) : '')
  }

  function detailUrl(type, id) {
    return './engineering-detail.html?type=' + type + '&id=' + encodeURIComponent(id)
  }

  // 一大三中四库特征曲线为示意数据：水位口径与档案特征水位一致（汛限 / 防洪高为业务给定），库容与泄量按特征值分段线性构造，待业务以实测曲线替换。
  const CURVE_SEED = [
    {
      id: 'CUR-001', engineeringId: '1', type: 'level-capacity',
      name: '四明湖水库水位—库容曲线', fileName: '四明湖水库水位库容曲线.csv',
      source: '按档案特征水位与库容构造（示意）', uploader: '张工', uploadTime: '2026-10-22 09:30',
      points: [[11.5, 1200], [12, 1994.98], [12.5, 2789.96], [13, 3584.94], [13.5, 4379.92], [14, 5174.9], [14.5, 5969.87], [15, 6764.85], [15.28, 7210.04], [15.5, 7559.83], [16, 8354.81], [16.28, 8800], [16.5, 9077.57], [17, 9708.41], [17.28, 10061.68], [17.5, 10339.25], [17.88, 10818.69], [18, 10970.09], [18.42, 11500]],
    },
    {
      id: 'CUR-002', engineeringId: '1', type: 'discharge',
      name: '四明湖水库泄流能力曲线', fileName: '四明湖水库泄流能力曲线.xlsx',
      source: '泄流能力率定成果', uploader: '张工', uploadTime: '2026-10-22 09:35',
      points: [[15.28, 0], [16.28, 0], [16.78, 122], [17.28, 243], [17.88, 389], [18.42, 520]],
    },
    {
      id: 'CUR-101', engineeringId: '2', type: 'level-capacity',
      name: '梁辉水库水位—库容曲线', fileName: '梁辉水库水位库容曲线.csv',
      source: '按档案特征水位与库容构造（示意）', uploader: '李工', uploadTime: '2026-10-22 10:05',
      points: [[36.2, 400], [36.5, 486.67], [37, 631.11], [37.5, 775.56], [38, 920], [38.5, 1064.44], [39, 1208.89], [39.5, 1353.33], [40, 1497.78], [40.5, 1642.22], [41, 1786.67], [41.5, 1931.11], [42, 2075.56], [42.5, 2220], [43, 2364.44], [43.5, 2508.89], [44, 2653.33], [44.5, 2797.78], [45, 2942.22], [45.2, 3000], [45.5, 3126.32], [46, 3336.84], [46.5, 3547.37], [46.68, 3623.16], [47, 3757.89], [47.08, 3791.58], [47.5, 3968.42], [48, 4178.95], [48.05, 4200]],
    },
    {
      id: 'CUR-102', engineeringId: '2', type: 'discharge',
      name: '梁辉水库泄流能力曲线', fileName: '梁辉水库泄流能力曲线.csv',
      source: '泄流能力率定成果', uploader: '李工', uploadTime: '2026-10-22 10:12',
      points: [[41.5, 0], [45.2, 0], [46.68, 109], [47.08, 139], [48.05, 210]],
    },
    {
      id: 'CUR-401', engineeringId: '4', type: 'level-capacity',
      name: '陆埠水库水位—库容曲线', fileName: '陆埠水库水位库容曲线.csv',
      source: '按档案特征水位与库容构造（示意）', uploader: '周工', uploadTime: '2026-10-23 14:40',
      points: [[42.3, 60], [42.5, 80.41], [43, 131.43], [43.5, 182.45], [44, 233.47], [44.5, 284.49], [45, 335.51], [45.5, 386.53], [46, 437.55], [46.19, 456.94], [46.5, 488.57], [47, 539.59], [47.2, 560], [47.5, 597.89], [48, 661.05], [48.19, 685.05], [48.5, 724.21], [48.59, 735.58], [49, 787.37], [49.1, 800]],
    },
    {
      id: 'CUR-402', engineeringId: '4', type: 'discharge',
      name: '陆埠水库泄流能力曲线', fileName: '陆埠水库泄流能力曲线.csv',
      source: '泄流能力率定成果', uploader: '周工', uploadTime: '2026-10-23 14:46',
      points: [[46.19, 0], [47.2, 0], [48.19, 63], [48.59, 88], [49.1, 120]],
    },
    {
      id: 'CUR-1301', engineeringId: '13', type: 'level-capacity',
      name: '双溪口水库水位—库容曲线', fileName: '双溪口水库水位库容曲线.csv',
      source: '按档案特征水位与库容构造（示意）', uploader: '陈工', uploadTime: '2026-10-24 09:20',
      points: [[54.6, 320], [55, 410.48], [55.5, 523.57], [56, 636.67], [56.5, 749.76], [57, 862.86], [57.5, 975.95], [58, 1089.05], [58.5, 1202.14], [59, 1315.24], [59.5, 1428.33], [60, 1541.43], [60.1, 1564.05], [60.5, 1654.52], [61, 1767.62], [61.5, 1880.71], [62, 1993.81], [62.5, 2106.9], [63, 2220], [63.5, 2311.59], [64, 2403.18], [64.5, 2494.77], [65, 2586.36], [65.5, 2677.94], [66, 2769.53], [66.5, 2861.12], [67, 2952.71], [67.2, 2989.35], [67.5, 3044.3], [67.6, 3062.62], [68, 3135.89], [68.35, 3200]],
    },
    {
      id: 'CUR-1302', engineeringId: '13', type: 'discharge',
      name: '双溪口水库泄流能力曲线', fileName: '双溪口水库泄流能力曲线.csv',
      source: '泄流能力率定成果', uploader: '陈工', uploadTime: '2026-10-24 09:26',
      points: [[60.1, 0], [63, 0], [67.2, 188], [67.6, 206], [68.35, 240]],
    },
    {
      id: 'CUR-003', engineeringId: '5', type: 'discharge',
      name: '蜀山大闸泄流能力曲线', fileName: '蜀山大闸泄流能力曲线.csv',
      source: '泄流能力率定成果', uploader: '赵工', uploadTime: '2026-05-06 11:42',
      points: [[1.5, 40], [1.8, 72], [2.1, 116], [2.4, 158], [2.7, 198], [3.0, 248]],
    },
    {
      id: 'CUR-004', engineeringId: '9', type: 'flow-head',
      name: '梁辉泵站流量—扬程曲线', fileName: '梁辉泵站流量扬程曲线.csv',
      source: '泵站特性曲线复核成果', uploader: '陈工', uploadTime: '2026-06-18 14:20',
      points: [[0, 6.8], [5, 6.3], [10, 5.7], [15, 5.2], [20, 4.4], [25, 3.3]],
    },
  ]

  // 按工程读取曲线：已有本地保存的曲线优先，其次种子数据。供档案详情页与统计分析页签共用。
  function curvesOf(engineeringId) {
    const fallback = CURVE_SEED.filter((item) => item.engineeringId === String(engineeringId))
    return window.MonitoringPrepStore ? window.MonitoringPrepStore.loadCurves(engineeringId, fallback) : fallback.map((item) => ({ ...item }))
  }

  // 按库名取水位—库容曲线点列 [[水位, 库容万m³], ...]；无档案或无曲线返回 null。
  function capacityCurve(name) {
    const record = load().find((item) => item.type === 'reservoir' && item.name === name)
    if (!record) return null
    const curve = curvesOf(record.id).find((item) => item.type === 'level-capacity')
    return curve && Array.isArray(curve.points) && curve.points.length ? curve.points : null
  }

  // 控运时期名称固定枚举：档案页不可改名；预报按起报时间匹配；校核取关联控运时期水位。
  // 五个时期首尾相接、互不重叠，覆盖全年：汛期三段 + 汛后蓄水期 + 枯水供水期。
  const WATER_PLAN_STORAGE_KEY = 'yy.engineering.waterPlans.v1'
  const OPERATION_CONDITIONS = [
    { key: 'pre-flood', name: '前汛期（汛限水位）', start: '04-15', end: '06-14', source: '调度规程', levelFrom: 'floodLimit', offset: 0.3 },
    { key: 'main-flood', name: '主汛期（汛限水位）', start: '06-15', end: '09-14', source: '调度规程', levelFrom: 'floodLimit', offset: 0 },
    { key: 'post-flood', name: '后汛期（汛限水位）', start: '09-15', end: '10-15', source: '调度规程', levelFrom: 'floodLimit', offset: 0.6 },
    { key: 'storage', name: '汛后蓄水期（正常蓄水位）', start: '10-16', end: '11-30', source: '设计参数', levelFrom: 'normalPool', offset: 0 },
    { key: 'dry', name: '枯水供水期', start: '12-01', end: '次年 04-14', source: '调度规程', levelFrom: 'dry', offset: 0 },
  ]
  // 旧版重叠划分（非汛期 10-16~03-31 与枯水期 11-01~03-31 交叠、04-01~04-14 无覆盖）迁移到新划分。
  const LEGACY_CONDITIONS = {
    '非汛期 / 蓄水期': { key: 'storage', start: '10-16', end: '次年 03-31' },
    '枯水期 / 供水期': { key: 'dry', start: '11-01', end: '03-31' },
  }
  function migrateLegacyPlan(item) {
    const legacy = item && LEGACY_CONDITIONS[item.condition]
    if (!legacy) return item
    const recipe = OPERATION_CONDITIONS.find((entry) => entry.key === legacy.key)
    const keepRange = item.start !== legacy.start || item.end !== legacy.end
    return {
      ...item,
      conditionKey: recipe.key,
      condition: recipe.name,
      start: keepRange ? item.start : recipe.start,
      end: keepRange ? item.end : recipe.end,
    }
  }
  const MEMBER_ARCHIVE_IDS = {
    R1: '1', R2: '2', R3: '4', 'sample-SXK': '13',
    smh: '1', lh: '2', lb: '4', sxk: '13',
  }
  const DEFAULT_PLAN_YEAR = 2026

  function conditionOrderOf(item) {
    if (!item) return 99
    const idx = OPERATION_CONDITIONS.findIndex((c) => c.key === item.conditionKey || c.name === item.condition)
    return idx >= 0 ? idx : (Number.isFinite(Number(item.order)) ? Number(item.order) : 99)
  }

  function resolveReservoirArchiveId(memberKeyOrId) {
    if (!memberKeyOrId) return ''
    if (MEMBER_ARCHIVE_IDS[memberKeyOrId]) return MEMBER_ARCHIVE_IDS[memberKeyOrId]
    const raw = String(memberKeyOrId)
    const rec = load().find((item) => item.type === 'reservoir' && (String(item.id) === raw || item.name === raw))
    return rec ? String(rec.id) : raw
  }

  function toMonthDay(text) {
    const match = String(text || '').match(/(\d{1,2})-(\d{1,2})/)
    return match ? Number(match[1]) * 100 + Number(match[2]) : null
  }

  function seasonSpan(startText, endText) {
    const start = toMonthDay(startText)
    const end = toMonthDay(endText)
    if (start == null || end == null) return 9999
    return start <= end ? end - start : (1231 - start) + (end - 101)
  }

  function inSeasonRange(monthDay, startText, endText) {
    const start = toMonthDay(startText)
    const end = toMonthDay(endText)
    if (monthDay == null || start == null || end == null) return false
    return start <= end ? monthDay >= start && monthDay <= end : monthDay >= start || monthDay <= end
  }

  function parseLimitOffset(text) {
    const value = Number(String(text || '').replace(/^\+/, ''))
    return Number.isFinite(value) ? value : 0
  }

  function roundLevel(value) {
    return Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) / 100 : null
  }

  function seedLevelFor(record, recipe) {
    const flood = Number(record && record.floodLimitLevel)
    const normal = Number(record && record.normalPoolLevel)
    const dead = Number(record && record.deadWaterLevel)
    if (recipe.levelFrom === 'floodLimit' && Number.isFinite(flood)) return roundLevel(flood + recipe.offset)
    if (recipe.levelFrom === 'normalPool' && Number.isFinite(normal)) return roundLevel(normal + recipe.offset)
    if (recipe.levelFrom === 'dry') {
      if (Number.isFinite(flood)) return roundLevel(flood - 1.28)
      if (Number.isFinite(dead) && Number.isFinite(normal)) return roundLevel(dead + (normal - dead) * 0.4)
    }
    return null
  }

  function readStoredWaterPlans() {
    try {
      return JSON.parse(window.localStorage.getItem(WATER_PLAN_STORAGE_KEY) || '{}') || {}
    } catch (error) {
      return {}
    }
  }

  function writeStoredWaterPlans(all) {
    try {
      window.localStorage.setItem(WATER_PLAN_STORAGE_KEY, JSON.stringify(all || {}))
    } catch (error) {
      // 存储不可用时仅保留内存结果。
    }
  }

  const WATER_PLAN_ATTACH_KEY = 'yy.engineering.waterPlanAttachments.v1'

  function readStoredPlanAttachments() {
    try {
      const raw = window.localStorage.getItem(WATER_PLAN_ATTACH_KEY)
      const parsed = raw ? JSON.parse(raw) : null
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch (error) {
      return {}
    }
  }

  function writeStoredPlanAttachments(all) {
    try {
      window.localStorage.setItem(WATER_PLAN_ATTACH_KEY, JSON.stringify(all || {}))
    } catch (error) {
      // 存储不可用时仅保留内存结果。
    }
  }

  function planYearAttachmentsOf(engineeringId) {
    const id = resolveReservoirArchiveId(engineeringId)
    if (!id) return {}
    const map = readStoredPlanAttachments()[id]
    return map && typeof map === 'object' ? clone(map) : {}
  }

  function savePlanYearAttachment(engineeringId, year, attachment) {
    const id = resolveReservoirArchiveId(engineeringId)
    const yr = Number(year)
    if (!id || !Number.isFinite(yr) || !attachment || !attachment.fileName) return null
    const all = readStoredPlanAttachments()
    if (!all[id] || typeof all[id] !== 'object') all[id] = {}
    const saved = {
      year: yr,
      fileName: String(attachment.fileName),
      fileSize: String(attachment.fileSize || ''),
      dataUrl: String(attachment.dataUrl || ''),
      uploadedAt: String(attachment.uploadedAt || ''),
    }
    all[id][String(yr)] = saved
    writeStoredPlanAttachments(all)
    return clone(saved)
  }

  function removePlanYearAttachment(engineeringId, year) {
    const id = resolveReservoirArchiveId(engineeringId)
    const yr = Number(year)
    if (!id || !Number.isFinite(yr)) return
    const all = readStoredPlanAttachments()
    if (all[id] && typeof all[id] === 'object') {
      delete all[id][String(yr)]
      writeStoredPlanAttachments(all)
    }
  }

  function seedWaterLevelPlans(record) {
    return OPERATION_CONDITIONS.map((item, index) => ({
      key: 'water-' + DEFAULT_PLAN_YEAR + '-' + item.key,
      year: DEFAULT_PLAN_YEAR,
      conditionKey: item.key,
      condition: item.name,
      level: seedLevelFor(record, item),
      upLimit: '+0.10',
      downLimit: '-0.10',
      start: item.start,
      end: item.end,
      source: item.source,
      order: index,
    }))
  }

  // 按工程读取控运计划：本地编辑优先，否则按固定控运时期 + 档案特征水位生成；按年份降序、时期顺序排列。
  function waterLevelPlansOf(engineeringId) {
    const id = resolveReservoirArchiveId(engineeringId)
    const stored = readStoredWaterPlans()[id]
    let list
    if (Array.isArray(stored) && stored.length) {
      list = stored.map((item, index) => {
        const migrated = migrateLegacyPlan(item)
        return {
          ...migrated,
          year: Number(migrated.year) || DEFAULT_PLAN_YEAR,
          key: migrated.key || ('water-' + (Number(migrated.year) || DEFAULT_PLAN_YEAR) + '-' + index),
          order: conditionOrderOf(migrated),
        }
      })
    } else {
      const record = load().find((item) => item.type === 'reservoir' && String(item.id) === id) || {}
      list = seedWaterLevelPlans(record)
    }
    list.sort((a, b) => (Number(b.year) - Number(a.year)) || (conditionOrderOf(a) - conditionOrderOf(b)))
    return list
  }

  function saveWaterLevelPlans(engineeringId, plans) {
    const id = resolveReservoirArchiveId(engineeringId)
    if (!id) return
    const all = readStoredWaterPlans()
    all[id] = (plans || []).map((item, index) => ({
      key: item.key || ('water-' + (Number(item.year) || DEFAULT_PLAN_YEAR) + '-' + index),
      year: Number(item.year) || DEFAULT_PLAN_YEAR,
      conditionKey: item.conditionKey || '',
      condition: item.condition,
      level: item.level,
      upLimit: item.upLimit,
      downLimit: item.downLimit,
      start: item.start,
      end: item.end,
      source: item.source,
      order: conditionOrderOf(item),
    }))
    writeStoredWaterPlans(all)
  }

  // 按起报时间匹配控运时期：优先取最近年份的控运要求；同一年份若有交叠，取适用时段更短的一条。
  function matchConditionByTime(datetime, plans) {
    const list = Array.isArray(plans) && plans.length ? plans : OPERATION_CONDITIONS.map((item) => ({
      year: DEFAULT_PLAN_YEAR,
      conditionKey: item.key,
      condition: item.name,
      start: item.start,
      end: item.end,
    }))
    const date = new Date(String(datetime || '').replace(' ', 'T') + '+08:00')
    if (!Number.isFinite(date.getTime())) return null
    const monthDay = (date.getMonth() + 1) * 100 + date.getDate()
    const hits = list.filter((item) => inSeasonRange(monthDay, item.start, item.end))
    if (!hits.length) return null
    hits.sort((a, b) => {
      const yearDiff = (Number(b.year) || 0) - (Number(a.year) || 0)
      if (yearDiff !== 0) return yearDiff
      return seasonSpan(a.start, a.end) - seasonSpan(b.start, b.end)
    })
    return hits[0]
  }

  function matchConditionNameByTime(datetime) {
    const hit = matchConditionByTime(datetime)
    return hit ? (hit.condition || hit.name || '') : ''
  }

  // 取工程档案中最近年份的全部控运计划（含年份与该年度分时期明细）。
  function latestWaterPlansOf(memberKeyOrId) {
    const archiveId = resolveReservoirArchiveId(memberKeyOrId)
    const plans = archiveId ? waterLevelPlansOf(archiveId) : []
    if (!plans.length) return { archiveId, year: DEFAULT_PLAN_YEAR, plans: [], allPlans: [] }
    const maxYear = plans.reduce((max, item) => Math.max(max, Number(item.year) || DEFAULT_PLAN_YEAR), 0) || DEFAULT_PLAN_YEAR
    const latest = plans
      .filter((item) => (Number(item.year) || DEFAULT_PLAN_YEAR) === maxYear)
      .sort((a, b) => conditionOrderOf(a) - conditionOrderOf(b))
    return { archiveId, year: maxYear, plans: latest, allPlans: plans }
  }

  // 按成员键 / 档案 id / 库名取关联控运时期，优先取最近年份，供控运-规程校核与成果诊断使用。
  function resolveWaterPlan(memberKeyOrId, datetime) {
    const archiveId = resolveReservoirArchiveId(memberKeyOrId)
    let plans = archiveId ? waterLevelPlansOf(archiveId) : []
    if (!plans.length) {
      plans = OPERATION_CONDITIONS.map((item) => ({
        year: DEFAULT_PLAN_YEAR,
        conditionKey: item.key,
        condition: item.name,
        start: item.start,
        end: item.end,
        level: null,
        upLimit: '+0.10',
        downLimit: '-0.10',
      }))
    }
    const matched = matchConditionByTime(datetime, plans)
    if (!matched) return null
    const high = roundLevel(Number(matched.level) + parseLimitOffset(matched.upLimit))
    const low = roundLevel(Number(matched.level) + parseLimitOffset(matched.downLimit))
    return {
      ...matched,
      year: Number(matched.year) || DEFAULT_PLAN_YEAR,
      archiveId,
      high: Number.isFinite(high) ? high : null,
      low: Number.isFinite(low) ? low : null,
      controlLevel: roundLevel(matched.level),
    }
  }

  function monitorRoleLabel(role) {
    const hit = MONITOR_ROLES.find((item) => item.value === role)
    return hit ? hit.label : (role || '参考/备用测站')
  }

  function monitorRoleSchemaOf(type) {
    return clone(MONITOR_ROLE_SCHEMAS[type] || MONITOR_ROLE_SCHEMAS.reservoir)
  }

  function resolveRecordType(recordOrId) {
    if (recordOrId && typeof recordOrId === 'object' && recordOrId.type) return recordOrId.type
    const id = String(recordOrId || '')
    if (!id) return ''
    const hit = load().find((r) => String(r.id) === id)
    return hit ? hit.type : ''
  }

  function normalizeMonitorBindings(recordOrId, list) {
    const recType = resolveRecordType(recordOrId)
    const schema = MONITOR_ROLE_SCHEMAS[recType]
    const primaryRole = (schema && schema.primaryRole) || ''
    const coreRoleSet = new Set(((schema && schema.coreSlots) || []).map((s) => s.role))
    const usedCoreRoles = new Set()
    const seenRoleCode = new Set()
    const out = []
    ;(Array.isArray(list) ? list : []).forEach((b) => {
      if (!b || !b.code) return
      const code = String(b.code)
      let role = b.role || 'reference'
      if (role === 'primary-station') role = primaryRole || 'reference'
      if (recType === 'reservoir' && role === 'reservoir-level') role = 'reservoir-main'
      if (recType === 'reservoir' && role === 'reservoir-rain') role = 'reference'
      if (recType === 'levee' && role === 'levee-rep-level') role = 'section-level'
      // 固定核心角色槽位仅允许绑定 1 个测站，历史脏数据中重复的同角色记录自动去重/降级
      if (coreRoleSet.has(role)) {
        if (usedCoreRoles.has(role)) {
          if (out.some((x) => x.code === code)) return
          role = 'reference'
        } else {
          usedCoreRoles.add(role)
        }
      }
      const sig = `${role}:${code}`
      if (seenRoleCode.has(sig)) return
      seenRoleCode.add(sig)
      out.push({
        ...b,
        code,
        role,
        isPrimary: Boolean(primaryRole) && (b.isPrimary === true || role === primaryRole),
        note: b.note || '',
      })
    })
    return out
  }

  function segmentsOf(recordOrId) {
    const id = typeof recordOrId === 'object' && recordOrId ? String(recordOrId.id || '') : String(recordOrId || '')
    const seed = clone(LEVEE_SEGMENTS_SEED[id] || [])
    if (!id) return seed
    try {
      const all = JSON.parse(window.localStorage.getItem('yy.engineering.archiveExtra.v1') || '{}') || {}
      const saved = all[id] && Array.isArray(all[id].segments) ? all[id].segments : null
      if (saved && saved.length) {
        // 兼容旧缓存（若旧段数据未配置 repStationCode，则自动回落至带代表水位站的种子结构）
        if (saved.every((s) => s && s.repStationCode)) return clone(saved)
        if (!seed.length) return clone(saved)
      }
    } catch (_) { /* ignore */ }
    return seed
  }

  function hasCustomMonitorBindings(recordOrId) {
    const id = typeof recordOrId === 'object' && recordOrId ? String(recordOrId.id || '') : String(recordOrId || '')
    if (!id) return false
    try {
      const all = JSON.parse(window.localStorage.getItem('yy.engineering.archiveExtra.v1') || '{}') || {}
      const extra = all[id] && all[id].monitor
      return Boolean(extra && Array.isArray(extra.stationBindings) && extra.stationBindings.length)
    } catch (_) {
      return false
    }
  }

  function isStaleReservoirCache(id, list) {
    if (!['1', '2', '4', '13'].includes(String(id)) || !Array.isArray(list) || !list.length) return false
    const codes = list.map((b) => String(typeof b === 'string' ? b : (b && b.code) || ''))
    if (codes.some((c) => LEGACY_RESERVOIR_CODES.includes(c))) return true
    if (String(id) === '2' && codes.length === 1 && codes[0] === '70205170') return true
    return false
  }

  function monitorBindingsOf(recordOrId) {
    const id = typeof recordOrId === 'object' && recordOrId ? String(recordOrId.id || '') : String(recordOrId || '')
    if (!id) return []
    try {
      const all = JSON.parse(window.localStorage.getItem('yy.engineering.archiveExtra.v1') || '{}') || {}
      const extra = all[id] && all[id].monitor
      if (extra) {
        if (Array.isArray(extra.stationBindings)) {
          if (!isStaleReservoirCache(id, extra.stationBindings)) return normalizeMonitorBindings(recordOrId, clone(extra.stationBindings))
        } else if (Array.isArray(extra.stationCodes) && extra.stationCodes.length) {
          if (!isStaleReservoirCache(id, extra.stationCodes)) {
            const seedList = MONITOR_BINDINGS_SEED[id] || []
            const mapped = extra.stationCodes.map((code) => {
              const hit = seedList.find((x) => x.code === code)
              return hit ? clone(hit) : { code, role: 'reference', isPrimary: false, note: '' }
            })
            return normalizeMonitorBindings(recordOrId, mapped)
          }
        }
      }
    } catch (_) { /* ignore */ }
    return normalizeMonitorBindings(recordOrId, clone(MONITOR_BINDINGS_SEED[id] || []))
  }

  function stationBindingByRole(recordOrId, role) {
    if (!role) return null
    const list = monitorBindingsOf(recordOrId)
    return list.find((b) => b && b.role === role) || null
  }

  function stationBindingsByRole(recordOrId, role) {
    if (!role) return []
    const list = monitorBindingsOf(recordOrId)
    return list.filter((b) => b && b.role === role)
  }

  function primaryStationBindingOf(recordOrId) {
    const list = monitorBindingsOf(recordOrId)
    if (!list.length) return null
    return (
      list.find((b) => b.isPrimary === true)
      || list.find((b) => ['reservoir-main', 'levee-rep-level', 'upstream-level', 'intake-level'].includes(b.role))
      || list.find((b) => b.role === 'reservoir-level')
      || list[0]
    )
  }

  function hasCustomVideoBindings(recordOrId) {
    const id = typeof recordOrId === 'object' && recordOrId ? String(recordOrId.id || '') : String(recordOrId || '')
    if (!id) return false
    try {
      const all = JSON.parse(window.localStorage.getItem('yy.engineering.archiveExtra.v1') || '{}') || {}
      const extra = all[id] && all[id].monitor
      return Boolean(extra && Array.isArray(extra.videoIds))
    } catch (_) {
      return false
    }
  }

  function videoIdsOf(recordOrId) {
    const rec = typeof recordOrId === 'object' && recordOrId
      ? recordOrId
      : load().find((r) => String(r.id) === String(recordOrId || ''))
    const id = rec ? String(rec.id || '') : String(recordOrId || '')
    if (!id) return []
    let savedIds = null
    let synced = false
    try {
      const all = JSON.parse(window.localStorage.getItem('yy.engineering.archiveExtra.v1') || '{}') || {}
      const extra = all[id] && all[id].monitor
      if (extra && Array.isArray(extra.videoIds)) {
        savedIds = extra.videoIds.map(String).filter(Boolean)
        synced = Boolean(extra.videoStoreSynced)
      }
    } catch (_) { /* ignore */ }
    if (window.VideoStore && typeof window.VideoStore.idsForObject === 'function' && rec) {
      const vsIds = window.VideoStore.idsForObject(rec.type, id, rec.name)
      if (savedIds !== null) {
        if (synced) return vsIds
        return Array.from(new Set(savedIds.concat(vsIds)))
      }
      return vsIds
    }
    return savedIds || []
  }

  function engineeringsForStation(stationCodeOrName) {
    const raw = String(stationCodeOrName || '').trim()
    if (!raw) return []
    let code = raw
    if (window.MonitoringPrepStore && typeof window.MonitoringPrepStore.loadStations === 'function') {
      const list = window.MonitoringPrepStore.loadStations([])
      const byCode = list.find((s) => s && String(s.code) === raw)
      if (!byCode) {
        const byName = list.find((s) => s && (s.name === raw || `${s.name}站` === raw))
        if (byName && byName.code) code = String(byName.code)
      }
    }
    const recs = loadActive()
    const hits = []
    recs.forEach((rec) => {
      const roles = []
      const segmentKeys = []
      const segmentNames = []
      const addRole = (label) => {
        if (label && roles.indexOf(label) === -1) roles.push(label)
      }
      const bindings = monitorBindingsOf(rec)
      bindings
        .filter((b) => String(b.code) === code)
        .forEach((m) => addRole(monitorRoleLabel(m.role)))

      // 堤防分段级代表水位站与关联断面测站反向索引
      if (rec.type === 'levee') {
        const segs = segmentsOf(rec)
        const secs = (window.SpatialArchive && window.SpatialArchive.data && Array.isArray(window.SpatialArchive.data.sections))
          ? window.SpatialArchive.data.sections
          : []
        segs.forEach((seg) => {
          if (!seg) return
          let hitSeg = false
          if (String(seg.repStationCode || '') === code) {
            addRole('代表水位站')
            hitSeg = true
          }
          if (Array.isArray(seg.sectionKeys) && secs.length) {
            const secHit = seg.sectionKeys.some((sk) => {
              const s = secs.find((x) => x && x.status !== 'disabled' && (x.key === sk || x.code === sk))
              return s && Array.isArray(s.stations) && s.stations.some((st) => st && String(st.code) === code)
            })
            if (secHit) {
              addRole('沿线断面水位站')
              hitSeg = true
            }
          }
          if (hitSeg) {
            if (seg.key && segmentKeys.indexOf(seg.key) === -1) segmentKeys.push(seg.key)
            if (seg.segment && segmentNames.indexOf(seg.segment) === -1) segmentNames.push(seg.segment)
          }
        })
      }

      if (roles.length) {
        hits.push({
          id: rec.id,
          name: rec.name,
          type: rec.type,
          typeLabel: (typeConfig[rec.type] && typeConfig[rec.type].label) || rec.type,
          roles,
          segmentKeys,
          segmentNames,
        })
      }
    })
    return hits
  }

  // 工程级工情物联网点位目录（仅工程级：整个工程启闭状态 + 开启孔洞/闸门/机组数量，不精确到单孔/单机）
  const IOT_POINT_TYPES = [
    { value: 'switch-status', label: '工程启闭状态（开启/关闭）' },
    { value: 'open-count', label: '开启闸门/孔洞/机组数量' },
  ]

  function iotPointTypeLabel(pointType, projectType) {
    if (pointType === 'switch-status') {
      return projectType === 'pump' ? '泵站启停状态' : '工程启闭状态'
    }
    if (pointType === 'open-count') {
      if (projectType === 'reservoir') return '开启泄洪孔数'
      if (projectType === 'sluice') return '开启闸门/孔数'
      if (projectType === 'pump') return '运行机组台数'
      return '开启数量'
    }
    return pointType || '—'
  }

  function makeIotPair(projectId, projectType, codePrefix, namePrefix, statusVal, countVal, updatedAt, comm, realtimeEvents) {
    const isPump = projectType === 'pump'
    const unit = isPump ? '台' : '孔'
    const online = comm !== 'offline'
    const swId = `IOT-${codePrefix}-SW`
    const cntId = `IOT-${codePrefix}-CNT`
    return [
      {
        pointId: swId,
        sid: `SCADA-${codePrefix}-RUN`,
        name: `${namePrefix}·${isPump ? '启停总状态' : '启闭总状态'}`,
        pointType: 'switch-status',
        projectType,
        recommendedProjectId: String(projectId),
        unit: '',
        comm: online ? 'online' : 'offline',
        latestValue: online ? statusVal : null,
        updatedAt: online ? updatedAt : '2026-08-10 08:30',
        realtimeEvents: online ? (realtimeEvents || []) : [],
      },
      {
        pointId: cntId,
        sid: `SCADA-${codePrefix}-CNT`,
        name: `${namePrefix}·${isPump ? '运行机组台数' : (projectType === 'reservoir' ? '开启泄洪孔数' : '开启闸孔数')}`,
        pointType: 'open-count',
        projectType,
        recommendedProjectId: String(projectId),
        unit,
        comm: online ? 'online' : 'offline',
        latestValue: online ? countVal : null,
        updatedAt: online ? updatedAt : '2026-08-10 08:30',
        realtimeEvents: online ? (realtimeEvents || []) : [],
      },
    ]
  }

  const IOT_POINT_CATALOG = [
    ...makeIotPair('1', 'reservoir', 'SMH', '四明湖水库', '开启', 2, '2026-08-10 19:30', 'online', [
      { opTime: '2026-08-10 10:00', opType: '开启', openCount: 1 },
      { opTime: '2026-08-10 13:00', opType: '加大流量', openCount: 2 },
      { opTime: '2026-08-10 16:00', opType: '关闭', openCount: 0 },
      { opTime: '2026-08-10 18:00', opType: '开启', openCount: 1 },
      { opTime: '2026-08-10 19:30', opType: '加大流量', openCount: 2 },
    ]),
    ...makeIotPair('2', 'reservoir', 'LH', '梁辉水库', '开启', 1, '2026-08-10 18:30', 'online', [
      { opTime: '2026-08-10 09:30', opType: '开启', openCount: 1 },
      { opTime: '2026-08-10 15:30', opType: '关闭', openCount: 0 },
      { opTime: '2026-08-10 18:30', opType: '开启', openCount: 1 },
    ]),
    ...makeIotPair('4', 'reservoir', 'LB', '陆埠水库', '关闭', 0, '2026-08-10 19:00', 'online', [
      { opTime: '2026-08-10 10:30', opType: '开启', openCount: 1 },
      { opTime: '2026-08-10 14:30', opType: '关闭', openCount: 0 },
    ]),
    // 备选未绑定点位（供演示在工程档案中手动关联）
    ...makeIotPair('3', 'reservoir', 'CJ', '车厩水库', '关闭', 0, '2026-08-10 19:00', 'online', [
      { opTime: '2026-08-10 11:00', opType: '开启', openCount: 1 },
      { opTime: '2026-08-10 15:00', opType: '关闭', openCount: 0 },
    ]),
    ...makeIotPair('15', 'sluice', 'TJLZ', '陶家路闸', '开启', 3, '2026-08-10 19:20', 'online', [
      { opTime: '2026-08-10 09:00', opType: '开启', openCount: 3 },
      { opTime: '2026-08-10 12:00', opType: '减少流量', openCount: 2 },
      { opTime: '2026-08-10 14:30', opType: '关闭', openCount: 0 },
      { opTime: '2026-08-10 17:30', opType: '开启', openCount: 3 },
    ]),
    ...makeIotPair('16', 'sluice', 'LHPZ', '临海浦闸', '开启', 2, '2026-08-10 19:20', 'online', [
      { opTime: '2026-08-10 09:30', opType: '开启', openCount: 2 },
      { opTime: '2026-08-10 14:00', opType: '关闭', openCount: 0 },
      { opTime: '2026-08-10 17:30', opType: '开启', openCount: 2 },
    ]),
    ...makeIotPair('5', 'sluice', 'SSZ', '蜀山大闸', '开启', 2, '2026-08-10 19:15', 'online', [
      { opTime: '2026-08-10 10:00', opType: '开启', openCount: 2 },
      { opTime: '2026-08-10 15:00', opType: '关闭', openCount: 0 },
      { opTime: '2026-08-10 17:00', opType: '开启', openCount: 1 },
      { opTime: '2026-08-10 19:15', opType: '加大流量', openCount: 2 },
    ]),
    ...makeIotPair('22', 'sluice', 'TMZ', '通明闸', '开启', 3, '2026-08-10 18:30', 'online', [
      { opTime: '2026-08-10 13:00', opType: '开启', openCount: 2 },
      { opTime: '2026-08-10 18:30', opType: '加大流量', openCount: 3 },
    ]),
    ...makeIotPair('14', 'sluice', 'YJZ', '姚江大闸', '开启', 12, '2026-08-10 19:00', 'online', [
      { opTime: '2026-08-10 10:00', opType: '开启', openCount: 12 },
      { opTime: '2026-08-10 15:00', opType: '关闭', openCount: 0 },
      { opTime: '2026-08-10 17:30', opType: '开启', openCount: 10 },
      { opTime: '2026-08-10 19:00', opType: '加大流量', openCount: 12 },
    ]),
    ...makeIotPair('17', 'sluice', 'HHSZ', '后海舍节制闸', '关闭', 0, '2026-08-10 19:00', 'online', [
      { opTime: '2026-08-10 11:00', opType: '开启', openCount: 2 },
      { opTime: '2026-08-10 16:00', opType: '关闭', openCount: 0 },
    ]),
    ...makeIotPair('19', 'sluice', 'CJZ', '慈江大闸', '开启', 2, '2026-08-10 18:45', 'online', [
      { opTime: '2026-08-10 11:30', opType: '开启', openCount: 2 },
    ]),
    ...makeIotPair('21', 'sluice', 'SYZ', '上虞枢纽闸', '关闭', 0, '2026-08-10 08:30', 'offline', []),
    // 备选未绑定点位
    ...makeIotPair('18', 'sluice', 'HQJZ', '侯青江节制闸', '开启', 2, '2026-08-10 18:50', 'online', [
      { opTime: '2026-08-10 12:00', opType: '开启', openCount: 2 },
    ]),
    ...makeIotPair('25', 'pump', 'LAHB', '乐安湖泵站', '开启', 3, '2026-08-10 19:20', 'online', [
      { opTime: '2026-08-10 09:00', opType: '开启', openCount: 2 },
      { opTime: '2026-08-10 11:00', opType: '加大流量', openCount: 3 },
      { opTime: '2026-08-10 14:00', opType: '关闭', openCount: 0 },
      { opTime: '2026-08-10 15:30', opType: '开启', openCount: 2 },
      { opTime: '2026-08-10 17:00', opType: '加大流量', openCount: 3 },
    ]),
    ...makeIotPair('24', 'pump', 'SMB', '泗门泵站', '开启', 3, '2026-08-10 18:40', 'online', [
      { opTime: '2026-08-10 11:30', opType: '开启', openCount: 2 },
      { opTime: '2026-08-10 18:40', opType: '加大流量', openCount: 3 },
    ]),
    ...makeIotPair('26', 'pump', 'HQJB', '侯青江泵站', '关闭', 0, '2026-08-10 19:10', 'online', [
      { opTime: '2026-08-10 10:00', opType: '开启', openCount: 2 },
      { opTime: '2026-08-10 15:00', opType: '关闭', openCount: 0 },
    ]),
    ...makeIotPair('28', 'pump', 'CJB', '慈江泵站', '开启', 2, '2026-08-10 19:05', 'online', [
      { opTime: '2026-08-10 12:00', opType: '开启', openCount: 2 },
    ]),
    ...makeIotPair('23', 'pump', 'TJLB', '陶家路泵站', '开启', 3, '2026-08-10 19:15', 'online', [
      { opTime: '2026-08-10 10:00', opType: '开启', openCount: 2 },
      { opTime: '2026-08-10 16:00', opType: '加大流量', openCount: 3 },
    ]),
  ]

  // 默认已配置工情点位的骨干工程；其余工程（如车厩水库、双溪口水库、丈亭闸、斗门闸、侯青江节制闸、梁辉泵站、牟山湖泵站等）未关联实时点位，只能人工录入
  const IOT_BINDINGS_SEED = {
    '1':  [{ pointId: 'IOT-SMH-SW', pointType: 'switch-status' }, { pointId: 'IOT-SMH-CNT', pointType: 'open-count' }],
    '2':  [{ pointId: 'IOT-LH-SW', pointType: 'switch-status' }, { pointId: 'IOT-LH-CNT', pointType: 'open-count' }],
    '4':  [{ pointId: 'IOT-LB-SW', pointType: 'switch-status' }, { pointId: 'IOT-LB-CNT', pointType: 'open-count' }],
    '5':  [{ pointId: 'IOT-SSZ-SW', pointType: 'switch-status' }, { pointId: 'IOT-SSZ-CNT', pointType: 'open-count' }],
    '14': [{ pointId: 'IOT-YJZ-SW', pointType: 'switch-status' }, { pointId: 'IOT-YJZ-CNT', pointType: 'open-count' }],
    '15': [{ pointId: 'IOT-TJLZ-SW', pointType: 'switch-status' }, { pointId: 'IOT-TJLZ-CNT', pointType: 'open-count' }],
    '16': [{ pointId: 'IOT-LHPZ-SW', pointType: 'switch-status' }, { pointId: 'IOT-LHPZ-CNT', pointType: 'open-count' }],
    '17': [{ pointId: 'IOT-HHSZ-SW', pointType: 'switch-status' }, { pointId: 'IOT-HHSZ-CNT', pointType: 'open-count' }],
    '19': [{ pointId: 'IOT-CJZ-SW', pointType: 'switch-status' }, { pointId: 'IOT-CJZ-CNT', pointType: 'open-count' }],
    '21': [{ pointId: 'IOT-SYZ-SW', pointType: 'switch-status' }, { pointId: 'IOT-SYZ-CNT', pointType: 'open-count' }],
    '22': [{ pointId: 'IOT-TMZ-SW', pointType: 'switch-status' }, { pointId: 'IOT-TMZ-CNT', pointType: 'open-count' }],
    '23': [{ pointId: 'IOT-TJLB-SW', pointType: 'switch-status' }, { pointId: 'IOT-TJLB-CNT', pointType: 'open-count' }],
    '24': [{ pointId: 'IOT-SMB-SW', pointType: 'switch-status' }, { pointId: 'IOT-SMB-CNT', pointType: 'open-count' }],
    '25': [{ pointId: 'IOT-LAHB-SW', pointType: 'switch-status' }, { pointId: 'IOT-LAHB-CNT', pointType: 'open-count' }],
    '26': [{ pointId: 'IOT-HQJB-SW', pointType: 'switch-status' }, { pointId: 'IOT-HQJB-CNT', pointType: 'open-count' }],
    '28': [{ pointId: 'IOT-CJB-SW', pointType: 'switch-status' }, { pointId: 'IOT-CJB-CNT', pointType: 'open-count' }],
  }

  function iotPointById(pointId) {
    const id = String(pointId || '')
    const hit = IOT_POINT_CATALOG.find((item) => item.pointId === id)
    return hit ? clone(hit) : null
  }

  function iotBindingsOf(recordOrId) {
    const id = typeof recordOrId === 'object' && recordOrId ? String(recordOrId.id || '') : String(recordOrId || '')
    if (!id) return []
    try {
      const all = JSON.parse(window.localStorage.getItem('yy.engineering.archiveExtra.v1') || '{}') || {}
      const extra = all[id] && all[id].monitor
      if (extra && Array.isArray(extra.iotBindings)) {
        return clone(extra.iotBindings)
      }
    } catch (_) { /* ignore */ }
    return clone(IOT_BINDINGS_SEED[id] || [])
  }

  function saveIotBindings(recordOrId, bindings) {
    const id = typeof recordOrId === 'object' && recordOrId ? String(recordOrId.id || '') : String(recordOrId || '')
    if (!id) return
    let all = {}
    try {
      all = JSON.parse(window.localStorage.getItem('yy.engineering.archiveExtra.v1') || '{}') || {}
    } catch (_) { all = {} }
    const prev = all[id] || {}
    const prevMon = prev.monitor || {}
    all[id] = Object.assign({}, prev, {
      monitor: Object.assign({}, prevMon, { iotBindings: clone(bindings || []) }),
    })
    try {
      window.localStorage.setItem('yy.engineering.archiveExtra.v1', JSON.stringify(all))
    } catch (_) { /* ignore */ }
  }

  function resolveLiveDispatchMonitor(recordOrId) {
    const id = typeof recordOrId === 'object' && recordOrId ? String(recordOrId.id || '') : String(recordOrId || '')
    const bindings = iotBindingsOf(id)
    const statusBind = bindings.find((b) => b && b.pointType === 'switch-status' && b.pointId)
    const countBind = bindings.find((b) => b && b.pointType === 'open-count' && b.pointId)
    const statusPoint = statusBind ? iotPointById(statusBind.pointId) : null
    const countPoint = countBind ? iotPointById(countBind.pointId) : null
    const hasIot = Boolean(statusPoint || countPoint)
    if (!hasIot) {
      return {
        hasIot: false,
        commOnline: false,
        statusPoint: null,
        countPoint: null,
        liveRunning: null,
        liveStatusText: '未接入',
        liveOpenCount: null,
        updatedAt: '',
        realtimeEvents: [],
      }
    }
    const onlinePoints = [statusPoint, countPoint].filter((p) => p && p.comm === 'online')
    const commOnline = onlinePoints.length > 0
    if (!commOnline) {
      return {
        hasIot: true,
        commOnline: false,
        statusPoint,
        countPoint,
        liveRunning: null,
        liveStatusText: '通信中断',
        liveOpenCount: null,
        updatedAt: (statusPoint && statusPoint.updatedAt) || (countPoint && countPoint.updatedAt) || '',
        realtimeEvents: [],
      }
    }
    const liveOpenCount = (countPoint && countPoint.comm === 'online' && countPoint.latestValue !== null && countPoint.latestValue !== undefined)
      ? Math.max(0, Math.round(Number(countPoint.latestValue) || 0))
      : null
    let liveRunning = null
    if (statusPoint && statusPoint.comm === 'online' && statusPoint.latestValue) {
      liveRunning = statusPoint.latestValue === '开启'
    } else if (liveOpenCount !== null) {
      liveRunning = liveOpenCount > 0
    }
    const liveStatusText = liveRunning === null ? '无数据' : (liveRunning ? '开启' : '关闭')
    const updatedAt = (statusPoint && statusPoint.comm === 'online' && statusPoint.updatedAt)
      || (countPoint && countPoint.comm === 'online' && countPoint.updatedAt)
      || ''
    const primarySrc = (statusPoint && statusPoint.comm === 'online' && statusPoint.realtimeEvents && statusPoint.realtimeEvents.length)
      ? statusPoint
      : ((countPoint && countPoint.comm === 'online') ? countPoint : null)
    const realtimeEvents = primarySrc && Array.isArray(primarySrc.realtimeEvents) ? clone(primarySrc.realtimeEvents) : []
    return {
      hasIot: true,
      commOnline: true,
      statusPoint,
      countPoint,
      liveRunning,
      liveStatusText,
      liveOpenCount,
      updatedAt,
      realtimeEvents,
    }
  }

  window.EngineeringArchive = {
    STORAGE_KEY,
    typeConfig,
    structureConfigs,
    typeOrder: ['reservoir', 'sluice', 'pump', 'levee'],
    commonFields,
    spatialFields,
    runStatusMap,
    archiveStatusMap,
    MONITOR_ROLES,
    MONITOR_ROLE_SCHEMAS,
    MONITOR_BINDINGS_SEED,
    LEVEE_SEGMENTS_SEED,
    monitorRoleLabel,
    monitorRoleSchemaOf,
    hasCustomMonitorBindings,
    monitorBindingsOf,
    stationBindingByRole,
    stationBindingsByRole,
    primaryStationBindingOf,
    hasCustomVideoBindings,
    videoIdsOf,
    segmentsOf,
    engineeringsForStation,
    IOT_POINT_TYPES,
    IOT_POINT_CATALOG,
    IOT_BINDINGS_SEED,
    iotPointTypeLabel,
    iotPointById,
    iotBindingsOf,
    saveIotBindings,
    resolveLiveDispatchMonitor,
    currentType,
    clone,
    load,
    loadActive,
    isEnabled,
    save,
    emptyRecord,
    fieldOptions,
    display,
    listUrl,
    detailUrl,
    curvesOf,
    capacityCurve,
    curveSeed: CURVE_SEED,
    DEFAULT_PLAN_YEAR,
    OPERATION_CONDITIONS,
    MEMBER_ARCHIVE_IDS,
    waterLevelPlansOf,
    latestWaterPlansOf,
    saveWaterLevelPlans,
    WATER_PLAN_ATTACH_KEY,
    planYearAttachmentsOf,
    savePlanYearAttachment,
    removePlanYearAttachment,
    matchConditionByTime,
    matchConditionNameByTime,
    resolveWaterPlan,
  }
})()
