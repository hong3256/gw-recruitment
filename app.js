/* =====================================================================
   강원특별자치도교육청 채용 통합 길잡이 — app.js
   탭1. 시간강사·기간제 교원 채용 길잡이 (2026 강원 지침)
   탭2. 교육공무직 채용공고 생성기 (강원도 공정채용 지침 2026. 12.)
   모든 입력·계산·문서 생성은 이 브라우저 안에서만 처리됩니다.
   ===================================================================== */
(function () {
  'use strict';

  var D = window.GWHiringData;
  var U = window.GWUtil;
  var DOC = window.GWDoc;
  var esc = DOC.escHtml;

  var LS_KEY = 'gwhub.institution.v1';
  var SCHOOL_LS_KEY = 'gwhub.school.v1';
  /* 공통 학교정보(6개 탭 공유 · localStorage 자동 저장). 근로자·강사 개인정보는 여기에 넣지 않는다. */
  var SCHOOL_FIELDS = ['schoolName', 'schoolAddress', 'schoolPhone', 'headTitle'];
  var schoolInfo = { schoolName: '', schoolAddress: '', schoolPhone: '', headTitle: '' };
  var TEACHER_TO_SCHOOL = { schoolName: 'schoolName', schoolAddress: 'schoolAddress', schoolPhone: 'schoolPhone', headTitle: 'headTitle' };
  var STAFF_TO_SCHOOL = { org: 'schoolName', orgAddr: 'schoolAddress', phone: 'schoolPhone', headTitle: 'headTitle' };
  var NB_TO_SCHOOL = { org: 'schoolName', orgAddr: 'schoolAddress', orgPhone: 'schoolPhone', headTitle: 'headTitle' };
  var TODAY = U.toISO(new Date());

  function el(id) { return document.getElementById(id); }
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function setPath(obj, path, val) {
    var parts = path.split('.'), o = obj;
    for (var i = 0; i < parts.length - 1; i++) { o = o[parts[i]]; if (!o) return; }
    o[parts[parts.length - 1]] = val;
  }
  function getPath(obj, path) {
    var parts = path.split('.'), o = obj;
    for (var i = 0; i < parts.length; i++) { if (o == null) return undefined; o = o[parts[i]]; }
    return o;
  }
  function readInput(tg) {
    if (tg.type === 'checkbox') return tg.checked;
    if (tg.type === 'radio') return tg.checked ? tg.value : undefined;
    if (tg.type === 'number') return tg.value === '' ? '' : Number(tg.value);
    return tg.value;
  }
  function downloadU8(name, u8, mime) {
    var blob = new Blob([u8], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 400);
  }
  function downloadText(name, text, mime) {
    downloadU8(name, new TextEncoder().encode(text), mime);
  }
  function toast(msg, kind) {
    var wrap = el('toast-wrap');
    var d = document.createElement('div');
    d.className = 'toast ' + (kind || '');
    d.textContent = msg;
    wrap.appendChild(d);
    setTimeout(function () { d.classList.add('show'); }, 10);
    setTimeout(function () { d.classList.remove('show'); setTimeout(function () { d.remove(); }, 300); }, 2600);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /* ---------- A4 인쇄: 인쇄용 시트를 A4 세로에 꽉 차게 맞춘다 ----------
     · 인쇄 직전에 화면 밖(A4 인쇄 폭 194mm)에 시트를 펼쳐 높이를 재면서
       인쇄 배율(--pz, .doc-sheet.pf 의 글자 크기 = 10.2pt × 배율)을 정한다.
     · 한 장에 들어가는 서류는 한 장 높이의 95.5%까지 키워(최대 1.5배) 꽉 채우고,
       날짜·서명·발신명의 블록(.doc-foot)을 쪽 아래에 고정한다.
     · 여러 쪽 서류는 쪽 나눔을 미리 계산(표 행·서명 블록은 잘리지 않는다는 규칙 반영)해서
       끝에 몇 줄만 걸쳐 빈 쪽이 생기면 0.85배까지 줄여 앞 쪽수에 맞추고,
       마지막 쪽이 비면 1.18배까지 키워 채운다.
     · 바꾸는 것은 인쇄용 CSS(--pz 배율 · .pf-one)뿐 — 화면·계산·내용은 그대로다. */
  var PRINT_PAGE_MM = 279;        /* A4 세로 297mm - 상하 여백 8mm×2 (여유 2mm) */
  var PRINT_SIM_MM = 273;         /* 쪽 나눔 계산용 높이(여유 8mm) */
  var PRINT_FILL_RATIO = 0.955;   /* 한 장에 맞출 때 채우는 높이 비율 */
  var PRINT_MAX_UP = 1.5;         /* 한 장 서류를 키울 수 있는 최대 배율 */
  var PRINT_MIN_DOWN = 0.85;      /* 빈 쪽을 없애려고 줄일 수 있는 최소 배율 */
  var PRINT_MAX_GROW = 1.18;      /* 여러 쪽 서류의 빈 마지막 쪽을 채우려고 키우는 최대 배율 */

  function printSheetMm(sh) { return sh.getBoundingClientRect().height * (25.4 / 96); }
  /* flex=true 면 서명 블록을 쪽 아래에 고정한(flex) 배치로 높이를 잰다. 측정 중에는 최소 높이를 끈다. */
  function measurePrintSheet(sh, z, flex) {
    sh.classList.toggle('pf-one', !!flex);
    sh.classList.toggle('pf-meas', !!flex);
    sh.style.setProperty('--pz', String(z));
    return printSheetMm(sh);
  }
  /* 높이가 targetMm 이하가 되는 가장 큰 배율(lo~hi 사이) */
  function maxZoomForPrint(sh, flex, targetMm, lo, hi) {
    if (measurePrintSheet(sh, lo, flex) > targetMm) return 0;
    if (measurePrintSheet(sh, hi, flex) <= targetMm) return hi;
    for (var i = 0; i < 14; i++) {
      var mid = (lo + hi) / 2;
      if (measurePrintSheet(sh, mid, flex) <= targetMm) lo = mid; else hi = mid;
    }
    return lo;
  }

  /* 쪽 나눔 미리 계산: 블록 배치로 펼친 시트에서
     · 표는 행 단위로 나뉘고(머리글 줄은 다음 쪽에 반복)
     · .doc-foot(서명·날짜 묶음)과 h2+다음 블록은 통째로 다음 쪽으로
     · 문단(p)은 줄 단위로 이어지되 외톨이 줄·과부 줄(2줄) 규칙을 따른다고 보고
     실제 쪽수를 어림한다. */
  function simulatePrintPages(sh, pageMm) {
    var k = 25.4 / 96;
    var st = sh.getBoundingClientRect().top;
    var kids = Array.prototype.slice.call(sh.children);
    var units = [];
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (!c || c.nodeType !== 1) continue;
      var r = c.getBoundingClientRect();
      var top = (r.top - st) * k, bot = (r.bottom - st) * k;
      if (c.classList.contains('doc-foot')) { units.push({ k: 'atomic', top: top, h: bot - top }); continue; }
      if (c.tagName === 'TABLE') {
        var rows = c.querySelectorAll('tr');
        var heads = c.querySelectorAll('thead tr');
        var headH = 0;
        for (var hr = 0; hr < heads.length; hr++) headH += heads[hr].getBoundingClientRect().height * k;
        for (var ri = 0; ri < rows.length; ri++) {
          if (Array.prototype.indexOf.call(heads, rows[ri]) >= 0) continue;
          var rr = rows[ri].getBoundingClientRect();
          units.push({ k: 'row', top: (rr.top - st) * k, h: rr.height * k, headH: headH });
        }
        continue;
      }
      if (c.tagName === 'H2' && kids[i + 1]) {
        var nb = kids[i + 1].getBoundingClientRect();
        units.push({ k: 'atomic', top: top, h: (nb.bottom - r.top) * k });
        i++;
        continue;
      }
      if (c.tagName === 'P') {
        var rng = document.createRange();
        rng.selectNodeContents(c);
        var rects = Array.prototype.slice.call(rng.getClientRects()).filter(function (q) { return q.height > 0.5; });
        rng.detach && rng.detach();
        if (rects.length >= 2) {
          units.push({
            k: 'lines', top: top, h: bot - top,
            lines: rects.map(function (q) { return [(q.top - st) * k, (q.bottom - st) * k]; })
          });
          continue;
        }
        units.push({ k: 'atomic', top: top, h: bot - top });
        continue;
      }
      units.push({ k: 'atomic', top: top, h: bot - top });
    }
    var pageIdx = 0, shift = 0;
    for (var u = 0; u < units.length; u++) {
      var un = units[u];
      var pageEnd = (pageIdx + 1) * pageMm;
      if (un.k === 'lines') {
        var lines = un.lines, L = lines.length, pos = 0, guard = 0;
        while (guard++ < 60) {
          pageEnd = (pageIdx + 1) * pageMm;
          if (lines[L - 1][1] - shift <= pageEnd + 0.01) break;   /* 남은 줄이 이 쪽에 다 들어감 */
          var fit = 0;
          for (var j = pos; j < L; j++) { if (lines[j][1] - shift <= pageEnd + 0.01) fit++; else break; }
          if (fit >= 2 && (L - pos - fit) >= 2) {
            /* 줄 단위로 나눠 이어짐 */
            pos += fit; pageIdx++; shift = lines[pos][0] - pageIdx * pageMm;
          } else {
            /* 외톨이·과부 줄 규칙: 남은 줄 전체를 다음 쪽으로 */
            pageIdx++; shift = lines[pos][0] - pageIdx * pageMm;
          }
        }
        continue;
      }
      var visTop = un.top - shift;
      if (visTop + un.h <= pageEnd + 0.01) continue;
      if (un.k === 'row') {
        pageIdx++;
        shift = un.top - (pageIdx * pageMm + (un.headH || 0));
        continue;
      }
      pageIdx++;
      shift = un.top - pageIdx * pageMm;
    }
    return pageIdx + 1;
  }

  function fitPrintSheets(sheets) {
    var root = el('print-root');
    if (!root || !sheets.length) return;
    root.classList.add('pm');   /* 화면 밖 A4 인쇄 폭(194mm)으로 미리 배치해 높이 측정 */
    try { fitPrintSheetsIn(root, sheets); } finally { root.classList.remove('pm'); }
  }

  function fitPrintSheetsIn(root, sheets) {
    sheets.forEach(function (sh) {
      sh.classList.remove('pf-one', 'pf-meas');
      sh.style.setProperty('--pz', '1');
      var wb = printSheetMm(sh);
      if (!(wb > 0)) return;
      var z = 1, onePage = false;
      var simAt = function (zz) {
        sh.classList.remove('pf-one', 'pf-meas');
        sh.style.setProperty('--pz', String(zz));
        return simulatePrintPages(sh, PRINT_SIM_MM);
      };
      if (wb <= PRINT_PAGE_MM * 1.003) {
        /* 블록 배치로 한 장에 들어감 → 서명 블록 고정(flex) 배치로 다시 잰다.
           (flex에서는 문단 여백이 합쳐지지 않아 조금 더 높다) */
        var hf1 = measurePrintSheet(sh, 1, true);
        if (hf1 <= PRINT_PAGE_MM * 1.003) {
          onePage = true;
          z = maxZoomForPrint(sh, true, PRINT_PAGE_MM * PRINT_FILL_RATIO, 1, PRINT_MAX_UP);
          if (z < 1) z = 1;
        } else {
          /* flex 배치로는 살짝 넘침 → 조금 줄여 한 장 + 서명 블록 아래 고정 */
          var zf = maxZoomForPrint(sh, true, PRINT_PAGE_MM * PRINT_FILL_RATIO, PRINT_MIN_DOWN, 1);
          if (zf >= PRINT_MIN_DOWN) { z = zf; onePage = true; }
        }
      }
      if (!onePage) {
        var basePages = simAt(1);
        if (basePages > 1) {
          /* 1) 살짝 줄여서 쪽을 하나 줄일 수 있으면 줄인다 */
          var targetPages = basePages - 1;
          var zShrink = 0;
          if (simAt(PRINT_MIN_DOWN) <= targetPages) {
            var lo = PRINT_MIN_DOWN, hi = 1;
            for (var i = 0; i < 10; i++) {
              var mid = (lo + hi) / 2;
              if (simAt(mid) <= targetPages) lo = mid; else hi = mid;
            }
            zShrink = lo * 0.992;   /* 예측 경계에서 살짝 물러나게 */
          }
          if (zShrink) {
            if (targetPages === 1) {
              /* 한 장으로 접힘 → 서명 블록 고정(flex) 배치로 다시 맞춤 */
              var z1 = maxZoomForPrint(sh, true, PRINT_PAGE_MM * PRINT_FILL_RATIO, PRINT_MIN_DOWN, zShrink);
              if (z1 >= PRINT_MIN_DOWN) { z = z1; onePage = true; } else { z = 1; }
            } else {
              z = zShrink;
            }
          } else {
            /* 2) 쪽수는 그대로 두고 마지막 쪽이 덜 비도록 조금 키운다 */
            var zg = maxZoomForPrintSim(sh, simAt, basePages, 1, PRINT_MAX_GROW);
            if (zg > 1) z = zg * 0.995;
          }
        }
      }
      z = Math.floor(z * 1000) / 1000;
      if (z < PRINT_MIN_DOWN) z = PRINT_MIN_DOWN;
      if (onePage) {
        measurePrintSheet(sh, z, true);
        sh.classList.remove('pf-meas');
      } else {
        sh.classList.remove('pf-one', 'pf-meas');
        sh.style.setProperty('--pz', String(z));
      }
    });
  }

  /* 쪽수(simAt)가 maxPages 이하인 가장 큰 배율 */
  function maxZoomForPrintSim(sh, simAt, maxPages, lo, hi) {
    if (simAt(lo) > maxPages) return 0;
    if (simAt(hi) <= maxPages) return hi;
    for (var i = 0; i < 10; i++) {
      var mid = (lo + hi) / 2;
      if (simAt(mid) <= maxPages) lo = mid; else hi = mid;
    }
    return lo;
  }

  function printRootHtml(html) {
    var root = el('print-root');
    root.innerHTML = html;
    var sheets = qsa('.doc-sheet', root);
    sheets.forEach(function (sh) { sh.classList.add('pf'); });
    try { fitPrintSheets(sheets); } catch (e) { /* 측정에 실패해도 기본 인쇄 스타일로 출력 */ }
    window.print();
  }

  /* =====================================================================
     상태
     ===================================================================== */
  var S = { tab: 'teacher', tSub: 'basic', sSub: 'org', teacher: null, staff: null, neulbom: null, substitute: null, payroll: null, allowance: null };
  var lastTeacherModels = { contract: [], payslip: [] };
  var lastStaffModels = { plan: [], notice: [], draft: '', contract: [], pledge: [], disq: [], exclusion: [], fair: [] };

  function defaultWeekHours(type) {
    return type === 'hourly' ? [3, 3, 3, 3, 3, 0, 0] : [8, 8, 8, 8, 8, 0, 0];
  }

  function teacherInsuranceRates(year) {
    var R = D.INSURANCE_RATES || {};
    var r = R[year] || R['2026'] || { employment: 0.9, pension: 4.75, health: 3.595, ltc: 0.4724 };
    return { employment: r.employment, pension: r.pension, health: r.health, ltc: r.ltc };
  }
  function insYearResolved(T) {
    if (T.insYear === '2026' || T.insYear === '2027') return T.insYear;
    var y = String(T.start || TODAY).slice(0, 4);
    return (D.INSURANCE_RATES && D.INSURANCE_RATES[y]) ? y : '2026';
  }
  function applyTeacherInsuranceYear(T) {
    if (!T.insYear) T.insYear = 'auto';
    var y = insYearResolved(T);
    if (T.insYearApplied === y) return false;
    T.rates = teacherInsuranceRates(y);
    T.insYearApplied = y;
    return true;
  }

  function defaultTeacher() {
    var start = U.addDays(TODAY, 1);
    var end = U.addDays(TODAY, 16);
    var y0 = String(start).slice(0, 4);
    return {
      start: start, end: end,
      level: '초등학교', city: '춘천시', area: '동면', schoolName: '',
      mode: 'hourly', subject: '', schoolAddress: '', schoolPhone: '',
      hourlyRate: 32000, rateManual: false, special: false,
      dailyRate: 130000, dailyManual: false,
      step: 9, monthlyPay: D.TEACHER_PAY_2026[8], payOverride: false,
      weekHours: defaultWeekHours('hourly'),
      rows: null,
      excludeRanges: [],
      lunchRate: 4970,
      rates: teacherInsuranceRates(y0),
      insYear: 'auto', insYearApplied: ((D.INSURANCE_RATES || {})[y0] ? y0 : '2026'),
      insOn: { employment: true, pension: false, health: false, ltc: false },
      taxMode: 'auto', taxAmount: 0,
      trunc10: true, fullAttend: true, skipHolidays: true,
      birthdate: '',
      sched: { notice: '', applyEnd: '', docPass: '', interview: '', finalPass: '' },
      schedAuto: true,
      checklist: {},
      empName: '', empBirth: '', bank: '', acct: '', payDay: '매월 17일',
      signDate: start, headTitle: '학교장',
      docView: 'contract',
      /* 채용계약서(공식 hwpx 양식) 조항 입력 — 세션에만 보관하고 localStorage에는 저장하지 않는다 */
      contractForm: 'auto', empAddr: '', reasonPerson: '', hireReason: '',
      reasonStart: '', reasonEnd: '', reasonPeriod: '', lawClause: '', lawReasonNote: '',
      resignNoticeDays: '', annualLeaveDays: '', sickDays: '',
      extStart: '', extEnd: '', extReason: '', extActualDays: '', reasonBlock: ''
    };
  }

  function defaultStaff() {
    var today = new Date();
    var y = today.getFullYear();
    var base = U.addDays(TODAY, 12); // 약 2주 뒤(평일로 보정)
    var noticeStart = U.prevBusinessDay(base);
    // 기본 일정: 공고일(월) 기준 +7일 마감 등(2027-01-04 전후)
    var d = {
      noticeStart: '2027-01-04', applyStart: '2027-01-05', applyEnd: '2027-01-11',
      docPass: '2027-01-13', interview: '2027-01-15', finalPass: '2027-01-19', hireStart: '2027-02-01'
    };
    if (y > 2027 || (y === 2027 && today.getMonth() >= 1)) {
      // 시간이 지난 뒤 열어도 일정이 과거가 되지 않도록 오늘 기준으로 재계산
      var ns = U.prevBusinessDay(U.addDays(TODAY, 10));
      d = {
        noticeStart: ns, applyStart: U.addDays(ns, 1), applyEnd: U.addDays(ns, 7),
        docPass: U.addDays(ns, 9), interview: U.addDays(ns, 11), finalPass: U.addDays(ns, 15),
        hireStart: U.addDays(ns, 25)
      };
    }
    var firstJob = D.STAFF_GROUPS['무기계약직종'][0];
    return {
      org: '', headTitle: '학교장', reception: '', noticeNo: '2027-01', orgAddr: '',
      phone: '', email: '', reserveRate: 20, wageYear: 2026, basis: D.STAFF_TEXT.basisDefault,
      jobGroup: '무기계약직종', job: firstJob.name, count: 1, reason: '',
      hireKind: 'general', examType: 'general', foreignCheck: false, panelCheck: false,
      contractType: '기간제', start: d.hireStart, end: U.addDays(U.addMonths(d.hireStart, 6), -1),
      hours: '주 40시간 (08:30~17:30, 월~금)', workplace: '', payText: '', duties: '', req: firstJob.req, pref: '',
      dates: d, changeNotice: false, changeDate: '',
      panelTotal: 3, panelExternal: 1,
      calMonth: d.noticeStart.slice(0, 7), calActive: 'noticeStart',
      docView: 'plan', saveNote: '',
      ps: { lecturer: false, sportsCoach: false, transportIncl: false, specialOp: false, oneOff: false, substitute: false, service: false },
      sc: defaultStaffContract()
    };
  }

  /* =====================================================================
     공통 학교정보 — localStorage 자동 저장 · 6개 탭 동기화
     저장 대상: 학교명 · 학교 주소 · 학교 전화 · 기관장 직위
     (근로자·강사 성명·생년월일·주소·연락처 등 개인정보는 저장하지 않는다)
     ===================================================================== */
  var SCHOOL_INPUT_SELECTORS = {
    schoolName: ['#tab-teacher [data-tf="schoolName"]', '#tab-staff [data-sf="org"]', '#tab-neulbom [data-nbf="org"]', '#tab-substitute [data-subf="org"]', '#tab-payroll [data-pf="org"]'],
    schoolAddress: ['#tab-teacher [data-tf="schoolAddress"]', '#tab-staff [data-sf="orgAddr"]', '#tab-staff [data-scf="orgAddr"]', '#tab-neulbom [data-nbf="orgAddr"]', '#tab-substitute [data-subf="orgAddr"]'],
    schoolPhone: ['#tab-teacher [data-tf="schoolPhone"]', '#tab-staff [data-sf="phone"]', '#tab-staff [data-scf="orgPhone"]', '#tab-neulbom [data-nbf="orgPhone"]', '#tab-substitute [data-subf="orgPhone"]'],
    headTitle: ['#tab-teacher [data-tf="headTitle"]', '#tab-staff [data-sf="headTitle"]', '#tab-neulbom [data-nbf="headTitle"]', '#tab-substitute [data-subf="headTitle"]']
  };
  var schoolRefreshTimer = null;

  function pickSchoolValues(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object') return out;
    SCHOOL_FIELDS.forEach(function (k) { if (typeof obj[k] === 'string') out[k] = obj[k]; });
    return out;
  }
  function readSchoolStorage() {
    try {
      var raw = localStorage.getItem(SCHOOL_LS_KEY);
      if (!raw) return null;
      return pickSchoolValues(JSON.parse(raw));
    } catch (e) { return null; }
  }
  function writeSchoolStorage() {
    try { localStorage.setItem(SCHOOL_LS_KEY, JSON.stringify(schoolInfo)); return true; } catch (e) { return false; }
  }

  /* 메모리 상태(6개 탭)에 공통 학교정보를 반영 */
  function applySchoolInfo(info) {
    if (!info) return;
    var T = S.teacher, s = S.staff, n = S.neulbom, u = S.substitute, sc = s && s.sc, pr = S.payroll;
    if (info.schoolName != null) {
      var newOrg = String(info.schoolName);
      if (s) {
        var oldOrg = s.org || '';
        s.org = newOrg;
        /* 접수처가 기관명 기본값('<기관명> 행정실')이면 함께 따라가게 — 빈 학교명이면 빈칸 유지 */
        if (!newOrg) { if (s.reception === oldOrg + ' 행정실') s.reception = ''; }
        else if (!String(s.reception || '').trim() || s.reception === oldOrg + ' 행정실') s.reception = newOrg + ' 행정실';
      }
      if (T) T.schoolName = newOrg;
      if (n) n.org = newOrg;
      if (u) u.org = newOrg;
      if (pr) { pr.org = newOrg; if (pr.one) pr.one.org = newOrg; }
    }
    if (info.schoolAddress != null) {
      var addr = String(info.schoolAddress);
      if (T) T.schoolAddress = addr;
      if (s) s.orgAddr = addr;
      if (sc) sc.orgAddr = addr;
      if (n) n.orgAddr = addr;
      if (u) u.orgAddr = addr;
    }
    if (info.schoolPhone != null) {
      var tel = String(info.schoolPhone);
      if (T) T.schoolPhone = tel;
      if (s) s.phone = tel;
      if (sc) sc.orgPhone = tel;
      if (n) n.orgPhone = tel;
      if (u) u.orgPhone = tel;
    }
    if (info.headTitle != null) {
      var ht = String(info.headTitle);
      if (T) T.headTitle = ht;
      if (s) s.headTitle = ht;
      if (n) n.headTitle = ht;
      if (u) u.headTitle = ht;
    }
  }

  /* 6개 탭의 같은 칸(입력칸) 값을 맞춘다 */
  function syncSchoolInputs(field, val) {
    var list = field ? [field] : SCHOOL_FIELDS;
    list.forEach(function (k) {
      var v = val != null ? val : schoolInfo[k];
      v = v == null ? '' : String(v);
      var sel = SCHOOL_INPUT_SELECTORS[k] && SCHOOL_INPUT_SELECTORS[k].join(',');
      if (!sel) return;
      qsa(sel).forEach(function (inp) { if (inp.value !== v) inp.value = v; });
    });
    if (S.staff) {
      qsa('#tab-staff [data-sf="reception"]').forEach(function (inp) { if (inp.value !== (S.staff.reception || '')) inp.value = S.staff.reception || ''; });
    }
  }

  function refreshSchoolViews() {
    schoolRefreshTimer = null;
    syncSchoolInputs();
    if (S.teacher && S.teacher.rows !== null && el('t-doc-preview')) renderTeacherPreview();
    if (S.staff && el('s-doc-preview')) refreshStaff({});
    if (S.neulbom && el('nb-doc-preview')) renderNeulbomSummary();
    if (S.substitute && el('sub-doc-preview')) renderSubstitute();
    if (S.payroll && el('pr-one-result')) renderPayrollOne();
  }
  function scheduleSchoolViews() {
    if (schoolRefreshTimer) clearTimeout(schoolRefreshTimer);
    schoolRefreshTimer = setTimeout(refreshSchoolViews, 120);
  }

  /* 어느 탭에서든 학교정보 칸을 바꾸면 즉시 저장하고 나머지 탭도 맞춘다 */
  function setSchoolField(field, val, origin) {
    if (SCHOOL_FIELDS.indexOf(field) < 0) return;
    val = val == null ? '' : String(val);
    schoolInfo[field] = val;
    var patch = {}; patch[field] = val;
    applySchoolInfo(patch);
    writeSchoolStorage();
    if (S.staff) saveInstitution();
    syncSchoolInputs(field, val);
    scheduleSchoolViews();
  }

  function loadSchoolInfo() {
    var stored = readSchoolStorage();
    if (stored) {
      SCHOOL_FIELDS.forEach(function (k) {
        if (typeof stored[k] === 'string') { schoolInfo[k] = stored[k]; return; }
        if (!S.staff) return;
        schoolInfo[k] = k === 'schoolName' ? (S.staff.org || '') : k === 'schoolPhone' ? (S.staff.phone || '') : k === 'schoolAddress' ? (S.staff.orgAddr || '') : (S.staff.headTitle || '');
      });
    } else if (S.staff) {
      /* 기존 '기관 기본정보' 저장값이 있으면 학교 공통정보로 이어받는다 */
      schoolInfo.schoolName = S.staff.org || '';
      schoolInfo.schoolPhone = S.staff.phone || '';
      schoolInfo.headTitle = S.staff.headTitle || '';
      schoolInfo.schoolAddress = S.staff.orgAddr || '';
    }
    applySchoolInfo(schoolInfo);
  }

  /* =====================================================================
     탭1 — 판별·계산 로직
     ===================================================================== */
  function regionOf(city) {
    for (var i = 0; i < D.REGIONS.length; i++) if (D.REGIONS[i].name === city) return D.REGIONS[i];
    return D.REGIONS[0];
  }
  function areaOptions(city) {
    var r = regionOf(city);
    if (r.kind === 'city') {
      var out = [{ name: '동 지역', grade: r.dongGrade }];
      r.eupmyeon.forEach(function (n) { out.push({ name: n, grade: r.eupmyeonGrade }); });
      return out;
    }
    return [{ name: r.label, grade: r.grade }];
  }
  function defaultArea(city) {
    if (city === '춘천시') return '동면';
    return areaOptions(city)[0].name;
  }
  function gradeFor(city, area) {
    var opts = areaOptions(city), f = null;
    for (var i = 0; i < opts.length; i++) if (opts[i].name === area) f = opts[i];
    if (!f) f = opts[0];
    return D.GRADES[f.grade];
  }
  function teacherType() {
    var T = S.teacher;
    if (!T || !T.start || !T.end) return null;
    if (U.diffDays(T.start, T.end) < 0) return null;
    /* 종료일 포함 달력상 1개월 미만 → 강사, 1개월 이상 → 기간제 교원 (예: 2027-02-01~02-28 = 1개월) */
    var cm = U.calendarMonths(T.start, T.end);
    var under1m = cm == null || cm < 1;
    if (!under1m) return 'contract';
    return T.mode === 'daily' ? 'daily' : 'hourly';
  }
  function inRanges(iso, ranges) {
    for (var i = 0; i < (ranges || []).length; i++) {
      var r = ranges[i];
      if (r.start && r.end && iso >= r.start && iso <= r.end) return true;
    }
    return false;
  }
  /* weekHours 배열은 [월,화,수,목,금,토,일] 순서 — Date.getDay()(일=0)를 월 기준으로 변환 */
  function whIndex(iso) {
    var w = U.weekday(iso);
    return (w + 6) % 7;
  }
  function buildRows() {
    var T = S.teacher, type = teacherType();
    T.rows = [];
    if (!type) return;
    var total = U.diffDays(T.start, T.end);
    if (total < 0 || total > 730) return;
    for (var i = 0; i <= total; i++) {
      var iso = U.addDays(T.start, i), wd = U.weekday(iso);
      if (T.skipHolidays && U.isHoliday(iso)) continue;
      if (inRanges(iso, T.excludeRanges)) continue;
      if (type === 'contract') {
        if (wd === 0 || wd === 6) continue;
        T.rows.push({ date: iso, hours: 0, lunch: true, absent: false });
      } else {
        var h = num(T.weekHours[whIndex(iso)]);
        if (h <= 0) continue;
        T.rows.push({ date: iso, hours: h, lunch: true, absent: false });
      }
    }
  }
  function startOfWeek(iso) {
    var wd = U.weekday(iso); // 0=일
    var back = (wd === 0) ? 6 : wd - 1; // 월요일 기준
    return U.addDays(iso, -back);
  }
  function monthFraction(start, end) {
    // 계약기간이 각 월에 걸친 비율의 합 (예: 12/24~1/8 → 8/31 + 8/31)
    var f = 0, cur = start, guard = 0;
    while (cur <= end && guard < 120) {
      var d = U.parseISO(cur), y = d.getFullYear(), m0 = d.getMonth();
      var lastDay = new Date(y, m0 + 1, 0).getDate();
      var monthStart = U.toISO(new Date(y, m0, 1));
      var monthEnd = U.toISO(new Date(y, m0, lastDay));
      var segStart = cur > monthStart ? cur : monthStart;
      var segEnd = end < monthEnd ? end : monthEnd;
      var days = U.diffDays(segStart, segEnd) + 1;
      f += days / lastDay;
      cur = U.addDays(monthEnd, 1);
      guard++;
    }
    return f;
  }
  function contractMonthRows(start, end, monthlyPay, trunc) {
    var rows = [], cur = start, guard = 0;
    while (cur <= end && guard < 120) {
      var d = U.parseISO(cur), y = d.getFullYear(), m0 = d.getMonth();
      var lastDay = new Date(y, m0 + 1, 0).getDate();
      var monthStart = U.toISO(new Date(y, m0, 1));
      var monthEnd = U.toISO(new Date(y, m0, lastDay));
      var segStart = cur > monthStart ? cur : monthStart;
      var segEnd = end < monthEnd ? end : monthEnd;
      var days = U.diffDays(segStart, segEnd) + 1;
      var pay = monthlyPay * days / lastDay;
      pay = trunc ? U.trunc10(pay) : Math.round(pay);
      rows.push({ month: y + '. ' + U.pad2(m0 + 1) + '.', days: days, monthDays: lastDay, pay: pay });
      cur = U.addDays(monthEnd, 1);
      guard++;
    }
    return rows;
  }

  function computeTeacher() {
    var T = S.teacher;
    var type = teacherType();
    var grade = gradeFor(T.city, T.area);
    var calc = {
      type: type, grade: grade, valid: false, warnings: [],
      hourlyRate: num(T.hourlyRate), dailyRate: num(T.dailyRate),
      dailyCap: grade.dailyCap, dailyOver: false, specialOut: false,
      step: num(T.step) || 1, monthlyPay: num(T.monthlyPay),
      lunchRate: num(T.lunchRate), trunc10: !!T.trunc10,
      rates: T.rates, ins: { employment: 0, pension: 0, health: 0, ltc: 0 },
      basePay: 0, weeklyPay: 0, weeklyPayBase: 0, gross: 0,
      lunchCount: 0, lunchDeduct: 0, tax: 0, localTax: 0, totalDeduct: 0, net: 0,
      taxLabel: '', taxModeResolved: 'none',
      rows: [], weekRows: [], monthRows: [], monthSummary: '',
      totalHours: 0, workDays: 0, classDays: 0, weeklyHours: 0, weeklyEligibleWeeks: 0,
      contractDays: 0, months: 0, under1m: false, under3: false, budget: null,
      hoursDesc: ''
    };
    if (!type) return calc;
    calc.valid = true;
    calc.contractDays = U.diffDays(T.start, T.end) + 1;
    calc.months = U.calendarMonths(T.start, T.end) || 0;
    calc.under1m = calc.months < 1;
    calc.under3 = calc.months < 3;
    calc.rows = (T.rows || []).slice();

    /* 단가 검증 */
    if (type === 'hourly') {
      if (T.special && (calc.hourlyRate < D.SPECIAL_RANGE.min || calc.hourlyRate > D.SPECIAL_RANGE.max)) {
        calc.specialOut = true;
        calc.warnings.push('예·체능·특성화(정원외) 교과 단가는 ' + U.comma(D.SPECIAL_RANGE.min) + '원~' + U.comma(D.SPECIAL_RANGE.max) + '원 범위에서 입력하세요.');
      }
    }
    if (type === 'daily' && calc.dailyRate > grade.dailyCap) {
      calc.dailyOver = true;
      calc.warnings.push('전일제 강사 1일 단가가 ' + grade.label + ' 상한(' + U.comma(grade.dailyCap) + '원)을 초과했습니다.');
    }

    /* 요일별 수업시간 합 */
    calc.weeklyHours = T.weekHours.reduce(function (a, b) { return a + num(b); }, 0);

    /* 기본급·수업일 */
    var validRows = calc.rows.filter(function (r) { return r.date; });
    calc.classDays = validRows.filter(function (r) { return !r.absent; }).length;
    calc.workDays = calc.classDays;

    if (type === 'hourly') {
      calc.totalHours = validRows.reduce(function (a, r) { return a + (r.absent ? 0 : num(r.hours)); }, 0);
      calc.basePay = Math.round(calc.totalHours * calc.hourlyRate);
      calc.hoursDesc = '주 ' + calc.weeklyHours + '시간(요일별 수업시간 기준)';
    } else if (type === 'daily') {
      calc.basePay = calc.classDays * calc.dailyRate;
      calc.hoursDesc = calc.dailyRate > 0 ? ('1일 전일 근무(주 ' + calc.weeklyHours + '시간 기준)') : '';
    } else {
      calc.monthRows = contractMonthRows(T.start, T.end, calc.monthlyPay, calc.trunc10);
      calc.basePay = calc.monthRows.reduce(function (a, r) { return a + r.pay; }, 0);
      calc.monthSummary = calc.monthRows.length + '개월 월할(' + calc.monthRows.map(function (r) { return r.days + '/' + r.monthDays + '일'; }).join(', ') + ')';
      calc.hoursDesc = '주 ' + calc.weeklyHours + '시간';
    }

    /* 주휴수당(시간강사·전일제 강사) */
    if (type !== 'contract') {
      var hourlyEq = (type === 'daily') ? (calc.dailyRate / 8) : calc.hourlyRate;
      calc.weeklyPayBase = calc.trunc10
        ? U.trunc10((Math.min(calc.weeklyHours, 40) / 40) * 8 * hourlyEq)
        : Math.round((Math.min(calc.weeklyHours, 40) / 40) * 8 * hourlyEq);
      var rowByDate = {};
      validRows.forEach(function (r) { rowByDate[r.date] = r; });
      var monday = startOfWeek(T.start), wi = 1, guard = 0;
      while (monday <= T.end && guard < 200) {
        var sunday = U.addDays(monday, 6);
        var schedDates = [];
        var hoursThisWeek = 0;
        for (var k = 0; k < 7; k++) {
          var dIso = U.addDays(monday, k);
          if (dIso < T.start || dIso > T.end) continue;
          var wh = num(T.weekHours[whIndex(dIso)]);
          if (wh > 0) {
            hoursThisWeek += wh;
            if (!(T.skipHolidays && U.isHoliday(dIso)) && !inRanges(dIso, T.excludeRanges)) schedDates.push(dIso);
          }
        }
        var workedAll = schedDates.length > 0 && schedDates.every(function (dIso2) {
          var r = rowByDate[dIso2];
          return !!r && !r.absent;
        });
        // 다음 주 근무 예정 여부
        var nextMonday = U.addDays(monday, 7);
        var nextExists = false;
        for (var k2 = 0; k2 < 7; k2++) {
          var nIso = U.addDays(nextMonday, k2);
          if (nIso < T.start || nIso > T.end) continue;
          if (num(T.weekHours[whIndex(nIso)]) > 0) { nextExists = true; break; }
        }
        /* 주휴수당: 주 15시간 이상·개근 + (다음 주 근무 예정 또는 주휴일(일요일)까지 근로관계 유지) */
        var holidayCovered = T.end >= sunday;
        var eligible = hoursThisWeek >= 15 && T.fullAttend && workedAll && (nextExists || holidayCovered);
        var pay = 0;
        if (eligible) {
          var raw = (Math.min(hoursThisWeek, 40) / 40) * 8 * hourlyEq;
          pay = calc.trunc10 ? U.trunc10(raw) : Math.round(raw);
        }
        calc.weekRows.push({
          label: wi + '주차', range: U.fmtK(monday).slice(5) + ' ~ ' + U.fmtK(sunday).slice(5),
          hours: hoursThisWeek, full: workedAll, next: nextExists, holiday: holidayCovered, eligible: eligible, pay: pay
        });
        if (eligible) calc.weeklyEligibleWeeks++;
        calc.weeklyPay += pay;
        monday = nextMonday; wi++; guard++;
      }
    }

    calc.gross = calc.basePay + calc.weeklyPay;

    /* 급식비 */
    calc.lunchCount = calc.rows.filter(function (r) { return r.lunch; }).length;
    calc.lunchDeduct = calc.lunchCount * calc.lunchRate;

    /* 4대보험 */
    var truncFn = calc.trunc10 ? U.trunc10 : Math.round;
    var gross = calc.gross;
    if (T.insOn.employment) calc.ins.employment = truncFn(gross * num(T.rates.employment) / 100);
    if (T.insOn.pension) calc.ins.pension = truncFn(gross * num(T.rates.pension) / 100);
    if (T.insOn.health) calc.ins.health = truncFn(gross * num(T.rates.health) / 100);
    if (T.insOn.ltc) calc.ins.ltc = truncFn(gross * num(T.rates.ltc) / 100);

    /* 소득세 — 3개월 미만이라도 일용근로소득/월정액(상용) 근로소득을 선택할 수 있고, 자동은 1개월 미만만 일용으로 본다. 소액부징수(1,000원 미만) 적용 */
    var mode = T.taxMode;
    if (mode === 'auto') mode = calc.under1m ? 'daily' : 'simplified';
    calc.taxModeResolved = mode;
    calc.smallTaxExempt = false;
    if (mode === 'daily') {
      var taxSum = 0;
      validRows.forEach(function (r) {
        if (r.absent) return;
        var dailyWage = 0;
        if (type === 'hourly') dailyWage = num(r.hours) * calc.hourlyRate;
        else if (type === 'daily') dailyWage = calc.dailyRate;
        else dailyWage = calc.monthlyPay / 30;
        var taxable = Math.max(0, dailyWage - 150000);
        var dTax = Math.floor(taxable * 0.027);
        if (dTax < 1000) dTax = 0; /* 일용근로소득 소액부징수 */
        taxSum += dTax;
      });
      calc.tax = truncFn(taxSum);
      calc.taxLabel = '일용근로소득 (일급 − 150,000원) × 2.7% · 소액부징수(1,000원 미만) 적용';
    } else if (mode === 'simplified') {
      var mf = monthFraction(T.start, T.end);
      var rawTax = truncFn(num(T.taxAmount) * mf);
      if (rawTax > 0 && rawTax < 1000) { rawTax = 0; calc.smallTaxExempt = true; }
      calc.tax = rawTax;
      calc.taxLabel = '월정액(상용) 근로소득 — 간이세액표 월 소득세액 ' + U.comma(num(T.taxAmount)) + '원 × 월할 ' + (Math.round(mf * 100) / 100) + (calc.smallTaxExempt ? ' (소액부징수 1,000원 미만 징수 면제)' : ' · 소액부징수(1,000원 미만) 적용');
    } else {
      calc.tax = 0;
      calc.taxLabel = '원천징수 안 함';
    }
    calc.localTax = truncFn(calc.tax * 0.1);

    calc.totalDeduct = calc.lunchDeduct + calc.ins.employment + calc.ins.pension + calc.ins.health + calc.ins.ltc + calc.tax + calc.localTax;
    calc.net = calc.gross - calc.totalDeduct;

    /* 예산 구분 */
    var isHigh = (T.level === '고등학교' || T.level === '특수학교');
    if (calc.classDays < 4) {
      calc.budget = { short: '단위학교 자체 지급', detail: '수업(근무) ' + calc.classDays + '일 — 4일 미만은 단위학교 자체 지급', cls: 'unit' };
    } else if (isHigh) {
      calc.budget = { short: '도교육청 지원', detail: '수업(근무) ' + calc.classDays + '일 — 4일 이상 · ' + T.level + ' → 강원특별자치도교육청 지원', cls: 'office' };
    } else {
      calc.budget = { short: '교육지원청 지원', detail: '수업(근무) ' + calc.classDays + '일 — 4일 이상 · ' + T.level + ' → 교육지원청 지원', cls: 'support' };
    }

    if (calc.classDays === 0) calc.warnings.push('수업(근무)일이 0일입니다. 근무기간·요일별 수업시간·제외기간을 확인하세요.');
    if (type !== 'contract' && calc.weeklyHours < 15) calc.warnings.push('주 ' + calc.weeklyHours + '시간 — 주 15시간 미만으로 주휴수당(주차수당) 대상이 아닙니다.');
    if (type !== 'contract' && calc.weeklyHours >= 15 && T.fullAttend && calc.weekRows.length && calc.weeklyPay === 0) calc.warnings.push('주휴수당 요건(개근·다음 주 근무 또는 주휴일 재직)을 충족하는 주가 없습니다.');
    return calc;
  }

  function teacherAgeLimit(type) {
    var L = D.TEACHER_LIMITS || { contract: 68, hourly: 70, daily: 70 };
    return type === 'contract' ? L.contract : (type === 'hourly' ? L.hourly : L.daily);
  }
  function ageCheckText(T, type) {
    type = type || teacherType();
    var limit = teacherAgeLimit(type);
    var who = type === 'contract' ? '기간제교원' : '강사';
    if (!T.birthdate) return { cls: 'muted', over: false, limit: limit, label: who,
      text: '생년월일을 넣으면 만 나이와 상한연령을 확인해 드립니다. (기간제교원 만 68세 이하 / 강사 만 70세 이하)' };
    var b = U.parseISO(T.birthdate), base = U.parseISO(T.start || TODAY);
    if (!b || !base) return { cls: 'muted', over: false, limit: limit, label: who, text: '날짜를 확인하세요.' };
    var age = base.getFullYear() - b.getFullYear();
    if (base.getMonth() < b.getMonth() || (base.getMonth() === b.getMonth() && base.getDate() < b.getDate())) age--;
    if (age < 0) return { cls: 'muted', over: false, limit: limit, label: who, text: '생년월일을 확인하세요.' };
    if (age > limit) {
      if (type === 'contract') {
        return { cls: 'err', over: true, age: age, limit: limit, label: who,
          text: '만 ' + age + '세 — 기간제교원 상한연령(68세) 초과: 원칙적으로 임용할 수 없습니다. 다만 1차 공개채용 지원자가 없을 경우 인사자문위원회 심의를 거쳐 2차 공개채용에서 68세 초과 임용이 가능합니다.' };
      }
      return { cls: 'err', over: true, age: age, limit: limit, label: who,
        text: '만 ' + age + '세 — 강사 상한연령(70세) 초과: 강사로 임용할 수 없습니다.' };
    }
    return { cls: 'ok', over: false, age: age, limit: limit, label: who,
      text: '만 ' + age + '세 — ' + who + ' 상한연령(' + limit + '세) 이하 (임용 가능)' };
  }

  function renderTeacherAgeTable(type) {
    var tbl = el('t-age-table');
    if (!tbl) return;
    var L = D.TEACHER_LIMITS || { contract: 68, hourly: 70, daily: 70 };
    var isContract = type === 'contract';
    var isLecturer = type === 'hourly' || type === 'daily';
    tbl.innerHTML = '<thead><tr><th>채용 구분</th><th>상한연령</th><th>현재 선택</th><th>비고</th></tr></thead><tbody>' +
      '<tr id="t-age-row-contract"' + (isContract ? ' class="sum-row"' : '') + '><td>기간제 교원(계약제 교원)</td><td><b>만 ' + L.contract + '세 이하</b></td><td>' + (isContract ? '✓ 현재 채용 구분에 적용' : '-') + '</td><td>1차 공개채용 지원자가 없을 시 인사자문위원회 심의를 거쳐 2차 공개채용에서 68세 초과 임용 가능</td></tr>' +
      '<tr id="t-age-row-lecturer"' + (isLecturer ? ' class="sum-row"' : '') + '><td>강사(시간강사·전일제 강사)</td><td><b>만 ' + L.hourly + '세 이하</b></td><td>' + (isLecturer ? '✓ 현재 채용 구분에 적용' : '-') + '</td><td>시간강사·전일제 강사에 적용</td></tr>' +
      '</tbody>';
  }

  /* =====================================================================
     탭1 — 화면 렌더
     ===================================================================== */
  function teacherShellHtml() {
    var T = S.teacher;
    var cityOpts = D.REGIONS.map(function (r) {
      return '<option value="' + esc(r.name) + '"' + (r.name === T.city ? ' selected' : '') + '>' + esc(r.name) + '</option>';
    }).join('');
    var levelOpts = D.SCHOOL_LEVELS.map(function (l) {
      return '<option value="' + esc(l) + '"' + (l === T.level ? ' selected' : '') + '>' + esc(l) + '</option>';
    }).join('');
    var weekLabels = ['월', '화', '수', '목', '금', '토', '일'];
    var ST = D.TEACHER_2027_STATUS || {};
    return '' +
      '<div class="year-badge-row" id="tb-year-badges"><span class="year-badge y2026">적용 연도: 2026년 기준</span><span class="year-badge">계약제교원 운영 지침 2026. 3. 1. 시행본 · 2027 지침 미게시</span><span class="year-badge">봉급표: 2026년 기준(2027년 봉급표는 입법예고·공포 전)</span></div>' +
      '<div class="card" id="t-status-2027">' +
      '  <h2><span class="step-no">📌</span>2027년 봉급표 · 지침 적용 현황</h2>' +
      '  <div class="banner info" id="t-status-pay"><b>' + esc(ST.payTitle || '2027년 공무원보수규정 [별표 11] — 공포 전') + '</b><br>' + esc(ST.pay || '') + '</div>' +
      '  <div class="banner warn" id="t-status-guide"><b>' + esc(ST.guideTitle || '2027 강원특별자치도교육청 계약제교원 운영 지침 — 미게시') + '</b><br>' + esc(ST.guide || '') + '</div>' +
      '</div>' +
      '<div class="card classifier">' +
      '  <div class="card-head"><h2><span class="step-no">1</span>유형 판별기</h2>' +
      '    <div class="legend"><span class="pill req-pill">노란 칸 = 꼭</span><span class="pill opt-pill">연두 칸 = 알면 넣어요</span></div></div>' +
      '  <p class="hint">근무기간·학교급·지역을 고르면 <b>시간강사 / 전일제 강사 / 기간제 교원(계약제 교원)</b>을 자동으로 판별해 그에 맞는 단가·서식으로 바꿔 드립니다. (현행 계약제교원 운영 지침 2026. 3. 1. 시행본 기준 · 2027 지침은 미게시)</p>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>근무 시작일</span><input type="date" id="cls-start" data-tf="start" value="' + esc(T.start) + '"></label>' +
      '    <label class="field req"><span>근무 종료일</span><input type="date" id="cls-end" data-tf="end" value="' + esc(T.end) + '"></label>' +
      '    <label class="field req"><span>학교급</span><select id="cls-level" data-tf="level">' + levelOpts + '</select></label>' +
      '    <label class="field req"><span>근무지역 (시·군)</span><select id="cls-city" data-tf="city">' + cityOpts + '</select></label>' +
      '    <label class="field req"><span>읍·면·동</span><select id="cls-area" data-tf="area"></select></label>' +
      '    <label class="field req"><span>학교명 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" id="cls-school" data-tf="schoolName" value="' + esc(T.schoolName) + '" placeholder="예: ○○초등학교"></label>' +
      '    <label class="field req"><span>수업 형태</span><select id="cls-mode" data-tf="mode">' +
      '      <option value="hourly"' + (T.mode === 'hourly' ? ' selected' : '') + '>시간 단위 (몇 시간씩)</option>' +
      '      <option value="daily"' + (T.mode === 'daily' ? ' selected' : '') + '>전일(종일) 근무</option></select></label>' +
      '    <label class="field opt"><span>담당 교과·채용 사유</span><input type="text" id="cls-subject" data-tf="subject" value="' + esc(T.subject) + '" placeholder="예: 3학년 국어(육아휴직 대체)"></label>' +
      '  </div>' +
      '  <div id="t-result" class="result-banner" aria-live="polite"></div>' +
      '</div>' +

      '<nav class="subtabs" id="t-subnav" aria-label="시간강사·기간제 교원 단계">' +
      '  <button type="button" class="chip active" data-t-sub="basic">2 기본정보·단가</button>' +
      '  <button type="button" class="chip" data-t-sub="calc">3 수당·공제 계산</button>' +
      '  <button type="button" class="chip" data-t-sub="schedule">4 일정·체크리스트</button>' +
      '  <button type="button" class="chip" data-t-sub="docs">5 서류·출력</button>' +
      '</nav>' +

      /* ---------- 2 기본정보·단가 ---------- */
      '<div class="subpanel" data-sub="basic" id="t-panel-basic">' +
      '  <div class="card">' +
      '    <h2><span class="step-no">2</span>기본정보 · 단가 적용</h2>' +
      '    <div id="t-basic-dynamic"></div>' +
      '    <div id="t-budget-note" class="banner"></div>' +
      '    <div class="notes-grid">' +
      '      <div class="note-box"><b>시간강사 단가 (현행 지침 2026. 3. 1. 시행본)</b><br>가호 35,000원 · 나호 32,000원 · 다호 30,000원<br><span class="muted">예·체능·특성화(정원외) 교과 30,000~50,000원 / 보결수당 22,000원(전지역)</span></div>' +
      '      <div class="note-box"><b>전일제 강사 1일 단가</b><br>가호 150,000원 이내 · 나·다호 130,000원 이내<br><span class="muted">1개월 미만 결원 대체·일시 보충에 시간 단위가 아닌 전일 근무로 채용</span></div>' +
      '      <div class="note-box"><b>기간제 교원(계약제 교원)</b><br>1개월 이상 — 2026년 확정 공무원보수규정 [별표 11] 봉급표(1~40호봉)<br><span class="muted">기간제교원은 산정 호봉 봉급을 고정급으로 지급 · 2027년 봉급표는 입법예고·공포 전</span></div>' +
      '    </div>' +
      '  </div>' +
      '</div>' +

      /* ---------- 3 수당·공제 계산 ---------- */
      '<div class="subpanel hidden" data-sub="calc" id="t-panel-calc">' +
      '  <div class="card">' +
      '    <h2><span class="step-no">3</span>수업시간 · 급여 계산</h2>' +
      '    <div class="form-grid cols-7 weekhours">' +
      weekLabels.map(function (lb, i) {
        return '<label class="field req"><span>' + lb + '요일 (시간)</span><input type="number" min="0" max="12" step="1" data-tf="weekHours.' + i + '" data-wh="' + i + '" value="' + num(T.weekHours[i]) + '"></label>';
      }).join('') +
      '    </div>' +
      '    <p class="hint">요일별 수업시간을 넣으면 계약기간의 날짜별 표가 자동으로 만들어집니다. <b>공휴일은 자동 제외</b>하며, 방학·재량휴업일 등은 아래 <b>제외 기간</b>에 추가하거나 표에서 행을 삭제하세요.</p>' +
      '    <div class="row-inline checks">' +
      '      <label class="check"><input type="checkbox" data-tf="skipHolidays"' + (T.skipHolidays ? ' checked' : '') + '> 공휴일 자동 제외</label>' +
      '      <label class="check"><input type="checkbox" data-tf="trunc10"' + (T.trunc10 ? ' checked' : '') + '> 10원 미만 절사</label>' +
      '      <label class="check" data-show-for="hourly,daily"><input type="checkbox" data-tf="fullAttend"' + (T.fullAttend ? ' checked' : '') + '> 소정근로일 개근 (결근한 주는 주휴수당 없음)</label>' +
      '    </div>' +
      '    <div class="exclude-row">' +
      '      <span class="ex-lbl">제외 기간</span>' +
      '      <input type="date" id="ex-start" aria-label="제외 시작일"><span>~</span>' +
      '      <input type="date" id="ex-end" aria-label="제외 종료일">' +
      '      <button type="button" class="btn sm" id="ex-add">기간 빼기</button>' +
      '      <div id="t-ex-list" class="chip-list"></div>' +
      '    </div>' +
      '    <div class="table-tools">' +
      '      <button type="button" class="btn sm" id="t-rows-reset">표 다시 채우기</button>' +
      '      <button type="button" class="btn sm" id="t-row-add">날짜 한 줄 추가</button>' +
      '      <button type="button" class="btn sm" id="t-rows-clear">표 모두 지우기</button>' +
      '      <span id="t-rows-count" class="muted"></span>' +
      '    </div>' +
      '    <div class="table-scroll"><table class="grid-table" id="t-dates-table"></table></div>' +

      '    <div class="settings-grid">' +
      '      <div class="setting-box">' +
      '        <h3>급식비</h3>' +
      '        <label class="field opt"><span>1식 단가 (원)</span><input type="number" min="0" step="10" data-tf="lunchRate" value="' + num(T.lunchRate) + '"></label>' +
      '        <p class="hint">표의 <b>급식</b> 체크된 날만 공제합니다(예: 4,970원).</p>' +
      '      </div>' +
      '      <div class="setting-box">' +
      '        <h3>소득세 · 지방소득세</h3>' +
      '        <label class="field opt"><span>소득세 방식</span>' +
      '          <select data-tf="taxMode">' +
      '            <option value="auto"' + (T.taxMode === 'auto' ? ' selected' : '') + '>자동 (1개월 미만 일용근로소득 / 1개월 이상 월정액(상용) 근로소득)</option>' +
      '            <option value="daily"' + (T.taxMode === 'daily' ? ' selected' : '') + '>일용근로소득 — (일급 − 150,000원) × 2.7%</option>' +
      '            <option value="simplified"' + (T.taxMode === 'simplified' ? ' selected' : '') + '>월정액(상용) 근로소득 — 간이세액표 월 소득세액 직접 입력</option>' +
      '            <option value="none"' + (T.taxMode === 'none' ? ' selected' : '') + '>원천징수 안 함</option>' +
      '          </select></label>' +
      '        <label class="field opt" id="t-tax-amount-wrap"><span>간이세액표 월 소득세액 (원)</span><input type="number" min="0" step="10" data-tf="taxAmount" value="' + num(T.taxAmount) + '"></label>' +
      '        <p class="hint">소액부징수: 징수할 소득세액이 <b>1,000원 미만</b>이면 소득세를 징수하지 않습니다. 임용기간이 3개월 미만이어도 월정액으로 지급하면 <b>월정액(상용) 근로소득</b>으로 원천징수할 수 있으므로 위에서 직접 고르세요. 지방소득세는 소득세의 10%.</p>' +
      '      </div>' +
      '      <div class="setting-box">' +
      '        <h3>4대보험 (근로자 부담)</h3>' +
      '        <label class="field opt"><span>보험료율 기준 연도</span><select data-tf="insYear">' +
      '          <option value="auto"' + (T.insYear === 'auto' ? ' selected' : '') + '>자동 (계약 시작일 연도)</option>' +
      '          <option value="2026"' + (T.insYear === '2026' ? ' selected' : '') + '>2026년</option>' +
      '          <option value="2027"' + (T.insYear === '2027' ? ' selected' : '') + '>2027년</option>' +
      '        </select></label>' +
      '        <div class="ins-row"><label class="check"><input type="checkbox" data-tf="insOn.employment"' + (T.insOn.employment ? ' checked' : '') + '> 고용보험</label><input type="number" step="0.001" class="rate-in" data-tf="rates.employment" value="' + T.rates.employment + '"><span>%</span></div>' +
      '        <div class="ins-row"><label class="check"><input type="checkbox" data-tf="insOn.pension"' + (T.insOn.pension ? ' checked' : '') + '> 국민연금</label><input type="number" step="0.001" class="rate-in" data-tf="rates.pension" value="' + T.rates.pension + '"><span>%</span></div>' +
      '        <div class="ins-row"><label class="check"><input type="checkbox" data-tf="insOn.health"' + (T.insOn.health ? ' checked' : '') + '> 건강보험</label><input type="number" step="0.001" class="rate-in" data-tf="rates.health" value="' + T.rates.health + '"><span>%</span></div>' +
      '        <div class="ins-row"><label class="check"><input type="checkbox" data-tf="insOn.ltc"' + (T.insOn.ltc ? ' checked' : '') + '> 장기요양</label><input type="number" step="0.0001" class="rate-in" data-tf="rates.ltc" value="' + T.rates.ltc + '"><span>%</span></div>' +
      '        <p class="hint" id="t-ins-year-note"></p>' +
      '      </div>' +
      '    </div>' +

      '    <div id="t-calc-summary"></div>' +
      '    <div id="t-week-wrap"></div>' +
      '  </div>' +
      '</div>' +

      /* ---------- 4 일정·체크리스트 ---------- */
      '<div class="subpanel hidden" data-sub="schedule" id="t-panel-schedule">' +
      '  <div class="card">' +
      '    <h2><span class="step-no">4</span>채용 일정 자동 계산</h2>' +
      '    <p class="hint">계약 시작일을 기준으로 채용공고·원서접수 마감·서류전형 발표·면접·최종합격자 발표일을 역산합니다(주말·공휴일은 이전 평일로 보정). <b>공고일은 마감일 최소 5일 전</b>이어야 합니다.</p>' +
      '    <div class="table-tools"><button type="button" class="btn sm" id="t-sched-auto">계약시작일 기준 자동 계산</button><span class="muted">날짜를 직접 고치면 자동 계산이 해제됩니다.</span></div>' +
      '    <div class="table-scroll"><table class="grid-table" id="t-sched-table"></table></div>' +
      '    <div id="t-sched-warn"></div>' +
      '    <div class="note-box" id="t-notice-rule"><b>3개월 이상 공개채용 공고</b><br>3개월 이상 기간제 교원은 인력풀 지원자가 없을 경우 공개채용 공고가 원칙입니다. <b>강원특별자치도교육청 및 교육지원청 홈페이지에 3일(공고일 제외) 이상</b> 공고하고, <b>학교 홈페이지에는 공고하지 않습니다.</b></div>' +
      '  </div>' +
      '  <div class="card" id="t-age-card">' +
      '    <h2><span class="step-no">4</span>상한연령 · 결격사유 확인</h2>' +
      '    <p class="hint">채용 구분에 따라 상한연령 기준이 자동으로 바뀝니다 — <b>기간제 교원은 만 68세 이하</b>, <b>시간강사·전일제 강사는 만 70세 이하</b>.</p>' +
      '    <div class="form-grid cols-2">' +
      '      <label class="field opt"><span>지원자 생년월일 (저장하지 않음)</span><input type="date" data-tf="birthdate" value="' + esc(T.birthdate) + '"></label>' +
      '    </div>' +
      '    <div id="t-age-result" class="banner"></div>' +
      '    <div class="table-scroll"><table class="grid-table" id="t-age-table"></table></div>' +
      '    <div class="note-box"><b>「교육공무원법」 제10조의4 결격사유 (확인 사항)</b><ol class="small-ol">' +
      '      <li>대한민국 국민이 아닌 사람(복수국적자는 임용 후 6개월 내 외국국적 포기)</li>' +
      '      <li>정년 미만인지 확인 — 기간제교원 상한연령 68세, 강사 상한연령 70세 (기간제교원이 68세를 초과하면 1차 공개채용 지원자가 없을 시 인사자문위원회 심의를 거쳐 2차 공개채용에서 임용 가능)</li>' +
      '      <li>금고 이상의 형을 받고 집행이 종료·면제된 날부터 10년이 지나지 않은 사람(성범죄·마약·아동학대 등은 영구)</li>' +
      '      <li>금고 이상의 형을 선고유예 받아 그 기간 중에 있는 사람</li>' +
      '      <li>자격 취소 처분 후 3년이 지나지 않은 사람, 징계·해임 후 3년이 지나지 않은 사람</li>' +
      '      <li>파산선고를 받고 복권되지 아니한 사람</li>' +
      '      <li>성범죄·아동학대관련범죄 등 관계 법령에 따라 임용이 제한된 사람</li>' +
      '    </ol></div>' +
      '  </div>' +
      '  <div class="card" id="t-eval-card">' +
      '    <h2><span class="step-no">4</span>기간제교원 근무활동평가 · 보고</h2>' +
      '    <div id="t-eval-status" class="banner"></div>' +
      '    <div class="note-box"><b>평가 · 보고 기준</b><ol class="small-ol">' +
      '      <li><b>임용기간 2개월 이상 기간제교원</b>은 근무활동평가 의무 대상입니다. 계약 시 <b>평가 동의서 [서식 4-7]</b>를 징구하고, <b>계약 종료 전일까지</b> 근무활동평가서 <b>[서식 8-2]</b>를 작성합니다.</li>' +
      '      <li><b>임용기간 6개월 이상</b>이거나 평가 항목 중 <b>「미흡」 이하가 2개 항목 이상</b>이면 <b>계약 종료 후 5일 내</b> 교육지원청에 보고합니다(<b>[서식 8-3]</b>).</li>' +
      '    </ol></div>' +
      '  </div>' +
      '  <div class="card">' +
      '    <h2><span class="step-no">4</span>감사 점검 체크리스트 <span id="t-check-count" class="count-badge"></span></h2>' +
      '    <p class="hint">실제 채용·계약 전에 아래 항목을 하나씩 확인하세요. 각 항목은 현행 계약제교원 운영 지침(2026. 3. 1. 시행본) 기준입니다.</p>' +
      '    <div id="t-checklist" class="checklist"></div>' +
      '  </div>' +
      '</div>' +

      /* ---------- 5 서류·출력 ---------- */
      '<div class="subpanel hidden" data-sub="docs" id="t-panel-docs">' +
      '  <div class="card">' +
      '    <h2><span class="step-no">5</span>계약서 · 급여명세서</h2>' +
      '    <p class="hint">근로자 성명·생년월일·은행·계좌는 문서 미리보기·출력에만 쓰이며 <b>저장하지 않습니다.</b> 학교명·학교 주소·학교 전화·기관장 직위는 <b>브라우저에 자동 저장되어</b> 6개 탭에 함께 쓰입니다. 주민등록번호는 입력칸이 없고, 서명 시 자필로 기재합니다.</p>' +
      '    <div class="form-grid cols-4">' +
      '      <label class="field opt"><span>근로자 성명</span><input type="text" data-tf="empName" value="' + esc(T.empName) + '" placeholder="예: 홍길동"></label>' +
      '      <label class="field opt"><span>생년월일</span><input type="date" data-tf="empBirth" value="' + esc(T.empBirth) + '"></label>' +
      '      <label class="field opt"><span>학교 주소 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" id="t-school-address" data-tf="schoolAddress" value="' + esc(T.schoolAddress) + '" placeholder="예: 강원특별자치도 춘천시 동면 ○○로 00"></label>' +
      '      <label class="field opt"><span>학교 전화 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" id="t-school-phone" data-tf="schoolPhone" value="' + esc(T.schoolPhone) + '" placeholder="예: 033-000-0000"></label>' +
      '      <label class="field opt"><span>보수 지급일</span><input type="text" data-tf="payDay" value="' + esc(T.payDay) + '" placeholder="예: 매월 17일"></label>' +
      '      <label class="field opt"><span>은행명</span><input type="text" data-tf="bank" value="' + esc(T.bank) + '" placeholder="예: ○○은행"></label>' +
      '      <label class="field opt"><span>계좌번호</span><input type="text" data-tf="acct" value="' + esc(T.acct) + '" placeholder="예: 000-00-000000"></label>' +
      '      <label class="field opt"><span>발급일·서명일</span><input type="date" data-tf="signDate" value="' + esc(T.signDate) + '"></label>' +
      '      <label class="field opt"><span>기관장 직위 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" data-tf="headTitle" value="' + esc(T.headTitle) + '" placeholder="학교장"></label>' +
      '    </div>' +
      '    <details class="salary-details" id="t-contract-opt" open>' +
      '      <summary>📄 채용계약서 서식 · 조항 입력 (기간제교원 제1~16조 / 강사 제1~14조 — 공식 양식 반영, 입력값은 저장되지 않음)</summary>' +
      '      <div class="form-grid cols-4" style="margin-top:8px">' +
      '        <label class="field opt"><span>계약서 종류 (채용구분)</span><select id="t-contract-form" data-tf="contractForm">' +
      '          <option value="auto"' + (T.contractForm === 'auto' ? ' selected' : '') + '>자동 (기간제교원 / 시간제·전일제 강사)</option>' +
      '          <option value="contract"' + (T.contractForm === 'contract' ? ' selected' : '') + '>기간제교원 채용계약서 (제1~16조)</option>' +
      '          <option value="hourly"' + (T.contractForm === 'hourly' ? ' selected' : '') + '>① 시간제 강사 채용계약서 (제1~14조)</option>' +
      '          <option value="daily"' + (T.contractForm === 'daily' ? ' selected' : '') + '>② 전일제 강사 채용계약서 (제1~14조)</option>' +
      '          <option value="dailyExt"' + (T.contractForm === 'dailyExt' ? ' selected' : '') + '>③ 전일제 강사 (연장) 채용계약서 (제1~14조)</option>' +
      '        </select></label>' +
      '        <label class="field opt span-2"><span>근로자 주소 (저장하지 않음)</span><input type="text" data-tf="empAddr" value="' + esc(T.empAddr) + '" placeholder="예: 강원특별자치도 ○○시 ○○로 00"></label>' +
      '        <label class="field opt"><span>채용사유 교원 성명</span><input type="text" data-tf="reasonPerson" value="' + esc(T.reasonPerson) + '" placeholder="예: 홍길동"></label>' +
      '        <label class="field opt"><span>채용사유 (예: 육아휴직·병가)</span><input type="text" data-tf="hireReason" value="' + esc(T.hireReason) + '" placeholder="예: 육아휴직"></label>' +
      '        <label class="field opt"><span>채용사유 기간 시작일 (비우면 계약 시작일)</span><input type="date" data-tf="reasonStart" value="' + esc(T.reasonStart) + '"></label>' +
      '        <label class="field opt"><span>채용사유 기간 종료일 (비우면 계약 종료일)</span><input type="date" data-tf="reasonEnd" value="' + esc(T.reasonEnd) + '"></label>' +
      '        <label class="field opt"><span>채용사유 기간 표시 (비우면 자동)</span><input type="text" data-tf="reasonPeriod" value="' + esc(T.reasonPeriod) + '" placeholder="예: 6월간 · 30일간"></label>' +
      '        <label class="field opt"><span>「교육공무원법」 제32조제1항제○호</span><input type="text" data-tf="lawClause" value="' + esc(T.lawClause) + '" placeholder="기간제 ○ · 강사 2"></label>' +
      '        <label class="field opt span-2"><span>제5조 채용사유 괄호 문구 (비우면 자동)</span><input type="text" data-tf="lawReasonNote" value="' + esc(T.lawReasonNote) + '" placeholder="예: 육아휴직자 후임 보충"></label>' +
      '        <label class="field opt"><span>사직 통보 일수 (제7조)</span><input type="text" data-tf="resignNoticeDays" value="' + esc(T.resignNoticeDays) + '" placeholder="기간제 30 · 연장 2"></label>' +
      '        <label class="field opt"><span>연가일수 (제10조)</span><input type="text" data-tf="annualLeaveDays" value="' + esc(T.annualLeaveDays) + '" placeholder="예: 11"></label>' +
      '        <label class="field opt"><span>병가일수 (제11조)</span><input type="text" data-tf="sickDays" value="' + esc(T.sickDays) + '" placeholder="비우면 공란"></label>' +
      '        <label class="field opt"><span>전일제 강사 (연장) 연장 시작일</span><input type="date" data-tf="extStart" value="' + esc(T.extStart) + '"></label>' +
      '        <label class="field opt"><span>전일제 강사 (연장) 연장 종료일</span><input type="date" data-tf="extEnd" value="' + esc(T.extEnd) + '"></label>' +
      '        <label class="field opt"><span>연장 사유</span><input type="text" data-tf="extReason" value="' + esc(T.extReason) + '" placeholder="예: 병가 연장"></label>' +
      '        <label class="field opt"><span>연장 실제근무일수 (비우면 자동)</span><input type="number" min="0" step="1" data-tf="extActualDays" value="' + esc(T.extActualDays) + '"></label>' +
      '        <label class="field opt span-4"><span>채용사유 블록 직접 입력·편집 (여러 줄 가능 — 비우면 위 입력값으로 자동 생성)</span><textarea rows="3" data-tf="reasonBlock" placeholder="예: &lt;채용사유: 교원 홍길동의 육아휴직(2027. 03. 01.~2027. 06. 30., 4월간)&gt;">' + esc(T.reasonBlock || '') + '</textarea></label>' +
      '      </div>' +
      '      <p class="hint">‘전일제 강사 (연장)’를 고르면 제목이 <b>&lt;전일제 강사 (연장) 채용계약서&gt;</b>로 바뀌고, 제3조에 <b>(기존)</b>·<b>(연장)</b> 계약기간과 총 계약기간·실제근무일수가 반영됩니다. 근로자 성명·주소·생년월일 등 개인정보는 이 브라우저(localStorage)에 저장되지 않으며 인쇄·복사·파일 내보내기에만 사용됩니다.</p>' +
      '    </details>' +
      '    <div class="doc-toolbar">' +
      '      <div class="seg" role="tablist" aria-label="서류 선택">' +
      '        <button type="button" class="seg-btn active" data-doc-view="contract">채용계약서</button>' +
      '        <button type="button" class="seg-btn" data-doc-view="payslip">급여명세서</button>' +
      '      </div>' +
      '      <div class="btn-row">' +
      '        <button type="button" class="btn primary" id="t-print">🖨 인쇄 / PDF 저장</button>' +
      '        <button type="button" class="btn" id="t-dl-doc">Word (.doc)</button>' +
      '        <button type="button" class="btn" id="t-dl-docx">워드 (.docx)</button>' +
      '        <button type="button" class="btn" id="t-dl-hwpx">한글 (.hwpx)</button>' +
      '        <button type="button" class="btn" id="t-dl-xlsx">급여명세서 (.xlsx)</button>' +
      '        <button type="button" class="btn" id="t-dl-rows-xlsx">날짜별 수업표 (.xlsx)</button>' +
      '      </div>' +
      '    </div>' +
      '    <div class="preview-frame"><div id="t-doc-preview"></div></div>' +
      '  </div>' +
      '</div>';
  }

  function areaSelectOptionsHtml(city, selected) {
    return areaOptions(city).map(function (o) {
      return '<option value="' + esc(o.name) + '" data-grade="' + o.grade + '"' + (o.name === selected ? ' selected' : '') + '>' + esc(o.name) + ' (' + D.GRADES[o.grade].label + ')</option>';
    }).join('');
  }

  function renderTeacherBasicDynamic(calc) {
    var T = S.teacher, type = calc.type;
    var box = el('t-basic-dynamic');
    if (!type) {
      box.innerHTML = '<div class="banner warn">근무 시작일과 종료일을 올바르게 입력하면 유형별 단가 입력칸이 나타납니다.</div>';
      return;
    }
    if (type === 'hourly') {
      var g = calc.grade;
      box.innerHTML =
        '<div class="form-grid cols-3">' +
        '  <label class="field req"><span>시간당 단가 (원) — ' + g.label + ' 기준</span>' +
        '    <input type="number" id="t-hourly-rate" data-tf="hourlyRate" step="100" value="' + num(T.hourlyRate) + '"></label>' +
        '  <div class="field"><span>' + g.label + ' 기준 단가</span><div class="readout">시간당 ' + U.comma(g.rate) + '원</div></div>' +
        '  <div class="field"><span>보결수당 (전지역)</span><div class="readout">시간당 22,000원</div></div>' +
        '</div>' +
        '<label class="check-line-block"><input type="checkbox" data-tf="special"' + (T.special ? ' checked' : '') + '> <span><b>예·체능·특성화(정원외) 교과</b> — 30,000~50,000원 범위에서 직접 입력</span></label>' +
        (calc.specialOut ? '<div class="banner warn">' + esc(calc.warnings[0] || '') + '</div>' : '') +
        '<p class="hint">' + g.label + ' 단가 ' + U.comma(g.rate) + '원이 자동으로 들어갑니다. 지역을 바꾸면 호(가/나/다)와 단가가 함께 바뀌고, 직접 수정해도 됩니다.</p>';
    } else if (type === 'daily') {
      var g2 = calc.grade;
      box.innerHTML =
        '<div class="form-grid cols-3">' +
        '  <label class="field req"><span>전일제 강사 1일 단가 (원) — 상한 ' + U.comma(g2.dailyCap) + '원</span>' +
        '    <input type="number" id="t-daily-rate" data-tf="dailyRate" step="1000" value="' + num(T.dailyRate) + '"></label>' +
        '  <div class="field"><span>' + g2.label + ' 1일 단가 상한</span><div class="readout">' + U.comma(g2.dailyCap) + '원 이내</div></div>' +
        '  <div class="field"><span>근무 형태</span><div class="readout">전일(종일) 근무</div></div>' +
        '</div>' +
        (calc.dailyOver ? '<div class="banner warn">전일제 강사 1일 단가는 ' + g2.label + ' 상한(' + U.comma(g2.dailyCap) + '원)을 넘을 수 없습니다.</div>' : '') +
        '<p class="hint">1개월 미만 결원 대체·일시 보충으로 전일 근무하는 강사입니다. 1일 단가 상한을 넘지 않도록 입력하세요.</p>';
    } else {
      var g3 = calc.grade;
      var stepOpts = [];
      for (var i = 1; i <= 40; i++) {
        stepOpts.push('<option value="' + i + '"' + (i === calc.step ? ' selected' : '') + '>' + i + '호봉 — ' + U.comma(D.TEACHER_PAY_2026[i - 1]) + '원</option>');
      }
      box.innerHTML =
        '<div class="form-grid cols-3">' +
        '  <label class="field req"><span>호봉 (현재 적용 2026년 확정 교원 봉급표)</span><select id="t-step" data-tf="step">' + stepOpts.join('') + '</select></label>' +
        '  <label class="field ' + (T.payOverride ? 'req' : 'opt') + '"><span>월 봉급 (원)' + (T.payOverride ? '' : ' — 자동') + '</span>' +
        '    <input type="number" id="t-monthly-pay" data-tf="monthlyPay" step="100" value="' + num(T.monthlyPay) + '"' + (T.payOverride ? '' : ' disabled') + '></label>' +
        '  <div class="field"><span>적용 봉급표</span><div class="readout">2026 [별표 11] ' + calc.step + '호봉</div></div>' +
        '</div>' +
        '<label class="check-line-block"><input type="checkbox" data-tf="payOverride"' + (T.payOverride ? ' checked' : '') + '> <span><b>호봉획정 결과에 따라 월 봉급 직접 입력</b> — 체크하면 월 봉급 칸을 수정할 수 있습니다</span></label>' +
        '<p class="hint">2026년 확정 공무원보수규정 [별표 11] 유·초·중·고 교원 봉급표 기준입니다. ' + T.level + ' · ' + g3.label + ' 지역 안내이며, 기간제교원은 같은 규정에 따라 고정급으로 지급합니다.</p>' +
        '<div class="banner info" id="t-pay-2027-note"><b>2027년 봉급표 안내:</b> ' + esc((D.TEACHER_2027_STATUS || {}).pay || '') + '</div>' +
        '<details class="salary-details"><summary>2026 교원 봉급표(현재 적용) 1~40호봉 전체 보기</summary>' +
        '<div class="salary-grid">' + D.TEACHER_PAY_2026.map(function (v, idx) {
          return '<div class="sg-cell' + (idx + 1 === calc.step ? ' on' : '') + '"><span>' + (idx + 1) + '호봉</span><b>' + U.comma(v) + '</b></div>';
        }).join('') + '</div>' +
        '<p class="hint">출처: 인사혁신처 2026년 공무원봉급표(공무원보수규정 [별표 11], 월지급액)</p></details>';
    }
  }

  function renderTeacherResult(calc) {
    var T = S.teacher;
    var box = el('t-result');
    if (!calc.valid) {
      box.className = 'result-banner warn';
      box.innerHTML = '<div class="result-main"><span class="type-badge none">판별 전</span><strong>근무기간을 입력해 주세요</strong></div>' +
        '<p class="result-note">근무 종료일이 시작일보다 빠르면 판별할 수 없습니다.</p>';
      return;
    }
    var type = calc.type, grade = calc.grade;
    var rateText = type === 'hourly' ? ('시간당 ' + U.comma(calc.hourlyRate) + '원')
      : type === 'daily' ? ('1일 ' + U.comma(calc.dailyRate) + '원')
        : (calc.step + '호봉 · 월 ' + U.comma(calc.monthlyPay) + '원');
    var basis = calc.under1m
      ? ('근무기간 ' + calc.contractDays + '일 — 1개월 미만 → ' + (T.mode === 'daily' ? '전일 근무이므로 전일제 강사' : '시간 단위 수업이므로 시간강사'))
      : ('근무기간 ' + calc.contractDays + '일 — 1개월 이상 → 기간제 교원(계약제 교원)');
    box.className = 'result-banner type-' + type;
    var html = '<div class="result-main">' +
      '<span class="type-badge type-' + type + '">' + esc(DOC.typeLabel(type)) + '</span>' +
      '<span class="grade-badge">' + esc(grade.label) + '</span>' +
      '<strong class="rate-big">' + esc(rateText) + '</strong>' +
      '</div>' +
      '<ul class="result-reasons">' +
      '<li>' + esc(basis) + '</li>' +
      '<li>지역: ' + esc(T.city + ' ' + T.area) + ' → <b>' + grade.label + '</b> (시간강사 ' + U.comma(grade.rate) + '원 · 전일제 상한 ' + U.comma(grade.dailyCap) + '원 · 보결수당 22,000원)</li>' +
      '<li>예산 구분: ' + esc(calc.budget.detail) + '</li>' +
      '</ul>';
    if (calc.warnings.length) {
      html += '<div class="result-warn">' + calc.warnings.map(function (w) { return '<div>⚠ ' + esc(w) + '</div>'; }).join('') + '</div>';
    }
    box.innerHTML = html;
  }

  function renderTeacherDatesTable(calc) {
    var T = S.teacher, type = calc.valid ? calc.type : teacherType();
    var tbl = el('t-dates-table');
    if (!tbl) return;
    var rows = T.rows || [];
    var head = '';
    if (type === 'hourly') {
      head = '<thead><tr><th>#</th><th>날짜</th><th>요일</th><th>시간</th><th>급식</th><th>결근</th><th>금액</th><th></th></tr></thead>';
    } else if (type === 'daily') {
      head = '<thead><tr><th>#</th><th>날짜</th><th>요일</th><th>급식</th><th>결근</th><th>금액(1일)</th><th></th></tr></thead>';
    } else {
      head = '<thead><tr><th>#</th><th>날짜</th><th>요일</th><th>급식</th><th></th></tr></thead>';
    }
    var body = '';
    rows.forEach(function (r, idx) {
      var wd = r.date ? U.DAY_KO[U.weekday(r.date)] : '-';
      var dateCell = '<input type="date" class="cell-date" data-row="' + idx + '" data-rf="date" value="' + esc(r.date || '') + '" aria-label="날짜">';
      var lunch = '<input type="checkbox" data-row="' + idx + '" data-rf="lunch"' + (r.lunch ? ' checked' : '') + ' aria-label="급식">';
      var del = '<button type="button" class="btn xs danger" data-row-del="' + idx + '" aria-label="행 삭제">삭제</button>';
      if (type === 'hourly') {
        var amt = r.absent ? 0 : num(r.hours) * calc.hourlyRate;
        body += '<tr data-row-tr="' + idx + '"><td>' + (idx + 1) + '</td><td>' + dateCell + '</td><td>' + wd + '</td>' +
          '<td><input type="number" class="cell-num" min="0" max="12" step="1" data-row="' + idx + '" data-rf="hours" value="' + num(r.hours) + '" aria-label="시간"></td>' +
          '<td>' + lunch + '</td>' +
          '<td><input type="checkbox" data-row="' + idx + '" data-rf="absent"' + (r.absent ? ' checked' : '') + ' aria-label="결근"></td>' +
          '<td class="num">' + U.comma(amt) + '원</td><td>' + del + '</td></tr>';
      } else if (type === 'daily') {
        var amt2 = r.absent ? 0 : calc.dailyRate;
        body += '<tr data-row-tr="' + idx + '"><td>' + (idx + 1) + '</td><td>' + dateCell + '</td><td>' + wd + '</td>' +
          '<td>' + lunch + '</td>' +
          '<td><input type="checkbox" data-row="' + idx + '" data-rf="absent"' + (r.absent ? ' checked' : '') + ' aria-label="결근"></td>' +
          '<td class="num">' + U.comma(amt2) + '원</td><td>' + del + '</td></tr>';
      } else {
        body += '<tr data-row-tr="' + idx + '"><td>' + (idx + 1) + '</td><td>' + dateCell + '</td><td>' + wd + '</td>' +
          '<td>' + lunch + '</td><td>' + del + '</td></tr>';
      }
    });
    if (!rows.length) {
      var cols = type === 'hourly' ? 8 : type === 'daily' ? 7 : 5;
      body = '<tr><td colspan="' + cols + '" class="empty">표시할 날짜가 없습니다. 요일별 수업시간을 입력하거나 [표 다시 채우기]를 누르세요.</td></tr>';
    }
    tbl.innerHTML = head + '<tbody>' + body + '</tbody>';

    var cnt = el('t-rows-count');
    if (cnt) {
      var valid = rows.filter(function (r) { return r.date; }).length;
      var lunchN = rows.filter(function (r) { return r.lunch; }).length;
      cnt.textContent = '표 ' + valid + '일 · 급식 체크 ' + lunchN + '일' + (type === 'contract' ? ' (월 봉급은 월별 일할 계산 — 아래 내역 참고)' : '');
    }
  }

  function renderTeacherSummary(calc) {
    var T = S.teacher, type = calc.type;
    var box = el('t-calc-summary');
    if (!box) return;
    if (!calc.valid) { box.innerHTML = ''; return; }
    var payDetail = [];
    if (type === 'hourly') payDetail.push('강사료 ' + U.comma(calc.totalHours) + '시간 × ' + U.comma(calc.hourlyRate) + '원 = ' + U.comma(calc.basePay) + '원');
    else if (type === 'daily') payDetail.push(calc.classDays + '일 × ' + U.comma(calc.dailyRate) + '원 = ' + U.comma(calc.basePay) + '원');
    else payDetail.push('봉급(월할) ' + calc.monthSummary + ' = ' + U.comma(calc.basePay) + '원');
    if (calc.weeklyPay > 0) payDetail.push('주휴수당 ' + calc.weeklyEligibleWeeks + '주 = ' + U.comma(calc.weeklyPay) + '원');
    var dedDetail = [];
    if (calc.lunchDeduct) dedDetail.push('급식비 ' + U.comma(calc.lunchDeduct) + '원');
    var insSum = calc.ins.employment + calc.ins.pension + calc.ins.health + calc.ins.ltc;
    if (insSum) dedDetail.push('4대보험 ' + U.comma(insSum) + '원');
    if (calc.tax + calc.localTax) dedDetail.push('소득세 등 ' + U.comma(calc.tax + calc.localTax) + '원');

    var html = '<div class="summary-cards">' +
      '<div class="sum-card pay"><span>지급 합계</span><strong>' + U.won(calc.gross) + '</strong><small>' + esc(payDetail.join(' · ')) + '</small></div>' +
      '<div class="sum-card deduct"><span>공제 합계</span><strong>' + U.won(calc.totalDeduct) + '</strong><small>' + esc(dedDetail.join(' · ') || '공제 없음') + '</small></div>' +
      '<div class="sum-card net"><span>실지급액 (참고)</span><strong>' + U.won(calc.net) + '</strong><small>' + (calc.trunc10 ? '10원 미만 절사' : '10원 미만 미절사') + '</small></div>' +
      '</div>';

    html += '<div class="table-scroll"><table class="grid-table calc-table"><thead><tr><th>구분</th><th>항목</th><th>산출내역</th><th>금액</th></tr></thead><tbody>';
    if (type === 'hourly') html += '<tr><td rowspan="2">지급</td><td>강사료</td><td>' + U.comma(calc.totalHours) + '시간 × ' + U.comma(calc.hourlyRate) + '원</td><td class="num">' + U.comma(calc.basePay) + '원</td></tr>';
    else if (type === 'daily') html += '<tr><td rowspan="2">지급</td><td>전일제 강사료</td><td>' + calc.classDays + '일 × ' + U.comma(calc.dailyRate) + '원</td><td class="num">' + U.comma(calc.basePay) + '원</td></tr>';
    else html += '<tr><td rowspan="2">지급</td><td>봉급 (' + calc.step + '호봉)</td><td>' + esc(calc.monthSummary) + '</td><td class="num">' + U.comma(calc.basePay) + '원</td></tr>';
    html += '<tr><td>주휴수당</td><td>' + (type === 'contract' ? '월 봉급 포함(별도 산정 안 함)' : (calc.weeklyPay > 0 ? '주 15시간 이상·개근·다음 주 근무 ' + calc.weeklyEligibleWeeks + '주' : '요건 미충족')) + '</td><td class="num">' + U.comma(calc.weeklyPay) + '원</td></tr>';

    var deds = [
      ['급식비', calc.lunchCount + '식 × ' + U.comma(calc.lunchRate) + '원', calc.lunchDeduct],
      ['고용보험료', '지급액 × ' + calc.rates.employment + '%', calc.ins.employment],
      ['국민연금', '지급액 × ' + calc.rates.pension + '%', calc.ins.pension],
      ['건강보험료', '지급액 × ' + calc.rates.health + '%', calc.ins.health],
      ['장기요양보험료', '지급액 × ' + calc.rates.ltc + '%', calc.ins.ltc],
      ['근로소득세', calc.taxLabel, calc.tax],
      ['지방소득세', '소득세 × 10%', calc.localTax]
    ];
    var shown = deds.filter(function (d) { return d[2] > 0; });
    if (!shown.length) html += '<tr><td>공제</td><td colspan="3">공제 내역 없음</td></tr>';
    else {
      shown.forEach(function (d, i) {
        html += '<tr>' + (i === 0 ? '<td rowspan="' + shown.length + '">공제</td>' : '') +
          '<td>' + esc(d[0]) + '</td><td>' + esc(d[1]) + '</td><td class="num">' + U.comma(d[2]) + '원</td></tr>';
      });
    }
    html += '</tbody></table></div>';
    box.innerHTML = html;

    /* 주휴수당 표 / 기간제 월별 표 */
    var wrap = el('t-week-wrap');
    if (type === 'contract') {
      wrap.innerHTML = '<h3>월별 봉급 산정 내역</h3>' +
        '<p class="hint">기간제 교원은 월 봉급(고정급)에 주휴수당 상당액이 포함된 것으로 보아 별도 산정하지 않습니다. 월 중 임용·면직은 재직일수/해당 월 일수로 일할 계산한 참고 금액입니다.</p>' +
        '<div class="table-scroll"><table class="grid-table"><thead><tr><th>귀속월</th><th>재직일수</th><th>해당 월 일수</th><th>봉급</th></tr></thead><tbody>' +
        calc.monthRows.map(function (r) {
          return '<tr><td>' + esc(r.month) + '</td><td class="num">' + r.days + '일</td><td class="num">' + r.monthDays + '일</td><td class="num">' + U.comma(r.pay) + '원</td></tr>';
        }).join('') +
        '<tr class="sum-row"><td>합계</td><td colspan="2"></td><td class="num">' + U.comma(calc.basePay) + '원</td></tr>' +
        '</tbody></table></div>';
      return;
    }
    var wh = '<h3>주휴수당(주차수당) 산정 내역</h3>' +
      '<p class="hint">계산식: <b>(1주 약속 근로시간 ÷ 40) × 8시간 × 시급</b> — 주 15시간 이상 + 1주 만근(소정근로일 개근) + <b>다음 주 근무 예정 또는 주휴일(일요일)까지 근로관계 유지</b>일 때 지급합니다.' +
      (T.fullAttend ? '' : ' <b>현재 “소정근로일 개근”이 꺼져 있어 주휴수당을 계산하지 않습니다.</b>') + '</p>' +
      '<div class="table-scroll"><table class="grid-table"><thead><tr><th>주차</th><th>기간(월~일)</th><th>약속시간</th><th>개근</th><th>다음 주 근무 / 주휴일 재직</th><th>주휴수당</th></tr></thead><tbody>';
    if (!calc.weekRows.length) {
      wh += '<tr><td colspan="6" class="empty">계산할 주차가 없습니다.</td></tr>';
    } else {
      calc.weekRows.forEach(function (w) {
        wh += '<tr class="' + (w.eligible ? 'eligible' : '') + '"><td>' + w.label + '</td><td>' + esc(w.range) + '</td><td class="num">' + w.hours + '시간</td>' +
          '<td>' + (w.full ? 'O' : 'X') + '</td><td>' + (w.next ? 'O' : 'X') + ' / ' + (w.holiday ? 'O' : 'X') + '</td><td class="num">' + (w.eligible ? U.comma(w.pay) + '원' : (w.hours < 15 ? '15시간 미만' : '대상 아님')) + '</td></tr>';
      });
    }
    wh += '</tbody></table></div>';
    wrap.innerHTML = wh;
  }

  function renderTeacherExclusions() {
    var T = S.teacher, box = el('t-ex-list');
    if (!box) return;
    if (!T.excludeRanges.length) { box.innerHTML = '<span class="muted">제외 기간 없음</span>'; return; }
    box.innerHTML = T.excludeRanges.map(function (r, i) {
      return '<span class="tag">' + esc(U.fmtK(r.start)) + ' ~ ' + esc(U.fmtK(r.end)) +
        ' <button type="button" class="tag-x" data-ex-del="' + i + '" aria-label="제외 기간 삭제">×</button></span>';
    }).join('');
  }

  function renderTeacherSchedule() {
    var T = S.teacher;
    var tbl = el('t-sched-table');
    if (!tbl) return;
    var rows = D.TEACHER_SCHEDULE_OFFSETS.map(function (o) {
      var v = T.sched[o.key] || '';
      var wd = v ? U.DAY_KO[U.weekday(v)] : '-';
      var ddiff = v ? U.diffDays(TODAY, v) : null;
      return '<tr><td>' + esc(o.label) + '</td>' +
        '<td><input type="date" class="cell-date" data-tf="sched.' + o.key + '" value="' + esc(v) + '"></td>' +
        '<td>' + wd + '</td><td>' + esc(o.note) + '</td>' +
        '<td>' + (ddiff == null ? '-' : (ddiff >= 0 ? 'D-' + ddiff : 'D+' + (-ddiff))) + '</td></tr>';
    }).join('');
    tbl.innerHTML = '<thead><tr><th>구분</th><th>일자</th><th>요일</th><th>비고</th><th>오늘 기준</th></tr></thead><tbody>' + rows + '</tbody>';

    var warnBox = el('t-sched-warn');
    var w = [];
    if (T.sched.notice && T.sched.applyEnd) {
      var gap = U.diffDays(T.sched.notice, T.sched.applyEnd);
      if (gap != null && gap < 5) w.push('채용공고일부터 원서접수 마감일까지 ' + gap + '일 — 공고기간은 마감일 전 5일 이상이어야 합니다.');
    }
    if (T.sched.applyEnd && T.sched.interview && U.diffDays(T.sched.applyEnd, T.sched.interview) < 0) w.push('면접일이 원서접수 마감일보다 빠릅니다.');
    if (T.sched.interview && T.sched.finalPass && U.diffDays(T.sched.interview, T.sched.finalPass) < 0) w.push('최종합격자 발표일이 면접일보다 빠릅니다.');
    if (T.sched.finalPass && T.start && U.diffDays(T.sched.finalPass, T.start) < 0) w.push('최종합격자 발표일이 계약 시작일보다 늦습니다.');
    warnBox.innerHTML = w.length ? '<div class="banner warn">' + w.map(esc).join('<br>') + '</div>' : '<div class="banner ok">일정 순서와 공고기간(5일 이상)이 확인되었습니다.</div>';
  }

  function renderTeacherEval(calc) {
    var box = el('t-eval-status');
    if (!box) return;
    var T = S.teacher;
    if (!calc.valid) { box.className = 'banner info'; box.textContent = '근무기간을 입력하면 기간제교원 근무활동평가·보고 대상 여부를 확인해 드립니다.'; return; }
    if (calc.type !== 'contract') {
      box.className = 'banner info';
      box.textContent = '시간강사·전일제 강사는 기간제교원 근무활동평가 대상이 아닙니다.';
      return;
    }
    var days = calc.contractDays || 0;
    var cm = U.calendarMonths(T.start, T.end) || 0;
    var monthsTxt = cm + '개월(' + days + '일)';
    /* 임용기간 "N개월 이상": 종료일 포함 달력상 개월(예: 2027-03-01~04-30 = 2개월, 01-01~06-30 = 6개월) */
    var over2 = cm >= 2;
    var over6 = cm >= 6;
    if (!over2) {
      box.className = 'banner info';
      box.textContent = '임용기간 ' + monthsTxt + ' — 2개월 미만으로 기간제교원 근무활동평가 의무 대상이 아닙니다.';
    } else if (!over6) {
      box.className = 'banner info';
      box.textContent = '임용기간 ' + monthsTxt + ' — 2개월 이상 기간제교원 근무활동평가 의무 대상입니다. 계약 시 평가 동의서 [서식 4-7] 징구, 계약 종료 전일까지 근무활동평가서 [서식 8-2] 작성. (6개월 미만이므로 평가 항목 중 「미흡」 이하가 2개 항목 이상일 때만 계약 종료 후 5일 내 교육지원청 보고 [서식 8-3])';
    } else {
      box.className = 'banner warn';
      box.textContent = '임용기간 ' + monthsTxt + ' — 6개월 이상으로 근무활동평가 의무 대상이며, 계약 종료 후 5일 내 교육지원청 보고 [서식 8-3] 대상입니다. (계약 시 평가 동의서 [서식 4-7] · 계약 종료 전일까지 근무활동평가서 [서식 8-2] · 평가 항목 중 「미흡」 이하 2개 항목 이상도 보고 대상)';
    }
  }

  function renderTeacherChecklist() {
    var T = S.teacher, box = el('t-checklist');
    if (!box) return;
    var done = 0;
    box.innerHTML = D.TEACHER_CHECKLIST.map(function (c) {
      var on = !!T.checklist[c.id];
      if (on) done++;
      return '<label class="check-item' + (on ? ' on' : '') + '"><input type="checkbox" data-tf="checklist.' + c.id + '"' + (on ? ' checked' : '') + '>' +
        '<span class="ci-body"><b>' + esc(c.title) + '</b><small>' + esc(c.desc) + '</small></span></label>';
    }).join('');
    var cc = el('t-check-count');
    if (cc) cc.textContent = done + ' / ' + D.TEACHER_CHECKLIST.length + ' 확인';
  }

  function renderTeacherPreview() {
    var T = S.teacher, calc = computeTeacher();
    var box = el('t-doc-preview');
    if (!box) return;
    if (!calc.valid) { box.innerHTML = '<div class="empty">근무기간을 입력하면 서류가 만들어집니다.</div>'; return; }
    lastTeacherModels.contract = DOC.buildTeacherContract(T, calc);
    lastTeacherModels.payslip = DOC.buildPayslip(T, calc);
    var model = T.docView === 'payslip' ? lastTeacherModels.payslip : lastTeacherModels.contract;
    box.innerHTML = DOC.modelToSheetHtml(model);
    qsa('#t-panel-docs .seg-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-doc-view') === T.docView);
    });
  }

  function syncTeacherInsuranceInputs() {
    var T = S.teacher;
    ['employment', 'pension', 'health', 'ltc'].forEach(function (k) {
      var inp = qs('#tab-teacher [data-tf="rates.' + k + '"]');
      if (inp && String(inp.value) !== String(T.rates[k])) inp.value = T.rates[k];
    });
    var sel = qs('#tab-teacher [data-tf="insYear"]');
    if (sel && sel.value !== T.insYear) sel.value = T.insYear;
    var note = el('t-ins-year-note');
    if (note) note.innerHTML = '<b>적용 연도: ' + insYearResolved(T) + '년</b> — ' + esc(D.INSURANCE_NOTE || '') + ' 요율은 참고 기본값이며 필요 시 직접 수정할 수 있습니다.';
  }

  function refreshTeacher(opt) {
    opt = opt || {};
    var T = S.teacher;
    applyTeacherInsuranceYear(T);
    syncTeacherInsuranceInputs();
    if (opt.rebuildRows || T.rows === null) buildRows();
    var calc = computeTeacher();
    renderTeacherResult(calc);
    if (opt.rebuildBasic !== false) renderTeacherBasicDynamic(calc);
    else {
      /* 경고 배너만 갱신 */
      renderTeacherBasicDynamic(calc);
    }
    /* 유형 의존 표시 토글 */
    qsa('[data-show-for]').forEach(function (n) {
      var types = n.getAttribute('data-show-for').split(',');
      n.style.display = types.indexOf(calc.type) >= 0 ? '' : 'none';
    });
    var budget = el('t-budget-note');
    if (budget) {
      budget.className = 'banner ' + (calc.budget && calc.budget.cls === 'unit' ? 'info' : 'ok');
      budget.innerHTML = calc.valid ? '<b>예산 구분:</b> ' + esc(calc.budget.detail) + ' <span class="muted">(4일 미만 단위학교 자체 지급 / 4일 이상 유·초·중 교육지원청, 고·특수 도교육청 지원)</span>' : '';
    }
    renderTeacherExclusions();
    renderTeacherDatesTable(calc);
    renderTeacherSummary(calc);
    renderTeacherSchedule();
    renderTeacherEval(calc);
    renderTeacherChecklist();
    var age = ageCheckText(T, calc.type);
    var ageBox = el('t-age-result');
    if (ageBox) { ageBox.className = 'banner ' + (age.cls === 'ok' ? 'ok' : age.cls === 'err' ? 'err' : 'info'); ageBox.textContent = age.text; }
    renderTeacherAgeTable(calc.type);
    syncTeacherInsuranceInputs();
    var taxWrap = el('t-tax-amount-wrap');
    if (taxWrap) {
      var needTax = calc.taxModeResolved === 'simplified';
      taxWrap.style.display = needTax ? '' : 'none';
    }
    renderTeacherPreview();
  }

  /* =====================================================================
     탭1 — 이벤트
     ===================================================================== */
  function onTeacherFieldChange(field, val, ev) {
    var T = S.teacher;
    var typeBefore = teacherType();
    var rebuildRows = false, rebuildBasic = true;
    if (field.indexOf('weekHours.') === 0) {
      var idx = +field.split('.')[1];
      T.weekHours[idx] = num(val);
      rebuildRows = true;
    } else switch (field) {
      case 'start': case 'end':
        T[field] = val; rebuildRows = true;
        if (T.start && T.schedAuto) T.sched = autoTeacherSchedule(T);
        if (!T.signDate || T.signDate === T.start) T.signDate = T.start;
        break;
      case 'city':
        T.city = val; T.area = defaultArea(val);
        var sel = el('cls-area'); if (sel) sel.innerHTML = areaSelectOptionsHtml(T.city, T.area);
        if (!T.rateManual) T.hourlyRate = gradeFor(T.city, T.area).rate;
        if (!T.dailyManual) T.dailyRate = gradeFor(T.city, T.area).dailyCap;
        rebuildRows = true;
        break;
      case 'area':
        T.area = val;
        if (!T.rateManual) T.hourlyRate = gradeFor(T.city, T.area).rate;
        if (!T.dailyManual) T.dailyRate = gradeFor(T.city, T.area).dailyCap;
        rebuildRows = true;
        break;
      case 'hourlyRate': T.hourlyRate = num(val); T.rateManual = true; break;
      case 'dailyRate': T.dailyRate = num(val); T.dailyManual = true; break;
      case 'special': T.special = val; break;
      case 'step': T.step = num(val); if (!T.payOverride) T.monthlyPay = D.TEACHER_PAY_2026[T.step - 1] || 0; break;
      case 'payOverride':
        T.payOverride = val; if (!val) T.monthlyPay = D.TEACHER_PAY_2026[T.step - 1] || 0;
        break;
      case 'monthlyPay': T.monthlyPay = num(val); break;
      case 'skipHolidays': T.skipHolidays = val; rebuildRows = true; break;
      case 'fullAttend': T.fullAttend = val; break;
      case 'trunc10': T.trunc10 = val; break;
      case 'lunchRate': T.lunchRate = num(val); break;
      case 'taxMode': T.taxMode = val; break;
      case 'taxAmount': T.taxAmount = num(val); break;
      case 'insYear': T.insYear = val; break;
      case 'birthdate': T.birthdate = val; break;
      case 'empName': case 'empBirth': case 'schoolAddress': case 'schoolPhone': case 'payDay': case 'bank': case 'acct': case 'signDate': case 'headTitle':
      case 'contractForm': case 'empAddr': case 'reasonPerson': case 'hireReason': case 'reasonStart': case 'reasonEnd': case 'reasonPeriod':
      case 'lawClause': case 'lawReasonNote': case 'resignNoticeDays': case 'annualLeaveDays': case 'sickDays':
      case 'extStart': case 'extEnd': case 'extReason': case 'extActualDays': case 'reasonBlock':
        T[field] = val; break;
      case 'mode': T.mode = val; break;
      case 'level': T.level = val; break;
      case 'schoolName': case 'subject': T[field] = val; break;
      default:
        if (field.indexOf('insOn.') === 0) T.insOn[field.split('.')[1]] = val;
        else if (field.indexOf('rates.') === 0) T.rates[field.split('.')[1]] = num(val);
        else if (field.indexOf('checklist.') === 0) T.checklist[field.split('.')[1]] = val;
        else if (field.indexOf('sched.') === 0) { T.sched[field.split('.')[1]] = val; T.schedAuto = false; }
        break;
    }
    if (TEACHER_TO_SCHOOL[field]) setSchoolField(TEACHER_TO_SCHOOL[field], T[field], 'teacher');
    if (field === 'start' || field === 'end' || field === 'mode' || field === 'city' || field === 'area') {
      var typeAfter = teacherType();
      if (typeAfter && typeAfter !== typeBefore) {
        T.weekHours = defaultWeekHours(typeAfter);
        T.insOn = typeAfter === 'contract'
          ? { employment: true, pension: true, health: true, ltc: true }
          : { employment: true, pension: false, health: false, ltc: false };
        qsa('[data-wh]').forEach(function (inp) { inp.value = T.weekHours[+inp.getAttribute('data-wh')]; });
        rebuildRows = true; rebuildBasic = true;
      }
    }
    refreshTeacher({ rebuildRows: rebuildRows, rebuildBasic: true });
    if (ev && ev.target && ev.target.type === 'checkbox') { /* no-op */ }
  }

  function autoTeacherSchedule(T) {
    var out = {};
    D.TEACHER_SCHEDULE_OFFSETS.forEach(function (o) {
      out[o.key] = U.prevBusinessDay(U.addDays(T.start, o.offset));
    });
    return out;
  }

  function bindTeacherEvents() {
    var panel = el('tab-teacher');

    panel.addEventListener('change', function (ev) {
      var tg = ev.target;
      var field = tg.getAttribute('data-tf');
      if (field) {
        var val = readInput(tg);
        onTeacherFieldChange(field, val, ev);
        return;
      }
      var rowIdx = tg.getAttribute('data-row');
      if (rowIdx != null) {
        var i = +rowIdx, rf = tg.getAttribute('data-rf');
        var r = S.teacher.rows[i]; if (!r) return;
        if (rf === 'lunch' || rf === 'absent') r[rf] = tg.checked;
        else if (rf === 'hours') r.hours = num(tg.value);
        else r[rf] = tg.value;
        if (rf === 'date' && r.date) {
          // 추가한 행의 날짜를 넣으면 그 날이 마지막 정렬 위치로 이동하지 않고 그대로 둔다
        }
        refreshTeacher({});
        return;
      }
    });

    panel.addEventListener('input', function (ev) {
      var tg = ev.target;
      var field = tg.getAttribute('data-tf');
      if (!field) return;
      if (tg.type === 'checkbox' || tg.tagName === 'SELECT' || tg.type === 'date') return; // change에서 처리
      // 텍스트/숫자 입력 중: 상태만 갱신하고 계산 결과를 다시 그린다(입력칸 포커스 유지)
      var T = S.teacher;
      if (field.indexOf('weekHours.') === 0) return; // change에서 처리
      switch (field) {
        case 'hourlyRate': T.hourlyRate = num(tg.value); T.rateManual = true; break;
        case 'dailyRate': T.dailyRate = num(tg.value); T.dailyManual = true; break;
        case 'monthlyPay': if (T.payOverride) T.monthlyPay = num(tg.value); break;
        case 'lunchRate': T.lunchRate = num(tg.value); break;
        case 'taxAmount': T.taxAmount = num(tg.value); break;
        case 'empName': case 'empBirth': case 'schoolAddress': case 'schoolPhone': case 'payDay': case 'bank': case 'acct': case 'signDate': case 'headTitle': case 'schoolName': case 'subject':
        case 'empAddr': case 'reasonPerson': case 'hireReason': case 'reasonPeriod': case 'lawClause': case 'lawReasonNote':
        case 'resignNoticeDays': case 'annualLeaveDays': case 'sickDays': case 'extReason': case 'extActualDays': case 'reasonBlock':
          T[field] = tg.value; break;
        default:
          if (field.indexOf('rates.') === 0) T.rates[field.split('.')[1]] = num(tg.value);
          break;
      }
      if (TEACHER_TO_SCHOOL[field]) setSchoolField(TEACHER_TO_SCHOOL[field], T[field], 'teacher');
      refreshTeacherLight();
    });

    panel.addEventListener('click', function (ev) {
      var tg = ev.target.closest ? ev.target.closest('button') : null;
      if (!tg) return;
      if (tg.hasAttribute('data-t-sub')) {
        S.tSub = tg.getAttribute('data-t-sub');
        qsa('#t-subnav .chip').forEach(function (c) { c.classList.toggle('active', c.getAttribute('data-t-sub') === S.tSub); });
        qsa('#tab-teacher .subpanel').forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-sub') !== S.tSub); });
        return;
      }
      if (tg.hasAttribute('data-doc-view')) {
        S.teacher.docView = tg.getAttribute('data-doc-view');
        renderTeacherPreview();
        return;
      }
      if (tg.hasAttribute('data-row-del')) {
        var i = +tg.getAttribute('data-row-del');
        S.teacher.rows.splice(i, 1);
        refreshTeacher({});
        return;
      }
      if (tg.hasAttribute('data-ex-del')) {
        var j = +tg.getAttribute('data-ex-del');
        S.teacher.excludeRanges.splice(j, 1);
        refreshTeacher({ rebuildRows: true });
        return;
      }
      switch (tg.id) {
        case 'ex-add': {
          var s = el('ex-start').value, e = el('ex-end').value;
          if (!s || !e || e < s) { toast('제외 기간의 시작일·종료일을 올바르게 고르세요.'); return; }
          S.teacher.excludeRanges.push({ start: s, end: e });
          el('ex-start').value = ''; el('ex-end').value = '';
          refreshTeacher({ rebuildRows: true });
          break;
        }
        case 't-rows-reset':
          buildRows(); refreshTeacher({ rebuildBasic: false }); toast('표를 계약기간·요일별 수업시간 기준으로 다시 채웠습니다.');
          break;
        case 't-rows-clear':
          S.teacher.rows = []; refreshTeacher({ rebuildBasic: false }); toast('날짜 표를 모두 지웠습니다. [표 다시 채우기]로 되돌릴 수 있습니다.');
          break;
        case 't-row-add': {
          var T = S.teacher, t = teacherType();
          T.rows = T.rows || [];
          T.rows.push({ date: '', hours: t === 'hourly' ? 1 : 0, lunch: false, absent: false });
          refreshTeacher({ rebuildBasic: false });
          break;
        }
        case 't-sched-auto':
          S.teacher.schedAuto = true;
          S.teacher.sched = autoTeacherSchedule(S.teacher);
          refreshTeacher({ rebuildBasic: false });
          toast('계약시작일 기준으로 일정을 자동 계산했습니다.');
          break;
        case 't-print': printTeacherDoc(); break;
        case 't-dl-doc': dlTeacher('doc'); break;
        case 't-dl-docx': dlTeacher('docx'); break;
        case 't-dl-hwpx': dlTeacher('hwpx'); break;
        case 't-dl-xlsx': dlTeacher('xlsx'); break;
        case 't-dl-rows-xlsx': dlTeacherRowsXlsx(); break;
        default: break;
      }
    });
  }

  function refreshTeacherLight() {
    var calc = computeTeacher();
    renderTeacherResult(calc);
    renderTeacherSummary(calc);
    renderTeacherPreview();
    var taxWrap = el('t-tax-amount-wrap');
    if (taxWrap) taxWrap.style.display = calc.taxModeResolved === 'simplified' ? '' : 'none';
    qsa('[data-show-for]').forEach(function (n) {
      n.style.display = n.getAttribute('data-show-for').split(',').indexOf(calc.type) >= 0 ? '' : 'none';
    });
  }

  function currentTeacherModel() {
    var T = S.teacher;
    return T.docView === 'payslip' ? lastTeacherModels.payslip : lastTeacherModels.contract;
  }
  function printTeacherDoc() {
    var model = currentTeacherModel();
    if (!model || !model.length) { toast('먼저 근무기간을 입력하세요.'); return; }
    printRootHtml(DOC.modelToSheetHtml(model));
  }
  function teacherFileBase() {
    var T = S.teacher, t = teacherType();
    return (DOC.typeShort[t || 'hourly'] || '강사') + '_' + (T.docView === 'payslip' ? '급여명세서' : '채용계약서') + '_' + (T.start || '');
  }
  function dlTeacher(kind) {
    var model = currentTeacherModel();
    if (!model || !model.length) { toast('먼저 근무기간을 입력하세요.'); return; }
    var base = teacherFileBase();
    try {
      if (kind === 'doc') {
        downloadText(base + '.doc', DOC.modelToDocFile(model, base), 'application/msword');
        toast('Word(.doc) 파일을 내려받았습니다.');
      } else if (kind === 'docx') {
        downloadU8(base + '.docx', DOC.modelToDocxU8(model), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        toast('워드(.docx) 파일을 내려받았습니다.');
      } else if (kind === 'hwpx') {
        downloadU8(base + '.hwpx', DOC.modelToHwpxU8(model), 'application/hwp+zip');
        toast('한글(.hwpx) 파일을 내려받았습니다.');
      } else if (kind === 'xlsx') {
        var calc = computeTeacher();
        var ps = DOC.buildPayslip(S.teacher, calc);
        var u8 = DOC.buildXlsxU8(DOC.modelToAoa(ps), '급여명세서');
        if (!u8) { toast('XLSX 모듈을 불러오지 못했습니다.'); return; }
        downloadU8('급여명세서_' + (S.teacher.start || '') + '.xlsx', u8, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        toast('급여명세서(.xlsx)를 내려받았습니다.');
      }
    } catch (e) {
      console.error(e);
      toast('파일 생성 중 문제가 생겼습니다: ' + e.message, 'err');
    }
  }
  function dlTeacherRowsXlsx() {
    var calc = computeTeacher();
    if (!calc.valid) { toast('먼저 근무기간을 입력하세요.'); return; }
    var type = calc.type;
    var aoa = [['날짜별 수업·급여 내역 (' + DOC.typeLabel(type) + ' · ' + calc.grade.label + ')'], ['계약기간', (S.teacher.start || '') + ' ~ ' + (S.teacher.end || '')], []];
    if (type === 'hourly') {
      aoa.push(['#', '날짜', '요일', '시간', '급식', '결근', '금액(원)']);
      calc.rows.forEach(function (r, i) {
        aoa.push([i + 1, r.date, r.date ? U.DAY_KO[U.weekday(r.date)] : '', num(r.hours), r.lunch ? 'O' : '', r.absent ? 'O' : '', r.absent ? 0 : num(r.hours) * calc.hourlyRate]);
      });
      aoa.push(['', '', '', '합계', calc.lunchCount + '식', '', calc.basePay]);
    } else if (type === 'daily') {
      aoa.push(['#', '날짜', '요일', '급식', '결근', '금액(원)']);
      calc.rows.forEach(function (r, i) {
        aoa.push([i + 1, r.date, r.date ? U.DAY_KO[U.weekday(r.date)] : '', r.lunch ? 'O' : '', r.absent ? 'O' : '', r.absent ? 0 : calc.dailyRate]);
      });
      aoa.push(['', '', '', '합계', '', calc.basePay]);
    } else {
      aoa.push(['#', '날짜', '요일', '급식']);
      calc.rows.forEach(function (r, i) {
        aoa.push([i + 1, r.date, r.date ? U.DAY_KO[U.weekday(r.date)] : '', r.lunch ? 'O' : '']);
      });
      aoa.push([]);
      aoa.push(['귀속월', '재직일수', '해당 월 일수', '봉급(원)']);
      calc.monthRows.forEach(function (m) { aoa.push([m.month, m.days, m.monthDays, m.pay]); });
    }
    aoa.push([]);
    aoa.push(['지급 합계', calc.basePay + calc.weeklyPay]);
    aoa.push(['공제 합계', calc.totalDeduct]);
    aoa.push(['실지급액', calc.net]);
    var u8 = DOC.buildXlsxU8(aoa, '날짜별 내역');
    if (!u8) { toast('XLSX 모듈을 불러오지 못했습니다.'); return; }
    downloadU8('날짜별_수업내역_' + (S.teacher.start || '') + '.xlsx', u8, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    toast('날짜별 수업표(.xlsx)를 내려받았습니다.');
  }

  /* =====================================================================
     탭2 — 교육공무직 채용공고
     ===================================================================== */
  function staffCommon() {
    var s = S.staff;
    var d = s.dates || {};
    var cnt = Math.max(0, parseInt(s.count, 10) || 0);
    var reservePct = Math.max(0, Number(s.reserveRate) || 0);
    var reserveN = cnt ? Math.max(0, Math.min(Math.ceil(cnt * reservePct / 100), cnt * 2)) : 0;
    var isFixed = s.contractType === '기간제';
    /* 종료일 포함 달력상 개월 — 270일 환산 금지 (예: 2027-01-01~09-30 = 9개월로 9개월 미만 아님) */
    var months = (isFixed && d.hireStart && s.end) ? U.calendarMonths(d.hireStart, s.end) : null;
    var under9 = isFixed && months != null && months < 9;
    var totalP = Math.max(1, parseInt(s.panelTotal, 10) || 1);
    var extP = Math.max(0, Math.min(totalP, parseInt(s.panelExternal, 10) || 0));
    var noticeDays = (d.noticeStart && d.applyEnd) ? U.diffDays(d.noticeStart, d.applyEnd) : null;
    return {
      cnt: cnt, reservePct: reservePct, reserveN: reserveN, isFixed: isFixed, months: months, under9: under9,
      totalP: totalP, extP: extP, extPct: Math.round(extP / totalP * 1000) / 10,
      noticeDays: noticeDays,
      retStart: d.finalPass ? U.addDays(d.finalPass, 14) : '',
      retEnd: d.finalPass ? U.addDays(d.finalPass, 180) : ''
    };
  }

  function staffValidation() {
    var s = S.staff, d = s.dates, R = D.STAFF_RULES, c = staffCommon();
    var out = [];
    function add(level, title, detail) { out.push({ level: level, title: title, detail: detail }); }

    /* 필수값 */
    var missing = [];
    if (!String(s.org || '').trim()) missing.push('기관명');
    if (!String(s.noticeNo || '').trim()) missing.push('공고번호');
    if (!String(s.job || '').trim()) missing.push('직종');
    if (!(c.cnt > 0)) missing.push('채용인원');
    if (missing.length) add('err', '기관·직종 필수값 누락', missing.join(', ') + '을(를) 입력하세요.');
    else add('ok', '기관·직종 기본값 입력됨', s.org + ' · 공고 제' + s.noticeNo + '호 · ' + s.job + '(' + s.jobGroup + ') ' + c.cnt + '명');

    if (!String(s.phone || '').trim()) add('warn', '채용담당자 전화 미입력', '공고문 문의처에 담당자 전화가 비어 있습니다. 기관 대표번호 또는 담당자 연락처를 입력하세요.');
    else add('ok', '문의처 입력됨', '담당자 전화 ' + s.phone + (s.email ? ' / ' + s.email : ''));

    /* 일정 입력 */
    var dateKeys = ['noticeStart', 'applyStart', 'applyEnd', 'docPass', 'interview', 'finalPass', 'hireStart'];
    var dateNames = { noticeStart: '공고 시작일', applyStart: '원서접수 시작일', applyEnd: '원서접수 마감일', docPass: '서류전형 합격자 발표일', interview: '면접일', finalPass: '최종합격자 발표일', hireStart: '임용 예정일' };
    var missDates = dateKeys.filter(function (k) { return !d[k]; }).map(function (k) { return dateNames[k]; });
    if (missDates.length) add('err', '일정 미입력', missDates.join(', ') + '을(를) 입력하세요.');

    /* 일정 순서 */
    if (!missDates.length) {
      var orderOk = true, msgs = [];
      if (U.diffDays(d.noticeStart, d.applyStart) < 0) { orderOk = false; msgs.push('공고 시작일이 원서접수 시작일보다 늦습니다.'); }
      if (U.diffDays(d.applyStart, d.applyEnd) < 0) { orderOk = false; msgs.push('원서접수 시작일이 마감일보다 늦습니다.'); }
      if (U.diffDays(d.applyEnd, d.docPass) < 0) { orderOk = false; msgs.push('서류전형 합격자 발표일이 원서접수 마감일보다 빠릅니다.'); }
      if (U.diffDays(d.docPass, d.interview) < 0) { orderOk = false; msgs.push('면접일이 서류전형 합격자 발표일보다 빠릅니다.'); }
      if (U.diffDays(d.interview, d.finalPass) < 0) { orderOk = false; msgs.push('최종합격자 발표일이 면접일보다 빠릅니다.'); }
      if (U.diffDays(d.finalPass, d.hireStart) < 0) { orderOk = false; msgs.push('임용 예정일이 최종합격자 발표일보다 빠릅니다.'); }
      if (orderOk) add('ok', '전형 일정 순서 정상', '공고 → 원서접수 → 서류발표 → 면접 → 최종발표 → 임용 순서가 맞습니다.');
      else add('warn', '전형 일정 순서 확인 필요', msgs.join(' '));
    }

    /* 공고기간 5일 이상 */
    if (c.noticeDays != null) {
      if (c.noticeDays >= R.minNoticeDays) {
        add('ok', '공고기간 ' + c.noticeDays + '일 — 마감일 전 5일 이상 충족', '공고 ' + U.fmtK(d.noticeStart) + ' ~ 원서접수 마감 ' + U.fmtK(d.applyEnd) + ' (규칙 제9조제1항).');
      } else {
        add('warn', '공고기간 ' + c.noticeDays + '일 — 5일 미만', '원서접수 마감일 전 5일 이상 공고해야 합니다. 다만 인력풀 인력 활용, 3개월 이내 인력 채용의 경우에는 채용공고를 생략할 수 있습니다.');
      }
    }

    /* 변경공고 3일 전 */
    if (s.changeNotice) {
      if (s.changeDate && d.applyEnd) {
        var chg = U.diffDays(s.changeDate, d.applyEnd);
        if (chg >= R.minChangeDays) add('ok', '변경공고 ' + chg + '일 전 — 3일 전까지 충족', '변경공고일 ' + U.fmtK(s.changeDate) + ', 원서접수 마감 ' + U.fmtK(d.applyEnd));
        else add('warn', '변경공고 ' + chg + '일 전 — 3일 전까지 공고 필요', '공고 내용을 변경하는 경우 내부결재 등 변경 절차를 거쳐 원서접수 마감일 3일 전까지 변경내용을 공고해야 합니다.');
      } else {
        add('warn', '변경공고일 미입력', '변경공고를 체크했으면 변경공고일을 입력하세요.');
      }
    }

    /* 면접위원 구성 */
    if (c.under9) {
      add('info', '면접위원 — 계약기간 9개월 미만 예외 적용', '계약기간 9개월 미만의 기간제근로자 채용은 채용기관 소속 공무원만으로 면접위원을 구성할 수 있습니다. (현재 총 ' + c.totalP + '명 중 외부 ' + c.extP + '명)');
    } else if (c.extP / c.totalP >= R.panelExternalRatio - 1e-9) {
      add('ok', '면접위원 외부 비율 ' + c.extP + '/' + c.totalP + '명 (' + c.extPct + '%) — 1/3 이상 충족', '면접위원 총수의 1/3 이상을 채용기관 외의 기관(학교) 소속 공무원 또는 외부위원으로 구성해야 합니다.');
    } else {
      add('warn', '면접위원 외부 비율 ' + c.extP + '/' + c.totalP + '명 (' + c.extPct + '%) — 1/3 미만', '채용기관 외 기관(학교) 소속 공무원 또는 외부위원을 총수의 1/3 이상으로 구성하세요.');
    }

    /* 예비합격자 */
    if (c.reservePct > R.reserveMaxRatioPct) {
      add('warn', '예비합격자 비율 ' + c.reservePct + '% — 2배수(200%) 초과', '예비합격자는 선발예정인원의 2배수 내에서 둘 수 있습니다.');
    } else {
      add('ok', '예비합격자 ' + c.reservePct + '% (약 ' + c.reserveN + '명) — 2배수 내', '유효기간: 최종합격자 발표일부터 3개월(차기 채용공고일 전까지).');
    }

    /* 채용서류 반환 */
    if (d.finalPass) {
      add('ok', '채용서류 반환 청구기간 자동 설정', U.fmtK(c.retStart) + ' ~ ' + U.fmtK(c.retEnd) + ' (확정일 +14일 ~ +180일) · 청구일부터 14일 이내 반환 · 반환 고지 공고문 포함 · 공공기록물법에 따라 5년 보존 가능.');
    }

    /* 전형 배점 안내 — 직종전환 전형은 자격 10 · 경력 50 · 면접 40 */
    var SE = D.STAFF_EXTRA || {};
    if (s.examType === 'transfer') {
      add('ok', '직종전환 전형 배점 — 자격 10점 · 경력 50점 · 면접 40점', (SE.transferNote || '직종전환 전형은 자격 10점 · 경력 50점 · 면접 40점입니다.') + ' (합계 100점)');
    } else {
      add('info', '전형 배점 — 서류 50점(자격 25 + 경력 25) · 면접 50점', '면접전형은 만점의 50% 미만(25점 미만)을 과락으로 불합격 처리합니다. 경력 인정은 최대 3년, 도내 소재 기관·학교의 동일·유사 직종 경력만 인정합니다. 직종전환 전형은 자격 10 · 경력 50 · 면접 40점을 적용합니다.');
    }

    /* 대체인력 자격요건 구분 */
    if (s.hireKind === 'substitute') {
      var subReq = (D.STAFF_SUBSTITUTE_REQ || {})[s.job];
      add('info', '대체인력 자격요건 — 일반 채용과 구분', subReq || (s.job + ' 대체인력은 일반 채용과 구분되는 별도 기준이 있을 수 있습니다. 공정채용 지침 Ⅲ·Ⅳ·Ⅷ 및 [붙임1]의 대체인력 기준을 확인하세요.'));
    }

    /* 외국인 취업 가능 체류자격 확인 */
    if (s.foreignCheck) add('ok', '외국인 취업 가능 체류자격 확인 완료', SE.foreignNote || '외국인 응시자의 취업 가능 체류자격을 확인했습니다.');
    else add('warn', '외국인 취업 가능 체류자격 확인 미체크', (SE.foreignNote || '') + ' 외국인 응시자가 있으면 취업 가능 체류자격을 확인하고 체크하세요.');

    /* 면접위원 자격 및 제척·회피 확인 */
    if (s.panelCheck) add('ok', '면접위원 자격·제척·회피 확인 완료', SE.panelNote || '면접위원 자격 요건과 제척·회피 여부를 확인했습니다.');
    else add('warn', '면접위원 자격·제척·회피 확인 미체크', (SE.panelNote || '') + ' 면접위원 자격 및 응시자와의 제척·회피 여부를 확인하고 체크하세요.');

    /* 신체검사 안내 */
    add('info', '채용 신체검사 — 건강검진 대체 통보서 원칙', '국민건강보험공단 ‘채용 건강검진 대체 통보서’(무료, 6개월 이내) 제출이 원칙이며, 급식종사직종은 ‘건강진단결과서(구 보건증)’를 제출합니다. 신규채용자는 채용일부터 1개월 이내 잠복결핵검진을 실시합니다.');

    if (!String(s.req || '').trim()) add('warn', '응시자격 미입력', '공고문·채용계획의 응시자격이 비어 있습니다. 직종을 고르면 자동 입력되며 직접 수정할 수 있습니다.');

    var counts = { ok: 0, warn: 0, err: 0, info: 0 };
    out.forEach(function (o) { counts[o.level]++; });
    return { list: out, counts: counts };
  }

  function staffShellHtml() {
    var s = S.staff;
    var groupOpts = Object.keys(D.STAFF_GROUPS).map(function (g) {
      return '<option value="' + esc(g) + '"' + (g === s.jobGroup ? ' selected' : '') + '>' + esc(g) + '</option>';
    }).join('');
    var dateFields = [
      ['noticeStart', '공고 시작일', 'req'], ['applyStart', '원서접수 시작일', 'req'], ['applyEnd', '원서접수 마감일', 'req'],
      ['docPass', '서류전형 합격자 발표일', 'req'], ['interview', '면접일', 'req'], ['finalPass', '최종합격자 발표일', 'req'], ['hireStart', '임용(계약) 예정일', 'req']
    ];
    return '' +
      '<div class="year-badge-row" id="sf-year-badges"><span class="year-badge y2026">적용 연도: 2026년 기준(채용 지침·보수) · 2027년 공정수당·적정임금(2027. 1. 1. 시행)</span><span class="year-badge">공정채용 지침 2026. 12. 수정</span><span class="year-badge">업무편람 2025</span></div>' +
      '<div class="card">' +
      '  <div class="card-head"><h2><span class="step-no">1</span>기관 · 기본정보</h2>' +
      '    <div class="legend"><span class="pill req-pill">노란 칸 = 꼭</span><span class="pill opt-pill">연두 칸 = 알면 넣어요</span></div></div>' +
      '  <p class="hint">입력한 내용은 서버로 전송되지 않고 브라우저 안에서만 문서로 만들어집니다. <b>학교명·학교 주소·학교 전화(채용담당자 전화)·기관장 직위</b>는 입력하면 이 브라우저(localStorage)에 <b>자동 저장되어 6개 탭에 함께 쓰입니다.</b> 나머지 기관 기본정보도 저장되며 공용 PC에서는 <b>저장값 지우기</b>를 눌러 주세요.</p>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>기관명 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" id="s-org" data-sf="org" value="' + esc(s.org) + '" placeholder="예: ○○초등학교"></label>' +
      '    <label class="field req"><span>기관장 직위 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" data-sf="headTitle" value="' + esc(s.headTitle) + '" placeholder="예: 학교장"></label>' +
      '    <label class="field req"><span>접수처</span><input type="text" data-sf="reception" value="' + esc(s.reception) + '" placeholder="예: ○○초등학교 행정실"></label>' +
      '    <label class="field req"><span>공고번호 (제·호 빼고)</span><input type="text" data-sf="noticeNo" value="' + esc(s.noticeNo) + '" placeholder="예: 2027-01"></label>' +
      '    <label class="field req"><span>채용담당자 전화 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" data-sf="phone" value="' + esc(s.phone) + '" placeholder="예: 033-000-0000"></label>' +
      '    <label class="field opt"><span>전자우편 접수 주소</span><input type="text" data-sf="email" value="' + esc(s.email) + '" placeholder="예: ****@korea.kr"></label>' +
      '    <label class="field req"><span>예비합격자 비율 (%)</span><input type="number" min="0" max="200" step="5" data-sf="reserveRate" value="' + num(s.reserveRate) + '"></label>' +
      '    <label class="field opt"><span>임금 기준연도</span><input type="number" data-sf="wageYear" value="' + num(s.wageYear) + '"></label>' +
      '    <label class="field opt span-2"><span>학교 주소 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" data-sf="orgAddr" value="' + esc(s.orgAddr) + '" placeholder="예: 강원특별자치도 춘천시 동면 ○○로 00"></label>' +
      '    <label class="field opt span-2"><span>기안 근거 (비우면 공정채용 지침)</span><input type="text" data-sf="basis" value="' + esc(s.basis) + '"></label>' +
      '  </div>' +
      '  <div class="row-inline">' +
      '    <button type="button" class="btn sm" id="s-save-inst">기관 정보 저장</button>' +
      '    <button type="button" class="btn sm danger" id="s-clear-inst">저장값 지우기</button>' +
      '    <span id="s-save-note" class="muted">기관 정보는 이 브라우저에만 저장됩니다. (학교명·주소·전화·직위는 자동 저장·6개 탭 공유)</span>' +
      '  </div>' +
      '</div>' +

      '<div class="card">' +
      '  <h2><span class="step-no">2</span>직종 · 근로조건</h2>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>직종 구분</span><select data-sf="jobGroup">' + groupOpts + '</select></label>' +
      '    <label class="field req"><span>직종명</span><select id="s-job" data-sf="job"></select></label>' +
      '    <label class="field req"><span>채용인원 (명)</span><input type="number" min="1" step="1" data-sf="count" value="' + num(s.count) + '"></label>' +
      '    <label class="field opt"><span>채용사유</span><input type="text" data-sf="reason" value="' + esc(s.reason) + '" placeholder="예: 결원 보충"></label>' +
      '    <label class="field req"><span>채용 구분</span><select id="s-hire-kind" data-sf="hireKind">' +
      '      <option value="general"' + (s.hireKind === 'general' ? ' selected' : '') + '>일반 채용</option>' +
      '      <option value="substitute"' + (s.hireKind === 'substitute' ? ' selected' : '') + '>대체인력</option></select></label>' +
      '    <label class="field opt"><span>전형 구분</span><select id="s-exam-type" data-sf="examType">' +
      '      <option value="general"' + (s.examType === 'general' ? ' selected' : '') + '>일반 전형 (서류 50 + 면접 50)</option>' +
      '      <option value="transfer"' + (s.examType === 'transfer' ? ' selected' : '') + '>직종전환 전형 (자격 10·경력 50·면접 40)</option></select></label>' +
      '    <label class="field req"><span>근로형태</span><select data-sf="contractType">' +
      '      <option value="기간제"' + (s.contractType === '기간제' ? ' selected' : '') + '>기간제(기간의 정함이 있음)</option>' +
      '      <option value="무기"' + (s.contractType === '무기' ? ' selected' : '') + '>무기계약(기간의 정함 없음)</option></select></label>' +
      '    <label class="field req"><span>근무 시작일 (임용 예정일)</span><input type="date" id="s-start" data-sf="start" value="' + esc(s.start) + '"></label>' +
      '    <label class="field req"><span>근무 종료일 (기간제)</span><input type="date" id="s-end" data-sf="end" value="' + esc(s.end) + '"></label>' +
      '    <label class="field req"><span>근무시간</span><input type="text" data-sf="hours" value="' + esc(s.hours) + '" placeholder="예: 주 40시간 (08:30~17:30, 월~금)"></label>' +
      '    <label class="field opt span-2"><span>근무장소</span><input type="text" data-sf="workplace" value="' + esc(s.workplace) + '" placeholder="비우면 기관명으로 들어갑니다"></label>' +
      '    <label class="field opt span-2"><span>보수 기준</span><input type="text" data-sf="payText" value="' + esc(s.payText) + '" placeholder="비우면 강원특별자치도교육청 교육공무직 보수 기준"></label>' +
      '    <label class="field opt span-2"><span>업무내용</span><textarea rows="2" data-sf="duties" placeholder="예: 행정 업무 지원, 문서 접수·정리 등">' + esc(s.duties) + '</textarea></label>' +
      '    <label class="field opt span-2"><span>우대조건</span><textarea rows="2" data-sf="pref" placeholder="비우면 취업지원 대상자 가산점·장애인 우대 문구가 들어갑니다">' + esc(s.pref) + '</textarea></label>' +
      '    <label class="field req span-4"><span>응시자격 (직종을 고르면 자동 입력 · 수정 가능)</span><textarea rows="3" id="s-req" data-sf="req" placeholder="예: 자격조건 없음">' + esc(s.req) + '</textarea></label>' +
      '  </div>' +
      '  <div id="s-req-kind-note" class="banner info"></div>' +
      '  <p class="hint">일반 채용 응시자격은 지침 [붙임1] 직종별 자격요건을 자동으로 채우고, <b>대체인력</b>은 일반 채용과 구분되는 대체인력 기준을 적용합니다(예: 초등돌봄전담사 대체인력은 자격증 소지자 우선·필수 아님, 방과후학교지원가·전문상담사 등 별도 기준). 정확한 요건은 공정채용 지침 Ⅲ·Ⅳ·Ⅷ 및 [붙임1]을 확인하세요.</p>' +
      '</div>' +

      '<div class="card">' +
      '  <h2><span class="step-no">3</span>달력 일정 설정 · 공정채용 자동 검증</h2>' +
      '  <div class="sched-layout">' +
      '    <div class="cal-box">' +
      '      <div class="cal-head"><button type="button" class="btn xs" id="s-cal-prev" aria-label="이전 달">◀</button><b id="s-cal-title"></b><button type="button" class="btn xs" id="s-cal-next" aria-label="다음 달">▶</button></div>' +
      '      <div class="cal-active-hint">달력에서 날짜를 누르면 <b id="s-cal-active-label">공고 시작일</b>이(가) 설정됩니다.</div>' +
      '      <div class="cal-grid" id="s-calendar"></div>' +
      '      <div class="cal-legend"><span class="lg notice">공고</span><span class="lg apply">접수</span><span class="lg doc">서류발표</span><span class="lg interview">면접</span><span class="lg final">최종발표</span><span class="lg hire">임용</span></div>' +
      '    </div>' +
      '    <div class="sched-fields">' +
      '      <div class="form-grid cols-2">' +
      dateFields.map(function (f) {
        return '<label class="field req"><span>' + f[1] + '</span><input type="date" class="s-date" id="sf-' + f[0] + '" data-sf="dates.' + f[0] + '" data-cal-key="' + f[0] + '" value="' + esc(s.dates[f[0]]) + '"></label>';
      }).join('') +
      '      </div>' +
      '      <div class="row-inline">' +
      '        <label class="check"><input type="checkbox" data-sf="changeNotice"' + (s.changeNotice ? ' checked' : '') + '> 공고 내용 변경(변경공고)</label>' +
      '        <label class="field opt inline"><span>변경공고일</span><input type="date" id="sf-changeDate" data-sf="changeDate" data-cal-key="changeDate" value="' + esc(s.changeDate) + '"></label>' +
      '      </div>' +
      '      <div class="form-grid cols-2">' +
      '        <label class="field opt"><span>면접위원 총수 (명)</span><input type="number" min="1" step="1" data-sf="panelTotal" value="' + num(s.panelTotal) + '"></label>' +
      '        <label class="field opt"><span>그중 외부위원 수 (명)</span><input type="number" min="0" step="1" data-sf="panelExternal" value="' + num(s.panelExternal) + '"></label>' +
      '      </div>' +
      '      <div class="row-inline checks">' +
      '        <label class="check"><input type="checkbox" id="s-foreign-check" data-sf="foreignCheck"' + (s.foreignCheck ? ' checked' : '') + '> 외국인 취업 가능 체류자격 확인</label>' +
      '        <label class="check"><input type="checkbox" id="s-panel-check" data-sf="panelCheck"' + (s.panelCheck ? ' checked' : '') + '> 면접위원 자격 및 제척·회피 확인</label>' +
      '      </div>' +
      '      <p class="hint">달력에서 날짜를 고르려면 먼저 아래 일정 칸(또는 라벨)을 눌러 대상을 고르세요. 날짜 칸을 직접 고쳐도 됩니다.</p>' +
      '    </div>' +
      '  </div>' +
      '  <div id="s-validation-wrap"></div>' +
      '</div>' +

      '<div class="card">' +
      '  <h2><span class="step-no">4</span>확인 · 출력</h2>' +
      '  <div class="doc-toolbar">' +
      '    <div class="seg" role="tablist" aria-label="문서 선택">' +
      '      <button type="button" class="seg-btn active" data-s-doc-view="plan">채용계획(안)</button>' +
      '      <button type="button" class="seg-btn" data-s-doc-view="notice">채용공고문</button>' +
      '      <button type="button" class="seg-btn" data-s-doc-view="draft">K-에듀파인 기안문</button>' +
      '    </div>' +
      '    <div class="btn-row">' +
      '      <button type="button" class="btn primary" id="s-print">🖨 인쇄 / PDF 저장</button>' +
      '      <button type="button" class="btn" id="s-dl-doc">Word (.doc)</button>' +
      '      <button type="button" class="btn" id="s-dl-docx">워드 (.docx)</button>' +
      '      <button type="button" class="btn" id="s-dl-hwpx">한글 (.hwpx)</button>' +
      '      <button type="button" class="btn accent" id="s-copy-draft">📋 K-에듀파인 기안문 복사</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="preview-frame"><div id="s-doc-preview"></div></div>' +
      '  <p class="hint">근로계약서 · 면접위원 서약서 · 결격사유 확인서 · 비위면직자 체크리스트는 아래 <b>6. 근로계약서 · 채용서류 작성</b>에서 만들고 인쇄·저장합니다.</p>' +
      '</div>' +
      prescreenCardHtml() +
      contractCardHtml() +
      fairCardHtml();
  }

  function staffJobOptionsHtml(group, selected) {
    var list = D.STAFF_GROUPS[group] || [];
    return list.map(function (j) {
      return '<option value="' + esc(j.name) + '"' + (j.name === selected ? ' selected' : '') + '>' + esc(j.name) + '</option>';
    }).join('');
  }
  function staffJobReq(group, job) {
    var list = D.STAFF_GROUPS[group] || [];
    for (var i = 0; i < list.length; i++) if (list[i].name === job) return list[i].req;
    return '';
  }
  function staffReqFor(job, hireKind) {
    var base = staffJobReq(S.staff.jobGroup, job);
    if (hireKind !== 'substitute') return base;
    var sub = (D.STAFF_SUBSTITUTE_REQ || {})[job];
    if (sub) return sub;
    return (base ? base + '\n' : '') + '※ 대체인력 자격요건: 일반 채용과 구분되는 별도 기준이 있을 수 있으므로 공정채용 지침 Ⅲ·Ⅳ·Ⅷ 및 [붙임1]의 대체인력 기준을 확인하세요.';
  }
  function renderStaffReqNote() {
    var box = el('s-req-kind-note');
    if (!box) return;
    var s = S.staff;
    if (s.hireKind === 'substitute') {
      var sub = (D.STAFF_SUBSTITUTE_REQ || {})[s.job];
      box.innerHTML = '<b>대체인력 자격요건 — 일반 채용과 구분</b><br>' + esc(sub || (s.job + ': 일반 채용 자격요건과 구분되는 별도 기준이 있을 수 있습니다. 공정채용 지침 Ⅲ·Ⅳ·Ⅷ 및 [붙임1] 확인')) + '<br><span class="muted">예: 초등돌봄전담사 대체인력은 자격증 소지자 우선(필수 아님) · 방과후학교지원가·전문상담사 등은 별도 기준</span>';
    } else {
      box.innerHTML = '<b>일반 채용 자격요건</b> — 지침 [붙임1] 직종별 자격요건을 적용했습니다. 기간제직종·특수운영직군은 직종별 사업계획에 따릅니다. 대체인력 채용으로 바꾸면 대체인력 기준으로 자동 전환됩니다.';
    }
  }

  function renderStaffCalendar() {
    var s = S.staff;
    var ym = s.calMonth.split('-');
    var y = +ym[0], m = +ym[1];
    var title = el('s-cal-title');
    if (title) title.textContent = y + '년 ' + m + '월';
    var grid = el('s-calendar');
    if (!grid) return;
    var d = s.dates;
    var marks = {};
    function mark(key, cls) { if (d[key]) { (marks[d[key]] = marks[d[key]] || []).push(cls); } }
    mark('noticeStart', 'notice'); mark('noticeStart', 'notice');
    if (d.applyStart && d.applyEnd) {
      var cur = d.applyStart, guard = 0;
      while (cur <= d.applyEnd && guard < 60) { (marks[cur] = marks[cur] || []).push('apply'); cur = U.addDays(cur, 1); guard++; }
      (marks[d.applyEnd] = marks[d.applyEnd] || []).push('apply-end');
    }
    mark('noticeStart', 'notice');
    mark('docPass', 'doc'); mark('interview', 'interview'); mark('finalPass', 'final'); mark('hireStart', 'hire');
    if (s.changeNotice && s.changeDate) (marks[s.changeDate] = marks[s.changeDate] || []).push('change');

    var first = new Date(y, m - 1, 1);
    var startWd = first.getDay();
    var days = U.daysInMonth(y, m - 1);
    var cells = [];
    ['일', '월', '화', '수', '목', '금', '토'].forEach(function (w, i) {
      cells.push('<div class="cal-wd' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + '">' + w + '</div>');
    });
    for (var b = 0; b < startWd; b++) cells.push('<div class="cal-cell blank"></div>');
    for (var day = 1; day <= days; day++) {
      var iso = y + '-' + U.pad2(m) + '-' + U.pad2(day);
      var wd = new Date(y, m - 1, day).getDay();
      var cls = ['cal-cell'];
      if (wd === 0) cls.push('sun'); if (wd === 6) cls.push('sat');
      if (U.isHoliday(iso)) cls.push('holiday'); if (iso === TODAY) cls.push('today');
      var curSel = (s.calActive === 'changeDate') ? s.changeDate : d[s.calActive];
      if (curSel === iso) cls.push('selected');
      var mk = marks[iso] || [];
      mk.forEach(function (k) { cls.push('mk-' + k); });
      cells.push('<button type="button" class="' + cls.join(' ') + '" data-cal-date="' + iso + '" title="' + esc(U.holidayName(iso) || '') + '">' +
        '<span class="dnum">' + day + '</span>' + (mk.length ? '<span class="dots">' + mk.map(function (k) { return '<i class="dot ' + k + '"></i>'; }).join('') + '</span>' : '') +
        '</button>');
    }
    grid.innerHTML = cells.join('');
    var activeLab = el('s-cal-active-label');
    if (activeLab) {
      var names = { noticeStart: '공고 시작일', applyStart: '원서접수 시작일', applyEnd: '원서접수 마감일', docPass: '서류전형 합격자 발표일', interview: '면접일', finalPass: '최종합격자 발표일', hireStart: '임용(계약) 예정일', changeDate: '변경공고일' };
      activeLab.textContent = names[s.calActive] || s.calActive;
    }
    qsa('#tab-staff .s-date, #tab-staff #sf-changeDate').forEach(function (inp) {
      inp.classList.toggle('cal-target', inp.getAttribute('data-cal-key') === s.calActive);
    });
  }

  function renderStaffValidation(v) {
    var s = S.staff;
    var wrap = el('s-validation-wrap');
    if (!wrap) return;
    var c = v.counts;
    var summaryCls = c.err ? 'err' : c.warn ? 'warn' : 'ok';
    var summaryText = '통과 ' + c.ok + ' · 주의 ' + c.warn + (c.err ? ' · 확인 필요 ' + c.err : '');
    var icons = { ok: '✓', warn: '!', err: '✕', info: 'i' };
    var html = '<div class="validation-head"><b>공정채용 자동 검증</b><span class="v-summary ' + summaryCls + '">' + summaryText + '</span></div>' +
      '<div class="validation-list">' + v.list.map(function (o) {
        return '<div class="v-item ' + o.level + '"><span class="v-ico">' + icons[o.level] + '</span><div><b>' + esc(o.title) + '</b><small>' + esc(o.detail) + '</small></div></div>';
      }).join('') + '</div>';
    wrap.innerHTML = html;
  }

  function renderStaffPreview() {
    var s = S.staff;
    lastStaffModels.plan = DOC.buildStaffPlan(s);
    lastStaffModels.notice = DOC.buildStaffNotice(s);
    lastStaffModels.draft = DOC.buildStaffDraft(s);
    lastStaffModels.contract = DOC.buildStaffContract(s, s.sc);
    lastStaffModels.pledge = DOC.buildPanelPledge(s, s.sc);
    lastStaffModels.disq = DOC.buildDisqualConfirm(s, s.sc);
    lastStaffModels.exclusion = DOC.buildExclusionCheck(s, s.sc);
    lastStaffModels.fair = DOC.buildFairGuide(s, s.sc);
    var box = el('s-doc-preview');
    if (!box) return;
    if (s.docView === 'draft') {
      box.innerHTML = '<div class="doc-sheet draft-sheet"><h1 class="doc-title">K-에듀파인 기안문</h1>' +
        '<p class="doc-sub">아래 내용을 복사해 K-에듀파인 기안문 본문에 붙여 넣으세요.</p>' +
        '<pre class="draft-pre" id="s-draft-text">' + esc(lastStaffModels.draft) + '</pre></div>';
    } else {
      var model = s.docView === 'notice' ? lastStaffModels.notice : lastStaffModels.plan;
      box.innerHTML = DOC.modelToSheetHtml(model);
    }
    qsa('#tab-staff [data-s-doc-view]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-s-doc-view') === s.docView);
    });
    var cbox = el('sc-doc-preview');
    if (cbox) cbox.innerHTML = DOC.modelToSheetHtml(currentContractModel());
    qsa('#tab-staff [data-sc-doc-view]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-sc-doc-view') === (s.sc.contractView || 'contract'));
    });
  }

  function refreshStaff(opt) {
    opt = opt || {};
    var s = S.staff;
    autoStaffContract();
    syncContractInputs();
    var jobSel = el('s-job');
    if (jobSel && opt.rebuildJobs) jobSel.innerHTML = staffJobOptionsHtml(s.jobGroup, s.job);
    var reqEl = el('s-req');
    if (reqEl && opt.setReq) reqEl.value = s.req;
    renderStaffReqNote();
    /* 기관명을 바꾸면 접수처·근무장소 기본값 동기화(사용자가 직접 바꾼 경우 제외) */
    if (opt.syncOrg) {
      if (s.reception === opt.oldOrg + ' 행정실' || !s.reception) s.reception = (s.org || '') + ' 행정실';
      qsa('#tab-staff [data-sf="reception"]').forEach(function (i) { i.value = s.reception; });
    }
    /* 임용 예정일과 근무 시작일 동기화 */
    if (opt.syncHireStart) {
      s.dates.hireStart = s.start;
      var hs = el('sf-hireStart'); if (hs) hs.value = s.start;
    }
    renderStaffCalendar();
    var v = staffValidation();
    renderStaffValidation(v);
    renderStaffPrescreen();
    renderStaffContractParts();
    renderStaffFair();
    renderStaffPreview();
    lastStaffValidation = v;
  }
  var lastStaffValidation = null;

  function saveInstitution() {
    var s = S.staff;
    var data = {
      org: s.org, headTitle: s.headTitle, reception: s.reception, noticeNo: s.noticeNo, orgAddr: s.orgAddr,
      phone: s.phone, email: s.email, reserveRate: s.reserveRate, wageYear: s.wageYear, basis: s.basis
    };
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(data));
      setSaveNote('기관 기본정보를 이 브라우저에 저장했습니다 (' + new Date().toLocaleTimeString('ko-KR', { hour12: false }) + ').');
      return true;
    } catch (e) { setSaveNote('저장할 수 없습니다: ' + e.message); return false; }
  }
  function setSaveNote(t) {
    S.staff.saveNote = t;
    var n = el('s-save-note'); if (n) n.textContent = t;
  }
  function loadInstitution() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) { setSaveNote('기관 기본정보는 이 브라우저에만 저장됩니다. (저장된 값 없음)'); return; }
      var d = JSON.parse(raw);
      ['org', 'headTitle', 'reception', 'noticeNo', 'orgAddr', 'phone', 'email', 'reserveRate', 'wageYear', 'basis'].forEach(function (k) {
        if (d[k] != null) S.staff[k] = d[k];
      });
      setSaveNote('이 브라우저에 저장된 기관 기본정보를 불러왔습니다. (공용 PC에서는 작업 후 지워 주세요)');
    } catch (e) { setSaveNote('저장값을 읽지 못했습니다.'); }
  }

  function onStaffFieldChange(field, val) {
    var s = S.staff;
    var opt = {};
    if (field.indexOf('dates.') === 0) {
      var k = field.split('.')[1];
      s.dates[k] = val;
      if (k === 'hireStart') { s.start = val; }
      if (k === 'noticeStart' && val) { s.calMonth = val.slice(0, 7); }
      if (k === 'hireStart' && val) { var sd = el('s-start'); if (sd) sd.value = val; }
    } else if (field === 'jobGroup') {
      s.jobGroup = val;
      var list = D.STAFF_GROUPS[val] || [];
      s.job = list.length ? list[0].name : '';
      s.req = list.length ? staffReqFor(s.job, s.hireKind) : '';
      opt.rebuildJobs = true; opt.setReq = true;
    } else if (field === 'job') {
      s.job = val;
      var r = staffReqFor(val, s.hireKind);
      if (r) { s.req = r; opt.setReq = true; }
    } else if (field === 'hireKind') {
      s.hireKind = val;
      var r2 = staffReqFor(s.job, val);
      if (r2) { s.req = r2; opt.setReq = true; }
    } else if (field === 'contractType') {
      s.contractType = val;
      if (val === '무기') s.sc.kind = '무기계약';
      else if (s.sc.kind === '무기계약') s.sc.kind = '기간제';
    } else if (field === 'start') {
      s.start = val; s.dates.hireStart = val;
      opt.syncHireStart = true;
      var hs = el('sf-hireStart'); if (hs) hs.value = val;
    } else if (field === 'org') {
      var oldOrg = s.org; s.org = val; opt.oldOrg = oldOrg; opt.syncOrg = true;
    } else if (field === 'changeNotice') {
      s.changeNotice = val;
      if (val) s.calActive = 'changeDate';
    } else {
      var saved = ['reserveRate', 'wageYear', 'panelTotal', 'panelExternal'].indexOf(field) >= 0 ? num(val) : val;
      s[field] = saved;
    }
    /* 기관 기본정보는 자동 저장 */
    if (['org', 'headTitle', 'reception', 'noticeNo', 'orgAddr', 'phone', 'email', 'reserveRate', 'wageYear', 'basis'].indexOf(field) >= 0) {
      saveInstitution();
    }
    /* 학교 공통정보(학교명·주소·전화·기관장 직위)는 6개 탭에 공유되도록 저장 */
    if (STAFF_TO_SCHOOL[field]) setSchoolField(STAFF_TO_SCHOOL[field], s[field], 'staff');
    refreshStaff(opt);
  }

  function bindStaffEvents() {
    var panel = el('tab-staff');

    panel.addEventListener('change', function (ev) {
      var tg = ev.target;
      var scf = tg.getAttribute('data-scf');
      if (scf) { onStaffContractFieldChange(scf, readInput(tg)); return; }
      var psf = tg.getAttribute('data-ps');
      if (psf) { onStaffPrescreenChange(psf, readInput(tg)); return; }
      var field = tg.getAttribute('data-sf');
      if (field) {
        var val = readInput(tg);
        onStaffFieldChange(field, val);
      }
    });
    panel.addEventListener('input', function (ev) {
      var tg = ev.target;
      var allowAttr = tg.getAttribute && tg.getAttribute('data-sc-allow');
      if (allowAttr) {
        var idx = +tg.getAttribute('data-idx');
        var aObj = S.staff.sc.allowances[idx];
        if (!aObj) return;
        aObj[allowAttr] = allowAttr === 'amount' ? (tg.value === '' ? '' : num(tg.value)) : tg.value;
        renderStaffContractParts();
        renderStaffFair();
        renderStaffPreview();
        return;
      }
      var scfIn = tg.getAttribute && tg.getAttribute('data-scf');
      if (scfIn) {
        if (tg.type === 'checkbox' || tg.tagName === 'SELECT' || tg.type === 'date' || tg.type === 'time' || tg.type === 'number') return; // change에서 처리
        onStaffContractFieldChange(scfIn, tg.value);
        return;
      }
      var field = tg.getAttribute('data-sf');
      if (!field) return;
      if (tg.type === 'checkbox' || tg.tagName === 'SELECT' || tg.type === 'date' || tg.type === 'number') return; // change에서 처리
      var s = S.staff;
      s[field] = tg.value;
      if (STAFF_TO_SCHOOL[field]) setSchoolField(STAFF_TO_SCHOOL[field], tg.value, 'staff');
      if (['org', 'headTitle', 'reception', 'noticeNo', 'orgAddr', 'phone', 'email', 'basis'].indexOf(field) >= 0) saveInstitution();
      /* 문서 미리보기만 가볍게 갱신 */
      if (['duties', 'pref', 'req', 'hours', 'workplace', 'payText', 'reason'].indexOf(field) >= 0) {
        if (['duties', 'hours', 'workplace', 'payText'].indexOf(field) >= 0) { autoStaffContract(); syncContractInputs(); renderStaffContractParts(); }
        renderStaffPreview();
      }
      if (field === 'org') {
        var oldOrg = S.staff._lastOrg || '';
        if (s.reception === oldOrg + ' 행정실') {
          s.reception = tg.value + ' 행정실';
          qsa('#tab-staff [data-sf="reception"]').forEach(function (i) { i.value = s.reception; });
        }
        S.staff._lastOrg = tg.value;
      }
      if (field === 'org' || field === 'headTitle' || field === 'phone' || field === 'orgAddr') { renderStaffContractParts(); renderStaffPreview(); }
    });
    panel.addEventListener('focusin', function (ev) {
      var key = ev.target.getAttribute && ev.target.getAttribute('data-cal-key');
      if (key) { S.staff.calActive = key; renderStaffCalendar(); }
    });
    panel.addEventListener('click', function (ev) {
      var tg = ev.target.closest ? ev.target.closest('button, .s-date') : null;
      var s = S.staff;
      /* 달력 날짜 클릭 */
      var calBtn = ev.target.closest ? ev.target.closest('[data-cal-date]') : null;
      if (calBtn) {
        var iso = calBtn.getAttribute('data-cal-date');
        var key = s.calActive || 'noticeStart';
        if (key === 'changeDate') {
          s.changeDate = iso;
        } else {
          s.dates[key] = iso;
          if (key === 'hireStart') { s.start = iso; var sd = el('s-start'); if (sd) sd.value = iso; }
        }
        var inp = el('sf-' + key); if (inp) inp.value = iso;
        refreshStaff({});
        return;
      }
      /* 일정 대상 선택: 라벨(라벨을 감싼 field) 클릭 시 data-cal-key를 읽는다 */
      var lab = ev.target.closest ? ev.target.closest('label.field') : null;
      if (lab) {
        var inpKey = lab.querySelector('[data-cal-key]');
        if (inpKey) { s.calActive = inpKey.getAttribute('data-cal-key'); renderStaffCalendar(); }
      }
      if (!tg) return;
      if (tg.hasAttribute('data-s-doc-view')) {
        s.docView = tg.getAttribute('data-s-doc-view');
        renderStaffPreview();
        return;
      }
      if (tg.hasAttribute('data-sc-doc-view')) {
        s.sc.contractView = tg.getAttribute('data-sc-doc-view');
        renderStaffPreview();
        return;
      }
      if (tg.hasAttribute('data-sc-allow-del')) {
        var di = +tg.getAttribute('data-sc-allow-del');
        s.sc.allowances.splice(di, 1);
        renderAllowList();
        renderStaffContractParts();
        renderStaffPreview();
        return;
      }
      switch (tg.id) {
        case 's-cal-prev': case 's-cal-next': {
          var ym = s.calMonth.split('-'); var y = +ym[0], m = +ym[1];
          if (tg.id === 's-cal-prev') { m--; if (m < 1) { m = 12; y--; } }
          else { m++; if (m > 12) { m = 1; y++; } }
          s.calMonth = y + '-' + U.pad2(m);
          renderStaffCalendar();
          break;
        }
        case 's-save-inst': saveInstitution(); toast('기관 기본정보를 이 브라우저에 저장했습니다.'); break;
        case 's-clear-inst':
          try { localStorage.removeItem(LS_KEY); localStorage.removeItem(SCHOOL_LS_KEY); } catch (e) { /* ignore */ }
          schoolInfo = { schoolName: S.teacher.schoolName || '', schoolAddress: S.teacher.schoolAddress || '', schoolPhone: S.teacher.schoolPhone || '', headTitle: S.teacher.headTitle || '' };
          setSaveNote('저장값을 지웠습니다. (현재 입력칸의 내용은 그대로이며, 다시 입력하면 자동으로 저장됩니다)');
          toast('저장된 기관·학교 정보를 지웠습니다.');
          break;
        case 's-print': printStaffDoc(); break;
        case 's-dl-doc': dlStaff('doc'); break;
        case 's-dl-docx': dlStaff('docx'); break;
        case 's-dl-hwpx': dlStaff('hwpx'); break;
        case 'sc-print': printStaffContractDoc(); break;
        case 'sc-dl-doc': dlStaffContract('doc'); break;
        case 'sc-dl-docx': dlStaffContract('docx'); break;
        case 'sc-dl-hwpx': dlStaffContract('hwpx'); break;
        case 'sc-allow-add':
          s.sc.allowances.push({ name: '', amount: '' });
          renderAllowList();
          break;
        case 's-copy-draft':
          copyText(lastStaffModels.draft).then(function (ok) {
            toast(ok ? 'K-에듀파인 기안문을 클립보드에 복사했습니다.' : '복사에 실패했습니다. 미리보기의 텍스트를 직접 선택해 복사하세요.', ok ? '' : 'err');
          });
          break;
        default: break;
      }
    });
  }

  function staffModelForCurrent() {
    var s = S.staff;
    if (s.docView === 'notice') return lastStaffModels.notice;
    if (s.docView === 'draft') {
      var lines = lastStaffModels.draft.split('\n');
      var model = [{ t: 'title', text: function () { var f = lines.find(function (l) { return l.indexOf('채용 계획(안)') >= 0; }); return f ? f.trim() : '교육공무직 채용 계획(안)'; }() }];
      lines.forEach(function (ln) { model.push({ t: 'p', text: ln || ' ' }); });
      return model;
    }
    return lastStaffModels.plan;
  }
  function printStaffDoc() {
    var model = staffModelForCurrent();
    if (!model || !model.length) { toast('문서를 만들 수 없습니다.'); return; }
    printRootHtml(DOC.modelToSheetHtml(model));
  }
  function staffFileBase() {
    var s = S.staff;
    var view = s.docView === 'notice' ? '채용공고문' : s.docView === 'draft' ? '기안문' : '채용계획안';
    return view + '_' + (s.job || '직종') + '_' + s.noticeNo;
  }
  function dlStaff(kind) {
    var model = staffModelForCurrent();
    var base = staffFileBase();
    try {
      if (kind === 'doc') { downloadText(base + '.doc', DOC.modelToDocFile(model, base), 'application/msword'); toast('Word(.doc) 파일을 내려받았습니다.'); }
      else if (kind === 'docx') { downloadU8(base + '.docx', DOC.modelToDocxU8(model), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); toast('워드(.docx) 파일을 내려받았습니다.'); }
      else if (kind === 'hwpx') { downloadU8(base + '.hwpx', DOC.modelToHwpxU8(model), 'application/hwp+zip'); toast('한글(.hwpx) 파일을 내려받았습니다.'); }
    } catch (e) {
      console.error(e);
      toast('파일 생성 중 문제가 생겼습니다: ' + e.message, 'err');
    }
  }

  /* =====================================================================
     탭2 — 사전심사제 · 근로계약서 · 채용서류
     ===================================================================== */
  function defaultStaffContract() {
    return {
      kind: '기간제', workNature: '상시근무', probation: '미적용', probationMonths: 3,
      workerName: '', workerBirth: '', workerAddr: '', workerPhone: '',
      workplace: '',
      startTime: '08:30', endTime: '17:30', breakStart: '12:00', breakEnd: '13:00',
      weeklyHours: 40, workDays: '월요일 ~ 금요일',
      payType: '월급', basePay: '',
      allowances: [{ name: '근속수당', amount: '' }, { name: '정액급식비', amount: '' }, { name: '직무관련수당', amount: '' }],
      holidayBonus: '', annualBonus: '',
      payDay: '매월 17일', payMethod: '계좌이체', bank: '', account: '',
      weeklyHoliday: '일요일', annualLeave: '「근로기준법」 제60조 및 조례 시행규칙 제49조',
      ins: { employment: true, pension: true, health: true, ltc: true, accident: true },
      signDate: TODAY,
      orgAddr: '', orgPhone: '',
      panelName: '', panelOrg: '', panelTitle: '', panelDate: TODAY,
      contractView: 'contract',
      timeEdited: false, natureEdited: false, probationManual: false, insEdited: false
    };
  }

  function optSelected(v, cur) {
    return String(v) === String(cur) ? ' selected' : '';
  }

  function parseStaffHours(text) {
    var out = {};
    var t = String(text || '');
    var m = t.match(/주\s*(\d+(?:\.\d+)?)\s*시간/);
    if (m) out.weeklyHours = Number(m[1]);
    var tm = t.match(/(\d{1,2}):(\d{2})\s*[~∼\-–]\s*(\d{1,2}):(\d{2})/);
    if (tm) { out.startTime = U.pad2(+tm[1]) + ':' + tm[2]; out.endTime = U.pad2(+tm[3]) + ':' + tm[4]; }
    var dm = t.match(/([월화수목금토일])\s*[~∼\-–]\s*([월화수목금토일])/);
    if (dm) out.workDays = dm[1] + '요일 ~ ' + dm[2] + '요일';
    return out;
  }

  function staffContractDurationMonths() {
    var s = S.staff;
    if (!s.start || !s.end) return null;
    /* 종료일 포함 달력상 개월 — 2027-01-01~06-30 = 정확히 6개월(수습기간 6개월 이상 판정) */
    return U.calendarMonths(s.start, s.end);
  }

  /* 근로형태·근로시간 입력값에 따라 계약서 기본값을 자동 연동 */
  function autoStaffContract() {
    var s = S.staff, sc = s.sc;
    if (!sc) return;
    var parsed = parseStaffHours(s.hours);
    if (!sc.timeEdited) {
      if (parsed.startTime) sc.startTime = parsed.startTime;
      if (parsed.endTime) sc.endTime = parsed.endTime;
      if (parsed.weeklyHours != null) sc.weeklyHours = parsed.weeklyHours;
      if (parsed.workDays) sc.workDays = parsed.workDays;
    }
    var wh = num(sc.weeklyHours);
    if (!sc.natureEdited) {
      if (wh > 0 && wh < 15) sc.workNature = '초단시간';
      else if (wh > 0 && wh < 40) sc.workNature = '단시간';
      else if (sc.workNature === '초단시간' || sc.workNature === '단시간') sc.workNature = '상시근무';
    }
    if (sc.workNature === '초단시간' && !sc.insEdited) {
      sc.ins = { employment: false, pension: false, health: false, ltc: false, accident: true };
    }
    if (!sc.probationManual) {
      var months = staffContractDurationMonths();
      if (sc.kind === '무기계약') { sc.probation = '적용'; }
      else if (sc.kind === '기간제') { sc.probation = (months != null && months >= 6 && sc.workNature !== '초단시간') ? '적용' : '미적용'; }
      else { sc.probation = '미적용'; }
      if (sc.workNature === '초단시간') sc.probation = '미적용';
    }
  }

  function syncContractInputs() {
    var sc = S.staff.sc;
    qsa('#tab-staff [data-scf]').forEach(function (inp) {
      var path = inp.getAttribute('data-scf');
      var v = getPath(sc, path);
      if (inp.type === 'checkbox') inp.checked = !!v;
      else inp.value = (v == null ? '' : v);
    });
  }

  function prescreenCardHtml() {
    var ps = S.staff.ps || {};
    var items = [
      ['lecturer', '기간제교원 및 강사', '사전심사 제외 대상'],
      ['sportsCoach', '학교운동부지도자', '사전심사 제외 대상'],
      ['transportIncl', '통학 차량 임차계약에 포함하여 계약한 인력', '사전심사 제외 대상'],
      ['specialOp', '특수운영직군 종사자(추가 근로계약(1년)이 보장된 자)', '사전심사 제외 대상'],
      ['oneOff', '일회성 단기 기간제 채용(3개월 미만 등)', '심사 생략 사유'],
      ['substitute', '결원 대체 채용(휴직·휴가 등)', '심사 생략 사유'],
      ['service', '용역근로자(용역업체 소속으로 학교에서 근무)', '사전심사 대상 구분']
    ];
    return '' +
      '<div class="card" id="s-prescreen-card">' +
      '  <h2><span class="step-no">5</span>비정규직 채용 사전심사제 대상 체크</h2>' +
      '  <p class="hint">근거: 「강원특별자치도교육감 소속 교육공무직의 임용 등에 관한 조례 시행규칙」 제9조의2 · 「2025년 비정규직 채용 사전심사제 운영 계획」(예산과-8801, 2025. 7. 1.) · 「2025년 교육공무직원 업무편람」 Ⅱ.1.나. <b>기간제근로자 및 용역근로자</b>를 임용하려는 경우 사전심사를 받아야 합니다. 아래 항목으로 대상 여부를 확인하세요.</p>' +
      '  <div class="check-grid">' +
      items.map(function (it) {
        return '<label class="check-line-block"><input type="checkbox" data-ps="' + it[0] + '"' + (ps[it[0]] ? ' checked' : '') + '><span><b>' + esc(it[1]) + '</b> <small class="muted">— ' + esc(it[2]) + '</small></span></label>';
      }).join('') +
      '  </div>' +
      '  <div id="s-prescreen-result"></div>' +
      '  <p class="hint">정기 심사는 심사 결과가 예산 반영될 수 있는 시기에 맞춰 연 1회 실시합니다. 2025년 계획 기준으로 채용기관(학교)은 다음 연도 비정규직 채용계획서(서식1)를 7월 중 사업부서로, 사업부서는 비정규직 채용검토서(서식2)를 총괄부서(행정국 예산과)로 제출합니다. 정기 심사 시점 외 급박한 채용은 수시 심사(사유 발생 시, 자체심사단)를 받습니다.</p>' +
      '</div>';
  }

  function allowRowHtml(a, i) {
    return '<tr><td><input type="text" class="cell-date" data-sc-allow="name" data-idx="' + i + '" value="' + esc(a.name || '') + '" placeholder="예: 정액급식비"></td>' +
      '<td class="num"><input type="number" class="cell-num" data-sc-allow="amount" data-idx="' + i + '" value="' + (a.amount === '' || a.amount == null ? '' : num(a.amount)) + '" min="0" step="1000"></td>' +
      '<td><button type="button" class="btn xs danger" data-sc-allow-del="' + i + '">삭제</button></td></tr>';
  }

  function contractCardHtml() {
    var s = S.staff, sc = s.sc;
    var ins = sc.ins || {};
    return '' +
      '<div class="card" id="s-contract-card">' +
      '  <div class="card-head"><h2><span class="step-no">6</span>근로계약서 · 채용서류 작성</h2>' +
      '    <div class="legend"><span class="pill req-pill">노란 칸 = 꼭</span><span class="pill opt-pill">연두 칸 = 알면 넣어요</span></div></div>' +
      '  <p class="hint">위 <b>2. 직종·근로조건</b>에 입력한 기관·직종·근로기간·근무시간·보수·담당업무가 근로계약서에 <b>자동 연동</b>됩니다. 근로자 성명·생년월일·주소·연락처는 <b>저장하지 않으며</b>(localStorage 미저장), 주민등록번호 입력칸은 없습니다 — 서명 시 자필 기재.</p>' +
      '  <div class="readout" id="sc-linked-summary"></div>' +
      '  <h3>계약 조건</h3>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>근로계약 형태</span><select data-scf="kind">' +
      '      <option value="무기계약"' + optSelected('무기계약', sc.kind) + '>무기계약(기간의 정함 없음)</option>' +
      '      <option value="기간제"' + optSelected('기간제', sc.kind) + '>기간제(기간의 정함 있음)</option>' +
      '      <option value="대체(월급제)"' + optSelected('대체(월급제)', sc.kind) + '>기간제 대체인력(월급제)</option>' +
      '      <option value="대체(일급제)"' + optSelected('대체(일급제)', sc.kind) + '>기간제 대체인력(일급제)</option>' +
      '    </select></label>' +
      '    <label class="field req"><span>근무 형태 (직종 특례)</span><select data-scf="workNature">' +
      '      <option value="상시근무"' + optSelected('상시근무', sc.workNature) + '>상시근무</option>' +
      '      <option value="방학중 비상시근무"' + optSelected('방학중 비상시근무', sc.workNature) + '>방학중 비상시근무(방학 중 비근무)</option>' +
      '      <option value="단시간"' + optSelected('단시간', sc.workNature) + '>단시간근로(주 15시간 이상 ~ 40시간 미만)</option>' +
      '      <option value="초단시간"' + optSelected('초단시간', sc.workNature) + '>초단시간근로(주 15시간 미만)</option>' +
      '    </select></label>' +
      '    <label class="field req"><span>수습기간</span><select data-scf="probation">' +
      '      <option value="적용"' + optSelected('적용', sc.probation) + '>적용(신규)</option>' +
      '      <option value="미적용"' + optSelected('미적용', sc.probation) + '>미적용</option>' +
      '    </select></label>' +
      '    <label class="field opt"><span>수습기간 (개월)</span><input type="number" min="1" max="6" step="1" data-scf="probationMonths" value="' + num(sc.probationMonths) + '"></label>' +
      '    <label class="field opt span-2"><span>근무장소(부서)</span><input type="text" data-scf="workplace" value="' + esc(sc.workplace) + '" placeholder="비우면 2단계 근무장소 또는 기관명"></label>' +
      '    <label class="field opt span-2"><span>계약 작성일자</span><input type="date" data-scf="signDate" value="' + esc(sc.signDate) + '"></label>' +
      '  </div>' +
      '  <div id="sc-probation-note"></div>' +

      '  <h3>근로자 정보 <small class="muted">(저장 안 함 · 주민등록번호 입력칸 없음)</small></h3>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>근로자 성명</span><input type="text" data-scf="workerName" value="' + esc(sc.workerName) + '" placeholder="예: 홍길동"></label>' +
      '    <label class="field req"><span>생년월일</span><input type="date" data-scf="workerBirth" value="' + esc(sc.workerBirth) + '"></label>' +
      '    <label class="field req span-2"><span>주소</span><input type="text" data-scf="workerAddr" value="' + esc(sc.workerAddr) + '" placeholder="예: 강원특별자치도 춘천시 …"></label>' +
      '    <label class="field opt span-2"><span>연락처</span><input type="text" data-scf="workerPhone" value="' + esc(sc.workerPhone) + '" placeholder="예: 010-0000-0000"></label>' +
      '    <label class="field opt"><span>지급 은행</span><input type="text" data-scf="bank" value="' + esc(sc.bank) + '" placeholder="예: 농협"></label>' +
      '    <label class="field opt span-2"><span>지급 계좌번호</span><input type="text" data-scf="account" value="' + esc(sc.account) + '" placeholder="예: 000-0000-0000"></label>' +
      '  </div>' +

      '  <h3>근무시간 · 휴일 · 휴가</h3>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>근무 시작 시각</span><input type="time" data-scf="startTime" value="' + esc(sc.startTime) + '"></label>' +
      '    <label class="field req"><span>근무 종료 시각</span><input type="time" data-scf="endTime" value="' + esc(sc.endTime) + '"></label>' +
      '    <label class="field opt"><span>휴게 시작</span><input type="time" data-scf="breakStart" value="' + esc(sc.breakStart) + '"></label>' +
      '    <label class="field opt"><span>휴게 종료</span><input type="time" data-scf="breakEnd" value="' + esc(sc.breakEnd) + '"></label>' +
      '    <label class="field req"><span>1주 소정근로시간 (시간)</span><input type="number" min="1" max="52" step="1" data-scf="weeklyHours" value="' + num(sc.weeklyHours) + '"></label>' +
      '    <label class="field req span-2"><span>근무요일</span><input type="text" data-scf="workDays" value="' + esc(sc.workDays) + '" placeholder="예: 월요일 ~ 금요일"></label>' +
      '    <label class="field req"><span>주휴일</span><input type="text" data-scf="weeklyHoliday" value="' + esc(sc.weeklyHoliday) + '" placeholder="예: 일요일"></label>' +
      '    <label class="field opt span-4"><span>연차 유급휴가 기준 (계약서 문구)</span><input type="text" data-scf="annualLeave" value="' + esc(sc.annualLeave) + '"></label>' +
      '  </div>' +

      '  <h3>임금 구성</h3>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>임금 구분</span><select data-scf="payType">' +
      '      <option value="월급"' + optSelected('월급', sc.payType) + '>월급제</option>' +
      '      <option value="일급"' + optSelected('일급', sc.payType) + '>일급제</option>' +
      '      <option value="시급"' + optSelected('시급', sc.payType) + '>시급제</option>' +
      '    </select></label>' +
      '    <label class="field req"><span>기본급 (원)</span><input type="number" min="0" step="1000" data-scf="basePay" value="' + (sc.basePay === '' ? '' : num(sc.basePay)) + '" placeholder="예: 2100000"></label>' +
      '    <label class="field req"><span>임금 지급일</span><input type="text" data-scf="payDay" value="' + esc(sc.payDay) + '" placeholder="매월 17일"></label>' +
      '    <label class="field opt"><span>지급방법</span><select data-scf="payMethod">' +
      '      <option value="계좌이체"' + optSelected('계좌이체', sc.payMethod) + '>계좌이체</option>' +
      '      <option value="현금"' + optSelected('현금', sc.payMethod) + '>현금</option>' +
      '      <option value="기타"' + optSelected('기타', sc.payMethod) + '>기타</option>' +
      '    </select></label>' +
      '    <label class="field opt"><span>명절휴가비 (연, 원)</span><input type="number" min="0" step="10000" data-scf="holidayBonus" value="' + (sc.holidayBonus === '' ? '' : num(sc.holidayBonus)) + '"></label>' +
      '    <label class="field opt"><span>정기상여금 (연, 원)</span><input type="number" min="0" step="10000" data-scf="annualBonus" value="' + (sc.annualBonus === '' ? '' : num(sc.annualBonus)) + '"></label>' +
      '  </div>' +
      '  <div class="table-tools"><b class="ex-lbl">월 수당 항목</b><button type="button" class="btn sm" id="sc-allow-add">＋ 수당 추가</button></div>' +
      '  <div class="table-scroll" id="sc-allow-wrap"></div>' +
      '  <div class="summary-cards"><div class="sum-card pay"><span>기본급 + 수당 합계 (월)</span><strong id="sc-pay-total">0원</strong><small id="sc-pay-detail"></small></div></div>' +

      '  <h3>사회보험 적용</h3>' +
      '  <div class="row-inline checks">' +
      '    <label class="check"><input type="checkbox" data-scf="ins.employment"' + (ins.employment ? ' checked' : '') + '> 고용보험</label>' +
      '    <label class="check"><input type="checkbox" data-scf="ins.pension"' + (ins.pension ? ' checked' : '') + '> 국민연금</label>' +
      '    <label class="check"><input type="checkbox" data-scf="ins.health"' + (ins.health ? ' checked' : '') + '> 건강보험</label>' +
      '    <label class="check"><input type="checkbox" data-scf="ins.ltc"' + (ins.ltc ? ' checked' : '') + '> 장기요양보험</label>' +
      '    <label class="check"><input type="checkbox" data-scf="ins.accident"' + (ins.accident ? ' checked' : '') + '> 산업재해보상보험</label>' +
      '  </div>' +
      '  <p class="hint">초단시간(주 15시간 미만)은 국민연금·건강보험·고용보험 적용에서 제외되고 산업재해보상보험만 적용됩니다. 「구직자 1주 15시간 미만 초단시간근로자」 적용 제외 기준을 선택하면 아래 사회보험이 자동 해제됩니다.</p>' +

      '  <h3>면접위원 서약서 기재사항 <small class="muted">(저장 안 함)</small></h3>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field opt"><span>면접위원 성명</span><input type="text" data-scf="panelName" value="' + esc(sc.panelName) + '" placeholder="예: 김위원"></label>' +
      '    <label class="field opt"><span>소속</span><input type="text" data-scf="panelOrg" value="' + esc(sc.panelOrg) + '" placeholder="비우면 기관명"></label>' +
      '    <label class="field opt"><span>직위</span><input type="text" data-scf="panelTitle" value="' + esc(sc.panelTitle) + '" placeholder="예: 교사 / 외부위원"></label>' +
      '    <label class="field opt"><span>서약서 작성일</span><input type="date" data-scf="panelDate" value="' + esc(sc.panelDate) + '"></label>' +
      '    <label class="field opt span-2"><span>사용자(기관) 주소 <small class="ls-badge">브라우저에 자동 저장됨 · 6개 탭 공유</small></span><input type="text" data-scf="orgAddr" value="' + esc(sc.orgAddr) + '" placeholder="예: 강원특별자치도 춘천시 동면 ○○로 00"></label>' +
      '    <label class="field opt span-2"><span>사용자(기관) 전화 <small class="ls-badge">브라우저에 자동 저장됨 · 6개 탭 공유</small></span><input type="text" data-scf="orgPhone" value="' + esc(sc.orgPhone) + '" placeholder="예: 033-000-0000"></label>' +
      '  </div>' +

      '  <div id="sc-status"></div>' +
      '  <h3>문서 미리보기 · 출력</h3>' +
      '  <div class="doc-toolbar">' +
      '    <div class="seg" role="tablist" aria-label="채용서류 선택">' +
      '      <button type="button" class="seg-btn active" data-sc-doc-view="contract">표준 근로계약서</button>' +
      '      <button type="button" class="seg-btn" data-sc-doc-view="pledge">면접위원 서약서</button>' +
      '      <button type="button" class="seg-btn" data-sc-doc-view="disq">결격사유 확인서</button>' +
      '      <button type="button" class="seg-btn" data-sc-doc-view="exclusion">비위면직자 체크리스트</button>' +
      '      <button type="button" class="seg-btn" data-sc-doc-view="fair">공정수당·적정임금 안내</button>' +
      '    </div>' +
      '    <div class="btn-row">' +
      '      <button type="button" class="btn primary" id="sc-print">🖨 인쇄 / PDF 저장</button>' +
      '      <button type="button" class="btn" id="sc-dl-doc">Word (.doc)</button>' +
      '      <button type="button" class="btn" id="sc-dl-docx">워드 (.docx)</button>' +
      '      <button type="button" class="btn" id="sc-dl-hwpx">한글 (.hwpx)</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="preview-frame"><div id="sc-doc-preview"></div></div>' +
      '</div>';
  }

  function renderAllowList() {
    var wrap = el('sc-allow-wrap');
    if (!wrap) return;
    var list = S.staff.sc.allowances || [];
    var rows = list.map(allowRowHtml).join('');
    wrap.innerHTML = '<table class="grid-table"><thead><tr><th>수당 항목</th><th class="num">월 금액 (원)</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" class="empty">수당 항목이 없습니다. [＋ 수당 추가]를 누르세요.</td></tr>') + '</tbody></table>';
  }

  function renderStaffPrescreen() {
    var wrap = el('s-prescreen-result');
    if (!wrap) return;
    var s = S.staff, ps = s.ps || {}, P = D.PRESCREEN;
    var excl = [];
    if (ps.lecturer) excl.push('기간제교원 및 강사');
    if (ps.sportsCoach) excl.push('학교운동부지도자');
    if (ps.transportIncl) excl.push('통학 차량 임차계약 시 포함하여 계약한 인력');
    if (ps.specialOp) excl.push('특수운영직군 종사자(추가 근로계약(1년)이 보장된 자)');
    var isMugi = s.jobGroup === '무기계약직종' && s.contractType !== '기간제';
    var status, badge, cls, detail;
    if (excl.length) {
      status = '제외'; cls = 'ok'; badge = '사전심사 제외 대상';
      detail = '다음 제외 사유에 해당합니다: ' + excl.join(', ') + '. 제외 대상은 사전심사 없이 채용 절차를 진행할 수 있습니다.';
    } else if (isMugi) {
      status = '해당없음'; cls = 'info'; badge = '사전심사 대상 아님';
      detail = '무기계약직(기간의 정함 없음) 신규 채용은 사전심사 대상이 아니라 「강원특별자치도교육감 소속 무기계약근로자 정원관리규정」에 따른 정원 관리·사업부서 승인 사항입니다. 정원이 없는 학교(기관)는 사업부서로 정원을 신청하여 승인된 경우에 한해 채용합니다.';
    } else if (ps.oneOff || ps.substitute) {
      status = '생략가능'; cls = 'warn'; badge = '심사 생략 가능';
      detail = '일회성 단기 기간제 채용이나 결원 대체 채용 등에 해당해 심사를 생략할 수 있습니다. 다만 사업부서·총괄부서와의 사전 협의 여부를 확인하고 내부결재로 남겨 두세요.';
    } else {
      status = '대상'; cls = 'warn'; badge = '사전심사 대상';
      detail = (ps.service ? '용역근로자' : (s.jobGroup === '기간제직종' ? '기간제근로자' : (s.jobGroup === '특수운영직군' ? '기간제 특수운영직군 종사자' : '기간제근로자'))) + '에 해당합니다. 정기 심사(연 1회) 또는 수시 심사(사유 발생 시)를 받은 뒤 채용을 진행하세요.';
    }
    var rows = [
      ['대상', P.target],
      ['심사 제외', P.excludeList.join(' / ')],
      ['심사 생략', P.skipRule],
      ['정기 심사 절차', P.periodic],
      ['수시 심사 절차', P.adhoc]
    ];
    wrap.innerHTML = '' +
      '<div class="banner ' + cls + '" id="s-prescreen-banner"><b>판정: ' + badge + '</b><br>' + esc(detail) + '</div>' +
      '<div class="table-scroll"><table class="grid-table"><tbody>' +
      rows.map(function (r) { return '<tr><th style="width:16%;white-space:normal">' + esc(r[0]) + '</th><td>' + esc(r[1]).replace(/\n/g, '<br>') + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<p class="hint">제출서류(2025년 계획): 서식1 「다음 연도 비정규직 채용계획서」(채용기관 → 사업부서) · 서식2 「비정규직 채용검토서」(사업부서 → 행정국 예산과). 수시 심사는 사유 발생 시 사업부서 또는 총괄부서와 사전 협의 후 제출합니다.</p>';
  }

  function renderStaffContractParts() {
    var s = S.staff, sc = s.sc;
    var info = DOC.staffContractInfo(s, sc);
    var linked = el('sc-linked-summary');
    if (linked) {
      linked.innerHTML = '<b>2단계 자동 연동</b> — ' + esc(info.org + ' ' + info.headTitle) + ' · ' + esc(info.job + '(' + info.jobGroup + ', ' + s.count + '명)') +
        ' · ' + esc(info.kindLabel) + ' ' + esc((info.start ? U.fmtK(info.start) : '-') + ' ~ ' + (info.end ? U.fmtK(info.end) : '-') + (info.contractDays != null ? ' (' + info.contractDays + '일)' : '')) +
        ' · 주 ' + commaJs(info.weeklyHours) + '시간 (' + esc(info.t1 + '~' + info.t2) + ', ' + esc(info.workDays) + ')' +
        ' · ' + esc(info.natureLabel) +
        '<br><b>보수 기준</b> ' + esc(String(s.payText || '「강원특별자치도교육청 교육공무직 보수 기준」에 따름')) + ' / <b>담당업무</b> ' + esc(info.duties);
    }
    var pn = el('sc-probation-note');
    if (pn) {
      var msg;
      if (info.isUltra) msg = '<div class="banner info">초단시간근로자(주 15시간 미만)는 수습기간을 두지 않으며, 주휴일·연차유급휴가·퇴직급여 및 국민연금·건강보험·고용보험 적용이 제외됩니다(산재보험은 적용).</div>';
      else if (info.probationOn) msg = '<div class="banner ok">수습기간 <b>' + info.probationMonths + '개월</b> 적용 — ' + esc(U.fmtK(info.probStart) + ' ~ ' + U.fmtK(info.probEnd)) + ' (조례 시행규칙 제12조 · 무기계약·6개월 이상 기간제 신규 임용 시 3개월). 수습평가 결과 “미흡” 이하이면 수습기간 만료일에 계약이 종료됩니다.</div>';
      else msg = '<div class="banner info">수습기간 미적용 — ' + (info.kind === '기간제' ? '6개월 미만 기간제, 결원 대체, 1주 15시간 미만 단시간 등은 수습기간을 두지 않습니다(조례 시행규칙 제12조제2항).' : '현재 계약 형태 또는 근무형태에 따라 수습기간을 두지 않습니다.') + '</div>';
      pn.innerHTML = msg;
    }
    var tot = el('sc-pay-total'), det = el('sc-pay-detail');
    if (tot) tot.textContent = commaJs(info.payTotal) + '원';
    if (det) det.textContent = '기본급 ' + commaJs(info.basePay) + '원' + (info.allowTotal ? ' + 수당 ' + commaJs(info.allowTotal) + '원' : '') + ' · 지급일 ' + info.payDay + ' · ' + info.payMethod;
    var st = el('sc-status');
    if (st) {
      var miss = [];
      if (!String(sc.workerName || '').trim()) miss.push('근로자 성명');
      if (!sc.workerBirth) miss.push('생년월일');
      if (!String(sc.workerAddr || '').trim()) miss.push('주소');
      if (!sc.startTime || !sc.endTime) miss.push('근무 시각');
      if (!(num(sc.weeklyHours) > 0)) miss.push('1주 소정근로시간');
      if (!String(sc.workDays || '').trim()) miss.push('근무요일');
      if (sc.basePay === '' || sc.basePay == null) miss.push('기본급');
      if (!String(sc.payDay || '').trim()) miss.push('임금 지급일');
      if (!sc.signDate) miss.push('계약 작성일자');
      if (miss.length) st.innerHTML = '<div class="banner warn"><b>계약서 필수 항목이 비어 있습니다:</b> ' + esc(miss.join(', ')) + ' — 비어 있어도 미리보기·출력은 가능하며 빈칸(서명 시 기재 등)으로 표시됩니다.</div>';
      else st.innerHTML = '<div class="banner ok"><b>근로계약서 필수 항목이 입력되었습니다.</b> 「근로기준법」 제17조 필수 기재사항(임금 구성·계산방법·지급방법, 소정근로시간, 휴일, 연차 유급휴가, 취업 장소와 업무)이 문서에 반영됩니다.</div>';
    }
  }

  function commaJs(n) {
    var v = Math.round(Number(n) || 0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function refreshStaffContract(opt) {
    opt = opt || {};
    if (opt.syncInputs) syncContractInputs();
    if (opt.allowList) renderAllowList();
    renderStaffContractParts();
    renderStaffFair();
    renderStaffPreview();
  }

  function onStaffContractFieldChange(path, val, opt) {
    opt = opt || {};
    var s = S.staff, sc = s.sc;
    if (path === 'orgAddr' || path === 'orgPhone') {
      /* 계약서의 사용자(기관) 주소·전화는 공통 학교정보(학교 주소·학교 전화)와 같은 값이다 */
      setSchoolField(path === 'orgAddr' ? 'schoolAddress' : 'schoolPhone', val, 'staffContract');
      refreshStaffContract({ syncInputs: false });
      return;
    }
    if (path.indexOf('ins.') === 0) {
      setPath(sc, path, !!val);
      sc.insEdited = true;
    } else if (path === 'kind') {
      sc.kind = val;
      if (val === '무기계약') sc.workNature = sc.natureEdited ? sc.workNature : '상시근무';
      if (val.indexOf('대체') === 0 && !sc.probationManual) sc.probation = '미적용';
      autoStaffContract();
      syncContractInputs();
    } else if (path === 'workNature') {
      sc.workNature = val;
      sc.natureEdited = val !== '상시근무';
      if (val === '초단시간') {
        if (!sc.insEdited) sc.ins = { employment: false, pension: false, health: false, ltc: false, accident: true };
        if (!sc.probationManual) sc.probation = '미적용';
      } else if (val === '상시근무' || val === '단시간' || val === '방학중 비상시근무') {
        if (!sc.insEdited && sc.ins && (!sc.ins.employment || !sc.ins.pension || !sc.ins.health)) {
          sc.ins = { employment: true, pension: true, health: true, ltc: true, accident: true };
        }
      }
      autoStaffContract();
      syncContractInputs();
    } else if (path === 'probation') {
      sc.probation = val;
      sc.probationManual = true;
    } else if (path === 'startTime' || path === 'endTime' || path === 'workDays') {
      sc[path] = val;
      sc.timeEdited = true;
    } else if (path === 'weeklyHours') {
      sc.weeklyHours = val === '' ? '' : num(val);
      sc.timeEdited = true;
      if (!sc.natureEdited) autoStaffContract();
      syncContractInputs();
    } else if (path === 'probationMonths' || path === 'basePay' || path === 'holidayBonus' || path === 'annualBonus') {
      sc[path] = val === '' ? '' : num(val);
    } else {
      sc[path] = val;
    }
    refreshStaffContract({ syncInputs: path !== 'workerName' && path !== 'workerAddr' && path !== 'bank' && path !== 'account' && path !== 'workerPhone' && path !== 'orgAddr' && path !== 'orgPhone' });
  }

  function onStaffPrescreenChange(key, val) {
    if (!S.staff.ps) S.staff.ps = {};
    S.staff.ps[key] = !!val;
    renderStaffPrescreen();
  }

  function currentContractModel() {
    var s = S.staff;
    if (s.sc.contractView === 'pledge') return lastStaffModels.pledge;
    if (s.sc.contractView === 'disq') return lastStaffModels.disq;
    if (s.sc.contractView === 'exclusion') return lastStaffModels.exclusion;
    if (s.sc.contractView === 'fair') return lastStaffModels.fair;
    return lastStaffModels.contract;
  }
  function printStaffContractDoc() {
    var model = currentContractModel();
    if (!model || !model.length) { toast('문서를 만들 수 없습니다.'); return; }
    printRootHtml(DOC.modelToSheetHtml(model));
  }
  function staffContractFileBase() {
    var names = { contract: '표준근로계약서', pledge: '면접위원서약서', disq: '채용결격사유확인서', exclusion: '비위면직자취업제한체크리스트', fair: '공정수당적정임금안내' };
    var v = S.staff.sc.contractView || 'contract';
    return (names[v] || '표준근로계약서') + '_' + (S.staff.job || '직종') + '_' + S.staff.noticeNo;
  }
  function dlStaffContract(kind) {
    var model = currentContractModel();
    var base = staffContractFileBase();
    try {
      if (kind === 'doc') { downloadText(base + '.doc', DOC.modelToDocFile(model, base), 'application/msword'); toast('Word(.doc) 파일을 내려받았습니다.'); }
      else if (kind === 'docx') { downloadU8(base + '.docx', DOC.modelToDocxU8(model), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); toast('워드(.docx) 파일을 내려받았습니다.'); }
      else if (kind === 'hwpx') { downloadU8(base + '.hwpx', DOC.modelToHwpxU8(model), 'application/hwp+zip'); toast('한글(.hwpx) 파일을 내려받았습니다.'); }
    } catch (e) {
      console.error(e);
      toast('파일 생성 중 문제가 생겼습니다: ' + e.message, 'err');
    }
  }

  /* =====================================================================
     탭3 — 늘봄학교 외부강사 (위수탁 계약서·서류)
     ===================================================================== */
  function defaultLaborState() {
    var d = (D.NEULBOM && D.NEULBOM.laborIns) || {};
    return {
      gross: '', nonTaxable: '0',
      empOn: true, sanOn: true, multiSchool: false,
      expenseRate: d.expenseRate != null ? d.expenseRate : 19.3,
      applyThreshold: d.applyThreshold != null ? d.applyThreshold : 800000,
      baseMin: d.baseMin != null ? d.baseMin : 1330000,
      baseMax: d.baseMax != null ? d.baseMax : 40572500,
      empOrgRate: d.empOrgRate != null ? d.empOrgRate : 0.8,
      empSelfRate: d.empSelfRate != null ? d.empSelfRate : 0.8,
      sanOrgRate: d.sanOrgRate != null ? d.sanOrgRate : 0.33,
      sanSelfRate: d.sanSelfRate != null ? d.sanSelfRate : 0.33,
      incomeTaxRate: d.incomeTaxRate != null ? d.incomeTaxRate : 3,
      localTaxRate: d.localTaxRate != null ? d.localTaxRate : 10
    };
  }

  function defaultNeulbom() {
    return {
      kind: 'personal',
      org: '', headTitle: '학교장', orgAddr: '', orgPhone: '',
      program: '', grade: '', place: '',
      days: '', time: '',
      start: '2027-03-03', end: '2028-02-15',
      opStart: '2027-03-03', opEnd: '2028-02-15', dropPay: 'prorate', dropPayNote: '',
      sessions: '', hours: '', perWeek: '', minutes: '90',
      payMode: 'hour', rate: 40000, students: '',
      tName: '', tBirth: '', tAddr: '', tPhone: '', bank: '', account: '',
      cName: '', cCeo: '', cBizNo: '', cAddr: '', cPhone: '',
      signDate: TODAY, special: '', minStudents: '8', subDays: '15',
      checklist: {}, docView: 'contract',
      labor: defaultLaborState()
    };
  }

  function nbf(n, k) { return n == null ? '' : n; }

  function schoolBasisBadge() {
    return '<span class="nb-school-badge">' + esc((D.NEULBOM && D.NEULBOM.schoolBadge) || '만천초 기준(학교별 상이 가능)') + '</span>';
  }

  function neulbomLaborCardHtml() {
    var l = (S.neulbom && S.neulbom.labor) || defaultLaborState();
    function cfgField(label, key, step, unit) {
      return '<label class="field opt"><span>' + label + (unit ? ' (' + unit + ')' : '') + '</span>' +
        '<input type="number" min="0" step="' + step + '" data-nbli-cfg="' + key + '" value="' + esc(String(l[key] == null ? '' : l[key])) + '"></label>';
    }
    return '' +
      '<div class="card" id="nb-labor-card">' +
      '  <h2><span class="step-no">💸</span>노무제공자(특수고용) 고용·산재보험 간이 계산기 <small class="muted">(최신 고용노동부 고시 기준 · 월별 지급 기준)</small></h2>' +
      '  <p class="hint"><b>개인 위탁강사(노무제공자)</b>의 <b>월 강사비(세전 지급총액)</b>를 넣으면 필요경비(19.3%)를 뺀 <b>월보수액</b>과 <b>노무제공자 고용보험</b>(총 1.6% — 기관 0.8%·개인 0.8%), <b>산재보험</b>(직종 0.6% + 출퇴근 0.06% = 총 0.66% — 기관 0.33%·개인 0.33%), 사업소득 원천징수(3.3%)를 <b>월별 지급 기준</b>으로 함께 계산합니다. 각 항목은 <b>10원 미만 절사</b>이며, 요율은 고시가 바뀌면 아래 <b>[요율 설정]</b>에서 바로 수정할 수 있습니다. 업체(기관) 위수탁은 개인강사 3.3% 원천징수 및 특수고용 고용·산재보험 공제 대상이 아닙니다.</p>' +
      '  <div class="form-grid cols-2">' +
      '    <label class="field req"><span>월 강사비 (세전 지급총액, 원)</span><input type="number" id="nb-li-gross" data-nbli="gross" min="0" step="1000" value="' + esc(String(l.gross == null ? '' : l.gross)) + '" placeholder="예: 1000000"></label>' +
      '    <label class="field opt"><span>비과세액 (원)</span><input type="number" id="nb-li-nontax" data-nbli="nonTaxable" min="0" step="1000" value="' + esc(String(l.nonTaxable == null ? '' : l.nonTaxable)) + '"></label>' +
      '  </div>' +
      '  <div class="row-inline checks">' +
      '    <label class="check"><input type="checkbox" id="nb-li-emp-on" data-nbli="empOn"' + (l.empOn ? ' checked' : '') + '> 고용보험 적용</label>' +
      '    <label class="check"><input type="checkbox" id="nb-li-san-on" data-nbli="sanOn"' + (l.sanOn ? ' checked' : '') + '> 산재보험 적용</label>' +
      '    <label class="check"><input type="checkbox" id="nb-li-multi" data-nbli="multiSchool"' + (l.multiSchool ? ' checked' : '') + '> 타교 합산 월보수 80만원 이상 예외</label>' +
      '  </div>' +
      '  <p class="hint">타교 합산 예외 — 이 학교 지급액이 80만원 미만이어도 타교와 합산해 월보수 80만원 이상이면 고용보험을 적용합니다.</p>' +
      '  <div class="table-tools"><button type="button" class="btn sm" id="nb-li-fill">계약의 월 평균 강사료 넣기</button><span class="muted">위 1단계 계약의 예상 총 강사료를 계약 개월 수로 나눈 월 평균을 넣습니다.</span></div>' +
      '  <div id="nb-li-result"></div>' +
      '  <details class="salary-details" id="nb-li-settings"><summary>⚙ 요율 설정 (필요경비율 · 기준보수 · 요율 — 고시 변경 시 수정)</summary>' +
      '    <div class="form-grid cols-4">' +
             cfgField('필요경비율', 'expenseRate', '0.1', '%') +
             cfgField('고용보험 적용 기준 월보수액', 'applyThreshold', '10000', '원') +
             cfgField('고용보험 기준보수 하한', 'baseMin', '10000', '원') +
             cfgField('고용보험 기준보수 상한', 'baseMax', '10000', '원') +
             cfgField('고용보험 기관 부담률', 'empOrgRate', '0.01', '%') +
             cfgField('고용보험 개인 부담률', 'empSelfRate', '0.01', '%') +
             cfgField('산재보험 기관 부담률', 'sanOrgRate', '0.01', '%') +
             cfgField('산재보험 개인 부담률', 'sanSelfRate', '0.01', '%') +
             cfgField('사업소득 소득세율', 'incomeTaxRate', '0.1', '%') +
             cfgField('지방소득세율 (소득세의 %)', 'localTaxRate', '1', '') +
      '    </div>' +
      '    <div class="btn-row"><button type="button" class="btn sm" id="nb-li-reset">기본값(최신 고시 기준)으로 되돌리기</button></div>' +
      '  </details>' +
      '  <p class="hint" id="nb-li-note">근거: 고용보험법상 노무제공자(특수고용) 적용 — 월보수액 = 과세 강사료 × 80.7%(필요경비율 19.3%, 각 항목 10원 미만 절사, 월보수액 원값 계산 후 절사). 고용보험은 월보수액 80만원 미만 적용 제외이며 80만원~1,330,000원 미만은 기준보수 하한 1,330,000원(상한 40,572,500원)을 적용합니다. 산재보험은 방과후학교 강사 직종 0.6% + 출퇴근 0.06% = 총 0.66%로 연령·보수 하한이 없습니다. 업체(기관) 위수탁은 참고용입니다.</p>' +
      '</div>';
  }

  function neulbomShellHtml() {
    var n = S.neulbom;
    var checks = D.NEULBOM.checklist.map(function (c) {
      var on = !!(n.checklist && n.checklist[c.id]);
      return '<label class="check-item' + (on ? ' on' : '') + '" data-nbc-item="' + c.id + '">' +
        '<input type="checkbox" data-nbc="' + c.id + '"' + (on ? ' checked' : '') + '>' +
        '<span class="ci-body"><b>' + esc(c.title) + '</b><small>' + esc(c.desc) + '</small></span></label>';
    }).join('');
    return '' +
      '<div class="year-badge-row" id="nb-year-badges"><span class="year-badge y2027">적용 연도: 2027년 기준 (2027학년도)</span><span class="year-badge">2026 늘봄학교 운영 길라잡이 · 2027 운영·채용 계획</span></div>' +
      '<div class="card">' +
      '  <div class="card-head"><h2><span class="step-no">1</span>위탁 유형 · 기관·프로그램 정보</h2>' +
      '    <div class="legend"><span class="pill req-pill">노란 칸 = 꼭</span><span class="pill opt-pill">연두 칸 = 알면 넣어요</span></div></div>' +
      '  <p class="hint">근거: 만천초등학교 「2027학년도 돌봄·방과후 운영 계획」·「2027학년도 돌봄·방과후 개인 위탁 외부 강사 채용 계획」 · 강원특별자치도교육청 「2026 늘봄학교 운영 길라잡이」 초등 별책 서식 85(개인위탁 계약서)·113(업체 위탁 용역표준계약서)·86·87·91·92(서약·동의서) 기준. 입력한 내용은 서버로 전송되지 않고 <b>이 브라우저 안에서만</b> 문서로 만들어집니다. <b>학교명·학교 주소·학교 전화·기관장 직위</b>만 이 브라우저(localStorage)에 <b>자동 저장되어 6개 탭에 함께 쓰이고</b>, 강사·업체 정보(2단계)는 저장하지 않습니다.</p>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>위탁 유형</span><select data-nbf="kind">' +
      '      <option value="personal"' + optSelected('personal', n.kind) + '>개인 위탁강사 (사업소득 3.3%)</option>' +
      '      <option value="company"' + optSelected('company', n.kind) + '>업체(기관) 위수탁</option>' +
      '    </select></label>' +
      '    <label class="field req span-2"><span>학교명 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" data-nbf="org" value="' + esc(nbf(n.org)) + '" placeholder="예: ○○초등학교"></label>' +
      '    <label class="field req"><span>기관장 직위 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" data-nbf="headTitle" value="' + esc(nbf(n.headTitle)) + '" placeholder="예: 학교장"></label>' +
      '    <label class="field opt span-2"><span>학교 주소 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" data-nbf="orgAddr" value="' + esc(nbf(n.orgAddr)) + '" placeholder="예: 강원특별자치도 춘천시 동면 …"></label>' +
      '    <label class="field opt span-2"><span>학교 전화 <small class="ls-badge">브라우저에 자동 저장됨</small></span><input type="text" data-nbf="orgPhone" value="' + esc(nbf(n.orgPhone)) + '" placeholder="예: 033-000-0000"></label>' +
      '    <label class="field req span-2"><span>프로그램명</span><input type="text" data-nbf="program" value="' + esc(nbf(n.program)) + '" placeholder="예: 피클볼"></label>' +
      '    <label class="field opt"><span>대상 학년</span><input type="text" data-nbf="grade" value="' + esc(nbf(n.grade)) + '" placeholder="예: 3~6학년"></label>' +
      '    <label class="field opt"><span>운영 장소</span><input type="text" data-nbf="place" value="' + esc(nbf(n.place)) + '" placeholder="예: 체육관"></label>' +
      '    <label class="field req span-2"><span>지도 요일</span><input type="text" data-nbf="days" value="' + esc(nbf(n.days)) + '" placeholder="예: 매주 화·목"></label>' +
      '    <label class="field req span-2"><span>지도 시간</span><input type="text" data-nbf="time" value="' + esc(nbf(n.time)) + '" placeholder="예: 14:00~15:30"></label>' +
      '    <label class="field req"><span>계약 시작일</span><input type="date" data-nbf="start" value="' + esc(nbf(n.start)) + '"></label>' +
      '    <label class="field req"><span>계약 종료일</span><input type="date" data-nbf="end" value="' + esc(nbf(n.end)) + '"></label>' +
      '    <label class="field opt"><span>프로그램 운영 시작일 <small class="muted">(별책 서식 85 — 계약기간과 구분)</small></span><input type="date" data-nbf="opStart" value="' + esc(nbf(n.opStart)) + '"></label>' +
      '    <label class="field opt"><span>프로그램 운영 종료일</span><input type="date" data-nbf="opEnd" value="' + esc(nbf(n.opEnd)) + '"></label>' +
      '    <label class="field req"><span>계약 작성일자</span><input type="date" data-nbf="signDate" value="' + esc(nbf(n.signDate)) + '"></label>' +
      '    <label class="field opt"><span>폐강 기준 인원 (명)</span><input type="number" min="1" step="1" data-nbf="minStudents" value="' + esc(nbf(n.minStudents)) + '"></label>' +
      '    <label class="field req"><span>총 회차 (회)</span><input type="number" min="0" step="1" data-nbf="sessions" value="' + esc(nbf(n.sessions)) + '" placeholder="예: 20"></label>' +
      '    <label class="field req"><span>총 시수 (시간)</span><input type="number" min="0" step="0.5" data-nbf="hours" value="' + esc(nbf(n.hours)) + '" placeholder="예: 30"></label>' +
      '    <label class="field opt"><span>주당 시수 (시간)</span><input type="number" min="0" step="0.5" data-nbf="perWeek" value="' + esc(nbf(n.perWeek)) + '" placeholder="예: 2"></label>' +
      '    <label class="field opt"><span>1차시 (분)</span><input type="number" min="0" step="5" data-nbf="minutes" value="' + esc(nbf(n.minutes)) + '" placeholder="예: 40"></label>' +
      '    <label class="field req"><span>강사료 단가 방식</span><select data-nbf="payMode">' +
      '      <option value="hour"' + optSelected('hour', n.payMode) + '>시간당 (단가 × 총 시수)</option>' +
      '      <option value="student"' + optSelected('student', n.payMode) + '>1인당 (단가 × 수강인원 × 회차)</option>' +
      '      <option value="month"' + optSelected('month', n.payMode) + '>월정액 (단가 × 계약 개월)</option>' +
      '    </select></label>' +
      '    <label class="field req"><span>강사료 단가 (원 · 시간당 최대 40,000) <span class="nb-school-badge">만천초 기준(학교별 상이 가능)</span></span><input type="number" min="0" step="1000" data-nbf="rate" value="' + esc(nbf(n.rate)) + '" placeholder="예: 40000"></label>' +
      '    <label class="field opt"><span>수강 인원 (1인당 모드)</span><input type="number" min="0" step="1" data-nbf="students" value="' + esc(nbf(n.students)) + '" placeholder="예: 15"></label>' +
      '    <label class="field opt"><span>대체강사 운용 한도 (일)</span><input type="number" min="0" step="1" data-nbf="subDays" value="' + esc(nbf(n.subDays)) + '"></label>' +
      '    <label class="field opt"><span>수강생 중도 포기 시 강사료 지급</span><select data-nbf="dropPay">' +
      '      <option value="prorate"' + optSelected('prorate', n.dropPay) + '>운영 회차 기준 일할 계산하여 지급</option>' +
      '      <option value="full"' + optSelected('full', n.dropPay) + '>계약 강사료 전액 지급</option>' +
      '      <option value="none"' + optSelected('none', n.dropPay) + '>지급하지 않음(폐강·협의)</option>' +
      '      <option value="note"' + optSelected('note', n.dropPay) + '>직접 기재</option>' +
      '    </select></label>' +
      '    <label class="field opt span-3"><span>중도 포기 시 지급방법 직접 기재 (위에서 「직접 기재」 선택 시·메모)</span><input type="text" data-nbf="dropPayNote" value="' + esc(nbf(n.dropPayNote)) + '" placeholder="예: 중도 포기 시점까지 운영한 회차를 기준으로 일할 계산"></label>' +
      '    <label class="field opt span-4"><span>특약사항 (계약서에 그대로 반영 · 선택)</span><textarea rows="2" data-nbf="special" placeholder="예: 방학 중 운영 없음, 재료비는 수강생 부담">' + esc(nbf(n.special)) + '</textarea></label>' +
      '  </div>' +
      '  <div class="banner info" id="nb-kind-note"></div>' +
      '  <div id="nb-summary"></div>' +
      '  <p class="hint" id="nb-tax-note"></p>' +
      '  <div id="nb-fee-note"></div>' +
      '</div>' +
      neulbomLaborCardHtml() +

      '<div class="card">' +
      '  <h2><span class="step-no">2</span>위탁 강사 정보 <small class="muted">(저장 안 함 · 주민등록번호 입력칸 없음)</small></h2>' +
      '  <p class="hint">이 카드의 값은 <b>localStorage에 저장하지 않습니다.</b> 브라우저를 닫으면 사라지므로 필요하면 별도로 보관하세요. 주민등록번호는 입력하지 않고 <b>서명 시 자필 기재</b>입니다.</p>' +
      '  <div id="nb-personal-box">' +
      '    <div class="form-grid cols-4">' +
      '      <label class="field req span-2"><span>강사 성명</span><input type="text" data-nbf="tName" value="' + esc(nbf(n.tName)) + '" placeholder="예: 홍길동"></label>' +
      '      <label class="field req"><span>생년월일</span><input type="date" data-nbf="tBirth" value="' + esc(nbf(n.tBirth)) + '"></label>' +
      '      <label class="field opt"><span>연락처</span><input type="text" data-nbf="tPhone" value="' + esc(nbf(n.tPhone)) + '" placeholder="예: 010-0000-0000"></label>' +
      '      <label class="field req span-2"><span>주소</span><input type="text" data-nbf="tAddr" value="' + esc(nbf(n.tAddr)) + '" placeholder="예: 강원특별자치도 춘천시 …"></label>' +
      '      <label class="field opt"><span>은행</span><input type="text" data-nbf="bank" value="' + esc(nbf(n.bank)) + '" placeholder="예: 농협"></label>' +
      '      <label class="field opt"><span>계좌번호</span><input type="text" data-nbf="account" value="' + esc(nbf(n.account)) + '" placeholder="예: 000-0000-0000"></label>' +
      '    </div>' +
      '  </div>' +
      '  <div id="nb-company-box" class="hidden">' +
      '    <div class="form-grid cols-4">' +
      '      <label class="field req span-2"><span>업체·기관명</span><input type="text" data-nbf="cName" value="' + esc(nbf(n.cName)) + '" placeholder="예: (주)○○교육"></label>' +
      '      <label class="field req"><span>대표자</span><input type="text" data-nbf="cCeo" value="' + esc(nbf(n.cCeo)) + '" placeholder="예: 김대표"></label>' +
      '      <label class="field opt"><span>사업자등록번호</span><input type="text" data-nbf="cBizNo" value="' + esc(nbf(n.cBizNo)) + '" placeholder="000-00-00000"></label>' +
      '      <label class="field req span-2"><span>업체 주소</span><input type="text" data-nbf="cAddr" value="' + esc(nbf(n.cAddr)) + '" placeholder="예: 서울특별시 …"></label>' +
      '      <label class="field opt span-2"><span>전화번호</span><input type="text" data-nbf="cPhone" value="' + esc(nbf(n.cPhone)) + '" placeholder="예: 02-000-0000"></label>' +
      '    </div>' +
      '  </div>' +
      '</div>' +

      '<div class="card">' +
      '  <div class="card-head"><h2><span class="step-no">3</span>채용·계약 필수 체크리스트</h2><span class="count-badge" id="nb-check-status"></span></div>' +
      '  <div class="checklist" id="nb-checklist">' + checks + '</div>' +
      '  <p class="hint">2027학년도 돌봄·방과후 운영 계획 Ⅵ.4·Ⅵ.5 기준: 개인위탁 강사는 1차 서류(지원서·제안서·자기소개서·교재교구 활용계획서·최종학력증명서·성범죄 및 아동학대관련범죄 전력 조회 동의서·개인정보 동의서·행정정보공동이용 사전동의서·강사 활동 확인서 및 자격증 사본), 계약 시 위수탁 계약서 2부·채용신체검사서(흉부 X-ray 포함)·통장 사본·신분증 사본·청렴 서약서·잠복결핵감염검진확인서·교육의 중립성 준수 서약서를 제출합니다. 업체(기관) 위탁도 실제로 학생을 지도하는 업체 소속 강사에 대해 같은 확인 절차를 거칩니다.</p>' +
      '</div>' +

      '<div class="card">' +
      '  <h2><span class="step-no">4</span>문서 생성 · 출력</h2>' +
      '  <div class="doc-toolbar">' +
      '    <div class="seg" role="tablist" aria-label="늘봄 문서 선택">' +
      '      <button type="button" class="seg-btn active" data-nb-doc-view="contract">위수탁 계약서</button>' +
      '      <button type="button" class="seg-btn" data-nb-doc-view="pledge">서약서·동의서(안내) · 4장</button>' +
      '      <button type="button" class="seg-btn" data-nb-doc-view="pay">강사료 산출·지급 내역서</button>' +
      '      <button type="button" class="seg-btn" data-nb-doc-view="notice">2027 채용공고문(안)</button>' +
      '      <button type="button" class="seg-btn" data-nb-doc-view="eval">서류·면접 평가표</button>' +
      '    </div>' +
      '    <div class="btn-row">' +
      '      <button type="button" class="btn primary" id="nb-print">🖨 인쇄 / PDF 저장</button>' +
      '      <button type="button" class="btn" id="nb-dl-doc">Word (.doc)</button>' +
      '      <button type="button" class="btn" id="nb-dl-docx">워드 (.docx)</button>' +
      '      <button type="button" class="btn" id="nb-dl-hwpx">한글 (.hwpx)</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="preview-frame"><div id="nb-doc-preview"></div></div>' +
      '</div>' +
      nbBatchCardHtml() +
      neulbomGuideCardHtml();
  }

  function renderNeulbomPreview() {
    var n = S.neulbom;
    var c = DOC.neulbomCalc(n);
    lastNeulbomCalc = c;
    lastNeulbomModels.contract = DOC.buildNeulbomContract(n, c);
    lastNeulbomModels.pledge = DOC.buildNeulbomPledge(n, c);
    lastNeulbomModels.pledgeParts = DOC.buildNeulbomPledgeParts(n, c);
    lastNeulbomModels.pay = DOC.buildNeulbomPay(n, c);
    lastNeulbomModels.notice = DOC.buildNeulbomNotice(n, c);
    lastNeulbomModels.eval = DOC.buildNeulbomEval(n, c);
    var box = el('nb-doc-preview');
    if (box) {
      var model = n.docView === 'pledge' ? lastNeulbomModels.pledge : n.docView === 'pay' ? lastNeulbomModels.pay : n.docView === 'notice' ? lastNeulbomModels.notice : n.docView === 'eval' ? lastNeulbomModels.eval : lastNeulbomModels.contract;
      /* 서약서·동의서는 서식 1~4를 각각 한 장씩 따로 펼쳐 보여 준다 */
      box.innerHTML = n.docView === 'pledge' ? DOC.modelsToSheetsHtml(lastNeulbomModels.pledgeParts) : DOC.modelToSheetHtml(model);
    }
    qsa('#tab-neulbom [data-nb-doc-view]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-nb-doc-view') === n.docView);
    });
  }

  function renderNeulbomSummary() {
    var n = S.neulbom;
    var c = DOC.neulbomCalc(n);
    lastNeulbomCalc = c;
    var note = el('nb-kind-note');
    if (note) {
      if (c.isPersonal) note.innerHTML = '<b>개인 위탁강사</b> — 학교장과 강사가 1:1로 <b>늘봄학교 프로그램 위수탁 계약서(개인위탁, 서식 85)</b>를 체결합니다. 강사료는 <b>사업소득 3.3%</b>(소득세 3% + 지방소득세 소득세의 10%)를 원천징수한 뒤 지급하며, 노무제공자(특수고용)로서 <b>고용보험</b>(월보수액 80만원 이상, 기관·개인 각 0.8%)과 <b>산재보험</b>(방과후학교 강사, 기관·개인 각 0.33%)이 적용됩니다. <b>월별 지급 기준</b>이며, 아래 <b>노무제공자 고용·산재보험 간이 계산기</b>에서 월별 부담을 확인하세요.';
      else note.innerHTML = '<b>업체(기관) 위수탁</b> — 지방계약법에 따른 <b>용역 표준 계약서(서식 113)</b> 방식이며, <b>개인강사 사업소득 3.3% 원천징수 및 특수고용 고용·산재보험 공제 대상이 아닙니다</b>(부가가치세 별도 · 세금계산서 등 계약 대가 지급 방식). 아래의 개인강사 계산표·간이 계산기는 개인 위탁 선택 시에만 적용됩니다.';
    }
    var sum = el('nb-summary');
    if (sum) {
      if (c.isPersonal) {
        sum.innerHTML = '<div class="summary-cards">' +
          '<div class="sum-card pay"><span>예상 총 강사료</span><strong id="nb-gross">' + commaJs(c.gross) + '원</strong><small>' + esc(c.payModeLabel + ' ' + commaJs(c.rate) + '원' + (c.months ? ' · ' + c.months + '개월' : '')) + '</small></div>' +
          '<div class="sum-card deduct"><span>원천징수 3.3% (소득세 3% + 지방소득세 · 월별 지급 기준)</span><strong id="nb-tax">' + commaJs(c.totalTax) + '원</strong><small>소득세 ' + commaJs(c.incomeTax) + '원 + 지방소득세 ' + commaJs(c.localTax) + '원 (10원 미만 절사)</small></div>' +
          '<div class="sum-card net"><span>실지급액</span><strong id="nb-net">' + commaJs(c.net) + '원</strong><small>예상 총 강사료 − 원천징수 합계 · ' + (c.totalDays || 0) + '일 · 총 ' + c.sessions + '회 / ' + commaJs(c.hours) + '시간</small></div>' +
          '</div>';
      } else {
        sum.innerHTML = '<div class="summary-cards">' +
          '<div class="sum-card pay"><span>예상 계약금액 (부가가치세 별도)</span><strong id="nb-gross">' + commaJs(c.gross) + '원</strong><small>' + esc(c.payModeLabel + ' ' + commaJs(c.rate) + '원' + (c.months ? ' · ' + c.months + '개월' : '')) + ' · 세금계산서 발행</small></div>' +
          '<div class="sum-card deduct"><span>3.3% 원천징수 · 고용·산재보험</span><strong id="nb-tax">해당 없음</strong><small>업체(기관) 위탁은 개인강사 3.3% 원천징수·특수고용 고용·산재보험 공제 대상 아님</small></div>' +
          '<div class="sum-card net"><span>지급액 (계약 대가)</span><strong id="nb-net">' + commaJs(c.net) + '원</strong><small>계약 대가 지급(세금계산서 등 · 부가가치세 별도) · ' + (c.totalDays || 0) + '일 · 총 ' + c.sessions + '회 / ' + commaJs(c.hours) + '시간</small></div>' +
          '</div>';
      }
    }
    var feeNote = el('nb-fee-note');
    if (feeNote) {
      var warns = [];
      if (c.rate > (c.rateCap || 40000)) warns.push('시간당 강사료 단가 ' + commaJs(c.rate) + '원이 상한 40,000원을 초과합니다 — 시간당 강사료 최대 40,000원을 초과할 수 없습니다(만천초 기준 — 학교별 상이 가능, 2027 운영 계획 Ⅶ.1.다).');
      if (c.students > (c.maxStudents || 20)) warns.push('수강 인원이 ' + c.students + '명입니다 — 강좌별 최대 수강 인원은 20명 이내입니다(만천초 기준 — 학교별 상이 가능).');
      if (c.students > 0 && c.students < (c.minOpen || 8)) warns.push('수강 인원이 ' + c.students + '명입니다 — 반별 수강 신청 인원이 8명 미만이면 폐강 조건에 해당합니다(만천초 기준 — 학교별 상이 가능; 강사가 운영을 원할 경우 가능하나 학생 1인당 강사료 40,000원 초과 불가).');
      feeNote.innerHTML = (warns.length ? '<div class="banner warn"><b>확인 필요:</b> ' + esc(warns.join(' ')) + '</div>' : '') +
        '<div class="banner info" id="nb-fee-basis"><b>수용비·수강료 기준</b> ' + schoolBasisBadge() + ' : 수용비 ' + commaJs(c.feePerStudent || 900) + '원(강사료의 5% 이내, 수강 학생 1인당 부담) · 수강료 = 강사료 + 도서구입비 + 재료구입비 + 수용비 · ' + esc(D.NEULBOM.feeNote) + ' 폐강 기준: 반별 8명 미만, 최대 수강 인원 20명 이내 ' + schoolBasisBadge() + '</div>';
    }
    var taxNote = el('nb-tax-note');
    if (taxNote) {
      taxNote.innerHTML = c.isPersonal
        ? '계산식: 소득세 = 과세 강사료 × 3%(10원 미만 절사), 지방소득세 = 소득세 × 10%(10원 미만 절사). ' + (c.gross ? '산출 내역 — ' + esc(c.breakdown) : '단가·시수(또는 인원·회차)를 입력하면 자동 계산됩니다.') + ' ※ 강사료 원천징수·노무제공자 고용·산재보험은 <b>월별 지급 기준</b>입니다. 월별 부담은 아래 <b>노무제공자 고용·산재보험 간이 계산기</b>에서 확인하세요.'
        : '업체(기관) 위탁은 세금계산서(부가가치세 별도) 등 계약 대가 지급 방식으로, 개인강사 3.3% 원천징수·특수고용 고용·산재보험 공제 대상이 아닙니다. ' + (c.gross ? '산출 내역 — ' + esc(c.breakdown) : '단가·시수(또는 인원·회차)를 입력하면 참고 금액을 계산합니다.');
    }
    var cs = el('nb-check-status');
    if (cs) {
      var total = D.NEULBOM.checklist.length, done = 0;
      D.NEULBOM.checklist.forEach(function (it) { if (n.checklist && n.checklist[it.id]) done++; });
      cs.textContent = '확인 ' + done + ' / ' + total;
      qsa('#tab-neulbom [data-nbc-item]').forEach(function (lab) {
        var id = lab.getAttribute('data-nbc-item');
        var on = !!(n.checklist && n.checklist[id]);
        lab.classList.toggle('on', on);
        var inp = lab.querySelector('input');
        if (inp && inp.checked !== on) inp.checked = on;
      });
    }
    var pbox = el('nb-personal-box'), cbox = el('nb-company-box');
    if (pbox) pbox.classList.toggle('hidden', !c.isPersonal);
    if (cbox) cbox.classList.toggle('hidden', c.isPersonal);
    renderNeulbomLabor();
    renderNeulbomPreview();
  }
  var lastNeulbomCalc = null;
  var lastLaborCalc = null;
  var lastNeulbomModels = { contract: [], pledge: [], pledgeParts: [], pay: [], notice: [], eval: [] };

  /* 탭3 — 노무제공자(특수고용) 고용·산재보험 간이 계산 결과 렌더 */
  function renderNeulbomLabor() {
    var box = el('nb-li-result');
    if (!box) return;
    var n = S.neulbom;
    if (!n.labor) n.labor = defaultLaborState();
    /* 업체(기관) 위수탁은 개인강사 3.3% 원천징수·특수고용 고용·산재보험 공제 대상이 아니다 */
    if (n.kind === 'company') {
      box.innerHTML = '<div class="banner info" id="nb-li-company-note"><b>업체(기관) 위수탁 — 해당 없음:</b> 개인강사 사업소득 3.3% 원천징수 및 노무제공자(특수고용) 고용보험·산재보험 공제 대상이 아닙니다. 부가가치세 별도·세금계산서 등 계약 대가 지급 방식으로 정산합니다.</div>';
      lastLaborCalc = null;
      return;
    }
    var l = n.labor;
    var c = DOC.laborInsCalc({
      gross: l.gross, nonTaxable: l.nonTaxable,
      empOn: !!l.empOn, sanOn: !!l.sanOn, multiSchool: !!l.multiSchool,
      expenseRate: l.expenseRate, applyThreshold: l.applyThreshold, baseMin: l.baseMin, baseMax: l.baseMax,
      empOrgRate: l.empOrgRate, empSelfRate: l.empSelfRate,
      sanOrgRate: l.sanOrgRate, sanSelfRate: l.sanSelfRate,
      incomeTaxRate: l.incomeTaxRate, localTaxRate: l.localTaxRate
    });
    lastLaborCalc = c;
    var monthlyTxt = commaJs(c.monthlyPay) + '원';
    var empStatus;
    if (!c.empOn) empStatus = '고용보험 적용 해제(체크 해제)';
    else if (c.empEligible) {
      if (c.multiSchool && c.monthlyPay < c.applyThreshold) empStatus = '타교 합산 80만원 이상 예외 적용 — 기준보수 ' + commaJs(c.empBase) + '원';
      else if (c.empBaseAdjusted === 'lower') empStatus = '월보수액 ' + monthlyTxt + ' — 80만원 이상, 기준보수 하한 ' + commaJs(c.baseMin) + '원 적용';
      else if (c.empBaseAdjusted === 'upper') empStatus = '월보수액 ' + monthlyTxt + ' — 기준보수 상한 ' + commaJs(c.baseMax) + '원 적용';
      else empStatus = '월보수액 기준보수 ' + commaJs(c.empBase) + '원 적용';
    } else {
      empStatus = '월보수액 ' + monthlyTxt + ' < 적용 기준 ' + commaJs(c.applyThreshold) + '원 — 적용 제외';
    }
    var sanStatus = c.sanOn ? '월보수액 × ' + c.sanOrgRate + '% (연령·보수 하한 없음)' : '산재보험 적용 해제(체크 해제)';
    var empRows = c.empEligible
      ? '기준보수 ' + commaJs(c.empBase) + '원 × ' + c.empOrgRate + '%'
      : (c.empOn ? '적용 제외(월보수액 80만원 미만)' : '적용 해제');
    var sanRows = c.sanOn ? '월보수액 ' + monthlyTxt + ' × ' + c.sanOrgRate + '%' : '적용 해제';
    var html = '' +
      '<div class="summary-cards">' +
      '  <div class="sum-card pay"><span>월 강사비 (세전 지급총액)</span><strong>' + commaJs(c.gross) + '원</strong><small>비과세 ' + commaJs(c.nonTaxable) + '원 · 과세 강사료 ' + commaJs(c.taxable) + '원</small></div>' +
      '  <div class="sum-card deduct"><span>기관(학교) 부담 합계</span><strong>' + commaJs(c.orgTotal) + '원</strong><small>고용보험 ' + commaJs(c.empOrg) + '원 + 산재보험 ' + commaJs(c.sanOrg) + '원</small></div>' +
      '  <div class="sum-card net"><span>강사 실수령액</span><strong>' + commaJs(c.net) + '원</strong><small>강사비 − 개인 공제 합계 ' + commaJs(c.selfTotal) + '원</small></div>' +
      '</div>' +
      '<div class="table-scroll"><table class="grid-table" id="nb-li-table"><thead><tr><th>구분</th><th>항목</th><th>산출 기준</th><th class="num">금액</th></tr></thead><tbody>' +
      '<tr><td>월 강사비</td><td>강사비(세전 지급총액)</td><td>입력값</td><td class="num" id="nb-li-gross-cell">' + commaJs(c.gross) + '원</td></tr>' +
      '<tr><td></td><td>비과세 / 과세 강사료</td><td>비과세 ' + commaJs(c.nonTaxable) + '원 제외</td><td class="num" id="nb-li-taxable">' + commaJs(c.taxable) + '원</td></tr>' +
      '<tr><td rowspan="7">노무제공자 보험</td><td>월 보수액</td><td>과세 강사료 × ' + (Math.round((100 - c.expenseRate) * 100) / 100) + '% (필요경비율 ' + c.expenseRate + '%, 10원 미만 절사)</td><td class="num" id="nb-li-monthly">' + monthlyTxt + '</td></tr>' +
      '<tr><td>고용보험 기준보수</td><td>' + esc(empStatus) + '</td><td class="num" id="nb-li-emp-base">' + (c.empEligible ? commaJs(c.empBase) + '원' : '0원') + '</td></tr>' +
      '<tr><td>고용보험 — 기관(학교) 부담</td><td>' + esc(empRows) + ' · ' + c.empOrgRate + '%</td><td class="num" id="nb-li-emp-org">' + commaJs(c.empOrg) + '원</td></tr>' +
      '<tr><td>고용보험 — 개인(강사) 부담</td><td>' + esc(empRows) + ' · ' + c.empSelfRate + '%</td><td class="num" id="nb-li-emp-self">' + commaJs(c.empSelf) + '원</td></tr>' +
      '<tr><td>산재보험 — 기관(학교) 부담</td><td>' + esc(sanStatus) + '</td><td class="num" id="nb-li-san-org">' + commaJs(c.sanOrg) + '원</td></tr>' +
      '<tr><td>산재보험 — 개인(강사) 부담</td><td>' + esc(sanStatus) + '</td><td class="num" id="nb-li-san-self">' + commaJs(c.sanSelf) + '원</td></tr>' +
      '<tr class="sum-row"><td>기관부담 합계</td><td>고용보험 + 산재보험 (기관 부담)</td><td class="num" id="nb-li-org-total">' + commaJs(c.orgTotal) + '원</td></tr>' +
      '<tr><td rowspan="5">원천징수 · 정산</td><td>소득세</td><td>과세 강사료 × ' + c.incomeRate + '% (10원 미만 절사)</td><td class="num" id="nb-li-income-tax">' + commaJs(c.incomeTax) + '원</td></tr>' +
      '<tr><td>지방소득세</td><td>소득세 × ' + c.localRate + '%</td><td class="num" id="nb-li-local-tax">' + commaJs(c.localTax) + '원</td></tr>' +
      '<tr class="sum-row"><td>개인 공제 합계</td><td>소득세 + 지방소득세 + 고용보험 개인 + 산재보험 개인</td><td class="num" id="nb-li-self-total">' + commaJs(c.selfTotal) + '원</td></tr>' +
      '<tr class="sum-row"><td>강사 실수령액</td><td>강사비 − 개인 공제 합계</td><td class="num" id="nb-li-net">' + commaJs(c.net) + '원</td></tr>' +
      '<tr class="sum-row"><td>학교 총 소요액</td><td>강사비 + 기관부담 합계</td><td class="num" id="nb-li-school-total">' + commaJs(c.schoolTotal) + '원</td></tr>' +
      '</tbody></table></div>';
    if (c.empOn && !c.empEligible) {
      html += '<div class="banner info" id="nb-li-emp-excluded">월보수액 ' + monthlyTxt + '이 적용 기준 ' + commaJs(c.applyThreshold) + '원 미만으로 <b>고용보험은 적용 제외</b>입니다. 타교와 합산해 80만원 이상이면 위 <b>[타교 합산 월보수 80만원 이상]</b>을 체크하세요.</div>';
    }
    box.innerHTML = html;
  }

  function nbSyncLaborInputs() {
    var l = (S.neulbom && S.neulbom.labor) || {};
    qsa('#tab-neulbom [data-nbli]').forEach(function (inp) {
      var f = inp.getAttribute('data-nbli');
      if (inp.type === 'checkbox') inp.checked = !!l[f];
      else inp.value = (l[f] == null ? '' : String(l[f]));
    });
    qsa('#tab-neulbom [data-nbli-cfg]').forEach(function (inp) {
      var f = inp.getAttribute('data-nbli-cfg');
      inp.value = (l[f] == null ? '' : String(l[f]));
    });
  }

  /* =====================================================================
     탭3 — 엑셀 일괄 등록 · 전체 서류 출력
     · 업로드한 명단은 메모리(NB_BATCH)에만 있고 localStorage·서버에 저장하지 않는다.
     ===================================================================== */
  var NB_BATCH = { rows: [], sel: {}, out: { contract: true, pledge: true, pay: true }, loadedIdx: -1, fileName: '' };
  var NB_FORM_SHORT = { contract: '계약서', pledge: '서약서', pay: '강사료내역서' };
  var NB_FORM_LABEL = { contract: '위수탁 계약서', pledge: '서약서·청렴·중립성 서약서', pay: '강사료 산출·지급 내역서' };

  function nbBatchCardHtml() {
    return '' +
      '<div class="card" id="nb-batch-card">' +
      '  <div class="card-head"><h2><span class="step-no">📊</span>엑셀 일괄 등록 · 전체 서류 출력</h2><span class="count-badge" id="nb-batch-count">0명</span></div>' +
      '  <p class="hint">엑셀 양식에 여러 강사의 <b>프로그램명·대상학년·강의정보·강사료</b>를 한 번에 적어 올리면, <b>선택한 강사 전원</b>의 <b>위수탁 계약서 · 서약서 · 강사료 산출·지급 내역서</b>를 한꺼번에 A4 인쇄(또는 PDF)하거나 <b>한글(.hwpx)·워드(.docx) ZIP</b>으로 내려받습니다. 업로드한 명단(성명·생년월일·주소·연락처·계좌번호)은 <b>이 화면의 메모리에만</b> 있고 <b>localStorage·서버에 저장하지 않습니다</b> — 새로고침하면 사라지므로 바로 서류로 출력·저장하세요. 주민등록번호는 입력하지 않으며 <b>서명 시 자필 기재</b>입니다.</p>' +
      '  <div class="nb-batch-steps">' +
      '    <div class="nb-batch-step">' +
      '      <b>① 입력용 엑셀 양식 받기</b>' +
      '      <p class="hint">열 설명과 예시 2행(가상의 값)이 들어 있습니다. 예시 행은 지우고 실제 명단을 적으세요. 「작성안내」 시트에 열 설명이 있습니다.</p>' +
      '      <button type="button" class="btn accent" id="nb-batch-template">📄 입력용 엑셀 양식(.xlsx) 내려받기</button>' +
      '    </div>' +
      '    <div class="nb-batch-step">' +
      '      <b>② 작성한 엑셀 올리기</b>' +
      '      <p class="hint">.xlsx · .xls · .csv 지원 — 파일은 이 브라우저 밖으로 나가지 않습니다.</p>' +
      '      <div class="btn-row">' +
      '        <label class="btn" for="nb-batch-file">📤 엑셀 파일 업로드</label>' +
      '        <input type="file" id="nb-batch-file" accept=".xlsx,.xls,.csv" hidden>' +
      '        <button type="button" class="btn danger" id="nb-batch-clear" disabled>🗑 목록 비우기</button>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '  <div id="nb-batch-status" class="banner info">아직 올린 명단이 없습니다. ① 양식을 받아 작성한 뒤 ②에서 업로드하세요.</div>' +
      '  <div id="nb-batch-table-wrap" class="hidden">' +
      '    <div class="table-scroll"><table class="grid-table nb-batch-table" id="nb-batch-table">' +
      '      <thead><tr>' +
      '        <th class="nb-batch-checkcell"><input type="checkbox" id="nb-batch-all" checked aria-label="전체 선택"></th>' +
      '        <th>순번</th><th>유형</th><th>프로그램명</th><th>강사명/업체명</th><th>대상학년</th>' +
      '        <th class="num">예상 총액</th><th class="num">3.3% 원천징수</th><th class="num">실지급액</th><th>확인 · 경고</th>' +
      '      </tr></thead>' +
      '      <tbody id="nb-batch-tbody"></tbody>' +
      '      <tfoot id="nb-batch-tfoot"></tfoot>' +
      '    </table></div>' +
      '    <p class="hint">표의 <b>행을 클릭</b>하면 그 강사를 위 <b>1·2단계 개별 입력 폼</b>으로 불러와 세부 항목(업체 대표자·사업자등록번호 등)을 수정하고 개별 미리보기·다운로드도 할 수 있습니다. 표의 숫자는 엑셀 파일 기준으로 계산됩니다.</p>' +
      '    <h3>③ 내보낼 서식 선택</h3>' +
      '    <div class="nb-batch-outforms">' +
      '      <label class="check-line-block"><input type="checkbox" data-nb-out="contract" checked><span><b>위수탁 계약서</b><small>개인위탁 서식 85 / 업체 서식 113 — 개인·업체 유형에 맞게 자동 생성</small></span></label>' +
      '      <label class="check-line-block"><input type="checkbox" data-nb-out="pledge" checked><span><b>서약서·청렴·중립성 서약서</b><small>성범죄·아동학대 전력 조회 동의서 + 청렴 서약서 + 교육의 중립성 준수 서약서 + 개인정보 동의 안내 (서식별 A4 1장씩 4장)</small></span></label>' +
      '      <label class="check-line-block"><input type="checkbox" data-nb-out="pay" checked><span><b>강사료 산출·지급 내역서</b><small>3.3% 원천징수(소득세 3% + 지방소득세) 계산표</small></span></label>' +
      '    </div>' +
      '    <div class="btn-row nb-batch-actions">' +
      '      <button type="button" class="btn primary" id="nb-batch-print">🖨 선택 인원 일괄 A4 인쇄 / PDF</button>' +
      '      <button type="button" class="btn accent" id="nb-batch-hwpx">📦 전체 한글(.hwpx) ZIP</button>' +
      '      <button type="button" class="btn" id="nb-batch-docx">📦 전체 워드(.docx) ZIP</button>' +
      '      <button type="button" class="btn" id="nb-batch-xlsx">📊 일괄 요약표(.xlsx)</button>' +
      '    </div>' +
      '    <p class="hint">일괄 인쇄는 <b>강사별·서식별로 쪽이 나뉘어</b> 연속 인쇄됩니다. 파일명은 <code>01_피클볼_홍길동_계약서.hwpx</code> 형식(순번_프로그램_강사명_서식)이며, ZIP 안에 <code>00_파일목록.txt</code>가 함께 들어갑니다.</p>' +
      '  </div>' +
      '</div>';
  }

  function nbBatchBase() {
    var base = S.neulbom || defaultNeulbom();
    return {
      org: base.org, headTitle: base.headTitle, orgAddr: base.orgAddr, orgPhone: base.orgPhone,
      signDate: base.signDate, minutes: base.minutes, minStudents: base.minStudents, subDays: base.subDays,
      start: base.start, end: base.end
    };
  }

  /* 엑셀 행 → 개별 입력 폼과 같은 형태의 입력 객체(학교 공통정보는 1단계 입력값 사용) */
  function nbBatchRowInput(row) {
    var base = nbBatchBase();
    var n = defaultNeulbom();
    n.org = base.org; n.headTitle = base.headTitle; n.orgAddr = base.orgAddr; n.orgPhone = base.orgPhone;
    n.signDate = base.signDate; n.minutes = base.minutes || '90'; n.minStudents = base.minStudents || '8'; n.subDays = base.subDays || '15';
    n.kind = row.kind === 'company' ? 'company' : 'personal';
    n.program = row.program || '';
    n.grade = row.grade || '';
    n.place = row.place || '';
    n.days = row.days || '';
    n.time = row.time || '';
    n.start = row.start || base.start || n.start;
    n.end = row.end || base.end || n.end;
    n.opStart = n.start; n.opEnd = n.end;
    n.sessions = row.sessions || '';
    n.hours = row.hours || '';
    n.payMode = row.payMode || 'hour';
    n.rate = (row.rate != null && row.rate !== '') ? row.rate : 40000;
    n.students = row.students || '';
    n.feePerStudent = row.fee || '';
    n.material = row.material || 0;
    n.email = row.email || '';
    n.bank = row.bank || '';
    n.account = row.account || '';
    n.special = row.note || '';
    if (n.kind === 'company') { n.cName = row.name || ''; n.cAddr = row.addr || ''; n.cPhone = row.phone || ''; }
    else { n.tName = row.name || ''; n.tBirth = row.birth || ''; n.tAddr = row.addr || ''; n.tPhone = row.phone || ''; }
    return n;
  }

  function nbBatchInfo(row) {
    var n = nbBatchRowInput(row);
    var c = DOC.neulbomCalc(n);
    var name = c.isPersonal ? c.tName : c.cName;
    var warns = [];
    if (c.rate > (c.rateCap || 40000)) warns.push('시간당 40,000원 상한 초과');
    if (c.students > (c.maxStudents || 20)) warns.push('정원 20명 초과');
    if (c.students > 0 && c.students < (c.minOpen || 8)) warns.push('8명 미만(폐강 기준)');
    if (!row.program) warns.push('프로그램명 없음');
    if (!row.name) warns.push('강사명/업체명 없음');
    return { n: n, c: c, name: name, warns: warns };
  }

  function nbBatchSelectedIdx() {
    var out = [];
    NB_BATCH.rows.forEach(function (_, i) { if (NB_BATCH.sel[i]) out.push(i); });
    return out;
  }

  function nbBatchRender() {
    var wrap = el('nb-batch-table-wrap'), tbody = el('nb-batch-tbody'), tfoot = el('nb-batch-tfoot');
    if (!wrap || !tbody) return;
    var has = NB_BATCH.rows.length > 0;
    wrap.classList.toggle('hidden', !has);
    var clearBtn = el('nb-batch-clear'); if (clearBtn) clearBtn.disabled = !has;
    var cnt = el('nb-batch-count');
    if (cnt) cnt.textContent = has ? NB_BATCH.rows.length + '명' : '0명';
    var st = el('nb-batch-status');
    if (st) {
      if (!has) st.innerHTML = '아직 올린 명단이 없습니다. ① 양식을 받아 작성한 뒤 ②에서 업로드하세요.';
      else st.innerHTML = '<b>' + NB_BATCH.rows.length + '명</b>을 메모리로 불러왔습니다' + (NB_BATCH.fileName ? ' (' + esc(NB_BATCH.fileName) + ')' : '') + ' — <b>localStorage에는 저장하지 않았습니다.</b> 아래 표에서 행을 클릭하면 그 강사를 위 개별 입력 폼으로 불러와 수정할 수 있습니다.';
    }
    if (!has) { tbody.innerHTML = ''; if (tfoot) tfoot.innerHTML = ''; return; }
    var html = '';
    NB_BATCH.rows.forEach(function (row, i) {
      var inf = nbBatchInfo(row);
      var c = inf.c;
      var sel = !!NB_BATCH.sel[i];
      var badges = inf.warns.length
        ? inf.warns.map(function (w) { return '<span class="nb-badge warn">⚠ ' + esc(w) + '</span>'; }).join('')
        : '<span class="nb-badge ok">✓ 확인 OK</span>';
      html += '<tr data-nb-row="' + i + '"' + (i === NB_BATCH.loadedIdx ? ' class="nb-loaded"' : '') + '>' +
        '<td class="nb-batch-checkcell"><input type="checkbox" data-nb-row-check="' + i + '"' + (sel ? ' checked' : '') + ' aria-label="' + esc(inf.name) + ' 선택"></td>' +
        '<td class="num">' + (i + 1) + '</td>' +
        '<td><span class="nb-badge kind-' + (row.kind === 'company' ? 'company' : 'personal') + '">' + (row.kind === 'company' ? '업체' : '개인') + '</span></td>' +
        '<td>' + esc(row.program || '-') + '</td>' +
        '<td><b>' + esc(inf.name || '(없음)') + '</b></td>' +
        '<td>' + esc(row.grade || '-') + '</td>' +
        '<td class="num">' + commaJs(c.gross) + '원</td>' +
        '<td class="num">' + (row.kind === 'company' ? '비공제' : commaJs(c.totalTax) + '원') + '</td>' +
        '<td class="num">' + commaJs(c.net) + '원</td>' +
        '<td class="nb-warn-cell">' + badges + '</td>' +
        '</tr>';
    });
    tbody.innerHTML = html;
    nbBatchRenderTotals();
    var all = el('nb-batch-all');
    if (all) {
      var selCount = nbBatchSelectedIdx().length;
      all.checked = selCount === NB_BATCH.rows.length;
      all.indeterminate = selCount > 0 && selCount < NB_BATCH.rows.length;
    }
  }

  function nbBatchRenderTotals() {
    var tfoot = el('nb-batch-tfoot');
    if (!tfoot) return;
    var idxs = nbBatchSelectedIdx();
    var gross = 0, tax = 0, net = 0;
    idxs.forEach(function (i) {
      var c = nbBatchInfo(NB_BATCH.rows[i]).c;
      gross += c.gross; tax += c.totalTax; net += c.net;
    });
    tfoot.innerHTML = '<tr class="sum-row" id="nb-batch-total-row">' +
      '<td></td><td colspan="5">선택 ' + idxs.length + '명 / ' + NB_BATCH.rows.length + '명 합계</td>' +
      '<td class="num" id="nb-batch-total-gross">' + commaJs(gross) + '원</td>' +
      '<td class="num" id="nb-batch-total-tax">' + commaJs(tax) + '원</td>' +
      '<td class="num" id="nb-batch-total-net">' + commaJs(net) + '원</td>' +
      '<td></td></tr>';
  }

  function nbBatchSetAll(on) {
    NB_BATCH.rows.forEach(function (_, i) { NB_BATCH.sel[i] = !!on; });
    nbBatchRender();
  }

  function nbBatchOnFile(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var res = DOC.parseNeulbomBatchWorkbook(new Uint8Array(fr.result));
        if (!res.rows.length) {
          toast('엑셀에서 읽을 수 있는 강사 행이 없습니다. 양식의 머리글과 강사명을 확인하세요.', 'err');
          return;
        }
        NB_BATCH.rows = res.rows;
        NB_BATCH.sel = {};
        res.rows.forEach(function (_, i) { NB_BATCH.sel[i] = true; });
        NB_BATCH.loadedIdx = -1;
        NB_BATCH.fileName = file.name;
        nbBatchRender();
        toast(res.rows.length + '명을 불러왔습니다. (localStorage 저장 없음)');
      } catch (e) {
        console.warn('batch parse:', e);
        toast('엑셀을 읽지 못했습니다: ' + (e && e.message ? e.message : e), 'err');
      }
    };
    fr.onerror = function () { toast('파일을 읽지 못했습니다.', 'err'); };
    fr.readAsArrayBuffer(file);
  }

  function nbBatchClear() {
    NB_BATCH.rows = []; NB_BATCH.sel = {}; NB_BATCH.loadedIdx = -1; NB_BATCH.fileName = '';
    var f = el('nb-batch-file'); if (f) { try { f.value = ''; } catch (e) { /* ignore */ } }
    nbBatchRender();
    toast('업로드한 명단을 메모리에서 비웠습니다.');
  }

  /* 개별 입력 폼 칸을 현재 S.neulbom 값으로 맞춘다 (행 클릭 → 폼 불러오기) */
  function nbSyncFormInputs() {
    var panel = el('tab-neulbom');
    if (!panel) return;
    var n = S.neulbom;
    qsa('[data-nbf]', panel).forEach(function (inp) {
      if (inp.closest && inp.closest('#nb-batch-card')) return;
      var f = inp.getAttribute('data-nbf');
      var v = n[f];
      if (v == null) v = '';
      if (inp.value !== String(v)) inp.value = String(v);
    });
    qsa('[data-nbc]', panel).forEach(function (inp) {
      var id = inp.getAttribute('data-nbc');
      inp.checked = !!(n.checklist && n.checklist[id]);
    });
    nbSyncLaborInputs();
  }

  function nbBatchLoadRow(i) {
    var row = NB_BATCH.rows[i];
    if (!row) return;
    var n = nbBatchRowInput(row);
    n.checklist = S.neulbom.checklist || {};
    n.docView = S.neulbom.docView || 'contract';
    n.labor = S.neulbom.labor || defaultLaborState();
    S.neulbom = n;
    NB_BATCH.loadedIdx = i;
    nbSyncFormInputs();
    renderNeulbomSummary();
    nbBatchRender();
    var card = el('tab-neulbom') ? el('tab-neulbom').querySelector('.card') : null;
    if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast('[' + (i + 1) + '] ' + (row.name || '강사') + ' 정보를 1·2단계 입력 폼에 불러왔습니다.');
  }

  function nbBatchFormsSelected() {
    var list = [];
    ['contract', 'pledge', 'pay'].forEach(function (k) { if (NB_BATCH.out[k]) list.push(k); });
    return list;
  }

  function nbBatchBuildModel(kind, n, c) {
    if (kind === 'contract') return DOC.buildNeulbomContract(n, c);
    if (kind === 'pledge') return DOC.buildNeulbomPledge(n, c);
    if (kind === 'pay') return DOC.buildNeulbomPay(n, c);
    return [];
  }

  function nbSafeFilePart(s) {
    var t = String(s == null ? '' : s).replace(/[\\\/:*?"<>|\r\n\t]/g, '').replace(/\s+/g, '').slice(0, 40);
    return t || '미지정';
  }

  function nbBatchPrintHtml() {
    var idxs = nbBatchSelectedIdx(), forms = nbBatchFormsSelected();
    var html = [];
    idxs.forEach(function (ri, si) {
      var inf = nbBatchInfo(NB_BATCH.rows[ri]);
      forms.forEach(function (k) {
        if (k === 'pledge') {
          /* 서약서·동의서는 서식 4종을 각각 별도 A4 한 장(강사당 4장)으로 */
          DOC.buildNeulbomPledgeParts(inf.n, inf.c).forEach(function (pm, pi) {
            html.push('<div class="doc-sheet nb-batch-sheet" data-nb-sheet="' + (si + 1) + '" data-nb-sheet-kind="pledge" data-nb-sheet-name="' + esc(inf.name) + '" data-nb-sheet-part="' + (pi + 1) + '">' + DOC.modelToHtmlInner(pm) + '</div>');
          });
          return;
        }
        var model = nbBatchBuildModel(k, inf.n, inf.c);
        html.push('<div class="doc-sheet nb-batch-sheet" data-nb-sheet="' + (si + 1) + '" data-nb-sheet-kind="' + k + '" data-nb-sheet-name="' + esc(inf.name) + '">' + DOC.modelToHtmlInner(model) + '</div>');
      });
    });
    return html.join('\n');
  }

  function nbBatchPrint() {
    if (!NB_BATCH.rows.length) { toast('먼저 엑셀 명단을 올려 주세요.', 'err'); return; }
    var idxs = nbBatchSelectedIdx(), forms = nbBatchFormsSelected();
    if (!idxs.length) { toast('인쇄할 강사를 선택하세요.', 'err'); return; }
    if (!forms.length) { toast('내보낼 서식을 하나 이상 선택하세요.', 'err'); return; }
    printRootHtml(nbBatchPrintHtml());
  }

  function nbBatchZip(kind) {
    if (!NB_BATCH.rows.length) { toast('먼저 엑셀 명단을 올려 주세요.', 'err'); return; }
    var idxs = nbBatchSelectedIdx(), forms = nbBatchFormsSelected();
    if (!idxs.length) { toast('내려받을 강사를 선택하세요.', 'err'); return; }
    if (!forms.length) { toast('내보낼 서식을 하나 이상 선택하세요.', 'err'); return; }
    try {
      var files = [];
      var manifest = ['순번\t구분\t강사명/업체명\t프로그램명\t서식\t파일명'];
      idxs.forEach(function (ri, si) {
        var inf = nbBatchInfo(NB_BATCH.rows[ri]);
        var n = inf.n, c = inf.c;
        var seq = (si + 1 < 10 ? '0' : '') + (si + 1);
        var prog = nbSafeFilePart(n.program || '프로그램');
        var nm = nbSafeFilePart(inf.name || '강사');
        forms.forEach(function (k) {
          var model = nbBatchBuildModel(k, n, c);
          var fname = seq + '_' + prog + '_' + nm + '_' + NB_FORM_SHORT[k] + '.' + kind;
          var u8 = kind === 'hwpx' ? DOC.modelToHwpxU8(model) : DOC.modelToDocxU8(model);
          files.push({ name: fname, data: u8 });
          manifest.push([si + 1, n.kind === 'company' ? '업체' : '개인', inf.name, n.program || '', NB_FORM_LABEL[k], fname].join('\t'));
        });
      });
      files.unshift({ name: '00_파일목록.txt', data: new TextEncoder().encode('\uFEFF' + manifest.join('\r\n')) });
      var zip = DOC.zipStore(files);
      downloadU8('돌봄방과후_일괄서류_' + idxs.length + '명_' + kind + '.zip', zip, 'application/zip');
      toast(kind === 'hwpx' ? '한글(.hwpx) ZIP을 내려받았습니다.' : '워드(.docx) ZIP을 내려받았습니다.');
    } catch (e) {
      console.error(e);
      toast('ZIP 생성 중 문제가 생겼습니다: ' + e.message, 'err');
    }
  }

  function nbBatchSummaryXlsx() {
    if (!NB_BATCH.rows.length) { toast('먼저 엑셀 명단을 올려 주세요.', 'err'); return; }
    var idxs = nbBatchSelectedIdx();
    if (!idxs.length) { toast('요약표에 넣을 강사를 선택하세요.', 'err'); return; }
    try {
      var items = idxs.map(function (ri) { var inf = nbBatchInfo(NB_BATCH.rows[ri]); return { n: inf.n, c: inf.c }; });
      var u8 = DOC.buildNeulbomBatchSummaryXlsxU8(items, { org: (S.neulbom.org || ''), date: TODAY });
      if (!u8) throw new Error('엑셀 라이브러리를 불러오지 못했습니다.');
      downloadU8('돌봄방과후_일괄요약_' + idxs.length + '명.xlsx', u8, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      toast('일괄 요약표(.xlsx)를 내려받았습니다.');
    } catch (e) {
      console.error(e);
      toast('요약표 생성 중 문제가 생겼습니다: ' + e.message, 'err');
    }
  }

  function nbBatchTemplateDownload() {
    try {
      var u8 = DOC.buildNeulbomBatchTemplateXlsxU8();
      if (!u8) throw new Error('엑셀 라이브러리를 불러오지 못했습니다.');
      downloadU8('돌봄방과후_외부강사_일괄등록_양식.xlsx', u8, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      toast('입력용 엑셀 양식을 내려받았습니다. 예시 2행은 지우고 작성하세요.');
    } catch (e) {
      console.error(e);
      toast('양식 생성 중 문제가 생겼습니다: ' + e.message, 'err');
    }
  }

  function neulbomFieldChange(field, val) {
    var n = S.neulbom;
    if (field === 'kind') { n.kind = val; renderNeulbomSummary(); return; }
    if (['sessions', 'hours', 'perWeek', 'minutes', 'rate', 'students', 'minStudents', 'subDays'].indexOf(field) >= 0) {
      n[field] = val === '' ? '' : Number(val);
    } else {
      n[field] = val;
    }
    if (NB_TO_SCHOOL[field]) setSchoolField(NB_TO_SCHOOL[field], n[field], 'neulbom');
    renderNeulbomSummary();
  }

  function neulbomLaborChange(field, val) {
    var n = S.neulbom;
    if (!n.labor) n.labor = defaultLaborState();
    if (field === 'empOn' || field === 'sanOn' || field === 'multiSchool') n.labor[field] = !!val;
    else if (field === 'gross' || field === 'nonTaxable') n.labor[field] = (val === '' || val == null) ? '' : Number(val);
    else n.labor[field] = (val === '' || val == null) ? 0 : Number(val);
    renderNeulbomLabor();
  }

  function neulbomLaborCfgChange(field, val) {
    var n = S.neulbom;
    if (!n.labor) n.labor = defaultLaborState();
    n.labor[field] = (val === '' || val == null) ? 0 : Number(val);
    renderNeulbomLabor();
  }

  function neulbomCheckChange(id, val) {
    var n = S.neulbom;
    if (!n.checklist) n.checklist = {};
    n.checklist[id] = !!val;
    renderNeulbomSummary();
  }

  function bindNeulbomEvents() {
    var panel = el('tab-neulbom');
    panel.addEventListener('change', function (ev) {
      var tg = ev.target;
      if (tg.id === 'nb-batch-file') {
        var file = tg.files && tg.files[0];
        if (file) nbBatchOnFile(file);
        try { tg.value = ''; } catch (e) { /* ignore */ }
        return;
      }
      if (tg.id === 'nb-batch-all') { nbBatchSetAll(tg.checked); return; }
      var rc = tg.getAttribute && tg.getAttribute('data-nb-row-check');
      if (rc != null && rc !== '') { NB_BATCH.sel[+rc] = !!tg.checked; nbBatchRender(); return; }
      var of = tg.getAttribute && tg.getAttribute('data-nb-out');
      if (of) { NB_BATCH.out[of] = !!tg.checked; return; }
      var lbf = tg.getAttribute && tg.getAttribute('data-nbli');
      if (lbf) { neulbomLaborChange(lbf, readInput(tg)); return; }
      var lbc = tg.getAttribute && tg.getAttribute('data-nbli-cfg');
      if (lbc) { neulbomLaborCfgChange(lbc, readInput(tg)); return; }
      var f = tg.getAttribute && tg.getAttribute('data-nbf');
      if (f) { neulbomFieldChange(f, readInput(tg)); return; }
      var ck = tg.getAttribute && tg.getAttribute('data-nbc');
      if (ck) { neulbomCheckChange(ck, tg.checked); return; }
    });
    panel.addEventListener('input', function (ev) {
      var tg = ev.target;
      var lbf = tg.getAttribute && tg.getAttribute('data-nbli');
      if (lbf) { if (tg.type !== 'checkbox') neulbomLaborChange(lbf, tg.value); return; }
      var lbc = tg.getAttribute && tg.getAttribute('data-nbli-cfg');
      if (lbc) { neulbomLaborCfgChange(lbc, tg.value); return; }
      var f = tg.getAttribute && tg.getAttribute('data-nbf');
      if (!f) return;
      if (tg.type === 'checkbox' || tg.tagName === 'SELECT' || tg.type === 'date' || tg.type === 'number') return;
      S.neulbom[f] = tg.value;
      if (NB_TO_SCHOOL[f]) setSchoolField(NB_TO_SCHOOL[f], tg.value, 'neulbom');
      renderNeulbomSummary();
    });
    panel.addEventListener('click', function (ev) {
      var tr = ev.target.closest ? ev.target.closest('tr[data-nb-row]') : null;
      if (tr && !(ev.target.closest && ev.target.closest('input,button,a,label,select'))) {
        var ri = parseInt(tr.getAttribute('data-nb-row'), 10);
        if (!isNaN(ri)) nbBatchLoadRow(ri);
        return;
      }
      var tg = ev.target.closest ? ev.target.closest('button') : null;
      if (!tg) return;
      var n = S.neulbom;
      if (tg.hasAttribute('data-nb-doc-view')) {
        n.docView = tg.getAttribute('data-nb-doc-view');
        renderNeulbomPreview();
        return;
      }
      switch (tg.id) {
        case 'nb-print': {
          if (n.docView === 'pledge') {
            printRootHtml(DOC.modelsToSheetsHtml(lastNeulbomModels.pledgeParts));
            break;
          }
          var model = n.docView === 'pay' ? lastNeulbomModels.pay : n.docView === 'notice' ? lastNeulbomModels.notice : n.docView === 'eval' ? lastNeulbomModels.eval : lastNeulbomModels.contract;
          printRootHtml(DOC.modelToSheetHtml(model));
          break;
        }
        case 'nb-dl-doc': dlNeulbom('doc'); break;
        case 'nb-dl-docx': dlNeulbom('docx'); break;
        case 'nb-dl-hwpx': dlNeulbom('hwpx'); break;
        case 'nb-batch-template': nbBatchTemplateDownload(); break;
        case 'nb-batch-clear': nbBatchClear(); break;
        case 'nb-batch-print': nbBatchPrint(); break;
        case 'nb-li-fill': {
          var cc = DOC.neulbomCalc(n);
          if (!cc.gross) { toast('1단계에서 강사료 단가·시수(또는 수강인원·회차)를 먼저 입력하세요.', 'err'); break; }
          var mo = Math.max(1, cc.months || 1);
          var avg = Math.round(cc.gross / mo);
          if (!n.labor) n.labor = defaultLaborState();
          n.labor.gross = avg;
          var gi = el('nb-li-gross'); if (gi) gi.value = String(avg);
          renderNeulbomLabor();
          toast('계약 예상 총 강사료 ' + commaJs(cc.gross) + '원 ÷ 약 ' + mo + '개월 = 월 평균 ' + commaJs(avg) + '원을 넣었습니다.');
          break;
        }
        case 'nb-li-reset': {
          var keep = n.labor || {};
          var d = defaultLaborState();
          d.gross = keep.gross == null ? '' : keep.gross;
          d.nonTaxable = keep.nonTaxable == null ? '0' : keep.nonTaxable;
          d.empOn = keep.empOn !== false;
          d.sanOn = keep.sanOn !== false;
          d.multiSchool = !!keep.multiSchool;
          n.labor = d;
          nbSyncLaborInputs();
          renderNeulbomLabor();
          toast('요율을 최신 고시 기준 기본값으로 되돌렸습니다.');
          break;
        }
        case 'nb-batch-hwpx': nbBatchZip('hwpx'); break;
        case 'nb-batch-docx': nbBatchZip('docx'); break;
        case 'nb-batch-xlsx': nbBatchSummaryXlsx(); break;
        default: break;
      }
    });
  }

  function neulbomCurrentModel() {
    var n = S.neulbom;
    if (n.docView === 'pledge') return lastNeulbomModels.pledge;
    if (n.docView === 'pay') return lastNeulbomModels.pay;
    if (n.docView === 'notice') return lastNeulbomModels.notice;
    if (n.docView === 'eval') return lastNeulbomModels.eval;
    return lastNeulbomModels.contract;
  }
  function neulbomFileBase() {
    var n = S.neulbom;
    var names = { contract: (n.kind === 'company' ? '돌봄방과후위탁계약서_업체' : '돌봄방과후위탁계약서_개인'), pledge: '돌봄방과후서약서_동의서', pay: '돌봄방과후강사료산출내역서', notice: '2027돌봄방과후채용공고문', eval: '2027돌봄방과후평가표' };
    return (names[n.docView] || '늘봄위탁계약서') + '_' + (n.program || '프로그램');
  }
  function dlNeulbom(kind) {
    var model = neulbomCurrentModel();
    var base = neulbomFileBase();
    try {
      if (kind === 'doc') { downloadText(base + '.doc', DOC.modelToDocFile(model, base), 'application/msword'); toast('Word(.doc) 파일을 내려받았습니다.'); }
      else if (kind === 'docx') { downloadU8(base + '.docx', DOC.modelToDocxU8(model), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); toast('워드(.docx) 파일을 내려받았습니다.'); }
      else if (kind === 'hwpx') { downloadU8(base + '.hwpx', DOC.modelToHwpxU8(model), 'application/hwp+zip'); toast('한글(.hwpx) 파일을 내려받았습니다.'); }
    } catch (e) {
      console.error(e);
      toast('파일 생성 중 문제가 생겼습니다: ' + e.message, 'err');
    }
  }

  /* =====================================================================
     탭2 — 공정수당 · 적정임금 점검 (2026. 12. 지급 요령)
     ===================================================================== */
  function fairCardHtml() {
    return '' +
      '<div class="card" id="s-fair-card">' +
      '  <h2><span class="step-no">7</span>공정수당 · 적정임금 점검 <small class="muted">(2026. 12. 지급 요령)</small></h2>' +
      '  <p class="hint">근거: 「교육공무직 공정수당 및 적정임금 등 세부 지급 요령」(강원특별자치도교육청 학교지원과-14484, 2026. 12. 16.) · 「공공부문 비정규직 처우개선 가이드라인」. 위 <b>2·6단계</b> 입력값(근로계약 형태·기간·1주 소정근로시간·기본급·수당)으로 자동 판정합니다. 일반직 지방공무원 대체인력은 <b>탭 4</b>에서 「일반직 지방공무원 대체인력 채용 및 인건비 지원 기준」(2026. 12., 2027. 1. 1. 시행)에 따라 계산합니다.</p>' +
      '  <div id="s-fair-result"></div>' +
      '  <details class="salary-details"><summary>📋 2027년 공정수당 지급표 · 적정임금 직종별 보전액 · 초단시간 주휴/연차수당 기준 보기</summary><div id="s-fair-ref"></div></details>' +
      '</div>';
  }

  function renderStaffFair() {
    var box = el('s-fair-result');
    if (!box) return;
    var s = S.staff, FAIR = D.FAIR;
    var f = DOC.fairStaffCalc(s, s.sc);
    var allowCls = f.allowanceEligible ? 'ok' : 'info';
    var html = '' +
      '<div class="summary-cards">' +
      '  <div class="sum-card pay"><span>공정수당 예상</span><strong id="sf-allow">' + (f.allowanceEligible ? commaJs(f.allowanceAmount) + '원' : '대상 아님') + '</strong><small>' + esc(f.allowanceEligible ? f.allowanceBracket : f.allowanceReason) + '</small></div>' +
      '  <div class="sum-card deduct"><span>2027년 적정임금 (월, ' + (f.monthlyHours ? commaJs(f.monthlyHours) + '시간' : '-') + ')</span><strong id="sf-adequate">' + (f.adequateApplicable && f.monthlyHours ? commaJs(f.adequateMonthly) + '원' : '해당 없음') + '</strong><small>시급 12,626원(최저임금 10,700원 × 118%) × 월 임금 산정시간</small></div>' +
      '  <div class="sum-card net"><span>적정임금 보전액 예상</span><strong id="sf-gap">' + (f.adequateApplicable && f.monthlyHours ? commaJs(f.adequateGap) + '원' : '-') + '</strong><small>' + (f.adequateApplicable ? (f.adequateGap > 0 ? '산입 월 임금 ' + commaJs(f.payTotal) + '원 → 적정임금까지 보전' : '산입 월 임금 ' + commaJs(f.payTotal) + '원 — 적정임금 이상') : '무기계약직은 적정임금 대상 아님') + '</small></div>' +
      '</div>' +
      '<div class="banner ' + allowCls + '"><b>공정수당(1년 미만 기간제):</b> ' + esc(f.allowanceEligible ? f.allowanceCalc : f.allowanceReason) + '</div>';
    if (f.allowanceEligible) html += '<p class="hint">공정수당은 계약 만료 시 일시 지급(퇴직 후 14일 이내 원칙)이며 임금이 아닙니다(소득세법상 퇴직소득). 1년 이상 계약 전환 등으로 퇴직금 지급 대상이 되면 미지급, 1년 이상 계약인데 임의 사직 등으로 1년 미만 근무한 경우도 미지급입니다.</p>';
    if (f.adequateApplicable && f.monthlyHours) {
      html += '<div class="banner info"><b>적정임금(모든 기간제):</b> 「' + esc(f.job) + '」 직종별 보전액(2026년 보수 기준, 근속수당 미적용 시, 전일제)은 ' + (f.jobRate ? (f.jobRate.gap ? commaJs(f.jobRate.gap) + '원' : '없음') + ' (' + esc(f.jobRate.type) + ')' : '표에 없는 직종 — 기본급+근속수당+정액급식비+직무관련수당 합계로 판정') + '. 2027. 1. 1.부터 적용(학교·기관 동일)이며 보전액은 통상임금에 해당합니다.</div>';
      html += '<div class="banner info" id="sf-included"><b>적정임금 산입 임금:</b> 기본급 ' + commaJs(f.c.basePay) + '원 + 산입 수당 ' + commaJs(f.includedAllowTotal) + '원 = <b>' + commaJs(f.payTotal) + '원</b>' +
        (f.excludedAllow.length ? ' · <b>제외(미산입):</b> ' + esc(f.excludedAllow.map(function (a) { return a.name + ' ' + commaJs(a.amount) + '원'; }).join(', ')) + ' (합계 ' + commaJs(f.excludedAllowTotal) + '원 — 가족수당·정기상여금·명절휴가비·맞춤형복지비 등)' : ' · 제외 대상 수당 없음') + '</div>';
    }
    if (f.isUltra) {
      html += '<div class="banner warn"><b>초단시간(주 15시간 미만) 주휴수당 예상:</b> 12,626원(또는 해당 시급) × 1일 평균 ' + f.ultraDailyAvg + '시간(' + commaJs(f.weeklyHours) + '시간 ÷ ' + f.workDays + '일) = <b>' + commaJs(f.ultraWeekly) + '원</b> — 2027. 1. 1.(기관)·2027. 3. 1.(학교)부터 산정, 임금 지급일에 정기 지급. 연차수당 = 적정임금(또는 시급) × 1일 평균 근로시간 × 미사용일수.</div>';
    }
    html += '<p class="hint">계약서 「6. 근로계약서 · 채용서류 작성」의 문서 선택에서 <b>공정수당·적정임금 안내</b>를 고르면 이 내용을 A4 문서(.hwpx/.docx/.doc/인쇄)로 만들 수 있습니다.</p>';
    box.innerHTML = html;

    var ref = el('s-fair-ref');
    if (ref) {
      var t1 = '<table class="grid-table"><thead><tr><th>근무기간(1주 40시간 기준)</th><th class="num">공정수당</th></tr></thead><tbody>' +
        FAIR.allowanceTable.map(function (r) { return '<tr><td>' + esc(r.label) + '</td><td class="num">' + commaJs(r.amount) + '원</td></tr>'; }).join('') + '</tbody></table>';
      var t2 = '<table class="grid-table"><thead><tr><th>직종</th><th>구분</th><th class="num">최저임금 해당 항목 총액</th><th class="num">적정임금</th><th class="num">보전액</th></tr></thead><tbody>' +
        Object.keys(FAIR.jobRates).map(function (k) { var r = FAIR.jobRates[k]; return '<tr><td>' + esc(k) + '</td><td>' + esc(r.type) + '</td><td class="num">' + commaJs(r.base) + '</td><td class="num">' + commaJs(r.adequate) + '</td><td class="num">' + (r.gap ? commaJs(r.gap) : '없음') + '</td></tr>'; }).join('') + '</tbody></table>';
      var t3 = '<table class="grid-table"><thead><tr><th>직종</th><th>1주(월 임금 산정시간)</th><th class="num">기본급</th><th class="num">정액급식비</th><th class="num">총액</th><th class="num">적정임금</th><th class="num">보전액</th></tr></thead><tbody>' +
        FAIR.specialOpTable.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td class="num">' + commaJs(r[2]) + '</td><td class="num">' + commaJs(r[3]) + '</td><td class="num">' + commaJs(r[4]) + '</td><td class="num">' + commaJs(r[5]) + '</td><td class="num">' + commaJs(r[6]) + '</td></tr>'; }).join('') + '</tbody></table>';
      ref.innerHTML = '<h3>2027년 공정수당 지급표</h3>' + t1 +
        '<p class="hint">(초)단시간은 소정 근로시간 비례(원단위 절사), 1개월 미만은 382,000원을 달력상 총일수 기준 일할계산, 방학중 비상시는 방학 포함 산정, 동일 기관 연내 2회 이상 채용은 연도별 계약기간 합산.</p>' +
        '<h3>직종별 적정임금 보전액 (2026년 보수 기준, 근속수당 미적용 시, 월 기준)</h3>' + t2 +
        '<h3>특수운영직군(청소원·당직전담원·열람실관리원) 시간별 보전액</h3>' + t3 +
        '<h3>(기간제) 초단시간 주휴수당 · 연차수당</h3><ul class="small-ol">' + FAIR.ultraNote.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
        '<h3>대상 · 제외</h3>' + '<ul class="small-ol">' + FAIR.allowanceNote.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
        '<h3>적정임금 기준</h3>' + '<ul class="small-ol">' + FAIR.adequateNote.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
        '<h3>행정사항</h3>' + '<ul class="small-ol">' + FAIR.admin.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    }
  }

  /* =====================================================================
     탭3 — 2027 돌봄·방과후 채용 절차 안내 카드
     ===================================================================== */
  function neulbomGuideCardHtml() {
    var NB = D.NEULBOM;
    return '' +
      '<div class="card" id="nb-guide-card">' +
      '  <h2><span class="step-no">5</span>2027학년도 채용 절차 · 평가 기준 <small class="muted">(만천초 채용 계획 원문)</small></h2>' +
      '  <div class="banner info" id="nb-guide-basis"><b>기준 구분:</b> 아래 일정·평가 배점·<b>시간당 강사료 최대 40,000원·수용비 900원·기존 강사 가산점·폐강 기준(8명 미만)·최대 수강 인원(20명)</b>은 ' + schoolBasisBadge() + ' 로, 강원특별자치도교육청 공통 지침(늘봄학교 운영 길라잡이)과 구분됩니다. 다른 학교에 적용할 때에는 해당 학교의 2027학년도 운영·채용 계획을 확인하세요.</div>' +
      '  <p class="hint">근거: 「2027학년도 돌봄·방과후 운영 계획」 Ⅵ. 강사 모집 및 절차 · 「2027학년도 돌봄·방과후 개인 위탁 외부 강사 채용 계획」 Ⅱ. 강사 선발 과정. 아래 일정·배점은 만천초등학교 2027학년도 계획 기준입니다.</p>' +
      '  <h3>강사 모집 세부 일정</h3>' +
      '  <div class="table-scroll"><table class="grid-table"><thead><tr><th>구분</th><th>일정</th><th>비고</th></tr></thead><tbody>' +
      NB.schedule.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '  <p class="hint">문의처: ' + esc(NB.contact) + ' · 계약기간 1년 이내, 강사 만족도 85% 이상 시 1회(2년 미만)에 한하여 연장 계약 가능. 채용 계약은 학교장과 강사 개인 간 계약, 근무시간은 1인 주당 15시간 미만(15시간 이상은 퇴직급여 대상).</p>' +
      '  <h3>제출 서류</h3>' +
      '  <div class="notes-grid">' +
      '    <div class="note-box"><b>1차 서류 제출</b><ul class="small-ol">' + NB.applyDocs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
      '    <div class="note-box"><b>계약 시 구비서류</b><ul class="small-ol">' + NB.contractDocs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
      '    <div class="note-box"><b>지원 자격 · 결격</b><ul class="small-ol">' + NB.qualifications.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><p class="hint">' + esc(NB.ineligible) + '</p></div>' +
      '  </div>' +
      '  <h3>평가 배점 — 서류 50% (제안서 평가) + 면접 50% (운영능력 평가)</h3>' +
      '  <div class="table-scroll"><table class="grid-table"><thead><tr><th>구분</th><th>평가 항목</th><th>배점 기준</th><th class="num">배점</th></tr></thead><tbody>' +
      NB.evalDoc.map(function (r) { return '<tr><td>1차 서류</td><td>' + esc(r[0]) + (r[0].indexOf('가산점') >= 0 ? ' ' + schoolBasisBadge() : '') + '</td><td>' + esc(r[1]) + '</td><td class="num">' + esc(r[2]) + '</td></tr>'; }).join('') +
      NB.evalInterview.map(function (r) { return '<tr><td>2차 면접</td><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td class="num">' + esc(r[2]) + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '  <p class="hint">서류점수 + 면접점수 총 <b>60점 미만은 과락</b>으로 불합격 처리, 동점 시 면접 점수가 높은 1인을 선발합니다. 심사위원은 학교장 및 업무담당자를 제외한 내부·외부위원으로 구성하며 청렴·보안 서약서를 제출합니다. 공고는 5일 이상, 응모자가 없으면 재공모(공고기간 3일)하되 1인 응모 시 재공모 없이 서류·면접 심사를 진행할 수 있습니다.</p>' +
      '  <p class="hint"><b>수용비·수강료 기준</b> ' + schoolBasisBadge() + ' : ' + esc(NB.feeNote) + ' 폐강 기준은 반별 수강 신청 인원 8명 미만(단, 강사가 운영을 원할 경우 운영 가능하나 학생 1인당 강사료는 40,000원 초과 불가; 교육청·학교 예산 지원 시 8명 미만도 운영 가능), 강좌별 최대 수강 인원은 20명 이내입니다 ' + schoolBasisBadge() + '</p>' +
      '</div>';
  }

  /* =====================================================================
     탭4 — 일반직 지방공무원 대체인력 (2026. 12. 배포 · 2027. 1. 1. 시행)
     · 학교 공통정보(org/orgAddr/orgPhone/headTitle)만 localStorage(gwhub.school.v1)에 저장
     · 그 밖의 입력(응시자·대행자 성명 등)은 localStorage에 저장하지 않는다.
     ===================================================================== */
  var SUB_TO_SCHOOL = { org: 'schoolName', orgAddr: 'schoolAddress', orgPhone: 'schoolPhone', headTitle: 'headTitle' };
  var lastSubCalc = null;
  var lastSubModels = {};

  function defaultSubstitute() {
    var today = TODAY;
    var formSel = {};
    D.SUBSTITUTE.forms.forEach(function (f) { formSel[f.key] = true; });
    /* 기본 예시 일정: 공고 → 접수 → 서류발표 → 면접 → 최종발표 → 계약 → 근무 시작 순서가 역전되지 않도록 계산 */
    var startD = U.addDays(today, 22);
    var endD = U.addDays(U.addMonths(startD, 6), -1); /* 종료일 포함 정확히 6개월 */
    var ns = U.prevBusinessDay(U.addDays(startD, -19));
    var applyStartD = U.addDays(ns, 4);
    var applyEndD = U.addDays(ns, 7);
    var docPassD = U.addDays(ns, 10);
    var interviewD = U.addDays(ns, 12);
    var finalPassD = U.addDays(ns, 15);
    var extraDocsD = U.addDays(finalPassD, 1);
    var contractDateD = U.prevBusinessDay(U.addDays(startD, -1));
    return {
      org: '', headTitle: '학교장', orgAddr: '', orgPhone: '',
      noticeNo: '2027-01', noticeDate: ns, noticeStart: ns, noticeEnd: '',
      applyStart: applyStartD, applyEnd: applyEndD, docPass: docPassD,
      interviewDate: interviewD, finalPass: finalPassD, extraDocs: extraDocsD,
      contractDate: contractDateD, signDate: today,
      reception: '', email: '', fax: '', eduOffice: '',
      jobSeries: '교육행정', seriesCustom: '', count: 1, dept: '', workplace: '', pref: '',
      start: startD, end: endD,
      workStart: '08:30', workEnd: '17:30', breakStart: '12:00', breakEnd: '13:00',
      workDays: '월요일 ~ 금요일', weeklyHoliday: '일요일',
      docPassRatio: 3,
      reason: '휴직', timeExempt: 'none', exemptAllocated: false,
      gapStart: '', gapEnd: '', gapDays: '', prevServiceMonths: '',
      exceptReturn: false, exceptSenior: false, applicantAge: '',
      qualScore: 23, careerMonths: '', interview: { job: 8, person: 8, growth: 8, speak: 8, etc: 8 },
      payMode: 'auto', dailyWage: '', dailyDays: '', dailyWeeks: '', dailyWeekly: true, dailyDriver: false,
      basePay: D.SUBSTITUTE.pay.base2Default, serviceYears: '',
      famSpouse: false, famDep: '', famChild1: false, famChild2: false, famChild3: '',
      holidayCount: 'auto', otHours: '', nightHours: '', holHours: '', holOtHours: '', unusedLeaveDays: '',
      agPersons: 1, agReason: 'parental', agStart: '2027-01-01', agEnd: '2027-05-31', agSubHired: false,
      agPPos: '교육행정8급', agPName: '', agPReason: '', agPDuty: '',
      agents: [{ pos: '교육행정7급', name: '', start: '', end: '', duty: '' }],
      agReleaseReason: 'return', agReleaseDate: '2027-06-01',
      applicantName: '',
      docView: 'notice', formSel: formSel, duties: '', seriesCustom: ''
    };
  }

  function subOpts(list, cur) {
    return list.map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    }).join('');
  }
  function subF(label, key, opt) {
    opt = opt || {};
    var s = S.substitute;
    var v = getPath(s, key); if (v == null) v = '';
    var cls = 'field ' + (opt.opt ? 'opt' : 'req') + (opt.span ? ' span-' + opt.span : '');
    var extra = opt.attrs || '';
    if (opt.select) {
      return '<label class="' + cls + '"><span>' + label + '</span><select data-subf="' + key + '"' + extra + '>' + subOpts(opt.select, v) + '</select></label>';
    }
    if (opt.type === 'textarea') {
      return '<label class="' + cls + '"><span>' + label + '</span><textarea rows="' + (opt.rows || 2) + '" data-subf="' + key + '"' + extra + ' placeholder="' + esc(opt.ph || '') + '">' + esc(v) + '</textarea></label>';
    }
    return '<label class="' + cls + '"><span>' + label + (opt.ls ? ' <small class="ls-badge">브라우저에 자동 저장됨</small>' : '') + '</span>' +
      '<input type="' + (opt.type || 'text') + '" data-subf="' + key + '" value="' + esc(v) + '"' +
      (opt.ph ? ' placeholder="' + esc(opt.ph) + '"' : '') + extra + '></label>';
  }
  function subCheck(label, key, small) {
    var v = getPath(S.substitute, key);
    return '<label class="check-line-block"><input type="checkbox" data-subf="' + key + '"' + (v ? ' checked' : '') + '>' +
      '<span><b>' + label + '</b>' + (small ? '<small>' + small + '</small>' : '') + '</span></label>';
  }

  function substituteShellHtml() {
    var s = S.substitute, SUB = D.SUBSTITUTE, P = SUB.pay;
    var seriesOpts = SUB.jobSeries.map(function (x) { return [x.key, x.label]; });
    var ivFields = SUB.interviewItems.map(function (it) {
      return subF(esc(it.label) + ' <small class="muted">(0~' + it.max + '점)</small>', 'interview.' + it.id, { type: 'number', attrs: ' min="0" max="' + it.max + '" step="0.5"', opt: true });
    }).join('');
    var docSeg = [
      ['notice', '예시문1 공고문'], ['contract', '예시문2 근로계약서'], ['appoint', '예시문3 업무대행 지정'],
      ['release', '예시문4 지정 해제'], ['payreq', '예시문5 수당 지급 요청']
    ].map(function (x) {
      return '<button type="button" class="seg-btn' + (s.docView === x[0] ? ' active' : '') + '" data-sub-doc-view="' + x[0] + '">' + x[1] + '</button>';
    }).join('');
    var formSeg = SUB.forms.map(function (f) {
      return '<button type="button" class="seg-btn' + (s.docView === f.key ? ' active' : '') + '" data-sub-doc-view="' + f.key + '">' + esc(f.label) + '</button>';
    }).join('');
    var batchForms = SUB.forms.map(function (f) {
      var on = !!(s.formSel && s.formSel[f.key]);
      return '<label class="check-line-block"><input type="checkbox" data-sub-form="' + f.key + '"' + (on ? ' checked' : '') + '><span><b>' + esc(f.label) + '</b></span></label>';
    }).join('');
    var agReasonOpts = SUB.agency.reasons.map(function (r) { return [r.key, r.label + ' — ' + r.period]; });

    return `
      <div class="year-badge-row" id="sub-year-badges"><span class="year-badge y2027">적용 연도: 2027년 기준 (2027. 1. 1. 시행)</span><span class="year-badge">인건비 지원 기준 2026. 12. 배포 · 임금은 2026. 12. 기준</span></div>
      <div class="card">
        <div class="card-head"><h2><span class="step-no">1</span>기관 · 채용 기본정보</h2>
          <div class="legend"><span class="pill req-pill">노란 칸 = 꼭</span><span class="pill opt-pill">연두 칸 = 알면 넣어요</span></div></div>
        <p class="hint">근거: <b>「${esc(SUB.basis)}」</b>(2027. 1. 1. 이후 공고 및 근로계약 시 적용 · 이전 계약도 인건비는 본 기준 적용 · ${esc(SUB.replaces)} 대체). 입력한 내용은 서버로 전송되지 않고 <b>이 브라우저 안에서만</b> 문서로 만들어집니다. <b>학교명·학교 주소·학교 전화·기관장 직위</b>만 이 브라우저(localStorage)에 자동 저장되어 6개 탭에 함께 쓰이며, 응시자·대행자 성명 등 나머지는 저장하지 않습니다.</p>
        <div class="form-grid cols-4">
          ${subF('학교명(기관명)', 'org', { span: 2, ls: true, ph: '예: ○○초등학교' })}
          ${subF('기관장 직위', 'headTitle', { ls: true, ph: '예: 학교장' })}
          ${subF('공고번호 (제·호 빼고)', 'noticeNo', { ph: '예: 2027-01' })}
          ${subF('학교 주소', 'orgAddr', { span: 2, ls: true, opt: true, ph: '예: 강원특별자치도 춘천시 동면 …' })}
          ${subF('학교 전화', 'orgPhone', { ls: true, opt: true, ph: '예: 033-000-0000' })}
          ${subF('채용담당자 전자우편', 'email', { opt: true, ph: '예: school@example.go.kr' })}
          ${subF('공고일', 'noticeDate', { type: 'date' })}
          ${subF('공고 시작일', 'noticeStart', { type: 'date' })}
          ${subF('공고 마감일', 'noticeEnd', { type: 'date', opt: true })}
          ${subF('원서접수 시작일', 'applyStart', { type: 'date' })}
          ${subF('원서접수 마감일', 'applyEnd', { type: 'date' })}
          ${subF('서류심사 발표일', 'docPass', { type: 'date' })}
          ${subF('면접심사일', 'interviewDate', { type: 'date' })}
          ${subF('최종합격자 발표일', 'finalPass', { type: 'date' })}
          ${subF('추가 서류 제출일', 'extraDocs', { type: 'date', opt: true })}
          ${subF('근로계약 체결일', 'contractDate', { type: 'date' })}
          ${subF('계약서 작성일자', 'signDate', { type: 'date' })}
          ${subF('접수처', 'reception', { opt: true, ph: '예: ○○초등학교 행정실' })}
          ${subF('수신처(교육지원청 — 예시문5)', 'eduOffice', { opt: true, span: 2, ph: '예: 강원특별자치도춘천교육지원청교육장' })}
          ${subF('팩스(서식9-1 반환 안내)', 'fax', { opt: true, ph: '예: 033-000-0000' })}
          ${subF('채용직렬', 'jobSeries', { select: seriesOpts })}
          ${subF('직렬 직접 입력(기타)', 'seriesCustom', { opt: true, ph: '예: 보건' })}
          ${subF('채용인원 (명)', 'count', { type: 'number', attrs: ' min="1" step="1"' })}
          ${subF('1차 서류심사 합격 배수', 'docPassRatio', { type: 'number', attrs: ' min="1" step="1"', opt: true })}
          ${subF('근무부서', 'dept', { opt: true, ph: '예: 행정실' })}
          ${subF('근무장소', 'workplace', { opt: true, span: 2, ph: '예: ○○초등학교 행정실' })}
          ${subF('우대조건', 'pref', { opt: true, ph: '예: 자격증 소지자, 기관(학교) 근무 경력자' })}
          ${subF('계약 시작일', 'start', { type: 'date' })}
          ${subF('계약 종료일', 'end', { type: 'date' })}
          ${subF('근무 시작 시각', 'workStart', { type: 'time' })}
          ${subF('근무 종료 시각', 'workEnd', { type: 'time' })}
          ${subF('휴게 시작', 'breakStart', { type: 'time' })}
          ${subF('휴게 종료', 'breakEnd', { type: 'time' })}
          ${subF('근무일', 'workDays', { ph: '예: 월요일 ~ 금요일' })}
          ${subF('주휴일', 'weeklyHoliday', { ph: '예: 일요일' })}
          ${subF('담당업무 (한 줄에 하나씩 — 공고문에 ◦ 로 표시)', 'duties', { type: 'textarea', span: 4, rows: 3, ph: '예: 보안, 재난, 안전\n기록물, 정보공시, 민원' })}
        </div>
        <div id="sub-period-note"></div>
      </div>

      <div class="card">
        <div class="card-head"><h2><span class="step-no">2</span>지원 대상 · 채용 기준 자동 검증</h2><span class="count-badge" id="sub-valid-badge"></span></div>
        <p class="hint">「${esc(SUB.basis)}」 Ⅰ·Ⅱ 기준 — 결원 사유·기간, 계약기간, 계속근로기간을 입력하면 <b>지원 대상 여부·공개채용 의무·2년 초과 제한</b>을 자동으로 검증합니다.</p>
        <div class="form-grid cols-4">
          ${subF('결원 사유', 'reason', { select: [['정원미배치', '정원 대비 미배치'], ['휴직', '휴직'], ['휴가', '휴가'], ['교육훈련', '교육훈련'], ['출장', '출장'], ['징계', '징계'], ['직위해제', '직위해제'], ['근무시간면제', '근무시간 면제제도 적용 공무원']] })}
          ${subF('근무시간 면제제도 구분', 'timeExempt', { select: [['none', '해당 없음'], ['full', '전부면제'], ['partial', '일부면제(연 1,000시간 이상)']], opt: true })}
          ${subF('결원 시작일', 'gapStart', { type: 'date', opt: true })}
          ${subF('결원 종료일', 'gapEnd', { type: 'date', opt: true })}
          ${subF('결원 일수 (비우면 시작·종료일로 자동)', 'gapDays', { type: 'number', attrs: ' min="0" step="1"', opt: true })}
          ${subF('기존 계속근로(개월, 같은 기관)', 'prevServiceMonths', { type: 'number', attrs: ' min="0" step="1"', opt: true })}
          ${subF('응시자 만 나이 (연령 확인)', 'applicantAge', { type: 'number', attrs: ' min="0" step="1"', opt: true })}
        </div>
        <div class="check-grid">
          ${subCheck('근무시간 면제제도에 따라 정원이 배정된 기관(학교)', 'exemptAllocated', '근무시간 면제제도에 따라 정원이 배정된 기관(학교)은 지원 대상에서 제외됩니다.')}
          ${subCheck('예외 — 휴직·파견 등으로 결원이 발생하여 해당 근로자 복귀 시까지 대행 (「기간제법」 제4조제1항제2호)', 'exceptReturn', '계속근로기간 2년 초과 제한의 예외.')}
          ${subCheck('예외 — 만 55세 이상 고령자와 근로계약 체결 (「기간제법」 제4조제1항제4호)', 'exceptSenior', '계속근로기간 2년 초과 제한의 예외.')}
        </div>
        <div id="sub-validation-wrap"></div>
      </div>

      <div class="card">
        <div class="card-head"><h2><span class="step-no">3</span>전형 배점 계산기 · 검증</h2><span class="count-badge" id="sub-score-badge"></span></div>
        <p class="hint">서류전형(1차) <b>50점</b>(자격 25 + 경력 25) + 면접전형(2차) <b>50점</b> = 100점. 면접은 <b>만점의 50% 미만(25점 미만) 과락</b>, 기본 배점 기준 ±5점 범위에서 조정 가능, <b>1차와 2차 점수차 10점 범위 초과 불가</b>.</p>
        <div class="form-grid cols-4">
          ${subF('자격 점수 (0~25, 25~21 최우수 · 20~16 우수 · 15~11 보통 · 10~0 미흡)', 'qualScore', { type: 'number', attrs: ' min="0" max="25" step="1"' })}
          ${subF('경력 인정 월수 (개월 → 급간 자동 배점)', 'careerMonths', { type: 'number', attrs: ' min="0" step="1"', ph: '예: 18' })}
          ${ivFields}
        </div>
        <div id="sub-score-result"></div>
      </div>

      <div class="card">
        <div class="card-head"><h2><span class="step-no">4</span>임금 · 수당 · 퇴직금 계산기 <small class="muted">(2026. 12. 기준 · 공정수당·적정임금 반영)</small></h2><span class="count-badge" id="sub-pay-mode-badge"></span></div>
        <p class="hint">계약기간 <b>1개월 미만</b>은 일용직 인건비 단가(일급제), <b>1개월 이상</b>은 교육공무직원 기본급 <b>2유형</b>(월급제)입니다. ${esc(SUB.fairRuleShort)} 적용 · 2027년 적정임금(최저임금 10,700원의 118%, 시급 12,626원 · 전일제 월 2,638,830원).</p>
        <div class="form-grid cols-4">
          ${subF('보수 방식', 'payMode', { select: [['auto', '자동 (계약기간 기준)'], ['monthly', '월급제 (1개월 이상)'], ['daily', '일급제 (1개월 미만)']] })}
        </div>
        <div id="sub-monthly-box">
          <h3>월급제 — 1개월 이상</h3>
          <div class="form-grid cols-4">
            ${subF('기본급 2유형 (원)', 'basePay', { type: 'number', attrs: ' min="0" step="1000"' })}
            ${subF('지방공무원 대체인력 경력 (년)', 'serviceYears', { type: 'number', attrs: ' min="0" max="30" step="1"', opt: true })}
            ${subF('명절휴가비 지급 횟수', 'holidayCount', { select: [['auto', '자동 (계약기간 기준)'], ['2', '2회 (설·추석 모두 재직)'], ['1', '1회'], ['0', '0회']] })}
          </div>
          <div class="form-grid cols-4">
            ${subF('부양가족(자녀 외) 수 (1인당 20,000원)', 'famDep', { type: 'number', attrs: ' min="0" step="1"', opt: true })}
            ${subF('자녀 — 첫째 (50,000원)', 'famChild1', { select: [['false', '해당 없음'], ['true', '해당']], opt: true })}
            ${subF('자녀 — 둘째 (80,000원)', 'famChild2', { select: [['false', '해당 없음'], ['true', '해당']], opt: true })}
            ${subF('자녀 — 셋째 이상 인원 (1인당 120,000원)', 'famChild3', { type: 'number', attrs: ' min="0" step="1"', opt: true })}
          </div>
          <div class="check-grid">
            ${subCheck('배우자 있음 (가족수당 월 40,000원)', 'famSpouse')}
          </div>
          <h3>연장 · 야간 · 휴일 · 연차미사용 (선택 입력)</h3>
          <div class="form-grid cols-4">
            ${subF('연장근로 (시간)', 'otHours', { type: 'number', attrs: ' min="0" step="0.5"', opt: true })}
            ${subF('야간근로 (시간)', 'nightHours', { type: 'number', attrs: ' min="0" step="0.5"', opt: true })}
            ${subF('휴일근로 — 8시간 이내 (시간)', 'holHours', { type: 'number', attrs: ' min="0" max="8" step="0.5"', opt: true })}
            ${subF('휴일근로 — 8시간 초과 (시간)', 'holOtHours', { type: 'number', attrs: ' min="0" step="0.5"', opt: true })}
            ${subF('연차 미사용 일수', 'unusedLeaveDays', { type: 'number', attrs: ' min="0" step="0.5"', opt: true })}
          </div>
          <p class="hint">${esc(P.base2Note)} ${esc(P.serviceNote)}</p>
        </div>
        <div id="sub-daily-box">
          <h3>일급제 — 1개월 미만</h3>
          <div class="form-grid cols-4">
            ${subF('일용직 인건비 단가 (1일, 원)', 'dailyWage', { type: 'number', attrs: ' min="0" step="1000"', ph: '예산편성기본지침 일용직인건비 단가' })}
            ${subF('근무 일수 (비우면 계약기간 평일로 자동)', 'dailyDays', { type: 'number', attrs: ' min="0" step="1"', opt: true })}
            ${subF('주휴수당 주 수 (비우면 자동)', 'dailyWeeks', { type: 'number', attrs: ' min="0" step="1"', opt: true })}
          </div>
          <div class="check-grid">
            ${subCheck('주휴수당 대상 — 지급 (주 15시간 이상, 1주 개근)', 'dailyWeekly', '적용 대상은 주휴수당을 지급합니다.')}
            ${subCheck('단기대체 운전원 (자격증 소지자 가산 — 시중노임 단가 적용 가능)', 'dailyDriver', '1개월 미만 단기대체 운전원에 한함.')}
          </div>
          <p class="hint">${esc(P.dailyNote)} ${esc(P.noAllowanceNote)}</p>
        </div>
        <div id="sub-pay-summary"></div>
      </div>

      <div class="card">
        <div class="card-head"><h2><span class="step-no">5</span>복무 · 기타유급휴가 자동 산출표</h2><span class="count-badge" id="sub-leave-badge"></span></div>
        <p class="hint">계약기간에 따른 기타유급휴가 차등 부여(Ⅱ.6 복무관리). 위 <b>계약 시작일·종료일</b>로 계약기간 구간을 자동 판정합니다.</p>
        <div id="sub-leave-box"></div>
      </div>

      <div class="card">
        <div class="card-head"><h2><span class="step-no">6</span>업무대행공무원 지정 · 해제 · 수당 계산기</h2><span class="count-badge" id="sub-agency-badge"></span></div>
        <p class="hint">「지방공무원 임용령」 제38조의16 — <b>월 20만원</b>, 같은 업무를 대행하는 공무원이 여러 명이면 대행 인원으로 나누어 지급(1인 지정 원칙, 여러 명이면 5인 이내). <b>결원발생에 따라 대체인력을 채용하는 경우 업무대행수당을 지급하지 않습니다.</b></p>
        <div class="form-grid cols-4">
          ${subF('대행 인원 (1~5인)', 'agPersons', { type: 'number', attrs: ' min="1" max="5" step="1"' })}
          ${subF('수당 지급 요건(사유)', 'agReason', { select: agReasonOpts, span: 2 })}
          ${subF('대행 시작일', 'agStart', { type: 'date' })}
          ${subF('대행 종료일', 'agEnd', { type: 'date' })}
          ${subF('피대행자 직급', 'agPPos', { opt: true, ph: '예: 교육행정8급' })}
          ${subF('피대행자 성명 (저장 안 함)', 'agPName', { opt: true, ph: '서명·문서용' })}
          ${subF('피대행 사유 (예: 육아휴직(첫째))', 'agPReason', { opt: true, span: 2, ph: '비우면 위 사유로 표시' })}
          ${subF('피대행자 대행업무 (한 줄에 하나씩)', 'agPDuty', { type: 'textarea', span: 4, rows: 2, opt: true, ph: '예: 보안, 재난, 안전\n기록물, 정보공시, 민원' })}
        </div>
        <div class="check-grid">
          ${subCheck('대체인력을 채용함 (채용 시 업무대행수당 미지급)', 'agSubHired', '결원발생에 따라 대체인력을 채용하는 경우 업무대행수당을 지급하지 않음.')}
        </div>
        <h3>대행자 <small class="muted">(대행 인원 수만큼 입력 · 성명은 저장하지 않음)</small></h3>
        <div id="sub-agents-wrap"></div>
        <div class="form-grid cols-4">
          ${subF('지정 해제 사유', 'agReleaseReason', { select: [['return', '복직'], ['expire', '대행기간 만료'], ['fill', '결원보충'], ['hire', '대체인력 채용'], ['etc', '업무대행 필요성 소멸']] })}
          ${subF('지정 해제일', 'agReleaseDate', { type: 'date' })}
        </div>
        <div id="sub-agency-result"></div>
      </div>

      <div class="card">
        <div class="card-head"><h2><span class="step-no">7</span>문서 생성 · 내려받기</h2></div>
        <p class="hint">[예시문1~5] 공고문·표준근로계약서(월급제/일급제 전환)·업무대행공무원 지정/해제/수당 지급 요청, [서식1~9·9-1] 응시원서·자기소개서·개인정보 동의서·가족채용제한 확인서·비위면직자 체크리스트·성범죄/아동학대 조회 동의서·장애인학대 조회 동의서·보안서약서·채용서류 반환청구서/반환안내. 주민등록번호 입력칸은 없으며 서명 시 자필 기재입니다.</p>
        <div class="sub-doc-tabs">
          <div class="sub-doc-row"><span class="sub-doc-lab">예시문</span><div class="seg seg-wrap">${docSeg}</div></div>
          <div class="sub-doc-row"><span class="sub-doc-lab">서식</span><div class="seg seg-wrap">${formSeg}</div></div>
        </div>
        <div class="doc-toolbar">
          <div class="btn-row">
            <button type="button" class="btn primary" id="sub-print">🖨 인쇄 / PDF 저장</button>
            <button type="button" class="btn" id="sub-dl-doc">Word (.doc)</button>
            <button type="button" class="btn" id="sub-dl-docx">워드 (.docx)</button>
            <button type="button" class="btn" id="sub-dl-hwpx">한글 (.hwpx)</button>
            <button type="button" class="btn accent" id="sub-copy-draft">📋 기안문·본문 복사</button>
          </div>
        </div>
        <div class="preview-frame"><div id="sub-doc-preview"></div></div>
        <h3>서식 일괄 출력</h3>
        <p class="hint">출력할 서식을 체크한 뒤 <b>A4 인쇄·PDF</b> 또는 <b>한글(.hwpx)·워드(.docx) ZIP</b>으로 내려받습니다.</p>
        <div class="nb-batch-outforms sub-form-outforms">${batchForms}</div>
        <div class="btn-row">
          <button type="button" class="btn primary" id="sub-batch-print">🖨 선택 서식 일괄 A4 인쇄 / PDF</button>
          <button type="button" class="btn accent" id="sub-batch-hwpx">📦 서식 한글(.hwpx) ZIP</button>
          <button type="button" class="btn" id="sub-batch-docx">📦 서식 워드(.docx) ZIP</button>
        </div>
      </div>

      <div class="card">
        <h2><span class="step-no">📖</span>대체인력 기준 요약 (2027. 1. 1. 시행)</h2>
        <div class="notes-grid">
          <div class="note-box"><b>지원 대상</b><ul class="small-ol"><li>기관(학교)별 일반직 지방공무원의 정원 대비 직무에 종사할 수 있는 인원이 배치되지 않은 경우</li><li>휴직·휴가·교육훈련·출장·징계·직위해제, 근무시간 면제제도(전부면제·일부면제 연 1,000시간 이상) 적용 공무원 등의 사유로 <b>2주 이상 연속</b> 결원(단, <b>조리·운전직렬은 1일 이상</b>)</li><li>근무시간 면제제도에 따라 정원이 배정된 기관(학교)은 제외</li><li>신분: 공무원이 아니며 결원에 따른 한시적 지원 인력(기간제근로자), 무기계약 전환 대상 아님</li></ul></div>
          <div class="note-box"><b>채용 원칙</b><ul class="small-ol"><li>공개경쟁채용이 원칙 — <b>3개월 이상 인력 채용은 반드시 공개 채용</b></li><li>3개월 이내 단기 결원 보충, 긴급한 사업 수행, 지역별 인력풀이 있는 경우 공고 생략 가능</li><li>동일 기관 내 <b>계속근로기간 2년 초과 불가</b> (예외: 휴직·파견 복귀 시까지 대행, 만 55세 이상 고령자)</li><li>보안 유출·회계 사고 방지를 위해 중요도가 높은 주요 업무·책임 업무는 부여하지 않도록 사무분장 조정</li></ul></div>
          <div class="note-box"><b>채용자격</b><ul class="small-ol"><li>만 18세 이상인 사람</li><li>「아동·청소년의 성보호에 관한 법률」 제56조 성범죄자 아님(해당기관)</li><li>「아동복지법」 제29조의3 아동학대 관련 범죄전력자 아님(해당기관)</li><li>「부패방지 및 권익위원회의 설치와 운영에 관한 법률」 제82조 비위면직자 아님</li><li>「장애인복지법」 제59조의3 취업 제한 대상자 여부 확인(특수학교(급)·특수교육지원센터)</li></ul></div>
          <div class="note-box"><b>근로계약 · 적용시기</b><ul class="small-ol"><li>근로형태: 상시(전일) 근무, 근로일·근로시간은 소속 기관(학교) 교직원과 동일하게 적용함을 원칙</li><li>계약종료일은 특별한 사정(6개월 미만 단기휴직 등)이 없는 경우 해당 직렬의 정기발령일 전까지</li><li>2027. 1. 1. 이후 공고 및 근로계약 시 본 기준 적용</li><li>2027. 1. 1. 이전 계약자도 인건비 지급 시 Ⅲ. 인건비 지급 기준 적용</li></ul></div>
          <div class="note-box"><b>임금 지급 기준</b><ul class="small-ol"><li>1개월 미만: 「교육비특별회계 예산편성기본지침」 일용직인건비 단가(주휴수당 적용 대상은 주휴수당 지급), 단기대체 운전원은 시중노임 단가 적용 가능</li><li>1개월 이상: 교육공무직원 임금지급기준의 <b>기본급 2유형</b> (처우개선 시 처우개선분 반영)</li><li>사회보험료 기관부담금 실소요액 · 임금 지급일 매월 말일(1개월 미만은 기관 별도 정함)</li></ul></div>
          <div class="note-box"><b>수당 (2026. 12월 현재)</b><ul class="small-ol"><li>가족수당: 배우자 월 40,000원 / 부양가족(자녀 외) 1인당 20,000원 / 자녀 첫째 50,000원·둘째 80,000원·셋째 이상 120,000원</li><li>근속수당: 1년당 41,000원, 상한 24년(지방공무원 대체인력 경력만 인정)</li><li>정액급식비 월 160,000원 · 명절휴가비 연 2,144,500원(1,072,250원×2회, 설·추석 재직자)</li><li>정기상여금(요건: 2027.1.1. 현재 근로계약 관계, 주 15시간 이상, 계약기간 1년 이상, 산정기간 근무) · 위험수당 월 70,000원(조리직렬)</li><li>연장·야간·휴일근로수당(통상임금 50% 가산, 휴일 8시간 초과 100% 가산) · 연차휴가미사용수당</li><li>계약기간 1개월 미만은 수당 미지급(근무시간 외 근로 수당은 지급)</li></ul></div>
          <div class="note-box"><b>퇴직금</b><ul class="small-ol"><li>지급대상: 계속근로 <b>1년 이상</b>이면서 <b>4주 평균 1주 소정근로시간 15시간 이상</b>인 일반직 지방공무원 대체인력(「근로자 퇴직급여 보장법」)</li><li>DB형: 계속근로 1년에 대한 평균임금(또는 통상임금) 30일분</li><li>DC형: 매년 지급받는 임금총액의 1/12 &lt;권장&gt;</li><li>연도별 적립액을 대체인력 인건비(퇴직금) 신청 후 적립, 퇴직확정 시 퇴직금 지급(퇴직 후 14일 이내)</li></ul></div>
          <div class="note-box"><b>업무대행공무원</b><ul class="small-ol"><li>육아휴직에 따른 결원: 전 기간</li><li>육아휴직 외 휴직: 6개월 미만</li><li>30일 이상 연속된 병가·휴가(유산휴가·사산휴가 한정): 6개월 미만</li><li>재난·재해대응을 위한 30일 이상 연속된 출장·파견: 6개월 미만</li><li>지급액 월 20만원 ÷ 대행 인원(5인 이내) · <b>대체인력 채용 시 미지급</b></li></ul></div>
          <div class="note-box"><b>복무 · 법정휴가</b><ul class="small-ol"><li>연차유급휴가(근로기준법 제60조), 생리휴가(월 1일, 무급, 여성), 출산전후휴가 90일(유급 60일), 배우자출산휴가 20일, 난임치료휴가(연 6일, 최초 4일 유급), 배우자 유산·사산휴가(5일, 최초 3일 유급), 가족돌봄휴가(무급)</li><li>공가(유급): 병역판정검사·소집·훈련, 투표, 건강진단·건강검진·결핵검진, 필수예방접종 등</li></ul></div>
        </div>
        <p class="hint">근거: 「${esc(SUB.basis)}」 · 「${esc(SUB.detailPayRule)}」 · 「강원특별자치도교육청 교육공무직 공정채용 지침」 준용 · 「지방공무원 임용령」 제38조의16 · 「강원특별자치도교육감 소속 지방공무원 복무 조례」 [별표3]. 서식·예시문은 기관(학교) 실정에 맞추어 활용하세요.</p>
      </div>`;
  }

  function subRenderAgents() {
    var s = S.substitute, wrap = el('sub-agents-wrap');
    if (!wrap) return;
    var n = Math.max(1, Math.min(5, Math.floor(num(s.agPersons) || 1)));
    while (s.agents.length < n) s.agents.push({ pos: '', name: '', start: '', end: '', duty: '' });
    var html = '<div class="table-scroll"><table class="grid-table sub-agents-table"><thead><tr><th>순번</th><th>직급</th><th>성명 (저장 안 함)</th><th>대행 시작일</th><th>대행 종료일</th><th>대행업무</th></tr></thead><tbody>';
    for (var i = 0; i < n; i++) {
      var a = s.agents[i] || {};
      html += '<tr><td class="num">' + (i + 1) + '</td>' +
        '<td><input type="text" data-subf="agents.' + i + '.pos" value="' + esc(a.pos || '') + '" placeholder="예: 교육행정7급"></td>' +
        '<td><input type="text" data-subf="agents.' + i + '.name" value="' + esc(a.name || '') + '" placeholder="○○○"></td>' +
        '<td><input type="date" data-subf="agents.' + i + '.start" value="' + esc(a.start || s.agStart || '') + '"></td>' +
        '<td><input type="date" data-subf="agents.' + i + '.end" value="' + esc(a.end || s.agEnd || '') + '"></td>' +
        '<td><input type="text" data-subf="agents.' + i + '.duty" value="' + esc(a.duty || '') + '" placeholder="대행업무"></td></tr>';
    }
    html += '</tbody></table></div>';
    wrap.innerHTML = html;
  }

  function subValidationList(c) {
    var s = S.substitute, R = D.SUBSTITUTE.rules;
    var out = [];
    function add(level, title, detail) { out.push({ level: level, title: title, detail: detail }); }

    if (!c.hasPeriod) add('err', '근로계약 기간 미입력', '계약 시작일·종료일을 입력하세요.');
    else if (c.openRecruitRequired) add('ok', '공개경쟁채용 필수 — 계약기간 약 ' + c.months + '개월(3개월 이상)', '3개월 이상 인력 채용의 경우 반드시 공개 채용해야 합니다(공고문·서류전형·면접전형).');
    else add('warn', '공개채용 생략 가능 — 계약기간 약 ' + c.months + '개월(3개월 미만)', '3개월 이내 단기 결원 보충, 긴급한 사업 수행 또는 지역별 인력풀이 있는 경우 공고를 생략할 수 있습니다. 공개경쟁채용이 원칙입니다.');

    if (c.noAllocate) add('ok', '지원 대상 — 정원 대비 미배치', '일반직 지방공무원의 정원 대비 직무에 종사할 수 있는 인원이 배치되지 않은 경우로 인건비 지원 대상입니다.');
    else if (c.exemptAllocated) add('err', '지원 대상 제외 — 근무시간 면제제도 정원 배정 기관', '근무시간 면제제도에 따라 정원이 배정된 기관(학교)은 제외됩니다.');
    else if (c.gapEnough) add('ok', '지원 대상 — ' + ((c.isCook || c.isDriver) ? '조리·운전직렬 1일 이상' : '2주 이상 연속') + ' 결원 (' + c.gapDays + '일)', '결원 사유: ' + c.reason + (s.timeExempt !== 'none' ? ' · 근무시간 면제 ' + (s.timeExempt === 'full' ? '전부면제' : '일부면제(연 1,000시간 이상)') : ''));
    else if (!c.gapDays) add('err', '결원 기간 미입력 — 지원 대상 판정 불가', '결원 시작일·종료일 또는 결원 일수를 입력하세요(2주 이상 연속, 조리·운전직렬은 1일 이상).');
    else add('warn', '지원 대상 아님 — 결원 ' + c.gapDays + '일(기준 ' + c.gapRequired + '일 미만)', ((c.isCook || c.isDriver) ? '조리·운전직렬은 1일 이상' : '2주(14일) 이상 연속') + ' 결원이어야 합니다.');

    if (!c.hasPeriod) add('info', '계속근로기간 2년 초과 여부', '계약기간을 입력하면 동일 기관 계속근로기간을 판정합니다.');
    else if (!c.serviceOver2y) add('ok', '계속근로기간 ' + c.totalServiceMonths + '개월 — 2년 이내', '동일 기관 내 계속근로기간은 2년을 초과할 수 없습니다(현재 약 ' + c.totalServiceMonths + '개월).');
    else if (c.exceptReturn) add('warn', '계속근로 ' + c.totalServiceMonths + '개월 — 2년 초과이나 예외 적용', '휴직·파견 등으로 결원이 발생하여 해당 근로자가 복귀할 때까지 업무를 대행하는 경우(「기간제법」 제4조제1항제2호)는 예외입니다.');
    else if (c.exceptSenior) add('warn', '계속근로 ' + c.totalServiceMonths + '개월 — 2년 초과이나 예외 적용', '만 55세 이상 고령자와 근로계약을 체결하는 경우(「기간제법」 제4조제1항제4호, 「고령자고용법」 제2조제1호)는 예외입니다.');
    else add('err', '계속근로기간 ' + c.totalServiceMonths + '개월 — 2년 초과 불가', '동일 기관 내 계속근로기간 2년 초과 불가. 예외(휴직·파견 복귀 시까지 대행 / 만 55세 이상)에 해당하면 ②의 예외를 체크하세요.');

    if (c.applicantAge != null) {
      if (c.applicantAge < R.ageMin) add('err', '응시 연령 만 ' + c.applicantAge + '세 — 만 18세 미만 응시 불가', '채용자격은 만 18세 이상인 사람입니다.');
      else if (c.applicantAge >= R.ageSenior) add('info', '응시 연령 만 ' + c.applicantAge + '세 — 만 55세 이상(고령자 예외 가능)', '만 55세 이상 고령자와 근로계약을 체결하는 경우 계속근로 2년 초과 제한 예외 대상이 됩니다.');
      else add('ok', '응시 연령 만 ' + c.applicantAge + '세 — 만 18세 이상', '채용자격(연령) 충족.');
    }

    /* 채용일정 순서 검증 — 공고 → 접수 → 서류발표 → 면접 → 최종합격 → 계약 → 근무 시작 */
    var schedPairs = [
      ['noticeDate', '공고일'], ['noticeStart', '공고 시작일'], ['applyStart', '원서접수 시작일'], ['applyEnd', '원서접수 마감일'],
      ['docPass', '서류심사 발표일'], ['interviewDate', '면접심사일'], ['finalPass', '최종합격자 발표일'],
      ['extraDocs', '추가 서류 제출일'], ['contractDate', '근로계약 체결일'], ['start', '근무 시작일']
    ];
    var schedFilled = schedPairs.filter(function (p) { return !!s[p[0]]; });
    var inversions = [];
    for (var si = 1; si < schedFilled.length; si++) {
      var prev = schedFilled[si - 1], cur = schedFilled[si];
      if (U.diffDays(s[prev[0]], s[cur[0]]) < 0) inversions.push(cur[1] + '(' + s[cur[0]] + ')이 ' + prev[1] + '(' + s[prev[0]] + ')보다 빠릅니다.');
    }
    if (inversions.length) add('warn', '채용 일정 순서 확인 필요 — 일정 역전', inversions.join(' '));
    else add('ok', '채용 일정 순서 정상', '공고 → 원서접수 → 서류발표 → 면접 → 최종발표 → 계약 → 근무 시작 순서가 맞습니다.');

    var c1 = c.isCook ? '조리직렬 — 위험수당 월 70,000원 대상 · 결원 기준 1일 이상 · 최종합격자 건강진단결과서(구 보건증) 제출' :
      c.isDriver ? '운전직렬 — 결원 기준 1일 이상 · 1개월 미만 단기대체 운전원은 시중노임 단가 적용 가능' :
      c.seriesLabel + ' — 결원 기준 2주(14일) 이상';
    add('info', '직렬: ' + c1, '만 18세 이상 · 성범죄·아동학대·비위면직자·장애인학대 취업제한 해당 여부 확인.');
    return out;
  }

  function renderSubValidation(c) {
    var wrap = el('sub-validation-wrap'), badge = el('sub-valid-badge');
    if (!wrap) return;
    var list = subValidationList(c);
    var cnt = { ok: 0, warn: 0, err: 0, info: 0 };
    list.forEach(function (o) { cnt[o.level]++; });
    if (badge) {
      badge.textContent = cnt.err ? '확인 필요 ' + cnt.err + '건' : cnt.warn ? '주의 ' + cnt.warn + '건' : '통과';
      badge.style.background = cnt.err ? '#fdecea' : cnt.warn ? '#fff3d1' : '#e9f6ee';
      badge.style.color = cnt.err ? '#b3261e' : cnt.warn ? '#8f5c00' : '#1b7a3d';
    }
    var icons = { ok: '✓', warn: '!', err: '✕', info: 'i' };
    wrap.innerHTML = '<div class="validation-head"><b>지원 대상 · 채용 기준 자동 검증</b><span class="v-summary ' + (cnt.err ? 'err' : cnt.warn ? 'warn' : 'ok') + '">통과 ' + cnt.ok + ' · 주의 ' + cnt.warn + (cnt.err ? ' · 확인 필요 ' + cnt.err : '') + '</span></div>' +
      '<div class="validation-list">' + list.map(function (o) {
        return '<div class="v-item ' + o.level + '"><span class="v-ico">' + icons[o.level] + '</span><div><b>' + esc(o.title) + '</b><small>' + esc(o.detail) + '</small></div></div>';
      }).join('') + '</div>';
  }

  function renderSubScore(c) {
    var box = el('sub-score-result'), badge = el('sub-score-badge');
    if (!box) return;
    var SUB = D.SUBSTITUTE;
    var ivRows = SUB.interviewItems.map(function (it) {
      return ['　· ' + it.label, commaJs(c.interview[it.id]) + ' / ' + it.max];
    });
    var html = '<div class="summary-cards">' +
      '<div class="sum-card pay"><span>서류전형(1차) — 50점</span><strong id="sub-score-doc">' + commaJs(c.docTotal) + '점</strong><small>자격 ' + commaJs(c.qualScore) + '/25' + (c.qualGrade ? ' (' + esc(c.qualGrade.label) + ' ' + esc(c.qualGrade.range) + ')' : '') + ' + 경력 ' + commaJs(c.careerPts) + '/25 (' + esc(c.careerLabel) + ')</small></div>' +
      '<div class="sum-card ' + (c.interviewPass ? 'net' : 'deduct') + '"><span>면접전형(2차) — 50점</span><strong id="sub-score-interview">' + commaJs(c.interviewTotal) + '점</strong><small>' + (c.interviewPass ? '합격기준(25점) 이상 — 과락 아님' : '합격기준 25점(만점의 50%) 미만 — 과락 불합격') + '</small></div>' +
      '<div class="sum-card pay"><span>서류 + 면접 합계 — 100점</span><strong id="sub-score-total">' + commaJs(c.totalScore) + '점</strong><small id="sub-score-status">' + (c.interviewPass ? '최종 합격자: 합산 고득점자 순(동점 시 면접 → 경력 → 자격)' : '면접 과락으로 불합격') + ' · 1·2차 점수차 ' + commaJs(c.scoreDiff) + '점(허용 10점)</small></div>' +
      '</div>';
    if (!c.interviewPass) html += '<div class="banner err" id="sub-score-fail"><b>면접 과락:</b> 면접전형 ' + commaJs(c.interviewTotal) + '점은 만점(50점)의 50%인 25점 미만으로, 과락 불합격 처리 대상입니다.</div>';
    else html += '<div class="banner ok"><b>면접 합격기준 충족:</b> 면접전형 ' + commaJs(c.interviewTotal) + '점(합격기준 25점 이상).</div>';
    if (!c.scoreDiffOk) html += '<div class="banner warn" id="sub-score-gapwarn"><b>1·2차 점수차 ' + commaJs(c.scoreDiff) + '점 — 10점 범위 초과:</b> 1차(서류 ' + commaJs(c.docTotal) + '점)와 2차(면접 ' + commaJs(c.interviewTotal) + '점)의 점수차는 10점의 범위를 넘을 수 없습니다.</div>';
    else html += '<div class="banner info" id="sub-score-gapok"><b>1·2차 점수차 ' + commaJs(c.scoreDiff) + '점 — 허용 범위(10점 이내) 충족.</b> 기본 배점 기준 ±5점 범위 안에서 전형요소 점수를 가감·조정할 수 있습니다.</div>';
    if (c.interviewOver) html += '<div class="banner warn"><b>면접 점수 범위 확인:</b> 면접 평가 항목은 각 0~10점 범위에서 입력하세요. 범위를 벗어난 값은 잘라서 계산했습니다.</div>';
    html += '<details class="salary-details"><summary>📋 전형요소별 배점표 · 경력 급간표 · 면접 평가 항목 보기</summary>' +
      '<div class="table-scroll"><table class="grid-table"><thead><tr><th>단계</th><th>전형요소</th><th class="num">배점</th><th>점수부여 방법</th></tr></thead><tbody>' +
      '<tr><td>서류전형(1차)</td><td>자격</td><td class="num">25점</td><td>대체직종 관련성을 고려하여 점수 부여(25~21 최우수 · 20~16 우수 · 15~11 보통 · 10~0 미흡, 중간점수 부여 가능)</td></tr>' +
      '<tr><td>서류전형(1차)</td><td>경력</td><td class="num">25점</td><td>대체인력경력 및 유사직종 근무경력에 따른 차등 점수 부여</td></tr>' +
      '<tr><td>면접전형(2차)</td><td>면접</td><td class="num">50점</td><td>업무전문성(10) · 인성태도(10) · 발전가능성(10) · 의사발표력(10) · △△능력(10) — 최고 10점~최저 0점, 만점의 50% 미만 과락</td></tr>' +
      '<tr class="sum-row"><td>합계</td><td></td><td class="num">100점</td><td>기본 배점 기준 5점의 범위 안에서 전형요소 점수 가감·조정 가능 · 1차와 2차 점수차 10점 범위 초과 불가</td></tr>' +
      '</tbody></table></div>' +
      '<div class="table-scroll"><table class="grid-table"><thead><tr><th>경력 인정 기간</th><th class="num">급간 배점</th></tr></thead><tbody>' +
      SUB.careerTable.map(function (r) { return '<tr><td>' + esc(r.label) + '</td><td class="num">' + r.pts + '점</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<div class="table-scroll"><table class="grid-table"><tbody>' + ivRows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="num">' + esc(r[1]) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '</details>';
    box.innerHTML = html;
    if (badge) {
      badge.textContent = !c.interviewPass ? '면접 과락' : c.scoreDiffOk ? '총 ' + commaJs(c.totalScore) + '점' : '점수차 확인';
      badge.style.background = !c.interviewPass || !c.scoreDiffOk ? '#fff3d1' : '#e9f6ee';
      badge.style.color = !c.interviewPass || !c.scoreDiffOk ? '#8f5c00' : '#1b7a3d';
    }
  }

  function renderSubPay(c) {
    var s = S.substitute, P = c.sub.pay, SUB = c.sub;
    var mBox = el('sub-monthly-box'), dBox = el('sub-daily-box'), box = el('sub-pay-summary'), badge = el('sub-pay-mode-badge');
    if (mBox) mBox.classList.toggle('hidden', c.payMode !== 'monthly');
    if (dBox) dBox.classList.toggle('hidden', c.payMode !== 'daily');
    if (badge) badge.textContent = c.payMode === 'daily' ? '일급제' : '월급제 · ' + c.months + (c.monthsRemainder ? '개월 ' + c.monthsRemainder + '일' : '개월');
    if (!box) return;
    var html = '';
    if (c.payMode === 'daily') {
      var d = c.daily;
      html += '<div class="summary-cards">' +
        '<div class="sum-card pay"><span>일당 × 근무일수</span><strong id="sub-pay-total">' + commaJs(d.base) + '원</strong><small>' + commaJs(d.wage) + '원 × ' + commaJs(d.days) + '일' + (s.dailyDays === '' || s.dailyDays == null ? ' (계약기간 평일 자동 계산)' : '') + '</small></div>' +
        '<div class="sum-card deduct"><span>주휴수당 합계</span><strong id="sub-daily-weekly">' + commaJs(d.weeklyTotal) + '원</strong><small>' + (d.weeklyOn ? '주 ' + commaJs(d.weeklyPerWeek) + '원 × ' + commaJs(d.weeks) + '주 (주 ' + c.weeklyHours + '시간, 시급 약 ' + commaJs(d.hourly) + '원)' : (d.weeklyEligibleByHours ? '주휴수당 미대상(꺼짐)' : '주 15시간 미만 — 주휴수당 대상 아님')) + '</small></div>' +
        '<div class="sum-card net"><span>합계 (일급 + 주휴수당)</span><strong id="sub-daily-total">' + commaJs(d.total) + '원</strong><small>1개월 미만 — 가족수당·근속수당·정액급식비 등 수당 미지급(근무시간 외 근로 수당 제외)</small></div>' +
        '</div>';
      html += '<div class="banner info"><b>일급제 안내:</b> ' + esc(P.dailyNote) + ' ' + esc(P.noAllowanceNote) + '</div>';
      if (d.driver) html += '<div class="banner warn"><b>단기대체 운전원:</b> 1개월 미만 계약 시 자격증 소지자 가산 시중노임 단가를 적용할 수 있습니다 — 예산편성기본지침·시중노임 단가를 확인하세요.</div>';
      html += '<div class="banner info"><b>2027년 적정임금:</b> 시급 ' + commaJs(P.adequateHourly2027) + '원(최저임금 10,700원 × 118%) — 위 단가가 2027년 적정임금보다 미달하는 경우 추가 보전액을 적용받습니다(표준근로계약서 문구 자동 포함).</div>';
      html += '<div class="banner info"><b>공정수당:</b> 기타 복리후생적 금품인 2027년 공정수당 등은 요건 충족 시 적용받는다 — 「' + esc(SUB.detailPayRule) + '」에 따라 수당(임금) 산출·인건비 신청·지급.</div>';
    } else {
      var mo = c.monthly;
      var third = c.allowanceEligible ? ('공정수당 예상 ' + commaJs(c.allowanceAmount) + '원') : (c.retire.eligible ? ('퇴직금(DB) 연 ' + commaJs(c.retire.dbPerYear) + '원') : '퇴직금 대상 아님');
      html += '<div class="summary-cards">' +
        '<div class="sum-card pay"><span>월 임금 합계 (기본급 + 수당)</span><strong id="sub-pay-total">' + commaJs(mo.monthlyTotal) + '원</strong><small>기본급 ' + commaJs(mo.base) + ' + 근속 ' + commaJs(mo.servicePay) + ' + 급식 ' + commaJs(mo.meal) + (mo.risk ? ' + 위험 ' + commaJs(mo.risk) : '') + ' + 가족 ' + commaJs(mo.family) + '</small></div>' +
        '<div class="sum-card deduct"><span>2027년 적정임금 보전액 (최저임금 해당 항목)</span><strong id="sub-adequate-gap">' + commaJs(mo.adequateGap) + '원</strong><small>적정임금 월 ' + commaJs(mo.adequate) + '원 vs 기본급+근속수당+정액급식비 ' + commaJs(mo.adequateBase) + '원' + (mo.adequateGap > 0 ? ' → 추가 보전액 적용' : ' → 적정임금 이상') + '</small></div>' +
        '<div class="sum-card ' + (c.allowanceEligible ? 'net' : 'pay') + '"><span>' + (c.allowanceEligible ? '공정수당 예상 (1년 미만)' : '퇴직금 / 공정수당') + '</span><strong id="sub-allowance">' + (c.allowanceEligible ? commaJs(c.allowanceAmount) + '원' : (c.retire.eligible ? commaJs(c.retire.dbPerYear) + '원/년' : '-')) + '</strong><small>' + esc(third) + '</small></div>' +
        '</div>';

      /* 적정임금 */
      if (mo.adequateGap > 0) html += '<div class="banner warn" id="sub-adequate-banner"><b>2027년 적정임금 미달 — 추가 보전액 ' + commaJs(mo.adequateGap) + '원:</b> 2027년 적정임금은 최저임금 10,700원 × 118% = 시급 ' + commaJs(P.adequateHourly2027) + '원, 전일제 월 ' + commaJs(mo.adequate) + '원입니다. 최저임금 해당 항목(기본급+근속수당+정액급식비) ' + commaJs(mo.adequateBase) + '원이 미달하므로 추가 보전액 ' + commaJs(mo.adequateGap) + '원을 적용합니다(보전액은 통상임금). 근로계약서·공고문에 해당 문구가 자동 포함됩니다.</div>';
      else html += '<div class="banner ok" id="sub-adequate-banner"><b>2027년 적정임금 이상:</b> 최저임금 해당 항목(기본급+근속수당+정액급식비) ' + commaJs(mo.adequateBase) + '원 ≥ 2027년 적정임금 월 ' + commaJs(mo.adequate) + '원 — 추가 보전액 없음(공고문·계약서에 「요건 충족 시」 문구 포함).</div>';

      /* 공정수당 */
      if (c.allowanceEligible) html += '<div class="banner info" id="sub-allowance-banner"><b>2027년 공정수당(요건 충족 시):</b> ' + esc(c.allowanceBracket) + ' — ' + esc(c.allowanceCalc) + '. 「' + esc(SUB.detailPayRule) + '」에 따라 수당(임금) 산출·인건비 신청·지급. 공정수당은 계약 만료 시 일시 지급(임금 아님 · 소득세법상 퇴직소득).</div>';
      else html += '<div class="banner info" id="sub-allowance-banner"><b>2027년 공정수당:</b> ' + esc(c.allowanceReason) + '</div>';

      /* 퇴직금 — 계속근로 1년 이상 + 4주 평균 1주 소정근로시간 15시간 이상 */
      if (c.retire.eligible) html += '<div class="banner ok" id="sub-retire-banner"><b>퇴직금 대상 (계속근로 ' + c.retire.years + '년 이상 · 4주 평균 주 ' + c.retire.weeklyHours + '시간, 15시간 이상):</b> DB형 — 계속근로 1년에 평균임금(또는 통상임금) 30일분 ≈ <b>' + commaJs(c.retire.dbPerYear) + '원/년</b>(총 약 ' + commaJs(c.retire.dbTotal) + '원) · DC형 — 연 임금총액의 1/12 권장 ≈ <b>' + commaJs(c.retire.dcPerYear) + '원/년</b>. 연도별 적립액을 대체인력 인건비(퇴직금) 신청 후 적립, 퇴직확정 시 퇴직금 지급(퇴직 후 14일 이내).</div>';
      else {
        var rReason = !c.retire.hoursOk ? ('4주 평균 1주 소정근로시간이 ' + c.retire.weeklyHours + '시간으로 15시간 미만입니다') : ('계속근로 ' + c.totalServiceMonths + '개월로 1년 미만입니다');
        html += '<div class="banner info" id="sub-retire-banner"><b>퇴직금:</b> 지급대상은 계속근로 1년 이상 <b>그리고</b> 4주 평균 1주 소정근로시간 15시간 이상을 모두 충족하여야 합니다 — ' + esc(rReason) + '. DB형 30일분 / DC형 연 임금총액 1/12 권장.</div>';
      }

      /* 산출 내역 표 */
      html += '<details class="salary-details" open><summary>📋 월 임금 산출 내역 (2026. 12월 현재 기준)</summary><div class="table-scroll"><table class="grid-table" id="sub-pay-table"><thead><tr><th>항목</th><th>산정 기준</th><th class="num">금액</th></tr></thead><tbody>' +
        '<tr><td>기본급 (2유형)</td><td>교육공무직원 임금지급기준 기본급 2유형</td><td class="num">' + commaJs(mo.base) + '원</td></tr>' +
        '<tr><td>근속수당</td><td>1년당 41,000원 × ' + Math.floor(mo.serviceYears) + '년(상한 24년, 지방공무원 대체인력 경력만 인정)</td><td class="num">' + commaJs(mo.servicePay) + '원</td></tr>' +
        '<tr><td>정액급식비</td><td>월 160,000원</td><td class="num">' + commaJs(mo.meal) + '원</td></tr>' +
        '<tr><td>위험수당</td><td>' + (c.isCook ? '조리직렬 — 월 70,000원' : '조리직렬 아님 — 해당 없음') + '</td><td class="num">' + commaJs(mo.risk) + '원</td></tr>' +
        '<tr><td>가족수당</td><td>배우자 ' + commaJs(mo.spouse) + ' + 부양가족(자녀 외) ' + commaJs(mo.dep) + ' + 자녀 ' + commaJs(mo.ch1 + mo.ch2 + mo.ch3) + '</td><td class="num">' + commaJs(mo.family) + '원</td></tr>' +
        '<tr class="sum-row"><td colspan="2">월 임금 합계 (가족수당 포함)</td><td class="num">' + commaJs(mo.monthlyTotal) + '원</td></tr>' +
        (mo.extrasTotal > 0 ? '<tr><td>연장·야간·휴일·연차미사용</td><td>통상시급 <b>' + commaJs(mo.hourlyOrdinary) + '원</b>(적정임금 반영 시급 — 12,626원과 실제 통상시급 ' + commaJs(mo.hourlyOrdinaryBase) + '원 중 큰 값, 적정임금 보전액 ' + commaJs(mo.adequateGap) + '원 반영) · 연장 ' + commaJs(mo.otPay) + ' + 야간 ' + commaJs(mo.nightPay) + ' + 휴일 ' + commaJs(mo.holPay) + ' + 연차미사용 ' + commaJs(mo.unusedPay) + '</td><td class="num">' + commaJs(mo.extrasTotal) + '원</td></tr>' : '') +
        '<tr><td>명절휴가비 (연 단위)</td><td>' + mo.holidayCount + '회 × 1,072,250원(연 2,144,500원) — 설·추석 지급기준일 현재 재직자' + (s.holidayCount === 'auto' ? ' · 계약기간 기준 자동 추정' : '') + '</td><td class="num">' + commaJs(mo.holidayBonus) + '원</td></tr>' +
        '<tr><td>정기상여금</td><td>요건 충족 시 지급 — ' + esc(P.annualBonusNote) + '</td><td class="num">요건 안내</td></tr>' +
        '</tbody></table></div></details>';
      html += '<div class="banner info"><b>기타 수당 기준:</b> ' + esc(P.holidayNote) + ' ' + esc(P.overtimeNote) + ' ' + esc(P.payDayNote) + ' ' + esc(P.taxNote) + '</div>';
      html += '<p class="hint">「' + esc(SUB.detailPayRule) + '」에 따라 수당(임금)을 산출·인건비 신청·지급합니다(세부 지급 요령 개정 시 개정된 기준을 따름). 대체인력 인건비 신청방법은 예산과 대체인력 인건비 신청 안내 공문에 따릅니다.</p>';
    }
    box.innerHTML = html;
  }

  function renderSubLeave(c) {
    var box = el('sub-leave-box'), badge = el('sub-leave-badge');
    if (!box) return;
    var SUB = c.sub;
    var cellVal = function (v) {
      if (v === '월할') return '연 60일 월할\n(약 ' + c.sickProrated + '일)';
      if (v === '조례') return '복무조례 [별표3]';
      return v;
    };
    var head = '<tr><th>구분</th>' + SUB.leave.cols.map(function (col, i) {
      return '<th class="' + (i === c.bucket ? 'sub-active' : '') + '">' + esc(col) + '</th>';
    }).join('') + '</tr>';
    var body = SUB.leave.rows.map(function (row) {
      return '<tr><th>' + esc(row.label) + '</th>' + SUB.leave.cols.map(function (col, i) {
        return '<td class="' + (i === c.bucket ? 'sub-active' : '') + '">' + esc(cellVal(row.values[i])) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    var cur = c.hasPeriod ? ('현재 계약기간: <b>약 ' + c.months + '개월</b> (' + SUB.leave.cols[c.bucket] + ' 구간) — 병가 ' + (c.bucket === 0 ? '미부여' : '연 60일 월할 약 ' + c.sickProrated + '일') + ', 입영동행휴가 ' + (c.bucket === 0 ? '미부여' : '1일') + ', 학습휴가 ' + ['미부여', '1일', '2일', '3일', '4일', '5일'][c.bucket] + ', 자녀돌봄휴가 ' + ['미부여', '1일', '1일', '2일', '2일', '2일'][c.bucket] + ', 경조사휴가 ' + (c.bucket === 0 ? '미부여' : '복무조례 [별표3]') + '.') : '계약 시작일·종료일을 입력하면 해당 구간을 표시합니다.';
    box.innerHTML = '<div class="banner info" id="sub-leave-current">' + cur + '</div>' +
      '<div class="table-scroll"><table class="grid-table sub-leave-table" id="sub-leave-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      '<p class="hint">※ ' + SUB.leave.notes.map(esc).join(' ※ ') + '</p>';
    if (badge) badge.textContent = c.hasPeriod ? SUB.leave.cols[c.bucket] : '기간 미입력';
  }

  function renderSubAgency(c) {
    var box = el('sub-agency-result'), badge = el('sub-agency-badge');
    if (!box) return;
    var A = c.agency, s = S.substitute;
    var html = '';
    if (A.subHired) {
      html += '<div class="banner err" id="sub-agency-warn"><b>⚠ 대체인력 채용 시 업무대행수당 미지급</b> — 결원발생에 따라 대체인력을 채용하는 경우 업무대행수당을 지급하지 않습니다. 업무대행공무원 지정만 하고 수당은 지급하지 않습니다.</div>';
    }
    html += '<div class="summary-cards">' +
      '<div class="sum-card ' + (A.eligible ? 'pay' : 'deduct') + '"><span>1인당 월 업무대행수당</span><strong id="sub-agency-per">' + commaJs(A.perPerson) + '원</strong><small>' + (A.subHired ? '대체인력 채용 — 미지급(0원)' : '월 ' + commaJs(A.monthly) + '원 ÷ ' + A.persons + '인') + '</small></div>' +
      '<div class="sum-card ' + (A.eligible ? 'net' : 'deduct') + '"><span>지급 요건 판정</span><strong id="sub-agency-eligible">' + (A.eligible ? '지급 대상' : '지급 대상 아님') + '</strong><small>' + esc(A.reason.label + ' — ' + A.reason.period) + (A.days ? ' · 대행 ' + A.days + '일(약 ' + A.months + '개월)' : '') + '</small></div>' +
      '<div class="sum-card pay"><span>대행 인원</span><strong id="sub-agency-persons">' + A.persons + '명</strong><small>1인 지정이 원칙, 여러 명이면 5인 이내 ' + (A.personsRaw > 5 ? '(입력 ' + A.personsRaw + '명 — 5인 초과)' : '') + ' · 월 합계 ' + commaJs(A.eligible ? A.perPerson * A.persons : 0) + '원</small></div>' +
      '</div>';
    if (A.problems.length) html += A.problems.map(function (p) { return '<div class="banner warn"><b>확인 필요:</b> ' + esc(p) + '</div>'; }).join('');
    if (A.bad) html += '<div class="banner err"><b>대행 기간 오류:</b> 대행 종료일이 시작일보다 빠릅니다.</div>';
    html += '<p class="hint">' + esc(D.SUBSTITUTE.agency.note) + ' 지정 시 피대행자·대행기간·대행 업무를 명시합니다. 다음 사유로 업무대행의 필요성이 없어진 경우 그 사유가 발생한 날부터 지정을 해제합니다: 업무대행기간 만료, 휴가·휴직자의 복귀(복직), 결원보충, 대체인력 채용 등.</p>';
    var agents = c.agency && s.agents ? s.agents.slice(0, A.persons) : [];
    box.innerHTML = html;
    if (badge) {
      badge.textContent = A.subHired ? '대체인력 채용 — 수당 미지급' : A.eligible ? '1인당 ' + commaJs(A.perPerson) + '원' : '지급 대상 아님';
      badge.style.background = A.subHired ? '#fdecea' : A.eligible ? '#e9f6ee' : '#fff3d1';
      badge.style.color = A.subHired ? '#b3261e' : A.eligible ? '#1b7a3d' : '#8f5c00';
    }
  }

  function subModelFor(view) {
    var s = S.substitute;
    if (view === 'notice') return DOC.buildSubNotice(s);
    if (view === 'contract') return DOC.buildSubContract(s);
    if (view === 'appoint') return DOC.buildSubAppoint(s);
    if (view === 'release') return DOC.buildSubRelease(s);
    if (view === 'payreq') return DOC.buildSubPayReq(s);
    return DOC.buildSubForm(view, s);
  }

  function renderSubPreview(c) {
    var s = S.substitute;
    var box = el('sub-doc-preview');
    if (!box) return;
    lastSubModels = {};
    var view = s.docView || 'notice';
    lastSubModels[view] = subModelFor(view);
    box.innerHTML = DOC.modelToSheetHtml(lastSubModels[view]);
    qsa('#tab-substitute [data-sub-doc-view]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-sub-doc-view') === view);
    });
  }

  function renderSubstitute() {
    if (!S.substitute) return;
    var c = DOC.substituteCalc(S.substitute);
    lastSubCalc = c;
    var periodNote = el('sub-period-note');
    if (periodNote) {
      if (!c.hasPeriod) periodNote.innerHTML = '<div class="banner err"><b>계약기간을 입력하세요.</b> 계약 시작일·종료일을 입력하면 1개월 미만(일급제)/1개월 이상(월급제)과 휴가 구간이 자동 판정됩니다.</div>';
      else {
        var lvl = c.months >= 3 ? 'ok' : 'warn';
        periodNote.innerHTML = '<div class="banner ' + lvl + '" id="sub-period-banner"><b>계약기간 약 ' + c.months + '개월(' + c.totalDays + '일)</b> — ' + (c.payMode === 'daily' ? '1개월 미만 <b>일급제</b>' : '1개월 이상 <b>월급제</b>(기본급 2유형)') + ' · 휴가 구간 <b>' + c.sub.leave.colsShort[c.bucket] + '</b> · 주 ' + c.workDaysPerWeek + '일 ' + c.weeklyHours + '시간 · ' + (c.openRecruitRequired ? '3개월 이상 → <b>공개경쟁채용 필수</b>' : '3개월 미만 → 공개채용 생략 가능(원칙은 공개채용)') + '</div>';
      }
    }
    renderSubValidation(c);
    renderSubScore(c);
    renderSubPay(c);
    renderSubLeave(c);
    renderSubAgency(c);
    renderSubPreview(c);
  }

  function substituteFieldChange(field, val, isInput) {
    var s = S.substitute;
    if (field.indexOf('agents.') === 0) {
      var p = field.split('.');
      var idx = parseInt(p[1], 10);
      while (s.agents.length <= idx) s.agents.push({ pos: '', name: '', start: '', end: '', duty: '' });
      s.agents[idx][p[2]] = val;
      return;
    }
    if (field.indexOf('interview.') === 0) {
      var id = field.split('.')[1];
      if (!s.interview) s.interview = {};
      s.interview[id] = val === '' ? '' : Number(val);
      renderSubstitute();
      return;
    }
    if (['count', 'docPassRatio', 'gapDays', 'prevServiceMonths', 'applicantAge', 'qualScore', 'careerMonths', 'dailyWage', 'dailyDays', 'dailyWeeks', 'basePay', 'serviceYears', 'famDep', 'famChild3', 'otHours', 'nightHours', 'holHours', 'holOtHours', 'unusedLeaveDays', 'agPersons'].indexOf(field) >= 0) {
      s[field] = (val === '' || val == null) ? '' : Number(val);
    } else {
      s[field] = val;
    }
    if (SUB_TO_SCHOOL[field]) setSchoolField(SUB_TO_SCHOOL[field], val, 'substitute');
    if (field === 'famChild1' || field === 'famChild2') s[field] = (val === true || val === 'true');
    if (field === 'agPersons') {
      var n = Math.max(1, Math.min(5, Math.floor(Number(val) || 1)));
      while (s.agents.length < n) s.agents.push({ pos: '', name: '', start: s.agStart, end: s.agEnd, duty: '' });
      subRenderAgents();
    }
    if (field === 'agStart' || field === 'agEnd') {
      /* 대행자 기간을 비워 둔 행은 대행 시작/종료일을 따라가게 한다 */
      subRenderAgents();
    }
    renderSubstitute();
  }

  function bindSubstituteEvents() {
    var panel = el('tab-substitute');
    if (!panel) return;
    function handle(tg) {
      var f = tg.getAttribute && tg.getAttribute('data-subf');
      if (!f) return false;
      substituteFieldChange(f, readInput(tg));
      return true;
    }
    panel.addEventListener('change', function (ev) {
      var tg = ev.target;
      if (!tg || !tg.getAttribute) return;
      if (tg.hasAttribute('data-sub-form')) {
        var k = tg.getAttribute('data-sub-form');
        if (!S.substitute.formSel) S.substitute.formSel = {};
        S.substitute.formSel[k] = !!tg.checked;
        return;
      }
      if (tg.tagName === 'INPUT' && (tg.type === 'text' || tg.type === 'number')) return;
      if (tg.tagName === 'TEXTAREA') return;
      handle(tg);
    });
    panel.addEventListener('input', function (ev) {
      var tg = ev.target;
      if (!tg || !tg.getAttribute) return;
      if (tg.tagName === 'SELECT' || tg.type === 'checkbox' || tg.type === 'date' || tg.type === 'time') return;
      handle(tg);
    });
    panel.addEventListener('click', function (ev) {
      var tg = ev.target.closest ? ev.target.closest('button') : null;
      if (!tg) return;
      var s = S.substitute;
      if (tg.hasAttribute('data-sub-doc-view')) {
        s.docView = tg.getAttribute('data-sub-doc-view');
        renderSubPreview(lastSubCalc);
        return;
      }
      switch (tg.id) {
        case 'sub-print': {
          var model = subModelFor(s.docView || 'notice');
          lastSubModels[s.docView || 'notice'] = model;
          printRootHtml(DOC.modelToSheetHtml(model));
          break;
        }
        case 'sub-dl-doc': dlSubstitute('doc'); break;
        case 'sub-dl-docx': dlSubstitute('docx'); break;
        case 'sub-dl-hwpx': dlSubstitute('hwpx'); break;
        case 'sub-copy-draft': subCopyText(); break;
        case 'sub-batch-print': subBatchPrint(); break;
        case 'sub-batch-hwpx': subBatchZip('hwpx'); break;
        case 'sub-batch-docx': subBatchZip('docx'); break;
        default: break;
      }
    });
  }

  function subFileBase() {
    var s = S.substitute;
    var names = { notice: '지방공무원대체인력_채용공고문', contract: '지방공무원대체인력_표준근로계약서', appoint: '업무대행공무원_지정', release: '업무대행공무원_지정해제', payreq: '업무대행공무원_수당지급요청' };
    if (names[s.docView]) return names[s.docView];
    var label = s.docView;
    D.SUBSTITUTE.forms.forEach(function (f) { if (f.key === s.docView) label = f.label.replace(/\s+/g, '_'); });
    return '대체인력_' + label;
  }
  function subCurrentModel() {
    var s = S.substitute;
    var view = s.docView || 'notice';
    if (!lastSubModels[view]) lastSubModels[view] = subModelFor(view);
    return lastSubModels[view];
  }
  function dlSubstitute(kind) {
    var model = subCurrentModel();
    var base = subFileBase();
    try {
      if (kind === 'doc') { downloadText(base + '.doc', DOC.modelToDocFile(model, base), 'application/msword'); toast('Word(.doc) 파일을 내려받았습니다.'); }
      else if (kind === 'docx') { downloadU8(base + '.docx', DOC.modelToDocxU8(model), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); toast('워드(.docx) 파일을 내려받았습니다.'); }
      else if (kind === 'hwpx') { downloadU8(base + '.hwpx', DOC.modelToHwpxU8(model), 'application/hwp+zip'); toast('한글(.hwpx) 파일을 내려받았습니다.'); }
    } catch (e) {
      console.error(e);
      toast('파일 생성 중 문제가 생겼습니다: ' + e.message, 'err');
    }
  }
  function subCopyText() {
    var model = subCurrentModel();
    var text = DOC.modelToPlainText(model);
    copyText(text).then(function (ok) {
      toast(ok ? '문서 본문을 복사했습니다. 기안문·공고문에 붙여 넣으세요.' : '복사에 실패했습니다. 미리보기에서 직접 선택해 복사하세요.', ok ? '' : 'err');
    });
  }
  function subSelectedForms() {
    var s = S.substitute, out = [];
    D.SUBSTITUTE.forms.forEach(function (f) { if (s.formSel && s.formSel[f.key]) out.push(f); });
    return out;
  }
  function subBatchPrint() {
    var s = S.substitute, forms = subSelectedForms();
    if (!forms.length) { toast('인쇄할 서식을 하나 이상 선택하세요.', 'err'); return; }
    var html = forms.map(function (f) {
      return '<div class="doc-sheet nb-batch-sheet" data-sub-sheet="' + f.key + '">' + DOC.modelToHtmlInner(DOC.buildSubForm(f.key, s)) + '</div>';
    }).join('\n');
    printRootHtml(html);
  }
  function subBatchZip(kind) {
    var s = S.substitute, forms = subSelectedForms();
    if (!forms.length) { toast('내려받을 서식을 하나 이상 선택하세요.', 'err'); return; }
    try {
      var files = [], manifest = ['순번\t서식\t파일명'];
      forms.forEach(function (f, i) {
        var label = f.label.replace(/\s+/g, '_');
        var fname = label + '.' + kind;
        var model = DOC.buildSubForm(f.key, s);
        var u8 = kind === 'hwpx' ? DOC.modelToHwpxU8(model) : DOC.modelToDocxU8(model);
        files.push({ name: fname, data: u8 });
        manifest.push([i + 1, f.label, fname].join('\t'));
      });
      files.unshift({ name: '00_파일목록.txt', data: new TextEncoder().encode('\uFEFF' + manifest.join('\r\n')) });
      var zip = DOC.zipStore(files);
      downloadU8('대체인력_서식_' + forms.length + '종_' + kind + '.zip', zip, 'application/zip');
      toast(kind === 'hwpx' ? '한글(.hwpx) ZIP을 내려받았습니다.' : '워드(.docx) ZIP을 내려받았습니다.');
    } catch (e) {
      console.error(e);
      toast('ZIP 생성 중 문제가 생겼습니다: ' + e.message, 'err');
    }
  }

  /* =====================================================================
     탭5 — 교육공무직·특수운영직군 급여 계산기 (한 명 · 엑셀 일괄 · 연차/퇴직금)
     · 학교명(org)만 공통 학교정보 localStorage(gwhub.school.v1)에 저장
     · 직원 성명·급여액 등 나머지 입력은 localStorage에 저장하지 않는다.
     ===================================================================== */
  var PR = D.PAYROLL;
  var PAYROLL_WEEK_PRESETS = [40, 30, 25, 20, 15];
  var PRB_FIELD_LABEL = { name: '성명', job: '직종', base: '기본급', meal: '정액급식비', family: '가족수당', duty: '직무수당', risk: '위험수당', service: '근속수당', gross: '월급여합계', net: '실수령액', incomeTax: '소득세', localTax: '지방소득세', weekly: '주 소정근로시간', fixed: '기간제 여부', hireDate: '입사일', leaveDate: '퇴직일', note: '비고' };
  var PRB_OUT_COLUMNS = ['연번', '성명', '직종', '기본급', '정액급식비', '가족수당', '직무수당', '위험수당', '근속수당', '적정임금 보전액', '연장근로수당', '지급 합계', '국민연금', '건강보험', '장기요양', '고용보험', '소득세', '지방소득세', '공제 합계', '실수령액', '비고'];
  var lastPayrollCalc = null;
  var lastLeaveCalc = null;

  function findPayrollJob(name) {
    for (var i = 0; i < PR.jobs.length; i++) if (PR.jobs[i].name === name) return PR.jobs[i];
    return PR.jobs[0];
  }
  function defaultPayroll() {
    var job = findPayrollJob('교무행정사');
    return {
      sub: 'one',
      org: '',
      one: {
        org: '', job: job.name, empType: '상시', payType: 'auto', payMonth: TODAY.slice(0, 7),
        basePay: job.base, weeklyHours: job.weekly, serviceYears: '', meal: PR.mealMonthly, duty: 0, risk: job.risk,
        famSpouse: false, famDep: '', famChild1: false, famChild2: false, famChild3: '',
        isFixedTerm: true, otHours: '',
        insYear: 'auto', taxMode: 'table', taxTableAmount: '', taxManual: '', localTaxManual: '',
        prorate: false, vacStart: '', vacEnd: '', vacDays: '', workDays: '', paidHolidays: '', unpaidLeave: '',
        hireDate: '', leaveDate: '', prorateBase: true, prorateMeal: true, prorateAllow: true
      },
      batch: {
        month: TODAY.slice(0, 7), insYear: 'auto', defWeekly: 40, defFixed: true,
        headers: [], headerRow: -1, aoa: null, mapping: {}, rows: [], fileName: '', sheetName: '', sample: false,
        neis: null
      },
      lf: {
        hourlyRate: 10700, useAdequate: true, weeklyHours: 40, workDays: 5, dailyHours: '', unusedDays: '',
        start: '2027-01-01', end: '2027-12-31', avgWageTotal: '', avgDays: '', ordinaryDailyHours: 8
      }
    };
  }

  function prOpts(list, cur) {
    return list.map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    }).join('');
  }
  function prField(label, key, opt) {
    opt = opt || {};
    var v = getPath(S.payroll.one, key); if (v == null) v = '';
    var cls = 'field ' + (opt.opt ? 'opt' : 'req') + (opt.span ? ' span-' + opt.span : '');
    var attrs = opt.attrs || '';
    if (opt.select) return '<label class="' + cls + '"><span>' + label + '</span><select data-pf="' + key + '"' + attrs + '>' + prOpts(opt.select, v) + '</select></label>';
    return '<label class="' + cls + '"><span>' + label + (opt.ls ? ' <small class="ls-badge">브라우저에 자동 저장됨</small>' : '') + '</span><input type="' + (opt.type || 'text') + '" data-pf="' + key + '" value="' + esc(v) + '"' + (opt.ph ? ' placeholder="' + esc(opt.ph) + '"' : '') + attrs + '></label>';
  }
  function prCheck(label, key, small) {
    var v = getPath(S.payroll.one, key);
    return '<label class="check-line-block"><input type="checkbox" data-pf="' + key + '"' + (v ? ' checked' : '') + '><span><b>' + label + '</b>' + (small ? '<small>' + small + '</small>' : '') + '</span></label>';
  }
  function lfField(label, key, opt) {
    opt = opt || {};
    var v = S.payroll.lf[key]; if (v == null) v = '';
    var cls = 'field ' + (opt.opt ? 'opt' : 'req') + (opt.span ? ' span-' + opt.span : '');
    var attrs = opt.attrs || '';
    return '<label class="' + cls + '"><span>' + label + '</span><input type="' + (opt.type || 'number') + '" data-lf="' + key + '" value="' + esc(v) + '"' + (opt.ph ? ' placeholder="' + esc(opt.ph) + '"' : '') + attrs + '></label>';
  }

  function payrollShellHtml() {
    var jobOpts = PR.jobs.map(function (j) { return [j.name, j.name + (j.type ? ' · ' + j.type : '') + (j.total ? ' (참고 ' + commaJs(j.total) + '원)' : '')]; });
    var wkBtns = PAYROLL_WEEK_PRESETS.map(function (h) { return '<button type="button" class="btn xs" data-pr-wk="' + h + '">주 ' + h + '시간</button>'; }).join('');
    return '' +
      '<div class="year-badge-row" id="pr-year-badges"><span class="year-badge y2026">적용 연도: 2026년 보수 기준 · 2027년 적정임금(2027. 1. 1. 시행)</span><span class="year-badge" id="pr-basis-ins">4대보험 요율: 2026/2027년 지급 연월 기준</span></div>' +
      '<div class="subtabs" id="pr-subnav">' +
      '  <button type="button" class="chip active" data-pr-sub="one">1 한 명 급여 계산</button>' +
      '  <button type="button" class="chip" data-pr-sub="batch">2 여러 명 엑셀 급여 · 나이스 대조</button>' +
      '  <button type="button" class="chip" data-pr-sub="retire">3 연차수당 · 퇴직금</button>' +
      '</div>' +

      /* ---------- 5-1 한 명 ---------- */
      '<div class="subpanel" data-pr-sub="one" id="pr-panel-one">' +
      '  <div class="card">' +
      '    <div class="card-head"><h2><span class="step-no">5</span>교육공무직·특수운영직군 한 명 급여 계산기</h2><span class="count-badge" id="pr-one-badge"></span></div>' +
      '    <p class="hint">근거: <b>' + esc(PR.basis) + '</b>. ' + esc(PR.note2026) + ' <b>적정임금 보전은 2027. 1. 1. 시행</b>이므로 지급 연월이 2026-12 이하이면 보전액은 0원입니다. 입력한 내용은 서버·AI로 전송되지 않고 이 브라우저 안에서만 계산됩니다. <b>학교명</b>만 공통 학교정보(<code>localStorage</code> <code>gwhub.school.v1</code>)에 저장되며 직원 정보·급여액은 저장하지 않습니다.</p>' +
      '    <div class="form-grid cols-4">' +
             prField('학교명(기관명)', 'org', { span: 2, ls: true, ph: '예: ○○초등학교' }) +
             prField('직종', 'job', { select: jobOpts }) +
             prField('임용구분', 'empType', { select: [['상시', '상시 근무(전일)'], ['비상시', '비상시 근무(방학 중 비근무 등)']] }) +
             prField('보수 유형 (기본급 참고값 프리셋)', 'payType', { select: PR.payTypes.map(function (t) { return [t.key, t.label]; }) }) +
             prField('기본급 (월, 원 — 직접 수정 가능)', 'basePay', { type: 'number', attrs: ' min="0" step="1000"' }) +
             prField('주 소정근로시간 (시간)', 'weeklyHours', { type: 'number', attrs: ' min="0" max="52" step="1"' }) +
             prField('근속연수 (년 — 근속수당 41,000원/년, 상한 24년)', 'serviceYears', { type: 'number', opt: true, attrs: ' min="0" max="30" step="1"', ph: '예: 3' }) +
             prField('지급 연월', 'payMonth', { type: 'month' }) +
             prField('입사일 (신규채용일 — 해당 월 입사 전이면 0원)', 'hireDate', { type: 'date', opt: true }) +
             prField('퇴직일 (마지막 근무일 — 해당 월 퇴직 후이면 0원)', 'leaveDate', { type: 'date', opt: true }) +
             prField('정액급식비 (월, 원)', 'meal', { type: 'number', attrs: ' min="0" step="1000"' }) +
             prField('직무수당 (월, 원)', 'duty', { type: 'number', opt: true, attrs: ' min="0" step="1000"' }) +
             prField('위험수당 (월, 원 — 조리직 등)', 'risk', { type: 'number', opt: true, attrs: ' min="0" step="1000"' }) +
             prField('4대보험 요율 기준 연도', 'insYear', { select: [['auto', '자동 (지급 연월 연도)'], ['2026', '2026년 (국민연금 4.75% · 장기요양 0.4724%)'], ['2027', '2027년 (국민연금 5.0% · 장기요양 0.4997%)']] }) +
             prField('소득세 방식', 'taxMode', { select: [['table', '간이세액표 금액 입력 (권장)'], ['manual', '수기 입력 (소득세·지방소득세 직접)'], ['none', '원천징수 안 함']] }) +
             prField('간이세액표 월 소득세액 (원 — 간이 방식)', 'taxTableAmount', { type: 'number', opt: true, attrs: ' min="0" step="10"', ph: '홈택스 간이세액표 확인값' }) +
             prField('연장근로 시간 (선택 — 통상시급 × 1.5)', 'otHours', { type: 'number', opt: true, attrs: ' min="0" step="0.5"' }) +
             prField('소득세 (원 — 수기 방식)', 'taxManual', { type: 'number', opt: true, attrs: ' min="0" step="10"' }) +
             prField('지방소득세 (원 — 수기 방식)', 'localTaxManual', { type: 'number', opt: true, attrs: ' min="0" step="10"' }) +
      '    </div>' +
      '    <div class="row-inline" style="margin-top:-4px"><span class="ex-lbl">주 소정근로시간 빠른 선택</span><div class="btn-row">' + wkBtns + '</div></div>' +
      '    <div class="form-grid cols-4">' +
             prField('부양가족 수 (자녀 외, 1인당 20,000원)', 'famDep', { type: 'number', opt: true, attrs: ' min="0" step="1"' }) +
             prField('자녀 — 셋째 이상 인원 (1인당 120,000원)', 'famChild3', { type: 'number', opt: true, attrs: ' min="0" step="1"' }) +
      '    </div>' +
      '    <div class="check-grid">' +
             prCheck('배우자 있음 (가족수당 월 40,000원)', 'famSpouse', '가족수당은 적정임금(최저임금 해당 항목) 산입 제외입니다.') +
             prCheck('자녀 — 첫째 (월 50,000원)', 'famChild1', '') +
             prCheck('자녀 — 둘째 (월 80,000원)', 'famChild2', '') +
             prCheck('기간제(1년 미만 등) — 2027년 적정임금 보전액 자동 계산', 'isFixedTerm', '모든 기간제 노동자가 대상입니다(1년 미만 여부 무관 · 무기계약 직종은 체크 해제).') +
      '    </div>' +
      '    <p class="hint">' + esc(PR.familyNote) + '</p>' +
      '    <div class="detail-box" id="pr-prorate-box" style="margin-top:8px">' +
      '      <h3>일할 계산 — 비상시(방학 중 비근무) · 월 중 신규채용/퇴직 · 무급휴가·결근 <small class="muted">(입사일·퇴직일은 위 기본 입력칸에서 입력 — 상시는 그대로 두면 됩니다)</small></h3>' +
      '      <div class="check-grid">' +
             prCheck('일할 계산 적용 (비상시를 선택하면 자동 켜짐)', 'prorate', '방학 시작·종료일 또는 방학 중 미근무일수를 넣으면 그 달의 유급 처리일수만큼 일할 계산합니다.') +
      '      </div>' +
      '      <div id="pr-prorate-fields" class="hidden">' +
      '        <div class="form-grid cols-4">' +
             prField('방학 시작일 (방학 중 미근무)', 'vacStart', { type: 'date', opt: true }) +
             prField('방학 종료일', 'vacEnd', { type: 'date', opt: true }) +
             prField('또는 방학 중 미근무일수 (일 — 날짜 비우면 사용)', 'vacDays', { type: 'number', opt: true, attrs: ' min="0" max="31" step="1"' }) +
             prField('해당 월 실제 근무일수 (일 — 비우면 자동)', 'workDays', { type: 'number', opt: true, attrs: ' min="0" max="31" step="1"' }) +
             prField('유급휴일수 (일)', 'paidHolidays', { type: 'number', opt: true, attrs: ' min="0" max="31" step="1"' }) +
             prField('무급휴가·결근일수 (일)', 'unpaidLeave', { type: 'number', opt: true, attrs: ' min="0" max="31" step="1"' }) +
      '        </div>' +
      '        <div class="check-grid">' +
             prCheck('기본급 일할', 'prorateBase', '') +
             prCheck('정액급식비 일할', 'prorateMeal', '') +
             prCheck('직무·위험수당 일할', 'prorateAllow', '') +
      '        </div>' +
      '        <div class="hint" id="pr-prorate-info"></div>' +
      '      </div>' +
      '    </div>' +
      '    <div id="pr-one-result"></div>' +
      '  </div>' +
      '</div>' +

      /* ---------- 5-2 여러 명 엑셀 ---------- */
      '<div class="subpanel hidden" data-pr-sub="batch" id="pr-panel-batch">' +
      '  <div class="card">' +
      '    <div class="card-head"><h2><span class="step-no">5</span>여러 명 엑셀 급여 생성 · 나이스 대조</h2><span class="count-badge" id="prb-badge">데이터 없음</span></div>' +
      '    <p class="hint">지난달 <b>급여 지급내역서(.xlsx/.xls/.csv)</b>를 올리면 머리글(<b>성명 · 기본급 · 월급여합계</b> 등)을 자동으로 찾아 열을 연결합니다. 파일은 <b>이 브라우저 안에서만</b> 읽으며 서버·localStorage에 저장하지 않습니다. 처음이면 <b>가명 예시 데이터</b>로 먼저 눌러 보세요.</p>' +
      '    <div class="btn-row" style="margin-bottom:8px">' +
      '      <button type="button" class="btn accent" id="prb-sample">🧪 가명 예시 데이터 불러오기</button>' +
      '      <label class="btn">📂 지난달 급여 지급내역서 올리기<input type="file" id="prb-file" accept=".xlsx,.xls,.csv" style="display:none"></label>' +
      '      <button type="button" class="btn sm" id="prb-clear">표 비우기</button>' +
      '    </div>' +
      '    <div id="prb-file-status" class="hint"></div>' +
      '    <div id="prb-map"></div>' +
      '    <div class="form-grid cols-4">' +
      '      <label class="field opt"><span>지급 연월</span><input type="month" data-prb="month" value="' + esc(S.payroll.batch.month) + '"></label>' +
      '      <label class="field opt"><span>4대보험 요율 연도</span><select data-prb="insYear">' + prOpts([['auto', '자동 (지급 연월 연도)'], ['2026', '2026년'], ['2027', '2027년']], S.payroll.batch.insYear) + '</select></label>' +
      '      <label class="field opt"><span>파일에 주 소정근로시간 열이 없을 때 기본값 (시간)</span><input type="number" data-prb="defWeekly" min="0" max="52" step="1" value="' + num(S.payroll.batch.defWeekly) + '"></label>' +
      '      <label class="check-line-block" style="margin-top:22px"><input type="checkbox" data-prb="defFixed"' + (S.payroll.batch.defFixed ? ' checked' : '') + '><span><b>파일에 기간제 여부 열이 없을 때 기간제로 간주</b><small>적정임금 보전액 자동 반영</small></span></label>' +
      '    </div>' +
      '  </div>' +
      '  <div class="card" id="prb-edit-card">' +
      '    <h3>이번 달 특이사항 (행마다 수정)</h3>' +
      '    <p class="hint">상태(신규·퇴직)를 고르고 <b>비율(%)</b>로 일할 계산(예: 15일 근무 / 30일 = 50%), <b>연장(h)</b>을 넣으면 <b>적정임금 반영 통상시급</b> 기준으로 연장근로수당을 간이 계산합니다. 적정임금 보전액과 4대보험은 자동으로 다시 계산됩니다. <b>적정임금 보전액은 지급 연월 2027-01 이후만 계산하며 2026-12 이하는 0원</b>입니다(통상시급은 일할 비율과 무관하게 100% 정상 월 통상임금 기준).</p>' +
      '    <div class="table-scroll"><table class="grid-table" id="prb-edit-table"></table></div>' +
      '  </div>' +
      '  <div class="card">' +
      '    <div class="card-head"><h2>생성된 급여 표</h2><span class="count-badge" id="prb-gross-badge"></span></div>' +
      '    <div class="summary-cards" id="prb-summary"></div>' +
      '    <div class="table-scroll"><table class="grid-table" id="prb-out-table"></table></div>' +
      '    <div class="btn-row" style="margin-top:10px">' +
      '      <button type="button" class="btn primary" id="prb-copy-tsv">📋 엑셀 표 복사 (TSV)</button>' +
      '      <button type="button" class="btn accent" id="prb-dl-xlsx">📥 .xlsx 다운로드</button>' +
      '      <button type="button" class="btn" id="prb-copy-change">📋 변동 내역 요약 복사</button>' +
      '    </div>' +
      '    <label class="field opt" style="margin-top:8px"><span>엑셀 표(TSV) — 그대로 선택해 복사해도 됩니다</span><textarea id="prb-tsv" rows="6" readonly></textarea></label>' +
      '    <h3>변동 내역 요약</h3>' +
      '    <pre id="prb-change" class="draft-pre"></pre>' +
      '  </div>' +
      '  <div class="card" id="prb-neis-card">' +
      '    <h2><span class="step-no">5</span>나이스 급여대장 대조 <small class="muted">(선택)</small></h2>' +
      '    <p class="hint">나이스 <b>급여대장(엑셀)</b>을 올리면 위에서 생성한 급여 표와 <b>성명 + 금액</b> 기준으로 비교하여 차액을 표시합니다. 불일치 행은 빨간색으로 표시됩니다. 나이스 금액 열에는 생성 표의 <b>지급 합계</b>에 해당하는 열(예: 월급여합계·지급합계)을 고르세요.</p>' +
      '    <div class="btn-row" style="margin-bottom:8px">' +
      '      <label class="btn">📂 나이스 급여대장 올리기<input type="file" id="prb-neis-file" accept=".xlsx,.xls,.csv" style="display:none"></label>' +
      '    </div>' +
      '    <div id="prb-neis-status" class="hint"></div>' +
      '    <div id="prb-neis-cols" class="form-grid cols-2"></div>' +
      '    <div id="prb-neis-result"></div>' +
      '  </div>' +
      '</div>' +

      /* ---------- 5-3 연차·퇴직금 ---------- */
      '<div class="subpanel hidden" data-pr-sub="retire" id="pr-panel-retire">' +
      '  <div class="card">' +
      '    <div class="card-head"><h2><span class="step-no">5</span>연차휴가미사용수당 계산</h2><span class="count-badge" id="lf-leave-badge"></span></div>' +
      '    <p class="hint">통상시급(적정임금 반영 여부 선택) × 1일 평균 근로시간 × 미사용 일수 — <b>원 단위 절사</b>. 2027년 적정임금은 최저임금 10,700원의 118%, 시급 <b>12,626원</b>이며 적정임금 보전액은 통상임금에 해당합니다(2027. 1. 1.부터 적용). 연차휴가는 청구권을 먼저 보장한 뒤 미사용분을 보상하며 퇴직일로부터 14일 이내 지급합니다.</p>' +
      '    <div class="form-grid cols-4">' +
             lfField('통상시급 (원)', 'hourlyRate', { attrs: ' min="0" step="10"' }) +
             lfField('주 소정근로시간 (시간)', 'weeklyHours', { attrs: ' min="0" max="52" step="1"' }) +
             lfField('주 근로일수 (일)', 'workDays', { attrs: ' min="1" max="7" step="1"' }) +
             lfField('1일 평균 근로시간 (비우면 주 시간 ÷ 근로일수)', 'dailyHours', { opt: true, attrs: ' min="0" step="0.1"', ph: '자동' }) +
             lfField('미사용 연차일수 (일)', 'unusedDays', { attrs: ' min="0" step="0.5"' }) +
      '    </div>' +
      '    <div class="check-grid">' +
      '      <label class="check-line-block"><input type="checkbox" data-lf="useAdequate"' + (S.payroll.lf.useAdequate ? ' checked' : '') + '><span><b>적정임금 반영 — 시급이 12,626원보다 낮으면 12,626원 적용</b><small>공정수당·적정임금 지급 요령: 적정임금보다 높은 시급이면 해당 시급 적용</small></span></label>' +
      '    </div>' +
      '    <div id="lf-leave-result"></div>' +
      '  </div>' +
      '  <div class="card">' +
      '    <div class="card-head"><h2><span class="step-no">5</span>퇴직금 시뮬레이터</h2><span class="count-badge" id="lf-retire-badge"></span></div>' +
      '    <p class="hint">지급 요건: <b>계속근로기간 1년 이상</b> + <b>4주 평균 1주 소정근로시간 15시간 이상</b>(「근로자퇴직급여 보장법」). 퇴직금 = 1일 평균임금(퇴직 전 3개월 임금 총액 ÷ 그 기간의 총일수) × 30일 × (계속근로일수 ÷ 365). <b>통상임금이 평균임금보다 크면 통상임금을 적용</b>합니다(근로기준법 제2조). 계속근로기간은 종료일(퇴직일) 포함 달력상 개월로 계산합니다(2027-01-01~12-31 = 12개월).</p>' +
      '    <div class="form-grid cols-4">' +
             lfField('계속근로 시작일', 'start', { type: 'date' }) +
             lfField('종료일 (퇴직일)', 'end', { type: 'date' }) +
             lfField('4주 평균 1주 소정근로시간 (시간)', 'weeklyHours', { attrs: ' min="0" max="52" step="1"' }) +
             lfField('1일 통상임금 산정 시간 (시간)', 'ordinaryDailyHours', { attrs: ' min="0" max="24" step="0.5"' }) +
             lfField('퇴직 전 3개월 임금 총액 (원)', 'avgWageTotal', { opt: true, attrs: ' min="0" step="1000"', ph: '예: 7,916,490' }) +
             lfField('3개월 총일수 (비우면 자동)', 'avgDays', { opt: true, attrs: ' min="1" max="100" step="1"', ph: '자동 (약 92일)' }) +
      '    </div>' +
      '    <div id="lf-retire-result"></div>' +
      '  </div>' +
      '</div>';
  }

  function payrollSlipText(c) {
    var pr = S.payroll.one;
    var L = [];
    L.push('[교육공무직 급여 명세 요약 — 참고용]');
    L.push('기관(학교): ' + (S.payroll.org || pr.org || '') + (pr.payMonth ? ' · 지급 연월 ' + pr.payMonth : ''));
    L.push('직종: ' + c.job + ' (' + c.empType + ') · 주 ' + c.weeklyHours + '시간 · 월 임금 산정시간 ' + c.monthlyHours + '시간');
    if (c.noEmployment) L.push('※ ' + c.noEmploymentMsg + ' — 지급 연월 ' + c.payMonth + ' 재직기간 없음(모든 금액 0원)');
    L.push('');
    L.push('── 지급 항목 ──');
    L.push('기본급: ' + commaJs(c.base) + '원');
    L.push('근속수당: ' + commaJs(c.servicePay) + '원 (' + c.serviceYears + '년)');
    L.push('정액급식비: ' + commaJs(c.meal) + '원');
    L.push('직무수당: ' + commaJs(c.duty) + '원');
    L.push('위험수당: ' + commaJs(c.risk) + '원');
    L.push('가족수당: ' + commaJs(c.family) + '원 (적정임금 산입 제외)');
    L.push('적정임금 보전액: ' + commaJs(c.adequateGap) + '원' + (c.adequateApplicable ? '' : (c.isFixedTerm && c.baseFull > 0 && !c.adequatePeriodOk ? ' (2027. 1. 1. 시행 전 — 보전액 0원)' : ' (기간제 아님)')) + (c.prorate && c.prorate.applied ? ' · 일할 ' + (Math.round(c.prorate.ratio * 1000) / 10) + '%' : ''));
    L.push('연장근로수당: ' + commaJs(c.otPay) + '원 (' + commaJs(c.hourlyForOt) + '원 × 1.5 × ' + c.otHours + '시간)');
    L.push('지급 합계: ' + commaJs(c.gross) + '원');
    L.push('');
    L.push('── 공제 항목 (' + c.insYear + '년 근로자 부담 요율 · 지급 합계 기준 간이 계산) ──');
    L.push('국민연금 (' + c.rates.pension + '%): ' + commaJs(c.ins.pension) + '원');
    L.push('건강보험 (' + c.rates.health + '%): ' + commaJs(c.ins.health) + '원');
    L.push('장기요양보험 (' + c.rates.ltc + '%): ' + commaJs(c.ins.ltc) + '원');
    L.push('고용보험 (' + c.rates.employment + '%): ' + commaJs(c.ins.employment) + '원');
    L.push('소득세: ' + commaJs(c.tax) + '원 · 지방소득세: ' + commaJs(c.localTax) + '원');
    L.push('공제 합계: ' + commaJs(c.totalDeduct) + '원');
    L.push('');
    L.push('실수령액: ' + commaJs(c.net) + '원');
    L.push('통상시급(적정임금 반영): ' + commaJs(c.hourlyForOt) + '원 · 소득세 안내: ' + c.taxNote);
    L.push('※ 기본급·수당은 2026년 보수 기준 참고값(2027년 집단임금교섭 확정 전)이며, 실제 4대보험료는 공단 고지액(보수월액·기준소득월액)을 우선 확인하세요.');
    return L.join('\n');
  }

  function renderPayrollOne() {
    var box = el('pr-one-result');
    if (!box || !S.payroll) return;
    var c = DOC.payrollCalc(S.payroll.one);
    lastPayrollCalc = c;
    var badge = el('pr-one-badge');
    if (badge) badge.textContent = c.job + ' · ' + c.empType + ' · 월 ' + c.monthlyHours + '시간' + (c.noEmploymentMsg ? ' · ' + c.noEmploymentMsg : '') + (c.isFixedTerm && !c.adequatePeriodOk && !c.noEmployment ? ' · 2027. 1. 1. 시행 전' : '');
    var pf = el('pr-prorate-fields');
    if (pf) pf.classList.toggle('hidden', !(c.empType === '비상시' || S.payroll.one.prorate));
    var pi = el('pr-prorate-info');
    if (pi) {
      pi.innerHTML = c.noEmployment
        ? '<b>' + esc(c.noEmploymentMsg) + '</b> — 해당 월(' + esc(c.payMonth) + ') 재직기간이 없어 일할 계산을 하지 않습니다(모든 지급액 0원).'
        : (c.prorate.applied
        ? '<b>일할 계산:</b> ' + esc(c.prorate.note) + (c.prorate.vacDays ? ' · 방학·미근무 ' + c.prorate.vacDays + '일' : '') + (c.prorate.unpaidLeave ? ' · 무급휴가·결근 ' + c.prorate.unpaidLeave + '일' : '') + (c.prorate.paidHolidays ? ' · 유급휴일 ' + c.prorate.paidHolidays + '일' : '') + ' → 기본급 ' + commaJs(c.baseFull) + '원 → ' + commaJs(c.base) + '원' + (c.adequateApplicable ? ' · 적정임금 월액도 같은 비율로 일할(' + commaJs(c.adequateTarget) + '원)' : '') + ' · 통상시급은 일할 전 100% 기준 그대로 ' + commaJs(c.hourlyForOt) + '원'
        : '일할 계산을 켜고 방학 시작·종료일(또는 미근무일수)·무급휴가·입퇴사일을 입력하면 유급 처리일수만큼 계산합니다. (상시는 끄고 그대로 두면 됩니다) — 일할 기준일수는 그 달 달력상 총일수에서 토요일을 뺀 일수입니다.');
    }
    var html = '';
    if (c.noEmployment) {
      html += '<div class="banner err" id="pr-no-employment"><b>' + esc(c.noEmploymentMsg) + '</b> — 지급 연월 ' + esc(c.payMonth) + '의 재직기간(' + esc(c.monthStart) + ' ~ ' + esc(c.monthEnd) + ')과 입사일·퇴직일이 겹치지 않습니다. 기본급·제수당·적정임금 보전액·4대보험·실수령액을 모두 <b>0원</b>으로 계산했습니다.</div>';
    } else if (c.midMonthEmp) {
      html += '<div class="banner info" id="pr-empdate-prorate"><b>월 중 입사·퇴직 일할 계산 적용</b> — ' + esc(c.prorate.note) + ' → 기본급 ' + commaJs(c.baseFull) + '원 → ' + commaJs(c.base) + '원' + (c.adequateApplicable ? ' · 적정임금 월액도 같은 비율로 일할(' + commaJs(c.adequateTarget) + '원)' : '') + '</div>';
    }
    html += '<div class="summary-cards cols-2x">' +
      '<div class="sum-card pay"><span>지급 합계</span><strong id="pr-gross">' + commaJs(c.gross) + '원</strong><small>기본급 ' + commaJs(c.base) + ' + 수당 ' + commaJs(c.grossFixed - c.base) + ' + 보전 ' + commaJs(c.adequateGap) + ' + 연장 ' + commaJs(c.otPay) + '</small></div>' +
      '<div class="sum-card deduct"><span>공제 합계 (' + c.insYear + '년 요율)</span><strong id="pr-deduct">' + commaJs(c.totalDeduct) + '원</strong><small>4대보험 ' + commaJs(c.insTotal) + ' + 소득세 ' + commaJs(c.tax) + ' + 지방소득세 ' + commaJs(c.localTax) + '</small></div>' +
      '<div class="sum-card net"><span>실수령액</span><strong id="pr-net">' + commaJs(c.net) + '원</strong><small>지급 합계 − 공제 합계</small></div>' +
      '<div class="sum-card pay"><span>통상시급 (적정임금 반영)</span><strong id="pr-hourly">' + commaJs(c.hourlyForOt) + '원</strong><small>산입 월임금 ' + commaJs(c.fixedMonthly) + ' + 보전 ' + commaJs(c.adequateGap) + ' = ' + commaJs(c.ordinaryMonthly) + '원 ÷ ' + commaJs(c.monthlyHours) + '시간</small></div>' +
      '<div class="sum-card deduct"><span>2027년 적정임금 보전액 (월)</span><strong id="pr-gap">' + (c.adequateApplicable ? commaJs(c.adequateGap) + '원' : ((c.noEmployment || (c.isFixedTerm && c.baseFull > 0 && !c.adequatePeriodOk)) ? '0원' : '해당 없음')) + '</strong><small>' + (c.adequateApplicable ? '적정임금 월 ' + commaJs(c.adequateTarget) + '원 vs 최저임금 해당 항목 ' + commaJs(c.fixedMonthly) + '원' : (c.noEmployment ? c.noEmploymentMsg + ' — 보전액 0원' : (c.isFixedTerm && c.baseFull > 0 && !c.adequatePeriodOk ? '지급 연월 ' + c.payMonth + ' — 2027. 1. 1. 시행 전(보전액 0원)' : '기간제를 체크하면 자동 계산 — 모든 기간제 대상'))) + '</small></div>' +
      '<div class="sum-card net"><span>월 임금 산정시간</span><strong id="pr-mhours">' + commaJs(c.monthlyHours) + '시간</strong><small>주 ' + c.weeklyHours + '시간 × 209 ÷ 40 (원 미만 절사) · 특수운영직군 시간별 표 반영</small></div>' +
      '</div>';
    if (c.noEmployment) {
      html += '<div class="banner warn" id="pr-adequate-banner"><b>' + esc(c.noEmploymentMsg) + '</b> — 해당 월 재직기간이 없어 2027년 적정임금 보전액은 <b>0원</b>입니다.</div>';
    } else if (c.isFixedTerm) {
      if (!c.adequatePeriodOk) html += '<div class="banner info" id="pr-adequate-banner"><b>2027. 1. 1. 시행 전(보전액 0원)</b> — 지급 연월 ' + esc(c.payMonth) + '은(는) 2027년 적정임금 시행일(2027. 1. 1.) 이전이므로 적정임금 보전액은 <b>0원</b>입니다. 지급 연월을 2027-01 이후로 바꾸면 보전액을 자동 계산합니다.</div>';
      else if (c.baseFull <= 0) html += '<div class="banner warn" id="pr-adequate-banner"><b>기본급을 입력하세요.</b> 기본급이 0원이면 적정임금 보전액을 계산하지 않습니다.</div>';
      else if (c.adequateGap > 0) html += '<div class="banner warn" id="pr-adequate-banner"><b>2027년 적정임금 보전액 ' + commaJs(c.adequateGap) + '원:</b> 적정임금 월액 ' + commaJs(c.adequateTarget) + '원(시급 12,626원 × ' + commaJs(c.monthlyHours) + '시간' + (c.prorate.applied ? ' × 일할 ' + (Math.round(c.prorate.ratio * 1000) / 10) + '%' : '') + ') − 최저임금 해당 항목 ' + commaJs(c.fixedMonthly) + '원(기본급 ' + commaJs(c.base) + ' + 근속수당 ' + commaJs(c.servicePay) + ' + 정액급식비 ' + commaJs(c.meal) + ' + 직무수당 ' + commaJs(c.duty) + ' + 위험수당 ' + commaJs(c.risk) + '). <b>가족수당 ' + commaJs(c.family) + '원은 산입하지 않았습니다.</b> 보전액은 통상임금에 해당합니다.</div>';
      else html += '<div class="banner ok" id="pr-adequate-banner"><b>2027년 적정임금 이상:</b> 최저임금 해당 항목 ' + commaJs(c.fixedMonthly) + '원 ≥ 적정임금 월액 ' + commaJs(c.adequateTarget) + '원 — 보전액 없음. (가족수당 ' + commaJs(c.family) + '원은 산정에서 제외)</div>';
    } else {
      html += '<div class="banner info" id="pr-adequate-banner"><b>적정임금:</b> 기간제가 아니므로 2027년 적정임금 보전 대상이 아닙니다(공공부문 직접고용 기간제 노동자 대상). 「기간제」를 체크하면 보전액을 자동 계산합니다.</div>';
    }

    html += '<div class="table-scroll"><table class="grid-table" id="pr-pay-table"><thead><tr><th>구분</th><th>항목</th><th>산정 기준</th><th class="num">금액</th></tr></thead><tbody>' +
      '<tr><td rowspan="9">지급</td><td>기본급</td><td>' + esc(c.job) + ' · ' + esc(c.empType) + ' · 2026년 보수 기준 참고값(수정 가능)' + (c.prorate.applied ? ' · 일할 ' + (Math.round(c.prorate.ratio * 1000) / 10) + '%' : '') + '</td><td class="num">' + commaJs(c.base) + '원</td></tr>' +
      '<tr><td>근속수당</td><td>' + c.serviceYears + '년 × 41,000원 (상한 24년)</td><td class="num">' + commaJs(c.servicePay) + '원</td></tr>' +
      '<tr><td>정액급식비</td><td>월 ' + commaJs(PR.mealMonthly) + '원 기준(수정 가능)' + (c.prorate.applied && S.payroll.one.prorateMeal !== false ? ' · 일할 ' + (Math.round(c.prorate.ratio * 1000) / 10) + '%' : '') + '</td><td class="num">' + commaJs(c.meal) + '원</td></tr>' +
      '<tr><td>직무수당</td><td>직접 입력' + (c.prorate.applied && S.payroll.one.prorateAllow !== false ? ' · 일할 ' + (Math.round(c.prorate.ratio * 1000) / 10) + '%' : '') + '</td><td class="num">' + commaJs(c.duty) + '원</td></tr>' +
      '<tr><td>위험수당</td><td>조리직 등 — 직접 입력' + (c.prorate.applied && S.payroll.one.prorateAllow !== false ? ' · 일할 ' + (Math.round(c.prorate.ratio * 1000) / 10) + '%' : '') + '</td><td class="num">' + commaJs(c.risk) + '원</td></tr>' +
      '<tr><td>가족수당</td><td>배우자 ' + commaJs(c.spouse) + ' + 부양가족 ' + commaJs(c.dep) + ' + 자녀 ' + commaJs(c.ch1 + c.ch2 + c.ch3) + ' <b>(적정임금 산입 제외)</b></td><td class="num">' + commaJs(c.family) + '원</td></tr>' +
      '<tr><td>적정임금 보전액</td><td>' + (c.adequateApplicable ? '적정임금 ' + commaJs(c.adequateTarget) + '원 − 산입 월임금 ' + commaJs(c.fixedMonthly) + '원' + (c.adequateGap ? '' : ' (이상 — 0원)') : (c.noEmployment ? c.noEmploymentMsg + ' — 0원' : (c.isFixedTerm && c.baseFull > 0 && !c.adequatePeriodOk ? '2027. 1. 1. 시행 전 — 보전액 0원' : (c.isFixedTerm ? '기본급 미입력 — 0원' : '기간제 아님 — 해당 없음')))) + '</td><td class="num">' + commaJs(c.adequateGap) + '원</td></tr>' +
      '<tr><td>연장근로수당</td><td>' + commaJs(c.hourlyForOt) + '원(통상시급) × 1.5 × ' + c.otHours + '시간</td><td class="num">' + commaJs(c.otPay) + '원</td></tr>' +
      '<tr class="sum-row"><td colspan="2">지급 합계</td><td></td><td class="num">' + commaJs(c.gross) + '원</td></tr>' +
      '<tr><td rowspan="7">공제</td><td>국민연금</td><td>' + c.insYear + '년 ' + c.rates.pension + '% × 지급 합계 (10원 미만 절사)</td><td class="num">' + commaJs(c.ins.pension) + '원</td></tr>' +
      '<tr><td>건강보험</td><td>' + c.rates.health + '% × 지급 합계</td><td class="num">' + commaJs(c.ins.health) + '원</td></tr>' +
      '<tr><td>장기요양보험</td><td>' + c.rates.ltc + '% × 지급 합계 (보수 기준 환산)</td><td class="num">' + commaJs(c.ins.ltc) + '원</td></tr>' +
      '<tr><td>고용보험</td><td>' + c.rates.employment + '% × 지급 합계</td><td class="num">' + commaJs(c.ins.employment) + '원</td></tr>' +
      '<tr><td>소득세</td><td>' + esc(c.taxNote) + '</td><td class="num">' + commaJs(c.tax) + '원</td></tr>' +
      '<tr><td>지방소득세</td><td>' + (c.taxMode === 'manual' ? '수기 입력' : '소득세 × 10%') + '</td><td class="num">' + commaJs(c.localTax) + '원</td></tr>' +
      '<tr class="sum-row"><td colspan="2">공제 합계</td><td></td><td class="num">' + commaJs(c.totalDeduct) + '원</td></tr>' +
      '<tr class="sum-row"><td colspan="3"><b>실수령액</b> (지급 합계 − 공제 합계)</td><td class="num"><b id="pr-net-row">' + commaJs(c.net) + '원</b></td></tr>' +
      '</tbody></table></div>';
    html += '<div class="card-head" style="margin-top:14px"><h3>급여 명세 요약 (복사 · 인쇄)</h3><div class="btn-row"><button type="button" class="btn sm" id="pr-copy-slip">📋 요약 복사</button><button type="button" class="btn sm primary" id="pr-print-slip">🖨 급여 명세서 인쇄 (A4)</button></div></div>' +
      '<pre id="pr-slip-text" class="draft-pre">' + esc(payrollSlipText(c)) + '</pre>' +
      '<p class="hint">' + esc(PR.monthlyHoursNote) + '</p>' +
      '<p class="hint">' + esc(PR.adequateNote) + ' 4대보험료는 ' + c.insYear + '년 근로자 부담 요율(국민연금 ' + c.rates.pension + '% · 건강보험 ' + c.rates.health + '% · 장기요양 ' + c.rates.ltc + '% · 고용보험 ' + c.rates.employment + '%)에 지급 합계를 곱한 간이 계산입니다. ' + esc(D.INSURANCE_NOTE) + '</p>';
    box.innerHTML = html;
  }

  function syncPayrollOneInputs(fields) {
    (fields || []).forEach(function (k) {
      var inp = qs('#tab-payroll [data-pf="' + k + '"]');
      if (inp) inp.value = S.payroll.one[k] == null ? '' : S.payroll.one[k];
    });
  }

  function payrollFieldChange(field, val) {
    var pr = S.payroll.one;
    if (['serviceYears', 'meal', 'duty', 'risk', 'basePay', 'weeklyHours', 'otHours', 'taxTableAmount', 'taxManual', 'localTaxManual', 'famDep', 'famChild3', 'vacDays', 'workDays', 'paidHolidays', 'unpaidLeave'].indexOf(field) >= 0) pr[field] = (val === '' || val == null) ? '' : Number(val);
    else if (field === 'famSpouse' || field === 'famChild1' || field === 'famChild2' || field === 'isFixedTerm' || field === 'prorate' || field === 'prorateBase' || field === 'prorateMeal' || field === 'prorateAllow') pr[field] = !!val;
    else pr[field] = val;
    if (field === 'empType') {
      pr.prorate = (val === '비상시');
      syncPayrollOneInputs(['prorate']);
      var pc = qs('#tab-payroll [data-pf="prorate"]');
      if (pc) pc.checked = pr.prorate;
    }
    if (field === 'org') { pr.org = val; setSchoolField('schoolName', val, 'payroll'); }
    if (field === 'job') {
      var job = findPayrollJob(pr.job);
      pr.payType = 'auto'; pr.basePay = job.base; pr.risk = job.risk; pr.weeklyHours = job.weekly;
      if (pr.meal === '' || pr.meal == null) pr.meal = PR.mealMonthly;
      syncPayrollOneInputs(['payType', 'basePay', 'risk', 'weeklyHours', 'meal']);
    }
    if (field === 'payType') {
      if (pr.payType === 'custom') { /* 입력값 유지 */ }
      else if (pr.payType === 'auto') { var j2 = findPayrollJob(pr.job); pr.basePay = j2.base; pr.risk = j2.risk; }
      else { pr.basePay = PR.typeRefBase[pr.payType] || pr.basePay; pr.risk = 0; }
      syncPayrollOneInputs(['basePay', 'risk']);
    }
    renderPayrollOne();
  }

  function printPayrollSlip() {
    if (!lastPayrollCalc) return;
    var pr = S.payroll.one;
    var model = DOC.buildPayrollSlip(lastPayrollCalc, S.payroll.org || pr.org || '', pr.payMonth ? pr.payMonth + ' 지급분' : '');
    printRootHtml(DOC.modelToSheetHtml(model));
  }

  /* ---------- 탭5-2 엑셀 파싱 ---------- */
  function readFileU8(file, cb) {
    var fr = new FileReader();
    fr.onload = function () { cb(new Uint8Array(fr.result)); };
    fr.onerror = function () { toast('파일을 읽지 못했습니다.', 'err'); };
    fr.readAsArrayBuffer(file);
  }
  function payCellStr(v) {
    if (v == null) return '';
    if (v instanceof Date) return U.toISO(v);
    return String(v).replace(/\u00a0/g, ' ').trim();
  }
  function payCellNum(v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v).replace(/,/g, '').replace(/\s/g, '');
    var neg = /^\(.*\)$/.test(s);
    s = s.replace(/[^0-9.\-]/g, '');
    var n = Number(s);
    if (!isFinite(n)) n = 0;
    return neg ? -n : n;
  }
  function payCellDate(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date && !isNaN(v)) return U.toISO(v);
    var s = String(v).trim();
    var m = s.match(/^(\d{4})[.\-\/]\s*(\d{1,2})[.\-\/]\s*(\d{1,2})/);
    if (m) return m[1] + '-' + U.pad2(Number(m[2])) + '-' + U.pad2(Number(m[3]));
    return '';
  }
  function payCellBool(v) {
    if (v == null || v === '') return null;
    var s = String(v).trim();
    if (/무기|해당\s*없음|아니|미대상|제외|false|^N$|^X$/i.test(s)) return false;
    if (/기간제|적정|대상|^유$|^예$|^Y$|^O$|true/i.test(s)) return true;
    return null;
  }
  function payHeaderKey(h) {
    var t = String(h == null ? '' : h).replace(/\s+/g, '').replace(/[()[\]{}]/g, '');
    if (!t) return null;
    if (/지방소득세/.test(t)) return 'localTax';
    if (/소득세/.test(t)) return 'incomeTax';
    if (/국민연금|연금/.test(t)) return 'pension';
    if (/건강보험/.test(t)) return 'health';
    if (/장기요양|요양/.test(t)) return 'ltc';
    if (/고용보험/.test(t)) return 'employment';
    if (/실수령액|차인지급액|실지급액/.test(t)) return 'net';
    if (/공제합계|공제계|공제총액|공제액|공제$/.test(t)) return 'deduct';
    if (/(월급여합계|급여합계|지급합계|지급계|급여계|총지급액|지급총액|급여총액|지급액)/.test(t)) return 'gross';
    if (/기본급/.test(t)) return 'base';
    if (/정액급식비|급식비/.test(t)) return 'meal';
    if (/가족수당/.test(t)) return 'family';
    if (/직무수당|직무관련/.test(t)) return 'duty';
    if (/위험수당|위험/.test(t)) return 'risk';
    if (/근속수당|근속/.test(t)) return 'service';
    if (/소정근로시간|주근무시간|주소정|근무시간/.test(t)) return 'weekly';
    if (/기간제|적정임금/.test(t)) return 'fixed';
    if (/직종|직위|직급/.test(t)) return 'job';
    if (/입사\s*(일|일자|연월일)|임용\s*(일|일자)/.test(t)) return 'hireDate';
    if (/퇴직\s*(일|일자|연월일)|퇴사\s*(일|일자)|퇴임\s*(일|일자)/.test(t)) return 'leaveDate';
    if (/성명|이름/.test(t)) return 'name';
    if (/비고|특이|메모/.test(t)) return 'note';
    return null;
  }
  function detectPayHeader(aoa) {
    var best = { row: -1, map: {}, count: 0 };
    for (var r = 0; r < Math.min(aoa.length, 20); r++) {
      var map = {}, cnt = 0;
      (aoa[r] || []).forEach(function (cell, ci) {
        var k = payHeaderKey(cell);
        if (k && map[k] == null) { map[k] = ci; cnt++; }
      });
      if (map.name != null && (map.base != null || map.gross != null || map.net != null || map.meal != null) && cnt > best.count) {
        best = { row: r, map: map, count: cnt };
      }
    }
    return best;
  }
  function payRowsFromAoa(aoa, headerRow, map) {
    var rows = [];
    function cell(ra, k) { var ci = map[k]; return ci == null ? '' : ra[ci]; }
    for (var r = headerRow + 1; r < aoa.length; r++) {
      var ra = aoa[r] || [];
      var name = payCellStr(cell(ra, 'name'));
      if (!name) continue;
      if (/^(합\s*계|총\s*계|소\s*계|계)$/.test(name)) continue;
      var row = {
        name: name,
        job: payCellStr(cell(ra, 'job')),
        base: payCellNum(cell(ra, 'base')),
        meal: payCellNum(cell(ra, 'meal')),
        family: payCellNum(cell(ra, 'family')),
        duty: payCellNum(cell(ra, 'duty')),
        risk: payCellNum(cell(ra, 'risk')),
        service: payCellNum(cell(ra, 'service')),
        weekly: payCellNum(cell(ra, 'weekly')),
        fixed: payCellBool(cell(ra, 'fixed')),
        hireDate: payCellDate(cell(ra, 'hireDate')),
        leaveDate: payCellDate(cell(ra, 'leaveDate')),
        incomeTax: payCellNum(cell(ra, 'incomeTax')),
        localTax: map.localTax != null ? payCellNum(cell(ra, 'localTax')) : '',
        hasTax: map.incomeTax != null || map.localTax != null,
        ratio: 100, ot: 0, status: '재직',
        note: payCellStr(cell(ra, 'note')),
        srcGross: map.gross != null ? payCellNum(cell(ra, 'gross')) : null,
        srcNet: map.net != null ? payCellNum(cell(ra, 'net')) : null
      };
      if (row.srcGross == null) {
        var anyPay = map.base != null || map.meal != null || map.family != null || map.duty != null || map.risk != null || map.service != null;
        if (anyPay) row.srcGross = row.base + row.meal + row.family + row.duty + row.risk + row.service;
      }
      rows.push(row);
    }
    return rows;
  }

  function payBatchOpt() {
    var b = S.payroll.batch;
    var y = b.insYear;
    if (y !== '2026' && y !== '2027') {
      var yy = String(b.month || '').slice(0, 4);
      y = (yy === '2026' || yy === '2027') ? yy : '2026';
    }
    return { year: y, month: b.month || '', defaultWeekly: num(b.defWeekly) > 0 ? num(b.defWeekly) : 40, defaultFixed: b.defFixed !== false };
  }
  function payBatchCalcs() {
    var opt = payBatchOpt();
    return S.payroll.batch.rows.map(function (r) { return DOC.payrollBatchRowCalc(r, opt); });
  }
  function summarizeBatch(calcs) {
    var t = { base: 0, allow: 0, gap: 0, otPay: 0, gross: 0, ins: 0, tax: 0, deduct: 0, net: 0, srcGross: 0, diff: 0, hasSrc: false };
    calcs.forEach(function (c) {
      t.base += c.base; t.allow += (c.meal + c.family + c.duty + c.risk + c.service); t.gap += c.gap; t.otPay += c.otPay;
      t.gross += c.gross; t.ins += c.insTotal; t.tax += c.incomeTax + c.localTax; t.deduct += c.totalDeduct; t.net += c.net;
      if (c.srcGross != null) { t.srcGross += c.srcGross; t.hasSrc = true; t.diff += (c.gross - c.srcGross); }
    });
    return t;
  }
  function prbNoteOf(c) {
    var parts = [];
    if (c.noEmploymentMsg) parts.push(c.noEmploymentMsg + ' → 0원');
    if (c.status && c.status !== '재직') parts.push(c.status);
    if (c.ratio !== 100) parts.push('일할 ' + c.ratio + '%');
    if (c.otHours > 0) parts.push('연장 ' + c.otHours + 'h');
    if (c.row && c.row.note) parts.push(c.row.note);
    return parts.join(' / ');
  }
  function payrollBatchAoa(calcs) {
    var aoa = [PRB_OUT_COLUMNS.slice()];
    var t = { base: 0, meal: 0, family: 0, duty: 0, risk: 0, service: 0, gap: 0, otPay: 0, gross: 0, pension: 0, health: 0, ltc: 0, employment: 0, incomeTax: 0, localTax: 0, deduct: 0, net: 0 };
    calcs.forEach(function (c, i) {
      aoa.push([i + 1, c.name, c.job, c.base, c.meal, c.family, c.duty, c.risk, c.service, c.gap, c.otPay, c.gross, c.ins.pension, c.ins.health, c.ins.ltc, c.ins.employment, c.incomeTax, c.localTax, c.totalDeduct, c.net, prbNoteOf(c)]);
      t.base += c.base; t.meal += c.meal; t.family += c.family; t.duty += c.duty; t.risk += c.risk; t.service += c.service;
      t.gap += c.gap; t.otPay += c.otPay; t.gross += c.gross; t.pension += c.ins.pension; t.health += c.ins.health; t.ltc += c.ins.ltc;
      t.employment += c.ins.employment; t.incomeTax += c.incomeTax; t.localTax += c.localTax; t.deduct += c.totalDeduct; t.net += c.net;
    });
    if (calcs.length) aoa.push(['합계', '총 ' + calcs.length + '명', '', t.base, t.meal, t.family, t.duty, t.risk, t.service, t.gap, t.otPay, t.gross, t.pension, t.health, t.ltc, t.employment, t.incomeTax, t.localTax, t.deduct, t.net, '']);
    return aoa;
  }
  function payrollBatchTsv(calcs) {
    return payrollBatchAoa(calcs).map(function (r) { return r.join('\t'); }).join('\n');
  }
  function payrollBatchChangeText(calcs) {
    var b = S.payroll.batch;
    var tot = summarizeBatch(calcs);
    var L = [];
    L.push('[' + (b.month || TODAY.slice(0, 7)) + ' 교육공무직 급여 변동 내역 요약]');
    L.push('대상 ' + calcs.length + '명' + (b.sample ? ' (가명 예시 데이터)' : (b.fileName ? ' · 원본 ' + b.fileName : '')));
    L.push('지급 합계 ' + commaJs(tot.gross) + '원' + (tot.hasSrc ? ' (지난달 ' + commaJs(tot.srcGross) + '원 대비 ' + (tot.diff >= 0 ? '+' : '-') + commaJs(Math.abs(tot.diff)) + '원)' : ''));
    L.push('적정임금 보전액 합계 ' + commaJs(tot.gap) + '원 · 연장근로수당 합계 ' + commaJs(tot.otPay) + '원 · 4대보험 합계 ' + commaJs(tot.ins) + '원');
    if ((b.month || TODAY.slice(0, 7)) < '2027-01') L.push('※ 지급 연월 ' + (b.month || TODAY.slice(0, 7)) + ' — 2027. 1. 1. 시행 전이므로 적정임금 보전액은 0원입니다.');
    L.push('');
    var changed = 0;
    calcs.forEach(function (c) {
      var items = [];
      if (c.status && c.status !== '재직') items.push(c.status + (c.status === '신규' ? ' (신규 채용)' : ' (퇴직 처리)'));
      if (c.noEmploymentMsg) items.push(c.noEmploymentMsg + ' — 해당 월 재직기간이 없어 지급 합계 0원');
      if (c.ratio !== 100) items.push('일할 ' + c.ratio + '%');
      if (c.otPay > 0) items.push('연장 ' + c.otHours + '시간 +' + commaJs(c.otPay) + '원 (통상시급 ' + commaJs(c.hourlyForOt) + '원 × 1.5)');
      if (c.gap > 0) items.push('적정임금 보전액 +' + commaJs(c.gap) + '원');
      if (c.srcGross != null && c.gross !== c.srcGross) items.push('지급 합계 ' + commaJs(c.srcGross) + '원 → ' + commaJs(c.gross) + '원 (' + (c.gross > c.srcGross ? '+' : '-') + commaJs(Math.abs(c.gross - c.srcGross)) + '원)');
      if (c.row && c.row.note) items.push('비고: ' + c.row.note);
      if (items.length) { changed++; L.push('· ' + c.name + (c.job ? ' (' + c.job + ')' : '') + ': ' + items.join(' · ')); }
    });
    if (!changed) L.push('· 변동된 직원이 없습니다 (지난달과 동일).');
    L.push('');
    L.push('※ 4대보험은 ' + (calcs[0] ? calcs[0].insYear : '2026') + '년 근로자 요율로 지급 합계에 곱해 계산한 간이 금액이며, 소득세·지방소득세는 원본 파일에 금액이 있을 때만 유지합니다. 실제 고지액·간이세액표를 확인하세요.');
    return L.join('\n');
  }

  function renderPayBatchMap() {
    var box = el('prb-map'); if (!box) return;
    var b = S.payroll.batch;
    if (!b.aoa || !b.headers || !b.headers.length) { box.innerHTML = ''; return; }
    var targets = [['name', '성명 (필수)'], ['job', '직종'], ['base', '기본급'], ['meal', '정액급식비'], ['family', '가족수당'], ['duty', '직무수당'], ['risk', '위험수당'], ['service', '근속수당'], ['gross', '월급여합계(지급 합계)'], ['net', '실수령액'], ['incomeTax', '소득세'], ['localTax', '지방소득세'], ['weekly', '주 소정근로시간'], ['fixed', '기간제 여부'], ['hireDate', '입사일 (신규채용일)'], ['leaveDate', '퇴직일 (마지막 근무일)'], ['note', '비고']];
    var html = '<div class="note-box" style="margin-bottom:8px"><b>열 연결</b> — 머리글에서 자동으로 찾은 열입니다. 다르면 아래에서 직접 바꾸세요(바꾸면 표가 바로 다시 만들어집니다).</div><div class="form-grid cols-4">';
    targets.forEach(function (t) {
      var cur = b.mapping[t[0]];
      html += '<label class="field opt"><span>' + t[1] + '</span><select data-prb-map="' + t[0] + '"><option value="-1">(사용 안 함)</option>' +
        b.headers.map(function (h, i) { return '<option value="' + i + '"' + (cur != null && String(cur) === String(i) ? ' selected' : '') + '>' + esc(h || ('열 ' + (i + 1))) + '</option>'; }).join('') +
        '</select></label>';
    });
    html += '</div>';
    box.innerHTML = html;
  }

  function renderPayrollBatch(rebuildEdit) {
    if (!S.payroll) return;
    var b = S.payroll.batch;
    var calcs = payBatchCalcs();
    var badge = el('prb-badge');
    if (badge) badge.textContent = b.rows.length ? (b.rows.length + '명 · ' + (b.sample ? '가명 예시 데이터' : (b.fileName || '엑셀'))) : '데이터 없음';
    var edit = el('prb-edit-table');
    if (edit && rebuildEdit) {
      if (!b.rows.length) edit.innerHTML = '<tbody><tr><td class="empty" colspan="10">데이터가 없습니다 — 「가명 예시 데이터 불러오기」를 누르거나 지난달 급여 지급내역서를 올리세요.</td></tr></tbody>';
      else {
        edit.innerHTML = '<thead><tr><th>연번</th><th>성명</th><th>직종</th><th>상태</th><th>비율(%)</th><th>연장(h)</th><th class="num">지난달 지급</th><th class="num">이번 달 지급</th><th class="num">증감</th><th>비고</th></tr></thead><tbody>' +
          b.rows.map(function (r, i) {
            var stOpts = ['재직', '신규', '퇴직'].map(function (st) { return '<option value="' + st + '"' + ((r.status || '재직') === st ? ' selected' : '') + '>' + st + '</option>'; }).join('');
            return '<tr>' +
              '<td class="num">' + (i + 1) + '</td>' +
              '<td><b>' + esc(r.name || '') + '</b></td>' +
              '<td>' + esc(r.job || '') + '</td>' +
              '<td><select data-prb-row="' + i + '" data-prb-field="status">' + stOpts + '</select></td>' +
              '<td><input type="number" class="cell-num" min="0" max="100" step="1" data-prb-row="' + i + '" data-prb-field="ratio" value="' + num(r.ratio == null || r.ratio === '' ? 100 : r.ratio) + '"></td>' +
              '<td><input type="number" class="cell-num" min="0" step="0.5" data-prb-row="' + i + '" data-prb-field="ot" value="' + num(r.ot) + '"></td>' +
              '<td class="num">' + (r.srcGross == null ? '-' : commaJs(r.srcGross) + '원') + '</td>' +
              '<td class="num" id="prb-r' + i + '-gross"></td>' +
              '<td class="num" id="prb-r' + i + '-diff"></td>' +
              '<td><input type="text" data-prb-row="' + i + '" data-prb-field="note" value="' + esc(r.note || '') + '" style="min-width:120px"></td>' +
              '</tr>';
          }).join('') + '</tbody>';
      }
    }
    calcs.forEach(function (c, i) {
      var g = el('prb-r' + i + '-gross'); if (g) g.innerHTML = '<b>' + commaJs(c.gross) + '원</b>' + (c.noEmploymentMsg ? ' <span style="display:inline-block;font-size:11px;font-weight:700;padding:1px 6px;border-radius:999px;background:#fdecea;color:#b3261e;border:1px solid #f1b7b1">' + esc(c.noEmploymentMsg) + '</span>' : '');
      var d = el('prb-r' + i + '-diff');
      if (d) {
        if (c.srcGross == null) d.textContent = '-';
        else {
          var df = c.gross - c.srcGross;
          d.textContent = (df === 0 ? '0원' : (df > 0 ? '+' : '−') + commaJs(Math.abs(df)) + '원');
          d.style.color = df > 0 ? '#1b5e9b' : df < 0 ? '#8f5c00' : '';
        }
      }
    });

    var tot = summarizeBatch(calcs);
    var sm = el('prb-summary');
    if (sm) {
      sm.innerHTML = calcs.length ? ('' +
        '<div class="sum-card pay"><span>지급 합계 (' + calcs.length + '명)</span><strong id="prb-gross-total">' + commaJs(tot.gross) + '원</strong><small>기본급 ' + commaJs(tot.base) + ' + 수당 ' + commaJs(tot.allow) + ' + 보전 ' + commaJs(tot.gap) + ' + 연장 ' + commaJs(tot.otPay) + '</small></div>' +
        '<div class="sum-card deduct"><span>지난달 대비</span><strong id="prb-diff-total">' + (tot.hasSrc ? ((tot.diff >= 0 ? '+' : '−') + commaJs(Math.abs(tot.diff)) + '원') : '-') + '</strong><small>지난달 지급 합계 ' + (tot.hasSrc ? commaJs(tot.srcGross) + '원' : '없음') + ' · 적정임금 보전 합계 ' + commaJs(tot.gap) + '원</small></div>' +
        '<div class="sum-card net"><span>4대보험 · 공제 합계</span><strong id="prb-deduct-total">' + commaJs(tot.deduct) + '원</strong><small>4대보험 ' + commaJs(tot.ins) + (tot.tax ? ' + 소득세·지소세 ' + commaJs(tot.tax) : '') + ' · 지급 합계 − 공제 = ' + commaJs(tot.net) + '원</small></div>') : '';
    }
    var gb = el('prb-gross-badge'); if (gb) gb.textContent = calcs.length ? ('지급 합계 ' + commaJs(tot.gross) + '원') : '데이터 없음';

    var out = el('prb-out-table');
    if (out) {
      if (!calcs.length) out.innerHTML = '<tbody><tr><td class="empty" colspan="21">생성된 급여 표가 없습니다.</td></tr></tbody>';
      else {
        var head = '<thead><tr>' + PRB_OUT_COLUMNS.map(function (h, i) { return '<th' + (i >= 3 && i <= 19 ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead>';
        var body = calcs.map(function (c, i) {
          return '<tr>' + [i + 1, c.name, c.job].map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') +
            [c.base, c.meal, c.family, c.duty, c.risk, c.service, c.gap, c.otPay, c.gross, c.ins.pension, c.ins.health, c.ins.ltc, c.ins.employment, c.incomeTax, c.localTax, c.totalDeduct, c.net]
              .map(function (v) { return '<td class="num">' + commaJs(v) + '</td>'; }).join('') +
            '<td>' + esc(prbNoteOf(c)) + '</td></tr>';
        }).join('');
        var sumRow = '<tr class="sum-row"><td>합계</td><td>총 ' + calcs.length + '명</td><td></td>' +
          [tot.base, 0, 0, 0, 0, 0, tot.gap, tot.otPay, tot.gross, 0, 0, 0, 0, 0, 0, tot.deduct, tot.net].map(function (v, i) { return '<td class="num">' + commaJs(v) + '</td>'; }).join('') + '<td></td></tr>';
        out.innerHTML = head + '<tbody>' + body + sumRow + '</tbody>';
      }
    }
    var tsv = el('prb-tsv'); if (tsv) tsv.value = calcs.length ? payrollBatchTsv(calcs) : '';
    var chg = el('prb-change'); if (chg) chg.textContent = calcs.length ? payrollBatchChangeText(calcs) : '데이터를 불러오면 변동 내역이 여기에 표시됩니다.';
    if (b.neis) renderPayrollNeis(calcs);
    else { var nr = el('prb-neis-result'); if (nr) nr.innerHTML = ''; }
  }

  function loadPayrollSample() {
    var b = S.payroll.batch;
    b.sample = true; b.fileName = '가명 예시 데이터'; b.sheetName = ''; b.headers = []; b.aoa = null; b.headerRow = -1; b.mapping = {};
    b.rows = PR.sampleRows.map(function (r) {
      var o = JSON.parse(JSON.stringify(r));
      o.incomeTax = 0; o.localTax = ''; o.hasTax = false;
      o.status = o.status || '재직'; o.ratio = o.ratio == null ? 100 : o.ratio; o.ot = o.ot || 0;
      var full = o.base + o.meal + o.family + o.duty + o.risk + o.service;
      o.srcGross = o.status === '신규' ? 0 : full;
      return o;
    });
    var st = el('prb-file-status');
    if (st) st.innerHTML = '<b>가명 예시 데이터</b> · 7명(모두 가상의 이름·금액) — 상태·비율(%)·연장(h)·비고를 바꿔 보세요.';
    renderPayBatchMap();
    renderPayrollBatch(true);
    toast('가명 예시 7명을 불러왔습니다.');
  }
  function clearPayrollBatch() {
    var b = S.payroll.batch;
    b.sample = false; b.fileName = ''; b.sheetName = ''; b.headers = []; b.aoa = null; b.headerRow = -1; b.mapping = {}; b.rows = []; b.neis = null;
    var st = el('prb-file-status'); if (st) st.innerHTML = '';
    var ns = el('prb-neis-status'); if (ns) ns.innerHTML = '';
    var nc = el('prb-neis-cols'); if (nc) nc.innerHTML = '';
    renderPayBatchMap();
    renderPayrollBatch(true);
  }
  function handlePayrollFile(file) {
    if (!file) return;
    readFileU8(file, function (u8) {
      try {
        var wb = XLSX.read(u8, { type: 'array', cellDates: true });
        var sheetName = wb.SheetNames[0];
        var aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, raw: true, defval: '' });
        var det = detectPayHeader(aoa);
        if (det.row < 0) { toast('머리글(성명·기본급 등)을 찾지 못했습니다. 다른 시트·파일인지 확인하세요.', 'err'); return; }
        var headers = (aoa[det.row] || []).map(function (c) { return String(c == null ? '' : c).replace(/\s+/g, ' ').trim(); });
        var b = S.payroll.batch;
        b.sample = false; b.fileName = file.name; b.sheetName = sheetName; b.aoa = aoa; b.headerRow = det.row; b.headers = headers;
        b.mapping = det.map;
        b.rows = payRowsFromAoa(aoa, det.row, b.mapping);
        renderPayBatchMap();
        renderPayrollBatch(true);
        var mapped = Object.keys(b.mapping).filter(function (k) { return b.mapping[k] != null; }).map(function (k) { return PRB_FIELD_LABEL[k] || k; }).join(', ');
        var st = el('prb-file-status');
        if (st) st.innerHTML = '<b>' + esc(file.name) + '</b> · 시트 「' + esc(sheetName) + '」 · 머리글 ' + (det.row + 1) + '행 · <b>' + b.rows.length + '명</b> 인식 · 연결된 열: ' + esc(mapped);
        if (!b.rows.length) toast('급여 행을 찾지 못했습니다. 열 연결을 확인하세요.', 'err');
        else toast(b.rows.length + '명의 급여 행을 읽었습니다.');
      } catch (e) { console.error(e); toast('엑셀을 읽는 중 문제가 생겼습니다: ' + e.message, 'err'); }
    });
  }
  function payrollBatchOptChange(field, val) {
    var b = S.payroll.batch;
    if (field === 'month') b.month = val;
    else if (field === 'insYear') b.insYear = val;
    else if (field === 'defWeekly') b.defWeekly = val === '' ? 40 : Number(val);
    else if (field === 'defFixed') b.defFixed = !!val;
    renderPayrollBatch(false);
  }
  function payrollBatchRowChange(idx, field, val) {
    var row = S.payroll.batch.rows[idx]; if (!row) return;
    if (field === 'ratio') row.ratio = val === '' ? 100 : Number(val);
    else if (field === 'ot') row.ot = val === '' ? 0 : Number(val);
    else if (field === 'status') row.status = val;
    else row[field] = val;
    renderPayrollBatch(false);
  }
  function payrollBatchMapChange(key, colIdxStr) {
    var b = S.payroll.batch;
    var col = Number(colIdxStr);
    b.mapping[key] = col < 0 ? null : col;
    b.rows = payRowsFromAoa(b.aoa, b.headerRow, b.mapping);
    renderPayrollBatch(true);
  }
  function copyPayrollTsv() {
    var calcs = payBatchCalcs();
    if (!calcs.length) { toast('복사할 급여 표가 없습니다.', 'err'); return; }
    copyText(payrollBatchTsv(calcs)).then(function (ok) { toast(ok ? '엑셀 표(TSV)를 복사했습니다. 엑셀에 붙여 넣으세요.' : '복사에 실패했습니다. TSV 칸에서 직접 선택해 복사하세요.', ok ? '' : 'err'); });
  }
  function downloadPayrollXlsx() {
    var calcs = payBatchCalcs();
    if (!calcs.length) { toast('내려받을 급여 표가 없습니다.', 'err'); return; }
    try {
      var b = S.payroll.batch;
      var changeAoa = payrollBatchChangeText(calcs).split('\n').map(function (l) { return [l]; });
      var u8 = DOC.buildXlsxSheetsU8([
        { name: '급여표', aoa: payrollBatchAoa(calcs), cols: [6, 12, 14, 12, 12, 12, 12, 12, 12, 14, 13, 14, 12, 12, 12, 12, 12, 12, 14, 14, 26] },
        { name: '변동요약', aoa: changeAoa }
      ]);
      if (!u8) { toast('엑셀 생성을 지원하지 않는 환경입니다.', 'err'); return; }
      downloadU8('교육공무직_급여표_' + (b.month || TODAY.slice(0, 7)) + '.xlsx', u8, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      toast('엑셀(.xlsx) 파일을 내려받았습니다.');
    } catch (e) { console.error(e); toast('엑셀 생성 중 문제가 생겼습니다: ' + e.message, 'err'); }
  }

  /* 나이스 대조 */
  function handleNeisFile(file) {
    if (!file) return;
    readFileU8(file, function (u8) {
      try {
        var wb = XLSX.read(u8, { type: 'array', cellDates: true });
        var sheetName = wb.SheetNames[0];
        var aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, raw: true, defval: '' });
        var det = detectPayHeader(aoa);
        if (det.row < 0) { toast('나이스 급여대장에서 머리글(성명·금액)을 찾지 못했습니다.', 'err'); return; }
        var headers = (aoa[det.row] || []).map(function (c) { return String(c == null ? '' : c).replace(/\s+/g, ' ').trim(); });
        var amtCol = det.map.gross != null ? det.map.gross : (det.map.net != null ? det.map.net : (det.map.deduct != null ? det.map.deduct : -1));
        if (amtCol < 0) {
          for (var ci = 0; ci < headers.length; ci++) {
            if (ci === det.map.name) continue;
            var hasNum = false;
            for (var r = det.row + 1; r < Math.min(aoa.length, det.row + 12); r++) { if (payCellNum((aoa[r] || [])[ci]) > 0) { hasNum = true; break; } }
            if (hasNum) { amtCol = ci; break; }
          }
        }
        S.payroll.batch.neis = { fileName: file.name, sheetName: sheetName, aoa: aoa, headerRow: det.row, headers: headers, nameCol: det.map.name, amtCol: amtCol };
        var st = el('prb-neis-status');
        if (st) st.innerHTML = '<b>' + esc(file.name) + '</b> · 시트 「' + esc(sheetName) + '」 · 머리글 ' + (det.row + 1) + '행 — 아래에서 성명 열·금액 열을 확인하세요.';
        renderPayNeisCols();
        renderPayrollBatch(false);
        toast('나이스 급여대장을 읽었습니다.');
      } catch (e) { console.error(e); toast('나이스 급여대장을 읽는 중 문제가 생겼습니다: ' + e.message, 'err'); }
    });
  }
  function renderPayNeisCols() {
    var box = el('prb-neis-cols'); if (!box) return;
    var n = S.payroll.batch.neis;
    if (!n) { box.innerHTML = ''; return; }
    function opts(sel) {
      return n.headers.map(function (h, i) { return '<option value="' + i + '"' + (String(sel) === String(i) ? ' selected' : '') + '>' + esc(h || ('열 ' + (i + 1))) + '</option>'; }).join('');
    }
    box.innerHTML = '<label class="field opt"><span>성명 열</span><select data-prb-neis="nameCol">' + opts(n.nameCol) + '</select></label>' +
      '<label class="field opt"><span>금액 열 (생성 표의 「지급 합계」와 비교)</span><select data-prb-neis="amtCol">' + opts(n.amtCol) + '</select></label>';
  }
  function payrollNeisColChange(field, val) {
    var n = S.payroll.batch.neis; if (!n) return;
    n[field] = Number(val);
    renderPayrollBatch(false);
  }
  function payCleanName(v) {
    return String(v == null ? '' : v).replace(/\s+/g, '').replace(/[*†]/g, '').trim();
  }
  function renderPayrollNeis(calcs) {
    var box = el('prb-neis-result'); if (!box) return;
    var n = S.payroll.batch.neis;
    if (!n) { box.innerHTML = ''; return; }
    var byName = {};
    for (var r = n.headerRow + 1; r < n.aoa.length; r++) {
      var ra = n.aoa[r] || [];
      var nm = payCleanName(ra[n.nameCol]);
      if (!nm) continue;
      if (/^(합\s*계|총\s*계|소\s*계|계)$/.test(nm)) continue;
      var amt = payCellNum(ra[n.amtCol]);
      if (byName[nm] == null) byName[nm] = { amount: amt, count: 1 };
      else { byName[nm].amount += amt; byName[nm].count++; }
    }
    var used = {};
    var rows = [];
    var okCount = 0, badCount = 0, missCount = 0, sumCalc = 0, sumNeis = 0;
    calcs.forEach(function (c) {
      var key = payCleanName(c.name);
      var hit = byName[key];
      if (hit) used[key] = true;
      var neisAmt = hit ? hit.amount : null;
      var diff = hit ? (c.gross - hit.amount) : null;
      var status = !hit ? '나이스에 없음' : (diff === 0 ? '일치' : '불일치');
      if (!hit) missCount++; else if (diff === 0) okCount++; else badCount++;
      if (hit) { sumCalc += c.gross; sumNeis += hit.amount; }
      rows.push({ name: c.name, job: c.job, calc: c.gross, neis: neisAmt, diff: diff, status: status });
    });
    var extra = [];
    Object.keys(byName).forEach(function (k) { if (!used[k]) extra.push(k); });
    var html = '<div class="banner ' + (badCount + missCount === 0 ? 'ok' : 'warn') + '" id="prb-neis-summary"><b>대조 결과:</b> 일치 ' + okCount + '명 · 불일치 ' + badCount + '명 · 나이스에 없음 ' + missCount + '명' + (extra.length ? ' · 생성 표에 없는 이름 ' + extra.length + '명(' + esc(extra.join(', ')) + ')' : '') + ' — 비교 금액은 생성 표의 <b>지급 합계</b> 기준입니다.</div>';
    html += '<div class="table-scroll"><table class="grid-table" id="prb-neis-table"><thead><tr><th>성명</th><th>직종</th><th class="num">생성 표 지급 합계</th><th class="num">나이스 금액</th><th class="num">차액</th><th>판정</th></tr></thead><tbody>' +
      rows.map(function (x) {
        var cls = x.status === '일치' ? '' : 'neis-bad';
        return '<tr class="' + cls + '"' + (cls ? ' style="background:#fdecea"' : '') + '><td><b>' + esc(x.name) + '</b></td><td>' + esc(x.job || '') + '</td><td class="num">' + commaJs(x.calc) + '원</td><td class="num">' + (x.neis == null ? '-' : commaJs(x.neis) + '원') + '</td><td class="num">' + (x.diff == null ? '-' : (x.diff === 0 ? '0원' : (x.diff > 0 ? '+' : '−') + commaJs(Math.abs(x.diff)) + '원')) + '</td><td><b>' + esc(x.status) + '</b></td></tr>';
      }).join('') +
      (rows.length ? '<tr class="sum-row"><td colspan="2">비교 합계 (' + okCount + '명 일치 기준 아님 — 일치한 ' + (okCount + badCount) + '명)</td><td class="num">' + commaJs(sumCalc) + '원</td><td class="num">' + commaJs(sumNeis) + '원</td><td class="num">' + (sumCalc - sumNeis === 0 ? '0원' : (sumCalc - sumNeis > 0 ? '+' : '−') + commaJs(Math.abs(sumCalc - sumNeis)) + '원') + '</td><td></td></tr>' : '') +
      '</tbody></table></div>';
    box.innerHTML = html;
  }

  /* ---------- 탭5-3 연차·퇴직금 ---------- */
  function payrollLfChange(field, val) {
    var lf = S.payroll.lf;
    if (['hourlyRate', 'weeklyHours', 'workDays', 'dailyHours', 'unusedDays', 'avgWageTotal', 'avgDays', 'ordinaryDailyHours'].indexOf(field) >= 0) lf[field] = (val === '' || val == null) ? '' : Number(val);
    else if (field === 'useAdequate') lf[field] = !!val;
    else lf[field] = val;
    /* 같은 키를 쓰는 입력칸(예: 주 소정근로시간 — 연차·퇴직금 공통)을 서로 맞춘다 */
    qsa('#tab-payroll [data-lf="' + field + '"]').forEach(function (inp) {
      if (inp === document.activeElement) return;
      if (inp.type === 'checkbox') inp.checked = !!lf[field];
      else if (inp.value !== String(lf[field] == null ? '' : lf[field])) inp.value = lf[field] == null ? '' : lf[field];
    });
    renderLeaveRetire();
  }
  function renderLeaveRetire() {
    if (!S.payroll) return;
    var c = DOC.leaveRetireCalc(S.payroll.lf);
    lastLeaveCalc = c;
    var lb = el('lf-leave-badge'); if (lb) lb.textContent = '적용 시급 ' + commaJs(c.hourly) + '원';
    var lr = el('lf-leave-result');
    if (lr) {
      var lh = '<div class="summary-cards">' +
        '<div class="sum-card net"><span>연차휴가미사용수당 (원 단위 절사)</span><strong id="lf-leave-pay">' + commaJs(c.leavePay) + '원</strong><small>' + commaJs(c.hourly) + '원 × ' + c.dailyAvg + '시간 × ' + c.unusedDays + '일</small></div>' +
        '<div class="sum-card pay"><span>적용 통상시급</span><strong id="lf-leave-rate">' + commaJs(c.hourly) + '원</strong><small>' + (c.adequateApplied ? '입력 시급 ' + commaJs(c.rateIn) + '원 < 12,626원 → 적정임금 적용' : (c.useAdequate ? '입력 시급이 적정임금(12,626원) 이상 → 입력 시급 적용' : '적정임금 미반영 — 입력 시급 그대로 적용')) + '</small></div>' +
        '<div class="sum-card deduct"><span>1일 평균 근로시간</span><strong id="lf-leave-daily">' + c.dailyAvg + '시간</strong><small>' + (c.dailyHoursInput > 0 ? '직접 입력' : '주 ' + c.weeklyHours + '시간 ÷ ' + c.workDays + '일 (소수점 둘째자리에서 반올림)') + '</small></div>' +
        '</div>' +
        '<div class="banner info" id="lf-leave-formula"><b>산정:</b> ' + commaJs(c.hourly) + '원 × ' + c.dailyAvg + '시간(1일 평균 근로시간) × ' + c.unusedDays + '일 = <b>' + commaJs(c.leavePay) + '원</b> (원 단위 절사) · 연차휴가는 청구권을 먼저 보장한 뒤 미사용분을 보상하며 <b>퇴직일로부터 14일 이내</b> 지급합니다. 적정임금 보전액은 통상임금에 해당하므로 시간외근로수당·연차휴가미사용수당 산정 기준 시급은 12,626원입니다(2027. 1. 1.부터).</div>';
      lr.innerHTML = lh;
    }
    var rb = el('lf-retire-badge');
    if (rb) { rb.textContent = c.eligible ? '지급 대상' : '지급 대상 아님'; rb.style.background = c.eligible ? '#e9f6ee' : '#fff3d1'; rb.style.color = c.eligible ? '#1b7a3d' : '#8f5c00'; }
    var rr = el('lf-retire-result');
    if (!rr) return;
    var rh = '';
    rh += '<div class="validation-list" style="margin-bottom:10px">' +
      '<div class="v-item ' + (c.hasPeriod ? (c.yearOk ? 'ok' : 'warn') : 'err') + '"><span class="v-ico">' + (c.yearOk ? '✓' : '!') + '</span><div><b>① 계속근로 1년 이상</b><small>' + (c.hasPeriod ? (c.months + '개월' + (c.remDays ? ' ' + c.remDays + '일' : '') + ' (' + commaJs(c.days) + '일) — ' + (c.yearOk ? '충족' : '1년 미만')) : '계속근로 시작일·종료일을 입력하세요') + '</small></div></div>' +
      '<div class="v-item ' + (c.hoursOk ? 'ok' : 'warn') + '"><span class="v-ico">' + (c.hoursOk ? '✓' : '!') + '</span><div><b>② 4주 평균 1주 소정근로시간 15시간 이상</b><small>주 ' + c.weeklyAvg + '시간 — ' + (c.hoursOk ? '충족' : '15시간 미만') + '</small></div></div>' +
      '</div>';
    if (c.eligible) {
      rh += '<div class="banner ok" id="lf-retire-banner"><b>퇴직금 지급 대상</b> — 계속근로 ' + commaJs(c.days) + '일(' + c.months + '개월' + (c.remDays ? ' ' + c.remDays + '일' : '') + ') · 4주 평균 주 ' + c.weeklyAvg + '시간(15시간 이상). 두 요건을 모두 충족합니다. 계속근로 1년에 대해 1일 평균임금 30일분.</div>';
    } else {
      var why = !c.hasPeriod ? '계속근로 시작일·종료일을 입력하세요.' : (!c.yearOk ? '계속근로기간이 ' + c.months + '개월' + (c.remDays ? ' ' + c.remDays + '일' : '') + '로 1년 미만입니다.' : '') + (!c.hoursOk ? ' 4주 평균 1주 소정근로시간이 ' + c.weeklyAvg + '시간으로 15시간 미만입니다.' : '');
      rh += '<div class="banner info" id="lf-retire-banner"><b>퇴직금 지급 대상 아님</b> — ' + esc(why) + ' 지급 요건은 계속근로 1년 이상 <b>그리고</b> 4주 평균 1주 소정근로시간 15시간 이상을 모두 충족해야 합니다.</div>';
    }
    rh += '<div class="summary-cards cols-2x">' +
      '<div class="sum-card pay"><span>1일 평균임금 (평균임금)</span><strong id="lf-avg-daily">' + commaJs(Math.floor(c.avgDaily)) + '원</strong><small>' + (c.avgTotal > 0 ? '퇴직 전 3개월 임금 총액 ' + commaJs(c.avgTotal) + '원 ÷ ' + c.avgDays + '일' : '3개월 임금 총액을 입력하면 계산합니다') + '</small></div>' +
      '<div class="sum-card pay"><span>1일 통상임금</span><strong id="lf-ordinary-daily">' + commaJs(Math.floor(c.ordinaryDaily)) + '원</strong><small>' + commaJs(c.hourly) + '원 × ' + c.ordinaryDailyHours + '시간(1일 통상임금 산정 시간)</small></div>' +
      '<div class="sum-card deduct"><span>적용 1일 임금 (큰 금액)</span><strong id="lf-base-daily">' + commaJs(Math.floor(c.baseDaily)) + '원</strong><small>' + (c.useOrdinary ? '통상임금이 평균임금보다 큼 → 통상임금 적용(근로기준법 제2조)' : (c.avgTotal > 0 ? '평균임금 ≥ 통상임금 → 평균임금 적용' : '평균임금 미입력 → 통상임금으로 계산')) + '</small></div>' +
      '<div class="sum-card net"><span>예상 퇴직금</span><strong id="lf-severance">' + commaJs(c.severance) + '원</strong><small>' + (c.eligible ? commaJs(Math.floor(c.baseDaily)) + '원 × 30일 × ' + commaJs(c.days) + '일 ÷ 365' : '지급 요건 미충족 — 0원') + '</small></div>' +
      '</div>';
    rh += '<p class="hint">퇴직금 = 1일 평균임금(또는 그보다 큰 1일 통상임금) × 30일 × (계속근로일수 ÷ 365). 퇴직금은 퇴직일로부터 14일 이내 지급이 원칙이며, DC형은 연 임금총액의 1/12을 적립합니다. 계속근로기간은 종료일(퇴직일)을 포함한 달력상 개월로 판정합니다(예: 2027-01-01~12-31 = 12개월). 1일 평균임금은 퇴직 전 3개월간 지급된 임금 총액 ÷ 그 기간의 총일수이며, 3개월 총일수를 비우면 퇴직일 직전 3개월 달력 일수(자동 ' + c.autoAvgDays + '일)로 계산합니다.</p>';
    rr.innerHTML = rh;
  }

  function switchPayrollSub(sub) {
    if (!S.payroll) return;
    S.payroll.sub = sub;
    qsa('#pr-subnav .chip').forEach(function (c) { c.classList.toggle('active', c.getAttribute('data-pr-sub') === sub); });
    qsa('#tab-payroll .subpanel[data-pr-sub]').forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-pr-sub') !== sub); });
  }

  function bindPayrollEvents() {
    var panel = el('tab-payroll');
    if (!panel) return;
    function handleField(tg) {
      var f = tg.getAttribute('data-pf'); if (f) { payrollFieldChange(f, readInput(tg)); return true; }
      var lf = tg.getAttribute('data-lf'); if (lf) { payrollLfChange(lf, readInput(tg)); return true; }
      var bf = tg.getAttribute('data-prb'); if (bf) { payrollBatchOptChange(bf, readInput(tg)); return true; }
      var rf = tg.getAttribute('data-prb-row'); if (rf != null) { payrollBatchRowChange(Number(rf), tg.getAttribute('data-prb-field'), readInput(tg)); return true; }
      if (tg.hasAttribute('data-prb-map')) { payrollBatchMapChange(tg.getAttribute('data-prb-map'), tg.value); return true; }
      var nc = tg.getAttribute('data-prb-neis'); if (nc) { payrollNeisColChange(nc, tg.value); return true; }
      return false;
    }
    panel.addEventListener('change', function (ev) {
      var tg = ev.target; if (!tg || !tg.getAttribute) return;
      if (tg.id === 'prb-file') { handlePayrollFile(tg.files && tg.files[0]); return; }
      if (tg.id === 'prb-neis-file') { handleNeisFile(tg.files && tg.files[0]); return; }
      if (tg.tagName === 'INPUT' && (tg.type === 'text' || tg.type === 'number')) return;
      if (tg.tagName === 'TEXTAREA') return;
      handleField(tg);
    });
    panel.addEventListener('input', function (ev) {
      var tg = ev.target; if (!tg || !tg.getAttribute) return;
      if (tg.tagName === 'SELECT' || tg.type === 'checkbox' || tg.type === 'date' || tg.type === 'month' || tg.type === 'file') return;
      if (tg.tagName === 'TEXTAREA') return;
      handleField(tg);
    });
    panel.addEventListener('click', function (ev) {
      var tg = ev.target.closest ? ev.target.closest('button') : null;
      if (!tg) return;
      if (tg.hasAttribute('data-pr-sub')) { switchPayrollSub(tg.getAttribute('data-pr-sub')); return; }
      if (tg.hasAttribute('data-pr-wk')) {
        S.payroll.one.weeklyHours = Number(tg.getAttribute('data-pr-wk'));
        syncPayrollOneInputs(['weeklyHours']);
        renderPayrollOne();
        return;
      }
      switch (tg.id) {
        case 'pr-copy-slip': copyText(payrollSlipText(lastPayrollCalc)).then(function (ok) { toast(ok ? '급여 명세 요약을 복사했습니다.' : '복사에 실패했습니다.', ok ? '' : 'err'); }); break;
        case 'pr-print-slip': printPayrollSlip(); break;
        case 'prb-sample': loadPayrollSample(); break;
        case 'prb-clear': clearPayrollBatch(); break;
        case 'prb-copy-tsv': copyPayrollTsv(); break;
        case 'prb-dl-xlsx': downloadPayrollXlsx(); break;
        case 'prb-copy-change': { var ct = el('prb-change') ? el('prb-change').textContent : ''; copyText(ct).then(function (ok) { toast(ok ? '변동 내역 요약을 복사했습니다.' : '복사에 실패했습니다.', ok ? '' : 'err'); }); break; }
        default: break;
      }
    });
  }

  /* =====================================================================
     탭6 — 2027 공정수당·연차수당·주휴수당 계산기 (통합 계산 · 주휴일 판정 · 핵심 지침)
     · 입력값을 localStorage에 저장하지 않는다(공통 학교정보만 유지).
     ===================================================================== */
  var AG = D.ALLOWANCE_GUIDE;
  var ALLOW_DAY_KO = ['월', '화', '수', '목', '금', '토', '일'];
  var ALLOW_EXIT_LABEL = { expire: '계약 만료(1년 미만 기간제)', resign: '중도 사직(1년 미만 계약)', resign_long: '1년 이상 계약 중 임의 사직', convert: '1년 이상 장기계약 전환·퇴직금 지급 대상', excluded: '그 밖의 비대상(무기계약·대체인력 등)' };
  var lastAllowCalc = null, lastWeekCalc = null;

  function defaultAllowance() {
    return {
      sub: 'one',
      one: {
        start: '2027-01-01', end: '2027-06-30', weeklyHours: 40, workDays: 5,
        orgType: 'institution', exitReason: 'expire', payMode: 'hourly',
        currentHourly: 10700, currentMonthly: '', unusedDays: '',
        empForm: 'monthly', senior: false, hist: [], segs: []
      },
      weekly: {
        start: '2027-01-04', end: '2027-01-10', hours: [3, 3, 3, 3, 3, 0, 0],
        absentDays: 0, keptThroughHoliday: true, nextWeekWork: false, orgType: 'institution',
        hourlyRate: 10700, useAdequate: true, avg4w: '', avg4wTouched: false
      }
    };
  }
  function alField(label, key, opt) {
    opt = opt || {};
    var v = S.allowance.one[key]; if (v == null) v = '';
    var cls = 'field ' + (opt.opt ? 'opt' : 'req') + (opt.span ? ' span-' + opt.span : '');
    var attrs = opt.attrs || '';
    if (opt.select) return '<label class="' + cls + '"><span>' + label + '</span><select data-af="' + key + '"' + attrs + '>' + prOpts(opt.select, v) + '</select></label>';
    return '<label class="' + cls + '"><span>' + label + '</span><input type="' + (opt.type || 'number') + '" data-af="' + key + '" value="' + esc(v) + '"' + (opt.ph ? ' placeholder="' + esc(opt.ph) + '"' : '') + attrs + '></label>';
  }
  function alWField(label, key, opt) {
    opt = opt || {};
    var v = S.allowance.weekly[key]; if (v == null) v = '';
    var cls = 'field ' + (opt.opt ? 'opt' : 'req');
    var attrs = opt.attrs || '';
    if (opt.select) return '<label class="' + cls + '"><span>' + label + '</span><select data-wf="' + key + '"' + attrs + '>' + prOpts(opt.select, v) + '</select></label>';
    return '<label class="' + cls + '"><span>' + label + '</span><input type="' + (opt.type || 'number') + '" data-wf="' + key + '" value="' + esc(v) + '"' + (opt.ph ? ' placeholder="' + esc(opt.ph) + '"' : '') + attrs + '></label>';
  }

  function allowanceShellHtml() {
    var dayInputs = ALLOW_DAY_KO.map(function (d, i) {
      return '<label class="field opt"><span>' + d + '요일 (시간)</span><input type="number" min="0" max="12" step="0.5" data-wf="h' + i + '" value="' + num(S.allowance.weekly.hours[i]) + '"></label>';
    }).join('');
    return '' +
      '<div class="year-badge-row" id="al-year-badges"><span class="year-badge y2027">적용 연도: 2027년 기준</span><span class="year-badge">2027년 최저임금 10,700원 · 적정임금 시급 12,626원</span><span class="year-badge">보수 참고값은 2026년 기준</span></div>' +
      '<div class="subtabs" id="al-subnav">' +
      '  <button type="button" class="chip active" data-al-sub="one">1 한 명 통합 계산기</button>' +
      '  <button type="button" class="chip" data-al-sub="weekly">2 주휴일·주휴수당 판정기</button>' +
      '  <button type="button" class="chip" data-al-sub="guide">3 핵심 지침 한눈에 정리</button>' +
      '</div>' +

      /* ---------- 6-1 통합 계산 ---------- */
      '<div class="subpanel" data-al-sub="one" id="al-panel-one">' +
      '  <div class="card">' +
      '    <div class="card-head"><h2><span class="step-no">6</span>2027 공정수당 · 적정임금 · 연차수당 · 초단시간 주휴수당 한 번에 계산</h2><span class="count-badge" id="al-one-badge"></span></div>' +
      '    <p class="hint">근거: <b>' + esc(AG.basis) + '</b>. 2027년 최저임금 <b>10,700원</b>(' + esc(AG.minWageNotice) + ') · 2027년 적정임금 <b>시급 12,626원</b>(최저임금의 118%, 월 209시간 <b>2,638,830원</b>). 입력값은 서버로 전송·저장되지 않고 이 브라우저 안에서만 계산됩니다.</p>' +
      '    <div class="form-grid cols-4">' +
             alField('계약 시작일', 'start', { type: 'date' }) +
             alField('계약 종료일 (종료일 포함 달력 계산)', 'end', { type: 'date' }) +
             alField('주 소정근로시간 (시간)', 'weeklyHours', { attrs: ' min="0" max="52" step="1"' }) +
             alField('1주 근로일수 (일)', 'workDays', { attrs: ' min="1" max="7" step="1"' }) +
             alField('기관 / 학교 구분 (초단시간 적용 시기)', 'orgType', { select: [['institution', '기관 — 초단시간 2027. 1. 1.부터'], ['school', '학교 — 초단시간 2027. 3. 1.부터']] }) +
             alField('고용·급여 형태', 'empForm', { select: [['monthly', '월급제 기간제'], ['daily', '일급제·일용 대체인력'], ['ultra', '초단시간 기간제'], ['lecturer', '정규 교원 결원 시간강사(확인 필요)'], ['outsourced', '위탁·용역(비대상)'], ['indefinite', '무기계약·1년 이상(비대상)']] }) +
             alField('퇴직 사유', 'exitReason', { select: [['expire', '계약 만료 (1년 미만 기간제 — 공정수당 대상)'], ['resign', '중도 사직 (1년 미만 계약 — 실제 근무기간 구간 지급)'], ['resign_long', '1년 이상 계약 중 임의 사직 (공정수당 미지급)'], ['convert', '1년 이상 장기계약 전환·퇴직금 지급 대상 (공정수당 미지급)']] }) +
             alField('현재 임금 입력 방식', 'payMode', { select: [['hourly', '시급 입력 (현재 시급)'], ['monthly', '월 정액임금 직접 입력 (최저임금 산입 항목 합계)']] }) +
             alField('미사용 연차일수 (일)', 'unusedDays', { opt: true, attrs: ' min="0" step="0.5"' }) +
             alField('현재 시급 (원 — 시급 방식)', 'currentHourly', { opt: true, attrs: ' min="0" step="10"' }) +
             alField('월 정액임금 (원 — 월 방식: 기본급+근속수당+정액급식비+직무수당)', 'currentMonthly', { opt: true, attrs: ' min="0" step="1000"', ph: '예: 2,334,500' }) +
      '    </div>' +
      '    <div class="check-grid">' +
      '      <label class="check-line-block"><input type="checkbox" data-af="senior"' + (S.allowance.one.senior ? ' checked' : '') + '><span><b>정년퇴직 후 재취업 만 60세 이상 단기근로자</b><small>직접고용 1년 미만이면 공정수당 지급 대상입니다(일률 비대상 아님 — 고용형태·기간 확인).</small></span></label>' +
      '    </div>' +
      '    <p class="hint">현재 시급(또는 월 정액임금)은 <b>최저임금 산입 항목</b>(기본급·근속수당·정액급식비·직무수당) 기준입니다. 가족수당·정기상여금·명절휴가비·맞춤형복지비는 산입하지 않습니다. 주 15시간 미만은 초단시간으로 주휴·연차수당을 별도 계산합니다. <b>고용형태 판정:</b> ‘무기계약·1년 이상(비대상)’은 무기계약직 선택이며, 1년 이상 기간제 계약은 계약 기간(12개월 이상)으로 자동 판정합니다 — 공정수당은 비대상, 적정임금은 대상입니다. 공정수당·적정임금·초단시간 주휴수당은 <b>서로 종속되지 않게 항목별로 독립 판정</b>합니다.</p>' +
      '    <div id="al-period-note"></div>' +
      '  </div>' +
      '  <div class="card" id="al-prior-card">' +
      '    <h2><span class="step-no">6</span>이전 계약 이력 · 기지급 공정수당 차감 <small class="muted">(선택 — 아래 이력 표 한 곳에만 입력)</small></h2>' +
      '    <p class="hint">동일 기관(학교)에서 연내 2회 이상 채용된 경우 연도별 근로계약 기간을 합산합니다(기관 1. 1.~12. 31., 학교 3. 1.~2월 말 — 2027회계연도 한정 2026회계연도와 걸친 경우 2027회계연도에 합산). 합산 후 남은 일은 <b>30일을 1개월로 환산</b>합니다.</p>' +
      '    <h3>이전 계약 이력 (같은 달 반복 채용 · 연내 재채용 · 동일 교육청 타교 경력 합산)</h3>' +
      '    <p class="hint">같은 달에 여러 번 단기 채용된 경우(예: 1일 + 1일 채용, 1차 이미 지급) 이전 계약을 <b>아래 표의 행</b>으로 추가하세요. <b>1개월 미만 일할 계산</b>은 (이전 계약 합산 일수 + 이번 계약 일수)와 근로시간(일수 가중평균)으로 <b>총 공정수당을 먼저 계산한 뒤 기지급액 합계를 차감</b>합니다. <b>학교/기관명</b>을 적으면 동일 교육청 내 타교 경력도 합산합니다. 이전 계약기간과 기지급 공정수당은 이 표에만 입력합니다.</p>' +
      '    <div class="table-scroll"><table class="grid-table" id="al-hist-table"><thead><tr><th>학교/기관명</th><th>계약 시작일</th><th>계약 종료일</th><th>일수 (날짜 비우면)</th><th>주 소정근로시간</th><th>기지급액 (원)</th><th></th></tr></thead><tbody id="al-hist-body"></tbody></table></div>' +
      '    <div class="btn-row" style="margin-top:6px"><button type="button" class="btn sm" id="al-hist-add">＋ 이전 계약 이력 추가</button></div>' +
      '    <h3 style="margin-top:14px">계약 도중 소정근로시간 변경 (구간별 — 선택)</h3>' +
      '    <p class="hint">계약기간 중 주 소정근로시간이 바뀌면 구간별(시작~종료, 주 시간)로 추가하세요. 구간이 있으면 <b>일수 가중평균 근로시간</b>으로 시간 비례·합산에 반영합니다(예: 3.1~4.30 주 20시간 + 5.1~6.30 주 40시간).</p>' +
      '    <div class="table-scroll"><table class="grid-table" id="al-seg-table"><thead><tr><th>구간 시작일</th><th>구간 종료일</th><th>주 소정근로시간 (시간)</th><th></th></tr></thead><tbody id="al-seg-body"></tbody></table></div>' +
      '    <div class="btn-row" style="margin-top:6px"><button type="button" class="btn sm" id="al-seg-add">＋ 시간 변경 구간 추가</button></div>' +
      '    <div id="al-one-result"></div>' +
      '  </div>' +
      '</div>' +

      /* ---------- 6-2 주휴일 판정 ---------- */
      '<div class="subpanel hidden" data-al-sub="weekly" id="al-panel-weekly">' +
      '  <div class="card">' +
      '    <div class="card-head"><h2><span class="step-no">6</span>주휴일·주휴수당 판정기</h2><span class="count-badge" id="al-weekly-badge"></span></div>' +
      '    <p class="hint">「근로기준법」 제55조 — 사용자는 근로자에게 1주에 평균 1회 이상의 유급휴일(주휴일, 통상 일요일)을 보장해야 하며, <b>① 1주 소정근로시간 15시간 이상 ② 1주 소정근로일 개근 ③ 주휴일까지 근로관계 유지</b>를 모두 충족하면 주휴수당(1일 평균 근로시간 × 적정임금 반영 통상시급)이 발생합니다.</p>' +
      '    <div class="form-grid cols-4">' +
             alWField('해당 주 시작일', 'start', { type: 'date' }) +
             alWField('해당 주 종료일', 'end', { type: 'date' }) +
             alWField('결근일수 (0 = 1주 개근)', 'absentDays', { attrs: ' min="0" max="7" step="1"' }) +
             alWField('기관 / 학교 구분 (초단시간 적용 시기)', 'orgType', { select: [['institution', '기관 — 2027. 1. 1.부터'], ['school', '학교 — 2027. 3. 1.부터']] }) +
             alWField('시급 (원)', 'hourlyRate', { attrs: ' min="0" step="10"' }) +
             '<label class="field req"><span>4주 평균 1주 소정근로시간 (시간 — 비우면 이번 주 합계와 자동 연동)</span><input type="number" min="0" max="52" step="0.1" data-wf="avg4w" value="' + num(S.allowance.weekly.avg4w === '' || S.allowance.weekly.avg4w == null ? S.allowance.weekly.hours.reduce(function (a, b) { return a + num(b); }, 0) : S.allowance.weekly.avg4w) + '"></label>' +
      '    </div>' +
      '    <p class="hint">법정 주휴수당의 15시간 요건은 해당 주만이 아니라 <b>4주 평균 1주 소정근로시간 15시간 이상</b>으로 판정합니다(직전 4주 또는 계약기간이 4주 미만이면 해당 기간). ‘4주 평균’ 칸을 비우면 이번 주 합계가 그대로 들어가고, 직접 고치면 그 값을 씁니다.</p>' +
      '    <div class="form-grid cols-4">' + dayInputs + '</div>' +
      '    <div class="check-grid">' +
      '      <label class="check-line-block"><input type="checkbox" data-wf="keptThroughHoliday"' + (S.allowance.weekly.keptThroughHoliday ? ' checked' : '') + '><span><b>주휴일(통상 일요일)까지 근로관계 유지</b><small>2027-01-04~01-10 예시: 다음 주 근무가 없어도 주휴일까지 재직이면 발생</small></span></label>' +
      '      <label class="check-line-block"><input type="checkbox" data-wf="nextWeekWork"' + (S.allowance.weekly.nextWeekWork ? ' checked' : '') + '><span><b>다음 주에도 근무 예정 (참고)</b><small>주휴일까지 재직이면 다음 주 근무가 없어도 주휴수당은 발생합니다</small></span></label>' +
      '      <label class="check-line-block"><input type="checkbox" data-wf="useAdequate"' + (S.allowance.weekly.useAdequate ? ' checked' : '') + '><span><b>적정임금(시급 12,626원) 반영</b><small>시급이 12,626원보다 낮으면 12,626원 적용</small></span></label>' +
      '    </div>' +
      '    <div class="banner info" id="al-wk-total"></div>' +
      '    <div id="al-weekly-result"></div>' +
      '  </div>' +
      '</div>' +

      /* ---------- 6-3 핵심 지침 ---------- */
      '<div class="subpanel hidden" data-al-sub="guide" id="al-panel-guide">' +
      '  <div class="card">' +
      '    <h2><span class="step-no">6</span>핵심 지침 한눈에 정리 <small class="muted">(공정수당 · 적정임금 · 연차미사용수당 · 주휴수당)</small></h2>' +
      '    <p class="hint">지급 대상 · 시기 · 함정 포인트를 카드로 정리했습니다. 카드를 누르면 접거나 펼칠 수 있습니다.</p>' +
      '    <div id="al-guide-cards"></div>' +
      '  </div>' +
      '</div>';
  }

  function renderAllowanceOne() {
    if (!S.allowance) return;
    var c = DOC.allowanceCalc(S.allowance.one);
    lastAllowCalc = c;
    var ab = el('al-one-badge');
    if (ab) ab.textContent = c.valid ? (c.allow.eligible ? '공정수당 ' + commaJs(c.allow.amount) + '원' : '공정수당 대상 아님') + ' · ' + c.months + '개월' + (c.remDays ? ' ' + c.remDays + '일' : '') : '기간 미입력';
    var orgLabel = c.orgType === 'school' ? '학교(초단시간 2027. 3. 1.)' : '기관(초단시간 2027. 1. 1.)';
    var pn = el('al-period-note');
    if (pn) {
      if (!c.valid) pn.innerHTML = '<div class="banner err" id="al-period-banner"><b>계약 시작일·종료일을 확인하세요.</b> 종료일이 시작일보다 빠르거나 비어 있습니다.</div>';
      else pn.innerHTML = '<div class="banner info" id="al-period-banner"><b>계약기간 ' + c.months + '개월' + (c.remDays ? ' ' + c.remDays + '일' : '') + '</b> (총 ' + commaJs(c.totalDays) + '일 · 종료일 포함 달력 계산) · 주 ' + c.weekly + '시간' + (c.segNote ? ' (' + esc(c.segNote) + ')' : '') + ' · 1주 ' + c.workDays + '일 · 1일 평균 <b>' + c.dailyAvg + '시간</b> · 월 임금 산정시간 <b>' + commaJs(c.monthlyHours) + '시간</b> · ' + orgLabel + ' · 퇴직 사유: ' + esc(ALLOW_EXIT_LABEL[c.exitReason] || c.exitReason) + (c.hasPrior ? ' · 연내 합산 ' + c.combinedMonths + '개월 ' + c.combinedDays + '일' + (c.histDays > 0 ? '(이전 계약 이력 ' + c.histDays + '일 포함)' : '') : '') + '</div>';
    }
    var box = el('al-one-result'); if (!box) return;
    var a = c.allow, ad = c.adequate, lv = c.leave, ul = c.ultra;
    var ultraTotal = ul.isUltra && ul.applied && !ul.excluded ? (ul.weeklyPay + ul.leavePay) : 0;
    var ultraSmall = !ul.isUltra ? '주 ' + c.weekly + '시간 — 주 15시간 이상(초단시간 아님)' : (ul.excluded ? ul.excludeReason : (ul.applied ? '주휴 ' + commaJs(ul.weeklyPay) + ' + 연차 ' + commaJs(ul.leavePay) + ' (' + (c.orgType === 'school' ? '학교 2027. 3. 1.' : '기관 2027. 1. 1.') + ')' : '적용 시기 전 — ' + (c.orgType === 'school' ? '학교 2027. 3. 1.' : '기관 2027. 1. 1.') + '부터(참고 금액)'));
    var allowSmall = a.eligible ? ((a.status === 'check' ? a.checkNote + ' · ' : '') + (a.badge ? a.badge + ' · ' : '') + a.bracket + (a.hasPrior ? ' · 연내 합산 ' + c.combinedMonths + '개월 ' + c.combinedDays + '일' : '')) : a.reason;
    var html = '<div class="summary-cards cols-2x">' +
      '<div class="sum-card pay"><span>1) 공정수당 (1년 미만 기간제)</span><strong id="al-allow">' + (a.eligible ? commaJs(a.amount) + '원' : '0원') + '</strong><small>' + esc(allowSmall) + '</small></div>' +
      '<div class="sum-card deduct"><span>2) 2027년 적정임금 보전액 (월)</span><strong id="al-gap">' + (ad.applicable ? commaJs(ad.gap) + '원' : '해당 없음') + '</strong><small>' + (ad.applicable ? '적정임금 월 ' + commaJs(ad.adequateMonthly) + '원(12,626원 × ' + commaJs(ad.monthlyHours) + '시간) vs 현재 월 정액임금 ' + commaJs(ad.curMonthly) + '원' + (ad.checkNote ? ' · ' + ad.checkNote : '') : esc(ad.reason || '비대상 또는 현재 임금 미입력')) + '</small></div>' +
      '<div class="sum-card net"><span>3) 연차휴가미사용수당</span><strong id="al-leave">' + commaJs(lv.pay) + '원</strong><small>' + commaJs(lv.hourly) + '원 × ' + lv.dailyAvg + '시간 × ' + lv.unusedDays + '일 (10원 미만 절사)</small></div>' +
      '<div class="sum-card ' + (ultraTotal > 0 ? 'pay' : 'deduct') + '"><span>4) 초단시간 주휴·연차수당</span><strong id="al-ultra">' + (ultraTotal > 0 ? commaJs(ultraTotal) + '원' : '해당 없음') + '</strong><small>' + esc(ultraSmall) + '</small></div>' +
      '</div>';

    var bracketRows = (D.FAIR.allowanceTable || []).map(function (r) {
      var on = a.eligible && a.bracket === r.label;
      return '<tr' + (on ? ' class="eligible"' : '') + '><td>' + esc(r.label) + '</td><td class="num">' + commaJs(r.amount) + '원' + (on ? ' ◀ 현재' : '') + '</td></tr>';
    }).join('');
    html += '<div class="detail-box" id="al-detail-allow">' +
      '<h3>1) 공정수당 — ' + (a.eligible ? (a.status === 'check' ? '기관 지침 별도 확인(조건 충족 시 대상)' : '지급 대상') : '지급 대상 아님') + '</h3>' +
      (a.eligible
        ? '<div class="banner ' + (a.status === 'check' ? 'warn' : 'ok') + '" id="al-allow-banner"><b>' + (a.status === 'check' ? '⚠ 기관 지침 별도 확인(조건 충족 시 대상) — ' : '') + esc(a.bracket) + ' — ' + commaJs(a.amount) + '원</b>' + (a.badge ? '<br><b>판정:</b> ' + esc(a.badge) : '') + '<br>산정: ' + esc(a.calc) + ((a.hasPrior || a.paidPrev > 0) ? '<br>연내 합산 ' + c.combinedMonths + '개월 ' + c.combinedDays + '일' + (c.histDays > 0 ? ' (이전 계약 이력 ' + c.histDays + '일 · 기지급 ' + commaJs(c.histPaid) + '원 포함' + (c.hist.length ? ' · ' + esc(c.hist.map(function (h) { return (h.school || '기관 미입력') + ' ' + h.days + '일'; }).join(', ')) : '') + ')' : '') + ' · 합산 총액 ' + commaJs(a.totalAmount) + '원 − 기지급 차감 ' + commaJs(a.paidPrev) + '원 → 이번 지급 ' + commaJs(a.amount) + '원' : '') + '<br>지급 시기: 퇴직 후 14일 이내 지급 원칙(계약 만료 시 일시 지급 · 임금 아님 · 소득세법상 퇴직소득)</div>'
        : '<div class="banner ' + (a.status === 'invalid' ? 'err' : 'info') + '" id="al-allow-banner"><b>공정수당: ' + esc(a.reason) + '</b></div>') +
      '<div class="table-scroll"><table class="grid-table" id="al-bracket-table"><thead><tr><th>근무기간 (1주 40시간 기준)</th><th class="num">공정수당</th></tr></thead><tbody>' + bracketRows + '</tbody></table></div>' +
      '<p class="hint">지급 대상: 공공부문에 <b>직접고용된 계약기간 1년 미만 기간제 노동자</b>(일급제·월급제 대체인력, 하루짜리 일용근로자, 정년퇴직 후 재취업한 만 60세 이상 단기근로자 포함 — 고용형태 확인). 비대상: 무기계약직 · 1년 이상 계약자(중도 임의사직 포함) · 위탁·용역업체 소속(프리랜서 3.3% 등) · 2026. 12. 31. 이전 퇴직자. 정규 교원 결원 시간강사 등은 ‘기관 지침 별도 확인(조건 충족 시 대상)’으로 표시하며 금액 계산을 막지 않습니다. (초)단시간은 소정근로시간 비례(원단위 절사) · 1개월 미만은 382,000원을 달력상 총일수(마지막 근무일이 속한 달의 총일수) 기준 계약 일수만큼 일할 · 방학은 근무기간에 포함 · 동일 기관(학교) 연내 2회 이상 채용은 계약기간 합산(30일 = 1개월). 퇴직 시점이 2027. 1. 1. 이후인 기간제 노동자부터 적용하며, 2026. 12. 31.이 마지막 근무일이면 미대상입니다.</p></div>';

    html += '<div class="detail-box" id="al-detail-adequate"><h3>2) 2027년 적정임금 보전액 <small class="muted">(공정수당과 독립 판정)</small></h3>' +
      (ad.applicable
        ? '<div class="banner ' + (ad.gap > 0 ? 'warn' : 'ok') + '" id="al-gap-banner"><b>' + (ad.gap > 0 ? '보전액 월 ' + commaJs(ad.gap) + '원' : '적정임금 이상 — 보전액 없음') + '</b>' + (ad.checkNote ? ' · ⚠ ' + esc(ad.checkNote) : '') + '<br>적정임금 월액 = 12,626원 × ' + commaJs(ad.monthlyHours) + '시간 = <b>' + commaJs(ad.adequateMonthly) + '원</b> · 현재 월 정액임금 ' + commaJs(ad.curMonthly) + '원(시급 환산 ' + commaJs(ad.curHourlyEquiv) + '원) → 보전액 <b>' + commaJs(ad.gap) + '원</b><br>산입: 기본급·근속수당·정액급식비·직무수당 / 제외: 가족수당·정기상여금·명절휴가비·맞춤형복지비 · 보전액은 통상임금에 해당 → 통상시급 ' + commaJs(ad.effHourly) + '원</div>'
        : '<div class="banner info" id="al-gap-banner"><b>적정임금: ' + esc(ad.reason || '현재 임금(시급 또는 월 정액임금)을 입력하면 보전액을 계산합니다.') + '</b></div>') +
      '<p class="hint">대상: 공공부문 직접고용 기간제 노동자 중 월 정액임금이 당해연도 적정임금(최저임금의 118%)에 미치지 못하는 자(1년 미만 여부 무관 · 1년 이상 계약자도 대상, 무기계약직·위탁·용역은 비대상) · 2027. 1. 1.부터 적용(학교·기관 동일) · 임금 지급일에 급여와 함께 지급 · 1유형 초과 직종 해당 없음 · 근속수당 요건 충족 시 감액·미적용 가능 · 시급이 12,626원을 초과하면 보전 대상 아님.</p></div>';

    html += '<div class="detail-box" id="al-detail-leave"><h3>3) 연차휴가미사용수당</h3>' +
      '<div class="banner info" id="al-leave-banner"><b>' + commaJs(lv.hourly) + '원 × ' + lv.dailyAvg + '시간 × ' + lv.unusedDays + '일 = ' + commaJs(lv.pay) + '원</b><br>적정임금(또는 더 높은 해당 시급) × 1일 평균 근로시간(1주 소정근로시간 ' + c.weekly + '시간 ÷ 1주 근로일수 ' + c.workDays + '일 = ' + lv.dailyAvg + '시간, 소수점 둘째자리에서 반올림) × 미사용 일수 · 10원 미만 절사(지침 예시 방식) · 연차휴가 청구권을 먼저 보장한 뒤 미사용분을 보상하며 퇴직일로부터 14일 이내 지급합니다.</div></div>';

    html += '<div class="detail-box" id="al-detail-ultra"><h3>4) 초단시간(주 15시간 미만) 주휴수당 · 연차수당 <small class="muted">(독립 판정)</small></h3>';
    if (!ul.isUltra) html += '<div class="banner info" id="al-ultra-banner"><b>주 15시간 이상 — 초단시간 대상이 아닙니다.</b> 주휴수당은 「주휴일·주휴수당 판정기」에서 판정하세요(초단시간 주휴·연차수당 지침은 주 15시간 미만 기간제에 적용됩니다).</div>';
    else if (ul.excluded) html += '<div class="banner info" id="al-ultra-banner"><b>초단시간 주휴·연차수당: ' + esc(ul.excludeReason) + '</b> — 이 고용형태는 이 지침의 초단시간 주휴·연차수당 적용 대상에서 제외됩니다.</div>';
    else html += '<div class="banner ' + (ul.applied ? 'ok' : 'warn') + '" id="al-ultra-banner"><b>' + (ul.applied ? '적용 대상 기간 — ' : '아직 적용 시기 전 — ') + (c.orgType === 'school' ? '학교 2027. 3. 1.' : '기관 2027. 1. 1.') + '부터</b><br>' +
      '주휴수당 = ' + commaJs(ul.rate) + '원 × ' + ul.dailyAvg + '시간(1주 ' + c.weekly + '시간 ÷ ' + c.workDays + '일, 소수점 둘째자리에서 반올림) = <b>' + commaJs(ul.weeklyPay) + '원</b> (10원 미만 절사)<br>' +
      '연차수당 = ' + commaJs(ul.rate) + '원 × ' + ul.dailyAvg + '시간 × ' + lv.unusedDays + '일 = <b>' + commaJs(ul.leavePay) + '원</b>' +
      (ul.applied ? '' : '<br>계약 종료일(' + U.fmtK(c.end) + ')이 적용일(' + U.fmtK(ul.applyFrom) + ') 이전이라 아직 이 지침에 따른 주휴·연차수당은 적용되지 않습니다(참고 금액).') +
      (ul.ownRate ? '<br>시급이 적정임금보다 높아 본인 시급을 적용했습니다.' : '<br>시급이 12,626원보다 낮아 적정임금 12,626원을 적용했습니다.') + '</div>';
    if (ul.isUltra && !ul.excluded) html += '<div class="banner warn" id="al-ultra-verify"><b>' + esc(ul.verifyNote) + '</b> — 초단시간 주휴·연차수당의 세부 지급 요건(기관 2027. 1. 1. / 학교 2027. 3. 1. 적용, 1개월 개근 등)은 원문 대조가 필요한 사항으로 임의로 단정하지 않습니다. 지급 전 강원특별자치도교육청 세부 지침 원문을 확인하세요.</div>';
    html += '<p class="hint">적용 대상: 근로계약을 체결한 초단시간 노동자(무기계약직 초단시간 제외) · 적용시기: 기관 2027. 1. 1. / 학교 2027. 3. 1.부터 산정 · 주휴수당은 임금 지급일에 정기 지급 · 동일교·타교에서 추가 초단시간 근로계약을 맺은 경우 소정근로시간을 합산하여 산정.</p></div>';

    if (c.retire && c.retire.show) {
      var rt = c.retire;
      html += '<div class="detail-box" id="al-retire-card"><h3>5) 퇴직금 지급 요건 — 1년 이상 계약자 별도 확인</h3>' +
        '<div class="validation-list" style="margin-bottom:10px">' +
        '<div class="v-item ' + (rt.yearOk ? 'ok' : 'warn') + '"><span class="v-ico">' + (rt.yearOk ? '✓' : '!') + '</span><div><b>① 계속근로 1년 이상</b><small>' + (rt.yearOk ? '계약기간 ' + c.months + '개월' + (c.remDays ? ' ' + c.remDays + '일' : '') + (c.combinedMonths >= 12 && c.months < 12 ? ' · 연내 합산 ' + c.combinedMonths + '개월 ' + c.combinedDays + '일' : '') + ' — 충족' : '1년 미만 — 미충족') + '</small></div></div>' +
        '<div class="v-item ' + (rt.hoursOk ? 'ok' : 'warn') + '"><span class="v-ico">' + (rt.hoursOk ? '✓' : '!') + '</span><div><b>② 4주 평균 1주 소정근로시간 15시간 이상</b><small>주 ' + rt.weekly + '시간 — ' + (rt.hoursOk ? '충족' : '15시간 미만') + '</small></div></div>' +
        '</div>' +
        '<div class="banner ' + (rt.eligible ? 'ok' : 'warn') + '" id="al-retire-banner"><b>퇴직금 ' + (rt.eligible ? '지급 요건 충족 — 지급 대상' : '지급 요건 미충족 또는 확인 필요') + '</b> — 계속근로 1년 이상' + (rt.directHire ? '' : ' · ' + esc(rt.reason)) + ' 및 4주 평균 15시간 이상을 모두 충족해야 합니다. 금액은 탭 5 퇴직금 계산기에서 계산하세요(1일 평균임금 × 30일 × 계속근로일수 ÷ 365, 통상임금이 크면 통상임금 적용).</div>' +
        '<div class="btn-row" style="margin-top:6px"><button type="button" class="btn sm primary" id="al-go-retire" data-al-go="retire">🧮 탭 5 퇴직금 계산기로 이동</button></div></div>';
    }
    box.innerHTML = html;
  }

  function renderAllowanceWeekly() {
    if (!S.allowance) return;
    var c = DOC.weeklyHolidayCalc(S.allowance.weekly);
    lastWeekCalc = c;
    var badge = el('al-weekly-badge');
    if (badge) { badge.textContent = c.eligible ? '주휴수당 발생' : '주휴수당 미발생'; badge.style.background = c.eligible ? '#e9f6ee' : '#fff3d1'; badge.style.color = c.eligible ? '#1b7a3d' : '#8f5c00'; }
    var tot = el('al-wk-total');
    if (tot) tot.innerHTML = '<b>주 소정근로시간 ' + c.weekly + '시간</b> (1주 근로일 ' + c.workDays + '일 · 1일 평균 ' + c.dailyAvg + '시간 참고) · 4주 평균 <b>' + c.avg4w + '시간</b>' + (c.avg4wManual ? ' (직접 입력)' : ' (이번 주 합계 연동)') + ' · 단시간 주휴시간 <b>' + c.holidayHours + '시간</b>(주 시간 ÷ 40 × 8)' + (c.holidayIso ? ' · 주휴일(일요일) <b>' + U.fmtKD(c.holidayIso) + '</b>' : '') + (c.hasRange && c.weekLen < 7 ? ' · ⚠ 근로관계 기간 ' + c.weekLen + '일(7일 미만)' : (c.hasRange && c.weekLen !== 7 ? ' · 입력 기간 ' + c.weekLen + '일(월~일 7일 권장)' : ''));
    var box = el('al-weekly-result'); if (!box) return;
    function vItem(ok, title, small) { return '<div class="v-item ' + (ok ? 'ok' : 'warn') + '"><span class="v-ico">' + (ok ? '✓' : '!') + '</span><div><b>' + title + '</b><small>' + small + '</small></div></div>'; }
    var html = '';
    if (!c.hasRange) html += '<div class="banner err" id="al-weekly-verdict"><b>주 시작일·종료일을 입력하세요.</b> 종료일이 시작일보다 빠르거나 비어 있습니다.</div>';
    else if (c.eligible) html += '<div class="banner ok" id="al-weekly-verdict"><b>법정 주휴수당 발생 — ' + commaJs(c.pay) + '원</b> (' + commaJs(c.rate) + '원 × ' + c.holidayHours + '시간 · 10원 미만 절사). ' + (c.nextWeekWork ? '다음 주 근무 예정까지 확인되었습니다.' : '다음 주 근무 예정이 없어도 주휴일까지 근로관계가 유지되어 발생합니다.') + '</div>';
    else {
      var why = [];
      if (!c.over7) why.push('근로관계 기간 ' + c.weekLen + '일로 7일 미만(1주일 이상 근로관계 유지 필요)');
      if (!c.over15) why.push('4주 평균 주 소정근로시간 ' + c.avg4w + '시간으로 15시간 미만(이번 주 ' + c.weekly + '시간)');
      if (!c.fullAttendance) why.push('결근 ' + c.absentDays + '일로 1주 개근 아님');
      if (!c.kept) why.push('주휴일(' + (c.holidayIso ? U.fmtK(c.holidayIso) : '일요일') + ')까지 근로관계 미유지');
      html += '<div class="banner err" id="al-weekly-verdict"><b>법정 주휴수당 미발생</b> — ' + esc(why.join(' · ')) + '. 근로관계 7일 이상 · 4주 평균 15시간 이상 · 1주 소정근로일 개근 · 주휴일까지 근로관계 유지 요건을 모두 충족해야 합니다.</div>';
    }
    html += '<div class="validation-list" style="margin-bottom:10px">' +
      vItem(c.over7, '⓪ 근로관계 7일 이상', c.hasRange ? ('입력 기간 ' + c.weekLen + '일 — ' + (c.over7 ? '7일 이상' : '7일 미만(법정 주휴수당 미발생 · 일용/단기 별도 지침 확인)')) : '기간 미입력') +
      vItem(c.over15, '① 4주 평균 1주 소정근로시간 15시간 이상', '4주 평균 ' + c.avg4w + '시간(이번 주 ' + c.weekly + '시간) — ' + (c.over15 ? '충족' : '15시간 미만')) +
      vItem(c.fullAttendance, '② 1주 소정근로일 개근', '결근 ' + c.absentDays + '일 — ' + (c.fullAttendance ? '개근' : '결근 있음')) +
      vItem(c.kept, '③ 주휴일까지 근로관계 유지', (c.holidayIso ? '주휴일 ' + U.fmtKD(c.holidayIso) + ' — ' : '') + (c.kept ? '재직 유지' : '근로관계 종료')) +
      '</div>';
    if (c.hasRange && !c.over7) html += '<div class="banner warn" id="al-weekly-7day"><b>⚠ 근로관계 기간 ' + c.weekLen + '일 — 7일 미만</b> — 법정 주휴수당은 1주일(7일) 이상 근로관계가 유지되어야 발생합니다. 7일 미만이면 법정 주휴수당은 발생하지 않으며, 일용·단기근로자에게 별도 지침이 있는 경우 해당 지침을 확인하세요.</div>';
    if (c.eligible) html += '<div class="banner info" id="al-weekly-formula"><b>산정:</b> ' + commaJs(c.rate) + '원(통상시급' + (c.useAdequate && c.rate > c.rateIn ? ' — 적정임금 반영' : '') + ') × ' + c.holidayHours + '시간 = <b>' + commaJs(c.pay) + '원</b> (10원 미만 절사)<br><b>주휴시간 = 주 소정근로시간 ' + c.weekly + '시간 ÷ 40 × 8 = ' + c.holidayHours + '시간</b> (근로기준법 시행령 [별표 2] — 4주간 총 소정근로시간 ÷ 4주간 통상근로자 총 소정근로일수 20일 = 주 소정근로시간 ÷ 5) (참고: 기존 1일 평균 주÷일수 = ' + c.dailyAvg + '시간) · 주휴수당은 근로계약상 임금 지급일에 정기 지급합니다.</div>';
    html += '<div class="banner info" id="al-weekly-example"><b>경계 사례:</b> 2027-01-04(월)~2027-01-10(일) 주 15시간(3시간×5일) 개근 — 다음 주 근무가 없어도 주휴일인 2027-01-10(일요일)까지 근로관계가 유지되면 주휴수당이 발생합니다(12,626원 × 3시간 = 37,870원). 반대로 주휴일 전에 근로관계가 끝나면(예: 2027-01-08 금요일 종료) 발생하지 않습니다. 해당 주만 14시간이어도 4주 평균이 15시간 이상이면 대상이고, 해당 주만 16시간이어도 4주 평균이 15시간 미만이면 초단시간(법정 주휴 미발생)으로 판정합니다.</div>';
    if (c.isUltra) html += '<div class="banner ' + (c.ultraApplied ? 'warn' : 'info') + '" id="al-weekly-ultra"><b>초단시간(4주 평균 15시간 미만):</b> 근로기준법상 법정 주휴수당은 발생하지 않습니다. 다만 2027년 「교육공무직 공정수당 및 적정임금 등 지급 요령」에 따라 ' + (c.orgType === 'school' ? '학교 2027. 3. 1.' : '기관 2027. 1. 1.') + '부터 초단시간 주휴수당이 별도로 적용됩니다(무기계약직 초단시간 제외) — ' + commaJs(c.rate) + '원 × ' + c.dailyAvg + '시간 = <b>' + commaJs(c.ultraWeekly) + '원</b>' + (c.ultraApplied ? '' : ' (아직 적용 시기 전 — 참고 금액)') + '.<br><b>' + esc(c.ultraVerifyNote) + '</b> — 기관 2027. 1. 1. / 학교 2027. 3. 1. 적용, 1개월 개근 등 세부 지급 요건은 원문 대조가 필요한 사항으로 임의로 단정하지 않습니다. 지급 전 강원특별자치도교육청 세부 지침 원문을 확인하세요.</div>';
    html += '<p class="hint">주휴수당 = 단시간 주휴시간(주 소정근로시간 ÷ 40 × 8) × 통상시급(적정임금 반영 시 12,626원 이상). 「적정임금 반영」을 끄면 입력 시급을 그대로 사용합니다. 결근이 1일이라도 있으면 그 주는 미발생입니다. 4주 평균 주 소정근로시간은 직전 4주(계약기간이 4주 미만이면 해당 기간) 기준이며, 비우면 이번 주 합계로 자동 계산합니다.</p>';
    box.innerHTML = html;
  }

  function renderAllowanceGuide() {
    var box = el('al-guide-cards'); if (!box) return;
    var FAIR = D.FAIR || {};
    var html = '<div class="banner info"><b>근거:</b> ' + esc(AG.basis) + '<br>2027년 최저임금 ' + commaJs(AG.minWage2027) + '원(' + esc(AG.minWageNotice) + ') · 적정임금 시급 ' + commaJs(AG.adequateHourly2027) + '원(최저임금의 118%) · 전일제(월 209시간) ' + commaJs(AG.adequateMonthly2027) + '원</div>';
    html += AG.cards.map(function (card) {
      return '<details class="salary-details guide-card" open data-guide="' + card.id + '"><summary>' + card.icon + ' ' + esc(card.title) + '</summary>' +
        '<div class="table-scroll"><table class="grid-table guide-table"><tbody>' +
        card.rows.map(function (r) { return '<tr><th style="width:20%">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') +
        '</tbody></table></div></details>';
    }).join('');
    var t1 = '<div class="table-scroll"><table class="grid-table" id="al-guide-bracket"><thead><tr><th>근무기간(1주 40시간 기준)</th><th class="num">공정수당</th></tr></thead><tbody>' + (FAIR.allowanceTable || []).map(function (r) { return '<tr><td>' + esc(r.label) + '</td><td class="num">' + commaJs(r.amount) + '원</td></tr>'; }).join('') + '</tbody></table></div>';
    var t2 = '<div class="table-scroll"><table class="grid-table" id="al-guide-jobrates"><thead><tr><th>직종</th><th>구분</th><th class="num">최저임금 해당 항목 총액</th><th class="num">적정임금</th><th class="num">보전액</th></tr></thead><tbody>' + Object.keys(FAIR.jobRates || {}).map(function (k) { var r = FAIR.jobRates[k]; return '<tr><td>' + esc(k) + '</td><td>' + esc(r.type) + '</td><td class="num">' + commaJs(r.base) + '</td><td class="num">' + commaJs(r.adequate) + '</td><td class="num">' + (r.gap ? commaJs(r.gap) : '없음') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    html += '<details class="salary-details guide-card" open data-guide="tables"><summary>📊 참고 표 — 2027년 공정수당 지급표 · 직종별 적정임금 보전액 (2026년 보수 기준)</summary>' +
      '<h3>2027년 공정수당 지급표 (1주 40시간 기준)</h3>' + t1 +
      '<h3>직종별 적정임금 보전액 (2026년 보수 기준, 근속수당 미적용 시, 월 기준)</h3>' + t2 +
      '<p class="hint">세부 지급 요령 원문(학교지원과-14484, 2026. 12. 16.)의 표를 축약한 참고값입니다. 실제 지급 전 원문과 최신 보수표를 확인하세요.</p></details>';
    box.innerHTML = html;
  }

  function switchAllowanceSub(sub) {
    if (!S.allowance) return;
    S.allowance.sub = sub;
    qsa('#al-subnav .chip').forEach(function (c) { c.classList.toggle('active', c.getAttribute('data-al-sub') === sub); });
    qsa('#tab-allowance .subpanel[data-al-sub]').forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-al-sub') !== sub); });
  }
  function renderAllowHistRows() {
    var body = el('al-hist-body'); if (!body || !S.allowance) return;
    var rows = S.allowance.one.hist || [];
    if (!rows.length) { body.innerHTML = '<tr><td colspan="7" class="empty">이전 계약 이력이 없습니다 — ‘＋ 이전 계약 이력 추가’를 누르세요.</td></tr>'; return; }
    body.innerHTML = rows.map(function (h, i) {
      return '<tr>' +
        '<td><input type="text" data-hist-row="' + i + '" data-hist-field="school" value="' + esc(h.school || '') + '" placeholder="예: ○○초등학교" style="min-width:110px"></td>' +
        '<td><input type="date" data-hist-row="' + i + '" data-hist-field="start" value="' + esc(h.start || '') + '"></td>' +
        '<td><input type="date" data-hist-row="' + i + '" data-hist-field="end" value="' + esc(h.end || '') + '"></td>' +
        '<td><input type="number" class="cell-num" min="0" step="1" data-hist-row="' + i + '" data-hist-field="days" value="' + (h.days === '' || h.days == null ? '' : num(h.days)) + '"></td>' +
        '<td><input type="number" class="cell-num" min="0" max="52" step="1" data-hist-row="' + i + '" data-hist-field="weekly" value="' + (h.weekly === '' || h.weekly == null ? '' : num(h.weekly)) + '"></td>' +
        '<td><input type="number" class="cell-num" min="0" step="10" data-hist-row="' + i + '" data-hist-field="paid" value="' + (h.paid === '' || h.paid == null ? '' : num(h.paid)) + '"></td>' +
        '<td><button type="button" class="btn xs" data-hist-del="' + i + '">✕ 삭제</button></td></tr>';
    }).join('');
  }
  function renderAllowSegRows() {
    var body = el('al-seg-body'); if (!body || !S.allowance) return;
    var rows = S.allowance.one.segs || [];
    if (!rows.length) { body.innerHTML = '<tr><td colspan="4" class="empty">시간 변경 구간이 없습니다 — 없으면 위 ‘주 소정근로시간’을 그대로 씁니다.</td></tr>'; return; }
    body.innerHTML = rows.map(function (s, i) {
      return '<tr>' +
        '<td><input type="date" data-seg-row="' + i + '" data-seg-field="start" value="' + esc(s.start || '') + '"></td>' +
        '<td><input type="date" data-seg-row="' + i + '" data-seg-field="end" value="' + esc(s.end || '') + '"></td>' +
        '<td><input type="number" class="cell-num" min="0" max="52" step="1" data-seg-row="' + i + '" data-seg-field="weekly" value="' + (s.weekly === '' || s.weekly == null ? '' : num(s.weekly)) + '"></td>' +
        '<td><button type="button" class="btn xs" data-seg-del="' + i + '">✕ 삭제</button></td></tr>';
    }).join('');
  }
  function allowanceHistChange(idx, field, val) {
    var row = S.allowance.one.hist[idx]; if (!row) return;
    if (field === 'days' || field === 'weekly' || field === 'paid') row[field] = (val === '' || val == null) ? '' : Number(val);
    else row[field] = val;
    renderAllowanceOne();
  }
  function allowanceSegChange(idx, field, val) {
    var row = S.allowance.one.segs[idx]; if (!row) return;
    if (field === 'weekly') row[field] = (val === '' || val == null) ? '' : Number(val);
    else row[field] = val;
    renderAllowanceOne();
  }
  function goAllowToRetire() {
    var a = S.allowance.one;
    if (a.start) S.payroll.lf.start = a.start;
    if (a.end) S.payroll.lf.end = a.end;
    if (num(a.weeklyHours) > 0) S.payroll.lf.weeklyHours = num(a.weeklyHours);
    switchTab('payroll'); switchPayrollSub('retire');
    qsa('#tab-payroll [data-lf]').forEach(function (inp) {
      var k = inp.getAttribute('data-lf');
      if (inp.type === 'checkbox') inp.checked = !!S.payroll.lf[k];
      else inp.value = S.payroll.lf[k] == null ? '' : S.payroll.lf[k];
    });
    renderLeaveRetire();
    toast('탭 5 퇴직금 계산기로 계약 기간·주 소정근로시간을 옮겼습니다.');
  }
  function allowanceFieldChange(field, val) {
    var a = S.allowance.one;
    if (['weeklyHours', 'workDays', 'currentHourly', 'currentMonthly', 'unusedDays'].indexOf(field) >= 0) a[field] = (val === '' || val == null) ? '' : Number(val);
    else if (field === 'senior') a[field] = !!val;
    else a[field] = val;
    renderAllowanceOne();
  }
  function allowanceWeeklyChange(field, val) {
    var w = S.allowance.weekly;
    if (field.indexOf('h') === 0 && field.length === 2) {
      w.hours[Number(field.charAt(1))] = (val === '' || val == null) ? 0 : Number(val);
      if (!w.avg4wTouched) {
        var sum = w.hours.reduce(function (a2, b) { return a2 + num(b); }, 0);
        var av = qs('#tab-allowance [data-wf="avg4w"]');
        if (av && av !== document.activeElement) av.value = sum;
      }
    }
    else if (field === 'absentDays') w.absentDays = (val === '' || val == null) ? 0 : Number(val);
    else if (field === 'hourlyRate') w.hourlyRate = (val === '' || val == null) ? '' : Number(val);
    else if (field === 'avg4w') {
      if (val === '' || val == null) { w.avg4w = ''; w.avg4wTouched = false; }
      else { w.avg4w = Number(val); w.avg4wTouched = true; }
    }
    else if (field === 'keptThroughHoliday' || field === 'nextWeekWork' || field === 'useAdequate') w[field] = !!val;
    else w[field] = val;
    renderAllowanceWeekly();
  }
  function bindAllowanceEvents() {
    var panel = el('tab-allowance'); if (!panel) return;
    function handle(tg) {
      var af = tg.getAttribute('data-af'); if (af) { allowanceFieldChange(af, readInput(tg)); return true; }
      var wf = tg.getAttribute('data-wf'); if (wf) { allowanceWeeklyChange(wf, readInput(tg)); return true; }
      var hr = tg.getAttribute('data-hist-row'); if (hr != null) { allowanceHistChange(Number(hr), tg.getAttribute('data-hist-field'), readInput(tg)); return true; }
      var sr = tg.getAttribute('data-seg-row'); if (sr != null) { allowanceSegChange(Number(sr), tg.getAttribute('data-seg-field'), readInput(tg)); return true; }
      return false;
    }
    panel.addEventListener('change', function (ev) {
      var tg = ev.target; if (!tg || !tg.getAttribute) return;
      if (tg.tagName === 'INPUT' && (tg.type === 'text' || tg.type === 'number')) return;
      handle(tg);
    });
    panel.addEventListener('input', function (ev) {
      var tg = ev.target; if (!tg || !tg.getAttribute) return;
      if (tg.tagName === 'SELECT' || tg.type === 'checkbox' || tg.type === 'date') return;
      handle(tg);
    });
    panel.addEventListener('click', function (ev) {
      var tg = ev.target.closest ? ev.target.closest('button') : null;
      if (!tg) return;
      if (tg.hasAttribute('data-al-sub')) { switchAllowanceSub(tg.getAttribute('data-al-sub')); return; }
      if (tg.id === 'al-hist-add') { S.allowance.one.hist.push({ school: '', start: '', end: '', days: '', weekly: '', paid: '' }); renderAllowHistRows(); renderAllowanceOne(); return; }
      if (tg.hasAttribute('data-hist-del')) { S.allowance.one.hist.splice(Number(tg.getAttribute('data-hist-del')), 1); renderAllowHistRows(); renderAllowanceOne(); return; }
      if (tg.id === 'al-seg-add') { S.allowance.one.segs.push({ start: '', end: '', weekly: '' }); renderAllowSegRows(); renderAllowanceOne(); return; }
      if (tg.hasAttribute('data-seg-del')) { S.allowance.one.segs.splice(Number(tg.getAttribute('data-seg-del')), 1); renderAllowSegRows(); renderAllowanceOne(); return; }
      if (tg.hasAttribute('data-al-go')) { goAllowToRetire(); return; }
    });
  }

  /* =====================================================================
     초기화
     ===================================================================== */
  function switchTab(tab) {
    S.tab = tab;
    qsa('.main-tab').forEach(function (b) {
      var on = b.getAttribute('data-tab') === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    el('tab-teacher').classList.toggle('hidden', tab !== 'teacher');
    el('tab-staff').classList.toggle('hidden', tab !== 'staff');
    var nbPanel = el('tab-neulbom');
    if (nbPanel) nbPanel.classList.toggle('hidden', tab !== 'neulbom');
    var subPanel = el('tab-substitute');
    if (subPanel) subPanel.classList.toggle('hidden', tab !== 'substitute');
    var prPanel = el('tab-payroll');
    if (prPanel) prPanel.classList.toggle('hidden', tab !== 'payroll');
    var alPanel = el('tab-allowance');
    if (alPanel) alPanel.classList.toggle('hidden', tab !== 'allowance');
    try { history.replaceState(null, '', tab === 'staff' ? '#staff' : tab === 'neulbom' ? '#neulbom' : tab === 'substitute' ? '#substitute' : tab === 'payroll' ? '#payroll' : tab === 'allowance' ? '#allowance' : '#teacher'); } catch (e) { /* ignore */ }
  }

  function init() {
    S.teacher = defaultTeacher();
    S.staff = defaultStaff();
    S.neulbom = defaultNeulbom();
    S.substitute = defaultSubstitute();
    S.payroll = defaultPayroll();
    S.allowance = defaultAllowance();
    loadInstitution();
    loadSchoolInfo();

    el('tab-teacher').innerHTML = teacherShellHtml();
    el('tab-staff').innerHTML = staffShellHtml();
    el('tab-neulbom').innerHTML = neulbomShellHtml();
    el('tab-substitute').innerHTML = substituteShellHtml();
    if (el('tab-payroll')) el('tab-payroll').innerHTML = payrollShellHtml();
    if (el('tab-allowance')) el('tab-allowance').innerHTML = allowanceShellHtml();

    /* 읍면동 옵션 */
    var areaSel = el('cls-area');
    if (areaSel) areaSel.innerHTML = areaSelectOptionsHtml(S.teacher.city, S.teacher.area);
    /* 직종 옵션 */
    var jobSel = el('s-job');
    if (jobSel) jobSel.innerHTML = staffJobOptionsHtml(S.staff.jobGroup, S.staff.job);
    var reqEl = el('s-req');
    if (reqEl) reqEl.value = S.staff.req;

    /* 기본 일정(탭1) 자동 계산 */
    S.teacher.sched = autoTeacherSchedule(S.teacher);
    S.teacher.signDate = S.teacher.start;
    buildRows();

    bindTeacherEvents();
    bindStaffEvents();
    bindNeulbomEvents();
    bindSubstituteEvents();
    bindPayrollEvents();
    bindAllowanceEvents();
    subRenderAgents();

    qsa('.main-tab').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
    });
    switchTab(location.hash === '#staff' ? 'staff' : location.hash === '#neulbom' ? 'neulbom' : location.hash === '#substitute' ? 'substitute' : location.hash === '#payroll' ? 'payroll' : location.hash === '#allowance' ? 'allowance' : 'teacher');

    refreshTeacher({ rebuildBasic: true });
    renderAllowList();
    refreshStaff({});
    renderNeulbomSummary();
    renderSubstitute();
    renderPayrollOne();
    renderPayrollBatch(true);
    renderLeaveRetire();
    renderAllowanceOne();
    renderAllowHistRows();
    renderAllowSegRows();
    renderAllowanceWeekly();
    renderAllowanceGuide();

    /* 인쇄 후 정리 */
    window.addEventListener('afterprint', function () { /* print-root는 화면에서 숨김 상태 유지 */ });

    /* 다른 브라우저 탭에서 학교정보를 바꾸면 이 화면도 맞춘다 */
    window.addEventListener('storage', function (ev) {
      if (ev.key !== SCHOOL_LS_KEY) return;
      var info = readSchoolStorage();
      if (!info) return;
      SCHOOL_FIELDS.forEach(function (k) { if (typeof info[k] === 'string') schoolInfo[k] = info[k]; });
      applySchoolInfo(schoolInfo);
      syncSchoolInputs();
      refreshSchoolViews();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
