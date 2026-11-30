;(function () {
  const Page = {
    name: 'kb-ontologyPage',
    data() {
      return {
        list: [
          { id: 'P02', name: '陶家路江出海口泵站', alias: '陶家路新泵闸；出海口泵站', type: '泵闸' },
          { id: 'G01', name: '瑶街弄调控枢纽', alias: '瑶街弄枢纽', type: '闸坝' },
          { id: 'T05', name: '陶家路闸下潮位站', alias: '陶家路闸下', type: '潮位站' },
        ]
      }
    },
    methods: {
      
    },
    template: `
      <div class="kb-ontology-page">
        
        <a-card class="general-card" title="实体词典" :bordered="false">
          <a-table row-key="id" :bordered="false" :data="list"
            :columns="[
              { title: '标准编码', dataIndex: 'id', width: 100 },
              { title: '标准名称', dataIndex: 'name' },
              { title: '别名', dataIndex: 'alias' },
              { title: '类型', dataIndex: 'type', width: 100 },
            ]" />
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/ontology',
    title: '本体模型与实体词典',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
