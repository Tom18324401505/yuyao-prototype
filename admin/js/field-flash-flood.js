;(function () {
  const cfg = window.FieldWorkPage || { pageKey: 'field/flash-flood', title: '小流域山洪' }

  const FLASH_TEMPLATE =
    '我市共有13个乡镇（街道）涉及山洪灾害防御工作，其中山洪灾害重要村落103个，重要村落受影响人数共1147人，台风期间我局指导乡镇做好人员应转、尽转、早转工作。xx月xx日xx时，发布山洪灾害xx预警。目前发布山洪预警相关短信共xx条，发布应急广播xx次，叫应叫醒山洪灾害防御责任人xx人次。'

  const FLASH_SAMPLE =
    '我市共有13个乡镇（街道）涉及山洪灾害防御工作，其中山洪灾害重要村落103个，重要村落受影响人数共1147人，台风期间我局指导乡镇做好人员应转、尽转、早转工作。10月23日17时，发布山洪灾害黄色预警。目前发布山洪预警相关短信共286条，发布应急广播42次，叫应叫醒山洪灾害防御责任人156人次。'

  // 原型示意数据：内容口径对齐附件；中小河流预警台账默认空表
  window.FieldDefenseLedger.mount({
    pageKey: cfg.pageKey,
    title: cfg.title,
    tabs: [
      {
        key: 'flash',
        title: '小流域山洪防御',
        listTitle: '小流域山洪防御',
        modalTitle: '小流域山洪防御',
        alertText: FLASH_TEMPLATE,
        contentTemplate: FLASH_TEMPLATE,
        seed: [
          {
            id: 'ff-1',
            typhoonId: 'ty-1',
            typhoon: '30号蔷薇',
            content: FLASH_SAMPLE,
            effectiveTime: '2026-10-23 17:00',
            createdAt: '2026-10-23 17:05:12',
          },
          {
            id: 'ff-2',
            typhoonId: 'ty-1',
            typhoon: '30号蔷薇',
            content:
              '我市共有13个乡镇（街道）涉及山洪灾害防御工作，其中山洪灾害重要村落103个，重要村落受影响人数共1147人，台风期间我局指导乡镇做好人员应转、尽转、早转工作。10月24日08时，发布山洪灾害橙色预警。目前发布山洪预警相关短信共412条，发布应急广播68次，叫应叫醒山洪灾害防御责任人203人次。',
            effectiveTime: '2026-10-24 08:00',
            createdAt: '2026-10-24 08:12:36',
          },
          {
            id: 'ff-3',
            typhoonId: 'ty-1',
            typhoon: '30号蔷薇',
            content:
              '我市共有13个乡镇（街道）涉及山洪灾害防御工作，其中山洪灾害重要村落103个，重要村落受影响人数共1147人，台风期间我局指导乡镇做好人员应转、尽转、早转工作。10月25日06时，发布山洪灾害红色预警。目前发布山洪预警相关短信共520条，发布应急广播95次，叫应叫醒山洪灾害防御责任人268人次。',
            effectiveTime: '2026-10-25 06:00',
            createdAt: '2026-10-25 06:18:02',
          },
        ],
      },
      {
        key: 'river',
        title: '中小河流预警',
        listTitle: '中小河流预警',
        modalTitle: '中小河流预警',
        alertText: '按中小河流预警发布口径填写影响河段、预警等级、通知与叫应情况。',
        contentTemplate: '',
        seed: [],
      },
    ],
  })
})()
