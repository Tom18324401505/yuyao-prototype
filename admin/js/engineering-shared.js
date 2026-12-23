;(function () {
  // v4：四库水位口径按业务提供的特征参数表（汛限 15.28 / 60.10 / 46.19 / 41.50 m）统一，并新增调度约束字段；升键使旧本地档案不再覆盖新口径。
  const STORAGE_KEY = 'arco-pro-engineering-archives-v4'
  // 工程空间关联重建标记：空间层级调整为甬江→姚江后按工程河流字段重建一次。
  const SPATIAL_REASSOCIATION_KEY = 'arco-pro-engineering-spatial-v4'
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
        { key: 'pumpType', label: '水泵型式', kind: 'select', options: ['离心泵', '轴流泵', '混流泵'] },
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
    { key: 'section', label: '关联控制断面' },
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

  function gate(id, order, width, bottomElevation) {
    return {
      gateId: id,
      code: id,
      name: '第 ' + order + ' 孔',
      order,
      width,
      maxOpening: 8,
      gateType: '平面钢闸门',
      hoistType: '卷扬式启闭机',
      deviceRef: 'HOIST-' + id,
      bottomElevation,
    }
  }

  // 一大三中四库水位口径依据业务提供的特征参数表：汛限 / 防洪高水位、升降速率上限、日供水能力、下游安全泄量为业务给定；
  // 其余水位与库容为示意值（按特征水位单调递增构造，待业务核实），集雨面积、兴利/死库容中仅四明湖沿用既有取值。
  const SEED = [
    common({
      id: '1', code: 'SK-YY-001', objectCode: 'RES-YY-0001', name: '四明湖水库', type: 'reservoir', river: '梁弄溪', manageUnit: '余姚市四明湖水库管理站', archiveStatus: 'archived', referenced: true, builtDate: '1965-06-01', operationDate: '1966-05-01', location: '梁弄镇四明湖库区', scale: '大(2)型', grade: 'Ⅱ等', totalCapacity: 11500, deadCapacity: 1200, floodControlCapacity: 1800, floodRegulationCapacity: 2450, beneficialCapacity: 7600, floodLimitLevel: 15.28, normalPoolLevel: 16.28, deadWaterLevel: 11.5, checkFloodLevel: 18.42, designFloodLevel: 17.88, floodControlHighLevel: 17.28, designFloodStandard: 100, checkFloodStandard: 1000, floodControlHighStandard: 50, damType: '混凝土重力坝', maxDischarge: 520, designMaxDischarge: 420, checkMaxDischarge: 520, normalPoolArea: 15.2, controlledCatchmentArea: 103.1, catchmentArea: 103.1, meanAnnualRunoff: 2.85, runoffCoefficient: 0.56, floodLimitStartDate: '2026-04-15', floodLimitEndDate: '2026-10-15', damRegistrationCode: 'DAM-YY-SMH-001', regulation: '年调节', hubName: '四明湖水利枢纽', levelChangeRateLimit: 0.3, dailySupplyCapacity: 15, downstreamSafeDischarge: 80,
      damStructures: [{ structureId: 'DAM-SMH-01', code: 'DAM-SMH-01', name: '四明湖主坝', damType: '混凝土重力坝', structureLevel: '2级', auxiliaryDamCount: 0, length: 280, maxHeight: 32.5, crestLength: 280, crestWidth: 6, crestElevation: 19.6, waveWallElevation: 20.5, antiSeepageType: '混凝土防渗体', foundationSeepageType: '帷幕灌浆', catchmentArea: 103.1, address: '梁弄镇四明湖库区', monitoringFacilities: '位移、渗压监测设施' }],
      dischargeStructures: [{ structureId: 'DIS-SMH-01', code: 'DIS-SMH-01', name: '四明湖溢洪道', structureType: '正常溢洪道（溢流坝）', structureLevel: '2级', location: '主坝右岸', maxDischarge: 520, openingCount: 3, crestElevation: 16.28, crestClearWidth: 12, releaseFacilityType: '闸门控制泄洪' }],
    }),
    common({ id: '2', code: 'SK-YY-002', objectCode: 'RES-YY-0002', name: '梁辉水库', type: 'reservoir', river: '梁辉溪', manageUnit: '余姚市梁辉水库管理站', runStatus: 'stopped', builtDate: '1998-10-01', operationDate: '1999-06-01', scale: '中型', grade: 'Ⅲ等', totalCapacity: 4200, deadCapacity: 400, floodControlCapacity: 1100, beneficialCapacity: 2600, floodLimitLevel: 41.5, normalPoolLevel: 45.2, deadWaterLevel: 36.2, checkFloodLevel: 48.05, designFloodLevel: 47.08, floodControlHighLevel: 46.68, designFloodStandard: 50, checkFloodStandard: 500, maxDischarge: 210, catchmentArea: 35.6, runoffCoefficient: 0.6, regulation: '年调节', damType: '黏土心墙坝', levelChangeRateLimit: 1, dailySupplyCapacity: 12, downstreamSafeDischarge: 100, damStructures: [], dischargeStructures: [] }),
    common({ id: '3', code: 'SK-YY-003', objectCode: 'RES-YY-0003', name: '车厩水库', type: 'reservoir', river: '车厩溪', manageUnit: '余姚市水利局', scale: '中型', grade: 'Ⅲ等', totalCapacity: 2800, deadCapacity: 300, floodLimitLevel: 36.4, normalPoolLevel: 38.2, damType: '土石坝', regulation: '季调节', designFloodStandard: 50, checkFloodStandard: 500, damStructures: [], dischargeStructures: [] }),
    common({ id: '4', code: 'SK-YY-004', objectCode: 'RES-YY-0004', name: '陆埠水库', type: 'reservoir', river: '陆埠溪', manageUnit: '余姚市陆埠镇水利站', runStatus: 'maintenance', archiveStatus: 'imperfect', scale: '中型', grade: 'Ⅲ等', totalCapacity: 800, deadCapacity: 60, floodControlCapacity: 260, beneficialCapacity: 500, floodLimitLevel: 46.19, normalPoolLevel: 47.2, deadWaterLevel: 42.3, checkFloodLevel: 49.1, designFloodLevel: 48.59, floodControlHighLevel: 48.19, designFloodStandard: 20, checkFloodStandard: 200, maxDischarge: 120, catchmentArea: 21.4, runoffCoefficient: 0.6, regulation: '日调节', damType: '土石坝', levelChangeRateLimit: 0.08, dailySupplyCapacity: 4, downstreamSafeDischarge: 100, damStructures: [], dischargeStructures: [] }),
    common({ id: '13', code: 'SK-YY-013', objectCode: 'RES-YY-0013', name: '双溪口水库', type: 'reservoir', river: '隐溪河', manageUnit: '余姚市双溪口水库管理站', archiveStatus: 'imperfect', scale: '中型', grade: 'Ⅲ等', totalCapacity: 3200, deadCapacity: 320, floodControlCapacity: 1200, beneficialCapacity: 1900, floodLimitLevel: 60.1, normalPoolLevel: 63.0, deadWaterLevel: 54.6, checkFloodLevel: 68.35, designFloodLevel: 67.6, floodControlHighLevel: 67.2, designFloodStandard: 50, checkFloodStandard: 500, maxDischarge: 240, catchmentArea: 40.2, runoffCoefficient: 0.62, regulation: '年调节', damType: '混凝土面板堆石坝', levelChangeRateLimit: 1, dailySupplyCapacity: 9, downstreamSafeDischarge: 167, damStructures: [], dischargeStructures: [] }),
    common({ id: '5', code: 'ZA-YY-001', objectCode: 'SLU-YY-0001', name: '蜀山大闸', type: 'sluice', river: '姚江干流', manageUnit: '宁波市河道管理中心', archiveStatus: 'archived', referenced: true, sluiceType: '节制闸', scale: '大型', designFlow: 280, checkFlow: 360, gateCount: 3, singleGateClearWidth: 6, sillElevation: -1.2, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: [gate('GATE-SS-01', 1, 6, -1.2), gate('GATE-SS-02', 2, 6, -1.2), gate('GATE-SS-03', 3, 6, -1.2)], hubName: '蜀山水利枢纽' }),
    common({ id: '6', code: 'ZA-YY-002', objectCode: 'SLU-YY-0002', name: '丈亭闸', type: 'sluice', river: '姚江干流', manageUnit: '宁波市河道管理中心', runStatus: 'stopped', sluiceType: '挡潮闸', scale: '中型', designFlow: 160, checkFlow: 210, gateCount: 2, singleGateClearWidth: 5, sillElevation: -0.8, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: [gate('GATE-ZT-01', 1, 5, -0.8), gate('GATE-ZT-02', 2, 5, -0.8)] }),
    common({ id: '7', code: 'ZA-YY-003', objectCode: 'SLU-YY-0003', name: '双溪口水闸', type: 'sluice', river: '双溪河', manageUnit: '余姚市水利局', sluiceType: '进水闸', scale: '中型', designFlow: 90, checkFlow: 120, gateCount: 2, singleGateClearWidth: 4.5, sillElevation: -0.5, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: [gate('GATE-SXK-01', 1, 4.5, -0.5), gate('GATE-SXK-02', 2, 4.5, -0.5)] }),
    common({ id: '8', code: 'ZA-YY-004', objectCode: 'SLU-YY-0004', name: '后横江闸', type: 'sluice', river: '后横江', manageUnit: '余姚市水利局', runStatus: 'maintenance', archiveStatus: 'imperfect', sluiceType: '排水（涝）闸', scale: '小型', designFlow: 65, checkFlow: 80, gateCount: 3, singleGateClearWidth: 4, sillElevation: -0.3, gateType: '平面钢闸门', hoistType: '卷扬式启闭机', gates: [gate('GATE-HHJ-01', 1, 4, -0.3), gate('GATE-HHJ-02', 2, 4, -0.3)] }),
    common({ id: '9', code: 'BZ-YY-001', objectCode: 'PUMP-YY-0001', name: '梁辉泵站', type: 'pump', river: '梁辉溪', manageUnit: '余姚市防汛抗旱指挥部', archiveStatus: 'archived', referenced: true, purpose: '排涝', scale: '中型', designFlow: 15, designHead: 5.2, unitCount: 4, installedPower: 3600, pumpType: '轴流泵', hubName: '梁辉排涝枢纽' }),
    common({ id: '10', code: 'BZ-YY-002', objectCode: 'PUMP-YY-0002', name: '牟山湖泵站', type: 'pump', river: '牟山北干河', manageUnit: '余姚市水利局', runStatus: 'stopped', purpose: '灌溉', scale: '小型', designFlow: 8.5, designHead: 4.6, unitCount: 2, installedPower: 1600, pumpType: '轴流泵' }),
    common({ id: '11', code: 'DF-YY-001', objectCode: 'LEVEE-YY-0001', name: '姚江干流左岸堤防', type: 'levee', river: '姚江干流', manageUnit: '余姚市河道管理中心', archiveStatus: 'archived', referenced: true, leveeType: '河堤', level: '2级', planningStandard: '50年一遇', designFloodLevel: 6.45, protectedArea: 86.5, protectedPopulation: 21, statisticsDate: '2025-12-31', statisticsSource: '2025年防洪保护对象统计', startStake: 'K0+000', endStake: 'K18+600', stakeSystem: '姚江左岸桩号', length: 18.6, crestElevation: null, relationRole: '左岸；K0+000—K18+600', section: '余姚水位站' }),
    common({ id: '12', code: 'DF-YY-002', objectCode: 'LEVEE-YY-0002', name: '慈江右岸堤防', type: 'levee', basin: '甬江流域', river: '慈江', manageUnit: '余姚市慈江流域管理所', leveeType: '河堤', level: '3级', planningStandard: '20年一遇', designFloodLevel: 5.8, protectedArea: 32.8, protectedPopulation: 6, statisticsDate: '2025-12-31', statisticsSource: '慈江流域保护对象台账', startStake: 'CJ-K2+000', endStake: 'CJ-K14+300', stakeSystem: '慈江右岸桩号', length: 12.3, crestElevation: 6.8, relationRole: '右岸；CJ-K2+000—CJ-K14+300' }),
  ]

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
    records.forEach((record) => {
      if (record && basinAlias[record.basin]) record.basin = basinAlias[record.basin]
    })
    const incoming = window.WaterAssetImport
    if (incoming) {
      incoming.pumps.forEach((pump) => {
        const index = records.findIndex(item => item.type === 'pump' && item.code === pump.code)
        if (index < 0) records.push(Object.assign({}, pump, { sourceImportRevision: incoming.revision }))
        else if (records[index].sourceImportRevision !== incoming.revision) {
          // Update only supplied attributes; preserve existing engineering parameters and IDs.
          records[index] = Object.assign({}, records[index], { name: pump.name, longitude: pump.longitude, latitude: pump.latitude, sourceFile: pump.sourceFile, sourceRow: pump.sourceRow, dataSource: pump.dataSource, sourceImportRevision: incoming.revision })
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
  const MEMBER_ARCHIVE_IDS = { R1: '1', R2: '2', R3: '4', 'sample-SXK': '13' }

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

  function seedWaterLevelPlans(record) {
    return OPERATION_CONDITIONS.map((item, index) => ({
      key: 'water-' + item.key,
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

  // 按工程读取控运计划：本地编辑优先，否则按固定控运时期 + 档案特征水位生成。
  function waterLevelPlansOf(engineeringId) {
    const id = String(engineeringId || '')
    const stored = readStoredWaterPlans()[id]
    if (Array.isArray(stored) && stored.length) {
      return stored.map((item, index) => ({ ...migrateLegacyPlan(item), key: item.key || ('water-' + index), order: index }))
    }
    const record = load().find((item) => item.type === 'reservoir' && String(item.id) === id) || {}
    return seedWaterLevelPlans(record)
  }

  function saveWaterLevelPlans(engineeringId, plans) {
    const id = String(engineeringId || '')
    if (!id) return
    const all = readStoredWaterPlans()
    all[id] = (plans || []).map((item, index) => ({
      key: item.key || ('water-' + index),
      conditionKey: item.conditionKey || '',
      condition: item.condition,
      level: item.level,
      upLimit: item.upLimit,
      downLimit: item.downLimit,
      start: item.start,
      end: item.end,
      source: item.source,
      order: index,
    }))
    writeStoredWaterPlans(all)
  }

  // 按起报时间匹配控运时期：固定划分不重叠；库内自维护适用期若有交叠，取适用时段更短的一条。
  function matchConditionByTime(datetime, plans) {
    const list = Array.isArray(plans) && plans.length ? plans : OPERATION_CONDITIONS.map((item) => ({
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
    hits.sort((a, b) => seasonSpan(a.start, a.end) - seasonSpan(b.start, b.end))
    return hits[0]
  }

  function matchConditionNameByTime(datetime) {
    const hit = matchConditionByTime(datetime)
    return hit ? (hit.condition || hit.name || '') : ''
  }

  // 按成员键 / 档案 id / 库名取关联控运时期，供控运-规程校核取控制水位。
  function resolveWaterPlan(memberKeyOrId, datetime) {
    const archiveId = MEMBER_ARCHIVE_IDS[memberKeyOrId] || String(memberKeyOrId || '')
    const byId = archiveId ? waterLevelPlansOf(archiveId) : []
    let plans = byId
    if (!plans.length) {
      const record = load().find((item) => item.type === 'reservoir' && (item.id === memberKeyOrId || item.name === memberKeyOrId))
      plans = record ? waterLevelPlansOf(record.id) : OPERATION_CONDITIONS.map((item) => ({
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
      archiveId,
      high: Number.isFinite(high) ? high : null,
      low: Number.isFinite(low) ? low : null,
      controlLevel: roundLevel(matched.level),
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
    OPERATION_CONDITIONS,
    MEMBER_ARCHIVE_IDS,
    waterLevelPlansOf,
    saveWaterLevelPlans,
    matchConditionByTime,
    matchConditionNameByTime,
    resolveWaterPlan,
  }
})()
