/* =====================================================================
   강원특별자치도교육청 채용 통합 길잡이 — 문서 생성 모듈(docgen.js)
   · 문서 모델(blocks) → HTML(미리보기·인쇄) / .doc / .docx / .hwpx
   · 모든 생성은 브라우저 안에서만 처리(외부 전송 없음)
   · .hwpx: 내장 OWPML 골격(hwpx-template.js)에 문단·표를 채워 실제 ZIP 생성
   · .docx: 최소 OOXML 패키지를 직접 생성(자체 ZIP 저장기 사용)
   ===================================================================== */
(function () {
  'use strict';

  /* ============================ 공용 유틸 ============================ */
  var DAY_KO = ['일', '월', '화', '수', '목', '금', '토'];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function parseISO(iso) {
    if (!iso) return null;
    var p = String(iso).split('-');
    if (p.length !== 3) return null;
    var y = +p[0], m = +p[1], d = +p[2];
    if (!y || !m || !d) return null;
    var dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return dt;
  }
  function toISO(dt) {
    if (!dt) return '';
    return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate());
  }
  function addDays(iso, n) {
    var d = parseISO(iso); if (!d) return '';
    d.setDate(d.getDate() + n);
    return toISO(d);
  }
  function diffDays(a, b) {
    var da = parseISO(a), db = parseISO(b);
    if (!da || !db) return null;
    return Math.round((Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) -
      Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);
  }
  function weekday(iso) { var d = parseISO(iso); return d ? d.getDay() : null; }
  function addMonths(iso, m) {
    var d = parseISO(iso); if (!d) return '';
    var y = d.getFullYear(), mo = d.getMonth() + m, day = d.getDate();
    var last = new Date(y, mo + 1, 0).getDate();
    var nd = new Date(y, mo, Math.min(day, last));
    return toISO(nd);
  }
  function daysInMonth(y, m0) { return new Date(y, m0 + 1, 0).getDate(); }
  function fmtK(iso) {
    var d = parseISO(iso); if (!d) return '';
    return d.getFullYear() + '. ' + pad2(d.getMonth() + 1) + '. ' + pad2(d.getDate()) + '.';
  }
  function fmtKD(iso) {
    var d = parseISO(iso); if (!d) return '';
    return fmtK(iso) + '(' + DAY_KO[d.getDay()] + ')';
  }
  function comma(n) {
    var v = Math.round(Number(n) || 0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return comma(n) + '원'; }
  function trunc10(n) { return Math.floor((Number(n) || 0) / 10) * 10; }
  function isHoliday(iso) {
    var H = (window.GWHiringData && window.GWHiringData.HOLIDAYS) || {};
    return !!H[iso];
  }
  function holidayName(iso) {
    var H = (window.GWHiringData && window.GWHiringData.HOLIDAYS) || {};
    return H[iso] || '';
  }
  function prevBusinessDay(iso) {
    var cur = iso;
    for (var i = 0; i < 10; i++) {
      var wd = weekday(cur);
      if (wd !== 0 && wd !== 6 && !isHoliday(cur)) return cur;
      cur = addDays(cur, -1);
    }
    return cur;
  }

  window.GWUtil = {
    DAY_KO: DAY_KO, parseISO: parseISO, toISO: toISO, addDays: addDays, diffDays: diffDays,
    weekday: weekday, addMonths: addMonths, daysInMonth: daysInMonth,
    fmtK: fmtK, fmtKD: fmtKD, comma: comma, won: won, trunc10: trunc10,
    isHoliday: isHoliday, holidayName: holidayName, prevBusinessDay: prevBusinessDay, pad2: pad2
  };

  /* ============================ 텍스트 유틸 ============================ */
  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function escXml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function nl2br(s) { return escHtml(s).replace(/\n/g, '<br>'); }

  /* ============================ ZIP 저장기(무압축) ============================ */
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(s) { return new TextEncoder().encode(s); }
  function b64ToU8(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function zipStore(files) {
    var parts = [], central = [], offset = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var nameU8 = utf8(f.name);
      var data = (typeof f.data === 'string') ? utf8(f.data) : f.data;
      var crc = crc32(data);
      var lh = new Uint8Array(30 + nameU8.length);
      var dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);   // UTF-8 파일명
      dv.setUint16(8, 0, true);        // stored
      dv.setUint16(10, 0, true);
      dv.setUint16(12, 0x21, true);    // 1980-01-01
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, nameU8.length, true);
      dv.setUint16(28, 0, true);
      lh.set(nameU8, 30);
      parts.push(lh, data);

      var ch = new Uint8Array(46 + nameU8.length);
      var cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x21, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameU8.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameU8, 46);
      central.push(ch);
      offset += lh.length + data.length;
    }
    var cenSize = 0;
    for (var j = 0; j < central.length; j++) cenSize += central[j].length;
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cenSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    var total = offset + cenSize + 22;
    var out = new Uint8Array(total), pos = 0;
    for (var a = 0; a < parts.length; a++) { out.set(parts[a], pos); pos += parts[a].length; }
    for (var b = 0; b < central.length; b++) { out.set(central[b], pos); pos += central[b].length; }
    out.set(eocd, pos);
    return out;
  }
  function u8ToBase64(u8) {
    var s = '', chunk = 0x8000;
    for (var i = 0; i < u8.length; i += chunk) {
      s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(s);
  }

  /* ============================ 문서 모델 → HTML ============================ */
  function modelToHtmlInner(model) {
    var out = [];
    model.forEach(function (b) {
      if (!b) return;
      switch (b.t) {
        case 'title': out.push('<h1 class="doc-title">' + escHtml(b.text) + '</h1>'); break;
        case 'sub': out.push('<p class="doc-sub">' + nl2br(b.text) + '</p>'); break;
        case 'h2': out.push('<h2 class="doc-h2">' + escHtml(b.text) + '</h2>'); break;
        case 'p': out.push('<p class="doc-p' + (b.bold ? ' doc-bold' : '') + '">' + nl2br(b.text) + '</p>'); break;
        case 'small': out.push('<p class="doc-small">' + nl2br(b.text) + '</p>'); break;
        case 'right': out.push('<p class="doc-right">' + nl2br(b.text) + '</p>'); break;
        case 'center': out.push('<p class="doc-center">' + nl2br(b.text) + '</p>'); break;
        case 'spacer': out.push('<div class="doc-spacer"></div>'); break;
        case 'table': {
          var w = b.widths || null;
          out.push('<table class="doc-table' + (b.compact ? ' compact' : '') + '">');
          if (w) out.push('<colgroup>' + w.map(function (x) { return '<col style="width:' + x + '%">'; }).join('') + '</colgroup>');
          if (b.head) {
            out.push('<thead><tr>' + b.head.map(function (c) { return '<th>' + nl2br(c) + '</th>'; }).join('') + '</tr></thead>');
          }
          out.push('<tbody>');
          (b.rows || []).forEach(function (r, ri) {
            var cls = (b.rowClasses && b.rowClasses[ri]) ? (' class="' + b.rowClasses[ri] + '"') : '';
            out.push('<tr' + cls + '>' + r.map(function (c, ci) {
              var span = '';
              if (b.colSpans && b.colSpans[ri] && b.colSpans[ri][ci]) span = ' colspan="' + b.colSpans[ri][ci] + '"';
              var cellCls = (b.firstColBold !== false && !b.head && ci === 0 && b.rowLabel !== false) ? ' class="rowlab"' : '';
              return '<td' + span + cellCls + '>' + nl2br(c) + '</td>';
            }).join('') + '</tr>');
          });
          out.push('</tbody></table>');
          break;
        }
        default: break;
      }
    });
    return out.join('\n');
  }

  function modelToSheetHtml(model) {
    return '<div class="doc-sheet">' + modelToHtmlInner(model) + '</div>';
  }

  /* ============================ 문서 모델 → .doc (Word HTML) ============================ */
  function modelToDocFile(model, fileName) {
    var css =
      '@page{size:A4;margin:15mm 14mm;}' +
      'body{font-family:"바탕","Batang",serif;font-size:10.5pt;line-height:1.55;color:#111;}' +
      '.doc-title{font-size:18pt;text-align:center;margin:0 0 4pt;font-weight:bold;letter-spacing:2pt;}' +
      '.doc-sub{text-align:center;font-size:10pt;color:#333;margin:0 0 10pt;}' +
      '.doc-h2{font-size:12pt;font-weight:bold;margin:14pt 0 4pt;border-bottom:1px solid #999;padding-bottom:2pt;}' +
      '.doc-p{margin:2pt 0;text-align:justify;}' +
      '.doc-small{font-size:9pt;color:#555;margin:4pt 0;}' +
      '.doc-right{text-align:right;margin:4pt 0;}' +
      '.doc-center{text-align:center;margin:4pt 0;}' +
      '.doc-bold{font-weight:bold;}' +
      '.doc-table{border-collapse:collapse;width:100%;margin:4pt 0 8pt;font-size:10pt;}' +
      '.doc-table th,.doc-table td{border:1px solid #444;padding:4pt 5pt;vertical-align:top;}' +
      '.doc-table th{background:#eef1f5;font-weight:bold;text-align:center;}' +
      '.doc-table td.rowlab{background:#f7f8fa;font-weight:bold;white-space:nowrap;}' +
      '.doc-spacer{height:8pt;}';
    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><title>' + escHtml(fileName || '문서') + '</title>' +
      '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->' +
      '<style>' + css + '</style></head><body>' + modelToHtmlInner(model) + '</body></html>';
  }

  /* ============================ 문서 모델 → .docx (OOXML) ============================ */
  var DOCX_PAGE_W = 9026; // A4(11906) - 좌우 여백(1021*2+가제트) ≈ 9026 twips
  function docxRunProps(o) {
    o = o || {};
    var rpr = '<w:rPr><w:rFonts w:ascii="Batang" w:hAnsi="Batang" w:eastAsia="Batang" w:cs="Batang"/>';
    if (o.bold) rpr += '<w:b/><w:bCs/>';
    if (o.color) rpr += '<w:color w:val="' + o.color + '"/>';
    if (o.size) rpr += '<w:sz w:val="' + o.size + '"/><w:szCs w:val="' + o.size + '"/>';
    rpr += '</w:rPr>';
    return rpr;
  }
  function docxParagraph(text, o) {
    o = o || {};
    var ppr = '<w:pPr>';
    if (o.align) ppr += '<w:jc w:val="' + o.align + '"/>';
    ppr += '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 60 : o.after) +
      '" w:line="' + (o.line || 300) + '" w:lineRule="auto"/></w:pPr>';
    var rpr = docxRunProps(o);
    var lines = String(text == null ? '' : text).split('\n');
    var runs = lines.map(function (ln, i) {
      return (i ? '<w:r><w:br/></w:r>' : '') + '<w:r>' + rpr + '<w:t xml:space="preserve">' + escXml(ln) + '</w:t></w:r>';
    }).join('');
    if (!runs) runs = '<w:r>' + rpr + '<w:t xml:space="preserve"></w:t></w:r>';
    return '<w:p>' + ppr + runs + '</w:p>';
  }
  function docxTable(b) {
    var cols = (b.head && b.head.length) || (b.rows && b.rows[0] && b.rows[0].length) || 1;
    var widths = b.widths && b.widths.length === cols ? b.widths : null;
    if (!widths) { widths = []; for (var i = 0; i < cols; i++) widths.push(100 / cols); }
    var sum = widths.reduce(function (a, c) { return a + c; }, 0);
    var tw = widths.map(function (x) { return Math.round(DOCX_PAGE_W * x / sum); });
    var diff = DOCX_PAGE_W - tw.reduce(function (a, c) { return a + c; }, 0);
    tw[tw.length - 1] += diff;
    var grid = tw.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('');
    var out = ['<w:tbl><w:tblPr><w:tblW w:w="' + DOCX_PAGE_W + '" w:type="dxa"/><w:tblLayout w:type="fixed"/>' +
      '<w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (s) {
        return '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="555555"/>';
      }).join('') + '</w:tblBorders>' +
      '<w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/><w:top w:w="40" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/></w:tblCellMar>' +
      '</w:tblPr><w:tblGrid>' + grid + '</w:tblGrid>'];
    function row(cells, isHead, labelRow) {
      var s = '<w:tr>';
      cells.forEach(function (c, ci) {
        var shd = isHead ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF1F5"/>' : (labelRow && ci === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="F7F8FA"/>' : '');
        var span = (b.colSpans && b.colSpans[rowsIndex] && b.colSpans[rowsIndex][ci]) ? '<w:gridSpan w:val="' + b.colSpans[rowsIndex][ci] + '"/>' : '';
        var lines = String(c == null ? '' : c).split('\n').map(function (ln) {
          return docxParagraph(ln, { size: 19, after: 0, line: 260, align: isHead ? 'center' : null, bold: isHead || (labelRow && ci === 0) });
        }).join('');
        s += '<w:tc><w:tcPr><w:tcW w:w="' + tw[ci] + '" w:type="dxa"/>' + span + shd + '<w:vAlign w:val="center"/></w:tcPr>' + lines + '</w:tc>';
      });
      return s + '</w:tr>';
    }
    var rowsIndex = -1;
    if (b.head) out.push(row(b.head, true, false));
    (b.rows || []).forEach(function (r, ri) {
      rowsIndex = ri;
      out.push(row(r, false, !b.head && b.rowLabel !== false));
    });
    out.push('</w:tbl>');
    out.push(docxParagraph('', { after: 80 }));
    return out.join('');
  }
  function modelToDocxU8(model) {
    var body = [];
    model.forEach(function (b) {
      if (!b) return;
      switch (b.t) {
        case 'title': body.push(docxParagraph(b.text, { align: 'center', bold: true, size: 36, before: 0, after: 100, line: 300 })); break;
        case 'sub': body.push(docxParagraph(b.text, { align: 'center', size: 19, after: 140, color: '333333' })); break;
        case 'h2': body.push(docxParagraph(b.text, { bold: true, size: 24, before: 220, after: 80, line: 280 })); break;
        case 'p': body.push(docxParagraph(b.text, { size: 21, bold: !!b.bold, after: 50, line: 320 })); break;
        case 'small': body.push(docxParagraph(b.text, { size: 18, color: '555555', before: 40, after: 40, line: 260 })); break;
        case 'right': body.push(docxParagraph(b.text, { size: 21, align: 'right', after: 40 })); break;
        case 'center': body.push(docxParagraph(b.text, { size: 21, align: 'center', after: 40 })); break;
        case 'spacer': body.push(docxParagraph('', { after: 120 })); break;
        case 'table': body.push(docxTable(b)); break;
        default: break;
      }
    });
    body.push('<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1021" w:bottom="1134" w:left="1021" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>');
    var documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body.join('') + '</w:body></w:document>';
    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';
    var docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Batang" w:hAnsi="Batang" w:eastAsia="Batang" w:cs="Batang"/>' +
      '<w:lang w:val="en-US" w:eastAsia="ko-KR"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>';
    return zipStore([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rels },
      { name: 'word/document.xml', data: documentXml },
      { name: 'word/_rels/document.xml.rels', data: docRels },
      { name: 'word/styles.xml', data: styles }
    ]);
  }

  /* ============================ 문서 모델 → .hwpx ============================ */
  function hwpxCellParagraph(pid, text, horz) {
    var t = String(text == null ? '' : text).replace(/\r?\n/g, ' ');
    return '<hp:p id="' + pid + '" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">' +
      '<hp:run charPrIDRef="0"><hp:t>' + escXml(t) + '</hp:t></hp:run>' +
      '<hp:linesegarray><hp:lineseg textpos="0" vertpos="0" vertsize="1000" textheight="1000" baseline="850" spacing="600" horzpos="0" horzsize="' + horz + '" flags="393216"/></hp:linesegarray></hp:p>';
  }
  function modelToHwpxU8(model) {
    var T = window.GWHwpxTemplate;
    if (!T) throw new Error('HWPX 템플릿이 없습니다.');
    var pid = 0, tid = 0;
    var body = [];
    function normalP(text, style) {
      var id = pid++;
      var tpl = style === 'title' ? T.titlePara : style === 'h2' ? T.headingPara : T.normalPara;
      var txt = String(text == null ? '' : text);
      if (style === 'blank') {
        return '<hp:p id="' + id + '" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">' +
          '<hp:linesegarray><hp:lineseg textpos="0" vertpos="0" vertsize="1000" textheight="1000" baseline="850" spacing="600" horzpos="0" horzsize="0" flags="393216"/></hp:linesegarray></hp:p>';
      }
      // 템플릿의 id="0"을 새 id로 바꾸고 본문 텍스트를 교체
      var out = tpl.replace('id="0"', 'id="' + id + '"');
      if (style === 'h2') out = out.replace('paraPrIDRef="2"', 'paraPrIDRef="0"'); // 개요 번호 자동매김 방지
      if (style === 'sub') out = out.replace('paraPrIDRef="0"', 'paraPrIDRef="1"'); // 가운데 정렬
      out = out.replace(/<hp:t>[\s\S]*?<\/hp:t>/, '<hp:t>' + escXml(txt) + '</hp:t>');
      return out;
    }
    function estCellLines(txt, cw) {
      var usable = Math.max(2000, cw - 1200);
      var perLine = Math.max(4, Math.floor(usable / 1000));
      var lines = 0;
      String(txt == null ? '' : txt).split('\n').forEach(function (seg) {
        var w = 0;
        for (var i = 0; i < seg.length; i++) w += (seg.charCodeAt(i) > 255 ? 1 : 0.55);
        lines += Math.max(1, Math.ceil(w / perLine));
      });
      return Math.max(1, lines);
    }
    function tableXml(b) {
      var rows = [];
      if (b.head) rows.push(b.head);
      (b.rows || []).forEach(function (r) { rows.push(r); });
      var colCnt = rows[0] ? rows[0].length : 1;
      var widths = b.widths && b.widths.length === colCnt ? b.widths : (function () {
        var a = []; for (var i = 0; i < colCnt; i++) a.push(100 / colCnt); return a;
      })();
      var sum = widths.reduce(function (a, c) { return a + c; }, 0);
      var colW = widths.map(function (x) { return Math.round(41954 * x / sum); });
      var diff = 41954 - colW.reduce(function (a, c) { return a + c; }, 0);
      colW[colW.length - 1] += diff;
      var rowCnt = rows.length;
      var rowHeights = rows.map(function (r) {
        var mx = 1;
        r.forEach(function (c, ci) { mx = Math.max(mx, estCellLines(c, colW[ci])); });
        return 1282 * mx;
      });
      var totalH = rowHeights.reduce(function (a, c) { return a + c; }, 0);
      var tblId = ++tid;
      var s = '<hp:p id="' + (pid++) + '" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0">' +
        '<hp:tbl id="' + tblId + '" zOrder="0" numberingType="NONE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="' + rowCnt + '" colCnt="' + colCnt + '" cellSpacing="0" borderFillIDRef="2" noAdjust="0">' +
        '<hp:sz width="41954" widthRelTo="ABSOLUTE" height="' + totalH + '" heightRelTo="ABSOLUTE" protect="0"/>' +
        '<hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="0" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>' +
        '<hp:outMargin left="283" right="283" top="283" bottom="283"/><hp:inMargin left="510" right="510" top="141" bottom="141"/>';
      rows.forEach(function (r, ri) {
        s += '<hp:tr>';
        r.forEach(function (c, ci) {
          var cw = colW[ci];
          s += '<hp:tc name="" header="' + (b.head && ri === 0 ? '1' : '0') + '" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="2">' +
            '<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">' +
            hwpxCellParagraph(pid++, c, Math.max(500, cw - 1200)) +
            '</hp:subList><hp:cellAddr colAddr="' + ci + '" rowAddr="' + ri + '"/><hp:cellSpan colSpan="1" rowSpan="1"/>' +
            '<hp:cellSz width="' + cw + '" height="' + rowHeights[ri] + '"/><hp:cellMargin left="510" right="510" top="141" bottom="141"/></hp:tc>';
        });
        s += '</hp:tr>';
      });
      s += '</hp:tbl></hp:run>' +
        '<hp:linesegarray><hp:lineseg textpos="0" vertpos="0" vertsize="1000" textheight="1000" baseline="850" spacing="600" horzpos="0" horzsize="0" flags="393216"/></hp:linesegarray></hp:p>';
      return s;
    }
    model.forEach(function (b) {
      if (!b) return;
      switch (b.t) {
        case 'title': body.push(normalP(b.text, 'title')); break;
        case 'sub': body.push(normalP(String(b.text).replace(/\n/g, ' / '), 'sub')); break;
        case 'h2': body.push(normalP(b.text, 'h2')); break;
        case 'p': body.push(normalP(b.text)); break;
        case 'small': body.push(normalP('※ ' + String(b.text).replace(/\n/g, ' '))); break;
        case 'right': body.push(normalP(b.text)); break;
        case 'center': body.push(normalP(b.text)); break;
        case 'spacer': body.push(normalP('', 'blank')); break;
        case 'table': body.push(tableXml(b)); body.push(normalP('', 'blank')); break;
        default: break;
      }
    });
    if (!body.length) body.push(normalP('', 'blank'));
    var section = T.secOpen + body.join('') + '</hs:sec>';
    var files = [];
    files.push({ name: 'mimetype', data: b64ToU8(T.files['mimetype']) });
    ['version.xml', 'Contents/header.xml', 'Contents/section0.xml', 'Preview/PrvText.txt',
      'Preview/PrvImage.png', 'settings.xml', 'META-INF/container.rdf', 'Contents/content.hpf',
      'META-INF/container.xml', 'META-INF/manifest.xml'].forEach(function (n) {
      if (n === 'Contents/section0.xml') files.push({ name: n, data: section });
      else if (T.files[n]) files.push({ name: n, data: b64ToU8(T.files[n]) });
    });
    return zipStore(files);
  }

  /* ============================ 문서 모델 → 텍스트(기안문 복사용) ============================ */
  function modelToPlainText(model) {
    var out = [];
    model.forEach(function (b) {
      if (!b) return;
      switch (b.t) {
        case 'title': out.push(b.text); break;
        case 'sub': out.push(b.text); break;
        case 'h2': out.push(''); out.push(b.text); break;
        case 'p': out.push(b.text); break;
        case 'small': out.push('※ ' + b.text); break;
        case 'right': out.push(b.text); break;
        case 'center': out.push(b.text); break;
        case 'spacer': out.push(''); break;
        case 'table': {
          if (b.head) out.push(b.head.join(' | '));
          (b.rows || []).forEach(function (r) { out.push(r.join(' | ')); });
          break;
        }
        default: break;
      }
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ============================ 공통 포맷 ============================ */
  var TYPE_LABEL = { hourly: '시간강사', daily: '전일제 강사', contract: '기간제 교원(계약제 교원)' };
  var TYPE_SHORT = { hourly: '시간강사', daily: '전일제강사', contract: '기간제교원' };
  function typeLabel(type) { return TYPE_LABEL[type] || '시간강사'; }
  function safe(v, fallback) { v = (v == null ? '' : String(v)).trim(); return v || fallback || ''; }
  function orgWithHead(s) { return safe(s.org, '○○초등학교') + ' ' + safe(s.headTitle, '학교장'); }

  /* ============================ 탭1: 채용계약서 ============================ */
  function buildTeacherContract(t, calc) {
    var type = calc.type;
    var org = safe(t.schoolName, '○○초등학교');
    var grade = calc.grade;
    var empName = safe(t.empName, '성명 [서명 시 기재]');
    var empBirth = safe(t.empBirth, '서명 시 기재');
    var addr = safe(t.schoolAddress, '');
    var workLoc = org + (addr ? ' (' + addr + ')' : '');
    var subject = safe(t.subject, '담당 교과 수업 및 학교장이 정하는 업무');
    var payDay = safe(t.payDay, '매월 17일');
    var bank = safe(t.bank, '○○은행');
    var acct = safe(t.acct, '○○○-○○-○○○○○○');
    var signDate = fmtK(t.signDate || t.start);

    var m = [];
    m.push({ t: 'title', text: '채용계약서' });
    m.push({ t: 'sub', text: typeLabel(type) + ' · 2026학년도 강원특별자치도교육청 계약제교원 운영 지침 기준' });
    m.push({
      t: 'table', widths: [24, 76], rowLabel: true, rows: [
        ['임용권자(갑)', org + ' ' + safe(t.headTitle, '학교장') + ' (이하 "갑")'],
        ['근로자(을)', empName + ' (생년월일: ' + empBirth + ') (이하 "을")'],
        ['계약기간', fmtKD(t.start) + ' ~ ' + fmtKD(t.end) + ' (' + calc.contractDays + '일간)'],
        ['근무장소', workLoc],
        ['담당업무', subject]
      ]
    });

    m.push({ t: 'p', text: '제1조(계약기간) 갑과 을은 ' + fmtK(t.start) + '부터 ' + fmtK(t.end) + '까지(' + calc.contractDays + '일간) 위 근무장소에서 근로계약을 체결한다.' });
    m.push({ t: 'p', text: '제2조(근무장소 및 근무시간) 을은 ' + workLoc + '에서 근무하며, 근무시간은 ' + calc.hoursDesc + '으로 한다.' });
    m.push({ t: 'p', text: '제3조(업무내용) 을은 ' + subject + '에 관한 업무를 성실히 수행한다.' });

    if (type === 'hourly') {
      m.push({ t: 'p', text: '제4조(보수) 갑은 을에게 시간당 ' + comma(calc.hourlyRate) + '원의 강사료를 지급한다. 이는 2026년 강원특별자치도교육청 계약제교원 운영 지침에 따른 ' + grade.label + ' 단가이며, 예·체능·특성화(정원외) 교과의 경우 지침 범위(' + comma(30000) + '원~' + comma(50000) + '원) 내에서 정한다.' });
    } else if (type === 'daily') {
      m.push({ t: 'p', text: '제4조(보수) 갑은 을에게 1일 ' + comma(calc.dailyRate) + '원의 강사료를 지급한다. 이는 2026년 강원특별자치도교육청 계약제교원 운영 지침에 따른 ' + grade.label + ' 전일제 강사 단가 상한(' + comma(grade.dailyCap) + '원) 이내이다.' });
    } else {
      m.push({ t: 'p', text: '제4조(보수) 갑은 을에게 월 봉급 ' + comma(calc.monthlyPay) + '원을 지급한다. 이는 2026년 공무원보수규정 [별표 11] 유치원·초등학교·중학교·고등학교 교원 등의 봉급표 ' + calc.step + '호봉에 해당하며, 기간제교원은 같은 규정에 따라 고정급으로 지급한다.' });
    }

    if (type === 'contract') {
      m.push({ t: 'p', text: '제5조(수당 및 지급) ① 월 봉급은 주휴수당 상당액을 포함한 것으로 보며 별도로 산정하지 않는다. ② 보수 지급일은 ' + payDay + '로 하고, 을의 ' + bank + ' 계좌(' + acct + ')에 입금한다. ③ 급식비는 실제로 급식을 제공받은 날에 한하여 1식 ' + comma(calc.lunchRate) + '원을 공제한다.' });
    } else {
      m.push({ t: 'p', text: '제5조(수당 및 지급) ① 주휴수당: 주 15시간 이상 근무하고 소정근로일을 개근하며 다음 주에도 근무가 예정된 경우 (1주간 약속 근로시간 ÷ 40) × 8시간 × 시급으로 산정하여 지급한다(주당 산정액 ' + comma(calc.weeklyPayBase) + '원' + (calc.trunc10 ? ', 10원 미만 절사' : '') + '). ② 보수 지급일은 ' + payDay + '로 하고, 을의 ' + bank + ' 계좌(' + acct + ')에 입금한다. ③ 급식비는 실제로 급식을 제공받은 날에 한하여 1식 ' + comma(calc.lunchRate) + '원을 공제한다. ④ 시간강사가 다른 교원의 결원을 보결하는 경우 보결수당을 1시간당 22,000원(전지역) 지급한다.' + (type === 'daily' ? ' (전일제 강사는 보결수당 적용 제외)' : '') });
    }

    var ins = [];
    if (calc.ins.employment > 0) ins.push('고용보험료(근로자 0.9%)');
    if (calc.ins.pension > 0) ins.push('국민연금(4.5%)');
    if (calc.ins.health > 0) ins.push('건강보험료(3.545%)');
    if (calc.ins.ltc > 0) ins.push('장기요양보험료(0.4592%)');
    m.push({ t: 'p', text: '제6조(공제) 갑은 을의 보수에서 ① 소득세법에 따른 근로소득세 및 지방소득세, ② ' + (ins.length ? ins.join(', ') : '해당 사회보험료(해당되는 경우)') + ', ③ 제5조의 급식비를 공제한다.' });
    m.push({ t: 'p', text: '제7조(복무) 을은 「교육공무원법」 및 학교의 복무 규정을 준용하여 성실히 직무를 수행한다.' });
    if (type === 'contract') {
      m.push({ t: 'p', text: '제8조(휴가) 을의 휴가는 공무원 휴가 관련 규정을 준용한다.' });
    } else {
      m.push({ t: 'p', text: '제8조(휴가) 을은 수업 결손이 없도록 사전에 갑과 협의한다.' });
    }
    m.push({ t: 'p', text: '제9조(계약의 해지) ① 갑은 을이 「교육공무원법」 제10조의4의 결격사유에 해당하게 되거나, 성범죄·아동학대관련범죄 사실이 확인되거나, 임용 자격을 상실한 경우 등에는 이 계약을 해지할 수 있다. ② 을은 「근로기준법」 등 관계 법령에 따라 이 계약을 해지할 수 있다.' });
    m.push({ t: 'p', text: '제10조(신원 및 결격사유 확인) 을은 임용 결격사유가 없음을 확인하며, 성범죄 경력 및 아동학대관련범죄 전력 조회에 동의한다.' });
    m.push({ t: 'p', text: '제11조(비밀유지 및 개인정보 보호) 을은 업무 중 알게 된 학생·교직원의 개인정보와 비밀을 누설하지 아니하며, 개인정보를 처리할 때에는 관계 법령을 준수한다.' });
    m.push({ t: 'p', text: '제12조(기타) 이 계약서에 정하지 아니한 사항은 「근로기준법」, 「2026년 강원특별자치도교육청 계약제교원 운영 지침」 및 관계 법령에 따른다.' });
    m.push({ t: 'p', text: '제13조(계약서 보관) 이 계약서는 2부를 작성하여 갑과 을이 서명·날인한 후 각각 1부씩 보관한다.' });
    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: signDate });
    m.push({
      t: 'table', widths: [50, 50], rowLabel: false, rows: [
        ['임용권자(갑)\n' + org + ' ' + safe(t.headTitle, '학교장'), '근로자(을)\n' + empName + ' (서명 또는 인)'],
        ['주민등록번호: 서명 시 자필 기재', '주민등록번호: 서명 시 자필 기재']
      ]
    });
    m.push({ t: 'small', text: '본 계약서는 브라우저에서 입력값으로 생성한 초안입니다. 주민등록번호 입력란은 제공하지 않으며(서명 시 자필 기재), 실제 사용 전 학교 서식·결재 및 2026 계약제교원 운영 지침을 확인하세요.' });
    return m;
  }

  /* ============================ 탭1: 급여명세서 ============================ */
  function buildPayslip(t, calc) {
    var type = calc.type;
    var org = safe(t.schoolName, '○○초등학교');
    var empName = safe(t.empName, '성명 [서명 시 기재]');
    var payDay = safe(t.payDay, '매월 17일');
    var bank = safe(t.bank, '○○은행');
    var acct = safe(t.acct, '○○○-○○-○○○○○○');
    var signDate = fmtK(t.signDate || t.end);

    var m = [];
    m.push({ t: 'title', text: '급여명세서' });
    m.push({ t: 'sub', text: org + ' · 귀속기간: ' + fmtKD(t.start) + ' ~ ' + fmtKD(t.end) + ' (' + calc.contractDays + '일)' });
    m.push({
      t: 'table', widths: [20, 30, 20, 30], rowLabel: true, rows: [
        ['성명', empName, '직위(구분)', typeLabel(type)],
        ['근무기간', fmtK(t.start) + ' ~ ' + fmtK(t.end), '지급일', payDay],
        ['지급계좌', bank + ' ' + acct, '근무지역', safe(t.city, '') + ' ' + safe(t.area, '') + ' (' + calc.grade.label + ')']
      ]
    });

    m.push({ t: 'h2', text: '1. 지급 내역' });
    var payRows = [];
    if (type === 'hourly') payRows.push(['강사료', comma(calc.totalHours) + '시간 × ' + comma(calc.hourlyRate) + '원', comma(calc.basePay)]);
    else if (type === 'daily') payRows.push(['전일제 강사료', comma(calc.workDays) + '일 × ' + comma(calc.dailyRate) + '원', comma(calc.basePay)]);
    else payRows.push(['봉급', calc.step + '호봉 월 봉급 ' + comma(calc.monthlyPay) + '원 월할 계산(' + calc.monthSummary + ')', comma(calc.basePay)]);
    payRows.push(['주휴수당', type === 'contract' ? '월 봉급에 포함(별도 산정 안 함)' : ('주 ' + calc.weeklyHours + '시간 기준 ' + calc.weeklyEligibleWeeks + '주 산정'), comma(calc.weeklyPay)]);
    payRows.push(['지급 합계', '', comma(calc.gross)]);
    m.push({
      t: 'table', head: ['항목', '산출 내역', '금액(원)'], widths: [24, 50, 26],
      rows: payRows, rowClasses: ['', '', 'sum-row']
    });

    m.push({ t: 'h2', text: '2. 공제 내역' });
    var dedRows = [];
    if (calc.lunchCount > 0) dedRows.push(['급식비', calc.lunchCount + '식 × ' + comma(calc.lunchRate) + '원', comma(calc.lunchDeduct)]);
    if (calc.ins.employment > 0) dedRows.push(['고용보험료', '지급액 × ' + calc.rates.employment + '%', comma(calc.ins.employment)]);
    if (calc.ins.pension > 0) dedRows.push(['국민연금', '지급액 × ' + calc.rates.pension + '%', comma(calc.ins.pension)]);
    if (calc.ins.health > 0) dedRows.push(['건강보험료', '지급액 × ' + calc.rates.health + '%', comma(calc.ins.health)]);
    if (calc.ins.ltc > 0) dedRows.push(['장기요양보험료', '지급액 × ' + calc.rates.ltc + '%', comma(calc.ins.ltc)]);
    dedRows.push(['근로소득세', calc.taxLabel, comma(calc.tax)]);
    dedRows.push(['지방소득세', '소득세 × 10%', comma(calc.localTax)]);
    dedRows.push(['공제 합계', '', comma(calc.totalDeduct)]);
    m.push({
      t: 'table', head: ['항목', '산출 내역', '금액(원)'], widths: [24, 50, 26],
      rows: dedRows, rowClasses: dedRows.map(function (r, i) { return i === dedRows.length - 1 ? 'sum-row' : ''; })
    });

    m.push({ t: 'table', widths: [30, 70], rowLabel: true, rows: [['실지급액', won(calc.net)]] });
    m.push({ t: 'small', text: '급식비는 실제 급식을 제공받은 날만 공제하며, 4대보험료와 소득세는 입력된 요율·방식에 따른 참고 금액입니다. ' + (calc.trunc10 ? '10원 미만은 절사했습니다.' : '10원 미만은 절사하지 않았습니다.') });

    if (type === 'contract' && calc.monthRows && calc.monthRows.length) {
      m.push({ t: 'h2', text: '3. 월별 봉급 산정 내역' });
      m.push({
        t: 'table', head: ['귀속월', '재직일수', '해당 월 일수', '봉급(원)'], widths: [24, 22, 22, 32],
        rows: calc.monthRows.map(function (r) { return [r.month, r.days, r.monthDays, comma(r.pay)]; }),
        rowClasses: calc.monthRows.map(function (r, i) { return i === calc.monthRows.length - 1 ? 'sum-row' : ''; })
      });
    } else if (calc.weekRows && calc.weekRows.length) {
      m.push({ t: 'h2', text: '3. 주휴수당 산정 내역' });
      m.push({
        t: 'table', head: ['주차', '기간', '약속시간', '개근', '다음 주 근무', '주휴수당(원)'], widths: [10, 30, 14, 12, 16, 18],
        rows: calc.weekRows.map(function (w) {
          return [w.label, w.range, w.hours + '시간', w.full ? 'O' : 'X', w.next ? 'O' : 'X', comma(w.pay)];
        })
      });
    }

    m.push({ t: 'h2', text: '4. 확인' });
    m.push({ t: 'p', text: '위 금액을 정히 영수합니다.' });
    m.push({
      t: 'table', widths: [50, 50], rowLabel: false, rows: [
        ['수령인: ' + empName + ' (서명)', '발급일: ' + signDate],
        ['발행인: ' + org + ' ' + safe(t.headTitle, '학교장') + ' (직인)', '주민등록번호: 서명 시 자필 기재']
      ]
    });
    m.push({ t: 'small', text: '본 급여명세서는 입력값 기준 참고용 초안이며, 실제 지급액은 학교 회계 절차와 확정된 호봉·요율에 따라 달라질 수 있습니다.' });
    return m;
  }

  /* ============================ 탭2: 공통 값 계산 ============================ */
  function staffCommon(s) {
    var org = safe(s.org, '○○초등학교');
    var headTitle = safe(s.headTitle, '학교장');
    var noticeNo = safe(s.noticeNo, '2026-01').replace(/제|호/g, '').replace(/\s/g, '');
    var d = s.dates || {};
    var cnt = Math.max(0, parseInt(s.count, 10) || 0);
    var reservePct = Math.max(0, Number(s.reserveRate) || 0);
    var reserveN = cnt ? Math.max(0, Math.min(Math.ceil(cnt * reservePct / 100), cnt * 2)) : 0;
    var isFixed = s.contractType === '기간제';
    var months = (isFixed && d.hireStart && s.end) ? (diffDays(d.hireStart, s.end) || 0) : null;
    var under9 = isFixed && months != null && months < 270; // 약 9개월(9*30일)
    var totalP = Math.max(1, parseInt(s.panelTotal, 10) || 3);
    var extP = Math.max(0, parseInt(s.panelExternal, 10) || 0);
    var retStart = d.finalPass ? addDays(d.finalPass, 14) : '';
    var retEnd = d.finalPass ? addDays(d.finalPass, 180) : '';
    var noticeDays = (d.noticeStart && d.applyEnd) ? diffDays(d.noticeStart, d.applyEnd) : null;
    return {
      org: org, headTitle: headTitle, noticeNo: noticeNo, noticeLabel: org + ' 공고 제' + noticeNo + '호',
      cnt: cnt, reservePct: reservePct, reserveN: reserveN, isFixed: isFixed, months: months, under9: under9,
      totalP: totalP, extP: extP, extPct: Math.round(extP / totalP * 1000) / 10,
      retStart: retStart, retEnd: retEnd, noticeDays: noticeDays,
      contractDesc: isFixed ? ('기간제 근로계약 ' + fmtK(d.hireStart || s.start) + ' ~ ' + fmtK(s.end || '') + ' (약 ' + Math.round((months || 0) / 30) + '개월)') : '기간의 정함이 없는 근로계약(무기계약)',
      workPeriod: isFixed ? (fmtK(d.hireStart || s.start) + ' ~ ' + fmtK(s.end || '')) : '계약기간의 정함 없음(무기계약)',
      cite: safe(s.basis, '강원특별자치도교육청 교육공무직 공정채용 지침(2026. 12. 수정)')
    };
  }

  /* ============================ 탭2: 채용계획(안) ============================ */
  function buildStaffPlan(s) {
    var c = staffCommon(s);
    var T = window.GWHiringData.STAFF_TEXT;
    var job = safe(s.job, '○○직종');
    var group = safe(s.jobGroup, '무기계약직종');
    var m = [];
    m.push({ t: 'title', text: '교육공무직(' + job + ') 채용 계획(안)' });
    m.push({ t: 'sub', text: c.org + ' · 공고 제' + c.noticeNo + '호' });
    m.push({
      t: 'table', widths: [20, 80], rowLabel: true, rows: [
        ['관련 근거', c.cite],
        ['추진 사유', safe(s.reason, job + ' 결원 보충 등 기관 운영상 필요')]
      ]
    });
    m.push({ t: 'h2', text: '1. 채용 개요' });
    m.push({
      t: 'table', widths: [22, 78], rowLabel: true, rows: [
        ['직종 및 인원', job + '(' + group + ') ' + c.cnt + '명'],
        ['근로형태', c.contractDesc],
        ['근무시간', safe(s.hours, '주 40시간 (08:30~17:30, 월~금)')],
        ['근무장소', safe(s.workplace, c.org)],
        ['보수', safe(s.payText, '「강원특별자치도교육청 교육공무직 보수 기준」에 따름')],
        ['업무내용', safe(s.duties, job + ' 관련 업무')],
        ['응시자격', safe(s.req, '채용공고문 참조')]
      ]
    });
    m.push({ t: 'h2', text: '2. 전형 방법 및 배점' });
    m.push({ t: 'p', text: '가. 1차 서류전형(50점): 자격 25점 + 경력 25점. 나. 2차 면접전형(50점). 합계 100점.' });
    m.push({ t: 'p', text: '나. 면접전형은 만점의 50% 미만(25점 미만)인 자를 과락으로 불합격 처리함.' });
    m.push({ t: 'p', text: '다. 경력 인정: 최대 3년. 강원특별자치도교육감 소속 기관(학교) 및 강원특별자치도 소재 「초·중등교육법」 제2조의 학교에서 응시 해당 직종(유사직종 포함)으로 근무한 경력만 인정함.' });
    m.push({ t: 'p', text: '라. 동점자 처리: 서류전형 동점자는 모두 합격 처리하며, 최종합격자는 면접 → 경력 → 자격 전형 고득점자 순으로 선발함. 선발예정인원을 초과하는 동점자는 취업지원 대상자를 우선함.' });
    m.push({ t: 'p', text: '마. 취업지원 대상자 가산점: 만점의 10% 또는 5% 부여(선발예정인원의 30% 초과 불가).' });
    m.push({ t: 'p', text: '바. 면접위원 구성: 총 ' + c.totalP + '명 중 채용기관 외 기관(학교) 소속 공무원 또는 외부위원 ' + c.extP + '명(' + c.extPct + '%) — 총수의 1/3 이상 구성' + (c.under9 ? '. 계약기간 9개월 미만의 기간제근로자 채용으로 채용기관 소속 공무원만으로 구성 가능.' : '.') });
    m.push({ t: 'h2', text: '3. 추진 일정' });
    m.push({
      t: 'table', head: ['구분', '일자', '비고'], widths: [26, 36, 38], rows: [
        ['채용공고', fmtKD(s.dates.noticeStart), '기관 누리집 등 (' + (c.noticeDays == null ? '-' : c.noticeDays + '일간)')],
        ['원서접수', fmtK(s.dates.applyStart) + ' ~ ' + fmtK(s.dates.applyEnd), safe(s.reception, c.org + ' 행정실')],
        ['서류전형 합격자 발표', fmtKD(s.dates.docPass), '기관 홈페이지 공고'],
        ['면접전형', fmtKD(s.dates.interview), '서류전형 합격자 대상'],
        ['최종합격자 발표', fmtKD(s.dates.finalPass), '기관 홈페이지 공고'],
        ['임용 예정일', fmtKD(s.dates.hireStart), '신체검사 결과 확인 후 계약 체결']
      ]
    });
    m.push({ t: 'h2', text: '4. 예비합격자' });
    m.push({ t: 'p', text: '선발예정인원의 ' + c.reservePct + '%(' + c.reserveN + '명, 2배수 내)를 예비합격자로 둔다. 유효기간은 최종합격자 발표일부터 3개월로 하되, 해당 분야의 차기 채용공고 시 그 공고일 전까지 운영한다.' });
    m.push({ t: 'h2', text: '5. 채용서류 반환 및 보존' });
    m.push({ t: 'p', text: '채용 여부 확정일(' + fmtK(s.dates.finalPass) + ')부터 14일~180일 사이의 기간 중 구직자가 채용서류 반환을 청구할 수 있음. 청구일부터 14일 이내 반환하며, 반환 고지는 채용공고문에 게재함. 공공기록물법에 따라 5년 보존할 수 있음.' });
    m.push({ t: 'h2', text: '6. 채용 신체검사' });
    m.push({ t: 'p', text: '국민건강보험공단 ‘채용 건강검진 대체 통보서’(무료, 검진일부터 6개월 이내) 제출이 원칙이며, 불가피한 경우 보건소 ‘결핵검사결과서’(기관 부담)로 확인함. 급식종사직종은 ‘건강진단결과서(구 보건증)’(구직자 부담)를 제출함. 신규채용자는 채용일부터 1개월 이내 잠복결핵검진을 실시함.' });
    m.push({ t: 'h2', text: '7. 공정채용 및 행정사항' });
    m.push({ t: 'p', text: '가. 채용 결격사유(규칙 제8조) 확인 및 비위면직자 취업제한 관련 체크리스트를 징구함.' });
    m.push({ t: 'p', text: '나. 채용공고는 원서접수 마감일 전 5일 이상 기관 누리집 등에 게시하고, 불가피한 사유로 변경하는 경우 마감일 3일 전까지 변경공고함.' });
    m.push({ t: 'p', text: '다. 채용서류에 용모·키·체중 등 신체적 조건, 출신지역·혼인여부·재산 등 개인정보를 요구하지 않음.' });
    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: fmtK(s.dates.noticeStart || s.today || '') });
    m.push({ t: 'center', text: c.org + ' ' + c.headTitle });
    m.push({ t: 'small', text: '결재: 기안자 ○○○ · 검토자 ○○○ · 결재권자 ' + c.headTitle + ' — ' + T.fairness });
    return m;
  }

  /* ============================ 탭2: 채용공고문 ============================ */
  function buildStaffNotice(s) {
    var c = staffCommon(s);
    var job = safe(s.job, '○○직종');
    var group = safe(s.jobGroup, '무기계약직종');
    var email = safe(s.email, '');
    var phone = safe(s.phone, '○○○-○○○○-○○○○');
    var req = safe(s.req, '채용공고문 참조');
    var m = [];
    m.push({ t: 'sub', text: c.noticeLabel });
    m.push({ t: 'title', text: '교육공무직(' + job + ') 채용 공고' });
    m.push({ t: 'p', text: c.org + '에서 교육공무직(' + job + ')을 다음과 같이 공개 채용하오니, 관심 있는 분들의 많은 응모 바랍니다.' });

    m.push({ t: 'h2', text: '1. 채용분야 및 근로조건' });
    m.push({
      t: 'table', widths: [24, 76], rowLabel: true, rows: [
        ['채용직종', job + ' (' + group + ')'],
        ['채용인원', c.cnt + '명'],
        ['업무내용', safe(s.duties, job + ' 관련 업무')],
        ['응시자격', req],
        ['보수', safe(s.payText, '「강원특별자치도교육청 교육공무직 보수 기준」에 따름(2026년)')],
        ['근로기간', c.workPeriod],
        ['근무시간', safe(s.hours, '주 40시간 (08:30~17:30, 월~금)')],
        ['근무장소', safe(s.workplace, c.org)]
      ]
    });

    m.push({ t: 'h2', text: '2. 응시자격 및 우대조건' });
    m.push({ t: 'p', text: '가. 응시자격: ' + req });
    m.push({ t: 'p', text: '나. 결격사유: 다음 각 호의 어느 하나에 해당하는 사람은 임용할 수 없습니다. ' + window.GWHiringData.STAFF_TEXT.disqualify });
    m.push({ t: 'p', text: '다. 우대조건: ' + safe(s.pref, '취업지원 대상자(국가유공자 등) 가산점 부여, 장애인 등 사회형평적 채용 우대') });
    m.push({ t: 'p', text: '라. 「국가유공자 등 예우 및 지원에 관한 법률」 등에 따른 취업지원 대상자에게는 만점의 10% 또는 5%의 가산점을 부여합니다. 가산점을 받아 합격하는 취업지원 대상자는 선발예정인원의 30%를 초과할 수 없습니다(응시자 수가 선발예정인원과 같거나 그보다 적은 경우 미적용).' });
    m.push({ t: 'p', text: '마. 성별·연령·학력·신체조건 등에 대한 불합리한 제한을 두지 않습니다.' });

    m.push({ t: 'h2', text: '3. 전형방법 및 배점' });
    m.push({
      t: 'table', head: ['단계', '전형요소', '배점'], widths: [28, 44, 28], rows: [
        ['서류전형(1차)', '자격 25점 + 경력 25점', '50점'],
        ['면접전형(2차)', '업무전문성·인성태도·발전가능성·의사발표력 등', '50점'],
        ['합계', '', '100점']
      ]
    });
    m.push({ t: 'p', text: '가. 면접전형은 만점의 50% 미만(25점 미만)인 자를 과락으로 불합격 처리합니다.' });
    m.push({ t: 'p', text: '나. 서류전형 경력 인정: 최대 3년. 강원특별자치도교육감 소속 기관(학교) 및 강원특별자치도에 소재한 「초·중등교육법」 제2조의 학교에서 응시 해당 직종(유사직종 포함)으로 근무한 경력만 인정합니다.' });
    m.push({ t: 'p', text: '다. 동점자 처리: 서류전형(1차) 동점자는 모두 합격 처리하며, 최종합격자는 서류전형과 면접전형 합산 고득점자 순으로 선발합니다. 합산결과 동점자는 면접 → 경력 → 자격 전형 고득점자 순으로 선발하며, 선발예정인원을 초과하는 동점자는 취업지원 대상자를 우선하여 합격 처리합니다.' });
    m.push({ t: 'p', text: '라. 면접위원 구성: 면접위원 총수의 3분의 1 이상을 채용기관 외의 기관(학교) 소속 공무원 또는 외부위원으로 구성합니다.' + (c.under9 ? ' 계약기간 9개월 미만의 기간제근로자 채용으로 채용기관 소속 공무원만으로 구성할 수 있습니다.' : '') });

    m.push({ t: 'h2', text: '4. 원서접수' });
    m.push({ t: 'p', text: '가. 접수기간: ' + fmtKD(s.dates.applyStart) + ' ~ ' + fmtKD(s.dates.applyEnd) + ' (근무시간 내 접수, 마감일 도착분까지)' });
    m.push({ t: 'p', text: '나. 접수처: ' + safe(s.reception, c.org + ' 행정실') + (email ? ' / 전자우편: ' + email : '') });
    m.push({ t: 'p', text: '다. 제출서류: ① 응시원서 1부 ② 자기소개서 1부 ③ 각종 자격증 및 경력증명서 각 1부(해당자에 한함) ④ 개인정보 수집 및 이용동의서 1부 ⑤ 최종학력증명서 1부(해당자에 한함). 최종합격자에 한하여 주민등록등본 또는 가족관계증명서 1부, 성범죄 경력 및 아동학대관련범죄 전력 조회 동의서 1부, 채용 건강검진 대체 통보서(또는 결핵검사결과서)를 제출합니다.' });
    m.push({ t: 'p', text: '라. 응시자는 용모·키·체중 등 신체적 조건, 출신지역·혼인여부·재산, 직계존비속 및 형제자매의 학력·직업·재산에 관한 사항을 기재할 수 없습니다(「채용절차의 공정화에 관한 법률」 제4조의3).' });

    m.push({ t: 'h2', text: '5. 전형일정' });
    m.push({
      t: 'table', head: ['구분', '일자', '비고'], widths: [26, 36, 38], rows: [
        ['채용공고', fmtKD(s.dates.noticeStart), '기관 누리집 등'],
        ['원서접수', fmtK(s.dates.applyStart) + ' ~ ' + fmtK(s.dates.applyEnd), '마감일 도착분까지'],
        ['서류전형 합격자 발표', fmtKD(s.dates.docPass), '기관 홈페이지 공고'],
        ['면접전형', fmtKD(s.dates.interview), '서류전형 합격자에 한함'],
        ['최종합격자 발표', fmtKD(s.dates.finalPass), '기관 홈페이지 공고'],
        ['임용 예정일', fmtKD(s.dates.hireStart), '신체검사 결과 정상인 경우 계약 체결']
      ]
    });
    m.push({ t: 'p', text: '※ 상기 일정은 기관 사정에 따라 변경될 수 있으며, 변경 시 원서접수 마감일 3일 전까지 기관 홈페이지에 공고합니다.' });

    m.push({ t: 'h2', text: '6. 합격자 결정 및 예비합격자' });
    m.push({ t: 'p', text: '가. 최종합격자는 서류전형(50점)과 면접전형(50점) 합산결과 고득점자 순으로 선발하며, 최종합격자 발표 전 응시자격·우대요건 증빙자료를 확인합니다.' });
    m.push({ t: 'p', text: '나. 결격사유 발생, 최종합격자의 채용 포기, 채용계약 체결 후 중도 퇴사 등에 대비하여 선발예정인원의 2배수 내에서 예비합격자 ' + c.reservePct + '%(' + c.reserveN + '명)를 둘 수 있습니다. 예비합격자의 채용유효기간은 최종합격자 발표일부터 3개월로 하되, 차기 채용공고 시 그 공고일 전까지 운영합니다.' });

    m.push({ t: 'h2', text: '7. 합격 취소' });
    m.push({ t: 'p', text: '부정한 방법으로 시험에 응시한 자, 응시원서 기재내용을 입증할 서류를 제출하지 못한 자, 허위·위조 등 부당한 방법으로 서류를 제출한 자, 채용비리로 인한 합격자 등은 합격을 취소하거나 근로계약을 해지할 수 있습니다.' });

    m.push({ t: 'h2', text: '8. 채용서류 반환 안내' });
    m.push({ t: 'p', text: '가. 구직자(확정된 채용대상자 제외)는 채용 여부가 확정된 날부터 14일에서 180일 사이의 기간 중에 채용서류 반환을 청구할 수 있습니다. (청구기간: ' + (c.retStart ? fmtK(c.retStart) + ' ~ ' + fmtK(c.retEnd) : '최종합격자 발표일부터 14일~180일') + ')' });
    m.push({ t: 'p', text: '나. 청구방법: 「채용절차의 공정화에 관한 법률 시행규칙」 별지 제3호서식(채용서류 반환청구서)을 누리집·전자우편·팩스 등으로 제출. (누리집·전자우편으로 제출된 서류, 구직자가 구인자의 요구 없이 자발적으로 제출한 서류는 반환 제외)' });
    m.push({ t: 'p', text: '다. 구인자는 본인 확인 후 반환청구를 한 날부터 14일 이내에 반환하며, 반환 비용은 원칙적으로 구인자가 부담합니다(우편법에 따른 범위에서 구직자 부담 가능).' });
    m.push({ t: 'p', text: '라. 반환 청구기간이 지나거나 반환하지 아니한 채용서류는 「개인정보 보호법」에 따라 파기하며, 공공기록물법에 따라 공공기록물로 등록·관리하는 경우 5년간 보존할 수 있습니다.' });

    m.push({ t: 'h2', text: '9. 채용 신체검사' });
    m.push({ t: 'p', text: '가. 최종합격자는 「결핵예방법」 제13조 등에 따른 검사를 위해 국민건강보험공단 ‘채용 건강검진 대체 통보서’(무료, 검진일부터 6개월 이내, 흉부촬영 결과 정상 또는 비활동성폐결핵)를 제출하는 것이 원칙입니다.' });
    m.push({ t: 'p', text: '나. 불가피한 경우 보건소 ‘결핵검사결과서’(최종합격 통보 후 1주일 이내, 비용 기관 부담)로 확인합니다. 급식종사직종은 ‘건강진단결과서(구 보건증)’(유효기간 6개월, 구직자 부담)를 제출합니다.' });
    m.push({ t: 'p', text: '다. 신규 채용자는 채용일부터 1개월 이내에 잠복결핵검진을 받아야 합니다.' });

    m.push({ t: 'h2', text: '10. 남녀 고용평등 및 장애인 임용 등' });
    m.push({ t: 'p', text: '「남녀고용평등과 일·가정 양립 지원에 관한 법률」에 따라 채용에서 성별에 따른 차별을 하지 않으며, 모성 보호를 위해 노력합니다. 장애인 등 사회형평적 채용을 권장하며, 업무 수행에 정당한 편의가 필요한 경우 지원합니다.' });

    m.push({ t: 'h2', text: '11. 기타사항' });
    m.push({ t: 'p', text: '가. 정당한 사유 없이 채용광고 내용을 구직자에게 불리하게 변경하지 않으며, 불가피한 사유로 변경하는 경우 원서접수 마감일 3일 전까지 변경내용을 공고합니다.' });
    m.push({ t: 'p', text: '나. 응시원서 접수 결과 응시자가 선발예정인원과 같거나 선발예정인원보다 적을 경우 원서접수일·시험 실시일 등을 다시 정하여 1회 이상 재공고할 수 있습니다.' });
    m.push({ t: 'p', text: '다. 문의처: ' + safe(s.reception, c.org + ' 행정실') + ', 담당자 전화 ' + phone + (email ? ', 전자우편 ' + email : '') });
    m.push({ t: 'p', text: '라. 부정청탁 및 금품수수 금지 등 공정채용 관련 법령을 준수하여야 합니다.' });
    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: fmtK(s.dates.noticeStart || s.today || '') });
    m.push({ t: 'center', text: c.org + ' ' + c.headTitle + ' (직인)' });
    m.push({ t: 'small', text: '붙임: 응시원서, 자기소개서, 개인정보 수집 및 이용동의서 등 서식 각 1부.' });
    return m;
  }

  /* ============================ 탭2: K-에듀파인 기안문(텍스트) ============================ */
  function buildStaffDraft(s) {
    var c = staffCommon(s);
    var job = safe(s.job, '○○직종');
    var group = safe(s.jobGroup, '무기계약직종');
    var d = s.dates;
    var L = [];
    L.push('[' + c.org + ' 공고 제' + c.noticeNo + '호]');
    L.push('');
    L.push('교육공무직(' + job + ') 채용 계획(안)');
    L.push('');
    L.push('1. 관련 근거: ' + c.cite + ', 같은 지침 제9조제1항 등');
    L.push('2. 추진 사유: ' + safe(s.reason, job + ' 결원 보충 등 기관 운영상 필요'));
    L.push('3. 채용 개요');
    L.push('  - 직종 및 인원: ' + job + '(' + group + ') ' + c.cnt + '명');
    L.push('  - 근로형태: ' + c.contractDesc);
    L.push('  - 근무시간: ' + safe(s.hours, '주 40시간 (08:30~17:30, 월~금)'));
    L.push('  - 근무장소: ' + safe(s.workplace, c.org));
    L.push('  - 보수: ' + safe(s.payText, '「강원특별자치도교육청 교육공무직 보수 기준」에 따름'));
    L.push('  - 응시자격: ' + safe(s.req, '채용공고문 참조'));
    L.push('4. 전형 방법: 서류전형(1차) 50점(자격 25점 + 경력 25점) + 면접전형(2차) 50점. 면접 만점의 50% 미만(25점 미만) 과락.');
    L.push('   경력 인정: 최대 3년(도내 소재 기관·학교의 응시 해당 직종·유사직종 경력만 인정)');
    L.push('5. 면접위원 구성: 총 ' + c.totalP + '명 중 외부위원 ' + c.extP + '명(' + c.extPct + '%, 1/3 이상)' + (c.under9 ? ' — 계약기간 9개월 미만으로 내부 공무원만 구성 가능' : ''));
    L.push('6. 추진 일정');
    L.push('  - 채용공고: ' + fmtKD(d.noticeStart) + ' (공고기간 ' + (c.noticeDays == null ? '-' : c.noticeDays + '일)'));
    L.push('  - 원서접수: ' + fmtK(d.applyStart) + ' ~ ' + fmtK(d.applyEnd));
    L.push('  - 서류전형 합격자 발표: ' + fmtKD(d.docPass));
    L.push('  - 면접전형: ' + fmtKD(d.interview));
    L.push('  - 최종합격자 발표: ' + fmtKD(d.finalPass));
    L.push('  - 임용 예정일: ' + fmtKD(d.hireStart));
    L.push('7. 예비합격자: 선발예정인원의 ' + c.reservePct + '%(' + c.reserveN + '명, 2배수 내), 유효기간 최종합격자 발표일부터 3개월');
    L.push('8. 채용서류 반환: 확정일(' + fmtK(d.finalPass) + ')부터 14일~180일 사이 청구, 청구일부터 14일 이내 반환, 공공기록물법에 따라 5년 보존');
    L.push('9. 채용 신체검사: 국민건강보험공단 채용 건강검진 대체 통보서(무료) 원칙, 급식종사직종은 건강진단결과서(구 보건증), 신규채용자 잠복결핵검사(1개월 이내)');
    L.push('10. 공정채용: 결격사유 확인(규칙 제8조) 및 비위면직자 취업제한 체크리스트 징구, 부정합격자 합격취소 사유 공고');
    L.push('');
    L.push('붙임: 채용공고문 1부. 끝.');
    return L.join('\n');
  }

  /* ============================ 문서 모델 → AOA (XLSX용) ============================ */
  function modelToAoa(model) {
    var aoa = [];
    model.forEach(function (b) {
      if (!b) return;
      if (b.t === 'title') { aoa.push([b.text]); aoa.push([]); }
      else if (b.t === 'sub' || b.t === 'h2' || b.t === 'p' || b.t === 'small' || b.t === 'center' || b.t === 'right') aoa.push([b.text]);
      else if (b.t === 'spacer') aoa.push([]);
      else if (b.t === 'table') {
        if (b.head) aoa.push(b.head.slice());
        (b.rows || []).forEach(function (r) { aoa.push(r.slice()); });
        aoa.push([]);
      }
    });
    return aoa;
  }

  function buildXlsxU8(aoa, sheetName) {
    if (!window.XLSX) return null;
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    var colWidths = [];
    aoa.forEach(function (r) {
      (r || []).forEach(function (c, i) {
        var len = String(c == null ? '' : c).replace(/[^\x00-\xff]/g, '가').length;
        colWidths[i] = Math.max(colWidths[i] || 8, Math.min(60, len + 2));
      });
    });
    if (colWidths.length) ws['!cols'] = colWidths.map(function (w) { return { wch: w }; });
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName || '문서');
    var arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Uint8Array(arr);
  }

  /* ============================ 공개 API ============================ */
  window.GWDoc = {
    escHtml: escHtml, escXml: escXml,
    modelToSheetHtml: modelToSheetHtml, modelToHtmlInner: modelToHtmlInner,
    modelToDocFile: modelToDocFile, modelToDocxU8: modelToDocxU8, modelToHwpxU8: modelToHwpxU8,
    modelToPlainText: modelToPlainText, modelToAoa: modelToAoa, buildXlsxU8: buildXlsxU8,
    zipStore: zipStore, u8ToBase64: u8ToBase64,
    typeLabel: typeLabel, typeShort: TYPE_SHORT,
    buildTeacherContract: buildTeacherContract, buildPayslip: buildPayslip,
    buildStaffPlan: buildStaffPlan, buildStaffNotice: buildStaffNotice, buildStaffDraft: buildStaffDraft
  };
})();
