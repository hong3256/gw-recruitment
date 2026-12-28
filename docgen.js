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

  /* ---------- 통일된 종료일 포함 달력상 기간 계산 ----------
     종료일 다음 날(end + 1일) 기준으로 월/일 차이를 계산한다.
     예) 2027-02-01~2027-02-28 → 2027-03-01 기준 정확히 1개월
         2027-01-01~2027-06-30 → 2027-07-01 기준 정확히 6개월
         2027-01-01~2027-06-29 → 2027-06-30 기준 5개월(6개월 미만) */
  function calendarMonths(start, end) {
    var d1 = parseISO(start), dEnd = parseISO(end);
    if (!d1 || !dEnd) return null;
    if (diffDays(start, end) < 0) return null;
    var d2 = parseISO(addDays(end, 1));
    var m = (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth());
    if (d2.getDate() < d1.getDate()) m -= 1;
    return Math.max(0, m);
  }
  function calendarPeriod(start, end) {
    if (calendarMonths(start, end) == null) return null;
    var months = calendarMonths(start, end);
    var e1 = addDays(end, 1);
    var anchor = addMonths(start, months);
    var rem = Math.max(0, diffDays(anchor, e1));
    return { months: months, remainderDays: rem, totalDays: diffDays(start, end) + 1 };
  }
  function monthsAtLeast(start, end, n) {
    var m = calendarMonths(start, end);
    return m != null && m >= n;
  }
  /* 종료일 포함 달력상 기간의 소수 개월(경계는 정확히 정수, 나머지 일수는 /30.44) */
  function calendarMonthsExact(start, end) {
    var p = calendarPeriod(start, end);
    if (!p) return 0;
    return p.months + p.remainderDays / 30.44;
  }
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
    calendarMonths: calendarMonths, calendarPeriod: calendarPeriod, monthsAtLeast: monthsAtLeast, calendarMonthsExact: calendarMonthsExact,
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
  /* 문서 끝부분(날짜·서명·발신명의·근거 각주)은 한 덩어리로 묶어
     A4 인쇄에서 쪽 아래에 가지런히 놓이도록 .doc-foot 으로 감싼다. (화면 CSS에는 영향 없음) */
  function closingFootStart(model) {
    var n = model.length, i = n;
    while (i > 0 && model[i - 1] && model[i - 1].t === 'small') i--;
    var j = i;
    while (j > 0) {
      var b = model[j - 1]; if (!b) break;
      var t = b.t;
      if (t === 'spacer' || t === 'center' || t === 'right' || t === 'table') { j--; continue; }
      break;
    }
    var hasSig = false;
    for (var k = j; k < i; k++) {
      var tk = model[k] && model[k].t;
      if (tk === 'center' || tk === 'right' || tk === 'table') { hasSig = true; break; }
    }
    if (hasSig) return j;
    return i < n ? i : -1;
  }

  function modelToHtmlInner(model) {
    var out = [];
    var footStart = closingFootStart(model);
    var footOutStart = footStart >= 0 ? -1 : -2;
    model.forEach(function (b, bi) {
      if (bi === footStart) footOutStart = out.length;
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
    if (footOutStart >= 0 && footOutStart < out.length) {
      return out.slice(0, footOutStart).join('\n') +
        (footOutStart > 0 ? '\n' : '') +
        '<div class="doc-foot">\n' + out.slice(footOutStart).join('\n') + '\n</div>';
    }
    return out.join('\n');
  }

  function modelToSheetHtml(model) {
    return '<div class="doc-sheet">' + modelToHtmlInner(model) + '</div>';
  }

  function modelsToSheetsHtml(models) {
    return (models || []).map(function (m) { return modelToSheetHtml(m); }).join('\n');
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

  /* ============================ 탭1: 채용계약서 (공식 hwpx 양식 반영) ============================ */
  /* ① 기간제교원 채용계약서(제1조~제16조)  ② (시간제/전일제/전일제(연장)) 강사 채용계약서(제1조~제14조) */
  function teacherContractForm(t, calc) {
    var f = t.contractForm || 'auto';
    if (['contract', 'hourly', 'daily', 'dailyExt'].indexOf(f) < 0) {
      return calc.type === 'contract' ? 'contract' : (calc.type === 'daily' ? 'daily' : 'hourly');
    }
    return f;
  }
  function teacherRowStats(t) {
    var rows = (t.rows || []).filter(function (r) { return r && r.date && !r.absent; });
    var hours = rows.reduce(function (a, r) { return a + pNum(r.hours); }, 0);
    var whs = t.weekHours || [];
    var wd = 0, wh = 0;
    for (var i = 0; i < 7; i++) { var h = pNum(whs[i]); if (h > 0) { wd++; wh += h; } }
    var dailyHours = wd > 0 ? Math.round((wh / wd) * 10) / 10 : 8;
    return { classDays: rows.length, totalHours: hours, weekDays: wd || 5, dailyHours: dailyHours, weeklyHours: wh };
  }
  function teacherWorkDayCount(t, start, end) {
    if (!start || !end || end < start) return 0;
    var cnt = 0, cur = start, guard = 0;
    while (cur <= end && guard < 800) {
      var wi = weekday(cur);
      var wh = pNum((t.weekHours || [])[wi]);
      if (wh > 0 && !(t.skipHolidays !== false && isHoliday(cur))) cnt++;
      cur = addDays(cur, 1); guard++;
    }
    return cnt;
  }
  function teacherReasonAuto(t, calc, form) {
    var person = safe(t.reasonPerson, '○○○');
    var reason = safe(t.hireReason, '○○');
    var rs = safe(t.reasonStart, t.start || '');
    var re = safe(t.reasonEnd, t.end || '');
    var period = safe(t.reasonPeriod, '');
    if (!period) period = (form === 'contract' ? ((calc.months || 0) + '월간') : ((calc.contractDays || 0) + '일간'));
    var line1 = '<채용사유: 교원 ' + person + '의 ' + reason + '(' + fmtKD(rs) + '~' + fmtKD(re) + ', ' + period + ')>';
    if (form !== 'dailyExt') return line1;
    var es = t.extStart || '', ee = t.extEnd || '';
    var total = pNum(t.extActualDays) > 0 ? Math.floor(pNum(t.extActualDays)) : teacherWorkDayCount(t, t.start, ee || t.end);
    var line2 = '<연장사유: ' + safe(t.extReason, '○○') + ' (' + (es ? fmtKD(es) : '20  .  .  .') + ' ~ ' + (ee ? fmtKD(ee) : '20  .  .  .') + ', 총 ' + total + '일)>';
    return line1 + '\n' + line2;
  }
  function teacherReasonBlock(t, calc, form) {
    var custom = String(t.reasonBlock == null ? '' : t.reasonBlock).trim();
    return custom || teacherReasonAuto(t, calc, form);
  }
  function teacherSignTable(t, org, headTitle, schoolAddr, empAddr, empName) {
    return { t: 'table', widths: [50, 50], rowLabel: false, rows: [[
      ' “사용자”: 주  소 ' + (schoolAddr || '') + '\n' + org + ' ' + headTitle,
      ' “근로자”: 주  소 ' + (empAddr || '') + '\n  성  명  ' + empName + '   (인)'
    ]] };
  }

  function buildTeacherContract_Contract(t, calc) {
    var org = safe(t.schoolName, '○○초등학교');
    var headTitle = safe(t.headTitle, '학교장');
    var schoolAddr = safe(t.schoolAddress, '');
    var empName = safe(t.empName, '성명 [서명 시 기재]');
    var empBirth = safe(t.empBirth, '서명 시 기재');
    var empAddr = safe(t.empAddr, '');
    var signDate = t.signDate || t.start;
    var signDateText = signDate ? fmtKD(signDate) : '20  .  .  .';
    var st = teacherRowStats(t);
    var step = calc.step || 1;
    var payDay = safe(t.payDay, '매월 17일');
    var lawClause = safe(t.lawClause, '○');
    var hireReason = safe(t.hireReason, '○○');
    var lawNote = safe(t.lawReasonNote, hireReason + '자 후임 보충');
    var annual = safe(t.annualLeaveDays, '   ');
    var sick = safe(t.sickDays, '   ');
    var notice = safe(t.resignNoticeDays, '30');
    var m = [];
    m.push({ t: 'title', text: '<기간제교원 채용계약서>' });
    m.push({ t: 'sub', text: teacherReasonBlock(t, calc, 'contract') });
    m.push({ t: 'p', text: '계약제교원을 채용하는 기관의 장을 “사용자”라 하고, 계약제교원을 “근로자”라 하여 다음과 같이 채용 계약을 체결한다.' });
    m.push({ t: 'p', bold: true, text: '제1조(계약당사자)' });
    m.push({ t: 'p', text: '(사용자) 주소: ' + schoolAddr + '\n            ' + org + ' ' + headTitle });
    m.push({ t: 'p', text: '(근로자) 주소: ' + empAddr + '\n            성명: ' + empName + '        생년월일: ' + empBirth });
    m.push({ t: 'p', text: '제2조(임무) 계약제교원으로 근무하는 “근로자”의 임무는 다음과 같다.\n  1. “근로자”가 소지한 교원자격에 따라 수업을 담당한다.\n  2. 학교 교육활동 및 기타 특별활동을 지원한다.\n  3. “업무분장”에 의한 기타의 업무를 수행한다.' });
    m.push({ t: 'p', text: '제3조(계약기간) 계약기간은 ' + fmtKD(t.start) + '부터 ' + fmtKD(t.end) + '까지로 한다.' });
    m.push({ t: 'p', text: '제4조(채용구분) “기간제교원”' });
    m.push({ t: 'p', text: '제5조(채용사유) 「교육공무원법」제32조제1항제' + lawClause + '호에 따른(' + lawNote + ')을 사유로 채용한다.' });
    m.push({ t: 'p', text: '제6조(호봉 및 보수지급방법) ① “근로자”의 호봉은 ' + step + '호봉이며, 법령이 정하는 바에 따라 소득세와 4대보험 본인부담금 등을 원천 징수한다. 이 경우 “근로자”의 호봉획정 및 승급은 ‘공무원보수규정’에 의한다.' });
    m.push({ t: 'p', text: '  ② 보수는 ' + payDay + '에 지급한다. 보수지급일이 토요일 또는 공휴일인 때에는 그 전일에 지급한다.' });
    m.push({ t: 'p', text: '  ③ “근로자”의 근무일이 한 달이 되지 아니하는 경우에는 근무 개시일과 종료일을 기준으로 일할계산하여 보수를 지급한다.' });
    m.push({ t: 'p', text: '  ④ “근로자”가 사전 허가없이 무단 결근하였을 경우에는 결근 일수만큼 일할 계산하여 보수에서 공제할 수 있다.' });
    m.push({ t: 'p', text: '  ⑤ “근로자”는 본 계약에 규정된 보수 이외에는 일체의 다른 보수를 청구할 수 없다.' });
    m.push({ t: 'p', text: '  ⑥ “근로자”는 계약기간 중 연금수령을 한 경우, 연금 지급월의 다음달부터 14호봉으로 고정하여 지급한다.' });
    m.push({ t: 'p', text: '  ⑦ 기타, “근로자”의 보수에 관련한 사항은 「공무원보수규정」 및 「공무원수당 등에 관한 규정」을 준용하되, 성과상여금과 관련한 사항은 ‘강원특별자치도교육청 기간제교원 성과상여금 지급 지침’에 따른다.' });
    m.push({ t: 'p', text: '제7조(사직) ① “근로자”는 제3조에 규정된 계약기간 동안 임무를 수행한다.\n  ② “근로자”가 불가피하게 계약기간 종료 전에 사직할 경우에는 ' + notice + '일 이전에 사직하는 일자와 사유를 서면으로 “사용자”에게 통보하여야 한다.' });
    m.push({ t: 'p', text: '제8조(근무지) ① “근로자”의 근무지는 “사용자”가 지정하는 ' + org + '로 한다.\n  ② “사용자”는 “근로자”의 근무지를 복수의 기관으로 지정하거나 겸임시킬 수 있다.' });
    m.push({ t: 'p', text: '제9조(근무시간) ① “근로자”는 1일 ' + st.dailyHours + '시간, 주' + st.weekDays + '일을 근무하되 공휴일은 근무하지 아니한다.\n  ② “근로자”의 출퇴근 시간 및 근무시간은 정규교원의 근무시간을 준용하되, “사용자”가 조정할 수 있다.\n  ③ “사용자”는 “근로자”에게 제1항 및 제2항에 의한 근무일 또는 근무시간 이외의 근무를 지시할 수 있다. 이 경우에는 시간외수당을 지급할 수 있다.\n  ④ “휴일”은 ‘관공서의 공휴일에 관한 규정’을 준용하되, “사용자”가 관공서 근무 실정에 맞게 조정할 수 있다.' });
    m.push({ t: 'p', text: '제10조(휴가 등) ① “근로자”는 국가공무원복무규정에서 정한 휴가, 공가 등을 정규교원에 준하여 실시할 수 있으며, 휴가일수 및 업무처리는 ‘국가공무원복무규정’ 및 ‘교원휴가업무처리요령’을 준용하되, 『강원특별자치도교육청 계약제교원 운영지침』에 정한 바가 있는 경우 이를 우선 적용한다.\n  ② 제1항에 의한 휴가자의 보수는 관계 규정에 의하여 지급한다.\n  ③ 연가일수는 『강원특별자치도교육청 계약제교원 운영지침』에 의거 (' + annual + ')일이며, 계약기간동안 사용한다.' });
    m.push({ t: 'p', text: '제11조(병가) ① “근로자”는 계약기간 중 업무수행이 곤란할 정도의 질환이 있을 때에는 “사용자”의 사전 승인을 받아 병가를 활용할 수 있다.\n  ② 병가기간은 총 (' + sick + ')일 이내로 한다. 총 병가일수가 6일 초과일 경우부터 진단서를 제출하며 미제출 시 연가로 처리한다.\n  ③ 공무상 질병 또는 부상으로 직무를 수행할 수 없거나 요양을 요할 경우에는 근로복지공단 승인일의 범위 안에서 유급으로 허가할 수 있다. 다만, 6개월 미만의 단기간 계약자가 요양이 필요한 경우의 병가는 “사용자”가 판단하여 그 기간을 적정한 범위 내에서 조정하여 허가할 수 있다.' });
    m.push({ t: 'p', text: '제12조(복무) ① “근로자”의 기타 복무에 관한 사항은 국가공무원법 제7장(복무)의 규정 및 국가공무원복무규정 제1장(총칙), 제4장(영리업무 및 겸직), 제5장(정치운동 및 노동운동)의 규정을 적용한다.' });
    m.push({ t: 'p', text: '제13조(계약의 해지) ① “사용자”는 “근로자”가 다음 각 호의 어느 하나에 해당할 경우 본 계약을 해지할 수 있다.\n  1. 업무를 태만히 하거나 업무 수행 능력이 부족한 때\n  2. 신체ㆍ정신상의 이상으로 계약기간 내에 계약 내용을 수행하기 곤란한 때\n  3. 복무상 의무에 위반한 때\n  4. 채용 결격 사유에 해당되거나 형사 사건으로 기소된 때, 다만, 약식 명령이 청구된 경우에는 제외 (단, 혈중 알콜 농도 0.03%이상으로 음주운전 적발 시는 해임 가능)\n  5. 부당한 방법으로 채용된 경우\n  6. 「교육공무원 징계양정 등에 관한 규칙」[별표] 기준 중 징계(파면·해임)에 해당 하는 경우\n  7. 휴직, 파견, 휴가 등의 사유소멸로 해당교원이 소속교로 조기 복직․복귀하게 된 때\n  8. 특별한 이유없이 1주일 이상 연속하여 근무하지 않는 경우\n  9. 직무의 내외를 불문하고 사회적으로 물의를 일으킨 경우\n  10. 기타 동 계약서에 의한 임무를 성실하게 수행하지 아니한 경우\n  ② 제1항 각 호의 사유로 인하여 계약이 해지되는 경우, “사용자”는 “근로자”에게 보수를 일할 계산하여 지급한다.' });
    m.push({ t: 'p', text: '제14조(기간제교원 평가) ① “근로자”는 계약기간이 2개월 이상인 경우 그 기간 동안의 근무활동에 대해 “사용자”의 평가에 대해 동의하며, 평가결과는 「강원특별자치도교육청 계약제교원 운영지침」에 따라 처리한다.\n  ② 계약만료 후 3일 이내 “사용자”는 “근로자”의 계약근무활동 평가를 실시한다.\n  ③ 평가결과 2개 이상 항목에서 ‘미흡’등급일 경우 강원특별자치도교육청에 보고되며, 강원특별자치도교육청의 기간제교원 인력풀에 등록되어 있는 경우 2개 학교 이상에서 보고되면 기간제교원 인력풀에서 제외된다.' });
    m.push({ t: 'p', text: '제15조(기간제교원 연수) “근로자”는 계약기간이 6개월 이상인 경우 채용기간 동안 반드시 연간 15시간 이상 직무연수를 이수하여야 한다.' });
    m.push({ t: 'p', text: '제16조(기타 채용 조건) ① 이 계약으로 정하지 않은 사항은 「강원특별자치도교육청 계약제교원 운영지침」,「국가공무원법」 및 「교육공무원법」 등에서 정한 교육공무원 인사 및 복무 관계규정 등을 준용한다.\n  ② 기타 필요한 사항은 “사용자”와 “근로자”가 합의하여 정한다.' });
    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: '본 계약서는 2통을 작성하여 각각 1통씩 보관한다.' });
    m.push({ t: 'center', text: signDateText });
    m.push(teacherSignTable(t, org, headTitle, schoolAddr, empAddr, empName));
    m.push({ t: 'small', text: '본 계약서는 강원특별자치도교육청 공식 계약서 양식(기간제교원 채용계약서, 제1조~제16조)을 바탕으로 입력값으로 생성한 초안입니다. 주민등록번호 입력란은 제공하지 않으며(서명 시 자필 기재), 실제 사용 전 학교 서식·결재 및 최신 계약제교원 운영 지침을 확인하세요.' });
    return m;
  }

  function buildTeacherContract_Lecturer(t, calc, form) {
    var isExt = form === 'dailyExt';
    var isPart = form === 'hourly';
    var org = safe(t.schoolName, '○○초등학교');
    var headTitle = safe(t.headTitle, '학교장');
    var schoolAddr = safe(t.schoolAddress, '');
    var empName = safe(t.empName, '성명 [서명 시 기재]');
    var empBirth = safe(t.empBirth, '서명 시 기재');
    var empAddr = safe(t.empAddr, '');
    var signDate = t.signDate || t.start;
    var signDateText = signDate ? fmtKD(signDate) : '20  .  .  .';
    var st = teacherRowStats(t);
    var modeLabel = isPart ? '시간제 강사' : (isExt ? '전일제 강사 (연장)' : '전일제 강사');
    var title = '<' + modeLabel + ' 채용계약서>';
    var lawClause = safe(t.lawClause, '2');
    var hireReason = safe(t.hireReason, '○○');
    var lawNote = safe(t.lawReasonNote, hireReason + '자 후임 보충');
    var payDay = safe(t.payDay, '매월 17일');
    var hourlyRate = pNum(t.hourlyRate) || 32000;
    var dailyRate = pNum(t.dailyRate) || 130000;
    var notice = safe(t.resignNoticeDays, isExt ? '2' : '○');
    var sick = safe(t.sickDays, '   ');
    var extStart = t.extStart || '', extEnd = t.extEnd || '';
    var totalDays = pNum(t.extActualDays) > 0 ? Math.floor(pNum(t.extActualDays)) : teacherWorkDayCount(t, t.start, extEnd || t.end);
    var totalPeriodText = (t.start ? fmtKD(t.start) : '20  .  .  .') + ' ~ ' + (extEnd ? fmtKD(extEnd) : '20  .  .  .');
    var m = [];
    m.push({ t: 'title', text: title });
    m.push({ t: 'sub', text: teacherReasonBlock(t, calc, form) });
    m.push({ t: 'p', text: modeLabel + '를 채용하는 기관의 장을 “사용자”라 하고, ' + modeLabel + '를 “근로자”라 하여 다음과 같이 채용 계약을 체결한다.' });
    m.push({ t: 'p', bold: true, text: '제1조(계약당사자)' });
    m.push({ t: 'p', text: '(사용자) 주소: ' + schoolAddr + '\n            ' + org + ' ' + headTitle });
    m.push({ t: 'p', text: '(근로자) 주소: ' + empAddr + '\n            성명: ' + empName + '        생년월일: ' + empBirth });
    m.push({ t: 'p', text: '제2조(임무) 강사로 근무하는 “근로자”의 임무는 다음과 같다.\n  1. “근로자”가 소지한 교원자격에 따라 수업을 담당한다.\n  2. 학교 교육활동 및 기타 특별활동을 지원한다.\n  3. “업무분장”에 따른 기타의 업무를 수행한다.' });
    if (isExt) {
      m.push({ t: 'p', text: '제3조(계약기간) (기존) ' + fmtKD(t.start) + '부터 ' + fmtKD(t.end) + ' (연장) ' + (extStart ? fmtKD(extStart) : '20  .  .  .') + '~ ' + (extEnd ? fmtKD(extEnd) : '20  .  .  .') + '까지 총 계약기간 ' + totalPeriodText + '로 하며, 공휴일 등을 제외한 실제근무일수 ' + totalDays + '일로 한다.' });
    } else if (isPart) {
      m.push({ t: 'p', text: '제3조(계약기간) 계약기간은 ' + fmtKD(t.start) + '부터 ' + fmtKD(t.end) + '까지로 하며, 실제근무일수는 ' + st.classDays + '일, 총 근무시간은 ' + st.totalHours + '시간으로 한다.' });
    } else {
      m.push({ t: 'p', text: '제3조(계약기간) 계약기간은 ' + fmtKD(t.start) + '부터 ' + fmtKD(t.end) + '까지로 하며, 공휴일 등을 제외한 실제근무일수 ' + st.classDays + '일로 한다.' });
    }
    m.push({ t: 'p', text: '제4조(채용구분) ' + (isPart ? '시간제강사' : (isExt ? '전일제 강사(연장)' : '전일제 강사')) });
    m.push({ t: 'p', text: '제5조(채용사유) 「교육공무원법」제32조제1항제' + lawClause + '호에 따른 ' + lawNote + '을 사유로 채용한다.' });
    var payFirst = isPart
      ? '① “근로자”의 보수는 실제 강의한 시간 수에 따라 시간당 ' + comma(hourlyRate) + '원을 지급하고 주당 15시간 이상 근무하고 1주 만근 후 다음 주의 근무가 예정되어 있는 경우 1일의 주차 수당을 지급한다.'
      : '① “근로자”의 보수는 실제 근무일당 ' + comma(dailyRate) + '원을 지급하며, 1주 만근 후 다음 주의 근무가 예정되어 있는 경우 1일의 주차 수당을 지급한다.';
    m.push({ t: 'p', text: '제6조(호봉 및 보수지급방법) ' + payFirst +
      '\n  ② 보수는 계약기간 종료 후(또는 ' + payDay + ')에 지급한다.' +
      '\n  ③ “근로자”의 근무일이 한 달이 되지 아니하는 경우에는 근무 개시일과 종료일을 기준으로 일할계산하여 보수를 지급한다.' +
      '\n  ④ “근로자”가 사전 허가없이 무단 결근하였을 경우에는 결근 일수만큼 일할 계산하여 보수에서 공제할 수 있다.' +
      '\n  ⑤ “근로자”는 이 계약에 따른 보수 이외에는 일체의 다른 보수를 청구할 수 없다.' });
    m.push({ t: 'p', text: '제7조(사직) ① “근로자”는 제3조에 따른 채용기간 동안 임무를 수행한다.\n  ② “근로자”가 불가피하게 채용 기간 중도에 사직할 경우에는 ' + notice + '일 이전에 사직하는 일자와 사유를 서면으로 “사용자”에게 통보하여야 한다.' });
    m.push({ t: 'p', text: '제8조(근무지) “근로자”의 근무지는 “사용자”가 지정하는 ' + org + '로 한다.' });
    var workClause = isPart
      ? '① “근로자”는 제3조(계약기간)의 총 근무시간의 해당 일자별 근무시간에 근무하며, “사용자”가 조정할 수 있다.'
      : '① “근로자”의 출퇴근 시간 및 근무시간은 정규교원의 근무시간을 준용하되, “사용자”가 조정할 수 있다.';
    m.push({ t: 'p', text: '제9조(근무시간) ' + workClause + '\n  ② “근로자”의 출퇴근 시간 및 근무시간은 정규교원의 근무시간을 준용하되, “사용자”가 조정할 수 있다.\n  ③ “사용자”는 “근로자”에게 제1항 및 제2항에 따른 근무일 또는 근무시간 이외의 근무는 상호협의하에 할 수 있다. 이 경우에는 시간외수당을 지급한다.' });
    m.push({ t: 'p', text: '제10조(휴가 등) ① “근로자”는 「근로기준법」에서 정한 연차 유급휴가 및 생리휴가를 실시할 수 있다.\n  ② 제1항에 따른 휴가자의 보수는 관계 규정에 따라 지급한다.' });
    m.push({ t: 'p', text: '제11조(병가) ① “근로자”는 계약기간 중 업무수행이 곤란할 정도의 질환이 있을 때에는 “사용자”의 사전 승인을 받아 병가를 받을 수 있다.\n  ② 병가기간은 총 (' + sick + ')일 이내로 한다.(계약기간에 따라 임용권자가 계약서에 명시, 계약기간이 짧을 경우 병가 미부여)\n  ③ 공무상 질병 또는 부상으로 직무를 수행할 수 없거나 요양을 요할 경우에는 근로복지공단 승인일의 범위 안에서 유급으로 허가할 수 있다. 다만, 계약기간의 범위 내에서만 허가 할 수 있다.' });
    m.push({ t: 'p', text: '제12조(복무) ① “근로자”의 기타 복무에 관한 사항은 「국가공무원법」 제7장(복무) 및 「국가공무원 복무규정」 제1장(총칙), 제4장(영리업무 및 겸직), 제5장(정치운동 및 노동운동)의 규정을 적용한다.' });
    m.push({ t: 'p', text: '제13조(계약의 해지) ① “사용자”는 “근로자”가 다음 각 호의 어느 하나에 해당할 경우 이 계약을 해지할 수 있다.\n  1. 업무를 태만히 하거나 업무 수행 능력이 부족한 때\n  2. 신체ㆍ정신상의 이상으로 계약기간 내에 계약 내용을 수행하기 곤란한 때\n  3. 복무상 의무에 위반한 때\n  4. 채용 결격 사유에 해당되거나 형사 사건으로 기소된 때, 다만, 약식 명령이 청구된 경우에는 제외 (단, 혈중 알콜 농도 0.03%이상으로 음주운전 적발 시는 해임 가능)\n  5. 부당한 방법으로 채용된 경우\n  6. 「교육공무원 징계양정 등에 관한 규칙」[별표] 기준 중 징계(파면·해임)에 해당 하는 경우\n  7. 휴직, 파견, 휴가 등의 사유소멸로 해당교원이 소속교로 조기 복직․복귀하게 된 때\n  8. 특별한 이유없이 1주일 이상 연속하여 근무하지 않는 경우\n  9. 직무의 내외를 불문하고 사회적으로 물의를 일으킨 경우\n  10. 기타 동 계약서에 의한 임무를 성실하게 수행하지 아니한 경우\n  ② 제1항 각 호의 사유로 인하여 계약이 해지되는 경우, “사용자”는 “근로자”에게 보수를 일할계산하여 지급한다.' });
    m.push({ t: 'p', text: '제14조(기타 채용 조건) ① 이 계약으로 정하지 않은 사항은 「강원특별자치도교육청 계약제교원 운영지침」,「국가공무원법」 및 「교육공무원법」 등에서 정한 교육공무원 인사 및 복무 관계규정 등을 준용한다.\n  ② 기타 필요한 사항은 “사용자”와 “근로자”가 합의하여 정한다.' });
    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: '본 계약서는 2통을 작성하여 각각 1통씩 보관한다.' });
    m.push({ t: 'center', text: signDateText });
    m.push(teacherSignTable(t, org, headTitle, schoolAddr, empAddr, empName));
    m.push({ t: 'small', text: '본 계약서는 강원특별자치도교육청 공식 계약서 양식((전일제 또는 시간제)강사 채용계약서, 제1조~제14조)을 바탕으로 입력값으로 생성한 초안입니다. 주민등록번호 입력란은 제공하지 않으며(서명 시 자필 기재), 실제 사용 전 학교 서식·결재 및 최신 계약제교원 운영 지침을 확인하세요.' });
    return m;
  }

  function buildTeacherContract(t, calc) {
    var form = teacherContractForm(t, calc);
    if (form === 'contract') return buildTeacherContract_Contract(t, calc);
    return buildTeacherContract_Lecturer(t, calc, form);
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
    var schoolPhone = safe(t.schoolPhone, '');
    var schoolAddr = safe(t.schoolAddress, '');

    var m = [];
    m.push({ t: 'title', text: '급여명세서' });
    m.push({ t: 'sub', text: org + (schoolAddr ? ' (' + schoolAddr + ')' : '') + ' · 귀속기간: ' + fmtKD(t.start) + ' ~ ' + fmtKD(t.end) + ' (' + calc.contractDays + '일)' });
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
        t: 'table', head: ['주차', '기간', '약속시간', '개근', '다음 주 근무/주휴일 재직', '주휴수당(원)'], widths: [9, 29, 12, 10, 22, 18],
        rows: calc.weekRows.map(function (w) {
          return [w.label, w.range, w.hours + '시간', w.full ? 'O' : 'X', (w.next ? 'O' : 'X') + ' / ' + (w.holiday ? 'O' : 'X'), comma(w.pay)];
        })
      });
    }

    m.push({ t: 'h2', text: '4. 확인' });
    m.push({ t: 'p', text: '위 금액을 정히 영수합니다.' });
    m.push({
      t: 'table', widths: [50, 50], rowLabel: false, rows: [
        ['수령인: ' + empName + ' (서명)', '발급일: ' + signDate],
        ['발행인: ' + org + ' ' + safe(t.headTitle, '학교장') + ' (직인)' + (schoolPhone ? ' ☎ ' + schoolPhone : ''), '주민등록번호: 서명 시 자필 기재']
      ]
    });
    m.push({ t: 'small', text: '본 급여명세서는 입력값 기준 참고용 초안이며, 실제 지급액은 학교 회계 절차와 확정된 호봉·요율에 따라 달라질 수 있습니다.' });
    return m;
  }

  /* ============================ 탭2: 공통 값 계산 ============================ */
  function staffCommon(s) {
    var org = safe(s.org, '○○초등학교');
    var headTitle = safe(s.headTitle, '학교장');
    var noticeNo = safe(s.noticeNo, '2027-01').replace(/제|호/g, '').replace(/\s/g, '');
    var d = s.dates || {};
    var cnt = Math.max(0, parseInt(s.count, 10) || 0);
    var reservePct = Math.max(0, Number(s.reserveRate) || 0);
    var reserveN = cnt ? Math.max(0, Math.min(Math.ceil(cnt * reservePct / 100), cnt * 2)) : 0;
    var isFixed = s.contractType === '기간제';
    var months = (isFixed && d.hireStart && s.end) ? calendarMonths(d.hireStart, s.end) : null;
    var under9 = isFixed && months != null && months < 9; // 종료일 포함 달력상 9개월 미만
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
      contractDesc: isFixed ? ('기간제 근로계약 ' + fmtK(d.hireStart || s.start) + ' ~ ' + fmtK(s.end || '') + (months != null ? ' (' + months + '개월)' : '')) : '기간의 정함이 없는 근로계약(무기계약)',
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

  /* ============================ 탭2: 근로계약서 · 채용서류 ============================ */
  var SC_KIND_LABEL = {
    '무기계약': '무기계약(기간의 정함 없음)',
    '기간제': '기간제(기간의 정함이 있음)',
    '대체(월급제)': '기간제 대체인력(월급제)',
    '대체(일급제)': '기간제 대체인력(일급제)'
  };
  var SC_NATURE_LABEL = {
    '상시근무': '상시근무',
    '방학중 비상시근무': '방학중 비상시근무(방학 중 비근무)',
    '단시간': '단시간근로자(주 15시간 이상 ~ 40시간 미만)',
    '초단시간': '초단시간근로자(주 15시간 미만)'
  };
  var SC_INS_LABEL = { employment: '고용보험', pension: '국민연금', health: '건강보험', ltc: '장기요양보험', accident: '산업재해보상보험' };

  function scNum(v) {
    var n = Number(String(v == null ? '' : v).replace(/[,\s원]/g, ''));
    return isFinite(n) ? n : 0;
  }

  function staffContractInfo(s, sc) {
    sc = sc || {};
    var org = safe(s.org, '○○초등학교');
    var headTitle = safe(s.headTitle, '학교장');
    var jobGroup = safe(s.jobGroup, '무기계약직종');
    var job = safe(s.job, '○○직종');
    var kind = sc.kind || (s.contractType === '무기' ? '무기계약' : '기간제');
    var nature = sc.workNature || '상시근무';
    var isFixed = kind !== '무기계약';
    var isSub = kind.indexOf('대체') === 0;
    var start = s.start || '', end = s.end || '';
    var days = (start && end) ? diffDays(start, end) : null;
    var contractDays = (isFixed && days != null) ? days + 1 : null;
    var contractMonths = (isFixed && start && end) ? Math.round(calendarMonthsExact(start, end) * 10) / 10 : null;
    var weeklyHours = scNum(sc.weeklyHours);
    var isUltra = nature === '초단시간' || (weeklyHours > 0 && weeklyHours < 15);
    var isPart = !isUltra && (nature === '단시간' || (weeklyHours > 0 && weeklyHours < 40));
    var probationOn = sc.probation === '적용';
    var pMonths = Math.max(1, parseInt(sc.probationMonths, 10) || 3);
    var pStart = isFixed ? addDays(start, 1) : start;
    var pEnd = (pStart && (isFixed ? end : '')) || addMonths(start, pMonths);
    // 수습기간 종료일: 시작일 + 개월 - 1 (단, 기간제는 계약 종료일 이내)
    var pEndCalc = pStart ? addDays(addMonths(pStart, pMonths), -1) : '';
    if (isFixed && pEndCalc && end && pEndCalc > end) pEndCalc = end;
    var allow = (sc.allowances || []).map(function (a) {
      return { name: String(a && a.name || '').trim(), amount: scNum(a && a.amount) };
    }).filter(function (a) { return a.name || a.amount; });
    var allowTotal = allow.reduce(function (t, a) { return t + a.amount; }, 0);
    var basePay = scNum(sc.basePay);
    var payTotal = basePay + allowTotal;
    var holidayBonus = scNum(sc.holidayBonus), annualBonus = scNum(sc.annualBonus);
    var ins = sc.ins || {};
    var insList = ['employment', 'pension', 'health', 'ltc', 'accident'].filter(function (k) { return !!ins[k]; }).map(function (k) { return SC_INS_LABEL[k]; });
    var insOff = ['employment', 'pension', 'health', 'ltc', 'accident'].filter(function (k) { return !ins[k]; }).map(function (k) { return SC_INS_LABEL[k]; });
    var workplace = safe(sc.workplace, safe(s.workplace, org));
    var duties = safe(s.duties, job + ' 관련 업무');
    var workDays = safe(sc.workDays, '월요일 ~ 금요일');
    var t1 = safe(sc.startTime, '08:30'), t2 = safe(sc.endTime, '17:30');
    var b1 = safe(sc.breakStart, '12:00'), b2 = safe(sc.breakEnd, '13:00');
    var workerName = safe(sc.workerName, '성명 [서명 시 기재]');
    var workerBirth = safe(sc.workerBirth ? fmtK(sc.workerBirth) : '', '서명 시 기재');
    var workerAddr = safe(sc.workerAddr, '서명 시 기재');
    var workerPhone = safe(sc.workerPhone, '');
    var payDay = safe(sc.payDay, '매월 17일');
    var payMethod = safe(sc.payMethod, '계좌이체');
    var bank = safe(sc.bank, ''), account = safe(sc.account, '');
    var acctText = (bank || account) ? (bank + ' ' + account).trim() : '서명 시 기재';
    var signDate = sc.signDate || '';
    var panelName = safe(sc.panelName, '성명 [서명 시 기재]');
    var panelOrg = safe(sc.panelOrg, org);
    var panelTitle = safe(sc.panelTitle, '');
    var panelDate = sc.panelDate || signDate;
    var panelKind = s.contractType === '무기' ? '무기계약' : '기간제';
    return {
      org: org, headTitle: headTitle, jobGroup: jobGroup, job: job, kind: kind, kindLabel: SC_KIND_LABEL[kind] || kind,
      nature: nature, natureLabel: SC_NATURE_LABEL[nature] || nature, isFixed: isFixed, isSub: isSub,
      isUltra: isUltra, isPart: isPart, probationOn: probationOn && !isUltra, probationMonths: pMonths,
      probStart: pStart, probEnd: pEndCalc, start: start, end: end, contractDays: contractDays, contractMonths: contractMonths,
      allow: allow, allowTotal: allowTotal, basePay: basePay, payTotal: payTotal, payType: safe(sc.payType, '월급'),
      holidayBonus: holidayBonus, annualBonus: annualBonus, payDay: payDay, payMethod: payMethod, acctText: acctText,
      bank: bank, account: account, insList: insList, insOff: insOff,
      workplace: workplace, duties: duties, workDays: workDays, t1: t1, t2: t2, b1: b1, b2: b2,
      weeklyHours: weeklyHours, workerName: workerName, workerBirth: workerBirth, workerAddr: workerAddr,
      workerPhone: workerPhone, signDate: signDate, panelName: panelName, panelOrg: panelOrg,
      panelTitle: panelTitle, panelDate: panelDate, panelKind: panelKind,
      weeklyHoliday: safe(sc.weeklyHoliday, '일요일'), annualLeave: safe(sc.annualLeave, '「근로기준법」 제60조 및 조례 시행규칙 제49조'),
      orgAddr: safe(sc.orgAddr, ''), orgPhone: safe(sc.orgPhone, s.phone || '')
    };
  }

  function buildStaffContract(s, sc) {
    var c = staffContractInfo(s, sc);
    var m = [];
    if (c.isUltra) return buildStaffContractUltra(s, sc, c);
    m.push({ t: 'title', text: '표준근로계약서' });
    m.push({ t: 'sub', text: c.kindLabel + ' · 강원특별자치도교육청 「교육공무직원 업무편람(2025)」 별지 제1호서식(무기계약·기간제) / 별지 제1호의2서식(대체인력) 기준' });
    m.push({ t: 'p', text: c.org + ' ' + c.headTitle + '(이하 "사용자"라 함)과 ' + c.workerName + '(이하 "근로자"라 함)은 다음과 같이 근로계약을 체결하고 이를 성실히 준수할 것을 약정한다.' });

    m.push({ t: 'h2', text: '1. 근로계약기간' });
    if (!c.isFixed) {
      m.push({ t: 'p', text: '가. ' + (c.start ? fmtKD(c.start) : '○○○○. ○. ○.') + '부터 기한의 정함이 없는 근로계약을 체결한 것으로 한다.' });
      if (c.probationOn) {
        m.push({ t: 'p', text: '나. 신규 근로자는 ' + c.probationMonths + '개월 간의 수습기간(' + fmtK(c.probStart) + ' ~ ' + fmtK(c.probEnd) + ')을 둔다.' });
        m.push({ t: 'p', text: '다. 「강원특별자치도교육감 소속 교육공무직의 임용 등에 관한 조례 시행규칙」(이하 "조례 시행규칙"이라 함) 제23조(평가) 제3항에 따른 수습평가 결과 "미흡" 이하인 경우에는 수습기간 만료일에 본 근로계약이 종료되는 것으로 한다.' });
      } else {
        m.push({ t: 'p', text: '나. 수습기간은 두지 아니한다.' });
      }
    } else if (c.isSub) {
      m.push({ t: 'p', text: '가. ' + (c.start ? fmtKD(c.start) : '○○○○. ○. ○.') + '부터 ' + (c.end ? fmtKD(c.end) : '○○○○. ○. ○.') + '까지로 하며, 근로계약 기간 도중 원 근로자가 복직하거나 퇴직하는 경우에는 본 근로계약을 자동으로 종료된 것으로 한다.' });
      m.push({ t: 'p', text: '나. 수습기간은 두지 아니한다(조례 시행규칙 제12조제2항제3호).' });
    } else {
      m.push({ t: 'p', text: '가. ' + (c.start ? fmtKD(c.start) : '○○○○. ○. ○.') + '부터 ' + (c.end ? fmtKD(c.end) : '○○○○. ○. ○.') + '까지' + (c.contractDays != null ? '(' + c.contractDays + '일간)' : '') + '로 한다.' });
      if (c.probationOn) {
        m.push({ t: 'p', text: '나. 신규 근로자는 ' + c.probationMonths + '개월 간의 수습기간(' + fmtK(c.probStart) + ' ~ ' + fmtK(c.probEnd) + ')을 둔다.' });
      } else {
        m.push({ t: 'p', text: '나. 수습기간은 두지 아니한다(조례 시행규칙 제12조제2항: 6개월 미만의 기간제교육공무직, 결원에 따른 대체인력, 1주 동안의 소정근로시간이 15시간 미만인 단시간교육공무직 등).' });
      }
      m.push({ t: 'p', text: '다. 조례 시행규칙 제13조제1항에 따라 계약기간 만료 1개월 전까지 근로계약 종료일을 서면으로 통지한다.' });
      if (c.probationOn) {
        m.push({ t: 'p', text: '라. 조례 시행규칙 제23조(평가) 제3항에 따른 수습평가 결과 "미흡" 이하인 경우에는 수습기간 만료일에 본 근로계약이 종료되는 것으로 한다.' });
      }
    }

    m.push({ t: 'h2', text: '2. 근무장소 및 업무내용' });
    m.push({ t: 'p', text: '○ 근무장소(부서): ' + c.workplace });
    m.push({ t: 'p', text: '○ 직 종: ' + c.job + ' (' + c.jobGroup + ')' });
    m.push({ t: 'p', text: '○ 업무내용: ' + c.duties });
    m.push({ t: 'p', text: '○ 사용자는 필요하다고 인정할 경우에는 근로자의 의견을 들어 근무장소 또는 업무를 변경할 수 있다.' });

    m.push({ t: 'h2', text: '3. 근로시간 및 휴게시간' });
    m.push({ t: 'p', text: '○ 근로시간: ' + c.t1 + '부터 ' + c.t2 + '까지 (1주 소정근로시간: ' + comma(c.weeklyHours) + '시간)' });
    m.push({ t: 'p', text: '   (휴게시간: ' + c.b1 + '부터 ' + c.b2 + '까지)' });
    m.push({ t: 'p', text: '○ 근로일: ' + c.workDays });
    if (c.isFixed && !c.isSub) m.push({ t: 'p', text: '○ 단, 신규 임용 또는 전보 발령 등으로 인해 실제 근무하게 될 학교의 근로시간 및 휴게시간을 적용한다.' });
    m.push({ t: 'p', text: '○ 사용자는 필요한 경우에는 근로자와 합의하여 1주 12시간을 한도로 근로시간을 연장할 수 있다.' });
    if (c.isPart) m.push({ t: 'p', text: '○ 단시간근로자의 근로조건은 통상근로자의 근로시간을 기준으로 산정한 비율에 따라 결정하며, 연장근로는 1주 12시간을 초과할 수 없다(「기간제 및 단시간근로자 보호 등에 관한 법률」 제6조, 「근로기준법」 제18조).' });
    if (c.isUltra) m.push({ t: 'p', text: '○ 「근로기준법」 제18조제3항에 따른 1주 소정근로시간 15시간 미만 초단시간근로자로서 주휴일(제55조)·연차 유급휴가(제60조)·퇴직급여(「근로자퇴직급여 보장법」 제4조) 및 국민연금·건강보험·고용보험 적용은 제외되며, 산업재해보상보험은 적용된다.' });

    m.push({ t: 'h2', text: '4. 휴일' });
    m.push({ t: 'p', text: '○ 주휴일: ' + c.weeklyHoliday + (c.isUltra ? ' (1주 15시간 미만 초단시간근로자는 주휴일 적용 제외)' : '(1주를 개근한 자에 한함)') });
    m.push({ t: 'p', text: '○ 근로자의 날(5월 1일)' });
    m.push({ t: 'p', text: '○ 이외 「조례 시행규칙」 제48조(휴일 및 휴가) 제1항에서 정한 날(관공서의 공휴일 및 대체공휴일, 연간 학사일정상 재량휴업일 중 최초 7일 이내 등)' });
    if (c.nature === '방학중 비상시근무') {
      m.push({ t: 'p', text: '○ 다만, 근로자는 방학에는 근무하지 않는 방학중 비상시근로자로서 방학기간은 근로제공의무가 없는 기간(근로제공 정지기간)이다. 방학기간 중에는 조례 시행규칙 제48조제3항에 따라 설 연휴 2일(설날 전날 및 설날)과 주휴일(개근 요건을 충족한 사람에 한함)을 유급휴일로 본다.' });
    }

    m.push({ t: 'h2', text: '5. 휴가' });
    m.push({ t: 'p', text: '○ 연차유급휴가는 ' + c.annualLeave + '에 따른다.' });
    if (c.nature === '방학중 비상시근무') m.push({ t: 'p', text: '○ 방학에는 근무하지 않는 비상시 교육공무직의 연차유급휴가 기본일수는 연 12일로 한다(조례 시행규칙 제49조제5항제2호). 다만 전년도 출근율이 상시 기준의 80% 이상인 경우에는 15일로 한다.' });
    if (c.isUltra) m.push({ t: 'p', text: '○ 1주 소정근로시간이 15시간 미만이므로 「근로기준법」 제60조의 연차유급휴가는 적용하지 않는다.' });

    m.push({ t: 'h2', text: '6. 보수 (구체적인 사항은 매 회계연도별 보수표 및 처우개선 계획에 따름)' });
    if (c.payType === '일급') {
      m.push({ t: 'p', text: '○ 일급 단가: 1일 ' + comma(c.basePay) + '원' + (c.isSub ? ' (일급제 대체인력)' : '') });
      if (c.allow.length) m.push({ t: 'p', text: '○ 수당: ' + c.allow.map(function (a) { return a.name + ' ' + comma(a.amount) + '원'; }).join(', ') });
      if (c.isSub) m.push({ t: 'p', text: '○ 보수는 계약 종료 후 (   )일 이내 근로자의 예금계좌에 입금한다(예금계좌: ' + c.acctText + ', 지급방법: ' + c.payMethod + ').' });
      if (c.kind !== '무기계약') m.push({ t: 'p', text: '○ 위 단가가 2027년 적정임금(최저임금 10,700원의 118%, 시급 12,626원)보다 미달하는 경우에는 추가 보전액을 적용받는다.' });
      if (c.isSub) m.push({ t: 'p', text: '○ 기타 복리후생적 금품인 2027년 공정수당 등은 요건 충족 시 적용받는다(교육공무직 대체인력(월급제·일급제)은 교육공무직 공정수당 지급 대상에서 제외되며, 일반직 지방공무원 대체인력은 「일반직 지방공무원 대체인력 채용 및 인건비 지원 기준」(2026. 12., 2027. 1. 1. 시행)에 따라 요건 충족 시 적용).' });
    } else if (c.payType === '시급') {
      m.push({ t: 'p', text: '○ 시급: ' + comma(c.basePay) + '원' });
      if (c.allow.length) m.push({ t: 'p', text: '○ 수당: ' + c.allow.map(function (a) { return a.name + ' ' + comma(a.amount) + '원'; }).join(', ') });
      if (c.kind !== '무기계약') m.push({ t: 'p', text: '○ 위 시급이 2027년 적정임금(최저임금 10,700원의 118%, 시급 12,626원)보다 미달하는 경우에는 추가 보전액을 적용받는다.' });
    } else {
      m.push({ t: 'p', text: '○ 월 임금(' + comma(c.payTotal) + '원)은 아래와 같이 한다.' });
      var labels = ['가', '나', '다', '라', '마', '바', '사', '아', '자', '차'];
      var li = 0;
      m.push({ t: 'p', text: '   ' + labels[li++] + '. 기본급: ' + comma(c.basePay) + '원' });
      c.allow.forEach(function (a) { m.push({ t: 'p', text: '   ' + (labels[li++] || '-') + '. ' + (a.name || '수당') + ': ' + comma(a.amount) + '원' }); });
      if (c.kind !== '무기계약') m.push({ t: 'p', text: '○ 위 월 임금이 2027년 적정임금(최저임금 10,700원의 118%, 시급 12,626원)보다 미달하는 경우에는 추가 보전액을 적용받는다.' });
      if (c.holidayBonus || c.annualBonus) {
        m.push({ t: 'p', text: '○ 연 단위 임금은 아래와 같이 한다.' });
        m.push({ t: 'p', text: '   가. 명절휴가비: 연 ' + comma(c.holidayBonus) + '원(설 및 추석 재직자에 한함, 요건 충족 시 기재)' });
        m.push({ t: 'p', text: '   나. 정기상여금: 연 ' + comma(c.annualBonus) + '원(요건 충족 시 기재)' });
      }
    }
    m.push({ t: 'p', text: '○ 보수는 ' + c.payDay + '(초일부터 말일까지 산정)에 지급한다(다만, 지급일이 토요일 또는 공휴일인 경우에는 그 전일로 한다).' });
    m.push({ t: 'p', text: '○ 지급방법: ' + c.payMethod + ' — 보수는 근로자의 예금계좌에 입금한다(예금계좌: ' + c.acctText + ').' });
    if (c.kind === '기간제') {
      m.push({ t: 'p', text: '○ 기타 복리후생적 금품인 맞춤형복지비, 가족수당, 2027년 공정수당 등은 요건 충족 시 적용받는다.' });
      m.push({ t: 'p', text: '○ 공정수당: 「교육공무직 공정수당 및 적정임금 등 세부 지급 요령」에 따른 계약기간 1년 미만 기간제근로자에게 계약 만료 시 같은 요령의 지급표에 따라 일시 지급한다(임금에 해당하지 않음).' });
    } else if (c.isSub) {
      m.push({ t: 'p', text: '○ 기타 복리후생적 금품인 2027년 적정임금 보전액·공정수당 등은 요건 충족 시 적용받는다(교육공무직 대체인력(월급제·일급제)의 공정수당은 지급 대상에서 제외되며, 일반직 지방공무원 대체인력은 「일반직 지방공무원 대체인력 채용 및 인건비 지원 기준」(2026. 12., 2027. 1. 1. 시행)에 따른다).' });
    }
    if (c.nature === '방학중 비상시근무') m.push({ t: 'p', text: '○ 방학이 속한 달(7~8월, 12~2월)은 기본급 및 각종 수당(정액급식비, 직무관련수당 등)을 일할계산하며(달력상 총 일수에서 토요일 제외), 근속수당·정기상여금 및 가족수당·맞춤형복지비는 지급요건 충족 시 전액 지급한다. 방학 중 근무는 별도 합의에 따른다.' });
    if (c.isUltra) m.push({ t: 'p', text: '○ 1주 소정근로시간이 15시간 미만인 초단시간근로자에게는 주휴수당을 지급하지 않는다.' });

    m.push({ t: 'h2', text: '7. 사회보험 등' });
    m.push({ t: 'p', text: '○ 적용 사회보험: ' + (c.insList.length ? c.insList.join(', ') : '없음') });
    if (c.insOff.length) m.push({ t: 'p', text: '○ 미적용(제외): ' + c.insOff.join(', ') + ' (관계 법령상 적용 제외 요건에 해당하는 경우)' });
    m.push({ t: 'p', text: '○ 「근로기준법」 제17조에 따른 근로조건(임금의 구성항목·계산방법·지급방법, 소정근로시간, 휴일, 연차 유급휴가, 취업의 장소와 종사하여야 할 업무 등)을 서면으로 명시하여 교부한다.' });

    m.push({ t: 'h2', text: '8. 청렴 성실의무' });
    m.push({ t: 'p', text: '"근로자"는 근로계약에 따라 성실하게 근무해야 하며, 청렴한 강원교육환경 조성을 위하여 『강원특별자치도교육감 소속 공무원 행동강령』을 준용하여 직무를 수행한다.' });

    m.push({ t: 'h2', text: '9. 계약의 해지 및 사직' });
    m.push({ t: 'p', text: '① 「조례 시행규칙」 제21조에 따라 임용기관의 장은 근로자가 거짓 또는 부정한 방법으로 임용된 경우, 임용결격사유에 해당하는 경우, 해당 직무를 수행할 수 없을 정도의 신체 또는 정신상의 이상이 있는 경우, 수습직의 수습기간 종료 전 평가 결과 "미흡" 이하인 경우, 근로관계를 유지할 수 없는 불가피한 사정이 발생한 경우 등에는 근로계약을 해지할 수 있다.' });
    m.push({ t: 'p', text: '② 「조례 시행규칙」 제22조에 따라 근로계약을 해지하는 경우에는 계약해지일 30일 전에 서면으로 그 사유 및 날짜를 기재하여 예고하여야 하며, 30일 전에 예고하지 아니한 경우에는 30일분의 통상임금을 지급한다(「근로기준법」 제26조 단서에 따른 경우는 제외).' });
    m.push({ t: 'p', text: '③ 「조례 시행규칙」 제20조에 따라 근로자가 사직하고자 하는 때에는 퇴직희망일 14일 전까지 임용기관의 장에게 사직원을 제출하여야 한다.' });
    if (c.isSub) m.push({ t: 'p', text: '④ 원 근로자가 복직하거나 퇴직하는 경우 이 근로계약은 자동으로 종료된다.' });
    else if (c.isFixed) m.push({ t: 'p', text: '④ 기간제근로자는 계약기간이 만료됨에 따라 별도의 해고 조치 없이 근로계약이 종료된다.' });

    m.push({ t: 'h2', text: '10. 기타' });
    m.push({ t: 'p', text: '이 계약서에서 정하지 아니한 사항은 「근로기준법」 등 노동관계법령, 「강원특별자치도교육감 소속 교육공무직의 임용 등에 관한 조례 시행규칙」 및 취업규칙에서 정하는 바에 따른다.' });
    m.push({ t: 'p', text: '이 계약서는 2부를 작성하여 "사용자"와 "근로자"가 서명·날인한 후 각각 1부씩 보관한다(「근로기준법」 제17조, 「조례 시행규칙」 제11조제2항).' });

    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: fmtK(c.signDate) || '년      월      일' });
    m.push({
      t: 'table', widths: [50, 50], rowLabel: false, rows: [
        ['(사용자)\n기관명: ' + c.org + '\n대표자: ' + c.headTitle + ' (서명 또는 인)', '(근로자)\n성명: ' + c.workerName + ' (서명 또는 인)\n생년월일: ' + c.workerBirth],
        ['주소: ' + c.orgAddr + '\n전화: ' + c.orgPhone, '주소: ' + c.workerAddr + (c.workerPhone ? '\n전화: ' + c.workerPhone : '')],
        ['주민등록번호: 서명 시 자필 기재', '주민등록번호: 서명 시 자필 기재']
      ]
    });
    m.push({ t: 'small', text: '본 계약서는 브라우저 입력값으로 생성한 초안입니다. 주민등록번호 입력란은 제공하지 않으며(서명 시 자필 기재), 실제 사용 전 학교 서식·결재 및 「교육공무직원 업무편람(2025)」·최신 보수 기준을 확인하세요.' });
    return m;
  }

  function buildPanelPledge(s, sc) {
    var c = staffContractInfo(s, sc);
    var m = [];
    m.push({ t: 'sub', text: '강원특별자치도교육청 교육공무직 공정채용 지침 [붙임2] (서식) 면접위원 서약서' });
    m.push({
      t: 'table', widths: [20, 80], rowLabel: true, rows: [
        ['관련문서', c.org + ' 공고 제' + safe(String(s.noticeNo || '').replace(/제|호/g, '').trim(), '2027-01') + '호'],
        ['채용구분', (c.panelKind === '무기계약' ? '[√] 무기계약  [  ] 기간제' : '[  ] 무기계약  [√] 기간제') + '  (' + c.job + ' ' + (s.count || 1) + '명)']
      ]
    });
    m.push({ t: 'title', text: '서 약 서' });
    m.push({ t: 'p', text: '본인은 ' + c.org + ' 교육공무직 채용 면접위원으로 위촉(임명)되면서 다음 사항을 준수할 것을 서약합니다.' });
    m.push({ t: 'p', text: '1. 심사위원으로 위촉(임명)된 사실을 최종합격자 발표일까지 누설하지 않는다.' });
    m.push({ t: 'p', text: '2. 심사과정에 있었던 일에 대한 일체의 사실에 대하여 누설하지 않는다.' });
    m.push({ t: 'p', text: '3. 응시자와의 친인척관계 등 제척사유가 있는 경우 심사위원의 회피를 신청한다.' });
    m.push({ t: 'p', text: '4. 기타 공정한 시험 시행에 영향을 미치는 어떠한 행위도 하지 않는다.' });
    m.push({ t: 'p', text: '본인은 위 사실을 고의로 위반하였을 경우에는 향후 강원특별자치도교육청 및 소속기관(학교)의 교육공무직 채용의 면접위원 자격이 제한됨을 알며, 제반 보안사항 유출 등 채용 과정에서 중대한 문제를 야기할 경우 관련 법규에 따라 처벌받음은 물론 어떠한 제재 조치를 취하여도 이의를 제기하지 않을 것을 서약합니다.' });
    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: fmtK(c.panelDate) || '20   년   월   일' });
    m.push({
      t: 'table', widths: [18, 32, 18, 32], rowLabel: true, rows: [
        ['소 속', c.panelOrg, '직 위', c.panelTitle || ' '],
        ['성 명', c.panelName, '서 명', '(서명)']
      ]
    });
    m.push({ t: 'center', text: c.org + ' ' + c.headTitle + ' 귀하' });
    m.push({ t: 'small', text: '본 서약서는 공정채용 지침 [붙임2] 서식을 바탕으로 입력값을 채운 초안입니다. 면접위원은 응시자와 친인척관계 등 제척사유가 있으면 [붙임3] 기피(회피)사유서를 제출합니다.' });
    return m;
  }

  function buildDisqualConfirm(s, sc) {
    var c = staffContractInfo(s, sc);
    var m = [];
    m.push({ t: 'sub', text: '강원특별자치도교육청 교육공무직 공정채용 지침 [붙임6] (서식) 채용 결격사유 확인서' });
    m.push({ t: 'title', text: '확 인 서' });
    m.push({ t: 'p', text: '본인은 ' + c.org + ' 교육공무직(' + c.job + ')으로 채용됨에 있어, 결격사유에 해당되지 않음을 확인합니다.' });
    m.push({ t: 'small', text: '※ 채용 후 상기 내용이 허위로 확인될 경우 자동 면직 됨.' });
    m.push({ t: 'h2', text: '결격사유' });
    m.push({ t: 'p', text: '1. 「지방공무원법」 제31조(결격사유)에 해당하는 사람' });
    m.push({ t: 'p', text: '2. 「부패방지 및 국민권익위원회의 설치와 운영에 관한 법률」 제82조(비위면직자 등의 취업제한) 및 국민권익위원회 예규 「비위면직자등의 취업제한사무 운영지침」에 저촉되는 비위면직자' });
    m.push({ t: 'p', text: '3. 「아동·청소년의 성보호에 관한 법률」 제56조에 따라 취업이 제한되는 성범죄자' });
    m.push({ t: 'p', text: '4. 「아동복지법」 제29조의3에 따라 취업이 제한되는 아동학대관련범죄전력자' });
    m.push({ t: 'p', text: '5. 「장애인복지법」 제59조의3에 따라 취업이 제한되는 장애인학대관련범죄전력자' });
    m.push({ t: 'p', text: '6. 그 밖의 관계법령에서 정하는 임용 제한 사유에 해당하는 사람' });
    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: fmtK(c.signDate) || '년      월      일' });
    m.push({ t: 'center', text: '확인자: ' + c.workerName + ' (서명)' });
    m.push({ t: 'center', text: c.org + ' ' + c.headTitle + ' 귀하' });
    m.push({ t: 'small', text: '본 확인서는 공정채용 지침 [붙임6] 서식을 바탕으로 입력값을 채운 초안입니다. 주민등록번호 입력란은 제공하지 않으며, 서명 시 자필로 기재합니다.' });
    return m;
  }

  function buildExclusionCheck(s, sc) {
    var c = staffContractInfo(s, sc);
    var m = [];
    m.push({ t: 'sub', text: '강원특별자치도교육청 교육공무직 공정채용 지침 [붙임7] (서식) 비위면직자등 취업제한 관련 체크리스트' });
    m.push({ t: 'title', text: '비위면직자등 취업제한 관련 체크리스트(확인서)' });
    m.push({ t: 'p', text: '「부패방지 및 국민권익위원회의 설치와 운영에 관한 법률」상 비위면직자등은 공공기관에의 취업이 제한되어(제82조) 이를 위반하여 취업할 경우 형사처벌(제89조, 2년 이하의 징역 또는 2천만원 이하의 벌금) 및 해임요구(제83조)를 받게 되므로, 채용 지원 시 본인이 대상자가 되는지 사전 확인이 필요합니다.' });
    m.push({ t: 'small', text: '<해당되는 문항 □에 체크>' });
    m.push({
      t: 'table', head: ['번호', '확인 문항', '해당', '비해당'], widths: [9, 67, 12, 12], rows: [
        ['1', '공직자로 재직한 경험이 있는지\n(공직자: 「국가공무원법」 및 「지방공무원법」에 따른 공무원과 그 밖의 다른 법률에 따라 그 자격·임용·교육훈련·복무·보수·신분보장 등에 있어서 공무원으로 인정된 자, 「공직자윤리법」 제3조의2에 따른 공직유관단체의 장 및 그 직원)', '□', '□'],
        ['2', '‘공직자로서 재직 중 직무와 관련된 부패행위’로 적발된 사실이 있는지 (적발 시기는 재직 중, 퇴직 후 불문)\n(부패행위: 지위·권한 남용 또는 법령 위반으로 자기 또는 제3자의 이익 도모, 공공기관 예산·재산·계약에서 법령 위반으로 손해를 가하는 행위, 이를 강요·권고·제의·유인하는 행위. 예시: 성희롱·성매매·음주운전·폭행·단순업무상 과실·복무위반·불성실은 비해당 / 금품요구·편의수수·공금횡령·공용물 사적사용·수당·여비 부당수령은 해당)', '□', '□'],
        ['3-1', '해당 부패행위로 당연퇴직, 파면 또는 해임된 사실이 있는지', '□', '□'],
        ['3-2', '위 퇴직일(당연퇴직·파면·해임일)로부터 5년이 경과되지 않았는지 ⇒ 취업제한대상자 해당(부패방지권익위법 제82조 제1항 제1호)', '□', '□'],
        ['4-1', '해당 부패행위로 벌금 300만원 이상의 형 선고를 받은 사실이 있는지', '□', '□'],
        ['4-2', '그 형의 집행이 종료된 날(또는 집행받지 않기로 확정된 날)부터 5년이 경과되지 않았는지(5년 내)', '□', '□'],
        ['4-3', '권익위법(’16. 3. 29. 제14145호) 시행(’16. 9. 30.) 이후 퇴직자인지 여부 ⇒ 취업제한대상자 해당(부패방지권익위법 제82조 제1항 제2호, 부칙 제2조)', '□', '□']
      ]
    });
    m.push({ t: 'p', text: '1, 2, 3-1, 3-2 (모두 충족) ⇒ 취업제한대상자(제82조 제1항 제1호):   해당 □   비해당 □' });
    m.push({ t: 'p', text: '1, 2, 4-1, 4-2, 4-3 (모두 충족) ⇒ 취업제한대상자(제82조 제1항 제2호):   해당 □   비해당 □' });
    m.push({ t: 'small', text: '※ 해당 기재사항은 비위면직자등 취업제한자료로만 활용됩니다.' });
    m.push({ t: 'spacer' });
    m.push({
      t: 'table', widths: [20, 30, 20, 30], rowLabel: true, rows: [
        ['생년월일', c.workerBirth, '지원자(성명)', c.workerName + ' (서명)'],
        ['작성일', fmtK(c.signDate) || '년   월   일', '채용 직종', c.job]
      ]
    });
    m.push({ t: 'small', text: '본 체크리스트는 공정채용 지침 [붙임7] 서식을 바탕으로 입력값을 채운 초안입니다. 주민등록번호 입력란은 제공하지 않으며, 실제 사용 전 최신 서식을 확인하세요.' });
    return m;
  }

  /* ============================ 탭3: 늘봄학교 외부강사 ============================ */
  function neulbomCalc(n) {
    n = n || {};
    var NB = (window.GWHiringData && window.GWHiringData.NEULBOM) || {};
    var org = safe(n.org, '○○초등학교');
    var headTitle = safe(n.headTitle, '학교장');
    var kind = n.kind === 'company' ? 'company' : 'personal';
    var isPersonal = kind === 'personal';
    var name = isPersonal ? safe(n.tName, '○○○') : safe(n.cName, '○○업체');
    var start = n.start || '', end = n.end || '';
    var days = (start && end) ? diffDays(start, end) : null;
    var totalDays = days != null ? days + 1 : 0;
    var months = (start && end) ? Math.max(1, calendarMonths(start, end)) : 1;
    /* 계약기간과 별도로 프로그램 운영기간(운영계획 일정)을 둔다 — 비우면 계약기간과 같음 */
    var opStart = n.opStart || start, opEnd = n.opEnd || end;
    var opDays = (opStart && opEnd) ? diffDays(opStart, opEnd) : null;
    var opTotalDays = opDays != null ? opDays + 1 : 0;
    var opMonths = (opStart && opEnd) ? calendarMonths(opStart, opEnd) : 0;
    var dropPay = n.dropPay || 'prorate';
    var dropPayLabels = NB.dropPayLabels || {};
    var dropPayText = dropPay === 'note' ? (String(n.dropPayNote || '').trim() || '위탁자와 협의하여 정한다.') : (dropPayLabels[dropPay] || '');
    var sessions = Math.max(0, parseInt(n.sessions, 10) || 0);
    var hours = Math.max(0, Number(String(n.hours == null ? '' : n.hours).replace(/[,\s]/g, '')) || 0);
    var students = Math.max(0, parseInt(n.students, 10) || 0);
    var perWeek = Number(String(n.perWeek == null ? '' : n.perWeek).replace(/[,\s]/g, '')) || 0;
    var minutes = Number(String(n.minutes == null ? '' : n.minutes).replace(/[,\s]/g, '')) || 0;
    var rate = Math.max(0, Number(String(n.rate == null ? '' : n.rate).replace(/[,\s원]/g, '')) || 0);
    var payMode = n.payMode || 'hour';
    var gross = 0, breakdown = '';
    if (payMode === 'hour') {
      var hUse = hours || (sessions && minutes ? sessions * minutes / 60 : 0);
      gross = rate * hUse;
      breakdown = '시간당 ' + comma(rate) + '원 × ' + (hours ? comma(hours) + '시간' : (sessions ? '총 ' + sessions + '차시' + (minutes ? ' × ' + minutes + '분' : '') : '총 시수')) + ' = ' + comma(rate * hUse) + '원';
    } else if (payMode === 'student') {
      gross = rate * students * sessions;
      breakdown = '1인당 ' + comma(rate) + '원 × ' + students + '명 × ' + sessions + '회 = ' + comma(gross) + '원';
    } else {
      gross = rate * months;
      breakdown = '월정액 ' + comma(rate) + '원 × 약 ' + months + '개월(계약기간 기준) = ' + comma(gross) + '원';
    }
    gross = Math.round(gross);
    /* 업체(기관) 위수탁은 개인강사 3.3% 원천징수·특수고용 고용·산재보험 공제 대상이 아니다(세금계산서 등 계약 대가 지급) */
    var incomeTax = isPersonal ? trunc10(gross * (NB.incomeTaxRate || 0.03)) : 0;
    var localTax = isPersonal ? trunc10(incomeTax * (NB.localTaxRate || 0.10)) : 0;
    var totalTax = incomeTax + localTax;
    var net = isPersonal ? gross - totalTax : gross;
    return {
      kind: kind, isPersonal: isPersonal, org: org, headTitle: headTitle,
      name: name, program: safe(n.program, '○○ 프로그램'), grade: safe(n.grade, ''), place: safe(n.place, ''),
      daysText: safe(n.days, ''), timeText: safe(n.time, ''), start: start, end: end, totalDays: totalDays, months: months,
      opStart: opStart, opEnd: opEnd, opTotalDays: opTotalDays, opMonths: opMonths,
      dropPay: dropPay, dropPayText: dropPayText,
      sessions: sessions, hours: hours, perWeek: perWeek, minutes: minutes, students: students, rate: rate, payMode: payMode,
      payModeLabel: (NB.payModeLabels && NB.payModeLabels[payMode]) || payMode, gross: gross, breakdown: breakdown,
      incomeTax: incomeTax, localTax: localTax, totalTax: totalTax, net: net,
      tName: safe(n.tName, '○○○'), tBirth: safe(n.tBirth ? fmtK(n.tBirth) : '', '서명 시 기재'), tAddr: safe(n.tAddr, ''),
      tPhone: safe(n.tPhone, ''), bank: safe(n.bank, ''), account: safe(n.account, ''),
      cName: safe(n.cName, '○○업체'), cCeo: safe(n.cCeo, ''), cBizNo: safe(n.cBizNo, ''), cAddr: safe(n.cAddr, ''), cPhone: safe(n.cPhone, ''),
      signDate: n.signDate || '', orgAddr: safe(n.orgAddr, ''), orgPhone: safe(n.orgPhone, ''),
      special: safe(n.special, ''), minStudents: safe(n.minStudents, '10'), subDays: safe(n.subDays, '15'),
      feePerStudent: (function () { var fv = Number(String(n.feePerStudent == null ? '' : n.feePerStudent).replace(/[,\s원]/g, '')); return (isFinite(fv) && fv > 0) ? fv : (NB.feePerStudent || 900); })(),
      material: Math.max(0, Number(String(n.material == null ? '' : n.material).replace(/[,\s원]/g, '')) || 0),
      email: safe(n.email, ''),
      rateCap: (NB.rateCap || 40000), maxStudents: (NB.maxStudents || 20), minOpen: (NB.minStudents || 8)
    };
  }

  /* ---------- 탭3: 노무제공자(특수고용) 고용·산재보험 간이 계산 ----------
     · 월보수액 = 과세 강사료(강사비 − 비과세) × (1 − 필요경비율) — 원값 계산 후 10원 미만 절사
     · 고용보험(노무제공자): 월보수액 80만원 이상(또는 타교 합산 80만원 이상 예외) 적용,
       기준보수 = min(max(월보수액, 1,330,000), 40,572,500) · 기관·개인 각 0.8%(총 1.6%)
     · 산재보험(방과후학교 강사): 월보수액 × 0.33%(기관) / 0.33%(개인) = 총 0.66% — 연령·보수 하한 없음
     · 원천징수: 소득세 3% + 지방소득세(소득세의 10%)
     · 각 항목 10원 미만 절사 */
  function laborInsCalc(inp) {
    inp = inp || {};
    var NB = (window.GWHiringData && window.GWHiringData.NEULBOM) || {};
    var def = NB.laborIns || {};
    function toNum(v, d) {
      if (v == null || v === '') return d;
      var x = Number(String(v).replace(/[,\s원%]/g, ''));
      return isFinite(x) ? x : d;
    }
    function pick(v, d) { return v == null || v === '' ? d : v; }
    function t10(x) { return Math.floor((Number(x) || 0) / 10 + 1e-9) * 10; }
    var gross = Math.max(0, Math.round(toNum(inp.gross, 0)));
    var nonTaxable = Math.max(0, Math.round(toNum(inp.nonTaxable, 0)));
    if (nonTaxable > gross) nonTaxable = gross;
    var taxable = gross - nonTaxable;
    var expenseRate = toNum(pick(inp.expenseRate, def.expenseRate), 19.3);
    var applyThreshold = toNum(pick(inp.applyThreshold, def.applyThreshold), 800000);
    var baseMin = toNum(pick(inp.baseMin, def.baseMin), 1330000);
    var baseMax = toNum(pick(inp.baseMax, def.baseMax), 40572500);
    var empOrgRate = toNum(pick(inp.empOrgRate, def.empOrgRate), 0.8);
    var empSelfRate = toNum(pick(inp.empSelfRate, def.empSelfRate), 0.8);
    var sanOrgRate = toNum(pick(inp.sanOrgRate, def.sanOrgRate), 0.33);
    var sanSelfRate = toNum(pick(inp.sanSelfRate, def.sanSelfRate), 0.33);
    var incomeRate = toNum(pick(inp.incomeTaxRate, def.incomeTaxRate), 3);
    var localRate = toNum(pick(inp.localTaxRate, def.localTaxRate), 10);
    var empOn = inp.empOn !== false;
    var sanOn = inp.sanOn !== false;
    var multiSchool = !!inp.multiSchool;

    var monthlyRaw = taxable * (1 - expenseRate / 100);
    var monthlyPay = t10(monthlyRaw);

    var empEligible = empOn && (monthlyPay >= applyThreshold || multiSchool);
    var empBase = 0, empBaseAdjusted = '';
    if (empEligible) {
      if (monthlyPay < baseMin) { empBase = t10(baseMin); empBaseAdjusted = 'lower'; }
      else if (monthlyPay > baseMax) { empBase = t10(baseMax); empBaseAdjusted = 'upper'; }
      else { empBase = monthlyPay; empBaseAdjusted = 'same'; }
    }
    var empOrg = empEligible ? t10(empBase * empOrgRate / 100) : 0;
    var empSelf = empEligible ? t10(empBase * empSelfRate / 100) : 0;
    var sanOrg = sanOn ? t10(monthlyPay * sanOrgRate / 100) : 0;
    var sanSelf = sanOn ? t10(monthlyPay * sanSelfRate / 100) : 0;
    var orgTotal = empOrg + sanOrg;
    var incomeTax = t10(taxable * incomeRate / 100);
    var localTax = t10(incomeTax * localRate / 100);
    var selfTotal = incomeTax + localTax + empSelf + sanSelf;
    var net = gross - selfTotal;
    var schoolTotal = gross + orgTotal;

    return {
      gross: gross, nonTaxable: nonTaxable, taxable: taxable,
      expenseRate: expenseRate, expenseAmount: t10(taxable * expenseRate / 100),
      monthlyRaw: monthlyRaw, monthlyPay: monthlyPay,
      applyThreshold: applyThreshold, baseMin: baseMin, baseMax: baseMax,
      empOn: empOn, sanOn: sanOn, multiSchool: multiSchool,
      empEligible: empEligible, empBase: empBase, empBaseAdjusted: empBaseAdjusted,
      empOrgRate: empOrgRate, empSelfRate: empSelfRate,
      sanOrgRate: sanOrgRate, sanSelfRate: sanSelfRate,
      empOrg: empOrg, empSelf: empSelf, sanOrg: sanOrg, sanSelf: sanSelf,
      orgTotal: orgTotal, incomeRate: incomeRate, localRate: localRate,
      incomeTax: incomeTax, localTax: localTax, selfTotal: selfTotal,
      net: net, schoolTotal: schoolTotal
    };
  }

  function paren(s) { return '"' + s + '"'; }

  function buildNeulbomContract(n, c) {
    c = c || neulbomCalc(n);
    var m = [];
    if (c.isPersonal) {
      m.push({ t: 'sub', text: '강원특별자치도교육청 「2026 늘봄학교 운영 길라잡이」 초등 별책 서식 85 기준' });
      m.push({ t: 'title', text: '늘봄학교 프로그램 위수탁 계약서(개인위탁)' });
      m.push({ t: 'p', text: c.org + '장(이하 “위탁자”라 한다)과 ' + c.tName + '(이하 “수탁자”라 한다)은 ' + c.org + ' 늘봄학교 프로그램 위수탁 운영에 관하여 다음과 같이 계약(이하 “본 계약”이라 한다)을 체결한다.' });
      m.push({
        t: 'table', widths: [20, 30, 20, 30], rowLabel: true, rows: [
          ['프로그램명', c.program, '대상 학년', c.grade || ' '],
          ['운영 장소', c.place || ' ', '요일·시간', ((c.daysText || ' ') + ' ' + (c.timeText || '')).trim()],
          ['계약기간', (c.start && c.end ? fmtK(c.start) + ' ~ ' + fmtK(c.end) : ' ') + (c.totalDays ? ' (' + c.totalDays + '일)' : ''), '프로그램 운영기간', (c.opStart && c.opEnd ? fmtK(c.opStart) + ' ~ ' + fmtK(c.opEnd) : ' ') + (c.opTotalDays ? ' (' + c.opTotalDays + '일)' : '')],
          ['시수', (c.perWeek ? '주 ' + c.perWeek + '시간 · ' : '') + '총 ' + c.sessions + '차시', '강사료 단가', c.payModeLabel + ' ' + comma(c.rate) + '원'],
          ['예상 총액', comma(c.gross) + '원', '강사료 지급계좌', ((c.bank || c.account) ? (c.bank + ' ' + c.account).trim() : '서명 시 기재') + ' (예금주 ' + c.tName + ')'],
          ['계약일', fmtK(c.signDate) || ' ', '계약 구분', '개인위탁(사업소득 3.3%)']
        ]
      });
      m.push({ t: 'p', text: '제1조(목적) 본 계약의 목적은 수요자가 원하는 질 높은 늘봄학교 프로그램 운영을 위해 “수탁자”의 양질의 인적·물적 자원을 “위탁자”에게 공급함으로서 상호간의 공동이익을 도모하는 데 있다.' });
      m.push({ t: 'p', text: '제2조(계약기간) 본 계약기간은 ' + (c.start ? fmtK(c.start) : '○○○○. ○. ○.') + '부터 ' + (c.end ? fmtK(c.end) : '○○○○. ○. ○.') + '까지로 하며, 프로그램 운영기간은 ' + (c.opStart ? fmtK(c.opStart) : '○○○○. ○. ○.') + '부터 ' + (c.opEnd ? fmtK(c.opEnd) : '○○○○. ○. ○.') + '까지로 한다. 계약기간의 변동사항은 별도 협의하여 체결한다.' });
      m.push({ t: 'p', text: '제3조(수탁사항) “수탁자”는 본 계약이 정하는 바에 따라 ' + c.org + '의 늘봄학교 “' + c.program + ' 프로그램 운영” 업무를 처리한다.' });
      m.push({ t: 'p', text: '제4조(교육시간 및 장소) ① 프로그램 운영 시수는 매주 ' + (c.perWeek ? comma(c.perWeek) : ' ') + '시간을 총 ' + c.sessions + '차시(회)에 걸쳐 운영하되, 1차시는 ' + (c.minutes ? c.minutes + '분' : '○○분') + '을 원칙으로 한다.' });
      m.push({ t: 'p', text: '② “수탁자”는 “위탁자”가 지정한 장소(' + (c.place || '○○') + ')에서 각 반별로 프로그램을 운영한다.' });
      m.push({ t: 'p', text: '③ 프로그램 운영기간은 ' + (c.opStart ? fmtK(c.opStart) : '○○○○. ○. ○.') + '부터 ' + (c.opEnd ? fmtK(c.opEnd) : '○○○○. ○. ○.') + '까지로 ' + c.sessions + '차시로 하며, 프로그램 운영일이 학교의 행사(현장학습, 수련활동, 축제, 시험 등)나 공휴일(임시공휴일 포함), 휴업일, 방학 등으로 실시하지 못하는 경우 시수에서 제외한다.' });
      m.push({ t: 'p', text: '④ 요일(' + (c.daysText || '○○') + ')과 시간(' + (c.timeText || '○○:○○~○○:○○') + ')은 “위탁자”와 “수탁자”의 사정이 있을 경우 협의하여 변경할 수 있다.' });
      m.push({ t: 'p', text: '⑤ 프로그램의 개설 및 폐강은 프로그램 수강 희망인원에 따라 결정되며, 수강인원이 ' + c.minStudents + '명에 미달될 시에는 “위탁자”와 “수탁자”가 협의하여 결정한다.' });
      m.push({ t: 'p', text: '⑥ 수강생이 중도 포기하는 경우 강사료 지급: ' + c.dropPayText });
      m.push({ t: 'p', text: '제5조(수탁자 준수사항) ① “수탁자”는 수강생의 출석 확인 및 프로그램 운영 계획안을 작성하여 “위탁자”가 지정하는 자에게 제출한다.' });
      m.push({ t: 'p', text: '② “수탁자”는 프로그램 운영 시간에 수강생을 체벌하거나 인격을 모독하는 행위를 하지 않는다.' });
      m.push({ t: 'p', text: '③ “수탁자”는 프로그램 운영 시간 내의 안전사고에 대해 책임을 지며, 프로그램 운영 종료 후에는 수강생의 귀가 지도에 만전을 기한다.' });
      m.push({ t: 'p', text: '④ “수탁자”는 활용한 장소를 정리정돈하고 시설물 훼손이 없도록 하며, 위험한 시설물 발견 시 늘봄지원실에 즉시 알린다.' });
      m.push({ t: 'p', text: '⑤ “수탁자”는 프로그램 운영 시 생명존중교육(동물보호 등)을 병행하여 실시한다.' });
      m.push({ t: 'p', text: '⑥ “수탁자”는 공교육정상화 취지를 고려하여 교과 프로그램을 운영한다.' });
      m.push({ t: 'p', text: '⑦ “수탁자”는 청렴한 늘봄학교를 운영하고 교육의 중립성을 준수한다.' });
      m.push({ t: 'p', text: '제6조(강사료 지급 및 방법) ① “수탁자”에 대한 강사료는 ' + (c.payMode === 'hour' ? ('강의 시간 당 ' + comma(c.rate) + '원') : (c.payMode === 'month' ? ('월정액 ' + comma(c.rate) + '원') : ('수강 인원 1인당 ' + comma(c.rate) + '원'))) + '(예상 총액 ' + comma(c.gross) + '원)으로 한다.' });
      m.push({ t: 'p', text: '② 강사료 지급은 “수탁자”가 프로그램 운영을 종료(보강이 필요한 경우 보강 완료 후)한 후, 19일 이내[용역완료검사(14일 이내)와 대금지급 기간(5일 이내)]에 원천징수 금액(사업소득세 3.3%: 소득세 3% 및 지방소득세(소득세의 10%)를 제외한 금액을 월별 또는 기별로 “수탁자”의 은행계좌로 지급한다.' });
      m.push({ t: 'p', text: '③ “위탁자”는 “수탁자”와 계약을 해지할 시 일할 계산한 뒤 강사료를 지급한다.' });
      m.push({ t: 'p', text: '제7조(보강 및 대체강사) “위탁자”는 “수탁자”의 불가피한 사정(결혼, 임신, 출산, 부모상, 교통사고, 천재지변 등)으로 결강이 발생할 경우에는 “위탁자”와 협의하여 보강 기회를 제공하거나 대체강사를 ' + c.subDays + '일 이내에 한하여 운용할 수 있다.' });
      m.push({ t: 'p', text: '제8조(프로그램 활동 공개) “위탁자”는 “수탁자”에게 프로그램 운영 공개를 요구할 수 있으며, 프로그램 운영 공개에 관한 세부 사항은 “위탁자”와 “수탁자”가 합의하여 결정한다.' });
      m.push({ t: 'p', text: '제9조(계약해지) ① “위탁자”는 “수탁자”에게 다음 각 호에 해당하는 사유가 발생하였을 경우 즉시 계약해지가 가능하다. 1. 제출한 서류에 허위 사실이 있을 때 2. 성범죄 경력 및 아동학대관련범죄 전력 등으로 학생을 지도하기에 심히 부적절한 사유가 발생하였을 때' });
      m.push({ t: 'p', text: '② “위탁자”는 “수탁자”에게 다음 각 호에 해당하는 사유가 발생하였을 경우 “수탁자”에게 해지사유서를 30일 전에 통지하여야 한다. 1. 특별한 사유 없이 2회 이상 무단으로 결강하였을 때 2. 프로그램 운영 준비 및 학생 지도 소홀 등으로 강사의 교체가 필요하다고 인정되었을 때 3. 프로그램 운영 시 교육의 중립성을 위반하였다고 인정되었을 때 4. 기타 강사의 부당한 행위 등으로 계약의 기초가 되는 신뢰관계가 파괴되었을 때' });
      m.push({ t: 'p', text: '③ “수탁자”는 프로그램 운영을 스스로 포기하고자 할 경우 “위탁자”에게 30일 전에 서면으로 그 사유를 통지하여야 한다. 그렇지 않을 경우 위탁자는 수탁자에게 불이익을 줄 수 있다.' });
      m.push({ t: 'p', text: '④ 제2항과 제3항에 의한 계약해지 시 상호간의 동의 절차를 거쳐야 하며, 상호간 동의가 이루어지지 않을 경우에는 학교운영위원회의 심의 후 학교장이 결정한다.' });
      m.push({ t: 'p', text: '제10조(손해배상) 본 계약의 당사자는 상대방의 계약위반이나 불법행위로 인한 손해에 대하여 손해배상을 청구할 수 있다.' });
      m.push({ t: 'p', text: '제11조(기타사항) 본 계약에 정하지 아니한 사항은 당사자 간 합의하에 정하고, 합의하지 아니한 경우에는 관계법령 및 일반 상관례에 따른다.' });
      m.push({ t: 'p', text: '본 계약을 증명하기 위해 “위탁자”와 “수탁자”는 상기 계약조항을 확인하고, 기명날인하여 각각 1통씩 보관한다.' });
      if (c.special) m.push({ t: 'h2', text: '특약사항' });
      if (c.special) m.push({ t: 'p', text: c.special });
      m.push({ t: 'spacer' });
      m.push({ t: 'center', text: fmtK(c.signDate) || '년      월      일' });
      m.push({
        t: 'table', widths: [50, 50], rowLabel: false, rows: [
          ['(위탁자)\n학교명: ' + c.org + '\n학교장: ' + c.headTitle + ' (인)\n주소: ' + (c.orgAddr || ' ') + (c.orgPhone ? '\n전화: ' + c.orgPhone : ''), '(수탁자)\n성명: ' + c.tName + ' (인)\n생년월일: ' + c.tBirth + '\n주소: ' + (c.tAddr || ' ')]
        ]
      });
      m.push({ t: 'small', text: '본 계약서는 강원특별자치도교육청 「2026 늘봄학교 운영 길라잡이」 초등 별책 서식 85(개인위탁)를 바탕으로 입력값을 채운 초안입니다. 주민등록번호 입력란은 제공하지 않으며(서명 시 자필 기재), 실제 사용 전 최신 길라잡이 서식과 결재를 확인하세요.' });
    } else {
      m.push({ t: 'sub', text: '강원특별자치도교육청 「2026 늘봄학교 운영 길라잡이」 초등 별책 서식 113 · [별지 제9호서식] 용역표준계약서 기준' });
      m.push({ t: 'title', text: '늘봄학교 (전부/일부)운영 계약서' });
      m.push({ t: 'center', text: '용 역 표 준 계 약 서' });
      m.push({
        t: 'table', widths: [24, 76], rowLabel: true, rows: [
          ['발주처', c.org + ' ' + c.headTitle + (c.orgPhone ? ' (☎ ' + c.orgPhone + ')' : '')],
          ['계약상대자 상호·법인명', c.cName],
          ['주소', c.cAddr || ' '],
          ['대표자', c.cCeo || ' '],
          ['사업자등록번호', c.cBizNo || ' '],
          ['전화번호', c.cPhone || ' '],
          ['용역명', c.program + ' 용역'],
          ['계약금액', '금 ' + comma(c.gross) + ' 원정(￦' + comma(c.gross) + ')'],
          ['계약기간', (c.start ? fmtK(c.start) : '.  .  .') + ' ~ ' + (c.end ? fmtK(c.end) : '.  .  .')],
          ['위치', c.orgAddr || c.org],
          ['그 밖의 사항', ((c.special ? c.special + ' / ' : '') + '프로그램 운영기간: ' + (c.opStart ? fmtK(c.opStart) : '.  .  .') + ' ~ ' + (c.opEnd ? fmtK(c.opEnd) : '.  .  .'))]
        ]
      });
      m.push({ t: 'p', text: c.org + ' ' + c.headTitle + '과 계약상대자는 상호 대등한 입장에서 붙임의 계약문서에 의하여 위 용역에 대한 도급계약을 체결하고 신의에 따라 성실히 계약상의 의무를 이행할 것을 확약하며, 이 계약의 증거로서 계약서를 작성하여 당사자가 기명날인한 후 각각 1통씩 보관한다.' });
      m.push({ t: 'p', text: '붙임서류: 1. 용역 입찰유의서 1부  2. 용역계약 일반조건 1부  3. 용역계약 특수조건 1부  4. 과업내용서 1부  5. 산출내역서 1부' });
      m.push({ t: 'h2', text: '주요 계약조건(요약)' });
      m.push({ t: 'p', text: '① 용역 기간: ' + (c.start ? fmtK(c.start) : '○○○○. ○. ○.') + ' ~ ' + (c.end ? fmtK(c.end) : '○○○○. ○. ○.') + ' (' + (c.totalDays || '-') + '일)' });
      m.push({ t: 'p', text: '② 용역 대가: ' + comma(c.gross) + '원(부가가치세 별도). 용역 완료 후 검사(14일 이내)와 청구에 따라 5일 이내 지급.' });
      m.push({ t: 'p', text: '③ 계약 해지: 제출 서류의 허위 사실, 성범죄 경력·아동학대관련범죄 전력 등으로 학생 지도에 부적절한 사유 발생 시 즉시 해지할 수 있고, 그 밖의 사유는 30일 전 해지사유서 통지에 따른다.' });
      m.push({ t: 'p', text: '④ “수탁자”는 청렴한 늘봄학교 운영과 교육의 중립성 준수를 준수하고, 수탁 용역 종사자에 대한 성범죄·아동학대 전력 조회 등 채용 관련 확인에 협조한다.' });
      m.push({ t: 'p', text: '⑤ 수강생 중도 포기 시 대금 지급: ' + c.dropPayText });
      m.push({ t: 'spacer' });
      m.push({ t: 'center', text: fmtK(c.signDate) || '년      월      일' });
      m.push({
        t: 'table', widths: [50, 50], rowLabel: false, rows: [
          ['(발주처)\n' + c.org + ' ' + c.headTitle + ' (인)', '(계약상대자)\n' + c.cName + '\n대표자: ' + (c.cCeo || ' ') + ' (인)']
        ]
      });
      m.push({ t: 'small', text: '본 계약서는 「2026 늘봄학교 운영 길라잡이」 초등 별책 서식 113(용역표준계약서)을 바탕으로 입력값을 채운 초안입니다. 실제 계약 전 용역계약 일반조건·특수조건(서식 98·99)과 결재를 확인하세요.' });
    }
    return m;
  }

  /* 탭3 서약서·동의서 — 서식 4종(① 성범죄 경력 및 아동학대관련범죄 전력 조회 동의서
     ② 청렴 서약서 ③ 교육의 중립성 준수 서약서 ④ 개인정보 수집·이용·제공 동의 안내)의 본문.
     · buildNeulbomPledge — 네 서식을 한 문서로 이은 모델(.doc/.docx/.hwpx 내려받기용, 기존과 동일)
     · buildNeulbomPledgeParts — 서식별 A4 한 장씩 인쇄·미리보기용 모델 4개 */
  function neulbomPledgeSections(n, c) {
    c = c || neulbomCalc(n);
    var secs = [];

    var b1 = [];
    b1.push({ t: 'p', text: '아동·청소년의 성보호에 관한 법률 시행규칙 [별지 제10호의2서식] · 별책 서식 92' });
    b1.push({
      t: 'table', widths: [30, 70], rowLabel: true, rows: [
        ['성명(외국인은 영문)', c.tName],
        ['생년월일', c.tBirth],
        ['주민등록번호(외국인은 외국인등록번호/국적)', '서명 시 자필 기재'],
        ['연락처(휴대전화 등)', c.tPhone || '서명 시 기재']
      ]
    });
    b1.push({ t: 'p', text: '본인은 ' + c.org + '(시설)의 취업자등으로서 「아동·청소년의 성보호에 관한 법률」 제56조, 같은 법 시행령 제25조 및 같은 법 시행규칙 제8조제3항에 따른 성범죄 경력 조회와 「아동복지법」 제29조의3 및 같은 법 시행령 제26조의5에 따른 아동학대관련범죄 전력의 통합 조회에 동의합니다.' });
    b1.push({ t: 'right', text: fmtK(c.signDate) || '년      월      일' });
    b1.push({ t: 'right', text: '동의자: ' + c.tName + '  (서명 또는 인)' });
    b1.push({ t: 'center', text: '경찰서장 귀하' });
    b1.push({ t: 'small', text: '유의사항 — 1. 개인정보 수집항목: 성명, 주민등록번호(외국인의 경우 외국인등록번호 및 국적) 2. 개인정보 제공에 동의하지 않을 권리가 있으나, 동의 거부 시에는 취업에 제한을 받을 수 있습니다. 3. 수집된 개인정보는 성범죄 경력 조회, 아동학대관련범죄 전력 조회 등을 위하여 사용됩니다.' });
    secs.push({ no: 1, name: '성범죄 경력 및 아동학대관련범죄 전력 조회 동의서', qualifier: '', blocks: b1 });

    var b2 = [];
    b2.push({ t: 'p', text: '개인위탁 외부강사 ' + c.tName + '은(는) ' + c.org + '의 돌봄·방과후 프로그램의 계약에 있어 다음 사항을 준수할 것을 서약합니다.' });
    b2.push({ t: 'p', text: '1. 공정한 직무수행을 방해하는 알선·청탁을 통하여 계약과 관련된 특정 정보의 제공 요구 등 일체의 불공정한 행위를 않겠습니다.' });
    b2.push({ t: 'p', text: '2. 계약체결 및 계약이행 과정에서 관계담당자에게 직·간접적으로 금품·향응 등(친인척 등에 대한 부정한 취업 제공 포함)에 부당한 이익을 제공하지 않겠습니다.' });
    b2.push({ t: 'p', text: '3. 업무상 취득한 비밀을 준수하고 보안관계 규정 및 지침을 성실히 수행하겠습니다.' });
    b2.push({ t: 'p', text: '4. 반부패, 청렴 실천 사항을 위반하거나, 업무상 취득한 개인정보 및 비밀을 누설할 때에는 관계 법규에 따라 처벌을 받는 것에 이의를 제기하지 않겠습니다.' });
    b2.push({ t: 'right', text: fmtK(c.signDate) || '년      월      일' });
    b2.push({ t: 'right', text: '서약자: ' + c.tName + '  (인)' });
    b2.push({ t: 'center', text: c.org + ' ' + c.headTitle + ' 귀하' });
    secs.push({ no: 2, name: '청렴 서약서', qualifier: '2027 서식 6 · 개인위탁강사용', blocks: b2 });

    var b3 = [];
    b3.push({ t: 'p', text: '본인은 방과후강사로 활동하면서 대한민국헌법과 교육기본법, 돌봄·방과후 운영 방침 등에서 정하고 있는 교육의 중립성을 다음과 같이 준수할 것을 서약합니다.' });
    b3.push({ t: 'p', text: '1. 정치적·파당적 또는 개인적 편견을 전파하거나 강요하지 않겠습니다.' });
    b3.push({ t: 'p', text: '2. 특정 종교 및 신앙을 전파하거나 강요하지 않겠습니다.' });
    b3.push({ t: 'p', text: '3. 성별, 종교, 장애, 가정환경 등 그 어떠한 사유로도 학생에게 부당한 대우를 하지 않겠습니다.' });
    b3.push({ t: 'p', text: '4. 위반 사실이 확인될 경우 학교와의 계약에 기초가 되는 신뢰관계를 무너뜨린 행위에 해당하고, 이에 따른 불이익을 감수하겠습니다.' });
    b3.push({ t: 'right', text: fmtK(c.signDate) || '년      월      일' });
    b3.push({ t: 'right', text: '서약자: ' + c.tName + '  (인)' });
    b3.push({ t: 'center', text: c.org + ' ' + c.headTitle + ' 귀하' });
    secs.push({ no: 3, name: '교육의 중립성 준수 서약서', qualifier: '2027 서식 7', blocks: b3 });

    var b4 = [];
    b4.push({ t: 'p', text: '① 수집·이용 목적: 개인위탁 계약 및 강사 관리, 프로그램 운영 및 생활 모습 안내, 늘봄학교 운영에 활용' });
    b4.push({ t: 'p', text: '② 수집 항목: 성명, 성별, 생년월일, 주소, 연락처(집·휴대전화), 전자우편, 학력, 경력, 자격 사항, 수상경력, 교육활동 관련 영상자료(사진·동영상)' });
    b4.push({ t: 'p', text: '③ 이용 및 보유기간: 현재 ~ 계약 종료일(' + (c.end ? fmtK(c.end) : '○○○○. ○. ○.') + ')' });
    b4.push({ t: 'p', text: '④ 개인정보의 제3자 제공: 제공받는 자 — 학교 늘봄학교 수강생 및 학부모 / 목적 — 수강 관련 연락 / 항목 — 성명, 성별, 생년월일, 주소, 연락처, 전자우편, 학력, 경력, 자격 사항, 수상경력, 교육활동 관련 영상자료 / 보유기간 — 현재 ~ 계약 종료일' });
    b4.push({ t: 'p', text: '⑤ 강사료 지급 관리: 거래처 등록, 강사비 지급, 세금신고, 보험 — 성명, 주민등록번호(서명 시 자필 기재), 계좌번호 / 보유기간 — 현재 ~ 계약 종료일' });
    b4.push({ t: 'p', text: '⑥ 개인정보 수집 동의를 거부할 수 있으며, 동의 거부 시 늘봄학교 강사 선발 및 운영·강사료 지급에 불이익을 받을 수 있습니다.' });
    b4.push({ t: 'small', text: '별책 서식 91(개인정보 동의서) 원문에 “2025 서식으로 교체” 표시가 있으므로 실제 사용 시 교육청의 최신 서식을 함께 확인하십시오. 이 문서는 입력값으로 생성한 초안이며 주민등록번호 입력란은 제공하지 않습니다(서명 시 자필 기재).' });
    secs.push({ no: 4, name: '개인정보 수집·이용·제공 동의 안내', qualifier: '서식 91', blocks: b4 });

    return secs;
  }

  function buildNeulbomPledge(n, c) {
    c = c || neulbomCalc(n);
    var secs = neulbomPledgeSections(n, c);
    var m = [];
    m.push({ t: 'sub', text: '강원특별자치도교육청 「2026 늘봄학교 운영 길라잡이」 초등 별책 서식 86·87·91·92 기준' });
    m.push({ t: 'title', text: '늘봄학교 외부강사 서약 및 동의서(안내)' });
    secs.forEach(function (s) {
      m.push({ t: 'h2', text: s.no + '. ' + s.name + (s.qualifier ? ' (' + s.qualifier + ')' : '') });
      s.blocks.forEach(function (b) { m.push(b); });
    });
    return m;
  }

  /* 서식별로 따로 떼어 A4 한 장씩 인쇄·미리보기 — 각 모델이 독립된 .doc-sheet 가 된다 */
  function buildNeulbomPledgeParts(n, c) {
    c = c || neulbomCalc(n);
    var secs = neulbomPledgeSections(n, c);
    return secs.map(function (s) {
      var m = [];
      m.push({ t: 'sub', text: '강원특별자치도교육청 「2026 늘봄학교 운영 길라잡이」 초등 별책 서식 86·87·91·92 기준 · 늘봄학교 외부강사 서약 및 동의서(안내) ' + s.no + '/' + secs.length });
      m.push({ t: 'title', text: s.name });
      if (s.qualifier) m.push({ t: 'sub', text: '(' + s.qualifier + ')' });
      s.blocks.forEach(function (b) { m.push(b); });
      return m;
    });
  }

  function buildNeulbomPay(n, c) {
    c = c || neulbomCalc(n);
    var m = [];
    m.push({ t: 'sub', text: c.org + ' · ' + c.program + ' · 계약 ' + (c.start ? fmtK(c.start) : '') + ' ~ ' + (c.end ? fmtK(c.end) : '') + ' · 운영 ' + (c.opStart ? fmtK(c.opStart) : '') + ' ~ ' + (c.opEnd ? fmtK(c.opEnd) : '') });
    m.push({ t: 'title', text: '강사료 산출·지급 내역서' });
    m.push({
      t: 'table', widths: [24, 76], rowLabel: true, rows: [
        ['위탁 유형', c.isPersonal ? '개인 위탁강사(사업소득 3.3% 원천징수)' : '업체(기관) 위수탁(부가가치세 별도)'],
        ['프로그램명', c.program],
        [c.isPersonal ? '강사 성명' : '업체명(대표자)', c.isPersonal ? c.tName : (c.cName + (c.cCeo ? ' (대표자 ' + c.cCeo + ')' : ''))],
        ['지도 요일·시간', ((c.daysText || ' ') + ' ' + (c.timeText || '')).trim()],
        ['계약기간', (c.start ? fmtK(c.start) : '') + ' ~ ' + (c.end ? fmtK(c.end) : '') + (c.totalDays ? ' (' + c.totalDays + '일, ' + c.months + '개월)' : '')],
        ['프로그램 운영기간', (c.opStart ? fmtK(c.opStart) : '') + ' ~ ' + (c.opEnd ? fmtK(c.opEnd) : '') + (c.opTotalDays ? ' (' + c.opTotalDays + '일)' : '')],
        ['총 회차 / 총 시수', c.sessions + '회 / ' + comma(c.hours) + '시간' + (c.minutes ? ' (1차시 ' + c.minutes + '분)' : '')]
      ]
    });
    m.push({ t: 'h2', text: '1. 강사료 산출' });
    m.push({
      t: 'table', head: ['항목', '산출 내역', '금액(원)'], widths: [26, 50, 24], rows: [
        ['강사료 단가', c.payModeLabel + (c.payMode === 'student' ? ' (' + c.students + '명 기준)' : ''), comma(c.rate)],
        ['예상 총 강사료', c.breakdown, comma(c.gross)],
        ['합계', '', comma(c.gross)]
      ], rowClasses: ['', '', 'sum-row']
    });
    if (c.isPersonal) {
      m.push({ t: 'h2', text: '2. 원천징수 (사업소득 3.3%) — 월별 지급 기준' });
      m.push({
        t: 'table', head: ['항목', '산출 내역', '금액(원)'], widths: [30, 46, 24], rows: [
          ['소득세 (3%)', '과세 강사료 × 3% (10원 미만 절사)', comma(c.incomeTax)],
          ['지방소득세 (소득세의 10%)', '소득세 × 10% (10원 미만 절사)', comma(c.localTax)],
          ['원천징수 합계 (3.3%)', '소득세 + 지방소득세', comma(c.totalTax)],
          ['실지급액', '예상 총 강사료 − 원천징수 합계', comma(c.net)]
        ], rowClasses: ['', '', 'sum-row', 'sum-row']
      });
      m.push({ t: 'small', text: '사업소득 3.3%(소득세 3% + 지방소득세 0.3%) 기준 참고 계산이며, 실제 원천징수는 지급 시점의 세법·과세관청 기준에 따릅니다. 10원 미만은 절사했습니다. 노무제공자(특수고용) 고용보험·산재보험은 월별 지급액(월보수액 = 과세 강사료 × 80.7%) 기준으로 별도 신고·납부합니다.' });
      m.push({ t: 'p', text: '○ 수강생 중도 포기 시 강사료 지급: ' + c.dropPayText });
    } else {
      m.push({ t: 'h2', text: '2. 대금 지급 (부가가치세 별도 · 세금계산서)' });
      m.push({
        t: 'table', head: ['항목', '산출 내역', '금액(원)'], widths: [30, 46, 24], rows: [
          ['계약금액(공급가액)', '예상 총 강사료', comma(c.gross)],
          ['부가가치세', '별도(세금계산서 발행)', '-'],
          ['원천징수·특수고용 보험', '개인강사 3.3% 원천징수 및 노무제공자 고용·산재보험 공제 대상 아님', '0'],
          ['지급액', '계약 대가 지급(세금계산서 등)', comma(c.net)]
        ], rowClasses: ['', '', '', 'sum-row']
      });
      m.push({ t: 'small', text: '업체(기관) 위수탁은 일반적으로 부가가치세 과세(세금계산서 발행) 대상이며, 개인강사 사업소득 3.3% 원천징수 및 노무제공자(특수고용) 고용·산재보험 공제 대상이 아닙니다. 강사료·보험료 계산은 월별 지급 기준입니다.' });
      m.push({ t: 'p', text: '○ 수강생 중도 포기 시 대금 지급: ' + c.dropPayText });
    }
    m.push({ t: 'h2', text: '3. 지급 방법' });
    m.push({ t: 'p', text: '○ 프로그램 운영을 종료(보강이 필요한 경우 보강 완료 후)한 후 19일 이내[용역완료검사(14일 이내)와 대금지급 기간(5일 이내)]에 ' + (c.isPersonal ? '원천징수 금액을 제외한 금액을' : '세금계산서 등에 따라 대금을') + ' 월별 또는 기별로 지급한다(개인위탁 계약서 제6조).' });
    m.push({ t: 'p', text: '○ 지급계좌: ' + ((c.bank || c.account) ? (c.bank + ' ' + c.account).trim() : '서명 시 기재') + ' (예금주: ' + (c.isPersonal ? c.tName : c.cName) + ')' });
    m.push({ t: 'p', text: '○ 계약을 해지할 경우 일할 계산한 뒤 강사료를 지급한다.' });
    m.push({ t: 'p', text: '○ 수용비: 수강 학생 1인당 ' + comma(c.feePerStudent) + '원(강사료의 5% 이내) — 수강료(강사료·도서구입비·재료구입비·수용비)에 포함되어 학생이 부담하며, 강사료는 월 단위로 프로그램 종료 후 검사 완료·청구 시 지급한다. 시간당 강사료 최대 40,000원(만천초 기준 — 학교별 상이 가능).' });
    m.push({ t: 'h2', text: '4. 확인' });
    m.push({
      t: 'table', widths: [24, 76], rowLabel: true, rows: [
        ['작성일', fmtK(c.signDate) || '년   월   일'],
        ['작성자', c.org + ' ' + c.headTitle],
        ['확인자', (c.isPersonal ? c.tName : c.cName + ' 대표자 ' + c.cCeo) + ' (서명)']
      ]
    });
    m.push({ t: 'small', text: '본 내역서는 입력값 기준 참고용 초안이며, 실제 지급액은 확정된 수강인원·시수·세법에 따라 달라질 수 있습니다.' });
    return m;
  }

  /* ============================ 탭2: 공정수당·적정임금 (2026. 12. 지급 요령) ============================ */
  function workDayCount(workDays) {
    var t = String(workDays || '');
    var order = ['월', '화', '수', '목', '금', '토', '일'];
    var m = t.match(/([월화수목금토일])요일?\s*[~∼\-–]\s*([월화수목금토일])요일?/);
    if (m) {
      var a = order.indexOf(m[1]), b = order.indexOf(m[2]);
      if (a >= 0 && b >= 0) return b >= a ? (b - a + 1) : (7 - a + b + 1);
    }
    var cnt = 0;
    order.forEach(function (d) { if (t.indexOf(d) >= 0) cnt++; });
    return cnt || 5;
  }

  /* 적정임금(최저임금 해당) 산입 임금 — 기본급·근속수당·정액급식비·직무관련수당 등은 산입,
     가족수당·정기상여금·명절휴가비·맞춤형복지비 등은 제외한다. */
  function isAdequatePayIncluded(name) {
    var n = String(name || '').replace(/\s+/g, '');
    if (!n) return false;
    if (/(가족수당|정기상여금|상여금|명절휴가비|휴가비|맞춤형복지비|맞춤형|복지비|복리후생)/.test(n)) return false;
    return true;
  }

  function fairStaffCalc(s, sc) {
    var FAIR = (window.GWHiringData && window.GWHiringData.FAIR) || {};
    var c = staffContractInfo(s, sc);
    var incAllow = c.allow.filter(function (a) { return isAdequatePayIncluded(a.name); });
    var excAllow = c.allow.filter(function (a) { return !isAdequatePayIncluded(a.name); });
    var incAllowTotal = incAllow.reduce(function (t, a) { return t + a.amount; }, 0);
    var excAllowTotal = excAllow.reduce(function (t, a) { return t + a.amount; }, 0);
    var adequatePayTotal = c.basePay + incAllowTotal;
    var res = {
      kind: c.kind, isFixedTerm: c.kind !== '무기계약', isSub: c.isSub, isUltra: c.isUltra,
      weeklyHours: c.weeklyHours, job: c.job, jobGroup: c.jobGroup,
      allowanceEligible: false, allowanceBracket: '', allowanceAmount: 0, allowanceCalc: '', allowanceReason: '',
      adequateApplicable: c.kind !== '무기계약', monthlyHours: 0, adequateMonthly: 0,
      payTotal: adequatePayTotal, payAllTotal: c.payTotal, includedAllow: incAllow, includedAllowTotal: incAllowTotal,
      excludedAllow: excAllow, excludedAllowTotal: excAllowTotal,
      adequateGap: 0, jobRate: (FAIR.jobRates && FAIR.jobRates[s.job]) || null,
      ultraWeekly: 0, ultraDailyAvg: 0, workDays: workDayCount(c.workDays),
      fair: FAIR, c: c
    };
    var start = c.start, end = c.end;
    var hasPeriod = !!(start && end && diffDays(start, end) >= 0);
    var months = hasPeriod ? calendarMonths(start, end) : null;
    res.months = months;
    var wh = Number(c.weeklyHours) || 0;
    if (c.kind !== '기간제') {
      res.allowanceReason = c.kind === '무기계약' ? '무기계약직은 공정수당 지급 대상이 아닙니다(퇴직급여·무기계약 적용).' : '각종 대체인력(월급제·일급제)은 공정수당 지급 대상에서 제외됩니다.';
    } else if (!hasPeriod) {
      res.allowanceReason = '근로계약 기간(시작일·종료일)을 입력하면 공정수당 예상액을 계산합니다.';
    } else {
      if (months >= 12) {
        res.allowanceReason = '근로계약이 1년 이상이므로 공정수당 지급 대상이 아닙니다(퇴직금 지급 대상).';
      } else {
        res.allowanceEligible = true;
        var under1m = months < 1;
        var table = FAIR.allowanceTable || [];
        if (under1m) {
          var d = parseISO(end);
          var dim = d ? daysInMonth(d.getFullYear(), d.getMonth()) : 30;
          var totalDays = diffDays(start, end) + 1;
          var raw = (FAIR.allowanceBaseUnder1Month || 382000) / dim * totalDays * (wh / 40);
          res.allowanceBracket = '1개월 미만(2개월 미만 구간 일할계산)';
          res.allowanceAmount = Math.floor(raw / 10) * 10;
          res.allowanceCalc = '(' + comma(FAIR.allowanceBaseUnder1Month || 382000) + '원 ÷ ' + dim + '일(마지막 근무월 총일수) × ' + totalDays + '일) × (' + wh + '시간 ÷ 40시간) = ' + comma(res.allowanceAmount) + '원(10원 미만 절사)';
        } else {
          var b = null;
          for (var i = 0; i < table.length; i++) {
            if (months < table[i].max) { b = table[i]; break; }
          }
          if (!b) b = table[table.length - 1];
          var base = b.amount;
          var amt = Math.floor(base * (wh / 40));
          res.allowanceBracket = b.label;
          res.allowanceAmount = amt;
          res.allowanceCalc = comma(base) + '원(1주 40시간 기준)' + (wh !== 40 ? ' × (' + wh + '시간 ÷ 40시간)' : '') + ' = ' + comma(amt) + '원' + (wh !== 40 ? '(원단위 절사)' : '');
        }
        if (c.nature === '방학중 비상시근무') res.allowanceCalc += ' · 방학 중 비근무여도 계약기간에 방학을 포함하여 산정';
      }
    }
    if (res.adequateApplicable && wh > 0) {
      var mh = Math.floor(wh * 209 / 40);
      res.monthlyHours = mh;
      res.adequateMonthly = trunc10((FAIR.adequateHourly2027 || 12626) * mh);
      res.adequateGap = Math.max(0, res.adequateMonthly - adequatePayTotal);
    }
    if (c.isUltra && wh > 0) {
      res.ultraDailyAvg = Math.round((wh / res.workDays) * 10) / 10;
      var hourlyForUltra = (c.payType === '시급' && c.basePay > 0) ? Math.max(c.basePay, (FAIR.adequateHourly2027 || 12626)) : (FAIR.adequateHourly2027 || 12626);
      res.ultraWeekly = Math.floor(hourlyForUltra * res.ultraDailyAvg / 10) * 10;
    }
    return res;
  }

  function buildFairGuide(s, sc) {
    var f = fairStaffCalc(s, sc);
    var c = f.c;
    var FAIR = f.fair;
    var m = [];
    m.push({ t: 'title', text: '공정수당 · 적정임금 안내' });
    m.push({ t: 'sub', text: c.org + ' · ' + c.job + '(' + c.jobGroup + ') · ' + c.kindLabel + ' · 「교육공무직 공정수당 및 적정임금 등 세부 지급 요령」(학교지원과-14484, 2026. 12. 16.) 기준' });
    m.push({
      t: 'table', widths: [24, 76], rowLabel: true, rows: [
        ['근로자', c.workerName + (c.workerBirth && c.workerBirth !== '서명 시 기재' ? ' (' + c.workerBirth + ')' : '')],
        ['근로기간', c.isFixed ? ((c.start ? fmtK(c.start) : '-') + ' ~ ' + (c.end ? fmtK(c.end) : '-') + (c.contractDays != null ? ' (' + c.contractDays + '일)' : '')) : '기간의 정함 없음(무기계약)'],
        ['1주 소정근로시간 / 근무형태', comma(c.weeklyHours) + '시간 · ' + c.natureLabel],
        ['월 임금(적정임금 산입 기준)', comma(f.payTotal) + '원 (기본급 ' + comma(c.basePay) + '원 + 산입 수당 ' + comma(f.includedAllowTotal) + '원)' + (f.excludedAllowTotal ? ' · 제외(미산입) ' + comma(f.excludedAllowTotal) + '원' : '')]
      ]
    });

    m.push({ t: 'h2', text: '1. 공정수당 (계약기간 1년 미만 기간제 노동자)' });
    if (f.allowanceEligible) {
      m.push({ t: 'p', text: '○ 판정: 지급 대상 — ' + f.allowanceBracket + ', 예상 지급액 ' + comma(f.allowanceAmount) + '원' });
      m.push({ t: 'p', text: '○ 산정: ' + f.allowanceCalc });
      m.push({ t: 'p', text: '○ 지급 시기: 계약 만료 시 일시 지급(퇴직 후 14일 이내 지급 원칙). 공정수당은 임금에 해당하지 않음(소득세법상 퇴직소득 해당).' });
    } else {
      m.push({ t: 'p', text: '○ 판정: ' + f.allowanceReason });
    }
    m.push({
      t: 'table', head: ['근무기간(1주 40시간 기준)', '공정수당'], widths: [64, 36],
      rows: (FAIR.allowanceTable || []).map(function (r) { return [r.label, comma(r.amount) + '원']; })
    });
    m.push({ t: 'small', text: '(초)단시간 노동자는 소정 근로시간에 비례하여 지급(원단위 절사). 1개월 미만은 382,000원을 달력상 총일수 기준으로 계약 일수에 따라 일할계산. 동일 기관 연내 2회 이상 채용은 연도별 계약기간 합산(기관 1.1.~12.31., 학교 3.1.~2월 말).' });

    m.push({ t: 'h2', text: '2. 2027년 적정임금 (최저임금의 118%)' });
    if (f.adequateApplicable) {
      m.push({ t: 'p', text: '○ 기준: 2027년 최저임금 ' + comma(FAIR.minWage2027 || 10700) + '원의 118% = 시급 ' + comma(FAIR.adequateHourly2027 || 12626) + '원, 전일제(월 209시간) ' + comma(FAIR.adequateMonthly2027 || 2638830) + '원. 2027. 1. 1.부터 적용(학교·기관 동일).' });
      m.push({ t: 'p', text: '○ 월 임금 산정시간: ' + comma(f.weeklyHours) + '시간 × 209 ÷ 40 = ' + comma(f.monthlyHours) + '시간 → 적정임금 월액 ' + comma(f.adequateMonthly) + '원' });
      m.push({ t: 'p', text: '○ 현재 월 임금(적정임금 산입 항목): ' + comma(f.payTotal) + '원 → 예상 보전액: ' + comma(f.adequateGap) + '원' + (f.adequateGap > 0 ? ' (월 지급 시 임금 지급일에 함께 지급)' : ' (적정임금 이상으로 보전액 없음)') });
      m.push({ t: 'p', text: '○ 최저임금 해당 항목: 기본급, 근속수당, 정액급식비, 직무관련수당 등 산입 항목만 합산합니다(가족수당·정기상여금·명절휴가비·맞춤형복지비는 미해당 — 계산에서 제외). 보전액은 통상임금에 해당합니다.' });
      if (f.excludedAllowTotal) m.push({ t: 'p', text: '○ 계산에서 제외한 수당: ' + f.excludedAllow.map(function (a) { return a.name + ' ' + comma(a.amount) + '원'; }).join(', ') + ' (합계 ' + comma(f.excludedAllowTotal) + '원)' });
      if (f.jobRate) m.push({ t: 'p', text: '○ 「' + c.job + '」 직종별 보전액(2026년 보수 기준, 근속수당 미적용 시, 전일제): ' + (f.jobRate.gap ? comma(f.jobRate.gap) + '원' : '없음') + ' (' + f.jobRate.type + ', 최저임금 해당 항목 총액 ' + comma(f.jobRate.base) + '원 / 적정임금 ' + comma(f.jobRate.adequate) + '원)' });
    } else {
      m.push({ t: 'p', text: '○ 무기계약직은 적정임금 적용 대상이 아닙니다(공공부문 직접고용 기간제 노동자 대상).' });
    }

    m.push({ t: 'h2', text: '3. (기간제) 주 15시간 미만 초단시간 노동자 주휴수당·연차수당' });
    if (c.isUltra) {
      m.push({ t: 'p', text: '○ 예상 주휴수당: 적정임금(또는 해당 시급) × 1일 평균 근로시간 ' + f.ultraDailyAvg + '시간(' + comma(f.weeklyHours) + '시간 ÷ ' + f.workDays + '일) = ' + comma(f.ultraWeekly) + '원 (원 단위 절사)' });
    }
    m.push({ t: 'p', text: '○ 적용시기: 기관 2027. 1. 1.부터, 학교 2027. 3. 1.부터 산정. 주휴수당은 임금 지급일에 정기 지급, 연차휴가(미사용)수당은 퇴직일로부터 14일 이내 지급.' });
    m.push({ t: 'p', text: '○ 주휴수당 = 적정임금(12,626원)(또는 더 높은 해당 시급) × 1일 평균 근로시간(1주 소정근로시간 ÷ 1주 근로일수). 동일교·타교 추가 초단시간 계약은 소정 근로시간을 합산하여 산정.' });
    m.push({ t: 'p', text: '○ 연차수당 = 적정임금(또는 해당 시급) × 1일 평균 근로시간 × 미사용일수.' });

    m.push({ t: 'h2', text: '4. 행정사항' });
    (FAIR.admin || []).forEach(function (a) { m.push({ t: 'p', text: '○ ' + a }); });
    m.push({ t: 'small', text: '본 안내는 입력값 기준 참고용 초안입니다. 실제 지급 여부·금액은 「교육공무직 공정수당 및 적정임금 등 세부 지급 요령」(학교지원과-14484, 2026. 12. 16.)과 최신 보수표·처우개선 계획, NEIS 인사기록에 따라 확정하세요.' });
    return m;
  }

  function buildStaffContractUltra(s, sc, c) {
    c = c || staffContractInfo(s, sc);
    var m = [];
    m.push({ t: 'title', text: '표준근로계약서(초단시간 근로자)' });
    m.push({ t: 'sub', text: '초단시간근로자(1주 15시간 미만) · 「교육공무직 공정수당 및 적정임금 등 세부 지급 요령」(학교지원과-14484, 2026. 12. 16.) [별첨 1] 표준근로계약서 기준' });
    m.push({ t: 'p', text: c.org + ' ' + c.headTitle + '(이하 "사용자"라 함)과 ' + c.workerName + '(이하 "근로자"라 함)은 다음과 같이 근로계약을 체결하고 이를 성실히 준수할 것을 약정한다.' });
    m.push({ t: 'h2', text: '1. 근로계약기간' });
    m.push({ t: 'p', text: (c.isFixed ? ((c.start ? fmtKD(c.start) : '○○○○. ○. ○.') + '부터 ' + (c.end ? fmtKD(c.end) : '○○○○. ○. ○.') + '까지' + (c.contractDays != null ? '(' + c.contractDays + '일간)' : '') + '로 한다.') : ((c.start ? fmtKD(c.start) : '○○○○. ○. ○.') + '부터 기한의 정함이 없는 근로계약을 체결한 것으로 한다.')) });
    m.push({ t: 'h2', text: '2. 근무장소 및 업무내용' });
    m.push({ t: 'p', text: '○ 근무장소(부서): ' + c.workplace });
    m.push({ t: 'p', text: '○ 직 종: ' + c.job + ' (' + c.jobGroup + ')' });
    m.push({ t: 'p', text: '○ 업무내용: ' + c.duties });
    m.push({ t: 'p', text: '○ 사용자는 필요하다고 인정할 경우에는 근로자의 의견을 들어 근무장소 또는 업무를 변경할 수 있다.' });
    m.push({ t: 'h2', text: '3. 근로시간 및 휴게시간' });
    m.push({ t: 'p', text: '○ 근로시간: ' + c.t1 + '부터 ' + c.t2 + '까지 (1주 소정근로시간: ' + comma(c.weeklyHours) + '시간)' });
    m.push({ t: 'p', text: '○ 사용자는 필요한 경우에는 근로자와 합의하여 1주 12시간을 한도로 근로시간을 연장할 수 있다.' });
    m.push({ t: 'h2', text: '4. 근로일 및 휴일' });
    m.push({ t: 'p', text: '○ 근로일 및 근로일별 근로시간: ' + c.workDays + ' (1주 ' + comma(c.weeklyHours) + '시간)' });
    m.push({ t: 'p', text: '○ 휴일' });
    m.push({ t: 'p', text: '  가. ' + c.weeklyHoliday + '(1주를 개근한 자에 한함)' });
    m.push({ t: 'p', text: '  나. 노동절(5월 1일)' });
    m.push({ t: 'h2', text: '5. 휴가' });
    m.push({ t: 'p', text: '○ 연차유급휴가(근로기준법에 준하여 적용). 2027. 3. 1.부터(학교) 주 15시간 미만 초단시간 노동자의 주휴수당·연차수당은 「교육공무직 공정수당 및 적정임금 등 세부 지급 요령」에 따라 소정근로시간에 비례하여 지급한다.' });
    m.push({ t: 'h2', text: '6. 보수' });
    m.push({ t: 'p', text: '○ 시급: ' + comma(c.basePay) + '원' });
    m.push({ t: 'p', text: '○ 위 시급이 2027년 적정임금(최저임금 10,700원의 118%, 시급 12,626원)보다 미달하는 경우에는 추가 보전액을 적용받는다.' });
    m.push({ t: 'p', text: '○ 기타 복리후생적 금품인 2027년 공정수당 등은 요건 충족 시 적용받는다.' });
    m.push({ t: 'p', text: '○ 보수는 계약 종료 후 (   )일 이내 근로자의 예금계좌에 입금한다(예금계좌: ' + c.acctText + ', 지급방법: ' + c.payMethod + ').' });
    m.push({ t: 'h2', text: '7. 청렴 성실의무' });
    m.push({ t: 'p', text: '"근로자"는 근로계약에 따라 성실하게 근무해야 하며, 청렴한 강원교육환경 조성을 위하여, 『강원특별자치도교육감 소속 공무원 행동강령』을 준용하여 직무를 수행한다.' });
    m.push({ t: 'h2', text: '8. 기타' });
    m.push({ t: 'p', text: '이 계약서에서 정하지 아니한 사항은 「근로기준법」 등 노동관계법령에서 정하는 바에 따른다.' });
    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: fmtK(c.signDate) || '년      월      일' });
    m.push({
      t: 'table', widths: [50, 50], rowLabel: false, rows: [
        ['(사용자)\n기관명: ' + c.org + '\n대표자: ' + c.headTitle + ' (서명 또는 인)', '(근로자)\n성명: ' + c.workerName + ' (서명 또는 인)\n생년월일: ' + c.workerBirth],
        ['주소: ' + c.orgAddr + '\n전화: ' + c.orgPhone, '주소: ' + c.workerAddr + (c.workerPhone ? '\n전화: ' + c.workerPhone : '')],
        ['주민등록번호: 서명 시 자필 기재', '주민등록번호: 서명 시 자필 기재']
      ]
    });
    m.push({ t: 'small', text: '본 계약서는 「교육공무직 공정수당 및 적정임금 등 세부 지급 요령」(학교지원과-14484, 2026. 12. 16.) [별첨 1] 표준근로계약서(초단시간 근로자)를 바탕으로 입력값을 채운 초안입니다. 주민등록번호 입력란은 제공하지 않으며, 실제 사용 전 학교 서식·결재를 확인하세요.' });
    return m;
  }

  /* ============================ 탭3: 2027 돌봄·방과후 채용공고·평가표 ============================ */
  function buildNeulbomNotice(n, c) {
    c = c || neulbomCalc(n);
    var NB = (window.GWHiringData && window.GWHiringData.NEULBOM) || {};
    var m = [];
    m.push({ t: 'sub', text: c.org + ' · 2027학년도 돌봄·방과후 운영 계획 · 개인 위탁 외부 강사 채용 계획' });
    m.push({ t: 'title', text: '2027학년도 돌봄·방과후 개인 위탁 외부 강사 채용 공고' });
    m.push({ t: 'p', text: c.org + '에서는 학생의 소질 계발과 취미, 진로 탐색을 위한 교육 기회를 제공하고 2027학년도 돌봄·방과후의 다양한 교육활동을 위하여 아래와 같이 개인 위탁 외부 강사를 공개 모집합니다.' });
    m.push({ t: 'h2', text: '1. 채용 개요' });
    m.push({
      t: 'table', widths: [24, 76], rowLabel: true, rows: [
        ['채용 분야', '2027학년도 돌봄·방과후 프로그램 ' + (n.programs && n.programs.length ? n.programs.length : (NB.programCount || 25)) + '개 분야(강좌별 1명) — ' + ((NB.programs || []).join(', ') || '공고문 참조')],
        ['채용 인원', (NB.programCount || 25) + '명'],
        ['채용 기간', '계약기간 ' + (c.start ? fmtK(c.start) : '2027. 3. 3.') + ' ~ ' + (c.end ? fmtK(c.end) : '2028. 2. 15.') + ' / 프로그램 운영기간 ' + (c.opStart ? fmtK(c.opStart) : '2027. 3. 3.') + ' ~ ' + (c.opEnd ? fmtK(c.opEnd) : '2028. 2. 15.') + ' (' + (c.program || '프로그램') + ')'],
        ['지원 자격', (NB.qualifications || []).join('\n')],
        ['담당 업무', (NB.duties || []).join(' / ')],
        ['프로그램 운영비·재료비', '계약기간 동안 강사비는 시간당 ' + comma(c.rate || (NB.rateCap || 40000)) + '원(최대 40,000원) / 재료비 별도. 프로그램 운영 수업 시간: 90분 수업(쉬는 시간 10분 포함), 학기 중 1차시(40분) 총 80분 수업 원칙.']
      ]
    });
    m.push({ t: 'h2', text: '2. 강사 선발 과정' });
    m.push((function () {
      var rows = (NB.schedule || []).map(function (r) { return [r[0], r[1], r[2]]; });
      return { t: 'table', head: ['구분', '일정', '비고'], widths: [24, 40, 36], rows: rows };
    })());
    m.push({ t: 'p', text: '○ 문의처: ' + (NB.contact || c.org + ' 늘봄지원실') });
    m.push({ t: 'h2', text: '3. 제출 서류' });
    (NB.applyDocs || []).forEach(function (d, i) { m.push({ t: 'p', text: (i + 1) + ') ' + d }); });
    m.push({ t: 'p', text: '【최종합격 시 제출서류】' });
    (NB.contractDocs || []).forEach(function (d, i) { m.push({ t: 'p', text: (i + 1) + ') ' + d }); });
    m.push({ t: 'small', text: '※ 허위 기재 시 채용을 무효화하며, 첨부 양식(양식 미준수에 따른 불이익은 본인 책임)을 준수하여 제출하여야 합니다.' });
    m.push({ t: 'h2', text: '4. 심사 기준' });
    m.push({ t: 'p', text: '가. 1차 서류 심사(제안서 평가 50%): 자격 30점, 경력 30점(최근 5년 이내 학교 근무 경력만 인정), 운영계획 20점, 적합성 10점, 가산점(본교 기존 강사) 10점.' });
    m.push({ t: 'p', text: '나. 2차 면접 심사(운영능력 평가 50%): 전문성 20점, 평가 관리 20점, 학생 관리 20점, 의사소통 20점, 태도 20점.' });
    m.push({ t: 'p', text: '다. 서류점수 + 면접점수 총 60점 미만인 자는 과락으로 불합격 처리하며, 최종 점수가 동점일 경우 면접 점수가 높은 1인을 선발합니다.' });
    m.push({ t: 'p', text: '라. 심사위원은 학교장 및 업무담당자를 제외한 내부위원 또는 외부위원으로 구성하며, 심사위원은 청렴 및 보안 서약서를 제출합니다.' });
    m.push({ t: 'p', text: '마. 반드시 공모 절차를 거치되, 응모자가 없는 경우 재공모(공고기간 3일) 절차를 진행하며 1인 응모 시에는 재공모 절차 없이 서류·면접 심사를 진행할 수 있습니다. 응시인원이 모집 인원과 같거나 미달하더라도 적격자가 없는 경우 선발하지 않을 수 있습니다.' });
    m.push({ t: 'h2', text: '5. 계약 및 근무' });
    m.push({ t: 'p', text: '○ 계약: ' + c.org + '(학교장)과 위탁계약서 작성(계약기간 1년 이내, 강사 만족도 85% 이상 시 1회(2년 미만)에 한하여 연장 계약 가능). 채용 계약은 학교장과 강사 개인 간의 계약을 원칙으로 하며 근무시간은 1인 주당 15시간 미만(15시간 이상은 퇴직급여 대상)입니다.' });
    m.push({ t: 'p', text: '○ 근무: ' + c.org + ' · 계약기간 ' + (c.start ? fmtK(c.start) : '2027. 3. 3.') + ' ~ ' + (c.end ? fmtK(c.end) : '2028. 2. 15.') + ' · 프로그램 운영기간 ' + (c.opStart ? fmtK(c.opStart) : '2027. 3. 3.') + ' ~ ' + (c.opEnd ? fmtK(c.opEnd) : '2028. 2. 15.') });
    m.push({ t: 'p', text: '○ 계약 시 구비서류: 위·수탁 계약서 2부, 채용신체검사서(흉부 X-ray 포함), 통장 사본, 신분증 사본, 청렴 서약서, 잠복결핵감염검진확인서(신규 강사는 1개월 이내, 기존 검진확인서 제출 가능), 교육의 중립성 준수 서약서. 재계약 시에도 성범죄·아동학대관련범죄 전력 조회를 매번 실시합니다.' });
    m.push({ t: 'h2', text: '6. 기타사항' });
    m.push({ t: 'p', text: '○ 탈락한 응시자의 응시원서는 최종합격자 발표 후 14일 내 반환을 원하는 경우 반환받을 수 있으며, 그 이후에는 「개인정보 보호법」에 따라 파기합니다.' });
    m.push({ t: 'p', text: '○ 제출된 서류 및 기재 사항이 허위로 드러날 경우 선정 및 계약을 무효로 합니다.' });
    m.push({ t: 'p', text: '○ 1차 서류 전형 실시 후 적격자가 없는 경우 재공고할 수 있습니다.' });
    m.push({ t: 'p', text: '○ 기타 공고되지 않은 사항은 본교의 결정에 의합니다. 담당 업무 소홀 시 불이익이 발생할 수 있습니다.' });
    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: fmtK(c.signDate) || '2026. 12. 24.' });
    m.push({ t: 'center', text: c.org + ' ' + c.headTitle + ' (직인)' });
    m.push({ t: 'small', text: '본 공고문은 만천초등학교 「2027학년도 돌봄·방과후 운영 계획」·「2027학년도 돌봄·방과후 개인 위탁 외부 강사 채용 계획」을 바탕으로 입력값을 채운 초안입니다. 실제 게시 전 최신 계획과 결재를 확인하세요.' });
    return m;
  }

  function buildNeulbomEval(n, c) {
    c = c || neulbomCalc(n);
    var NB = (window.GWHiringData && window.GWHiringData.NEULBOM) || {};
    var m = [];
    m.push({ t: 'sub', text: c.org + ' · 2027학년도 돌봄·방과후 개인위탁 외부강사 공모' });
    m.push({ t: 'title', text: '1차 서류심사 평가표' });
    m.push({ t: 'p', text: '프로그램 운영 제안서 평가표(위원용) · 프로그램명: ' + (c.program || ' ') });
    m.push({
      t: 'table', widths: [20, 60, 10, 10], rowLabel: true, rows: [
        ['접수번호', ' ', '성  명', ' ']
      ]
    });
    m.push({
      t: 'table', head: ['평가 항목', '배점 기준', '배점', '점수'], widths: [20, 58, 11, 11],
      rows: (NB.evalDoc || []).map(function (r) { return [r[0], r[1], r[2], ' ']; }).concat([['합 계', '', '100', ' ']])
    });
    m.push({ t: 'center', text: fmtK(c.signDate) || '20   .   .   .' });
    m.push({ t: 'center', text: '평가위원 성명:                     (인)' });

    m.push({ t: 'h2', text: '2차 면접 심사 평가표' });
    m.push({ t: 'p', text: '프로그램 운영 능력 평가표(위원용) · 평가분야: 면접 및 시연 평가 · 프로그램명: ' + (c.program || ' ') });
    m.push({
      t: 'table', widths: [20, 60, 10, 10], rowLabel: true, rows: [['접수번호', ' ', '성  명', ' ']]
    });
    m.push({
      t: 'table', head: ['평가 항목', '배점 기준', '배점', '점수'], widths: [20, 58, 11, 11],
      rows: (NB.evalInterview || []).map(function (r) { return [r[0], r[1], r[2], ' ']; }).concat([['합 계', '', '100', ' ']])
    });
    m.push({ t: 'center', text: fmtK(c.signDate) || '20   .   .   .' });
    m.push({ t: 'center', text: '평가위원 성명:                     (인)' });
    m.push({ t: 'small', text: '서류심사(50%) + 면접심사(50%) 합산 총 60점 미만은 과락으로 불합격 처리하며, 동점 시 면접 점수가 높은 자를 선발합니다(2027학년도 돌봄·방과후 운영 계획 Ⅵ.3).' });

    m.push({ t: 'h2', text: '청렴서약서 (평가위원용 · 서식 5)' });
    m.push({ t: 'p', text: '본인은 ' + c.org + '의 개인위탁 외부강사 선정을 위한 심사 평가를 실시함에 있어 「부패 없는 투명한 사회」 구현 등을 위하여 다음 사항을 준수할 것을 서약합니다.' });
    m.push({ t: 'p', text: '1. 객관적이고 공정한 평가를 위하여 늘봄학교 개인위탁강사의 배우자, 형제자매, 직계존속, 직계비속이 아님을 확인합니다.' });
    m.push({ t: 'p', text: '2. 심사 평가와 관련하여 개인위탁강사로부터 어떠한 경우에도 금품·향응·편의 등(친인척 등에 대한 부정한 취업 제공 포함)을 수수하거나 제공받지 않으며, 이러한 상황이 발생하면 사업부서에 통보하여 공정한 평가가 이루어지도록 하겠습니다.' });
    m.push({ t: 'p', text: '3. 업무상 취득한 비밀을 준수하고 보안관계 규정 및 지침을 성실히 수행하겠습니다.' });
    m.push({ t: 'p', text: '4. 평가와 관련하여 알게 된 업무상 비밀을 타인에게 누설하지 않으며, 업무상 취득한 비밀을 누설할 때에는 관계법규에 따라 처벌을 받는 것에 이의를 제기하지 않겠습니다.' });
    m.push({ t: 'right', text: fmtK(c.signDate) || '2027년   1월    일' });
    m.push({ t: 'right', text: '서약자 성명:                     (인)' });
    m.push({ t: 'center', text: c.org + ' ' + c.headTitle + ' 귀하' });
    return m;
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

  /* 여러 시트로 된 .xlsx 생성 — sheets: [{ name, aoa, cols? }] */
  function buildXlsxSheetsU8(sheets) {
    if (!window.XLSX) return null;
    var wb = XLSX.utils.book_new();
    (sheets || []).forEach(function (sh) {
      var ws = XLSX.utils.aoa_to_sheet(sh.aoa || []);
      var widths = sh.cols || (function () {
        var w = [];
        (sh.aoa || []).forEach(function (r) {
          (r || []).forEach(function (c, i) {
            var len = String(c == null ? '' : c).replace(/[^\x00-\xff]/g, '가').length;
            w[i] = Math.max(w[i] || 8, Math.min(60, len + 2));
          });
        });
        return w;
      })();
      if (widths && widths.length) ws['!cols'] = widths.map(function (x) { return { wch: x }; });
      XLSX.utils.book_append_sheet(wb, ws, sh.name);
    });
    var arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Uint8Array(arr);
  }

  /* ============================ 탭3: 엑셀 일괄 등록 · 전체 서류 출력 ============================ */
  var NB_BATCH_COLUMNS = [
    '유형(개인/업체)', '프로그램명', '대상학년', '운영장소', '지도요일', '지도시간',
    '계약시작일', '계약종료일', '총회차/시수', '정원(명)', '단가유형(시간당/1인당/월정액)', '강사료단가',
    '수용비', '재료비(별도)', '강사명/업체명', '생년월일', '주소', '연락처',
    '이메일(선택)', '은행명(선택)', '계좌번호(선택)', '비고(선택)'
  ];
  var NB_BATCH_EXAMPLE1 = ['개인', '피클볼', '3~6학년', '체육관', '매주 화·목', '14:00~15:30', '2027-03-03', '2028-02-15', '20회/30시간', 15, '시간당', 40000, 900, 0, '홍길동', '1990-01-01', '강원특별자치도 춘천시 동면 만천로 100', '010-0000-0000', 'hong@example.com', '농협', '000-0000-0000', '※ 예시 행 — 실제 명단으로 바꾸세요'];
  var NB_BATCH_EXAMPLE2 = ['업체', '전통놀이', '1~2학년', '강당', '매주 수', '13:00~14:30', '2027-03-03', '2028-02-15', '24회/36시간', 18, '시간당', 40000, 900, 2000, '(주)늘봄교육', '', '강원특별자치도 춘천시 중앙로 10', '033-000-0000', '', '기업은행', '000-000000-00-000', '※ 예시 행 — 대표자 김늘봄 / 사업자등록번호 000-00-00000']; 

  function nbBatchGuideAoa() {
    var g = [
      ['강원특별자치도교육청 채용 통합 길잡이 — 2027 돌봄·방과후(늘봄) 외부강사 엑셀 일괄 등록 양식'],
      ['※ 「입력양식」 시트의 2~3행은 작성 예시입니다. 예시 행은 지우고 실제 명단을 입력하세요(예시의 이름·연락처·계좌는 모두 가상의 값입니다).'],
      ['※ 주민등록번호는 적지 마세요 — 계약서·서약서 서명 시 자필로 기재합니다.'],
      ['※ 이 파일은 브라우저 안에서만 읽으며 서버·localStorage에 저장하지 않습니다. 새로고침하면 목록이 사라지므로 바로 서류로 출력·저장하세요.'],
      ['※ 계약서의 학교명·학교 주소·학교 전화·기관장 직위는 화면 1단계 공통 학교정보(자동 저장)를 그대로 사용합니다.'],
      ['※ 업체(기관) 행의 대표자·사업자등록번호는 업로드 후 표에서 해당 행을 클릭해 2단계 입력 폼에 추가로 입력할 수 있습니다.'],
      [],
      ['열 이름', '입력 방법', '예시', '주의사항'],
      ['유형(개인/업체)', '개인 위탁강사는 개인, 업체(기관) 위수탁은 업체', '개인', '비우면 개인으로 처리'],
      ['프로그램명', '프로그램 이름', '피클볼', '계약서·문서 제목에 표시'],
      ['대상학년', '대상 학년', '3~6학년', '계약서에 표시'],
      ['운영장소', '운영 장소', '체육관', '계약서에 표시'],
      ['지도요일', '지도 요일', '매주 화·목', '계약서에 표시'],
      ['지도시간', '지도 시간', '14:00~15:30', '계약서에 표시'],
      ['계약시작일', 'YYYY-MM-DD (또는 2027.3.3)', '2027-03-03', '비우면 2027-03-03'],
      ['계약종료일', 'YYYY-MM-DD (또는 2028.2.15)', '2028-02-15', '비우면 2028-02-15'],
      ['총회차/시수', '회차/총시수 순으로 슬래시(/) 구분 — 예: 20회/30시간', '20회/30시간', '숫자 하나만 적으면 회차·시수에 같은 값을 사용'],
      ['정원(명)', '수강 인원(정원) 숫자', '15', '8명 미만 폐강 기준, 20명 초과 불가 · 1인당 단가 방식의 강사료 계산에 사용'],
      ['단가유형(시간당/1인당/월정액)', '시간당 · 1인당 · 월정액 중 하나', '시간당', '비우면 시간당'],
      ['강사료단가', '숫자만 (원 단위, 쉼표 가능)', '40000', '시간당 강사료 최대 40,000원'],
      ['수용비', '수강 학생 1인당 수용비(원)', '900', '비우면 900원'],
      ['재료비(별도)', '재료비(별도, 원) — 요약표에 참고 표시', '0', '수강생 별도 부담'],
      ['강사명/업체명', '개인은 성명, 업체는 업체명', '홍길동', '업체 대표자·사업자등록번호는 업로드 후 행을 클릭해 입력 폼에 추가 입력'],
      ['생년월일', 'YYYY-MM-DD', '1990-01-01', '업체는 비워도 됨'],
      ['주소', '주소', '강원특별자치도 춘천시 동면 만천로 100', '업체는 업체 주소'],
      ['연락처', '전화번호', '010-0000-0000', '업체는 대표 전화'],
      ['이메일(선택)', '이메일', 'hong@example.com', '참고 정보로만 사용'],
      ['은행명(선택)', '은행명', '농협', '계약서 강사료 지급계좌에 표시'],
      ['계좌번호(선택)', '계좌번호', '000-0000-0000', '계약서 강사료 지급계좌에 표시'],
      ['비고(선택)', '특약사항·비고', '방학 중 운영 없음', '계약서 특약사항에 반영']
    ];
    return g;
  }

  function buildNeulbomBatchTemplateXlsxU8() {
    var cols = [];
    NB_BATCH_COLUMNS.forEach(function (h) {
      var w = String(h).replace(/[^\x00-\xff]/g, '가').length + 4;
      cols.push(Math.max(12, Math.min(30, w)));
    });
    return buildXlsxSheetsU8([
      { name: '입력양식', aoa: [NB_BATCH_COLUMNS, NB_BATCH_EXAMPLE1, NB_BATCH_EXAMPLE2], cols: cols },
      { name: '작성안내', aoa: nbBatchGuideAoa(), cols: [28, 48, 32, 44] }
    ]);
  }

  function nbPad2(n) { return (n < 10 ? '0' : '') + n; }
  function nbCleanText(v) {
    if (v == null) return '';
    if (v instanceof Date) return nbDateISO(v);
    return String(v).replace(/\u00a0/g, ' ').trim();
  }
  function nbDateISO(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date) {
      if (isNaN(v.getTime())) return '';
      return v.getFullYear() + '-' + nbPad2(v.getMonth() + 1) + '-' + nbPad2(v.getDate());
    }
    if (typeof v === 'number' && isFinite(v)) {
      try {
        var dc = window.XLSX && XLSX.SSF && XLSX.SSF.parse_date_code ? XLSX.SSF.parse_date_code(v) : null;
        if (dc && dc.y) return dc.y + '-' + nbPad2(dc.m) + '-' + nbPad2(dc.d);
      } catch (e) { /* ignore */ }
      return '';
    }
    var s = String(v).trim();
    if (!s) return '';
    var m = s.match(/^(\d{4})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/);
    if (m) return m[1] + '-' + nbPad2(+m[2]) + '-' + nbPad2(+m[3]);
    m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    return s;
  }
  function nbNum(v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function nbKindOf(v) {
    var s = String(v == null ? '' : v).trim().toLowerCase();
    if (s.indexOf('업체') >= 0 || s.indexOf('기관') >= 0 || s.indexOf('company') >= 0 || s === '법인') return 'company';
    return 'personal';
  }
  function nbPayModeOf(v) {
    var s = String(v == null ? '' : v).trim().toLowerCase();
    if (s.indexOf('1인') >= 0 || s.indexOf('인당') >= 0 || s.indexOf('student') >= 0) return 'student';
    if (s.indexOf('월') >= 0 || s.indexOf('month') >= 0) return 'month';
    return 'hour';
  }
  function nbSessHoursOf(v) {
    if (v == null || v === '') return { sessions: 0, hours: 0 };
    if (typeof v === 'number' && isFinite(v)) return { sessions: v, hours: v };
    var nums = (String(v).match(/\d+(?:\.\d+)?/g) || []).map(Number);
    if (!nums.length) return { sessions: 0, hours: 0 };
    if (nums.length === 1) return { sessions: nums[0], hours: nums[0] };
    return { sessions: nums[0], hours: nums[1] };
  }
  function nbHeaderKey(h) {
    var t = String(h == null ? '' : h).replace(/\s+/g, '').toLowerCase();
    if (!t) return null;
    if (t.indexOf('단가유형') >= 0) return 'payMode';
    if (t.indexOf('유형') >= 0) return 'kind';
    if (t.indexOf('프로그램') >= 0) return 'program';
    if (t.indexOf('대상학년') >= 0) return 'grade';
    if (t.indexOf('운영장소') >= 0) return 'place';
    if (t.indexOf('지도요일') >= 0) return 'days';
    if (t.indexOf('지도시간') >= 0) return 'time';
    if (t.indexOf('계약시작') >= 0) return 'start';
    if (t.indexOf('계약종료') >= 0) return 'end';
    if (t.indexOf('총회차') >= 0 || t.indexOf('회차') >= 0 || t.indexOf('시수') >= 0) return 'sessHours';
    if (t.indexOf('정원') >= 0) return 'students';
    if (t.indexOf('강사료단가') >= 0 || t.indexOf('단가') >= 0) return 'rate';
    if (t.indexOf('수용비') >= 0) return 'fee';
    if (t.indexOf('재료비') >= 0) return 'material';
    if (t.indexOf('강사명') >= 0 || t.indexOf('업체명') >= 0) return 'name';
    if (t.indexOf('생년월일') >= 0) return 'birth';
    if (t.indexOf('주소') >= 0) return 'addr';
    if (t.indexOf('연락처') >= 0 || t.indexOf('전화') >= 0) return 'phone';
    if (t.indexOf('이메일') >= 0 || t.indexOf('메일') >= 0) return 'email';
    if (t.indexOf('은행') >= 0) return 'bank';
    if (t.indexOf('계좌') >= 0) return 'account';
    if (t.indexOf('비고') >= 0) return 'note';
    return null;
  }

  /* 업로드한 엑셀(.xlsx/.xls/.csv)을 읽어 강사 행 배열로 돌려준다. (브라우저 메모리에서만 처리) */
  function parseNeulbomBatchWorkbook(u8) {
    if (!window.XLSX) throw new Error('엑셀 라이브러리를 불러오지 못했습니다.');
    var wb = XLSX.read(u8, { type: 'array', cellDates: true });
    if (!wb || !wb.SheetNames || !wb.SheetNames.length) throw new Error('시트를 찾을 수 없습니다.');
    var sheetName = wb.SheetNames.indexOf('입력양식') >= 0 ? '입력양식' : wb.SheetNames[0];
    var ws = wb.Sheets[sheetName];
    var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    var headerRow = -1, colMap = null;
    for (var r = 0; r < Math.min(aoa.length, 8); r++) {
      var map = {}, cnt = 0;
      (aoa[r] || []).forEach(function (cell, ci) {
        var k = nbHeaderKey(cell);
        if (k && map[k] == null) { map[k] = ci; cnt++; }
      });
      if ((map.name != null) && (map.program != null || map.kind != null) && cnt >= 4) { headerRow = r; colMap = map; break; }
    }
    if (headerRow < 0 || !colMap) throw new Error('머리글을 찾지 못했습니다. ① 입력용 엑셀 양식을 받아 그대로 작성했는지 확인하세요.');
    var rows = [];
    for (var ri = headerRow + 1; ri < aoa.length; ri++) {
      var ra = aoa[ri] || [];
      function g(k) { var ci = colMap[k]; return ci == null ? '' : ra[ci]; }
      var kind = nbKindOf(g('kind'));
      var program = nbCleanText(g('program'));
      var name = nbCleanText(g('name'));
      var grade = nbCleanText(g('grade'));
      if (!program && !name && !grade) continue;
      if (!name) continue;
      var sh = nbSessHoursOf(g('sessHours'));
      rows.push({
        excelRow: ri + 1,
        kind: kind,
        program: program,
        grade: grade,
        place: nbCleanText(g('place')),
        days: nbCleanText(g('days')),
        time: nbCleanText(g('time')),
        start: nbDateISO(g('start')),
        end: nbDateISO(g('end')),
        sessions: sh.sessions,
        hours: sh.hours,
        payMode: nbPayModeOf(g('payMode')),
        rate: nbNum(g('rate')),
        students: nbNum(g('students')),
        fee: nbNum(g('fee')),
        material: nbNum(g('material')),
        name: name,
        birth: nbDateISO(g('birth')),
        addr: nbCleanText(g('addr')),
        phone: nbCleanText(g('phone')),
        email: nbCleanText(g('email')),
        bank: nbCleanText(g('bank')),
        account: nbCleanText(g('account')),
        note: nbCleanText(g('note'))
      });
    }
    return { sheetName: sheetName, headerRow: headerRow + 1, headers: aoa[headerRow] || [], rows: rows };
  }

  /* 일괄 요약표(.xlsx) — items: [{ n: 입력객체, c: neulbomCalc 결과 }], meta: { org, date } */
  function buildNeulbomBatchSummaryXlsxU8(items, meta) {
    items = items || []; meta = meta || {};
    var aoa = [];
    aoa.push(['강원특별자치도교육청 채용 통합 길잡이 — 2027 돌봄·방과후(늘봄) 외부강사 일괄 요약표']);
    aoa.push([(meta.org || '') + (meta.date ? ' · 작성일 ' + meta.date : '') + ' · 선택 ' + items.length + '명']);
    aoa.push([]);
    var head = ['연번', '구분', '프로그램명', '대상학년', '강사명/업체명', '계약시작일', '계약종료일', '총회차(회)', '총시수(시간)', '단가유형', '강사료단가(원)', '정원(명)', '예상 총액(원)', '소득세(3%)', '지방소득세(10%)', '원천징수 합계(원)', '실지급액(원)', '수용비(원)', '재료비(별도·원)', '비고'];
    aoa.push(head);
    var sum = { sessions: 0, hours: 0, students: 0, gross: 0, incomeTax: 0, localTax: 0, totalTax: 0, net: 0, material: 0 };
    items.forEach(function (it, i) {
      var n = it.n || {}, c = it.c || {};
      var name = c.isPersonal ? c.tName : c.cName;
      aoa.push([
        i + 1, c.isPersonal ? '개인' : '업체', n.program || '', n.grade || '', name || '',
        n.start || '', n.end || '', Number(c.sessions) || 0, Number(c.hours) || 0, c.payModeLabel || '',
        Number(c.rate) || 0, Number(c.students) || 0, Number(c.gross) || 0, Number(c.incomeTax) || 0,
        Number(c.localTax) || 0, Number(c.totalTax) || 0, Number(c.net) || 0, Number(c.feePerStudent) || 0,
        nbNum(n.material), n.special || ''
      ]);
      sum.sessions += Number(c.sessions) || 0; sum.hours += Number(c.hours) || 0; sum.students += Number(c.students) || 0;
      sum.gross += Number(c.gross) || 0; sum.incomeTax += Number(c.incomeTax) || 0; sum.localTax += Number(c.localTax) || 0;
      sum.totalTax += Number(c.totalTax) || 0; sum.net += Number(c.net) || 0; sum.material += nbNum(n.material);
    });
    aoa.push(['합계', '총 ' + items.length + '명', '', '', '', '', '', sum.sessions, sum.hours, '', '', sum.students,
      sum.gross, sum.incomeTax, sum.localTax, sum.totalTax, sum.net, '', sum.material, '']);
    aoa.push([]);
    aoa.push(['※ 원천징수 3.3% = 소득세 3% + 지방소득세(소득세의 10%), 각 10원 미만 절사 — 개인 위탁강사(사업소득) 기준입니다.']);
    aoa.push(['※ 업체(기관) 위수탁은 부가가치세 별도(세금계산서 발행) 대상으로, 개인강사 3.3% 원천징수 및 특수고용 고용·산재보험 공제 대상이 아닙니다(원천징수 0).']);
    aoa.push(['※ 주민등록번호는 수집하지 않으며 서명 시 자필로 기재합니다. 이 파일은 브라우저에서 생성된 참고용 초안입니다.']);
    var cols = [6, 8, 16, 12, 16, 12, 12, 10, 12, 14, 13, 9, 14, 13, 14, 14, 14, 10, 14, 24];
    return buildXlsxSheetsU8([{ name: '일괄요약', aoa: aoa, cols: cols }]);
  }

  /* ============================ 탭4: 일반직 지방공무원 대체인력 ============================ */
  function subNum(v) {
    var n = Number(String(v == null ? '' : v).replace(/[,\s원]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function subMinutes(t) { var m = String(t || '').match(/^(\d{1,2}):(\d{2})/); return m ? (+m[1] * 60 + +m[2]) : 0; }
  function subHm(t) {
    var m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
    if (!m) return String(t || '');
    return pad2(+m[1]) + '시 ' + m[2] + '분';
  }
  function subWorkDayFlags(txt) {
    var order = ['일', '월', '화', '수', '목', '금', '토'];
    var flags = [false, false, false, false, false, false, false];
    var t = String(txt || '');
    var m = t.match(/([월화수목금토일])\s*요일?\s*[~∼\-–]\s*([월화수목금토일])\s*요일?/);
    if (m) {
      var a = order.indexOf(m[1]), b = order.indexOf(m[2]);
      var n = b >= a ? (b - a + 1) : (7 - a + b + 1);
      for (var i = 0; i < n; i++) flags[(a + i) % 7] = true;
      return flags;
    }
    var cnt = 0;
    for (var k = 0; k < 7; k++) if (t.indexOf(order[k]) >= 0) { flags[k] = true; cnt++; }
    if (!cnt) { flags[1] = flags[2] = flags[3] = flags[4] = flags[5] = true; }
    return flags;
  }
  function subCountWorkDays(start, end, flags, skipHolidays) {
    if (!start || !end) return 0;
    var n = 0, d = start, guard = 0;
    while (d && d <= end && guard < 3700) {
      var wd = weekday(d);
      if (flags[wd] && !(skipHolidays && isHoliday(d))) n++;
      d = addDays(d, 1); guard++;
    }
    return n;
  }
  function subSeriesShort(s) {
    if (s.jobSeries === '기타') return safe(s.seriesCustom, '기타');
    return safe(s.jobSeries, '교육행정');
  }
  function subSeriesLabel(s) {
    var SUB = window.GWHiringData.SUBSTITUTE;
    if (s.jobSeries === '기타') return safe(s.seriesCustom, '기타');
    var found = '';
    (SUB.jobSeries || []).forEach(function (x) { if (x.key === s.jobSeries) found = x.label; });
    return found || safe(s.jobSeries, '교육행정(일반행정)');
  }
  function subCareerPts(months) {
    var SUB = window.GWHiringData.SUBSTITUTE;
    var m = subNum(months);
    var t = SUB.careerTable || [];
    for (var i = 0; i < t.length; i++) if (m >= t[i].min) return t[i].pts;
    return 0;
  }
  function subCareerLabel(months) {
    var SUB = window.GWHiringData.SUBSTITUTE;
    var m = subNum(months);
    var t = SUB.careerTable || [];
    for (var i = 0; i < t.length; i++) if (m >= t[i].min) return t[i].label;
    return '-';
  }
  function subQualGrade(score) {
    var SUB = window.GWHiringData.SUBSTITUTE;
    var v = subNum(score), g = null;
    (SUB.qualGrades || []).forEach(function (x) { if (v >= x.min && v <= x.max) g = x; });
    return g;
  }
  function subAgencyReason(key) {
    var SUB = window.GWHiringData.SUBSTITUTE;
    var found = null;
    (SUB.agency.reasons || []).forEach(function (x) { if (x.key === key) found = x; });
    return found || SUB.agency.reasons[0];
  }
  function subReleaseReasonLabel(key) {
    var map = { return: '복직', expire: '대행기간 만료', fill: '결원보충', hire: '대체인력 채용', etc: '업무대행 필요성 소멸' };
    return map[key] || '복직';
  }

  /* 대체인력 계산(기간·지원대상·전형·임금·수당·휴가·업무대행) */
  function substituteCalc(s) {
    var SUB = window.GWHiringData.SUBSTITUTE, R = SUB.rules, P = SUB.pay, FAIR = window.GWHiringData.FAIR || {};
    var start = s.start || '', end = s.end || '';
    var hasPeriod = !!(start && end && diffDays(start, end) >= 0);
    var totalDays = hasPeriod ? diffDays(start, end) + 1 : 0;
    var isCook = s.jobSeries === '조리', isDriver = s.jobSeries === '운전';
    /* 종료일 포함 달력상 개월 — 2027-01-01~06-30 → 정확히 6개월(6~9개월 구간) */
    var cp = hasPeriod ? calendarPeriod(start, end) : null;
    var months = cp ? cp.months : 0;
    var monthsRem = cp ? cp.remainderDays : 0;
    var monthsRaw = hasPeriod ? calendarMonthsExact(start, end) : 0;
    var bucket = -1;
    if (hasPeriod) {
      if (months < 1) bucket = 0;
      else if (months < 3) bucket = 1;
      else if (months < 6) bucket = 2;
      else if (months < 9) bucket = 3;
      else if (months < 12) bucket = 4;
      else bucket = 5;
    }
    var flags = subWorkDayFlags(s.workDays);
    var workDaysPerWeek = flags.filter(function (x) { return x; }).length || 5;
    var breakMin = (subMinutes(s.breakEnd) > subMinutes(s.breakStart)) ? (subMinutes(s.breakEnd) - subMinutes(s.breakStart)) : 0;
    var workMinPerDay = Math.max(0, subMinutes(s.workEnd) - subMinutes(s.workStart) - breakMin);
    var dailyHours = Math.round(workMinPerDay / 60 * 10) / 10;
    var weeklyHours = Math.round(dailyHours * workDaysPerWeek * 10) / 10;

    var res = {
      sub: SUB, start: start, end: end, hasPeriod: hasPeriod, totalDays: totalDays,
      months: months, monthsRemainder: monthsRem, monthsRaw: monthsRaw, bucket: bucket, isCook: isCook, isDriver: isDriver,
      seriesShort: subSeriesShort(s), seriesLabel: subSeriesLabel(s),
      flags: flags, workDaysPerWeek: workDaysPerWeek, dailyHours: dailyHours, weeklyHours: weeklyHours,
      openRecruitRequired: hasPeriod ? (months >= 3) : null
    };

    /* 지원 대상 */
    var gapRequired = (isCook || isDriver) ? R.gapMinDaysCookDriver : R.gapMinDays;
    var gapDays = (s.gapDays !== '' && s.gapDays != null) ? subNum(s.gapDays) : ((s.gapStart && s.gapEnd) ? Math.max(0, (diffDays(s.gapStart, s.gapEnd) || 0) + 1) : 0);
    var reason = s.reason || '휴직';
    res.reason = reason;
    res.gapRequired = gapRequired;
    res.gapDays = gapDays;
    res.gapEnough = gapDays >= gapRequired;
    res.noAllocate = reason === '정원미배치';
    res.exemptAllocated = !!s.exemptAllocated;
    res.eligibleTarget = res.noAllocate ? true : (!s.exemptAllocated && res.gapEnough);

    /* 계속근로 2년 */
    var prevMonths = subNum(s.prevServiceMonths);
    res.prevServiceMonths = prevMonths;
    res.totalServiceMonths = Math.round((prevMonths + monthsRaw) * 10) / 10;
    res.serviceOver2y = hasPeriod && res.totalServiceMonths > R.maxYears * 12;
    res.exceptReturn = !!s.exceptReturn;
    res.exceptSenior = !!s.exceptSenior;
    res.serviceOk = !res.serviceOver2y || res.exceptReturn || res.exceptSenior;
    res.applicantAge = (s.applicantAge === '' || s.applicantAge == null) ? null : subNum(s.applicantAge);

    /* 전형 배점 */
    res.qualScore = Math.max(0, Math.min(R.docQual, subNum(s.qualScore)));
    res.qualGrade = subQualGrade(res.qualScore);
    res.careerMonths = subNum(s.careerMonths);
    res.careerPts = subCareerPts(s.careerMonths);
    res.careerLabel = subCareerLabel(s.careerMonths);
    res.docTotal = res.qualScore + res.careerPts;
    var iv = {}, ivRaw = {}, ivTotal = 0, ivOver = false;
    (SUB.interviewItems || []).forEach(function (it) {
      var raw = (s.interview && s.interview[it.id] != null && s.interview[it.id] !== '') ? subNum(s.interview[it.id]) : 0;
      ivRaw[it.id] = raw;
      if (raw > it.max || raw < 0) ivOver = true;
      var v = Math.max(0, Math.min(it.max, raw));
      iv[it.id] = v; ivTotal += v;
    });
    res.interview = iv;
    res.interviewRaw = ivRaw;
    res.interviewOver = ivOver;
    res.interviewTotal = ivTotal;
    res.interviewPassLine = R.interview * R.interviewPassRatio;
    res.interviewPass = ivTotal >= res.interviewPassLine;
    res.totalScore = res.docTotal + ivTotal;
    res.scoreDiff = Math.abs(res.docTotal - res.interviewTotal);
    res.scoreDiffOk = res.scoreDiff <= R.gapMax;

    /* 임금 */
    var payMode = (s.payMode === 'monthly' || s.payMode === 'daily') ? s.payMode : ((hasPeriod && bucket === 0) ? 'daily' : 'monthly');
    res.payMode = payMode;
    var dWage = subNum(s.dailyWage);
    var dDaysAuto = subCountWorkDays(start, end, flags, true);
    var dDays = (s.dailyDays !== '' && s.dailyDays != null) ? subNum(s.dailyDays) : dDaysAuto;
    var dHourly = dailyHours > 0 ? dWage / dailyHours : 0;
    var weekAllowEligible = !!s.dailyWeekly && weeklyHours >= 15;
    var weekAllowPerWeek = weekAllowEligible ? Math.floor((weeklyHours / 40) * 8 * dHourly) : 0;
    var dWeeksAuto = Math.floor(totalDays / 7);
    var dWeeks = (s.dailyWeeks !== '' && s.dailyWeeks != null) ? subNum(s.dailyWeeks) : dWeeksAuto;
    res.daily = {
      wage: dWage, days: dDays, daysAuto: dDaysAuto, hourly: Math.floor(dHourly), daysAvailable: dDaysAuto,
      weeklyOn: weekAllowEligible, weeklyEligibleByHours: weeklyHours >= 15,
      weeklyPerWeek: weekAllowPerWeek, weeks: dWeeks, weeksAuto: dWeeksAuto, weeklyTotal: weekAllowPerWeek * dWeeks,
      base: dWage * dDays, total: dWage * dDays + weekAllowPerWeek * dWeeks,
      driver: !!s.dailyDriver
    };

    var base = subNum(s.basePay);
    var serviceYears = subNum(s.serviceYears);
    var effYears = Math.min(Math.max(0, serviceYears), P.serviceMaxYears);
    var servicePay = Math.floor(effYears) * P.servicePerYear;
    var meal = P.mealMonthly;
    var risk = isCook ? P.riskMonthly : 0;
    var spouse = s.famSpouse ? P.familySpouse : 0;
    var dep = Math.max(0, subNum(s.famDep)) * P.familyDep;
    var ch1 = s.famChild1 ? P.child1 : 0;
    var ch2 = s.famChild2 ? P.child2 : 0;
    var ch3 = Math.max(0, subNum(s.famChild3)) * P.child3;
    var family = spouse + dep + ch1 + ch2 + ch3;
    var fixedMonthly = base + servicePay + meal + risk;
    var monthlyTotal = fixedMonthly + family;
    var adequate = P.adequateMonthly2027;
    var adequateBase = base + servicePay + meal;
    var adequateGap = Math.max(0, adequate - adequateBase);
    /* 명절휴가비 자동 추정: 2027년 설날(2.6)·추석(9.15) 지급기준일이 계약기간에 포함되는지 */
    var autoHoliday = 0;
    if (hasPeriod) {
      if (start >= '2027-01-01' && end <= '2027-12-31') {
        if ('2027-02-06' >= start && '2027-02-06' <= end) autoHoliday++;
        if ('2027-09-15' >= start && '2027-09-15' <= end) autoHoliday++;
      } else {
        autoHoliday = months >= 12 ? 2 : (months >= 6 ? 1 : 0);
      }
    }
    var holidayCount = (s.holidayCount === '0' || s.holidayCount === '1' || s.holidayCount === '2') ? Number(s.holidayCount) : autoHoliday;
    var holidayBonus = holidayCount * P.holidayOnce;
    var ordinaryMonthly = base + servicePay + meal;
    /* 적정임금 보전액은 통상임금에 포함 — 시간외근무 수당은 ‘적정임금 반영 시급’과 ‘실제 통상시급’ 중 큰 값으로 계산 */
    var monthlyHoursForWorking = weeklyHours > 0 ? Math.max(1, Math.floor(weeklyHours * R.monthlyHours / 40)) : R.monthlyHours;
    var hourlyOrdinary = ordinaryMonthly > 0 ? Math.floor(ordinaryMonthly / monthlyHoursForWorking) : 0;
    var ordinaryWithGap = ordinaryMonthly + adequateGap;
    var hourlyOrdinaryAdj = ordinaryWithGap > 0 ? Math.floor(ordinaryWithGap / monthlyHoursForWorking) : 0;
    var hourlyForOt = Math.max(hourlyOrdinaryAdj, P.adequateHourly2027 || 12626);
    var otH = subNum(s.otHours), nightH = subNum(s.nightHours);
    var holH = Math.min(8, subNum(s.holHours)), holOtH = subNum(s.holOtHours), unusedDays = subNum(s.unusedLeaveDays);
    var otPay = Math.floor(hourlyForOt * 1.5 * otH);
    var nightPay = Math.floor(hourlyForOt * 0.5 * nightH);
    var holPay = Math.floor(hourlyForOt * 1.5 * holH + hourlyForOt * 2.0 * holOtH);
    var unusedPay = Math.floor(hourlyForOt * 8 * unusedDays);
    res.monthly = {
      base: base, serviceYears: serviceYears, servicePay: servicePay, meal: meal, risk: risk,
      spouse: spouse, dep: dep, ch1: ch1, ch2: ch2, ch3: ch3, family: family,
      fixedMonthly: fixedMonthly, monthlyTotal: monthlyTotal,
      adequate: adequate, adequateBase: adequateBase, adequateGap: adequateGap,
      autoHoliday: autoHoliday, holidayCount: holidayCount, holidayBonus: holidayBonus,
      monthlyHoursForWorking: monthlyHoursForWorking, hourlyOrdinaryBase: hourlyOrdinary, hourlyOrdinaryAdj: hourlyOrdinaryAdj,
      hourlyOrdinary: hourlyForOt, otH: otH, nightH: nightH, holH: holH, holOtH: holOtH, unusedDays: unusedDays,
      otPay: otPay, nightPay: nightPay, holPay: holPay, unusedPay: unusedPay,
      extrasTotal: otPay + nightPay + holPay + unusedPay
    };

    /* 공정수당(계약기간 1년 미만, 공정수당 지급표 기준) */
    var allowanceEligible = false, allowanceAmount = 0, allowanceBracket = '', allowanceCalc = '', allowanceReason = '';
    if (!hasPeriod) allowanceReason = '근로계약 기간(시작일·종료일)을 입력하면 공정수당을 계산합니다.';
    else if (months >= 12) allowanceReason = '근로계약 기간이 1년 이상 — 퇴직금 지급 대상(공정수당 미지급).';
    else {
      allowanceEligible = true;
      var table = FAIR.allowanceTable || [];
      var whFactor = weeklyHours / 40;
      if (bucket === 0) {
        var d = parseISO(end);
        var dim = d ? daysInMonth(d.getFullYear(), d.getMonth()) : 30;
        var rawAmt = (FAIR.allowanceBaseUnder1Month || 382000) / dim * totalDays * whFactor;
        allowanceBracket = '1개월 미만(2개월 미만 구간 일할계산)';
        allowanceAmount = Math.floor(rawAmt / 10) * 10;
        allowanceCalc = '(' + comma(FAIR.allowanceBaseUnder1Month || 382000) + '원 ÷ ' + dim + '일 × ' + totalDays + '일)' + (whFactor !== 1 ? ' × (' + weeklyHours + '시간 ÷ 40시간)' : '') + ' = ' + comma(allowanceAmount) + '원(10원 미만 절사)';
      } else {
        var b = null;
        for (var i = 0; i < table.length; i++) { if (months < table[i].max) { b = table[i]; break; } }
        if (!b) b = table[table.length - 1];
        var baseAmt = b.amount;
        allowanceAmount = Math.floor(baseAmt * whFactor);
        allowanceBracket = b.label;
        allowanceCalc = comma(baseAmt) + '원(1주 40시간 기준)' + (whFactor !== 1 ? ' × (' + weeklyHours + '시간 ÷ 40시간)' : '') + ' = ' + comma(allowanceAmount) + '원';
      }
    }
    res.allowanceEligible = allowanceEligible;
    res.allowanceAmount = allowanceAmount;
    res.allowanceBracket = allowanceBracket;
    res.allowanceCalc = allowanceCalc;
    res.allowanceReason = allowanceReason;

    /* 퇴직금 — 계속근로 1년 이상 + 4주 평균 1주 소정근로시간 15시간 이상 */
    var retireYearOk = hasPeriod && (res.totalServiceMonths >= (SUB.retirement.minYears || 1) * 12);
    var retireHoursOk = weeklyHours >= 15;
    var retireEligible = retireYearOk && retireHoursOk;
    var retireYears = retireEligible ? Math.floor(res.totalServiceMonths / 12 * 10) / 10 : 0;
    var dbPerYear = Math.floor(monthlyTotal * 12 / 365 * 30);
    var dcPerYear = Math.floor(monthlyTotal);
    res.retire = {
      eligible: retireEligible, yearOk: retireYearOk, hoursOk: retireHoursOk, weeklyHours: weeklyHours,
      years: retireYears, dbPerYear: dbPerYear, dcPerYear: dcPerYear,
      dbTotal: Math.floor(dbPerYear * (res.totalServiceMonths / 12)), dcTotal: Math.floor(dcPerYear * (res.totalServiceMonths / 12))
    };

    /* 복무·기타유급휴가 */
    res.leave = { bucket: bucket, cols: SUB.leave.colsShort, rows: [] };
    var sickProrated = hasPeriod ? Math.round(SUB.leave.sicknessAnnualDays * monthsRaw / 12 * 10) / 10 : 0;
    res.sickProrated = sickProrated;
    (SUB.leave.rows || []).forEach(function (row) {
      var val = row.values[bucket >= 0 ? bucket : 0];
      if (val === '월할') val = '연 60일 월할(약 ' + sickProrated + '일)';
      if (val === '조례') val = '복무조례 [별표3]';
      res.leave.rows.push({ id: row.id, label: row.label, value: val, note: row.note || '', active: bucket >= 0 });
    });

    /* 업무대행공무원 */
    var ag = SUB.agency;
    var personsRaw = Math.floor(subNum(s.agPersons) || 1);
    var persons = Math.max(1, Math.min(9, personsRaw));
    var agReason = subAgencyReason(s.agReason);
    var agDays = (s.agStart && s.agEnd && diffDays(s.agStart, s.agEnd) >= 0) ? diffDays(s.agStart, s.agEnd) + 1 : 0;
    var agMonths = agDays ? calendarMonths(s.agStart, s.agEnd) : 0;
    var agMonthsExact = agDays ? calendarMonthsExact(s.agStart, s.agEnd) : 0;
    var agProblems = [];
    if (personsRaw > ag.maxPersons) agProblems.push('업무대행공무원은 5인 이내로 지정해야 합니다(현재 ' + personsRaw + '인).');
    if (agReason.maxMonths != null && agDays > 0 && agMonths >= agReason.maxMonths) agProblems.push('「' + agReason.label + '」은 ' + agReason.period + ' 결원만 수당 지급 대상입니다(대행기간 ' + agMonths + '개월).');
    if (agReason.minDays > 0 && agDays > 0 && agDays < agReason.minDays) agProblems.push('「' + agReason.label + '」은 ' + agReason.minDays + '일 이상 연속된 결원만 해당합니다(대행기간 ' + agDays + '일).');
    if (agReason.parental && !agDays) agProblems.push('대행기간(시작일·종료일)을 입력하면 지급 기간을 확인할 수 있습니다.');
    var agSubHired = !!s.agSubHired;
    var agPerPerson = agSubHired ? 0 : Math.floor(ag.monthly / persons);
    res.agency = {
      persons: persons, personsRaw: personsRaw, reason: agReason, days: agDays, months: agMonths, monthsExact: Math.round(agMonthsExact * 10) / 10,
      subHired: agSubHired, monthly: ag.monthly, perPerson: agPerPerson,
      eligible: !agSubHired && agProblems.length === 0, problems: agProblems,
      bad: s.agStart && s.agEnd && diffDays(s.agStart, s.agEnd) < 0
    };

    res.payModeLabel = payMode === 'daily' ? '일급제' : '월급제';
    return res;
  }

  function subDutyLines(text) {
    var lines = String(text == null ? '' : text).split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (!lines.length) return '◦ 업무내용';
    return lines.map(function (x) { return '◦ ' + x.replace(/^[◦\-·]\s*/, ''); }).join('\n');
  }
  function subAgents(s) {
    var arr = (s.agents && s.agents.length) ? s.agents : [];
    var n = Math.max(1, Math.min(9, Math.floor(subNum(s.agPersons) || 1)));
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = arr[i] || {};
      out.push({
        pos: safe(a.pos, ''), name: safe(a.name, ''), start: a.start || s.agStart || '', end: a.end || s.agEnd || '', duty: safe(a.duty, '')
      });
    }
    return out;
  }

  /* [예시문1] 공고문 */
  function buildSubNotice(s) {
    var c = substituteCalc(s);
    var SUB = c.sub;
    var org = safe(s.org, '○○기관(학교)'), headTitle = safe(s.headTitle, '학교장');
    var noticeNo = safe(String(s.noticeNo || '').replace(/제|호/g, '').trim(), '2027-01');
    var cnt = Math.max(1, subNum(s.count) || 1);
    var phone = safe(s.orgPhone, '033-000-0000');
    var email = safe(s.email, '');
    var seriesShort = c.seriesShort;
    var m = [];
    m.push({ t: 'sub', text: '【' + org + ' 공고 제' + noticeNo + '호】' });
    m.push({ t: 'title', text: org + ' 지방공무원 대체인력 채용공고' });
    m.push({ t: 'p', text: org + '에서 근무할 지방공무원 대체인력을 아래와 같이 채용공고 합니다.' });
    m.push({ t: 'center', text: fmtK(s.noticeDate || s.start || '') });
    m.push({ t: 'center', text: org + ' ' + headTitle });

    m.push({ t: 'h2', text: 'Ⅰ. 채용인원 및 담당업무' });
    m.push({
      t: 'table', head: ['채용분야', '채용인원', '채용기간', '담당업무'], widths: [22, 10, 26, 42],
      rows: [['지방공무원\n대체인력\n(' + seriesShort + ')', cnt + '명', fmtK(c.start) + '\n~ ' + fmtK(c.end), subDutyLines(s.duties)]]
    });

    m.push({ t: 'h2', text: 'Ⅱ. 근무조건' });
    m.push({ t: 'p', text: '1. 근무기간: ' + fmtK(c.start) + ' ~ ' + fmtK(c.end) + ' <주 ' + c.workDaysPerWeek + '일(' + comma(c.weeklyHours) + '시간) 근무>' });
    m.push({ t: 'p', text: '   ※ 채용일정에 따라 변경될 수 있으며, 계약기간 내 지방공무원 복귀(충원)시 자동 계약 종료' });
    m.push({ t: 'p', text: '2. 근무시간: ' + subHm(s.workStart) + ' ~ ' + subHm(s.workEnd) + ' (휴게시간: ' + subHm(s.breakStart) + ' ~ ' + subHm(s.breakEnd) + '), 근무일: ' + safe(s.workDays, '월요일 ~ 금요일') });
    m.push({ t: 'p', text: '3. 근무장소(부서): ' + safe(s.workplace || s.dept, org + ' (' + seriesShort + ')') });
    m.push({ t: 'p', text: '4. 휴게 및 휴일: 「근로기준법」 제54조(휴게), 같은 법 제55조(휴일), 근로계약서 상 명시된 휴게 및 휴일을 따름' });
    var payLine;
    if (c.payMode === 'daily') {
      payLine = '5. 보수: 일급제(일용 대체인력 단가 ' + comma(c.daily.wage) + '원' + (c.daily.weeklyOn ? ', 주휴수당 지급' : '') + ')';
    } else {
      payLine = '5. 보수: 월급제(기본급 ' + comma(c.monthly.base) + '원, 정액급식비 ' + comma(c.monthly.meal) + '원, ' +
        (c.monthly.servicePay > 0 ? '근속수당 ' + comma(c.monthly.servicePay) + '원' : '근속수당<요건 충족 시 지급>') +
        (c.monthly.risk > 0 ? ', 위험수당 ' + comma(c.monthly.risk) + '원' : '') +
        ', 가족수당<요건 충족 시 지급>, ○○수당<요건 충족 시 지급>)';
    }
    m.push({ t: 'p', text: payLine });
    m.push({ t: 'p', text: '   ※ 4대보험 가입(본인부담금은 보수에서 공제)' });
    m.push({ t: 'p', text: '   ※ 공정수당 및 적정임금 요건 충족 시 지급' });
    if (c.payMode === 'monthly' && c.monthly.adequateGap > 0) {
      m.push({ t: 'p', text: '   ※ 2027년 적정임금(월 ' + comma(c.monthly.adequate) + '원)보다 위 월 임금이 미달하는 경우 추가 보전액을 적용받음(예상 보전액 ' + comma(c.monthly.adequateGap) + '원)' });
    }
    if (c.payMode === 'monthly') m.push({ t: 'p', text: '   ※ 임금 지급일: 매월 말일' });

    m.push({ t: 'h2', text: 'Ⅲ. 채용기준 및 방법' });
    m.push({ t: 'p', text: '1. 응시자격' });
    m.push({ t: 'p', text: '  가. 응시연령: 만18세 이상(' + fmtK(s.noticeDate || s.start) + ' 기준)' });
    m.push({ t: 'p', text: '  나. 응시자격' });
    m.push({ t: 'p', text: '   - 「아동·청소년의 성보호에 관한 법률」 제56조에 따라 취업이 제한되는 성범죄자가 아닌 사람' });
    m.push({ t: 'p', text: '      · 「아동·청소년의 성보호에 관한 법률」 제56조 해당기관에 한함(확인 후 공고시 삭제)' });
    m.push({ t: 'p', text: '   - 「아동복지법」 제29조의3에 따라 취업이 제한되는 아동학대 관련 범죄전력자가 아닌 사람' });
    m.push({ t: 'p', text: '      · 「아동복지법」 제29조의3 해당기관에 한함(확인 후 공고시 삭제)' });
    m.push({ t: 'p', text: '   - 「부패방지 및 권익위원회의 설치와 운영에 관한 법률」 제82조에 따라 취업이 제한되는 비위면직자가 아닌 사람' });
    m.push({ t: 'p', text: '   - 「장애인복지법」 제59조의3에 따라 취업이 제한되지 않은 사람' });
    m.push({ t: 'p', text: '      · 「장애인등에 대한 특수교육법」 제2조10호에 따른 특수학교(급) 및 같은 법 제11조에 따른 특수교육지원센터에 한함(확인 후 공고시 삭제)' });
    m.push({ t: 'p', text: '2. 우대조건: ' + safe(s.pref, '해당 없음(기관 실정에 따라 자격증 소지자, 기관(학교) 근무 경력자 등 우대사항 명시)') });
    m.push({ t: 'p', text: '3. 채용방법' });
    m.push({ t: 'p', text: '  가. 1차(서류심사): 직무수행에 관련되는 서류를 서면으로 심사' });
    m.push({ t: 'p', text: '  나. 2차(면접심사): 1차(서류심사) 합격자에 대하여 면접을 실시하여 최종 합격자 선발' });
    m.push({ t: 'p', text: '  ※ ' + (c.openRecruitRequired ? '채용기간이 3개월 이상으로 공개경쟁채용이 필수입니다.' : '채용기간이 3개월 미만(또는 긴급한 사업 수행)으로 공고를 생략할 수 있으나, 공개경쟁채용 원칙에 따라 공고합니다.') });

    m.push({ t: 'h2', text: 'Ⅳ. 채용일정' });
    m.push({
      t: 'table', head: ['구분', '일정', '비고'], widths: [30, 42, 28], rows: [
        ['채용공고', fmtK(s.noticeStart || s.noticeDate) + ' ~ ' + fmtK(s.noticeEnd || s.applyEnd || ''), '기관 누리집 등'],
        ['서류접수', fmtK(s.applyStart || '') + ' ~ ' + fmtK(s.applyEnd || ''), safe(s.reception, org + ' 행정실')],
        ['1차(서류심사) 합격자 발표', fmtK(s.docPass || ''), '기관 홈페이지 공고'],
        ['2차(면접심사)', fmtK(s.interviewDate || ''), '서류심사 합격자 대상'],
        ['최종 합격자 발표', fmtK(s.finalPass || ''), '기관 홈페이지 공고'],
        ['추가 서류 제출', fmtK(s.extraDocs || s.finalPass || ''), '최종합격자'],
        ['근로계약 체결', fmtK(s.contractDate || s.signDate || c.start), '신체검사 등 결과 확인 후']
      ]
    });

    m.push({ t: 'h2', text: 'Ⅴ. 전형방법' });
    var ratio = Math.max(1, subNum(s.docPassRatio) || 3);
    m.push({ t: 'p', text: '1. 1차 서류심사(50점): 자격 25점 + 경력 25점. 응시자의 제출된 서류에 대하여 전형요소의 배점기준으로 검토하여 채용인원의 ' + ratio + '배수에 해당하는 인원을 1단계 합격자로 선발하며, 동점자가 있을 경우에는 모두 합격자로 처리함' });
    m.push({ t: 'p', text: '2. 2차 면접심사(50점): 1차 합격자를 대상으로 인품과 당해 직무수행에 필요한 능력 및 적격성을 검증하며, 합격기준에 해당되지 아니하면 채용인원을 선발하지 아니할 수 있음' });
    m.push({ t: 'p', text: '   ※ 면접시험 합격기준(면접시험 영역 배점의 50%) 미만인 자는 과락으로 불합격 처리' });
    m.push({ t: 'p', text: '3. 최종 합격자 선발: 최종합격자는 서류전형(1차)과 면접전형(2차)의 합산결과 고득점자 순으로 선발. 합산결과 동점자가 있을 경우 면접 → 경력 → 자격 전형 고득점자 순으로 최종 합격자를 선발' });
    m.push({ t: 'p', text: '※ 기본 배점 기준 5점의 범위 안에서 전형요소 점수를 가감하거나 조정할 수 있으며, 1차와 2차의 점수차가 10점의 범위를 넘을 수 없음' });
    m.push({
      t: 'table', head: ['단계', '전형요소', '배점', '점수부여 방법'], widths: [16, 18, 12, 54], rows: [
        ['서류전형\n(1차)', '자격', '25점', '대체직종 관련성을 고려하여 점수 부여'],
        ['', '경력', '25점', '대체인력경력 및 유사직종 근무경력에 따른 차등 점수 부여(36월 이상 25점 ~ 6월 미만 7점)'],
        ['면접전형\n(2차)', '면접', '50점', '면접 평가 요소를 분류하여 평가 단위별로 나누어 차등 점수 부여(만점의 50% 미만 과락)'],
        ['합계', '', '100점', '']
      ]
    });

    m.push({ t: 'h2', text: 'Ⅵ. 제출서류' });
    m.push({ t: 'p', text: '1. 1차 서류심사 제출서류' });
    SUB.firstRoundDocs.forEach(function (d, i) { m.push({ t: 'p', text: '  ' + '가나다라마바사아자차'.charAt(i) + '. ' + d }); });
    m.push({ t: 'p', text: '2. 최종합격자 제출서류' });
    SUB.finalDocs.forEach(function (d, i) { m.push({ t: 'p', text: '  ' + '가나다라마바사아자차'.charAt(i) + '. ' + d }); });

    m.push({ t: 'h2', text: 'Ⅶ. 유의사항' });
    m.push({ t: 'p', text: '1. 「채용절차의 공정화에 관한 법률」에 따라 채용 여부가 확정된 이후 최종합격자를 제외한 응시자는 제출한 채용서류의 반환을 청구하는 경우 본인임을 확인하여 반환합니다.' });
    m.push({ t: 'p', text: '2. 응시원서 등에 허위기재 또는 기재 착오, 누락, 서류 미제출, 연락불능 등으로 인한 불이익은 모두 응시자 책임으로 합니다.' });
    m.push({ t: 'p', text: '3. 응시원서 접수 결과 응시자가 모집 인원수와 같거나 미달되더라도 사정 결과 부적격자로 확인되는 경우 선발하지 않을 수 있습니다.' });
    m.push({ t: 'p', text: '4. 최종 합격자가 임용포기할 경우 불합격자 중에서 다음 순위 고득점자를 합격 처리하되, 적격자가 없는 경우 재공고합니다.' });
    m.push({ t: 'p', text: '5. 합격자는 성범죄 경력조회, 아동학대관련 범죄 전력조회, 건강검진결과 등에 이상이 없어야 하며, 결격사유가 있을 경우 합격을 취소합니다.' });
    m.push({ t: 'p', text: '6. 기타 자세한 사항은 ' + safe(s.reception, org + ' 행정실') + ' 업무담당자(☏ ' + phone + (email ? ', ' + email : '') + ')에게 문의하시기 바랍니다.' });
    m.push({ t: 'small', text: '근거: 「' + SUB.basis + '」 [예시문1] 공고문. 세부 지급 요령: ' + SUB.fairRuleShort });
    return m;
  }

  /* [예시문2] 표준근로계약서(월급제/일급제) */
  function buildSubContract(s) {
    var c = substituteCalc(s);
    var SUB = c.sub;
    var org = safe(s.org, '○○기관(학교)'), headTitle = safe(s.headTitle, '학교장');
    var m = [];
    m.push({ t: 'title', text: '표준근로계약서' });
    m.push({ t: 'sub', text: (c.payMode === 'daily' ? '(□월급제  ☑일급제 대체인력)' : '(☑월급제  □일급제 대체인력)') });
    m.push({ t: 'p', text: org + ' ' + headTitle + '(이하 "사용자"라 함)과 ○○○(이하 "근로자"라 함)은 다음과 같이 근로계약을 체결하고 이를 성실히 준수할 것을 약정한다.' });

    m.push({ t: 'h2', text: '1. 근로계약기간' });
    m.push({ t: 'p', text: fmtK(c.start) + '부터 ' + fmtK(c.end) + '까지로 하며 근로계약 기간 도중 원 근로자가 복직(복귀)하거나 충원되는 경우, 본 근로계약을 자동으로 종료된 것으로 한다.' });

    m.push({ t: 'h2', text: '2. 근무장소 및 업무내용' });
    m.push({ t: 'p', text: '○ 근무장소(부서): ' + safe(s.workplace || s.dept, org) });
    m.push({ t: 'p', text: '○ 직 종: ' + c.seriesLabel });
    m.push({ t: 'p', text: '○ 업무내용: ' + safe(s.duties, '') });
    m.push({ t: 'p', text: '○ 사용자는 필요하다고 인정할 경우에는 근로자의 의견을 들어 근무장소 또는 업무를 변경할 수 있다.' });

    m.push({ t: 'h2', text: '3. 근로시간 및 휴게시간' });
    m.push({ t: 'p', text: '○ 근로시간: ' + subHm(s.workStart) + '부터 ' + subHm(s.workEnd) + '까지 (휴게시간: ' + subHm(s.breakStart) + '부터 ' + subHm(s.breakEnd) + '까지)' });
    m.push({ t: 'p', text: '○ 사용자는 필요한 경우에는 근로자와 합의하여 1주 12시간을 한도로 근로시간을 연장할 수 있다.' });

    m.push({ t: 'h2', text: '4. 근로일 및 휴일' });
    m.push({ t: 'p', text: '○ 근로일: ' + safe(s.workDays, '월요일 ~ 금요일') });
    m.push({ t: 'p', text: '○ 휴일' });
    m.push({ t: 'p', text: '   가. 주휴일(' + safe(s.weeklyHoliday, '일요일') + ')(1주 동안의 소정근로일을 개근한 자에 한함)' });
    m.push({ t: 'p', text: '   나. 노동절(5월 1일)' });
    m.push({ t: 'p', text: '   다. 관공서의 공휴일(일요일은 제외) 및 대체공휴일' });

    m.push({ t: 'h2', text: '5. 휴 가' });
    m.push({ t: 'p', text: '○ 연차유급휴가는 「근로기준법」 제60조(연차 유급휴가)를 따른다.' });
    m.push({ t: 'p', text: '○ 연차유급휴가 이외의 휴가는 「일반직 지방공무원 대체인력 채용 및 인건비 지원 기준」 "Ⅱ. 대체인력 채용 및 근로 기준 6. 복무관리"에서 정하는 바에 따른다.' });

    if (c.payMode === 'daily') {
      m.push({ t: 'h2', text: '6. 보 수(일급제 대체인력)' });
      m.push({ t: 'p', text: '○ 일용 대체인력 단가: ' + comma(c.daily.wage) + '원' });
      m.push({ t: 'p', text: '   위 단가가 2027년 적정임금보다 미달하는 경우에는 추가 보전액을 적용받는다.' });
      m.push({ t: 'p', text: '○ 기타 복리후생적 금품인 2027년 공정수당 등은 요건 충족 시 적용받는다.' });
      m.push({ t: 'p', text: '○ 보수는 계약 종료 후 (      )일 이내 근로자의 예금계좌에 입금한다.' });
      m.push({ t: 'p', text: '   (예금계좌번호: 서명 시 기재)' });
    } else {
      var mo = c.monthly;
      m.push({ t: 'h2', text: '6. 보 수(월급제 대체인력)(처우개선 시 처우개선 계획에서 정한 적용 시점부터 처우개선분 반영)' });
      m.push({ t: 'p', text: '○ 월 임금(' + comma(mo.monthlyTotal) + '원)은 아래와 같이 한다.' });
      m.push({ t: 'p', text: '   가. 기본급: ' + comma(mo.base) + '원' });
      m.push({ t: 'p', text: '   나. 근속수당: ' + comma(mo.servicePay) + '원' + (mo.servicePay > 0 ? '(지방공무원 대체인력 경력 ' + Math.floor(mo.serviceYears) + '년)' : '(요건 충족시 기재)') });
      m.push({ t: 'p', text: '   다. 정액급식비: ' + comma(mo.meal) + '원' });
      if (mo.risk > 0) m.push({ t: 'p', text: '   라. 위험수당(조리직렬): ' + comma(mo.risk) + '원' });
      else m.push({ t: 'p', text: '   라. ○○수당(직무관련수당):          원(요건 충족시 기재)' });
      m.push({ t: 'p', text: '   마. 위 월 임금이 2027년 적정임금보다 미달하는 경우에는 추가 보전액을 적용받는다.' });
      if (mo.adequateGap > 0) m.push({ t: 'p', text: '   ※ 2027년 적정임금(월 ' + comma(mo.adequate) + '원) 대비 최저임금 해당 항목(기본급+근속수당+정액급식비) 부족액 ' + comma(mo.adequateGap) + '원 → 추가 보전액으로 적용' });
      if (mo.family > 0) m.push({ t: 'p', text: '   ※ 가족수당 ' + comma(mo.family) + '원(요건 충족 시 지급 — 배우자·부양가족·자녀 순위별 지급)' });
      m.push({ t: 'p', text: '○ 연 단위 임금은 아래와 같이 한다.' });
      m.push({ t: 'p', text: '   가. 명절휴가비: 연 ' + comma(mo.holidayBonus) + '원(설 및 추석 재직자에 한함, 요건 충족 시 기재)' + (mo.holidayCount === 0 ? ' — 현재 계약기간 기준 지급기준일 재직 예상 없음' : '') });
      m.push({ t: 'p', text: '   나. 정기상여금: 연          원(요건 충족 시 기재) — 2027. 1. 1. 현재 근로계약 관계, 주 15시간 이상, 근로계약기간 1년 이상, 정기상여금 산정기간 근무자' });
      m.push({ t: 'p', text: '○ 기타 복리후생적 금품인 2027년 공정수당 등은 요건 충족 시 적용받는다.' });
      m.push({ t: 'p', text: '○ 보수는 매월 말일에 지급한다(다만, 지급일이 토요일 또는 공휴일인 경우에는 그 전일로 한다).' });
      m.push({ t: 'p', text: '○ 보수는 근로자의 예금계좌에 입금한다(예금계좌번호: 서명 시 기재).' });
    }

    m.push({ t: 'h2', text: '7. 청렴 성실의무' });
    m.push({ t: 'p', text: '"근로자"는 근로계약에 따라 성실하게 근무해야 하며, 청렴한 강원교육환경 조성을 위하여 『강원특별자치도교육감 소속 공무원 행동강령』을 준용하여 직무를 수행한다.' });

    m.push({ t: 'h2', text: '8. 기타' });
    m.push({ t: 'p', text: '이 계약서에서 정하지 아니한 사항은 「근로기준법」 등 노동관계법령에서 정하는 바에 따른다.' });

    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: fmtK(s.signDate || s.contractDate || c.start) });
    m.push({
      t: 'table', widths: [50, 50], rowLabel: false, rows: [
        ['(사용자)\n기관명: ' + org + '\n대표자: ' + headTitle + ' (서명 또는 인)', '(근로자)\n성명: ○○○ (서명 또는 인)\n생년월일: 서명 시 기재'],
        ['주소: ' + safe(s.orgAddr, '') + '\n전화: ' + safe(s.orgPhone, ''), '주소: 서명 시 기재\n전화: 서명 시 기재']
      ]
    });
    m.push({ t: 'small', text: '근거: 「' + SUB.basis + '」 [예시문2] 근로계약서(예시). 「' + SUB.detailPayRule + '」 적용. 주민등록번호 입력란은 제공하지 않으며 서명 시 자필 기재합니다. 실제 사용 전 학교 서식·결재를 확인하세요.' });
    return m;
  }

  /* [예시문3] 업무대행공무원 지정 */
  function buildSubAppoint(s) {
    var c = substituteCalc(s);
    var A = c.agency;
    var org = safe(s.org, '○○기관(학교)'), headTitle = safe(s.headTitle, '학교장');
    var ppos = safe(s.agPPos, ''), pname = safe(s.agPName, '○○○');
    var preason = safe(s.agPReason, A.reason.label);
    var pStart = s.agStart || '', pEnd = s.agEnd || '';
    var agents = subAgents(s);
    var m = [];
    m.push({ t: 'title', text: '업무대행공무원 지정' });
    m.push({ t: 'sub', text: org + ' · 내부결재' });
    m.push({ t: 'p', text: '1. 관련' });
    m.push({ t: 'p', text: '  가. ' + c.sub.agency.legalBasis });
    m.push({ t: 'p', text: '  나. ' + org + '-○○(' + fmtK(s.noticeDate || '') + ')호' });
    m.push({ t: 'p', text: '2. 우리 기관(학교) 소속 지방공무원의 ' + (s.agReason === 'parental' ? '휴직' : preason) + '에 따라 업무대행 공무원을 다음과 같이 지정하고자 합니다.' });
    m.push({ t: 'h2', text: '□ 피대행자(휴직·결원자)' });
    m.push({
      t: 'table', head: ['직급', '성명', '사유', '휴직(결원)기간', '피대행기간', '대행업무'], widths: [15, 12, 18, 20, 20, 25],
      rows: [[ppos, pname, preason, fmtK(pStart) + '\n~ ' + fmtK(pEnd), fmtK(pStart) + '\n~ ' + fmtK(pEnd), safe(s.agPDuty, '').replace(/\n/g, '\n')]]
    });
    m.push({ t: 'h2', text: '□ 대행자' });
    m.push({
      t: 'table', head: ['직급', '성명', '대행기간', '대행업무'], widths: [20, 16, 30, 34],
      rows: agents.map(function (a) {
        return [safe(a.pos, ''), safe(a.name, '○○○'), fmtK(a.start || pStart) + '\n~ ' + fmtK(a.end || pEnd), safe(a.duty, '')];
      })
    });
    m.push({ t: 'p', text: '  끝.' });
    m.push({ t: 'spacer' });
    m.push({ t: 'right', text: org + ' ' + headTitle });
    m.push({ t: 'small', text: '결재: 주무관 ○○○ · 팀장 ○○○ · 과장 ○○○ — 「' + c.sub.basis + '」 [예시문3] 기준. 대행 인원 ' + A.persons + '명, 1인당 예상 업무대행수당 ' + comma(A.perPerson) + '원' + (A.subHired ? ' (대체인력 채용 시 미지급)' : '') });
    return m;
  }

  /* [예시문4] 업무대행공무원 지정 해제 */
  function buildSubRelease(s) {
    var c = substituteCalc(s);
    var org = safe(s.org, '○○기관(학교)'), headTitle = safe(s.headTitle, '학교장');
    var relLabel = subReleaseReasonLabel(s.agReleaseReason);
    var relDate = s.agReleaseDate || '';
    var agents = subAgents(s);
    var m = [];
    m.push({ t: 'title', text: '업무대행공무원 지정 해제' });
    m.push({ t: 'sub', text: org + ' · 내부결재' });
    m.push({ t: 'p', text: '1. 관련' });
    m.push({ t: 'p', text: '  가. ' + c.sub.agency.legalBasis });
    m.push({ t: 'p', text: '  나. ' + org + '-○○(' + fmtK(s.noticeDate || '') + ')호' });
    m.push({ t: 'p', text: '2. 우리 기관(학교) 소속 지방공무원의 ' + relLabel + '에 따라 업무대행 공무원 지정을 다음과 같이 해제하고자 합니다.' });
    m.push({ t: 'h2', text: '□ 피대행 해제' });
    m.push({
      t: 'table', head: ['직급', '성명', '해제사유', '해제일'], widths: [24, 24, 26, 26],
      rows: [[safe(s.agPPos, ''), safe(s.agPName, '○○○'), relLabel, fmtK(relDate)]]
    });
    m.push({ t: 'h2', text: '□ 대행 해제' });
    m.push({
      t: 'table', head: ['직급', '성명', '해제사유', '해제일'], widths: [24, 24, 26, 26],
      rows: agents.map(function (a) { return [safe(a.pos, ''), safe(a.name, '○○○'), '피대행자 ' + relLabel, fmtK(relDate)]; })
    });
    m.push({ t: 'p', text: '  끝.' });
    m.push({ t: 'spacer' });
    m.push({ t: 'right', text: org + ' ' + headTitle });
    m.push({ t: 'small', text: '「' + c.sub.basis + '」 [예시문4] 기준 — 업무대행기간의 만료, 휴가·휴직자의 복귀(복직), 결원보충, 대체인력 채용 등으로 업무대행의 필요성이 없어진 경우 그 사유가 발생한 날부터 지정을 해제합니다.' });
    return m;
  }

  /* [예시문5] 업무대행공무원 수당 지급 요청(학교·직속기관 분원/분관용) */
  function buildSubPayReq(s) {
    var c = substituteCalc(s);
    var A = c.agency;
    var org = safe(s.org, '○○기관(학교)'), headTitle = safe(s.headTitle, '학교장');
    var edu = safe(s.eduOffice, '강원특별자치도○○교육지원청교육장(○○원장/○○관장)');
    var agents = subAgents(s);
    var reasonLabel = safe(s.agPReason, A.reason.label);
    var period = fmtK(s.agStart || '') + ' ~ ' + fmtK(s.agEnd || '');
    var m = [];
    m.push({ t: 'title', text: '업무대행공무원 수당 지급 요청' });
    m.push({ t: 'sub', text: org + ' → ' + edu });
    m.push({ t: 'p', text: '1. 관련' });
    m.push({ t: 'p', text: '  가. ' + c.sub.agency.legalBasis });
    m.push({ t: 'p', text: '  나. ' + org + '-○○(' + fmtK(s.noticeDate || '') + ')호' });
    m.push({ t: 'p', text: '2. 우리 기관(학교)의 업무대행공무원 지정자를 다음과 같이 제출하오니, 업무대행수당 지급에 참고해주시기 바랍니다.' });
    m.push({ t: 'h2', text: '업무대행 공무원 현황' });
    m.push({
      t: 'table', head: ['소속', '피대행자\n직급', '피대행자\n성명', '대행자\n직급', '대행자\n성명', '지정사유', '지정기간'], widths: [14, 12, 12, 12, 12, 22, 16],
      rows: agents.map(function (a) {
        return [org, safe(s.agPPos, ''), safe(s.agPName, '○○○'), safe(a.pos, ''), safe(a.name, '○○○'),
          '피대행자 ' + reasonLabel + ' (' + period + ')', fmtK(a.start || s.agStart) + ' ~ ' + fmtK(a.end || s.agEnd)];
      })
    });
    m.push({ t: 'p', text: ' ※ 지정기간, 대행인원 등 변동사항 있을 경우 지정 현황 변경 공문 제출 예정.  끝.' });
    if (A.subHired) m.push({ t: 'p', text: ' ※ 결원발생에 따라 대체인력을 채용한 경우 업무대행수당을 지급하지 않습니다.' });
    else m.push({ t: 'p', text: ' ※ 업무대행수당: 월 ' + comma(A.monthly) + '원 ÷ ' + A.persons + '인 = 1인당 월 ' + comma(A.perPerson) + '원' });
    m.push({ t: 'spacer' });
    m.push({ t: 'center', text: org + ' ' + headTitle });
    m.push({ t: 'small', text: '「' + c.sub.basis + '」 [예시문5] 기준 — 유치원·각급학교, 직속기관(분원/분관)은 업무대행지정(해제) 후 해당 교육지원청(본원/본관)으로 문서 발송.' });
    return m;
  }

  /* [서식1~9, 9-1] */
  function buildSubForm(kind, s) {
    var c = substituteCalc(s);
    var org = safe(s.org, '○○기관(학교)'), headTitle = safe(s.headTitle, '학교장');
    var seriesShort = c.seriesShort;
    var m = [];
    var blankRow = function (n, cols) { var a = []; for (var i = 0; i < n; i++) { var r = []; for (var j = 0; j < cols; j++) r.push(''); a.push(r); } return a; };
    var uname = function () { return safe(s.applicantName, ''); };

    if (kind === 'form1') {
      m.push({ t: 'title', text: '응 시 원 서' });
      m.push({ t: 'sub', text: '직종: 지방공무원 대체인력(' + seriesShort + ')   /   접수 번호: ※작성대상 아님' });
      m.push({ t: 'table', widths: [26, 74], rowLabel: true, rows: [
        ['성명', '한글: ' + uname() + '\n\n한자: '],
        ['생년월일', ''], ['성별', ''],
        ['현주소', '<도로명주소>\n(우:        )   ※ 도로명 주소 기재'],
        ['생활근거지', ''], ['병역사항', '필, 면제, 미필'], ['휴대전화', '(없는 경우 자택전화)'], ['복무기간', '(      년      월)'],
        ['사진부착', '(6개월 이내 칼라 반명함판) 3.5㎝ × 4.5㎝']
      ] });
      m.push({ t: 'h2', text: '경력사항' });
      m.push({ t: 'table', head: ['근무기간', '기관명(부서명)', '직위', '담당업무', '비고'], widths: [20, 24, 14, 26, 16], rows: blankRow(4, 5) });
      m.push({ t: 'h2', text: '자격사항' });
      m.push({ t: 'table', head: ['자격명(건축, 기계, 전기, 컴퓨터 분야)', '취득일자', '발급기관명'], widths: [46, 24, 30], rows: blankRow(3, 3) });
      m.push({ t: 'table', head: ['자격명(기타 업무 관련 — 참고용, 증빙자료 미제출)', '취득일자', '발급기관명'], widths: [46, 24, 30], rows: blankRow(2, 3) });
      m.push({ t: 'p', text: '위와 같이 ' + org + ' 지방공무원 대체인력 채용에 응시하고자 소정의 서류를 갖추어 지원하며, 응시원서에 기재한 내용에 대하여 「개인정보 보호법」 제15조에 따라 개인정보 수집·이용에 동의합니다.' });
      m.push({ t: 'center', text: '20○○년     월     일' });
      m.push({ t: 'center', text: '작성자:                    (서명)' });
      m.push({ t: 'small', text: '「' + c.sub.basis + '」 [서식1] 응시원서' });
      return m;
    }
    if (kind === 'form2') {
      m.push({ t: 'title', text: '자 기 소 개 서' });
      m.push({ t: 'p', text: '※ 특별한 양식이 없이 응시자가 자유롭게 기술(2매 이내)' });
      m.push({ t: 'p', text: '  - 자기소개, 지원하게 된 동기 등을 자유롭게 기술' });
      m.push({ t: 'p', text: '  - 글씨크기: 13, 줄간격: 160%, 글씨체: 휴먼명조, 글자색: 검정' });
      m.push({ t: 'spacer' }); m.push({ t: 'spacer' }); m.push({ t: 'spacer' });
      m.push({ t: 'center', text: '20○○년     월     일' });
      m.push({ t: 'center', text: '작 성 자: ○○○ (서명 또는 인)' });
      m.push({ t: 'small', text: '「' + c.sub.basis + '」 [서식2] 자기소개서' });
      return m;
    }
    if (kind === 'form3') {
      m.push({ t: 'title', text: '개인정보의 수집·이용 동의서' });
      m.push({ t: 'p', text: '개인정보보호법 제15조 1항(개인정보의 수집·이용)에 의거하여 본인의 개인정보를 제공할 것을 동의합니다.' });
      m.push({ t: 'p', text: '※ 첨부 자료: 개인정보 제공·이용 동의 안내' });
      m.push({ t: 'spacer' });
      m.push({ t: 'center', text: '동의자                    (인)' });
      m.push({ t: 'h2', text: '[개인정보 제공·이용 동의 안내]' });
      m.push({ t: 'p', text: org + ' 지방공무원 대체인력 채용업무 처리를 위해 제공되는 개인정보는 정보주체의 동의를 얻어 다음의 목적을 위해 이용됨을 알려드립니다.' });
      m.push({ t: 'p', text: '1. 개인정보 수집 목적 및 수집 항목' });
      m.push({ t: 'p', text: '  가. 수집목적: ' + org + ' 지방공무원 대체인력 채용업무 처리에 필요한 최소한의 정보를 수집합니다.' });
      m.push({ t: 'p', text: '  나. 수집항목: 성명, 주소, 생년월일, 연락처, 응시에 필요한 자격 및 경력' });
      m.push({ t: 'p', text: '2. 개인정보의 보유 및 이용 기간: 개인정보 활용 목적 달성 이후 공공기록물 관리에 관한 법률에 따라 보유 후 파기' });
      m.push({ t: 'p', text: '3. 개인정보 제공·이용에 미동의 경우 자료 수집 불가' });
      m.push({ t: 'p', text: '※ 수집된 개인정보는 ' + org + ' 지방공무원 대체인력 채용업무에 사용되며 이용 업무 이외의 다른 목적으로 사용하지 않습니다.' });
      m.push({ t: 'small', text: '「' + c.sub.basis + '」 [서식3] 개인정보의 수집·이용 동의서' });
      return m;
    }
    if (kind === 'form4') {
      m.push({ t: 'sub', text: '■ 공직자의 이해충돌 방지제도 운영지침 [별지 제13호 서식]' });
      m.push({ t: 'title', text: '가족 채용 제한 여부 확인서' });
      m.push({ t: 'p', text: '• 해당하는 [  ]에 √ 표시를 합니다.' });
      m.push({ t: 'table', widths: [24, 76], rowLabel: true, rows: [
        ['채용기관 기관명', org], ['채용방법', '공개경쟁채용(서류전형·면접전형)'], ['채용직위(직급)', '지방공무원 대체인력(' + seriesShort + ')'], ['채용사유', ''],
        ['채용대상자(확인인) 성명', uname()], ['주소', ''], ['연락처', ''], ['생년월일', ''], ['채용 예정일', fmtK(c.start)]
      ] });
      m.push({ t: 'h2', text: '가족 채용 제한 확인사항' });
      m.push({ t: 'p', text: '① 가족채용' });
      m.push({ t: 'p', text: ' 채용대상자의 가족 중 채용기관 소속 고위공직자 또는 채용업무를 담당하는 공직자가 있는가?   [  ] 예   [  ] 아니오' });
      m.push({ t: 'p', text: ' 채용대상자의 가족 중 채용기관이 산하 공공기관인 경우 그 기관의 감독기관(자회사인 경우 모회사) 소속의 고위공직자가 있는가?   [  ] 예   [  ] 아니오' });
      m.push({ t: 'p', text: '② 예외 해당 여부' });
      m.push({ t: 'p', text: ' 1에서 "예"에 답변한 경우, 다른 법률에서 이 법의 적용을 받는 공공기관이 「공직자의 이해충돌 방지법」 제11조제1항 각 호의 어느 하나에 해당하는 공직자의 가족을 채용할 수 있도록 허용하고 있는 경우인가?   [  ] 예   [  ] 아니오' });
      m.push({ t: 'p', text: '「공직자의 이해충돌 방지법」 제11조에 따른 가족 채용 제한에 대하여 위와 같이 확인합니다. 만약 위 사항이 사실과 다른 경우에는 어떠한 처벌이나 불이익도 감수할 것을 서약합니다.' });
      m.push({ t: 'center', text: '년      월      일' });
      m.push({ t: 'center', text: '채용대상자(확인인)                (서명 또는 인)' });
      m.push({ t: 'h2', text: '유의사항' });
      m.push({ t: 'p', text: '1. "가족채용"의 가족은 「민법」 제779조에 따라 다음의 호를 가족으로 한다.' });
      m.push({ t: 'p', text: '  1. 배우자, 직계혈족 및 형제자매  2. 생계를 같이하는 직계혈족의 배우자, 배우자의 직계혈족 및 배우자의 형제자매' });
      m.push({ t: 'small', text: '「' + c.sub.basis + '」 [서식4] 가족채용제한 여부 확인서' });
      return m;
    }
    if (kind === 'form5') {
      m.push({ t: 'title', text: '부패방지권익위법상 비위면직자등 취업제한 관련 체크리스트(확인서)' });
      m.push({ t: 'p', text: '「부패방지 및 국민권익위원회의 설치와 운영에 관한 법률」상 비위면직자등은 공공기관에의 취업이 제한되어(제82조) 이를 위반하여 취업할 경우 형사처벌(제89조, 2년 이하의 징역 또는 2천만원 이하의 벌금) 및 해임요구(제83조)를 받게 되므로, 채용 지원시 본인이 대상자가 되는지 사전 확인이 필요합니다.' });
      var qs = [
        '1. 공직자로 재직한 경험이 있는지 (공직자: 부패방지권익위법 제2조 제3호)',
        '2. ‘공직자로서 재직 중 직무와 관련된 부패행위’로 적발된 사실이 있는지 (다만, 적발 시기는 재직 중, 퇴직 후 불문)',
        '3-1. 해당 부패행위로 당연퇴직, 파면 또는 해임된 사실이 있는지',
        '3-2. 위 퇴직일(당연퇴직·파면·해임일)로부터 5년이 경과되지 않았는지 → 취업제한대상자 해당(제82조 제1항 제1호)',
        '4-1. 해당 부패행위로 벌금 300만원 이상의 형 선고를 받은 사실이 있는지',
        '4-2. 그 형의 집행이 종료된 날(또는 집행받지 않기로 확정된 날)부터 5년이 경과되지 않았는지(5년 내)',
        '4-3. 권익위법(‘16.3.29. 제14145호로) 시행(’16.9.30.) 이후 퇴직자인지 여부 → 취업제한대상자 해당(제82조 제1항 제2호, 부칙 제2조)'
      ];
      m.push({ t: 'table', head: ['확인 문항', '해당', '비해당'], widths: [76, 12, 12], rows: qs.map(function (q) { return [q, '□', '□']; }) });
      m.push({ t: 'table', widths: [76, 24], rowLabel: false, rows: [
        ['1, 2, 3-1, 3-2 (모두 충족) ⇒ 취업제한대상자(제82조 제1항 제1호)', '해당 □'],
        ['1, 2, 4-1, 4-2, 4-3 (모두 충족) ⇒ 취업제한대상자(제82조 제1항 제2호)', '해당 □']
      ] });
      m.push({ t: 'p', text: '※ 해당 기재사항은 비위면직자등 취업제한자료로만 활용됩니다.' });
      m.push({ t: 'center', text: '20      년      월      일' });
      m.push({ t: 'table', widths: [24, 76], rowLabel: true, rows: [['생년월일', '      .      .      .'], ['지원자', uname() + '                (서명)']] });
      m.push({ t: 'small', text: '<해당되는 문항 □에 체크> — 「' + c.sub.basis + '」 [서식5]' });
      return m;
    }
    if (kind === 'form6') {
      m.push({ t: 'sub', text: '■ 아동·청소년의 성보호에 관한 법률 시행규칙 [별지 제10호의2서식] <개정 2022. 3. 14.>' });
      m.push({ t: 'title', text: '성범죄 경력 및 아동학대관련범죄 전력 조회 동의서' });
      m.push({ t: 'table', widths: [22, 78], rowLabel: true, rows: [['성명', uname() + ' (외국인의 경우 영문으로 작성)'], ['주민등록번호', '서식에 자필 기재 (외국인의 경우 외국인등록번호/국적)'], ['연락처', '(휴대전화 등)']] });
      m.push({ t: 'p', text: '본인은 ' + org + '의 취업자등으로서 「아동·청소년의 성보호에 관한 법률」 제56조, 같은 법 시행령 제25조 및 같은 법 시행규칙 제8조제3항에 따른 성범죄 경력 조회와 「아동복지법」 제29조의3 및 같은 법 시행령 제26조의5에 따른 아동학대관련범죄 전력의 통합 조회에 동의합니다.' });
      m.push({ t: 'center', text: '년      월      일' });
      m.push({ t: 'center', text: '동의자                (서명 또는 인)' });
      m.push({ t: 'center', text: '경찰서장 귀하' });
      m.push({ t: 'h2', text: '유의사항' });
      m.push({ t: 'p', text: '1. 개인정보 수집항목: 성명, 주민등록번호(외국인의 경우 외국인등록번호 및 국적)' });
      m.push({ t: 'p', text: '2. 개인정보 제공 거부에 따른 제한사항: 귀하는 개인정보 제공 동의를 거부할 권리가 있으나, 동의 거부 시에는 취업에 제한을 받을 수 있습니다.' });
      m.push({ t: 'p', text: '3. 개인정보의 수집·이용 목적: 수집된 개인정보는 성범죄 경력 조회, 아동학대관련범죄 전력 조회 등을 위하여 사용됩니다.' });
      m.push({ t: 'p', text: '4. 동의자가 2인 이상일 경우에는 뒤쪽에 일괄하여 작성할 수 있습니다.' });
      m.push({ t: 'small', text: '「아동·청소년의 성보호에 관한 법률」 제56조, 「아동복지법」 제29조의3 해당기관에 한함 — 「' + c.sub.basis + '」 [서식6]' });
      return m;
    }
    if (kind === 'form7') {
      m.push({ t: 'sub', text: '■ 장애인복지법 시행규칙 [별지 제24호의3서식] <개정 2025. 7. 1.>' });
      m.push({ t: 'title', text: '장애인학대관련범죄등 경력 조회 동의서' });
      m.push({ t: 'table', widths: [22, 78], rowLabel: true, rows: [['성명', uname() + ' (외국인의 경우 영문명)'], ['주민등록번호', '서식에 자필 기재 (외국인의 경우 외국인등록번호/국적)'], ['연락처', '(휴대전화 등)']] });
      m.push({ t: 'p', text: '본인은 「장애인복지법」 제59조의3제4항 본문, 제5항 본문 및 같은 법 시행령 제36조의2제1항에 따른 장애인학대관련범죄 및 성범죄에 대한 경력 조회에 동의합니다.' });
      m.push({ t: 'center', text: '년      월      일' });
      m.push({ t: 'center', text: '동의자                (서명 또는 날인)' });
      m.push({ t: 'center', text: '경찰서장 귀하' });
      m.push({ t: 'h2', text: '유의사항' });
      m.push({ t: 'p', text: '1. 개인정보 수집항목: 성명, 주민등록번호(외국인의 경우 외국인등록번호 및 국적, 외국인등록번호가 없는 경우 생년월일 및 여권번호)' });
      m.push({ t: 'p', text: '2. 개인정보 제공 동의를 거부하는 경우에는 「장애인복지법」 제59조의3제4항 단서, 제5항 단서 및 같은 법 시행령 제36조의2제2항에 따라 「장애인복지법 시행규칙」 별지 제24호의6서식의 ‘장애인학대관련범죄등 경력 조회 회신서(본인)’를 직접 제출해야 합니다.' });
      m.push({ t: 'p', text: '3. 개인정보의 수집·이용 목적: 수집된 개인정보는 장애인학대관련범죄 경력 조회 요청, 성범죄 경력 조회 요청을 위하여 사용됩니다.' });
      m.push({ t: 'p', text: '4. 동의자가 2명 이상일 경우에는 뒤쪽에 일괄하여 작성할 수 있습니다.' });
      m.push({ t: 'small', text: '「장애인복지법」 제59조의3 해당기관(특수학교(급)·특수교육지원센터)에 한함 — 「' + c.sub.basis + '」 [서식7]' });
      return m;
    }
    if (kind === 'form8') {
      m.push({ t: 'title', text: '보안 서약서' });
      m.push({ t: 'p', text: '본인은        년      월      일부터 ' + org + ' 지방공무원대체인력으로 근무함에 있어 다음 사항을 준수할 것을 서약합니다.' });
      m.push({ t: 'p', text: '1. 본인은 재직 중 직무상 알게 된 모든 기밀사항 및 행정정보(개인정보, 민원정보, 내부결재 문서 등)를 타인에게 누설하거나 부당한 목적으로 사용하지 않겠습니다.' });
      m.push({ t: 'p', text: '2. 직무 수행상 알게 된 비밀은 계약기간 중은 물론, 계약만료 후에도 일체 누설하지 않겠습니다.' });
      m.push({ t: 'p', text: '3. 「공공기록물 관리에 관한 법률」 및 「개인정보 보호법」 등 관련 법규를 성실히 준수하며, 무단으로 문서를 복사·촬영·유출하거나 반출하지 않겠습니다.' });
      m.push({ t: 'p', text: '4. 기관(학교) 내 정보시스템 접근 시 부여된 권한 범위 내에서만 사용하며, 타인의 계정을 도용하거나 무단으로 정보를 조회하지 않겠습니다.' });
      m.push({ t: 'p', text: '5. 만약 위 사항을 위반하여 기관(학교)에 손해를 끼치거나 기밀을 유출한 경우, 관련 법령(형법, 개인정보보호법 등)에 따라 민·형사상의 법적 책임과 징계조치(계약해지 등)를 감수할 것을 서약합니다.' });
      m.push({ t: 'center', text: '20○○년     월     일' });
      m.push({ t: 'center', text: '서약자 :                    (서명 또는 인)' });
      m.push({ t: 'center', text: org + ' ' + headTitle + '  귀하' });
      m.push({ t: 'small', text: '「' + c.sub.basis + '」 [서식8] 보안서약서' });
      return m;
    }
    if (kind === 'form9') {
      m.push({ t: 'sub', text: '■ 채용절차의 공정화에 관한 법률 시행규칙 [별지 제3호서식]' });
      m.push({ t: 'title', text: '채용서류 반환청구서' });
      m.push({ t: 'table', widths: [24, 76], rowLabel: true, rows: [['접수번호', ''], ['접수일자', '']] });
      m.push({ t: 'table', widths: [24, 76], rowLabel: true, rows: [['청구인 성명', uname()], ['수험번호', ''], ['주소', ''], ['반환장소', '(주소와 다른 경우 기재)'], ['반환청구서류', '']] });
      m.push({ t: 'p', text: '「채용절차의 공정화에 관한 법률」 제11조 및 같은 법 시행령 제2조 및 제4조에 따라 위와 같이 채용서류의 반환을 청구합니다.' });
      m.push({ t: 'center', text: '년      월      일' });
      m.push({ t: 'center', text: '청구인                (서명 또는 인)' });
      m.push({ t: 'center', text: org + ' ' + headTitle + '  귀하' });
      m.push({ t: 'h2', text: '공지사항' });
      m.push({ t: 'p', text: '1. 「채용절차의 공정화에 관한 법률 시행령」 제2조제1항에 따라 신청인이 채용서류의 반환을 요청하면 해당 사업장은 14일 이내에 반환요구서류를 발송하도록 하고 있습니다.' });
      m.push({ t: 'p', text: '2. 「채용절차의 공정화에 관한 법률 시행령」 제2조제2항에 따라 반환요구서류는 특수취급우편물을 통해서 전달받거나, 사업장으로부터 직접 전달받을 수 있습니다.' });
      m.push({ t: 'p', text: '3. 「채용절차의 공정화에 관한 법률」 제11조제5항 및 같은 법 시행령 제5조제2항에 따라 채용서류의 반환에 드는 비용을 청구인이 부담할 수 있습니다.' });
      m.push({ t: 'small', text: '「' + c.sub.basis + '」 [서식9] 채용서류 반환청구서' });
      return m;
    }
    if (kind === 'form9_1') {
      var addr = safe(s.orgAddr, '강원특별자치도 ○○시 ○○로 000');
      var phone = safe(s.orgPhone, '033-000-0000');
      m.push({ t: 'title', text: '채용서류 반환 안내' });
      m.push({ t: 'p', text: '□ 「채용절차의 공정화에 관한 법률」 제11조(채용서류의 반환)에 따라 구직자의 채용 여부가 확정된 이후 구직자(채용대상자는 제외)의 요청이 있을 경우 제출한 채용서류는 반환받을 수 있습니다.(반환소요 비용은 기관 부담)' });
      m.push({ t: 'p', text: '□ ' + org + ' 채용 선발에 지원한 응시자는 채용여부가 확정된 날 이후 14일부터 21일 이내에 제출한 채용서류의 반환을 청구할 수 있습니다. 단, 천재지변이나 그 밖의 우리 기관(학교)의 귀책사유 없이 채용서류가 멸실된 경우에는 반환한 것으로 봅니다.' });
      m.push({ t: 'p', text: '□ 채용서류 반환 청구는 구직자가 채용서류 반환청구서를 작성하여 팩스, 우편 등으로 제출하면, 제출이 확인된 날로부터 14일 이내에 직접 전달하거나 지정된 주소지로 등기우편을 통하여 발송해 드립니다.' });
      m.push({ t: 'p', text: '  <발송주소>' });
      m.push({ t: 'p', text: '  (우 00000) ' + addr });
      m.push({ t: 'p', text: '  ' + org + ' 담당자 앞' });
      m.push({ t: 'p', text: '  담당자 연락처: ' + phone + '   팩스: ' + safe(s.fax, '033-000-0000') + ' [*팩스 발송 후 전화연락]' });
      m.push({ t: 'p', text: '□ ' + org + '은 구직자의 반환 청구에 대비하여 채용서류 접수 후 채용관련 서류를 보관하게 되며, 이후 반환의 청구기간이 지난 경우 및 채용서류를 반환하지 아니한 경우에는 「개인정보 보호법」 제21조(개인정보의 파기)에 따라 서류 일체를 파기할 예정입니다.' });
      m.push({ t: 'p', text: '  ※ 단, 공공기록물법에 따라 공공기록물로 등록·관리하는 경우 보관 가능' });
      m.push({ t: 'small', text: '「' + c.sub.basis + '」 [서식9-1] 채용서류 반환 안내' });
      return m;
    }
    return [{ t: 'p', text: '서식을 선택하세요.' }];
  }

  /* ============================ 공개 API ============================ */
  /* ============================ 탭5: 교육공무직·특수운영직군 급여 계산기 ============================ */
  function pNum(v) {
    if (v == null || v === '') return 0;
    var n = Number(String(v).replace(/[,\s원₩]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function truncWon(n) { return Math.floor(Number(n) || 0); }

  /* 월 임금 산정시간 — 주 소정근로시간 × 209 ÷ 40 (원 미만 절사). 당직전담원·열람실관리원은 세부 지급 요령의 시간별 표 */
  function payrollMonthlyHours(jobName, weekly) {
    var P = (window.GWHiringData && window.GWHiringData.PAYROLL) || {};
    var sp = P.specialMonthlyHours && P.specialMonthlyHours[jobName];
    var w = pNum(weekly);
    var key = String(Math.round(w * 10) / 10);
    if (sp && sp[key] != null) return sp[key];
    return w > 0 ? Math.floor(w * 209 / 40) : 0;
  }
  function payrollInsuranceYear(p, todayIso) {
    if (p && (p.insYear === '2026' || p.insYear === '2027')) return p.insYear;
    var ym = String((p && p.payMonth) || '');
    var y = ym.slice(0, 4);
    if (y === '2026' || y === '2027') return y;
    var ty = String(todayIso || toISO(new Date())).slice(0, 4);
    return ty === '2027' ? '2027' : '2026';
  }

  /* 비상시(방학 중 비근무 등)·월 중 입퇴사·무급휴가 일할 — 달력상 총일수에서 토요일을 뺀 기준일수 대비 유급일수 비율 */
  function payrollProrate(p, payMonth) {
    var out = { applied: false, ratio: 1, payMonth: payMonth, dim: 30, sat: 0, denom: 30, employDays: 30, vacDays: 0, unpaidLeave: 0, paidHolidays: 0, workDays: 0, paidDays: 30, empStart: payMonth + '-01', empEnd: payMonth + '-31', note: '' };
    if (!(p && p.prorate)) return out;
    var y = Number(payMonth.slice(0, 4)), m0 = Number(payMonth.slice(5, 7)) - 1;
    if (!isFinite(y) || !isFinite(m0)) return out;
    var dim = daysInMonth(y, m0);
    var monthStart = payMonth + '-01', monthEnd = payMonth + '-' + pad2(dim);
    var sat = 0, i;
    for (i = 0; i < dim; i++) { if (weekday(addDays(monthStart, i)) === 6) sat++; }
    var denom = Math.max(1, dim - sat);
    var empStart = monthStart, empEnd = monthEnd;
    if (p.hireDate && /^\d{4}-\d{2}-\d{2}$/.test(String(p.hireDate)) && p.hireDate > monthStart && p.hireDate <= monthEnd) empStart = p.hireDate;
    if (p.leaveDate && /^\d{4}-\d{2}-\d{2}$/.test(String(p.leaveDate)) && p.leaveDate >= monthStart && p.leaveDate < monthEnd) empEnd = p.leaveDate;
    if (empEnd < empStart) empEnd = empStart;
    var employDays = 0;
    for (i = 0; i < dim; i++) { var iso = addDays(monthStart, i); if (iso >= empStart && iso <= empEnd && weekday(iso) !== 6) employDays++; }
    var vacDays = 0;
    if (p.vacStart && p.vacEnd && /^\d{4}-\d{2}-\d{2}$/.test(String(p.vacStart)) && /^\d{4}-\d{2}-\d{2}$/.test(String(p.vacEnd)) && p.vacEnd >= p.vacStart) {
      for (i = 0; i < dim; i++) { var iso2 = addDays(monthStart, i); if (iso2 >= p.vacStart && iso2 <= p.vacEnd && iso2 >= empStart && iso2 <= empEnd && weekday(iso2) !== 6) vacDays++; }
    } else if (pNum(p.vacDays) > 0) {
      vacDays = Math.min(employDays, Math.floor(pNum(p.vacDays)));
    }
    var unpaid = Math.max(0, Math.floor(pNum(p.unpaidLeave)));
    var workDaysIn = Math.max(0, Math.floor(pNum(p.workDays)));
    var paidHol = Math.max(0, Math.floor(pNum(p.paidHolidays)));
    var paidDays = workDaysIn > 0 ? (workDaysIn + paidHol) : (Math.max(0, employDays - vacDays - unpaid) + paidHol);
    var ratio = denom > 0 ? Math.min(1, Math.max(0, paidDays / denom)) : 1;
    out.applied = true;
    out.ratio = ratio; out.dim = dim; out.sat = sat; out.denom = denom; out.employDays = employDays;
    out.vacDays = vacDays; out.unpaidLeave = unpaid; out.paidHolidays = paidHol; out.workDays = workDaysIn;
    out.paidDays = paidDays; out.empStart = empStart; out.empEnd = empEnd;
    out.note = '유급일수 ' + paidDays + '일 ÷ 일할 기준일수 ' + denom + '일(그 달 ' + dim + '일 − 토요일 ' + sat + '일) = ' + (Math.round(ratio * 1000) / 10) + '%';
    return out;
  }

  /* 탭5-1 한 명 급여 계산 (적정임금 보전은 2027. 1. 1. 시행 이후만 · 비상시 일할 · 통상시급은 100% 정상 월 통상임금 기준) */
  function payrollCalc(p) {
    p = p || {};
    var D = window.GWHiringData || {};
    var P = D.PAYROLL || {};
    var R = D.INSURANCE_RATES || {};
    var F = P.family || {};
    var weekly = Math.max(0, pNum(p.weeklyHours));
    var monthlyHours = payrollMonthlyHours(p.job, weekly);
    var payMonth = (p.payMonth && /^\d{4}-\d{2}$/.test(String(p.payMonth))) ? String(p.payMonth) : toISO(new Date()).slice(0, 7);
    var adequatePeriodOk = payMonth >= '2027-01';
    /* 지급 연월 첫날~말일과 입사일~퇴직일의 교집합 범위 확인 (상시/비상시·일할 체크 여부와 무관하게 항상) */
    var payY = Number(payMonth.slice(0, 4)), payM0 = Number(payMonth.slice(5, 7)) - 1;
    var payDim = daysInMonth(payY, payM0);
    var payMonthStart = payMonth + '-01', payMonthEnd = payMonth + '-' + pad2(payDim);
    var hireIso = /^\d{4}-\d{2}-\d{2}$/.test(String(p.hireDate || '')) ? String(p.hireDate) : '';
    var leaveIso = /^\d{4}-\d{2}-\d{2}$/.test(String(p.leaveDate || '')) ? String(p.leaveDate) : '';
    var noEmployment = '';
    if (hireIso && hireIso > payMonthEnd) noEmployment = 'before';
    else if (leaveIso && leaveIso < payMonthStart) noEmployment = 'after';
    var noEmploymentMsg = noEmployment === 'before' ? '해당 월 재직기간 없음 (입사 전)' : (noEmployment === 'after' ? '해당 월 재직기간 없음 (퇴직 후)' : '');
    var midMonthEmp = !noEmployment && ((!!hireIso && hireIso > payMonthStart && hireIso <= payMonthEnd) || (!!leaveIso && leaveIso >= payMonthStart && leaveIso < payMonthEnd));
    var serviceYearsRaw = Math.max(0, pNum(p.serviceYears));
    var serviceYears = Math.min(Math.floor(serviceYearsRaw), P.serviceMaxYears || 24);
    var servicePay = serviceYears * (P.servicePerYear || 41000);
    var spouse = p.famSpouse ? (F.spouse || 40000) : 0;
    var dep = Math.max(0, Math.floor(pNum(p.famDep))) * (F.dep || 20000);
    var ch1 = p.famChild1 ? (F.child1 || 50000) : 0;
    var ch2 = p.famChild2 ? (F.child2 || 80000) : 0;
    var ch3 = Math.max(0, Math.floor(pNum(p.famChild3))) * (F.child3 || 120000);
    var family = spouse + dep + ch1 + ch2 + ch3;
    var baseFull = Math.max(0, pNum(p.basePay)), mealFull = Math.max(0, pNum(p.meal)), dutyFull = Math.max(0, pNum(p.duty)), riskFull = Math.max(0, pNum(p.risk));

    /* 비상시(방학 중 비근무 등) · 월 중 신규채용·퇴직 · 무급휴가·결근 일할
       — 입사일·퇴직일이 지급 연월 안에 있으면 상시·일할 체크 여부와 무관하게 일할 계산 */
    var prIn = {};
    for (var pk0 in p) { if (Object.prototype.hasOwnProperty.call(p, pk0)) prIn[pk0] = p[pk0]; }
    prIn.prorate = !noEmployment && (!!p.prorate || !!midMonthEmp);
    var prorate = payrollProrate(prIn, payMonth);
    if (noEmployment) {
      prorate.applied = false; prorate.ratio = 0; prorate.employDays = 0; prorate.paidDays = 0;
      prorate.empStart = payMonthStart; prorate.empEnd = payMonthStart; prorate.note = noEmploymentMsg;
    }
    var base = prorate.applied && p.prorateBase !== false ? Math.round(baseFull * prorate.ratio) : baseFull;
    var meal = prorate.applied && p.prorateMeal !== false ? Math.round(mealFull * prorate.ratio) : mealFull;
    var duty = prorate.applied && p.prorateAllow !== false ? Math.round(dutyFull * prorate.ratio) : dutyFull;
    var risk = prorate.applied && p.prorateAllow !== false ? Math.round(riskFull * prorate.ratio) : riskFull;

    var fullFixed = baseFull + servicePay + mealFull + dutyFull + riskFull;
    var fixedMonthly = base + servicePay + meal + duty + risk;
    var grossFixed = fixedMonthly + family;
    var isFixedTerm = !!p.isFixedTerm;
    var adequateMonthly = monthlyHours > 0 ? trunc10((P.adequateHourly2027 || 12626) * monthlyHours) : 0;
    var adequateApplicable = isFixedTerm && monthlyHours > 0 && baseFull > 0 && adequatePeriodOk;
    var adequateTarget = prorate.applied ? Math.round(adequateMonthly * prorate.ratio) : adequateMonthly;
    var adequateGap = adequateApplicable ? Math.max(0, adequateTarget - fixedMonthly) : 0;
    var ordinaryMonthly = fixedMonthly + adequateGap;
    /* 통상시급은 일할 비율과 무관하게 100% 정상 월 통상임금 ÷ 월 임금 산정시간 (2027년 지급 시 적정임금 시급 12,626원 이상) */
    var fullGap = (isFixedTerm && monthlyHours > 0 && baseFull > 0 && adequatePeriodOk) ? Math.max(0, adequateMonthly - fullFixed) : 0;
    var fullOrdinary = fullFixed + fullGap;
    var hourlyOrdinary = monthlyHours > 0 ? Math.floor(fullOrdinary / monthlyHours) : 0;
    var hourlyForOt = adequateApplicable ? Math.max(hourlyOrdinary, P.adequateHourly2027 || 12626) : hourlyOrdinary;
    var otHours = Math.max(0, pNum(p.otHours));
    var otPay = Math.floor(hourlyForOt * 1.5 * otHours);
    var gross = grossFixed + adequateGap + otPay;
    var year = payrollInsuranceYear(p);
    var rr = R[year] || R['2026'] || { employment: 0.9, pension: 4.75, health: 3.595, ltc: 0.4724 };
    var insBase = gross;
    var ins = {
      employment: trunc10(insBase * (rr.employment || 0) / 100),
      pension: trunc10(insBase * (rr.pension || 0) / 100),
      health: trunc10(insBase * (rr.health || 0) / 100),
      ltc: trunc10(insBase * (rr.ltc || 0) / 100)
    };
    var insTotal = ins.employment + ins.pension + ins.health + ins.ltc;
    var taxMode = p.taxMode || 'table';
    var tax = 0, localTax = 0, smallTaxExempt = false, taxNote = '';
    if (taxMode === 'table') {
      var tt = trunc10(pNum(p.taxTableAmount));
      if (tt > 0 && tt < 1000) { smallTaxExempt = true; tt = 0; }
      tax = tt;
      localTax = trunc10(tax * 0.1);
      taxNote = '간이세액표 월 소득세액 ' + comma(trunc10(pNum(p.taxTableAmount))) + '원 입력 → 소득세 ' + comma(tax) + '원' + (smallTaxExempt ? ' (1,000원 미만 소액부징수 — 징수 면제)' : '') + ' · 지방소득세 = 소득세 × 10% (' + comma(localTax) + '원)';
    } else if (taxMode === 'manual') {
      tax = Math.max(0, Math.round(pNum(p.taxManual)));
      localTax = Math.max(0, Math.round(pNum(p.localTaxManual)));
      taxNote = '수기 입력 — 소득세 ' + comma(tax) + '원 + 지방소득세 ' + comma(localTax) + '원';
    } else {
      taxNote = '소득세·지방소득세 미반영(원천징수 안 함)';
    }
    var totalDeduct = insTotal + tax + localTax;
    var net = gross - totalDeduct;
    /* 입사 전·퇴직 후 달 — 기본급·제수당·적정임금 보전액·4대보험·실수령액 모두 0원 */
    if (noEmployment) {
      base = 0; meal = 0; duty = 0; risk = 0; servicePay = 0; family = 0;
      fixedMonthly = 0; grossFixed = 0; adequateApplicable = false; adequateTarget = 0; adequateGap = 0;
      ordinaryMonthly = 0; hourlyOrdinary = 0; hourlyForOt = 0; otPay = 0; gross = 0;
      ins = { employment: 0, pension: 0, health: 0, ltc: 0 }; insTotal = 0;
      tax = 0; localTax = 0; smallTaxExempt = false;
      taxNote = noEmploymentMsg + ' — 지급액 없음(소득세 미반영)';
      totalDeduct = 0; net = 0;
    }
    return {
      p: p, job: p.job || '', empType: p.empType || '상시', payType: p.payType || 'auto',
      noEmployment: noEmployment, noEmploymentMsg: noEmploymentMsg, midMonthEmp: midMonthEmp,
      monthStart: payMonthStart, monthEnd: payMonthEnd, hireDate: hireIso, leaveDate: leaveIso,
      weeklyHours: weekly, monthlyHours: monthlyHours,
      serviceYearsRaw: serviceYearsRaw, serviceYears: serviceYears, servicePay: servicePay,
      spouse: spouse, dep: dep, ch1: ch1, ch2: ch2, ch3: ch3, family: family,
      base: base, meal: meal, duty: duty, risk: risk,
      fixedMonthly: fixedMonthly, grossFixed: grossFixed,
      adequateMonthly: adequateMonthly, adequateApplicable: adequateApplicable, adequateGap: adequateGap,
      ordinaryMonthly: ordinaryMonthly, hourlyOrdinary: hourlyOrdinary, hourlyForOt: hourlyForOt,
      otHours: otHours, otPay: otPay, gross: gross,
      insYear: year, rates: rr, insBase: insBase, ins: ins, insTotal: insTotal,
      taxMode: taxMode, tax: tax, localTax: localTax, smallTaxExempt: smallTaxExempt, taxNote: taxNote,
      totalDeduct: totalDeduct, net: net, isFixedTerm: isFixedTerm,
      payMonth: payMonth, adequatePeriodOk: adequatePeriodOk, adequateTarget: adequateTarget,
      prorate: prorate, baseFull: baseFull, mealFull: mealFull, dutyFull: dutyFull, riskFull: riskFull,
      fullFixed: fullFixed, fullGap: fullGap, fullOrdinary: fullOrdinary
    };
  }

  /* 탭5-2 여러 명 엑셀 급여 — 행별 재계산(비율(일할)·신규/퇴직·연장근로·적정임금 보전 반영) */
  function payrollBatchRowCalc(row, opt) {
    row = row || {}; opt = opt || {};
    var D = window.GWHiringData || {};
    var P = D.PAYROLL || {};
    var R = D.INSURANCE_RATES || {};
    var weekly = pNum(row.weekly) > 0 ? pNum(row.weekly) : (pNum(opt.defaultWeekly) > 0 ? pNum(opt.defaultWeekly) : 40);
    var isFixed = (row.fixed === '' || row.fixed == null) ? (opt.defaultFixed !== false) : !!row.fixed;
    var month = (opt.month && /^\d{4}-\d{2}$/.test(String(opt.month))) ? String(opt.month) : (opt.year === '2027' ? '2027-01' : '2026-12');
    var adequatePeriodOk = month >= '2027-01';
    /* 엑셀 일괄 급여도 입사일·퇴직일 열이 있으면 월 경계를 방어한다 — 입사 전·퇴직 후 달은 0원 */
    var bY = Number(month.slice(0, 4)), bM0 = Number(month.slice(5, 7)) - 1;
    var bDim = daysInMonth(bY, bM0);
    var bMonthStart = month + '-01', bMonthEnd = month + '-' + pad2(bDim);
    var bHire = /^\d{4}-\d{2}-\d{2}$/.test(String(row.hireDate || '')) ? String(row.hireDate) : '';
    var bLeave = /^\d{4}-\d{2}-\d{2}$/.test(String(row.leaveDate || '')) ? String(row.leaveDate) : '';
    var bNoEmp = '';
    if (bHire && bHire > bMonthEnd) bNoEmp = 'before';
    else if (bLeave && bLeave < bMonthStart) bNoEmp = 'after';
    var bNoEmpMsg = bNoEmp === 'before' ? '해당 월 재직기간 없음 (입사 전)' : (bNoEmp === 'after' ? '해당 월 재직기간 없음 (퇴직 후)' : '');
    var ratioRaw = (row.ratio === '' || row.ratio == null) ? 100 : pNum(row.ratio);
    var ratio = Math.min(100, Math.max(0, ratioRaw));
    var rate = ratio / 100;
    var monthlyHours = payrollMonthlyHours(row.job, weekly);
    var baseFull = Math.max(0, pNum(row.base)), mealFull = Math.max(0, pNum(row.meal)), dutyFull = Math.max(0, pNum(row.duty));
    var riskFull = Math.max(0, pNum(row.risk)), serviceFull = Math.max(0, pNum(row.service)), familyFull = Math.max(0, pNum(row.family));
    var base = Math.round(baseFull * rate), meal = Math.round(mealFull * rate), duty = Math.round(dutyFull * rate);
    var risk = Math.round(riskFull * rate), service = Math.round(serviceFull * rate), family = Math.round(familyFull * rate);
    var fixedMonthly = base + meal + duty + risk + service;
    var adequateMonthly = monthlyHours > 0 ? trunc10((P.adequateHourly2027 || 12626) * monthlyHours) : 0;
    var adequateApplicable = isFixed && monthlyHours > 0 && baseFull > 0 && adequatePeriodOk;
    var fullFixed = baseFull + mealFull + dutyFull + riskFull + serviceFull;
    var fullGap = adequateApplicable ? Math.max(0, adequateMonthly - fullFixed) : 0;
    var gap = Math.round(fullGap * rate);
    var ordinaryMonthly = fixedMonthly + gap;
    /* 통상시급은 일할(비율)과 무관 — 100% 정상 월 통상임금 ÷ 월 임금 산정시간, 2027년 지급 시 적정임금 시급(12,626원) 중 큰 값 */
    var fullOrdinary = fullFixed + fullGap;
    var hourlyOrdinary = monthlyHours > 0 ? Math.floor(fullOrdinary / monthlyHours) : 0;
    var hourlyForOt = adequateApplicable ? Math.max(hourlyOrdinary, P.adequateHourly2027 || 12626) : hourlyOrdinary;
    var otHours = Math.max(0, pNum(row.ot));
    var otPay = Math.floor(hourlyForOt * 1.5 * otHours);
    var gross = fixedMonthly + family + gap + otPay;
    var year = opt.year === '2027' ? '2027' : (opt.year === '2026' ? '2026' : '2026');
    var rr = R[year] || R['2026'] || { employment: 0.9, pension: 4.75, health: 3.595, ltc: 0.4724 };
    var ins = {
      employment: trunc10(gross * (rr.employment || 0) / 100),
      pension: trunc10(gross * (rr.pension || 0) / 100),
      health: trunc10(gross * (rr.health || 0) / 100),
      ltc: trunc10(gross * (rr.ltc || 0) / 100)
    };
    var insTotal = ins.employment + ins.pension + ins.health + ins.ltc;
    var incomeTax = Math.max(0, Math.round(pNum(row.incomeTax)));
    var localTax = (row.localTax !== '' && row.localTax != null) ? Math.max(0, Math.round(pNum(row.localTax))) : trunc10(incomeTax * 0.1);
    var hasTax = !!row.hasTax || incomeTax > 0 || localTax > 0;
    var totalDeduct = insTotal + incomeTax + localTax;
    var net = gross - totalDeduct;
    if (bNoEmp) {
      base = 0; meal = 0; duty = 0; risk = 0; service = 0; family = 0;
      fixedMonthly = 0; adequateApplicable = false; fullGap = 0; gap = 0; ordinaryMonthly = 0; hourlyOrdinary = 0; hourlyForOt = 0;
      otPay = 0; gross = 0; ins = { employment: 0, pension: 0, health: 0, ltc: 0 }; insTotal = 0;
      incomeTax = 0; localTax = 0; hasTax = false; totalDeduct = 0; net = 0;
    }
    var srcGross = row.srcGross !== '' && row.srcGross != null ? pNum(row.srcGross) : null;
    var srcNet = row.srcNet !== '' && row.srcNet != null ? pNum(row.srcNet) : null;
    return {
      row: row, name: row.name || '', job: row.job || '', status: row.status || '재직', note: row.note || '',
      noEmployment: bNoEmp, noEmploymentMsg: bNoEmpMsg, monthStart: bMonthStart, monthEnd: bMonthEnd, hireDate: bHire, leaveDate: bLeave,
      weeklyHours: weekly, monthlyHours: monthlyHours, isFixed: isFixed, ratio: ratio,
      base: base, meal: meal, duty: duty, risk: risk, service: service, family: family,
      fixedMonthly: fixedMonthly, adequateMonthly: adequateMonthly, adequateApplicable: adequateApplicable,
      fullGap: fullGap, gap: gap, ordinaryMonthly: ordinaryMonthly, hourlyOrdinary: hourlyOrdinary, hourlyForOt: hourlyForOt,
      otHours: otHours, otPay: otPay, gross: gross, insYear: year, rates: rr, ins: ins, insTotal: insTotal,
      incomeTax: incomeTax, localTax: localTax, hasTax: hasTax, totalDeduct: totalDeduct, net: net,
      srcGross: srcGross, srcNet: srcNet, payMonth: month, adequatePeriodOk: adequatePeriodOk, fullFixed: fullFixed
    };
  }

  /* 탭5-3 연차휴가미사용수당 · 퇴직금 시뮬레이터 */
  function leaveRetireCalc(x) {
    x = x || {};
    var FAIR = (window.GWHiringData && window.GWHiringData.FAIR) || {};
    var ADQ = FAIR.adequateHourly2027 || 12626;
    var rateIn = Math.max(0, pNum(x.hourlyRate));
    var useAdequate = x.useAdequate !== false;
    var hourly = useAdequate ? Math.max(rateIn, ADQ) : rateIn;
    var weekly = Math.max(0, pNum(x.weeklyHours));
    var workDays = Math.max(1, pNum(x.workDays) || 5);
    var dailyHoursIn = Math.max(0, pNum(x.dailyHours));
    var dailyAvg = dailyHoursIn > 0 ? dailyHoursIn : (weekly > 0 ? Math.round((weekly / workDays) * 10) / 10 : 0);
    var unusedDays = Math.max(0, pNum(x.unusedDays));
    var leavePay = Math.floor(hourly * dailyAvg * unusedDays);

    var start = x.start || '', end = x.end || '';
    var hasPeriod = !!(start && end && diffDays(start, end) >= 0);
    var days = hasPeriod ? diffDays(start, end) + 1 : 0;
    var cp = hasPeriod ? calendarPeriod(start, end) : null;
    var months = cp ? cp.months : 0;
    var remDays = cp ? cp.remainderDays : 0;
    var yearOk = hasPeriod && months >= 12;
    var weeklyAvg = Math.max(0, pNum(x.weeklyHours));
    var hoursOk = weeklyAvg >= 15;
    var eligible = yearOk && hoursOk;
    var avgTotal = Math.max(0, pNum(x.avgWageTotal));
    var autoAvgDays = 92;
    if (hasPeriod) autoAvgDays = Math.max(1, diffDays(addMonths(addDays(end, 1), -3), addDays(end, 1)) || 92);
    var avgDays = pNum(x.avgDays) > 0 ? pNum(x.avgDays) : autoAvgDays;
    var avgDaily = avgDays > 0 ? avgTotal / avgDays : 0;
    var ordinaryDailyHours = pNum(x.ordinaryDailyHours) > 0 ? pNum(x.ordinaryDailyHours) : (dailyAvg > 0 ? dailyAvg : 8);
    var ordinaryDaily = hourly * ordinaryDailyHours;
    var useOrdinary = ordinaryDaily > avgDaily;
    var baseDaily = Math.max(avgDaily, ordinaryDaily);
    var severance = eligible ? Math.floor(baseDaily * 30 * days / 365) : 0;
    var yearsExact = hasPeriod ? months + remDays / 30 : 0;
    return {
      x: x, hourly: hourly, rateIn: rateIn, useAdequate: useAdequate, adequateApplied: useAdequate && hourly > rateIn,
      weeklyHours: weekly, workDays: workDays, dailyAvg: dailyAvg, dailyHoursInput: dailyHoursIn,
      unusedDays: unusedDays, leavePay: leavePay,
      start: start, end: end, hasPeriod: hasPeriod, days: days, months: months, remDays: remDays, yearsExact: yearsExact,
      yearOk: yearOk, hoursOk: hoursOk, eligible: eligible, weeklyAvg: weeklyAvg,
      avgTotal: avgTotal, avgDays: avgDays, autoAvgDays: autoAvgDays, avgDaily: avgDaily,
      ordinaryDailyHours: ordinaryDailyHours, ordinaryDaily: ordinaryDaily, useOrdinary: useOrdinary,
      baseDaily: baseDaily, severance: severance
    };
  }

  /* ============================ 탭6: 2027 공정수당·연차수당·주휴수당 계산기 ============================ */
  function monthsLabel(m, d) { return m + '개월' + (d ? ' ' + d + '일' : ''); }

  /* 탭6-1 한 명 통합 계산기 — 공정수당 · 적정임금 · 연차휴가미사용수당 · 초단시간 주휴·연차수당 (항목별 독립 판정) */
  function allowanceCalc(a) {
    a = a || {};
    var D = window.GWHiringData || {};
    var FAIR = D.FAIR || {};
    var ADQ = FAIR.adequateHourly2027 || 12626;
    var start = a.start || '', end = a.end || '';
    var valid = !!(start && end && diffDays(start, end) >= 0);
    var empForm = a.empForm || 'monthly';
    var isOutsourced = empForm === 'outsourced';
    var isIndefinite = empForm === 'indefinite';
    var isLecturer = empForm === 'lecturer';
    var isDaily = empForm === 'daily';
    var isUltraForm = empForm === 'ultra';
    var directHire = !isOutsourced && !isIndefinite;
    var senior = !!a.senior;

    var weeklyIn = Math.max(0, pNum(a.weeklyHours));
    var workDays = Math.max(1, Math.floor(pNum(a.workDays) || 5));
    var orgType = a.orgType === 'school' ? 'school' : 'institution';
    var exitReason = a.exitReason || 'expire';

    /* 소정근로시간 변경 구간 — 구간별 (시작~종료, 주 시간) 가중평균 */
    var segs = (a.segs || []).map(function (s) {
      s = s || {};
      var sd = s.start || '', ed = s.end || '', sw = Math.max(0, pNum(s.weekly));
      var ok = !!(sd && ed && diffDays(sd, ed) >= 0 && sw > 0);
      return { start: sd, end: ed, weekly: sw, ok: ok, days: ok ? diffDays(sd, ed) + 1 : 0 };
    });
    var validSegs = segs.filter(function (s) { return s.ok; });
    var weekly = weeklyIn;
    var segNote = '';
    if (validSegs.length) {
      var swSum = 0, sdSum = 0;
      validSegs.forEach(function (s) { swSum += s.days * s.weekly; sdSum += s.days; });
      weekly = sdSum > 0 ? Math.round((swSum / sdSum) * 100) / 100 : weeklyIn;
      segNote = '구간별 소정근로시간 가중평균 ' + weekly + '시간 (' + validSegs.map(function (s) { return s.start + '~' + s.end + ' 주 ' + s.weekly + '시간(' + s.days + '일)'; }).join(' · ') + ')';
    }
    var pWh = Math.min(weekly, 40);
    var monthlyHours = weekly > 0 ? Math.floor(weekly * 209 / 40) : 0;
    var dailyAvg = workDays > 0 ? Math.round((weekly / workDays) * 10) / 10 : 0;

    /* 이전 계약 이력 (같은 달 반복 채용 · 연내 재채용 · 동일 교육청 타교 경력) */
    var hist = (a.hist || []).map(function (h) {
      h = h || {};
      var hs = h.start || '', he = h.end || '', hd = Math.max(0, Math.floor(pNum(h.days)));
      var hdays = (hs && he && diffDays(hs, he) >= 0) ? diffDays(hs, he) + 1 : hd;
      return { school: String(h.school || '').trim(), start: hs, end: he, days: hdays, weekly: Math.max(0, pNum(h.weekly)), paid: Math.max(0, pNum(h.paid)) };
    }).filter(function (h) { return h.days > 0 || h.paid > 0; });
    var histDays = hist.reduce(function (s, h) { return s + h.days; }, 0);
    var histPaid = hist.reduce(function (s, h) { return s + h.paid; }, 0);

    var cp = valid ? calendarPeriod(start, end) : null;
    var months = cp ? cp.months : 0;
    var remDays = cp ? cp.remainderDays : 0;
    var totalDays = valid ? diffDays(start, end) + 1 : 0;
    /* 이전 계약은 이력 표(hist) 한 곳의 행 입력만으로 합산한다 — 중복 단건 입력란(개월·일·기지급액) 없음 */
    var prevPaid = histPaid;
    var combinedMonths = months;
    var combinedDays = remDays + histDays;
    while (combinedDays >= 30) { combinedMonths += 1; combinedDays -= 30; }
    var hasPrior = histDays > 0;
    var totalContractDays = totalDays + histDays;
    var weightedWeekly = weekly;
    if (histDays > 0 && totalContractDays > 0) {
      var hwSum = totalDays * weekly;
      hist.forEach(function (h) { var w = h.weekly > 0 ? h.weekly : weekly; hwSum += h.days * w; });
      weightedWeekly = Math.round((hwSum / totalContractDays) * 100) / 100;
    }
    var weightedPWh = Math.min(weightedWeekly, 40);

    /* 1) 공정수당 — 직접고용 1년 미만 기간제(일급제·일용 대체인력, 만 60세 이상 단기근로자 포함) */
    var allow = { eligible: false, amount: 0, totalAmount: 0, bracket: '', calc: '', reason: '', status: '', badge: '', checkNote: '', paidPrev: prevPaid, hasPrior: hasPrior, histDays: histDays, totalContractDays: totalContractDays };
    if (!valid) { allow.status = 'invalid'; allow.reason = '계약 시작일·종료일을 입력하면 공정수당을 계산합니다.'; }
    else if (end < '2027-01-01') { allow.status = 'before'; allow.reason = '마지막 근무일(' + fmtK(end) + ')이 2026. 12. 31. 이전이라 공정수당 지급 대상이 아닙니다. 퇴직 시점이 2027. 1. 1. 이후인 기간제 노동자부터 적용됩니다(1. 1. 퇴직이어도 12. 31.이 마지막 근무일이면 미대상).'; }
    else if (isOutsourced) { allow.status = 'outsourced'; allow.reason = '공정수당 비대상 — 위탁·용역업체 소속(프리랜서 3.3% 등)은 공공부문 직접고용이 아닙니다.'; }
    else if (isIndefinite) { allow.status = 'indefinite'; allow.reason = '공정수당 비대상 — 무기계약직은 계약기간 1년 미만 기간제 노동자가 아닙니다.'; }
    else if (exitReason === 'resign_long') { allow.status = 'resign_long'; allow.reason = '근로계약이 1년 이상이었으나 임의 사직 등 퇴직으로 1년 미만 근무한 경우에는 공정수당을 지급하지 않습니다(지급 요령 Ⅲ.1).'; }
    else if (exitReason === 'convert') { allow.status = 'convert'; allow.reason = '1년 이상 장기계약 전환 등으로 기존 근로계약이 계속 근로로 인정되어 퇴직금을 지급받는 경우에는 공정수당을 지급하지 않습니다(퇴직금 지급 대상).'; }
    else if (months >= 12) { allow.status = 'long'; allow.reason = '근로계약 기간이 1년(12개월) 이상(' + monthsLabel(months, remDays) + ')이므로 공정수당 지급 대상이 아닙니다 — 퇴직금 지급 대상.'; }
    else if (combinedMonths > 12) { allow.status = 'combined_long'; allow.reason = '연내 합산 기간이 ' + monthsLabel(combinedMonths, combinedDays) + '으로 12개월을 초과하여 공정수당 지급표 대상이 아닙니다 — 퇴직금 지급 대상 여부를 확인하세요.'; }
    else {
      allow.eligible = true;
      var table = FAIR.allowanceTable || [];
      var under1m = combinedMonths < 1;
      if (under1m) {
        var d = parseISO(end);
        var dim = d ? daysInMonth(d.getFullYear(), d.getMonth()) : 30;
        var raw = (FAIR.allowanceBaseUnder1Month || 382000) / dim * totalContractDays * (weightedPWh / 40);
        allow.totalAmount = trunc10(raw);
        allow.bracket = '1개월 미만(2개월 미만 구간 일할계산)';
        allow.calc = '(' + comma(FAIR.allowanceBaseUnder1Month || 382000) + '원 ÷ ' + dim + '일(마지막 근무일이 속한 달의 총일수) × ' + totalContractDays + '일' + (histDays > 0 ? '(이번 ' + totalDays + '일 + 이전 계약 합산 ' + histDays + '일)' : '') + ')' + (weightedWeekly !== 40 ? ' × (' + weightedWeekly + '시간 ÷ 40시간)' : '') + ' = ' + comma(allow.totalAmount) + '원 (10원 미만 절사)';
      } else {
        var b = null;
        for (var i = 0; i < table.length; i++) { if (combinedMonths < table[i].max) { b = table[i]; break; } }
        if (!b) b = table[table.length - 1];
        allow.totalAmount = Math.floor(b.amount * (weightedPWh / 40));
        allow.bracket = b.label;
        allow.calc = comma(b.amount) + '원(1주 40시간 기준)' + (weightedWeekly !== 40 ? ' × (' + weightedWeekly + '시간 ÷ 40시간 = ' + Math.round(weightedPWh / 40 * 100) + '%)' : '') + ' = ' + comma(allow.totalAmount) + '원' + (weightedWeekly !== 40 ? ' (원단위 절사)' : '');
        if (hasPrior) allow.calc = '연내 합산 ' + monthsLabel(combinedMonths, combinedDays) + ' → ' + allow.calc;
      }
      allow.amount = Math.max(0, allow.totalAmount - prevPaid);
      if (prevPaid > 0) allow.calc += ' · 기지급 ' + comma(prevPaid) + '원 차감 → 이번 지급 ' + comma(allow.amount) + '원';
      if (isLecturer) {
        allow.status = 'check';
        allow.checkNote = '기관 지침 별도 확인(조건 충족 시 대상)';
        allow.reason = allow.checkNote + ' — 정규 교원 결원 시간강사는 교육청 세부 지침 확인이 필요합니다. 금액은 조건 충족 시 기준으로 표시합니다.';
      } else if (isDaily) {
        allow.status = 'eligible';
        allow.badge = '일급제·일용 대체인력 — 공공부문 직접고용 1년 미만이면 지급 대상';
      } else if (isUltraForm) {
        allow.status = 'eligible';
        allow.badge = '초단시간 기간제 — 공공부문 직접고용 1년 미만이면 지급 대상(소정근로시간 비례)';
      } else if (senior) {
        allow.status = 'eligible';
        allow.badge = '정년퇴직 후 재취업 만 60세 이상 단기근로자 — 직접고용 1년 미만이면 공정수당 지급 대상';
      } else {
        allow.status = 'eligible';
      }
    }

    /* 2) 2027년 적정임금 보전액 — 공정수당과 독립 판정 (직접고용 기간제 전부, 1년 이상 계약자 포함) */
    var payMode = a.payMode === 'monthly' ? 'monthly' : 'hourly';
    var curHourly = Math.max(0, pNum(a.currentHourly));
    var curMonthlyIn = Math.max(0, pNum(a.currentMonthly));
    var curMonthly = payMode === 'monthly' ? curMonthlyIn : Math.round(curHourly * monthlyHours);
    var hasWage = payMode === 'monthly' ? curMonthlyIn > 0 : curHourly > 0;
    var adequateMonthly = monthlyHours > 0 ? trunc10(ADQ * monthlyHours) : 0;
    var adequateStatus = 'inactive', adequateReason = '';
    if (!valid) { adequateStatus = 'invalid'; adequateReason = '계약 기간을 입력하면 적정임금을 판정합니다.'; }
    else if (isOutsourced) { adequateStatus = 'outsourced'; adequateReason = '위탁·용역업체 소속(프리랜서 3.3% 등) — 공공부문 직접고용 기간제가 아니므로 적정임금 비대상'; }
    else if (isIndefinite) { adequateStatus = 'indefinite'; adequateReason = '무기계약직 — 적정임금 비대상(기간제 노동자 대상)'; }
    else if (end < '2027-01-01') { adequateStatus = 'before'; adequateReason = '2027. 1. 1. 시행 전 종료된 계약 — 2027년 적정임금 해당 없음'; }
    else if (!hasWage || monthlyHours <= 0) { adequateStatus = 'nowage'; adequateReason = '현재 시급(또는 월 정액임금)을 입력하면 보전액을 계산합니다.'; }
    else { adequateStatus = 'applicable'; }
    var adequateApplicable = adequateStatus === 'applicable';
    var adequateGap = adequateApplicable ? Math.max(0, adequateMonthly - curMonthly) : 0;
    var curHourlyEquiv = monthlyHours > 0 ? Math.floor(curMonthly / monthlyHours) : curHourly;
    var effHourly = Math.max(ADQ, payMode === 'hourly' ? curHourly : curHourlyEquiv);
    var adequate = {
      applicable: adequateApplicable, status: adequateStatus, reason: adequateReason,
      monthlyHours: monthlyHours, adequateMonthly: adequateMonthly,
      curMonthly: curMonthly, curHourlyEquiv: curHourlyEquiv, gap: adequateGap, effHourly: effHourly,
      hourlyBelow: adequateApplicable && adequateGap > 0,
      checkNote: adequateApplicable && isLecturer ? '기관 지침 별도 확인(조건 충족 시 대상)' : ''
    };

    /* 3) 연차휴가미사용수당 */
    var unusedDays = Math.max(0, pNum(a.unusedDays));
    var leavePay = trunc10(effHourly * dailyAvg * unusedDays);
    var leave = { unusedDays: unusedDays, dailyAvg: dailyAvg, hourly: effHourly, pay: leavePay };

    /* 4) 초단시간(주 15시간 미만) 주휴·연차수당 — 독립 판정 */
    var isUltra = weekly > 0 && weekly < 15;
    var ultraApplyFrom = orgType === 'school' ? '2027-03-01' : '2027-01-01';
    var ultraApplied = valid && end >= ultraApplyFrom;
    var ultraExcluded = !directHire;
    var ultra = {
      isUltra: isUltra, applyFrom: ultraApplyFrom, applied: ultraApplied && !ultraExcluded, excluded: ultraExcluded,
      excludeReason: isOutsourced ? '위탁·용역업체 소속 — 초단시간 주휴·연차수당 비대상' : (isIndefinite ? '무기계약직 초단시간 — 적용 제외' : ''),
      dailyAvg: dailyAvg, rate: effHourly, ownRate: (payMode === 'hourly' ? curHourly : curHourlyEquiv) > ADQ,
      weeklyPay: isUltra ? trunc10(effHourly * dailyAvg) : 0,
      leavePay: isUltra ? trunc10(effHourly * dailyAvg * unusedDays) : 0,
      verifyNote: '⚠️ 강원교육청 세부 지침 원문 별도 확인 필요'
    };

    /* 5) 1년 이상 계약자 퇴직금 지급 요건 (별도 카드) */
    var retireShow = valid && (months >= 12 || combinedMonths >= 12 || exitReason === 'resign_long' || exitReason === 'convert');
    var retireYearOk = valid && (months >= 12 || combinedMonths >= 12);
    var retireHoursOk = weekly >= 15;
    var retire = {
      show: retireShow, yearOk: retireYearOk, hoursOk: retireHoursOk,
      eligible: retireShow && retireYearOk && retireHoursOk && directHire,
      weekly: weekly, months: months, combinedMonths: combinedMonths, combinedDays: combinedDays,
      directHire: directHire, reason: !directHire ? (isOutsourced ? '위탁·용역업체 소속 — 퇴직금은 소속 업체에서 확인' : '무기계약직 — 근로자퇴직급여 보장법 요건은 같음(기관 확인)') : ''
    };

    return {
      a: a, valid: valid, start: start, end: end, totalDays: totalDays, months: months, remDays: remDays,
      combinedMonths: combinedMonths, combinedDays: combinedDays, hasPrior: hasPrior,
      weekly: weekly, weeklyInput: weeklyIn, pWh: pWh, weightedWeekly: weightedWeekly, weightedPWh: weightedPWh,
      workDays: workDays, dailyAvg: dailyAvg, monthlyHours: monthlyHours,
      orgType: orgType, exitReason: exitReason, empForm: empForm, directHire: directHire,
      isDaily: isDaily, isLecturer: isLecturer, isOutsourced: isOutsourced, isIndefinite: isIndefinite,
      senior: senior, segs: segs, validSegs: validSegs, segNote: segNote,
      hist: hist, histDays: histDays, histPaid: histPaid, totalContractDays: totalContractDays, paidPrev: prevPaid,
      allow: allow, adequate: adequate, leave: leave, ultra: ultra, retire: retire,
      timeline: { applied2027: valid && end >= '2027-01-01', ultraFrom: ultraApplyFrom }
    };
  }

  /* 탭6-2 주휴일·주휴수당 판정기 (4주 평균 15시간 · 7일 미만 검증 · 근로기준법 시행령 별표 2 주휴시간) */
  function weeklyHolidayCalc(w) {
    w = w || {};
    var FAIR = (window.GWHiringData && window.GWHiringData.FAIR) || {};
    var ADQ = FAIR.adequateHourly2027 || 12626;
    var hours = (w.hours || []).map(function (h) { return Math.max(0, pNum(h)); });
    if (hours.length < 7) { for (var hi = hours.length; hi < 7; hi++) hours.push(0); }
    var weekly = hours.reduce(function (s, h) { return s + h; }, 0);
    var workDays = hours.filter(function (h) { return h > 0; }).length;
    var avg4wManual = (w.avg4w !== '' && w.avg4w != null);
    var avg4w = avg4wManual ? Math.max(0, pNum(w.avg4w)) : weekly;
    var start = w.start || '', end = w.end || '';
    var hasRange = !!(start && end && diffDays(start, end) >= 0);
    var weekLen = hasRange ? diffDays(start, end) + 1 : 0;
    var over7 = hasRange && weekLen >= 7;
    var holidayIso = '';
    if (hasRange) {
      for (var i = 0; i < Math.min(weekLen, 14); i++) {
        var iso = addDays(start, i);
        if (weekday(iso) === 0) { holidayIso = iso; break; }
      }
    }
    var absentDays = Math.max(0, Math.floor(pNum(w.absentDays)));
    var fullAttendance = absentDays === 0;
    var kept = !!w.keptThroughHoliday;
    var nextWeekWork = !!w.nextWeekWork;
    var over15 = avg4w >= 15;
    var weeklyOver15 = weekly >= 15;
    var rateIn = Math.max(0, pNum(w.hourlyRate));
    var useAdequate = w.useAdequate !== false;
    var rate = useAdequate ? Math.max(rateIn, ADQ) : rateIn;
    var dailyAvg = workDays > 0 ? Math.round((weekly / workDays) * 10) / 10 : 0;
    /* 근로기준법 시행령 [별표 2] 단시간 근로자 주휴시간 = (4주간 총 소정근로시간) ÷ (4주간 통상근로자 총 소정근로일수 20일) = 주 소정근로시간 ÷ 40 × 8 (= 주 ÷ 5) */
    var holidayHours = weekly > 0 ? Math.round((weekly / 40 * 8) * 100) / 100 : 0;
    var eligible = hasRange && over7 && over15 && fullAttendance && kept;
    var pay = eligible ? trunc10(rate * holidayHours) : 0;
    var orgType = w.orgType === 'school' ? 'school' : 'institution';
    var ultraFrom = orgType === 'school' ? '2027-03-01' : '2027-01-01';
    var refIso = holidayIso || end || '';
    var ultraApplied = !!refIso && refIso >= ultraFrom;
    var isUltra = avg4w > 0 && !over15;
    return {
      w: w, hours: hours, weekly: weekly, workDays: workDays, start: start, end: end, hasRange: hasRange, weekLen: weekLen,
      over7: over7, avg4w: avg4w, avg4wManual: avg4wManual, over15: over15, weeklyOver15: weeklyOver15,
      holidayIso: holidayIso, absentDays: absentDays, fullAttendance: fullAttendance, kept: kept, nextWeekWork: nextWeekWork,
      rateIn: rateIn, useAdequate: useAdequate, rate: rate, dailyAvg: dailyAvg, holidayHours: holidayHours,
      eligible: eligible, pay: pay, canStillPay: eligible || false,
      isUltra: isUltra, ultraFrom: ultraFrom, ultraApplied: ultraApplied, orgType: orgType,
      ultraWeekly: isUltra ? trunc10(rate * dailyAvg) : 0,
      ultraVerifyNote: '⚠️ 강원교육청 세부 지침 원문 별도 확인 필요'
    };
  }

  /* 탭5-1 급여 명세 요약(인쇄·복사용 문서 모델) */
  function buildPayrollSlip(c, org, monthLabel) {
    var m = [];
    m.push({ t: 'title', text: '교육공무직 급여 명세서' });
    m.push({ t: 'sub', text: (org || '기관(학교)명') + (monthLabel ? ' · ' + monthLabel : '') + ' · ' + (c.job || '직종') + ' (' + (c.empType || '상시') + ') · 참고용' });
    m.push({ t: 'table', widths: [24, 76], rowLabel: true, rows: [
      ['기본급', comma(c.base) + '원'],
      ['근속수당', comma(c.servicePay) + '원 (' + c.serviceYears + '년 × ' + comma(41000) + '원)'],
      ['정액급식비', comma(c.meal) + '원'],
      ['직무수당', comma(c.duty) + '원'],
      ['위험수당', comma(c.risk) + '원'],
      ['가족수당', comma(c.family) + '원 (배우자 ' + comma(c.spouse) + ' + 부양 ' + comma(c.dep) + ' + 자녀 ' + comma(c.ch1 + c.ch2 + c.ch3) + ' — 적정임금 산입 제외)'],
      ['적정임금 보전액', c.adequateApplicable ? (comma(c.adequateGap) + '원 (적정임금 월 ' + comma(c.adequateTarget != null ? c.adequateTarget : c.adequateMonthly) + '원 − 산입 월임금 ' + comma(c.fixedMonthly) + '원)') : (c.isFixedTerm && !c.adequatePeriodOk ? '0원 (2027. 1. 1. 시행 전 — 보전액 0원)' : '해당 없음')],
      ['연장근로수당', comma(c.otPay) + '원 (' + comma(c.hourlyForOt) + '원 × 1.5 × ' + c.otHours + '시간)'],
      ['지급 합계', comma(c.gross) + '원'],
      ['국민연금', comma(c.ins.pension) + '원 (' + c.insYear + '년 ' + c.rates.pension + '%)'],
      ['건강보험', comma(c.ins.health) + '원 (' + c.rates.health + '%)'],
      ['장기요양보험', comma(c.ins.ltc) + '원 (' + c.rates.ltc + '%)'],
      ['고용보험', comma(c.ins.employment) + '원 (' + c.rates.employment + '%)'],
      ['소득세', comma(c.tax) + '원'],
      ['지방소득세', comma(c.localTax) + '원'],
      ['공제 합계', comma(c.totalDeduct) + '원'],
      ['실수령액', comma(c.net) + '원']
    ] });
    m.push({ t: 'p', text: '○ 주 소정근로시간 ' + comma(c.weeklyHours) + '시간 · 월 임금 산정시간 ' + comma(c.monthlyHours) + '시간 · 통상시급(적정임금 반영) ' + comma(c.hourlyForOt) + '원' });
    if (c.prorate && c.prorate.applied) m.push({ t: 'p', text: '○ 일할 계산(' + c.empType + '): ' + c.prorate.note });
    m.push({ t: 'p', text: '○ 소득세 안내: ' + c.taxNote });
    m.push({ t: 'small', text: '4대보험료는 ' + c.insYear + '년 근로자 부담 요율(국민연금 ' + c.rates.pension + '%·건강보험 ' + c.rates.health + '%·장기요양 ' + c.rates.ltc + '%·고용보험 ' + c.rates.employment + '%)에 지급 합계를 곱한 간이 계산이며, 실제 고지액은 공단 고지액(보수월액·기준소득월액)을 우선 확인하세요. 기본급·수당은 2026년 보수 기준 참고값(2027년 집단임금교섭 확정 전)입니다. 모든 계산·문서 생성은 브라우저 안에서만 처리되었습니다.' });
    return m;
  }

  window.GWDoc = {
    escHtml: escHtml, escXml: escXml,
    calendarMonths: calendarMonths, calendarPeriod: calendarPeriod, monthsAtLeast: monthsAtLeast, calendarMonthsExact: calendarMonthsExact,
    modelToSheetHtml: modelToSheetHtml, modelsToSheetsHtml: modelsToSheetsHtml, modelToHtmlInner: modelToHtmlInner,
    modelToDocFile: modelToDocFile, modelToDocxU8: modelToDocxU8, modelToHwpxU8: modelToHwpxU8,
    modelToPlainText: modelToPlainText, modelToAoa: modelToAoa, buildXlsxU8: buildXlsxU8,
    buildXlsxSheetsU8: buildXlsxSheetsU8,
    NB_BATCH_COLUMNS: NB_BATCH_COLUMNS,
    buildNeulbomBatchTemplateXlsxU8: buildNeulbomBatchTemplateXlsxU8,
    parseNeulbomBatchWorkbook: parseNeulbomBatchWorkbook,
    buildNeulbomBatchSummaryXlsxU8: buildNeulbomBatchSummaryXlsxU8,
    zipStore: zipStore, u8ToBase64: u8ToBase64,
    typeLabel: typeLabel, typeShort: TYPE_SHORT,
    buildTeacherContract: buildTeacherContract, buildPayslip: buildPayslip,
    buildStaffPlan: buildStaffPlan, buildStaffNotice: buildStaffNotice, buildStaffDraft: buildStaffDraft,
    staffContractInfo: staffContractInfo, buildStaffContract: buildStaffContract, buildPanelPledge: buildPanelPledge,
    buildDisqualConfirm: buildDisqualConfirm, buildExclusionCheck: buildExclusionCheck,
    neulbomCalc: neulbomCalc, laborInsCalc: laborInsCalc, buildNeulbomContract: buildNeulbomContract, buildNeulbomPledge: buildNeulbomPledge, buildNeulbomPledgeParts: buildNeulbomPledgeParts, buildNeulbomPay: buildNeulbomPay,
    buildNeulbomNotice: buildNeulbomNotice, buildNeulbomEval: buildNeulbomEval,
    fairStaffCalc: fairStaffCalc, buildFairGuide: buildFairGuide, workDayCount: workDayCount,
    substituteCalc: substituteCalc, buildSubNotice: buildSubNotice, buildSubContract: buildSubContract,
    buildSubAppoint: buildSubAppoint, buildSubRelease: buildSubRelease, buildSubPayReq: buildSubPayReq, buildSubForm: buildSubForm,
    payrollMonthlyHours: payrollMonthlyHours, payrollInsuranceYear: payrollInsuranceYear, payrollCalc: payrollCalc,
    payrollBatchRowCalc: payrollBatchRowCalc, leaveRetireCalc: leaveRetireCalc, buildPayrollSlip: buildPayrollSlip,
    allowanceCalc: allowanceCalc, weeklyHolidayCalc: weeklyHolidayCalc
  };
})();
