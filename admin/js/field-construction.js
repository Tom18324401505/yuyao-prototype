;(function () {
  const cfg = window.FieldWorkPage || { pageKey: 'field/construction', title: '在建工程' }

  const TEMPLATE =
    '我市目前在建水利工程共7处，其中重点工程3处，目前在建水利工程已按度汛方案要求落实防御措施，增配防汛力量，并加强巡查监测。视情况分级落实管控举措，并做好停工及人员撤离准备。7日以来，水利局带队开展检查，共派出62人次检查28处点。目前在建工程均已落实度汛措施。'

  // 原型示意数据：内容口径对齐附件，不代表真实在建工程巡查台账
  window.FieldDefenseLedger.mount({
    pageKey: cfg.pageKey,
    title: cfg.title,
    tabs: [
      {
        key: 'construction',
        title: '在建工程防御',
        listTitle: '在建工程防御',
        modalTitle: '在建工程防御',
        alertText: TEMPLATE,
        contentTemplate: TEMPLATE,
        seed: [
          {
            id: 'ct-1',
            typhoonId: 'ty-1',
            typhoon: '30号蔷薇',
            content: TEMPLATE,
            effectiveTime: '2026-10-23 16:00',
            createdAt: '2026-10-23 16:22:45',
          },
        ],
      },
    ],
  })
})()
