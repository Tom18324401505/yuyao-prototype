;(function (global) {
  const STORAGE_KEY = 'yy.video.aggregation.store.v1'
  const STORE_VERSION = 1

  const SOURCE_PLATFORM = '余姚市视频聚合平台'

  const OBJECT_TYPES = [
    { value: 'reservoir', label: '水库', color: 'arcoblue' },
    { value: 'sluice', label: '水闸', color: 'cyan' },
    { value: 'pump', label: '泵站', color: 'purple' },
    { value: 'levee', label: '堤防', color: 'gold' },
    { value: 'pond', label: '山塘', color: 'green' },
    { value: 'section', label: '断面', color: 'orange' },
    { value: 'station', label: '水雨情测站', color: 'blue' },
    { value: 'construction', label: '在建工程', color: 'magenta' },
    { value: 'other', label: '其他对象', color: 'gray' },
  ]

  const DEVICE_TYPES = [
    { value: 'bullet', label: '枪机' },
    { value: 'dome', label: '快球' },
    { value: 'panoramic', label: '全景' },
    { value: 'other', label: '其他' },
  ]

  const VIDEO_CATEGORIES = [
    '大坝主体',
    '溢洪道/泄洪口',
    '启闭室/机房',
    '闸门/闸上下游',
    '河道断面/水尺',
    '管理处/办公区',
    '施工关键部位',
    '低洼易涝点',
  ]

  function clone(val) {
    return JSON.parse(JSON.stringify(val))
  }

  function nowText() {
    const d = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    return (
      d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
    )
  }

  function defaultGroups() {
    return [
      { id: 'grp-reservoir', name: '四大水库大坝', groupType: '防洪专题', sort: 1, remark: '四明湖、梁辉、陆埠、双溪口核心大坝视角' },
      { id: 'grp-spillway', name: '溢洪道与泄洪口', groupType: '防洪专题', sort: 2, remark: '水库泄洪通道及下游消能区监控' },
      { id: 'grp-mainstream', name: '姚江干流与重点闸泵', groupType: '防洪专题', sort: 3, remark: '姚江干流控制断面、蜀山/丈亭/姚江大闸' },
      { id: 'grp-pond', name: '山塘与镇街隐患点', groupType: '日常巡检', sort: 4, remark: '兰江、马渚、小曹娥等镇街重点山塘泵闸' },
      { id: 'grp-construction', name: '北排二通道在建工地', groupType: '工程建设', sort: 5, remark: '通用工程建设分区示例：隧洞进口、拌合区、坝头' },
    ]
  }

  function defaultCameras() {
    return [
      {
        id: 'CAM-SMH-01',
        externalCode: '33028100001320000101',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'dome',
        capabilities: { ptz: true, playback: true, audio: true },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps · 图像清晰',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '四明湖水库-主坝全景球机',
        orgName: '四明湖水库管理站',
        objectType: 'reservoir',
        objectId: '1',
        objectName: '四明湖水库',
        category: '大坝主体',
        riverZoneKey: 'rz-south',
        riverZoneName: '南部山区',
        townshipKey: 'town-ln',
        townshipName: '梁弄镇',
        stationCodes: ['70305900'],
        groupIds: ['grp-reservoir'],
        longitude: 121.08924,
        latitude: 29.92781,
        isFrontendVisible: true,
        isFocus: true,
        managerName: '张明远',
        remark: '主坝右岸高点，可全览库区及溢洪道闸门',
        sceneType: 'dam',
        status: 'enabled',
      },
      {
        id: 'CAM-SMH-02',
        externalCode: '33028100001320000102',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'dome',
        capabilities: { ptz: true, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps · 夜间补光正常',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '四明湖水库-溢洪道泄洪球机',
        orgName: '四明湖水库管理站',
        objectType: 'reservoir',
        objectId: '1',
        objectName: '四明湖水库',
        category: '溢洪道/泄洪口',
        riverZoneKey: 'rz-south',
        riverZoneName: '南部山区',
        townshipKey: 'town-ln',
        townshipName: '梁弄镇',
        stationCodes: [],
        groupIds: ['grp-reservoir', 'grp-spillway'],
        longitude: 121.09412,
        latitude: 29.93015,
        isFrontendVisible: true,
        isFocus: true,
        managerName: '张明远',
        remark: '重点监视 3 孔溢洪闸启闭与下泄流态',
        sceneType: 'spillway',
        status: 'enabled',
      },
      {
        id: 'CAM-SMH-03',
        externalCode: '33028100001320000103',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: true },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 20fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '四明湖水库-启闭室内枪机',
        orgName: '四明湖水库管理站',
        objectType: 'reservoir',
        objectId: '1',
        objectName: '四明湖水库',
        category: '启闭室/机房',
        riverZoneKey: 'rz-south',
        riverZoneName: '南部山区',
        townshipKey: 'town-ln',
        townshipName: '梁弄镇',
        stationCodes: [],
        groupIds: ['grp-reservoir'],
        longitude: 121.09385,
        latitude: 29.92964,
        isFrontendVisible: false,
        isFocus: false,
        managerName: '张明远',
        remark: '室内设备巡检视角，前端地图默认不展示',
        sceneType: 'room',
        status: 'enabled',
      },
      {
        id: 'CAM-LH-01',
        externalCode: '33028100001320000201',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'dome',
        capabilities: { ptz: true, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '梁辉水库-大坝主视角球机',
        orgName: '梁辉水库管理站',
        objectType: 'reservoir',
        objectId: '2',
        objectName: '梁辉水库',
        category: '大坝主体',
        riverZoneKey: 'rz-south',
        riverZoneName: '南部山区',
        townshipKey: 'town-lz',
        townshipName: '梨洲街道',
        stationCodes: [],
        groupIds: ['grp-reservoir'],
        longitude: 121.17435,
        latitude: 29.97412,
        isFrontendVisible: true,
        isFocus: true,
        managerName: '李建国',
        remark: '大坝坝顶与迎水坡监视',
        sceneType: 'dam',
        status: 'enabled',
      },
      {
        id: 'CAM-LH-02',
        externalCode: '33028100001320000202',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '梁辉水库-泄洪洞出口枪机',
        orgName: '梁辉水库管理站',
        objectType: 'reservoir',
        objectId: '2',
        objectName: '梁辉水库',
        category: '溢洪道/泄洪口',
        riverZoneKey: 'rz-south',
        riverZoneName: '南部山区',
        townshipKey: 'town-lz',
        townshipName: '梨洲街道',
        stationCodes: [],
        groupIds: ['grp-spillway'],
        longitude: 121.17618,
        latitude: 29.97605,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '李建国',
        remark: '消力池及下游梁辉溪行洪监视',
        sceneType: 'spillway',
        status: 'enabled',
      },
      {
        id: 'CAM-LB-01',
        externalCode: '33028100001320000301',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '陆埠水库-大坝坝顶枪机',
        orgName: '陆埠镇水利站',
        objectType: 'reservoir',
        objectId: '4',
        objectName: '陆埠水库',
        category: '大坝主体',
        riverZoneKey: 'rz-south',
        riverZoneName: '南部山区',
        townshipKey: 'town-lb',
        townshipName: '陆埠镇',
        stationCodes: [],
        groupIds: ['grp-reservoir'],
        longitude: 121.25318,
        latitude: 29.95642,
        isFrontendVisible: true,
        isFocus: true,
        managerName: '周文涛',
        remark: '土石坝迎水坡及水位尺视角',
        sceneType: 'dam',
        status: 'enabled',
      },
      {
        id: 'CAM-LB-02',
        externalCode: '33028100001320000302',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'dome',
        capabilities: { ptz: true, playback: true, audio: false },
        onlineStatus: 'offline',
        selfCheckStatus: 'warning',
        selfCheckMsg: '设备离线 · 上游心跳超时 42 分钟',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '陆埠水库-溢洪道球机',
        orgName: '陆埠镇水利站',
        objectType: 'reservoir',
        objectId: '4',
        objectName: '陆埠水库',
        category: '溢洪道/泄洪口',
        riverZoneKey: 'rz-south',
        riverZoneName: '南部山区',
        townshipKey: 'town-lb',
        townshipName: '陆埠镇',
        stationCodes: [],
        groupIds: ['grp-spillway'],
        longitude: 121.25482,
        latitude: 29.95711,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '周文涛',
        remark: '近期光纤检修中',
        sceneType: 'spillway',
        status: 'enabled',
      },
      {
        id: 'CAM-SXK-01',
        externalCode: '33028100001320000401',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'panoramic',
        capabilities: { ptz: true, playback: true, audio: true },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 4K 全景 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '双溪口水库-面板坝全景球机',
        orgName: '双溪口水库管理站',
        objectType: 'reservoir',
        objectId: '13',
        objectName: '双溪口水库',
        category: '大坝主体',
        riverZoneKey: 'rz-south',
        riverZoneName: '南部山区',
        townshipKey: 'town-dl',
        townshipName: '大岚镇',
        stationCodes: [],
        groupIds: ['grp-reservoir'],
        longitude: 121.14892,
        latitude: 29.88234,
        isFrontendVisible: true,
        isFocus: true,
        managerName: '陈海峰',
        remark: '混凝土面板堆石坝与库区全景',
        sceneType: 'dam',
        status: 'enabled',
      },
      {
        id: 'CAM-YY-01',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0001',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 水尺清晰可见',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '姚江干流-永思桥断面（左岸）',
        orgName: '余姚市水文站',
        objectType: 'section',
        objectId: 'sec-yj-01',
        objectName: '永思桥断面',
        category: '河道断面/水尺',
        riverZoneKey: 'rz-upper',
        riverZoneName: '上河区',
        townshipKey: 'town-mz',
        townshipName: '马渚镇',
        stationCodes: ['7030BG08'],
        groupIds: ['grp-mainstream'],
        longitude: 121.05268,
        latitude: 30.04912,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '吴志强',
        remark: '与永思桥水雨情测站双向绑定',
        sceneType: 'river',
        status: 'enabled',
      },
      {
        id: 'CAM-YY-02',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0002',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '姚江干流-永思桥断面（右岸）',
        orgName: '余姚市水文站',
        objectType: 'section',
        objectId: 'sec-yj-01',
        objectName: '永思桥断面',
        category: '河道断面/水尺',
        riverZoneKey: 'rz-upper',
        riverZoneName: '上河区',
        townshipKey: 'town-mz',
        townshipName: '马渚镇',
        stationCodes: ['7030BG08'],
        groupIds: ['grp-mainstream'],
        longitude: 121.05390,
        latitude: 30.04805,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '吴志强',
        remark: '永思桥右岸堤坡与水尺视角',
        sceneType: 'river',
        status: 'enabled',
      },
      {
        id: 'CAM-YY-03',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0003',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '姚江干流-开丰桥断面（上游）',
        orgName: '余姚市水文站',
        objectType: 'section',
        objectId: 'sec-yj-03',
        objectName: '开丰桥断面',
        category: '河道断面/水尺',
        riverZoneKey: 'rz-upper',
        riverZoneName: '上河区',
        townshipKey: 'town-lj',
        townshipName: '兰江街道',
        stationCodes: ['70304100'],
        groupIds: ['grp-mainstream'],
        longitude: 121.11682,
        latitude: 30.03651,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '吴志强',
        remark: '与开丰桥测站联动，叠加实时水位',
        sceneType: 'river',
        status: 'enabled',
      },
      {
        id: 'CAM-YY-04',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0004',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'offline',
        selfCheckStatus: 'warning',
        selfCheckMsg: '设备离线 · 供电检修',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '姚江干流-开丰桥断面（下游）',
        orgName: '余姚市水文站',
        objectType: 'section',
        objectId: 'sec-yj-03',
        objectName: '开丰桥断面',
        category: '河道断面/水尺',
        riverZoneKey: 'rz-upper',
        riverZoneName: '上河区',
        townshipKey: 'town-lj',
        townshipName: '兰江街道',
        stationCodes: ['70304100'],
        groupIds: ['grp-mainstream'],
        longitude: 121.11855,
        latitude: 30.03612,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '吴志强',
        remark: '开丰桥下游行洪断面监测',
        sceneType: 'river',
        status: 'enabled',
      },
      {
        id: 'CAM-SS-01',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0007',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'dome',
        capabilities: { ptz: true, playback: true, audio: true },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '蜀山大闸-闸上调度球机',
        orgName: '宁波市河道管理中心',
        objectType: 'sluice',
        objectId: '5',
        objectName: '蜀山大闸',
        category: '闸门/闸上下游',
        riverZoneKey: 'rz-mid',
        riverZoneName: '姚江干流片',
        townshipKey: 'town-lj',
        townshipName: '兰江街道',
        stationCodes: ['70304700', '70304701'],
        groupIds: ['grp-mainstream'],
        longitude: 121.15842,
        latitude: 30.02584,
        isFrontendVisible: true,
        isFocus: true,
        managerName: '王立群',
        remark: '重点枢纽，联控闸上闸下水位实时叠加',
        sceneType: 'sluice',
        status: 'enabled',
      },
      {
        id: 'CAM-ZT-01',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0008',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '丈亭闸-闸前引河枪机',
        orgName: '丈亭镇水利站',
        objectType: 'sluice',
        objectId: '6',
        objectName: '丈亭闸',
        category: '闸门/闸上下游',
        riverZoneKey: 'rz-east',
        riverZoneName: '东江区',
        townshipKey: 'town-zt',
        townshipName: '丈亭镇',
        stationCodes: ['70311600'],
        groupIds: ['grp-mainstream'],
        longitude: 121.29812,
        latitude: 29.99124,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '徐国华',
        remark: '丈亭段水位及过闸流态监测',
        sceneType: 'sluice',
        status: 'enabled',
      },
      {
        id: 'CAM-YY-05',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0005',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'dome',
        capabilities: { ptz: true, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '姚江大闸-闸上候潮排涝球机',
        orgName: '姚江大闸管理处',
        objectType: 'sluice',
        objectId: '14',
        objectName: '姚江大闸',
        category: '闸门/闸上下游',
        riverZoneKey: 'rz-east',
        riverZoneName: '东江区',
        townshipKey: 'town-zt',
        townshipName: '丈亭镇',
        stationCodes: ['70305000'],
        groupIds: ['grp-mainstream'],
        longitude: 121.48215,
        latitude: 29.90832,
        isFrontendVisible: true,
        isFocus: true,
        managerName: '林建军',
        remark: '姚江出海口门候潮排水重点监视',
        sceneType: 'sluice',
        status: 'enabled',
      },
      {
        id: 'CAM-YY-06',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0006',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'offline',
        selfCheckStatus: 'warning',
        selfCheckMsg: '信号中断 · 上游取流超时',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '姚江大闸-闸下外江潮位枪机',
        orgName: '姚江大闸管理处',
        objectType: 'sluice',
        objectId: '14',
        objectName: '姚江大闸',
        category: '闸门/闸上下游',
        riverZoneKey: 'rz-east',
        riverZoneName: '东江区',
        townshipKey: 'town-zt',
        townshipName: '丈亭镇',
        stationCodes: ['70305000'],
        groupIds: ['grp-mainstream'],
        longitude: 121.48520,
        latitude: 29.90618,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '林建军',
        remark: '外江潮位顶托监测点',
        sceneType: 'river',
        status: 'enabled',
      },
      {
        id: 'CAM-LV-01',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0101',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'dome',
        capabilities: { ptz: true, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '姚江干流左岸堤防-余姚城区防洪墙球机',
        orgName: '余姚市河道管理中心',
        objectType: 'levee',
        objectId: '11',
        objectName: '姚江干流左岸堤防',
        segmentKey: 'lv-1',
        segmentName: '姚江上游—余姚城区堤段',
        category: '河道断面/水尺',
        riverZoneKey: 'zone-syj',
        riverZoneName: '上姚江',
        townshipKey: 'tw-ym',
        townshipName: '阳明街道',
        stationCodes: ['70304400'],
        groupIds: ['grp-mainstream'],
        longitude: 121.15880,
        latitude: 30.04560,
        isFrontendVisible: true,
        isFocus: true,
        managerName: '吴志强',
        remark: '余姚城区段防洪墙迎水侧及余姚站水尺联动监视',
        sceneType: 'river',
        status: 'enabled',
      },
      {
        id: 'CAM-LV-02',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0102',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '姚江干流右岸堤防-丈亭低洼堤段枪机',
        orgName: '余姚市河道管理中心',
        objectType: 'levee',
        objectId: '29',
        objectName: '姚江干流右岸堤防',
        segmentKey: 'lv-3',
        segmentName: '丈亭镇沿江低洼堤段',
        category: '河道断面/水尺',
        riverZoneKey: 'zone-xyj',
        riverZoneName: '下姚江',
        townshipKey: 'tw-zt',
        townshipName: '丈亭镇',
        stationCodes: ['70311600'],
        groupIds: ['grp-mainstream'],
        longitude: 121.28150,
        latitude: 30.00980,
        isFrontendVisible: true,
        isFocus: true,
        managerName: '徐国华',
        remark: '丈亭镇沿江低洼堤段迎水坡与漫滩风险点监视',
        sceneType: 'river',
        status: 'enabled',
      },
      {
        id: 'CAM-LV-03',
        externalCode: '6682b3caa7ca4946b1ff0d943b1e0103',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '慈江右岸堤防-北渡干流堤段枪机',
        orgName: '余姚市河道管理中心',
        objectType: 'levee',
        objectId: '12',
        objectName: '慈江右岸堤防',
        segmentKey: 'lv-5',
        segmentName: '姚江下游—北渡/慈江堤段',
        category: '河道断面/水尺',
        riverZoneKey: 'zone-xyj',
        riverZoneName: '下姚江',
        townshipKey: 'tw-hmd',
        townshipName: '河姆渡镇',
        stationCodes: ['70300800'],
        groupIds: ['grp-mainstream'],
        longitude: 121.45260,
        latitude: 29.79120,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '林建军',
        remark: '姚江下游北渡及慈江汇口堤段实时水位与护岸监视',
        sceneType: 'river',
        status: 'enabled',
      },
      {
        id: 'CAM-LJ-01',
        externalCode: '6682b3caa7ca4946b1ff0d943b1ede18',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '下冯岙山塘-大坝',
        orgName: '下冯岙山塘',
        objectType: 'pond',
        objectId: 'pond-xfa',
        objectName: '下冯岙山塘',
        category: '大坝主体',
        riverZoneKey: 'rz-south',
        riverZoneName: '南部山区',
        townshipKey: 'town-lj',
        townshipName: '兰江街道',
        stationCodes: [],
        groupIds: ['grp-pond'],
        longitude: 121.101435,
        latitude: 29.986232,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '胡伟明',
        remark: '重点山塘巡查点位',
        sceneType: 'dam',
        status: 'enabled',
      },
      {
        id: 'CAM-LJ-02',
        externalCode: '6682b3caa7ca4946b1ff0d943b1ede25',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'offline',
        selfCheckStatus: 'normal',
        selfCheckMsg: '自检正常 · 设备当前离线',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '前溪湖水库-泄洪口',
        orgName: '前溪湖水库',
        objectType: 'reservoir',
        objectId: 'res-qxh',
        objectName: '前溪湖水库',
        category: '溢洪道/泄洪口',
        riverZoneKey: 'rz-upper',
        riverZoneName: '上河区',
        townshipKey: 'town-lj',
        townshipName: '兰江街道',
        stationCodes: [],
        groupIds: ['grp-pond', 'grp-spillway'],
        longitude: null,
        latitude: null,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '胡伟明',
        remark: '待在地图模式下补标坐标点位',
        sceneType: 'spillway',
        status: 'enabled',
      },
      {
        id: 'CAM-XCE-01',
        externalCode: '6682b3caa7ca4946b1ff0d943b1edf02',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 20fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '杨家路泵闸-前池枪机',
        orgName: '小曹娥镇水利站',
        objectType: 'pump',
        objectId: 'pump-yjl',
        objectName: '杨家路泵闸',
        category: '闸门/闸上下游',
        riverZoneKey: 'rz-north',
        riverZoneName: '姚北平原',
        townshipKey: 'town-xce',
        townshipName: '小曹娥镇',
        stationCodes: [],
        groupIds: ['grp-pond'],
        longitude: null,
        latitude: null,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '沈志华',
        remark: '姚北外排泵站，待补录经纬度坐标',
        sceneType: 'sluice',
        status: 'enabled',
      },
      {
        id: 'CAM-CON-01',
        externalCode: '0312357b5755449eb95e06aab0f97bda',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'dome',
        capabilities: { ptz: true, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '北排二通道-隧洞进口球机',
        orgName: '北排二通道建管处',
        objectType: 'construction',
        objectId: 'con-bp2',
        objectName: '余姚北排二通道工程',
        category: '施工关键部位',
        riverZoneKey: 'rz-north',
        riverZoneName: '姚北平原',
        townshipKey: 'town-dt',
        townshipName: '低塘街道',
        stationCodes: [],
        groupIds: ['grp-construction'],
        longitude: 121.18642,
        latitude: 30.12456,
        isFrontendVisible: true,
        isFocus: true,
        managerName: '赵建民',
        remark: '通用在建工程监控点位示例',
        sceneType: 'construction',
        status: 'enabled',
      },
      {
        id: 'CAM-CON-02',
        externalCode: '386c6f7018f541369b40d7ffea0dc2d3',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'bullet',
        capabilities: { ptz: false, playback: true, audio: false },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '码流正常 · 25fps',
        lastSyncAt: '2026-12-12 14:45:00',
        videoName: '北排二通道-拌合区2#枪机',
        orgName: '北排二通道建管处',
        objectType: 'construction',
        objectId: 'con-bp2',
        objectName: '余姚北排二通道工程',
        category: '施工关键部位',
        riverZoneKey: 'rz-north',
        riverZoneName: '姚北平原',
        townshipKey: 'town-dt',
        townshipName: '低塘街道',
        stationCodes: [],
        groupIds: ['grp-construction'],
        longitude: 121.19125,
        latitude: 30.12810,
        isFrontendVisible: false,
        isFocus: false,
        managerName: '赵建民',
        remark: '工地内部拌合站监管',
        sceneType: 'construction',
        status: 'enabled',
      },
    ]
  }

  function defaultPresets() {
    return [
      {
        id: 'preset-reservoirs',
        name: '四大水库大坝',
        scope: 'public',
        layout: 4,
        videoIds: ['CAM-SMH-01', 'CAM-LH-01', 'CAM-LB-01', 'CAM-SXK-01'],
        creator: '防洪调度科',
      },
      {
        id: 'preset-mainstream',
        name: '姚江干流与重点闸站',
        scope: 'public',
        layout: 4,
        videoIds: ['CAM-YY-01', 'CAM-YY-03', 'CAM-SS-01', 'CAM-YY-05'],
        creator: '防洪调度科',
      },
      {
        id: 'preset-spillway',
        name: '水库溢洪道巡检',
        scope: 'public',
        layout: 4,
        videoIds: ['CAM-SMH-02', 'CAM-LH-02', 'CAM-LB-02', 'CAM-LJ-02'],
        creator: '值班室',
      },
    ]
  }

  function defaultDrones() {
    return [
      {
        id: 'drone-1',
        key: 'drone-1',
        name: '1号无人机 · 姚江城区段巡航',
        group: '四明山—余姚干流',
        online: true,
        flying: true,
        star: true,
        task: '城区河道巡查',
        route: '余姚城区 → 蜀山大闸 → 丈亭',
        longitude: 121.1542,
        latitude: 30.0376,
        alt: 120,
        speed: 8.2,
        yaw: 46.2,
        heading: 135,
        clock: '14:26:08',
        duration: '00:18:42',
        dist: 6.4,
        battery: 78,
        dockId: 'dock-city',
        status: '巡航中',
      },
      {
        id: 'drone-smh',
        key: 'drone-smh',
        name: '2号无人机 · 四明湖库岸复核',
        group: '四明湖库区',
        online: true,
        flying: true,
        star: true,
        task: '库区堤防巡查',
        route: '大坝右岸 → 梁弄溢洪道',
        longitude: 121.0784,
        latitude: 29.9682,
        alt: 86,
        speed: 6.4,
        yaw: 12.0,
        heading: 210,
        clock: '14:26:11',
        duration: '00:09:15',
        dist: 3.1,
        battery: 64,
        dockId: 'dock-smh',
        status: '巡航中',
      },
      {
        id: 'drone-standby',
        key: 'drone-standby',
        name: '3号无人机 · 北排二通道备勤机',
        group: '姚西北排涝',
        online: true,
        flying: false,
        star: false,
        task: '机场待命',
        route: '陶家路闸 — 临海浦闸备飞',
        longitude: 120.9760,
        latitude: 30.2380,
        alt: 0,
        speed: 0,
        yaw: null,
        heading: null,
        clock: '—',
        duration: '—',
        dist: 0,
        battery: 100,
        dockId: 'dock-bp',
        status: '机场待命',
      },
      {
        id: 'drone-south',
        key: 'drone-south',
        name: '4号无人机 · 南岸险段监测机',
        group: '姚江下游堤防',
        online: false,
        flying: false,
        star: false,
        task: '离线检修',
        route: '北渡 — 慈江大闸',
        longitude: 121.4520,
        latitude: 29.9180,
        alt: 0,
        speed: 0,
        yaw: null,
        heading: null,
        clock: '—',
        duration: '—',
        dist: 0,
        battery: 42,
        dockId: '',
        status: '离线',
      },
    ]
  }

  function defaultDocks() {
    return [
      {
        id: 'dock-city',
        name: '城区机场',
        droneId: 'drone-1',
        longitude: 121.1560,
        latitude: 30.0391,
        windDir: '东北',
        wind: '3.2',
        rain: '0.0',
        charge: '充电中',
        ac: '制冷',
        env: '正常',
        altEnv: '正常',
        altLng: '121.1572',
        altLat: '30.0404',
        sn: 'DOCK-YY-01',
      },
      {
        id: 'dock-smh',
        name: '四明湖机场',
        droneId: 'drone-smh',
        longitude: 121.0761,
        latitude: 29.9704,
        windDir: '东',
        wind: '4.6',
        rain: '0.4',
        charge: '未充电',
        ac: '待机',
        env: '正常',
        altEnv: '正常',
        altLng: '121.0770',
        altLat: '29.9718',
        sn: 'DOCK-SMH-02',
      },
      {
        id: 'dock-bp',
        name: '北排二通道机场',
        droneId: 'drone-standby',
        longitude: 120.9760,
        latitude: 30.2380,
        windDir: '偏北',
        wind: '5.1',
        rain: '0.8',
        charge: '满电待命',
        ac: '除湿',
        env: '正常',
        altEnv: '正常',
        altLng: '120.9775',
        altLat: '30.2392',
        sn: 'DOCK-BP-03',
      },
    ]
  }

  const LEGACY_ZONE_KEY_MAP = {
    'rz-south': '南部山区',
    'rz-upper': '上姚江',
    'rz-mid': '上姚江',
    'rz-east': '下姚江',
    'rz-north': '姚西北区',
    '上河区': '上姚江',
    '姚江干流片': '上姚江',
    '东江区': '下姚江',
    '姚北平原': '姚西北区',
  }

  const LEGACY_TOWN_KEY_MAP = {
    'town-lz': 'tw-lz',
    'town-fs': 'tw-fs',
    'town-lj': 'tw-lj',
    'town-ym': 'tw-ym',
    'town-dt': 'tw-dt',
    'town-lx': 'tw-lx',
    'town-hjb': 'tw-hjb',
    'town-xce': 'tw-xce',
    'town-sm': 'tw-sm',
    'town-mz': 'tw-mz',
    'town-zt': 'tw-zt',
    'town-sqs': 'tw-sqs',
    'town-hmd': 'tw-hmd',
    'town-dy': 'tw-dy',
    'town-lb': 'tw-lb',
    'town-ln': 'tw-ln',
    'town-dl': 'tw-dl',
    'town-sms': 'tw-sms',
    'town-lt': 'tw-lt',
  }

  function resolveStationName(code) {
    const c = String(code || '')
    if (!c) return ''
    const opts = stationOptions()
    const hit = opts.find((s) => String(s.value) === c)
    return hit ? (hit.name || hit.label) : c
  }

  function resolveLeveeSegmentName(leveeId, segmentKey, fallbackName) {
    const sk = String(segmentKey || '').trim()
    if (!sk) return ''
    if (global.EngineeringArchive && typeof global.EngineeringArchive.segmentsOf === 'function' && leveeId) {
      const segs = global.EngineeringArchive.segmentsOf(String(leveeId)) || []
      const hit = segs.find((s) => s && String(s.key) === sk)
      if (hit && hit.segment) return hit.segment
    }
    return String(fallbackName || '').trim() || sk
  }

  function leveeSegmentOptions(leveeId) {
    const id = String(leveeId || '').trim()
    if (!id) return []
    if (global.EngineeringArchive && typeof global.EngineeringArchive.segmentsOf === 'function') {
      return (global.EngineeringArchive.segmentsOf(id) || [])
        .filter((s) => s && s.key)
        .map((s) => ({
          value: String(s.key),
          label: s.segment || String(s.key),
          stakes: `${s.startStake || '—'}—${s.endStake || '—'}`,
        }))
    }
    return []
  }

  function bindingDisplayLabel(b) {
    if (!b) return ''
    const base = b.objectName || b.objectId || ''
    if (b.objectType === 'levee' && b.segmentKey) {
      const segName = resolveLeveeSegmentName(b.objectId, b.segmentKey, b.segmentName)
      return segName ? `${base} · ${segName}` : base
    }
    return base
  }

  function syncCamBindings(cam) {
    if (!cam || typeof cam !== 'object') return cam
    const rawList = Array.isArray(cam.bindings) ? cam.bindings : []
    const uniq = []
    const seen = new Set()
    rawList.forEach((b) => {
      if (!b || (!b.objectId && !b.objectName)) return
      const ot = b.objectType || 'other'
      const oid = b.objectId != null ? String(b.objectId) : ''
      const oname = b.objectName ? String(b.objectName).trim() : (oid ? resolveStationName(oid) : '')
      if (!oid && !oname) return
      const segKey = ot === 'levee' && b.segmentKey ? String(b.segmentKey).trim() : ''
      const segName = segKey ? resolveLeveeSegmentName(oid, segKey, b.segmentName) : ''
      const sig = ot === 'levee' ? `${ot}:${oid || oname}:${segKey}` : `${ot}:${oid || oname}`
      if (seen.has(sig)) return
      seen.add(sig)
      const entry = { objectType: ot, objectId: oid, objectName: oname || oid }
      if (segKey) {
        entry.segmentKey = segKey
        entry.segmentName = segName
      }
      uniq.push(entry)
    })
    cam.bindings = uniq
    const primary = uniq[0] || null
    cam.objectType = primary ? primary.objectType : (cam.objectType || 'other')
    cam.objectId = primary ? primary.objectId : ''
    cam.objectName = primary ? primary.objectName : ''
    if (primary && primary.objectType === 'levee' && primary.segmentKey) {
      cam.segmentKey = primary.segmentKey
      cam.segmentName = primary.segmentName || ''
    } else {
      delete cam.segmentKey
      delete cam.segmentName
    }
    cam.stationCodes = uniq.filter((b) => b.objectType === 'station' && b.objectId).map((b) => b.objectId)
    return cam
  }

  function cameraBindings(cam) {
    if (!cam || typeof cam !== 'object') return []
    if (Array.isArray(cam.bindings) && cam.bindings.length) return cam.bindings
    const list = []
    if (cam.objectName || cam.objectId) {
      const entry = {
        objectType: cam.objectType || 'other',
        objectId: cam.objectId != null ? String(cam.objectId) : '',
        objectName: cam.objectName || String(cam.objectId),
      }
      if (entry.objectType === 'levee' && cam.segmentKey) {
        entry.segmentKey = String(cam.segmentKey)
        entry.segmentName = resolveLeveeSegmentName(entry.objectId, cam.segmentKey, cam.segmentName)
      }
      list.push(entry)
    }
    if (Array.isArray(cam.stationCodes)) {
      cam.stationCodes.forEach((code) => {
        const c = String(code || '')
        if (!c) return
        if (!list.some((b) => b.objectType === 'station' && b.objectId === c)) {
          list.push({ objectType: 'station', objectId: c, objectName: resolveStationName(c) })
        }
      })
    }
    return list
  }

  function normalizeCamera(cam) {
    if (!cam || typeof cam !== 'object') return cam
    const zones = riverZoneOptions()
    const towns = townshipOptions()

    const zTargetName = LEGACY_ZONE_KEY_MAP[cam.riverZoneKey] || LEGACY_ZONE_KEY_MAP[cam.riverZoneName] || cam.riverZoneName || ''
    const zHit = zones.find((z) => z.value === cam.riverZoneKey)
      || zones.find((z) => z.label === zTargetName || z.label === cam.riverZoneName)
    if (zHit) {
      cam.riverZoneKey = zHit.value
      cam.riverZoneName = zHit.label
    }

    const tMappedKey = LEGACY_TOWN_KEY_MAP[cam.townshipKey] || cam.townshipKey
    const tHit = towns.find((t) => t.value === tMappedKey)
      || towns.find((t) => t.label === cam.townshipName)
    if (tHit) {
      cam.townshipKey = tHit.value
      cam.townshipName = tHit.label
    }
    // 修正历史缓存中姚江大闸误绑为蜀山大闸(id=5)的数据，以及四明湖主坝球机误绑余姚站(70304400)的数据
    if ((cam.id === 'CAM-YY-05' || cam.id === 'CAM-YY-06' || cam.objectName === '姚江大闸') && String(cam.objectId) === '5') {
      cam.objectId = '14'
    }
    if (cam.id === 'CAM-SMH-01') {
      if (Array.isArray(cam.stationCodes)) {
        cam.stationCodes = cam.stationCodes.map((c) => (String(c) === '70304400' ? '70305900' : c))
      }
      if (Array.isArray(cam.bindings)) {
        cam.bindings.forEach((b) => {
          if (b && b.objectType === 'station' && String(b.objectId) === '70304400') {
            b.objectId = '70305900'
            b.objectName = '四明湖'
          }
        })
      }
    }
    if (Array.isArray(cam.bindings)) {
      cam.bindings.forEach((b) => {
        if (b && b.objectType === 'sluice' && b.objectName === '姚江大闸' && String(b.objectId) === '5') {
          b.objectId = '14'
        }
      })
    }
    if (!Array.isArray(cam.bindings) || !cam.bindings.length) {
      cam.bindings = cameraBindings(cam)
    }
    syncCamBindings(cam)
    return cam
  }

  const LEGACY_LEVEE_SEG_PATCH = {
    'CAM-LV-01': { objectId: '11', objectName: '姚江干流左岸堤防', segmentKey: 'lv-1', segmentName: '姚江上游—余姚城区堤段' },
    'CAM-LV-02': { objectId: '29', objectName: '姚江干流右岸堤防', segmentKey: 'lv-3', segmentName: '丈亭镇沿江低洼堤段' },
    'CAM-LV-03': { objectId: '12', objectName: '慈江右岸堤防', segmentKey: 'lv-5', segmentName: '姚江下游—北渡/慈江堤段', videoName: '慈江右岸堤防-北渡干流堤段枪机' },
  }

  function migrateLeveeSegmentSeeds(store) {
    if (!store || store.leveeSegmentMigrated || !Array.isArray(store.cameras)) return false
    let changed = false
    store.cameras.forEach((cam) => {
      if (!cam) return
      // 统一修正历史缓存中的「慈江北岸堤防」名称错位
      if (cam.objectName === '慈江北岸堤防') {
        cam.objectName = '慈江右岸堤防'
        changed = true
      }
      if (cam.videoName && cam.videoName.indexOf('慈江北岸堤防') !== -1) {
        cam.videoName = cam.videoName.replace(/慈江北岸堤防/g, '慈江右岸堤防')
        changed = true
      }
      if (Array.isArray(cam.bindings)) {
        cam.bindings.forEach((b) => {
          if (b && b.objectType === 'levee' && (b.objectName === '慈江北岸堤防' || String(b.objectId) === '12')) {
            if (b.objectName === '慈江北岸堤防') {
              b.objectName = '慈江右岸堤防'
              changed = true
            }
          }
        })
      }
      const patch = LEGACY_LEVEE_SEG_PATCH[cam.id]
      if (!patch) return
      if (patch.videoName && cam.videoName === '慈江北岸堤防-北渡干流堤段枪机') {
        cam.videoName = patch.videoName
        changed = true
      }
      const binds = Array.isArray(cam.bindings) && cam.bindings.length ? cam.bindings : cameraBindings(cam)
      const hasAnySeg = binds.some((b) => b && b.objectType === 'levee' && String(b.objectId) === patch.objectId && b.segmentKey)
      if (!hasAnySeg) {
        let hit = false
        binds.forEach((b) => {
          if (b && b.objectType === 'levee' && String(b.objectId) === patch.objectId && !b.segmentKey) {
            b.objectName = patch.objectName
            b.segmentKey = patch.segmentKey
            b.segmentName = patch.segmentName
            hit = true
            changed = true
          }
        })
        if (hit) cam.bindings = binds
      }
    })
    store.leveeSegmentMigrated = true
    return changed || true
  }

  function buildSeed() {
    return {
      version: STORE_VERSION,
      leveeSegmentMigrated: true,
      lastPlatformSyncAt: '2026-12-12 14:45:00',
      syncedBonus: false,
      groups: defaultGroups(),
      cameras: defaultCameras().map(normalizeCamera),
      presets: defaultPresets(),
      drones: defaultDrones(),
      docks: defaultDocks(),
    }
  }

  function load() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && Array.isArray(parsed.cameras) && Array.isArray(parsed.groups)) {
          if (!Array.isArray(parsed.presets)) parsed.presets = defaultPresets()
          if (!Array.isArray(parsed.drones) || !parsed.drones.length) parsed.drones = defaultDrones()
          if (!Array.isArray(parsed.docks) || !parsed.docks.length) parsed.docks = defaultDocks()
          // 自动补齐新增种子摄像头（如堤防及断面补齐点位），不覆盖已有编辑
          const existingIds = new Set(parsed.cameras.map((c) => c && c.id).filter(Boolean))
          let patched = false
          defaultCameras().forEach((seedCam) => {
            if (seedCam && seedCam.id && !existingIds.has(seedCam.id)) {
              parsed.cameras.push(clone(seedCam))
              existingIds.add(seedCam.id)
              patched = true
            }
          })
          if (migrateLeveeSegmentSeeds(parsed)) patched = true
          parsed.cameras.forEach(normalizeCamera)
          if (patched) save(parsed)
          return parsed
        }
      }
    } catch (_) {
      /* ignore */
    }
    const seed = buildSeed()
    save(seed)
    return seed
  }

  function save(store) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
    } catch (_) {
      /* ignore */
    }
    return store
  }

  function isLocated(cam) {
    return (
      cam &&
      cam.longitude !== null &&
      cam.longitude !== '' &&
      cam.longitude !== undefined &&
      cam.latitude !== null &&
      cam.latitude !== '' &&
      cam.latitude !== undefined &&
      Number.isFinite(Number(cam.longitude)) &&
      Number.isFinite(Number(cam.latitude)) &&
      !(Number(cam.longitude) === 0 && Number(cam.latitude) === 0)
    )
  }

  function objectTypeLabel(type) {
    const hit = OBJECT_TYPES.find((t) => t.value === type)
    return hit ? hit.label : type || '其他'
  }

  function objectTypeColor(type) {
    const hit = OBJECT_TYPES.find((t) => t.value === type)
    return hit ? hit.color : 'gray'
  }

  function deviceTypeLabel(type) {
    const hit = DEVICE_TYPES.find((t) => t.value === type)
    return hit ? hit.label : type || '枪机'
  }

  // 从视频聚合平台增量同步：仅更新上游只读字段，不覆盖业务侧维护的绑定与名称
  function syncFromAggregationPlatform(store) {
    const stamp = nowText()
    let updatedCount = 0
    let addedCount = 0
    store.cameras.forEach((cam) => {
      cam.lastSyncAt = stamp
      updatedCount += 1
    })
    if (!store.syncedBonus) {
      store.syncedBonus = true
      store.cameras.unshift({
        id: 'CAM-AGG-HMD-01',
        externalCode: '33028100001320009901',
        sourcePlatform: SOURCE_PLATFORM,
        deviceType: 'panoramic',
        capabilities: { ptz: true, playback: true, audio: true },
        onlineStatus: 'online',
        selfCheckStatus: 'normal',
        selfCheckMsg: '新接入设备 · 码流正常 · 25fps',
        lastSyncAt: stamp,
        videoName: '河姆渡断面-全景球机（新同步）',
        orgName: '余姚市水文站',
        objectType: 'section',
        objectId: 'sec-yj-08',
        objectName: '河姆渡断面',
        category: '河道断面/水尺',
        riverZoneKey: 'zone-xyj',
        riverZoneName: '下姚江',
        townshipKey: 'tw-hmd',
        townshipName: '河姆渡镇',
        stationCodes: ['7031BG92'],
        groupIds: ['grp-mainstream'],
        longitude: 121.35124,
        latitude: 29.96348,
        isFrontendVisible: true,
        isFocus: false,
        managerName: '待指定',
        remark: '由视频聚合平台增量同步接入，请核对业务绑定',
        sceneType: 'river',
        status: 'enabled',
      })
      addedCount = 1
    }
    store.lastPlatformSyncAt = stamp
    save(store)
    return { stamp, updatedCount, addedCount }
  }

  // 为视频监控墙提供「实时水雨情要素叠加 (OSD)」模拟数据，按关联测站/工程自动匹配指标
  const TELEMETRY_TABLE = {
    '1': { title: '四明湖水库', items: [{ k: '库水位', v: '15.42 m', tone: 'danger', badge: '超汛限 +0.14' }, { k: '出库流量', v: '92 m³/s' }, { k: '近1h雨量', v: '18.5 mm' }] },
    '2': { title: '梁辉水库', items: [{ k: '库水位', v: '41.28 m', tone: 'normal', badge: '低于汛限' }, { k: '出库流量', v: '38 m³/s' }, { k: '近1h雨量', v: '12.0 mm' }] },
    '4': { title: '陆埠水库', items: [{ k: '库水位', v: '46.32 m', tone: 'warning', badge: '超汛限 +0.13' }, { k: '出库流量', v: '26 m³/s' }, { k: '近1h雨量', v: '15.2 mm' }] },
    '13': { title: '双溪口水库', items: [{ k: '库水位', v: '59.86 m', tone: 'normal', badge: '正常' }, { k: '出库流量', v: '44 m³/s' }, { k: '近1h雨量', v: '14.6 mm' }] },
    '7030BG08': { title: '永思桥站', items: [{ k: '当前水位', v: '2.74 m', tone: 'warning', badge: '超警戒 +0.04' }, { k: '近1h雨量', v: '11.4 mm' }] },
    '70304100': { title: '开丰桥站', items: [{ k: '当前水位', v: '2.88 m', tone: 'warning', badge: '超警戒 +0.08' }, { k: '近1h雨量', v: '14.2 mm' }] },
    '70304700': { title: '蜀山大闸', items: [{ k: '闸上/闸下', v: '2.96 / 2.41 m', tone: 'warning', badge: '超警戒' }, { k: '闸门开度', v: '3孔全开 · 185 m³/s' }] },
    '70311600': { title: '丈亭站', items: [{ k: '当前水位', v: '2.65 m', tone: 'normal', badge: '警戒以下' }, { k: '近1h雨量', v: '9.8 mm' }] },
    '70305000': { title: '姚江大闸', items: [{ k: '闸上/外江潮', v: '2.48 / 1.82 m', tone: 'normal', badge: '候潮抢排中' }, { k: '排涝流量', v: '220 m³/s' }] },
    '7031BG92': { title: '河姆渡站', items: [{ k: '当前水位', v: '2.54 m', tone: 'normal', badge: '正常' }, { k: '近1h雨量', v: '8.4 mm' }] },
  }

  function telemetryFor(cam) {
    if (!cam) return null
    if (Array.isArray(cam.stationCodes) && cam.stationCodes.length) {
      for (const code of cam.stationCodes) {
        if (TELEMETRY_TABLE[code]) {
          return { ...TELEMETRY_TABLE[code], observedAt: '14:45' }
        }
      }
    }
    if (cam.objectId && TELEMETRY_TABLE[cam.objectId]) {
      return { ...TELEMETRY_TABLE[cam.objectId], observedAt: '14:45' }
    }
    return null
  }

  function riverZoneOptions() {
    const fallback = [
      { value: 'zone-yxb', label: '姚西北区' },
      { value: 'zone-xyj', label: '下姚江' },
      { value: 'zone-sms', label: '四明山区' },
      { value: 'zone-nbs', label: '南部山区' },
      { value: 'zone-xsh', label: '西上河区' },
      { value: 'zone-syj', label: '上姚江' },
    ]
    if (global.SpatialArchive && global.SpatialArchive.data && Array.isArray(global.SpatialArchive.data.riverZones)) {
      const list = global.SpatialArchive.data.riverZones
        .filter((z) => z.status !== 'disabled')
        .map((z) => ({ value: z.key, label: z.name }))
      if (list.length) return list
    }
    return fallback
  }

  function townshipOptions() {
    const fallback = [
      { value: 'tw-lj', label: '兰江街道' },
      { value: 'tw-lz', label: '梨洲街道' },
      { value: 'tw-ym', label: '阳明街道' },
      { value: 'tw-fs', label: '凤山街道' },
      { value: 'tw-dt', label: '低塘街道' },
      { value: 'tw-lx', label: '朗霞街道' },
      { value: 'tw-ln', label: '梁弄镇' },
      { value: 'tw-lb', label: '陆埠镇' },
      { value: 'tw-dl', label: '大岚镇' },
      { value: 'tw-sms', label: '四明山镇' },
      { value: 'tw-dy', label: '大隐镇' },
      { value: 'tw-mz', label: '马渚镇' },
      { value: 'tw-xce', label: '小曹娥镇' },
      { value: 'tw-sm', label: '泗门镇' },
      { value: 'tw-zt', label: '丈亭镇' },
      { value: 'tw-hmd', label: '河姆渡镇' },
      { value: 'tw-sqs', label: '三七市镇' },
      { value: 'tw-hjb', label: '黄家埠镇' },
      { value: 'tw-lt', label: '鹿亭乡' },
    ]
    if (global.SpatialArchive && global.SpatialArchive.data && Array.isArray(global.SpatialArchive.data.townships)) {
      const list = global.SpatialArchive.data.townships
        .filter((t) => t.status !== 'disabled')
        .map((t) => ({ value: t.key, label: t.name }))
      if (list.length) return list
    }
    return fallback
  }

  function stationOptions() {
    const fallback = [
      { value: '7030BG08', label: '永思桥（7030BG08）', name: '永思桥', basin: '西上河区', town: '马渚镇' },
      { value: '70304100', label: '开丰桥（70304100）', name: '开丰桥', basin: '上姚江', town: '兰江街道' },
      { value: '70304400', label: '余姚（70304400）', name: '余姚', basin: '上姚江', town: '阳明街道' },
      { value: '70304700', label: '蜀山大闸上（70304700）', name: '蜀山大闸上', basin: '上姚江', town: '兰江街道' },
      { value: '70304701', label: '蜀山大闸下（70304701）', name: '蜀山大闸下', basin: '下姚江', town: '丈亭镇' },
      { value: '70311600', label: '丈亭（70311600）', name: '丈亭', basin: '下姚江', town: '丈亭镇' },
      { value: '7031BG92', label: '河姆渡（7031BG92）', name: '河姆渡', basin: '下姚江', town: '河姆渡镇' },
      { value: '70305000', label: '姚江大闸上（70305000）', name: '姚江大闸上', basin: '下姚江', town: '河姆渡镇' },
    ]
    if (global.MonitoringPrepStore && typeof global.MonitoringPrepStore.loadStations === 'function') {
      const loaded = global.MonitoringPrepStore.loadStations([])
      if (Array.isArray(loaded) && loaded.length) {
        return loaded
          .filter((s) => s && s.deleted !== true)
          .map((s) => ({
            value: s.code,
            label: (s.name || s.code) + '（' + s.code + '）',
            name: s.name || s.code,
            basin: s.basin || '',
            town: s.town || '',
          }))
      }
    }
    return fallback
  }

  function engineeringOptionsByType(objectType) {
    if (objectType === 'station') {
      return stationOptions()
    }
    if (global.EngineeringArchive && typeof global.EngineeringArchive.loadActive === 'function') {
      if (['reservoir', 'sluice', 'pump', 'levee'].includes(objectType)) {
        const list = global.EngineeringArchive.loadActive().filter((e) => e.type === objectType)
        if (list.length) {
          return list.map((e) => ({ value: String(e.id), label: e.name, org: e.manageUnit || '' }))
        }
      }
    }
    if (objectType === 'section' && global.SpatialArchive && global.SpatialArchive.data && Array.isArray(global.SpatialArchive.data.sections)) {
      return global.SpatialArchive.data.sections.map((s) => ({ value: s.key, label: s.name, org: '余姚市水文站' }))
    }
    const extras = {
      pond: [
        { value: 'pond-xfa', label: '下冯岙山塘', org: '下冯岙山塘' },
        { value: 'pond-ls', label: '雷山山塘', org: '雷山山塘' },
      ],
      construction: [
        { value: 'con-bp2', label: '余姚北排二通道工程', org: '北排二通道建管处' },
        { value: 'con-yj-bank', label: '姚江干流堤防加固工程', org: '市水利工程建管中心' },
      ],
    }
    return extras[objectType] || []
  }

  function catalogForSelect(includeDisabled) {
    const store = load()
    const cams = Array.isArray(store && store.cameras) ? store.cameras : []
    return cams
      .filter((cam) => cam && (includeDisabled || cam.status !== 'disabled'))
      .map((cam) => ({
        id: cam.id,
        name: cam.videoName || cam.name || cam.id,
        position: cam.category || cam.objectName || '现场监控',
        online: cam.onlineStatus === 'online',
        status: cam.status || 'enabled',
        isFrontendVisible: cam.isFrontendVisible !== false,
        objectType: cam.objectType || '',
        objectId: cam.objectId != null ? String(cam.objectId) : '',
        objectName: cam.objectName || '',
        category: cam.category || '',
        stationCodes: Array.isArray(cam.stationCodes) ? cam.stationCodes.map(String) : [],
        bindings: cameraBindings(cam),
        ptz: Boolean(cam.capabilities && cam.capabilities.ptz),
        remark: cam.remark || '',
        longitude: cam.longitude,
        latitude: cam.latitude,
      }))
  }

  function resolveByIds(ids, includeDisabled) {
    if (!Array.isArray(ids) || !ids.length) return []
    const catalog = catalogForSelect(includeDisabled)
    const map = {}
    catalog.forEach((c) => { map[c.id] = c })
    const seen = new Set()
    const out = []
    ids.forEach((id) => {
      const k = String(id || '')
      if (!k || seen.has(k) || !map[k]) return
      seen.add(k)
      out.push({ ...map[k] })
    })
    return out
  }

  function idsForObject(objectType, objectId, objectName) {
    const ot = String(objectType || '')
    const oid = String(objectId || '')
    const onm = String(objectName || '')
    if (!ot) return []
    return catalogForSelect()
      .filter((cam) => {
        const binds = Array.isArray(cam.bindings) ? cam.bindings : []
        return binds.some((b) => {
          if (!b || b.objectType !== ot) return false
          if (oid && String(b.objectId) === oid) return true
          if (!oid && onm && b.objectName === onm) return true
          return false
        })
      })
      .map((cam) => cam.id)
  }

  function syncObjectCameras(objectType, objectId, objectName, cameraIds) {
    const ot = String(objectType || '')
    const oid = String(objectId || '')
    if (!ot || !oid) return
    const store = load()
    const targetSet = new Set((Array.isArray(cameraIds) ? cameraIds : []).map((x) => String(x || '')).filter(Boolean))
    let changed = false
    ;(store.cameras || []).forEach((cam) => {
      if (!cam || !cam.id) return
      const binds = cameraBindings(cam)
      const hasHit = binds.some((b) => b && b.objectType === ot && String(b.objectId) === oid)
      if (targetSet.has(cam.id) && !hasHit) {
        binds.push({ objectType: ot, objectId: oid, objectName: objectName || oid })
        cam.bindings = binds
        syncCamBindings(cam)
        changed = true
      } else if (!targetSet.has(cam.id) && hasHit) {
        const nextBinds = binds.filter((b) => !(b && b.objectType === ot && String(b.objectId) === oid))
        cam.bindings = nextBinds
        if (!nextBinds.length) {
          cam.objectType = 'other'
          cam.objectId = ''
          cam.objectName = ''
          cam.stationCodes = []
        } else {
          syncCamBindings(cam)
        }
        changed = true
      }
    })
    if (changed) save(store)
  }

  function leveeBindingsForArchive(archiveId) {
    const oid = String(archiveId || '')
    const commonIds = []
    const segmentMap = {}
    const rows = []
    if (!oid) return { commonIds, segmentMap, rows }
    catalogForSelect(true).forEach((cam) => {
      const binds = Array.isArray(cam.bindings) ? cam.bindings : []
      binds.forEach((b) => {
        if (!b || b.objectType !== 'levee' || String(b.objectId) !== oid) return
        if (b.segmentKey) {
          const sk = String(b.segmentKey)
          if (!segmentMap[sk]) segmentMap[sk] = []
          if (segmentMap[sk].indexOf(cam.id) === -1) segmentMap[sk].push(cam.id)
          rows.push({
            camera: cam,
            scopeType: 'segment',
            segmentKey: sk,
            segmentName: resolveLeveeSegmentName(oid, sk, b.segmentName),
          })
        } else {
          if (commonIds.indexOf(cam.id) === -1) commonIds.push(cam.id)
          rows.push({
            camera: cam,
            scopeType: 'common',
            segmentKey: '',
            segmentName: '整条堤防通用',
          })
        }
      })
    })
    return { commonIds, segmentMap, rows }
  }

  function syncLeveeCameras(archiveId, archiveName, config) {
    const oid = String(archiveId || '')
    if (!oid) return
    const cfg = config || {}
    const commonSet = new Set((Array.isArray(cfg.commonIds) ? cfg.commonIds : []).map(String).filter(Boolean))
    const segMap = cfg.segmentMap || {}
    const segNameMap = cfg.segmentNameMap || {}
    const segKeys = Object.keys(segMap)
    const segSetMap = {}
    segKeys.forEach((sk) => {
      segSetMap[sk] = new Set((Array.isArray(segMap[sk]) ? segMap[sk] : []).map(String).filter(Boolean))
    })
    const store = load()
    let changed = false
    ;(store.cameras || []).forEach((cam) => {
      if (!cam || !cam.id) return
      const binds = cameraBindings(cam)
      const kept = binds.filter((b) => !(b && b.objectType === 'levee' && String(b.objectId) === oid))
      const added = []
      if (commonSet.has(cam.id)) {
        added.push({ objectType: 'levee', objectId: oid, objectName: archiveName || oid })
      }
      segKeys.forEach((sk) => {
        if (segSetMap[sk].has(cam.id)) {
          added.push({
            objectType: 'levee',
            objectId: oid,
            objectName: archiveName || oid,
            segmentKey: sk,
            segmentName: segNameMap[sk] || resolveLeveeSegmentName(oid, sk, ''),
          })
        }
      })
      const prevSig = JSON.stringify(binds)
      const nextBinds = kept.concat(added)
      if (JSON.stringify(nextBinds) !== prevSig) {
        cam.bindings = nextBinds
        if (!nextBinds.length) {
          cam.objectType = 'other'
          cam.objectId = ''
          cam.objectName = ''
          cam.stationCodes = []
          delete cam.segmentKey
          delete cam.segmentName
        } else {
          syncCamBindings(cam)
        }
        changed = true
      }
    })
    if (changed) save(store)
  }

  function removeLeveeSegmentBindings(archiveId, segmentKey) {
    const oid = String(archiveId || '')
    const sk = String(segmentKey || '')
    if (!oid || !sk) return
    const store = load()
    let changed = false
    ;(store.cameras || []).forEach((cam) => {
      if (!cam) return
      const binds = cameraBindings(cam)
      const next = binds.filter((b) => !(b && b.objectType === 'levee' && String(b.objectId) === oid && String(b.segmentKey || '') === sk))
      if (next.length !== binds.length) {
        cam.bindings = next
        if (!next.length) {
          cam.objectType = 'other'
          cam.objectId = ''
          cam.objectName = ''
          cam.stationCodes = []
          delete cam.segmentKey
          delete cam.segmentName
        } else {
          syncCamBindings(cam)
        }
        changed = true
      }
    })
    if (changed) save(store)
  }

  function camerasForObject(opts) {
    const o = opts || {}
    const ot = String(o.objectType || '')
    const oid = o.objectId != null ? String(o.objectId) : ''
    const oname = String(o.objectName || '')
    const segKey = o.segmentKey != null ? String(o.segmentKey).trim() : ''
    const codeSet = new Set((o.stationCodes || []).map((c) => String(c || '')).filter(Boolean))
    const secSet = new Set((o.sectionKeys || []).map((s) => String(s || '')).filter(Boolean))
    const catalog = catalogForSelect()
    const byId = {}
    catalog.forEach((c) => { byId[c.id] = c })
    const out = []
    const seen = new Set()
    const push = (c) => {
      if (!c || !c.id || seen.has(c.id)) return
      seen.add(c.id)
      out.push({ ...c })
    }

    // 堤防分段精确查询：本堤段专属视频 → 整条堤防通用视频 → 本堤段关联断面/测站视频（不串入同工程下其他堤段专属视频）
    if (ot === 'levee' && segKey) {
      catalog.forEach((cam) => {
        const binds = Array.isArray(cam.bindings) ? cam.bindings : []
        if (binds.some((b) => b && b.objectType === 'levee' && (!oid || String(b.objectId) === oid) && String(b.segmentKey || '') === segKey)) {
          push(cam)
        }
      })
      catalog.forEach((cam) => {
        const binds = Array.isArray(cam.bindings) ? cam.bindings : []
        if (binds.some((b) => b && b.objectType === 'levee' && oid && String(b.objectId) === oid && !b.segmentKey)) {
          push(cam)
        }
      })
      catalog.forEach((cam) => {
        const binds = Array.isArray(cam.bindings) ? cam.bindings : []
        const hitRel = binds.some((b) => {
          if (!b) return false
          if (secSet.size && b.objectType === 'section' && secSet.has(String(b.objectId))) return true
          if (codeSet.size && b.objectType === 'station' && codeSet.has(String(b.objectId))) return true
          return false
        })
        if (hitRel) {
          push(cam)
          return
        }
        if (codeSet.size && Array.isArray(cam.stationCodes) && cam.stationCodes.some((c) => codeSet.has(String(c)))) {
          push(cam)
        }
      })
      return out
    }

    if (Array.isArray(o.explicitIds) && o.explicitIds.length) {
      o.explicitIds.forEach((id) => push(byId[String(id)]))
    }
    if (o.strictExplicit) return out
    catalog.forEach((cam) => {
      const binds = Array.isArray(cam.bindings) ? cam.bindings : []
      const hitObj = binds.some((b) => {
        if (!b) return false
        if (ot && oid && b.objectType === ot && String(b.objectId) === oid) return true
        if (ot && !oid && oname && b.objectType === ot && b.objectName === oname) return true
        if (secSet.size && b.objectType === 'section' && secSet.has(String(b.objectId))) return true
        if (codeSet.size && b.objectType === 'station' && codeSet.has(String(b.objectId))) return true
        return false
      })
      if (hitObj) {
        push(cam)
        return
      }
      if (!ot && oname && cam.objectName && (cam.objectName === oname || cam.objectName.indexOf(oname) !== -1)) {
        push(cam)
        return
      }
      if (codeSet.size && Array.isArray(cam.stationCodes) && cam.stationCodes.some((c) => codeSet.has(String(c)))) {
        push(cam)
      }
    })
    return out
  }

  global.VideoStore = {
    STORAGE_KEY,
    SOURCE_PLATFORM,
    OBJECT_TYPES,
    DEVICE_TYPES,
    VIDEO_CATEGORIES,
    clone,
    nowText,
    load,
    save,
    isLocated,
    objectTypeLabel,
    objectTypeColor,
    deviceTypeLabel,
    syncFromAggregationPlatform,
    syncCamBindings,
    cameraBindings,
    leveeSegmentOptions,
    bindingDisplayLabel,
    leveeBindingsForArchive,
    syncLeveeCameras,
    removeLeveeSegmentBindings,
    catalogForSelect,
    resolveByIds,
    idsForObject,
    syncObjectCameras,
    camerasForObject,
    telemetryFor,
    riverZoneOptions,
    townshipOptions,
    stationOptions,
    engineeringOptionsByType,
    defaultDrones,
    defaultDocks,
  }
})(window)
