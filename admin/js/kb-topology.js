;(function () {
  const channels = [
    { key: 'C01', name: '一大三中水库群', pattern: '南蓄' },
    { key: 'C02', name: '瑶街弄西分', pattern: '西分' },
    { key: 'C03', name: '北排二通道', pattern: '北排' },
    { key: 'C04', name: '姚江干流东排', pattern: '东泄' },
    { key: 'C05', name: '姚江二通道（慈江）', pattern: '东泄' },
    { key: 'C06', name: '城区及圩区排涝', pattern: '中疏、低围、强排' },
    { key: 'C07', name: '上虞方向关联', pattern: '上游边界' },
    { key: 'TIDE', name: '潮位监测', pattern: '监测节点' },
  ]

  function node(partial) {
    return Object.assign(
      {
        alias: '',
        region: '',
        pattern: '',
        role: '',
        access: 'associated',
        src: '',
        channels: [],
        order: {},
      },
      partial
    )
  }

  const nodes = [
    node({ id: 'R01', name: '四明湖水库', type: '水库', region: '余姚南部；永思桥上游侧', pattern: '南蓄', role: '预泄腾库、拦洪错峰', access: 'inherit', src: 'S01、S02、S11', channels: ['C01'], order: { C01: 1 } }),
    node({ id: 'R02', name: '梁辉水库', type: '水库', region: '余姚城区南侧水系', pattern: '南蓄', role: '调蓄南部山区来水', access: 'inherit', src: 'S01、S02、S11', channels: ['C01'], order: { C01: 2 } }),
    node({ id: 'R03', name: '陆埠水库', type: '水库', region: '丈亭附近支流', pattern: '南蓄', role: '拦洪调蓄，协调丈亭河段水位', access: 'inherit', src: 'S01、S02、S11', channels: ['C01'], order: { C01: 3 } }),
    node({ id: 'R04', name: '双溪口水库', type: '水库', region: '河姆渡至姚江大闸段侧向水系', pattern: '南蓄', role: '调蓄支流来水', access: 'inherit', src: 'S01、S02、S11', channels: ['C01'], order: { C01: 4 } }),
    node({ id: 'RE06', name: '四明湖下游河道整治', type: '河道堤防', region: '四明湖至姚江水系', pattern: '南蓄、中疏', role: '提升下游承泄能力', access: 'inherit', src: 'S02、S05、S06', channels: ['C01'], order: { C01: 5 } }),
    node({ id: 'N-YSQ', name: '永思桥所属河段', type: '河段', region: '四明湖下游', pattern: '南蓄', role: '水库下泄影响河段', access: 'associated', src: 'S02、S11', channels: ['C01'], order: { C01: 6 } }),
    node({ id: 'N-SY', name: '余姚城区南侧水系', type: '河段', region: '城区南侧', pattern: '南蓄', role: '梁辉下泄影响范围', access: 'associated', src: 'S02、S11', channels: ['C01'], order: { C01: 7 } }),
    node({ id: 'N-ZT', name: '丈亭附近河段', type: '河段', region: '丈亭', pattern: '南蓄', role: '陆埠下泄影响河段', access: 'associated', src: 'S02、S11', channels: ['C01'], order: { C01: 8 } }),
    node({ id: 'N-HMD', name: '河姆渡至姚江大闸段', type: '河段', region: '河姆渡至姚江大闸', pattern: '南蓄', role: '双溪口侧向来水影响段', access: 'associated', src: 'S02、S11', channels: ['C01'], order: { C01: 9 } }),

    node({ id: 'N-SYJ', name: '上姚江', type: '河段', region: '姚江干流上游', pattern: '西分', role: '西分来水', access: 'associated', src: 'S03、S12', channels: ['C02', 'C07'], order: { C02: 1, C07: 2 } }),
    node({ id: 'G01', name: '瑶街弄调控枢纽', type: '闸坝', region: '姚江上游、马渚一带', pattern: '西分、北排', role: '挡洪调控，接入北排', access: 'direct', src: 'S01、S02、S03、S07', channels: ['C02'], order: { C02: 2 } }),
    node({ id: 'RE04', name: '西分输排水通道', type: '河道堤防', region: '瑶街弄至乐安湖、北排河网', pattern: '西分、北排', role: '导入北排，减少东排', access: 'conditional', src: 'S01、S02、S03、S07', channels: ['C02'], order: { C02: 3 } }),
    node({ id: 'P03', name: '乐安湖泵站', type: '泵站', region: '西分工程、贺墅江一带', pattern: '西分、北排', role: '西分配套排涝', access: 'conditional', src: 'S01、S02、S03、S07', channels: ['C02'], order: { C02: 4 } }),
    node({ id: 'N-BP', name: '北排河网', type: '河段', region: '姚西北', pattern: '北排', role: '西分接入终点', access: 'associated', src: 'S07', channels: ['C02'], order: { C02: 5 } }),

    node({ id: 'RE02', name: '青山港、奖嘉隆江整治', type: '河道堤防', region: '北排二通道上段', pattern: '北排、中疏', role: '承接西分来水；整治闸站工情不接入', access: 'sensor+excluded', src: 'S01、S03、S05、S09', channels: ['C03'], order: { C03: 1 } }),
    node({ id: 'N-DP', name: '东浦河道', type: '河段', region: '东浦', pattern: '北排', role: '来水支路汇接', access: 'sensor', src: 'S03、S12', channels: ['C03'], order: { C03: 2 } }),
    node({ id: 'G11', name: '后海闸', alias: '后海舍闸', type: '闸坝', region: '东浦至泗门泵站通道', pattern: '北排', role: '承接东浦来水', access: 'conditional', src: 'S03、S08', channels: ['C03'], order: { C03: 3 } }),
    node({ id: 'RE03', name: '陶家路江整治', type: '河道堤防', region: '北排二通道下段', pattern: '北排、中疏', role: '向泗门及出海口输水', access: 'sensor+associated', src: 'S01、S03、S08、S09', channels: ['C03'], order: { C03: 4 } }),
    node({ id: 'P01', name: '泗门泵站', type: '泵站', region: '陶家路江北排通道', pattern: '北排、强排', role: '北排动力排水', access: 'direct', src: 'S01、S03、S08、S09', channels: ['C03'], order: { C03: 5 } }),
    node({ id: 'G10', name: '相公坛东节制闸', type: '闸坝', region: '陶家路江北排通道', pattern: '北排', role: '节制北排通道水位和过流', access: 'conditional', src: 'S03、S08、S09', channels: ['C03'], order: { C03: 6 } }),
    node({ id: 'P02', name: '陶家路江出海口泵站', alias: '陶家路新泵闸', type: '泵闸', region: '陶家路江出海口', pattern: '北排、强排', role: '与泗门泵站协同外排杭州湾', access: 'direct', src: 'S01、S03、S08、S09、S12', channels: ['C03'], order: { C03: 7 } }),
    node({ id: 'T05', name: '陶家路闸下', type: '潮位站', region: '出海口闸下', pattern: '北排', role: '余姚重点入海口潮位', access: 'sensor', src: 'S13、S14', channels: ['C03', 'TIDE'], order: { C03: 8, TIDE: 5 } }),
    node({ id: 'N-HZW', name: '杭州湾', type: '去向', region: '入海口', pattern: '北排、东泄', role: '外排终点', access: 'associated', src: 'S08、S09、S10', channels: ['C03', 'C05'], order: { C03: 9, C05: 5 } }),
    node({ id: 'ST-XHH', name: '西横河水文站', type: '水文站', region: '西横河闸前', pattern: '北排', role: '闸前水位测点', access: 'inherit', src: 'S12', channels: ['C03'], order: { C03: 10 } }),
    node({ id: 'G05', name: '西横河闸', alias: '西横河节制闸', type: '闸坝', region: '马渚中河及西横河', pattern: '北排、中疏', role: '节制支流与北部河网水量交换', access: 'associated', src: 'S02', channels: ['C03'], order: { C03: 11 } }),

    node({ id: 'G02', name: '蜀山大闸', type: '闸坝', region: '姚江干流；余姚至丈亭', pattern: '中疏、东泄', role: '干流预排与闸上下水位控制', access: 'inherit', src: 'S02、S04', channels: ['C04'], order: { C04: 1 } }),
    node({ id: 'G03', name: '姚江大闸', type: '闸坝', region: '姚江干流下游、三江口方向', pattern: '东泄', role: '干流东排和预排预泄', access: 'inherit', src: 'S01、S02、S04、S10', channels: ['C04'], order: { C04: 2 } }),
    node({ id: 'T07', name: '姚江大闸下', type: '潮位站', region: '姚江大闸闸下', pattern: '东泄', role: '东泄顶托潮位', access: 'sensor', src: 'S13', channels: ['C04', 'TIDE'], order: { C04: 3, TIDE: 7 } }),
    node({ id: 'N-SJK', name: '三江口／甬江', type: '去向', region: '姚江下游', pattern: '东泄', role: '干流东泄终点', access: 'associated', src: 'S02、S10', channels: ['C04'], order: { C04: 4 } }),

    node({ id: 'PG05', name: '慈江闸站', alias: '慈江泵闸', type: '泵闸', region: '丈亭三江口、慈江西端', pattern: '东泄', role: '姚江二通道第一级', access: 'associated', src: 'S02、S10', channels: ['C05'], order: { C05: 1 } }),
    node({ id: 'PG06', name: '化子闸泵站', type: '泵闸', region: '慈江中游、江北镇海交界', pattern: '东泄', role: '第二级接力抽排', access: 'associated', src: 'S02、S10', channels: ['C05'], order: { C05: 2 } }),
    node({ id: 'PG07', name: '澥浦闸站', type: '泵闸', region: '慈江下游、镇海澥浦', pattern: '东泄', role: '末端接力强排入杭州湾', access: 'associated', src: 'S02、S10', channels: ['C05'], order: { C05: 3 } }),
    node({ id: 'RE07', name: '慈江河道及沿线堤防', type: '河道堤防', region: '丈亭至澥浦', pattern: '东泄、中疏', role: '提高二通道输水能力', access: 'associated', src: 'S02、S10', channels: ['C05'], order: { C05: 4 } }),

    node({ id: 'P04', name: '姚江沿线镇街泵站群', type: '泵站', region: '各镇街、城区及圩区', pattern: '强排、低围', role: '末端涝水外排', access: 'external', src: 'S01、S02、S06', channels: ['C06'], order: { C06: 1 } }),
    node({ id: 'PG02', name: '小胡头堰泵闸', type: '泵闸', region: '湖塘江、临海浦方向', pattern: '北排', role: '北部河网闸泵联合排涝', access: 'associated', src: 'S02', channels: ['C06'], order: { C06: 2 } }),
    node({ id: 'PG03', name: '百丈江泵闸', type: '泵闸', region: '百丈江', pattern: '中疏、强排', role: '城区北部河网排涝', access: 'associated', src: 'S02', channels: ['C06'], order: { C06: 3 } }),
    node({ id: 'PG04', name: '候青江泵闸', type: '泵闸', region: '候青江、城区北侧', pattern: '低围、强排', role: '城区排涝与防洪封闭', access: 'associated', src: 'S02', channels: ['C06'], order: { C06: 4 } }),
    node({ id: 'G06', name: '斗门闸', type: '闸坝', region: '马渚中河、姚江城区上游侧', pattern: '中疏、城区排涝', role: '控制马渚中河与城区段交换', access: 'associated', src: 'S02', channels: ['C06'], order: { C06: 5 } }),
    node({ id: 'G07', name: '临海浦新闸', type: '闸坝', region: '余姚北部临海浦通道', pattern: '北排', role: '北部河网涝水外排', access: 'associated', src: 'S02', channels: ['C06', 'TIDE'], order: { C06: 6, TIDE: 8 } }),
    node({ id: 'G08', name: '周家路江闸', type: '闸坝', region: '长泠江、百丈江一带', pattern: '中疏、城区排涝', role: '城区北部支流节制', access: 'associated', src: 'S02', channels: ['C06'], order: { C06: 7 } }),
    node({ id: 'G09', name: '人民闸', type: '闸坝', region: '东江、候青江一带', pattern: '低围、城区排涝', role: '配合候青江泵闸', access: 'associated', src: 'S02', channels: ['C06'], order: { C06: 8 } }),
    node({ id: 'RE01', name: '姚江干流及城区堤防', type: '河道堤防', region: '上姚江、城区、下姚江', pattern: '中疏、低围', role: '干流行洪与防洪封闭', access: 'associated', src: 'S02、S04、S05、S06', channels: ['C06'], order: { C06: 9 } }),
    node({ id: 'RE05', name: '城区包围与圩区堤防', type: '河道堤防', region: '余姚城区及北部圩区', pattern: '低围、强排', role: '分片防洪封闭', access: 'external+associated', src: 'S02、S03、S06', channels: ['C06'], order: { C06: 10 } }),
    node({ id: 'N-YJ', name: '姚江干流或北排通道', type: '去向', region: '外河', pattern: '强排', role: '末端强排去向', access: 'associated', src: 'S01、S02', channels: ['C06'], order: { C06: 11 } }),
    node({ id: 'N-BH', name: '城区及沿岸保护对象', type: '保护对象', region: '余姚城区及沿岸', pattern: '低围', role: '防洪边界保护对象', access: 'associated', src: 'S04、S05、S06', channels: ['C06'], order: { C06: 12 } }),

    node({ id: 'G04', name: '通明闸', type: '闸坝', region: '上虞方向、上姚江边界', pattern: '上游边界', role: '上游来水与干流衔接', access: 'associated', src: 'S02', channels: ['C07'], order: { C07: 1 } }),

    node({ id: 'T01', name: '北渡', type: '潮位站', region: '工程关联待核', pattern: '潮位', role: '警戒潮位 2.40（原图值）', access: 'sensor', src: 'S13', channels: ['TIDE'], order: { TIDE: 1 } }),
    node({ id: 'T02', name: '澄浪堰', type: '潮位站', region: '工程关联待核', pattern: '潮位', role: '警戒潮位 2.50（原图值）', access: 'sensor', src: 'S13', channels: ['TIDE'], order: { TIDE: 2 } }),
    node({ id: 'T03', name: '宁波', type: '潮位站', region: '工程关联待核', pattern: '潮位', role: '警戒潮位 2.50（原图值）', access: 'sensor', src: 'S13', channels: ['TIDE'], order: { TIDE: 3 } }),
    node({ id: 'T04', name: '镇海', type: '潮位站', region: '工程关联待核', pattern: '潮位', role: '警戒潮位 2.50（原图值）', access: 'sensor', src: 'S13', channels: ['TIDE'], order: { TIDE: 4 } }),
    node({ id: 'T06', name: '临海浦闸下', type: '潮位站', region: '临海浦闸下', pattern: '北排', role: '余姚重点入海口潮位；警戒潮位 5.50（原图值）', access: 'sensor', src: 'S13、S14', channels: ['TIDE'], order: { TIDE: 6 } }),
  ]

  const edges = [
    { id: 'E016', from: 'R01', relation: '调蓄下泄影响', to: 'N-YSQ', channel: 'C01', src: 'S02、S11' },
    { id: 'E017', from: 'R02', relation: '调蓄下泄影响', to: 'N-SY', channel: 'C01', src: 'S02、S11' },
    { id: 'E018', from: 'R03', relation: '调蓄下泄影响', to: 'N-ZT', channel: 'C01', src: 'S02、S11' },
    { id: 'E019', from: 'R04', relation: '调蓄下泄影响', to: 'N-HMD', channel: 'C01', src: 'S02、S11' },
    { id: 'E023', from: 'N-SYJ', relation: '来水分洪经', to: 'G01', channel: 'C02', src: 'S03、S12' },
    { id: 'E001', from: 'G01', relation: '分洪至', to: 'RE04', channel: 'C02', src: 'S07' },
    { id: 'E002', from: 'RE04', relation: '关联', to: 'P03', channel: 'C02', src: 'S02、S03' },
    { id: 'E003', from: 'RE04', relation: '接入', to: 'N-BP', channel: 'C02', src: 'S07' },
    { id: 'E004', from: 'RE02', relation: '汇接于', to: 'N-DP', channel: 'C03', src: 'S03、S12' },
    { id: 'E024', from: 'N-DP', relation: '图示水路经', to: 'G11', channel: 'C03', src: 'S03、S12' },
    { id: 'E009', from: 'G11', relation: '承接并关联', to: 'P01', channel: 'C03', src: 'S03' },
    { id: 'E005', from: 'RE03', relation: '输水至', to: 'P01', channel: 'C03', src: 'S08' },
    { id: 'E006', from: 'P01', relation: '接力协同', to: 'P02', channel: 'C03', src: 'S08、S09' },
    { id: 'E010', from: 'G10', relation: '节制', to: 'P02', channel: 'C03', src: 'S03、S12' },
    { id: 'E007', from: 'P02', relation: '外排至', to: 'N-HZW', channel: 'C03', src: 'S08、S09' },
    { id: 'E026', from: 'T05', relation: '闸下潮位监测', to: 'P02', channel: 'C03', src: 'S13' },
    { id: 'E025', from: 'ST-XHH', relation: '水位对应闸前', to: 'G05', channel: 'C03', src: 'S12' },
    { id: 'E014', from: 'G02', relation: '上游控制', to: 'G03', channel: 'C04', src: 'S02、S04' },
    { id: 'E015', from: 'G03', relation: '干流东泄至', to: 'N-SJK', channel: 'C04', src: 'S02、S10' },
    { id: 'E028', from: 'T07', relation: '闸下潮位监测', to: 'G03', channel: 'C04', src: 'S13' },
    { id: 'E011', from: 'PG05', relation: '东排接力至', to: 'PG06', channel: 'C05', src: 'S10' },
    { id: 'E012', from: 'PG06', relation: '东排接力至', to: 'PG07', channel: 'C05', src: 'S10' },
    { id: 'E013', from: 'PG07', relation: '外排至', to: 'N-HZW', channel: 'C05', src: 'S10' },
    { id: 'E020', from: 'P04', relation: '末端强排至', to: 'N-YJ', channel: 'C06', src: 'S01、S02' },
    { id: 'E021', from: 'RE01', relation: '形成防洪边界', to: 'N-BH', channel: 'C06', src: 'S04、S05、S06' },
    { id: 'E022', from: 'RE05', relation: '形成防洪封闭', to: 'N-BH', channel: 'C06', src: 'S03、S06' },
    { id: 'E027', from: 'T06', relation: '闸下潮位监测', to: 'G07', channel: 'TIDE', src: 'S13' },
  ]

  window.KbTopology = {
    doc: '余姚防洪调度知识拓扑',
    version: '1.3',
    updated: '2026-11-15',
    channels: channels,
    nodes: nodes,
    edges: edges,
  }

  if (window.KbMock) {
    window.KbMock.graphNodes = nodes
    window.KbMock.graphEdges = edges
    window.KbMock.channels = channels.filter((item) => item.key !== 'TIDE')
  }
})()
