;(function () {
  const cfg = window.FieldWorkPage || { pageKey: 'field/urban-flood', title: '城市内涝' }

  const TEMPLATE =
    '我市城区共47座排涝泵站，其中，38座城市排涝泵站，9座下穿立交排涝泵站，目前，已开启**座；现有排涝泵车9辆，总应急排涝能力15800立方米/小时，已部署*辆，分别部署在******，已部署的应急排涝能力***立方米/小时。\n' +
    '城市现有内涝积水点***处，影响道路通行的**处。\n' +
    '城区已完成一阶段姚江临时挡板安装，正在加紧二阶段挡板安装。'

  const SAMPLE =
    '我市城区共47座排涝泵站，其中，38座城市排涝泵站，9座下穿立交排涝泵站，目前，已开启25座；现有排涝泵车9辆，总应急排涝能力15800立方米/小时，已部署4辆，分别部署在谭家岭、舜水北路、低塘、泗门，已部署的应急排涝能力7200立方米/小时。城市现有内涝积水点12处，影响道路通行的5处。城区已完成一阶段姚江临时挡板安装，正在加紧二阶段挡板安装。'

  // 原型示意数据：内容口径对齐附件，不代表真实排涝运行数据
  window.FieldDefenseLedger.mount({
    pageKey: cfg.pageKey,
    title: cfg.title,
    tabs: [
      {
        key: 'urban',
        title: '城市内涝防御',
        listTitle: '城市内涝防御',
        modalTitle: '城市内涝防御',
        alertText: TEMPLATE.replace(/\n/g, ''),
        contentTemplate: TEMPLATE,
        seed: [
          {
            id: 'uf-yh-1',
            typhoonId: 'ty-5',
            typhoon: '烟花',
            content: '我市城区共47座排涝泵站，目前开启31座；应急排涝泵车9辆已部署6辆至重点积水路段，城区积水点8处，其中影响通行2处，正全力强排。',
            effectiveTime: '2026-08-11 10:00',
            createdAt: '2026-08-11 10:05:18',
          },
          {
            id: 'uf-1',
            typhoonId: 'ty-1',
            typhoon: '30号蔷薇',
            content: SAMPLE,
            effectiveTime: '2026-10-23 17:00',
            createdAt: '2026-10-23 17:03:23',
          },
        ],
      },
    ],
  })
})()
