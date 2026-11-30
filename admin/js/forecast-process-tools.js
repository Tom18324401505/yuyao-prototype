;(function () {
  // 本地过程文件工具。只读普通 xlsx/CSV，不执行宏、公式或外部链接；不调用模型。
  const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', { fatal: true })
  const MAX_ROWS = 10000, MAX_BYTES = 8 * 1024 * 1024
  const clone = value => JSON.parse(JSON.stringify(value))
  const unit = mode => mode === 'opening' ? 'm' : 'm³/s'
  const valueHeader = mode => mode === 'opening' ? '开度（m）' : '指令流量（m³/s）'
  function dateValue(value, date1904) {
    if (typeof value !== 'number') return String(value == null ? '' : value).trim().replace('T', ' ')
    if (!Number.isFinite(value) || value < 0 || !date1904 && value >= 60 && value < 61) return ''
    const offset = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, value < 60 ? 31 : 30)
    const date = new Date(offset + Math.round(value * 86400000))
    return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 19).replace('T', ' ') : ''
  }
  function parseCsv(text) {
    const rows = [], row = []; let cell = '', quoted = false
    text = text.replace(/^\uFEFF/, '')
    for (let i = 0; i < text.length; i++) {
      const c = text[i]
      if (c === '"') {
        if (quoted && text[i + 1] === '"') { cell += '"'; i++ }
        else if (quoted || cell === '') quoted = !quoted
        else throw new Error('CSV引号格式无效')
      } else if (!quoted && (c === ',' || c === '\t' || c === '\n' || c === '\r')) {
        row.push(cell); cell = ''
        if (c === '\n' || c === '\r') {
          if (c === '\r' && text[i + 1] === '\n') i++
          if (row.some(v => v.trim())) rows.push(row.slice())
          row.length = 0
        }
      } else cell += c
      if (rows.length > MAX_ROWS + 1) throw new Error('过程超过10000行，请缩小导入范围')
    }
    if (quoted) throw new Error('CSV引号未闭合')
    row.push(cell); if (row.some(v => v.trim())) rows.push(row)
    return rows
  }
  const xml = source => {
    if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error('不支持含外部声明的工作簿')
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    if (doc.getElementsByTagName('parsererror').length) throw new Error('工作簿XML无效')
    return doc
  }
  const elements = (node, name) => Array.from(node.getElementsByTagNameNS('*', name))
  function archive(buffer) {
    const bytes = new Uint8Array(buffer), view = new DataView(buffer), entries = new Map()
    let end = bytes.length - 22
    while (end >= Math.max(0, bytes.length - 65557) && view.getUint32(end, true) !== 0x06054b50) end--
    if (end < 0 || end < bytes.length - 65557) throw new Error('不是有效的xlsx工作簿')
    const count = view.getUint16(end + 10, true)
    if (count > 500 || count === 65535) throw new Error('工作簿结构过大或不受支持')
    let at = view.getUint32(end + 16, true), total = 0
    for (let i = 0; i < count; i++) {
      if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw new Error('工作簿目录损坏')
      const size = view.getUint32(at + 24, true), packed = view.getUint32(at + 20, true), length = view.getUint16(at + 28, true)
      total += size
      if (size > MAX_BYTES || total > 24 * 1024 * 1024) throw new Error('工作簿解压内容过大')
      const name = decoder.decode(bytes.subarray(at + 46, at + 46 + length))
      if (entries.has(name)) throw new Error('工作簿存在重复内容项')
      entries.set(name, { size, packed, method: view.getUint16(at + 10, true), flags: view.getUint16(at + 8, true), offset: view.getUint32(at + 42, true), crc: view.getUint32(at + 16, true) })
      at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
    }
    return async name => {
      const item = entries.get(name)
      if (!item) return null
      if (item.flags & 1) throw new Error('不支持加密工作簿')
      const start = item.offset
      if (start + 30 > bytes.length || view.getUint32(start, true) !== 0x04034b50) throw new Error('工作簿内容损坏')
      const content = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true)
      if (content + item.packed > bytes.length) throw new Error('工作簿内容不完整')
      let data = bytes.slice(content, content + item.packed)
      if (item.method === 8) {
        if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持xlsx解压，请使用新版浏览器或CSV')
        const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), chunks = []
        let length = 0
        try {
          while (true) {
            const part = await reader.read(); if (part.done) break
            length += part.value.length
            if (length > MAX_BYTES || length > item.size) { await reader.cancel(); throw new Error('工作簿内容大小异常') }
            chunks.push(part.value)
          }
        } finally { reader.releaseLock() }
        data = new Uint8Array(length); let offset = 0
        chunks.forEach(chunk => { data.set(chunk, offset); offset += chunk.length })
      } else if (item.method !== 0) throw new Error('工作簿压缩格式不受支持')
      if (data.length !== item.size || crc32(data) !== item.crc) throw new Error('工作簿完整性校验失败')
      return decoder.decode(data)
    }
  }
  async function readFile(file) {
    if (file.size > MAX_BYTES) throw new Error('文件不能超过8MB')
    const extension = file.name.split('.').pop().toLowerCase()
    if (extension === 'csv' || extension === 'txt') return [{ name: '文本过程', rows: parseCsv(decoder.decode(await file.arrayBuffer())), date1904: false }]
    if (extension !== 'xlsx') throw new Error('请选择.xlsx或UTF-8 CSV文件，旧版.xls请另存为.xlsx')
    const get = archive(await file.arrayBuffer())
    const bookText = await get('xl/workbook.xml'), relText = await get('xl/_rels/workbook.xml.rels')
    if (!bookText || !relText) throw new Error('未找到工作簿或工作表关系')
    const book = xml(bookText), rels = elements(xml(relText), 'Relationship'), stringText = await get('xl/sharedStrings.xml')
    const strings = stringText ? elements(xml(stringText), 'si').map(si => elements(si, 't').map(t => t.textContent).join('')) : []
    const properties = elements(book, 'workbookPr')[0], date1904 = !!properties && /^(1|true)$/.test(properties.getAttribute('date1904'))
    const sheets = []
    for (const sheet of elements(book, 'sheet')) {
      if (sheet.getAttribute('state') === 'hidden' || sheet.getAttribute('state') === 'veryHidden') continue
      const rel = rels.find(r => r.getAttribute('Id') === sheet.getAttribute('r:id'))
      if (!rel || rel.getAttribute('TargetMode') === 'External') continue
      let path = rel.getAttribute('Target') || ''
      path = path.startsWith('/') ? path.slice(1) : 'xl/' + path
      const parts = []
      path.split('/').forEach(part => { if (part === '..') parts.pop(); else if (part && part !== '.') parts.push(part) })
      const text = await get(parts.join('/')); if (!text) throw new Error('工作表内容缺失')
      const table = xml(text), sourceRows = elements(table, 'row'), rows = []
      if (sourceRows.length > MAX_ROWS + 1) throw new Error('过程超过10000行，请缩小导入范围')
      for (const sourceRow of sourceRows) {
        const row = []
        for (const cell of elements(sourceRow, 'c')) {
          const ref = cell.getAttribute('r') || '', letters = /^[A-Z]+/.exec(ref)
          let column = 0
          if (!letters) throw new Error('工作表缺少单元格坐标')
          for (const c of letters[0]) column = column * 26 + c.charCodeAt(0) - 64
          if (column > 64) throw new Error('过程模板最多支持64列')
          if (elements(cell, 'f').length) throw new Error('过程含公式，请粘贴为数值后导入')
          const type = cell.getAttribute('t'), value = elements(cell, 'v')[0]
          let content = type === 'inlineStr' ? elements(cell, 't').map(t => t.textContent).join('') : value ? value.textContent : ''
          if (type === 's') {
            if (!/^\d+$/.test(content) || strings[Number(content)] === undefined) throw new Error('共享文本索引无效')
            content = strings[Number(content)]
          } else if (type === 'e' || type === 'b') throw new Error('过程包含错误值或布尔值')
          else if (content !== '' && (!type || type === 'n')) content = Number(content)
          row[column - 1] = content
        }
        if (row.some(value => value !== '' && value != null)) rows.push(row)
      }
      sheets.push({ name: sheet.getAttribute('name'), rows, date1904 })
    }
    if (!sheets.length) throw new Error('未找到可读取的工作表')
    return sheets
  }
  function parseSheet(sheet, context, validate) {
    const header = (sheet.rows[0] || []).map(v => String(v == null ? '' : v).trim())
    const headerName = context.valueHeader || valueHeader(context.mode)
    const expected = ['水库', '时间', headerName]
    if (context.mode === 'opening') expected.push('设施ID', '闸孔ID')
    const errors = []
    expected.forEach(name => { if (header.filter(h => h === name).length !== 1) errors.push('需要且只允许一列“' + name + '”') })
    if (errors.length) return { rows: [], errors }
    const rows = []
    for (let i = 1; i < sheet.rows.length; i++) {
      const source = sheet.rows[i], get = key => source[header.indexOf(key)]
      if (String(get('水库') || '').trim() !== context.name) errors.push('第' + (i + 1) + '行水库与当前配置不一致')
      if (context.mode === 'opening' && (String(get('设施ID') || '').trim() !== context.facilityId || String(get('闸孔ID') || '').trim() !== (context.gateId || ''))) errors.push('第' + (i + 1) + '行设施/闸孔与当前配置不一致')
      const raw = get(headerName), value = raw == null || String(raw).trim() === '' ? null : Number(raw)
      rows.push({ time: dateValue(get('时间'), sheet.date1904), value: Number.isFinite(value) ? value : null })
    }
    errors.push(...(validate || ReservoirTaskStore.processIssues)(rows, context.start, context.end, 'value'))
    return { rows, errors: [...new Set(errors)] }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0 })
  function crc32(bytes) { let c = 0xffffffff; bytes.forEach(b => { c = crcTable[(c ^ b) & 255] ^ c >>> 8 }); return (c ^ 0xffffffff) >>> 0 }
  const escape = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c])
  function workbook(rows) {
    const sheet = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + rows.map((row, i) => '<row r="' + (i + 1) + '">' + row.map((value, j) => {
      const ref = String.fromCharCode(65 + j) + (i + 1)
      return typeof value === 'number' && Number.isFinite(value) ? '<c r="' + ref + '"><v>' + value + '</v></c>' : '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + escape(value) + '</t></is></c>'
    }).join('') + '</row>').join('') + '</sheetData></worksheet>'
    const files = {
      '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
      '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="调度过程" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml': sheet,
    }
    const chunks = [], directory = []; let offset = 0, centralSize = 0
    Object.entries(files).forEach(([path, content]) => {
      const name = encoder.encode(path), data = encoder.encode(content), crc = crc32(data), local = new Uint8Array(30 + name.length), central = new Uint8Array(46 + name.length)
      const l = new DataView(local.buffer), c = new DataView(central.buffer)
      l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint32(14, crc, true); l.setUint32(18, data.length, true); l.setUint32(22, data.length, true); l.setUint16(26, name.length, true); local.set(name, 30)
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true); central.set(name, 46)
      chunks.push(local, data); directory.push(central); offset += local.length + data.length; centralSize += central.length
    })
    const end = new Uint8Array(22), e = new DataView(end.buffer)
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, directory.length, true); e.setUint16(10, directory.length, true); e.setUint32(12, centralSize, true); e.setUint32(16, offset, true)
    return new Blob([...chunks, ...directory, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  }
  function template(context) {
    const headers = ['水库', '时间', context.valueHeader || valueHeader(context.mode)]
    if (context.mode === 'opening') headers.push('设施ID', '闸孔ID')
    return [headers, ...[context.start, context.end].map(time => {
      const row = [context.name, time, '']
      if (context.mode === 'opening') row.push(context.facilityId || '', context.gateId || '')
      return row
    })]
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob), link = document.createElement('a')
    link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function stepRows(rows, start, end, minutes) {
    if (!Number.isInteger(minutes) || minutes <= 0) throw new Error('步长须为正整数分钟')
    const first = Date.parse(start.replace(' ', 'T')), last = Date.parse(end.replace(' ', 'T')), count = (last - first) / (minutes * 60000)
    if (!Number.isInteger(count) || count < 1 || count + 1 > MAX_ROWS) throw new Error('步长须整除本阶段时长，且点数不超过10000')
    const byTime = new Map(rows.map(row => [Date.parse(row.time.replace(' ', 'T')), row.value]))
    return Array.from({ length: count + 1 }, (_, i) => {
      const at = first + i * minutes * 60000, date = new Date(at), pad = n => String(n).padStart(2, '0')
      const time = date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
      return { time, value: byTime.has(at) ? byTime.get(at) : null }
    })
  }
  window.ForecastProcessTools = { readFile, parseSheet, workbook, template, download, stepRows, clone, unit, MAX_ROWS }
})()
