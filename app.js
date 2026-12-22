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

  /* =====================================================================
     상태
     ===================================================================== */
  var S = { tab: 'teacher', tSub: 'basic', sSub: 'org', teacher: null, staff: null };
  var lastTeacherModels = { contract: [], payslip: [] };
  var lastStaffModels = { plan: [], notice: [], draft: '' };

  function defaultWeekHours(type) {
    return type === 'hourly' ? [3, 3, 3, 3, 3, 0, 0] : [8, 8, 8, 8, 8, 0, 0];
  }

  function defaultTeacher() {
    var start = U.addDays(TODAY, 1);
    var end = U.addDays(TODAY, 16);
    return {
      start: start, end: end,
      level: '초등학교', city: '춘천시', area: '동면', schoolName: '만천초등학교',
      mode: 'hourly', subject: '', schoolAddress: '',
      hourlyRate: 32000, rateManual: false, special: false,
      dailyRate: 130000, dailyManual: false,
      step: 9, monthlyPay: D.TEACHER_PAY_2026[8], payOverride: false,
      weekHours: defaultWeekHours('hourly'),
      rows: null,
      excludeRanges: [],
      lunchRate: 4970,
      rates: { employment: 0.9, pension: 4.5, health: 3.545, ltc: 0.4592 },
      insOn: { employment: true, pension: false, health: false, ltc: false },
      taxMode: 'auto', taxAmount: 0,
      trunc10: true, fullAttend: true, skipHolidays: true,
      birthdate: '',
      sched: { notice: '', applyEnd: '', docPass: '', interview: '', finalPass: '' },
      schedAuto: true,
      checklist: {},
      empName: '', empBirth: '', bank: '', acct: '', payDay: '매월 17일',
      signDate: start, headTitle: '학교장',
      docView: 'contract'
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
      org: '만천초등학교', headTitle: '학교장', reception: '만천초등학교 행정실', noticeNo: '2026-01',
      phone: '', email: '', reserveRate: 20, wageYear: 2026, basis: D.STAFF_TEXT.basisDefault,
      jobGroup: '무기계약직종', job: firstJob.name, count: 1, reason: '',
      contractType: '기간제', start: d.hireStart, end: U.addDays(U.addMonths(d.hireStart, 6), -1),
      hours: '주 40시간 (08:30~17:30, 월~금)', workplace: '', payText: '', duties: '', req: firstJob.req, pref: '',
      dates: d, changeNotice: false, changeDate: '',
      panelTotal: 3, panelExternal: 1,
      calMonth: d.noticeStart.slice(0, 7), calActive: 'noticeStart',
      docView: 'plan', saveNote: ''
    };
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
    var under1m = T.end < U.addMonths(T.start, 1);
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
      contractDays: 0, under1m: false, under3: false, budget: null,
      hoursDesc: ''
    };
    if (!type) return calc;
    calc.valid = true;
    calc.contractDays = U.diffDays(T.start, T.end) + 1;
    calc.under1m = T.end < U.addMonths(T.start, 1);
    calc.under3 = T.end < U.addMonths(T.start, 3);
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
        var eligible = hoursThisWeek >= 15 && T.fullAttend && workedAll && nextExists;
        var pay = 0;
        if (eligible) {
          var raw = (Math.min(hoursThisWeek, 40) / 40) * 8 * hourlyEq;
          pay = calc.trunc10 ? U.trunc10(raw) : Math.round(raw);
        }
        calc.weekRows.push({
          label: wi + '주차', range: U.fmtK(monday).slice(5) + ' ~ ' + U.fmtK(sunday).slice(5),
          hours: hoursThisWeek, full: workedAll, next: nextExists, eligible: eligible, pay: pay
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

    /* 소득세 */
    var mode = T.taxMode;
    if (mode === 'auto') mode = calc.under3 ? 'daily' : 'simplified';
    calc.taxModeResolved = mode;
    if (mode === 'daily') {
      var taxSum = 0;
      validRows.forEach(function (r) {
        if (r.absent) return;
        var dailyWage = 0;
        if (type === 'hourly') dailyWage = num(r.hours) * calc.hourlyRate;
        else if (type === 'daily') dailyWage = calc.dailyRate;
        else dailyWage = calc.monthlyPay / 30;
        var taxable = Math.max(0, dailyWage - 150000);
        taxSum += Math.floor(taxable * 0.027);
      });
      calc.tax = truncFn(taxSum);
      calc.taxLabel = '일용근로자 방식 (일급 − 150,000원) × 2.7%';
    } else if (mode === 'simplified') {
      var mf = monthFraction(T.start, T.end);
      calc.tax = truncFn(num(T.taxAmount) * mf);
      calc.taxLabel = '간이세액표 월 소득세액 ' + U.comma(num(T.taxAmount)) + '원 × 월할 ' + (Math.round(mf * 100) / 100);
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
    if (type !== 'contract' && calc.weeklyHours >= 15 && T.fullAttend && calc.weekRows.length && calc.weeklyPay === 0) calc.warnings.push('주휴수당 요건(개근·다음 주 근무 예정)을 충족하는 주가 없습니다.');
    return calc;
  }

  function ageCheckText(T) {
    if (!T.birthdate) return { cls: 'muted', text: '생년월일을 넣으면 만 나이와 상한연령(70세) 초과 여부를 확인해 드립니다.' };
    var b = U.parseISO(T.birthdate), base = U.parseISO(T.start || TODAY);
    if (!b || !base) return { cls: 'muted', text: '날짜를 확인하세요.' };
    var age = base.getFullYear() - b.getFullYear();
    if (base.getMonth() < b.getMonth() || (base.getMonth() === b.getMonth() && base.getDate() < b.getDate())) age--;
    if (age > 70) return { cls: 'err', text: '만 ' + age + '세 — 상한연령(70세) 초과: 강사로 임용할 수 없습니다.' };
    return { cls: 'ok', text: '만 ' + age + '세 — 상한연령(70세) 이하 (임용 가능)' };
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
    return '' +
      '<div class="card classifier">' +
      '  <div class="card-head"><h2><span class="step-no">1</span>유형 판별기</h2>' +
      '    <div class="legend"><span class="pill req-pill">노란 칸 = 꼭</span><span class="pill opt-pill">연두 칸 = 알면 넣어요</span></div></div>' +
      '  <p class="hint">근무기간·학교급·지역을 고르면 <b>시간강사 / 전일제 강사 / 기간제 교원(계약제 교원)</b>을 자동으로 판별해 그에 맞는 단가·서식으로 바꿔 드립니다. (2026 강원특별자치도교육청 계약제교원 운영 지침 기준)</p>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>근무 시작일</span><input type="date" id="cls-start" data-tf="start" value="' + esc(T.start) + '"></label>' +
      '    <label class="field req"><span>근무 종료일</span><input type="date" id="cls-end" data-tf="end" value="' + esc(T.end) + '"></label>' +
      '    <label class="field req"><span>학교급</span><select id="cls-level" data-tf="level">' + levelOpts + '</select></label>' +
      '    <label class="field req"><span>근무지역 (시·군)</span><select id="cls-city" data-tf="city">' + cityOpts + '</select></label>' +
      '    <label class="field req"><span>읍·면·동</span><select id="cls-area" data-tf="area"></select></label>' +
      '    <label class="field req"><span>학교명</span><input type="text" id="cls-school" data-tf="schoolName" value="' + esc(T.schoolName) + '" placeholder="예: 만천초등학교"></label>' +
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
      '      <div class="note-box"><b>2026 시간강사 단가</b><br>가호 35,000원 · 나호 32,000원 · 다호 30,000원<br><span class="muted">예·체능·특성화(정원외) 교과 30,000~50,000원 / 보결수당 22,000원(전지역)</span></div>' +
      '      <div class="note-box"><b>전일제 강사 1일 단가</b><br>가호 150,000원 이내 · 나·다호 130,000원 이내<br><span class="muted">1개월 미만 결원 대체·일시 보충에 시간 단위가 아닌 전일 근무로 채용</span></div>' +
      '      <div class="note-box"><b>기간제 교원(계약제 교원)</b><br>1개월 이상 — 2026 공무원보수규정 [별표 11] 봉급표(1~40호봉)<br><span class="muted">기간제교원은 산정 호봉 봉급을 고정급으로 지급</span></div>' +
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
      '            <option value="auto"' + (T.taxMode === 'auto' ? ' selected' : '') + '>자동 (3개월 미만 일용 · 이상 간이세액 입력)</option>' +
      '            <option value="daily"' + (T.taxMode === 'daily' ? ' selected' : '') + '>일용근로자 방식</option>' +
      '            <option value="simplified"' + (T.taxMode === 'simplified' ? ' selected' : '') + '>간이세액표 금액 직접 입력</option>' +
      '            <option value="none"' + (T.taxMode === 'none' ? ' selected' : '') + '>원천징수 안 함</option>' +
      '          </select></label>' +
      '        <label class="field opt" id="t-tax-amount-wrap"><span>간이세액표 월 소득세액 (원)</span><input type="number" min="0" step="10" data-tf="taxAmount" value="' + num(T.taxAmount) + '"></label>' +
      '        <p class="hint">일용근로자: (일급 − 150,000원) × 2.7% / 지방소득세는 소득세의 10%.</p>' +
      '      </div>' +
      '      <div class="setting-box">' +
      '        <h3>4대보험 (근로자 부담)</h3>' +
      '        <div class="ins-row"><label class="check"><input type="checkbox" data-tf="insOn.employment"' + (T.insOn.employment ? ' checked' : '') + '> 고용보험</label><input type="number" step="0.001" class="rate-in" data-tf="rates.employment" value="' + T.rates.employment + '"><span>%</span></div>' +
      '        <div class="ins-row"><label class="check"><input type="checkbox" data-tf="insOn.pension"' + (T.insOn.pension ? ' checked' : '') + '> 국민연금</label><input type="number" step="0.001" class="rate-in" data-tf="rates.pension" value="' + T.rates.pension + '"><span>%</span></div>' +
      '        <div class="ins-row"><label class="check"><input type="checkbox" data-tf="insOn.health"' + (T.insOn.health ? ' checked' : '') + '> 건강보험</label><input type="number" step="0.001" class="rate-in" data-tf="rates.health" value="' + T.rates.health + '"><span>%</span></div>' +
      '        <div class="ins-row"><label class="check"><input type="checkbox" data-tf="insOn.ltc"' + (T.insOn.ltc ? ' checked' : '') + '> 장기요양</label><input type="number" step="0.0001" class="rate-in" data-tf="rates.ltc" value="' + T.rates.ltc + '"><span>%</span></div>' +
      '        <p class="hint">요율은 참고 기본값입니다. 최신 고시 요율을 확인해 수정하세요.</p>' +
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
      '  </div>' +
      '  <div class="card">' +
      '    <h2><span class="step-no">4</span>상한연령 · 결격사유 확인</h2>' +
      '    <div class="form-grid cols-2">' +
      '      <label class="field opt"><span>지원자 생년월일 (저장하지 않음)</span><input type="date" data-tf="birthdate" value="' + esc(T.birthdate) + '"></label>' +
      '    </div>' +
      '    <div id="t-age-result" class="banner"></div>' +
      '    <div class="note-box"><b>「교육공무원법」 제10조의4 결격사유 (확인 사항)</b><ol class="small-ol">' +
      '      <li>대한민국 국민이 아닌 사람(복수국적자는 임용 후 6개월 내 외국국적 포기)</li>' +
      '      <li>정년 미만인지 확인(강사 상한연령 70세)</li>' +
      '      <li>금고 이상의 형을 받고 집행이 종료·면제된 날부터 10년이 지나지 않은 사람(성범죄·마약·아동학대 등은 영구)</li>' +
      '      <li>금고 이상의 형을 선고유예 받아 그 기간 중에 있는 사람</li>' +
      '      <li>자격 취소 처분 후 3년이 지나지 않은 사람, 징계·해임 후 3년이 지나지 않은 사람</li>' +
      '      <li>파산선고를 받고 복권되지 아니한 사람</li>' +
      '      <li>성범죄·아동학대관련범죄 등 관계 법령에 따라 임용이 제한된 사람</li>' +
      '    </ol></div>' +
      '  </div>' +
      '  <div class="card">' +
      '    <h2><span class="step-no">4</span>감사 점검 체크리스트 <span id="t-check-count" class="count-badge"></span></h2>' +
      '    <p class="hint">실제 채용·계약 전에 아래 항목을 하나씩 확인하세요. 각 항목은 2026 강원 계약제교원 운영 지침 기준입니다.</p>' +
      '    <div id="t-checklist" class="checklist"></div>' +
      '  </div>' +
      '</div>' +

      /* ---------- 5 서류·출력 ---------- */
      '<div class="subpanel hidden" data-sub="docs" id="t-panel-docs">' +
      '  <div class="card">' +
      '    <h2><span class="step-no">5</span>계약서 · 급여명세서</h2>' +
      '    <p class="hint">아래 값은 문서 미리보기·출력에만 쓰이며 <b>저장하지 않습니다.</b> 주민등록번호는 입력칸이 없고, 서명 시 자필로 기재합니다.</p>' +
      '    <div class="form-grid cols-4">' +
      '      <label class="field opt"><span>근로자 성명</span><input type="text" data-tf="empName" value="' + esc(T.empName) + '" placeholder="예: 홍길동"></label>' +
      '      <label class="field opt"><span>생년월일</span><input type="date" data-tf="empBirth" value="' + esc(T.empBirth) + '"></label>' +
      '      <label class="field opt"><span>학교 주소</span><input type="text" data-tf="schoolAddress" value="' + esc(T.schoolAddress) + '" placeholder="예: 강원특별자치도 춘천시 동면 ○○로 00"></label>' +
      '      <label class="field opt"><span>보수 지급일</span><input type="text" data-tf="payDay" value="' + esc(T.payDay) + '" placeholder="예: 매월 17일"></label>' +
      '      <label class="field opt"><span>은행명</span><input type="text" data-tf="bank" value="' + esc(T.bank) + '" placeholder="예: ○○은행"></label>' +
      '      <label class="field opt"><span>계좌번호</span><input type="text" data-tf="acct" value="' + esc(T.acct) + '" placeholder="예: 000-00-000000"></label>' +
      '      <label class="field opt"><span>발급일·서명일</span><input type="date" data-tf="signDate" value="' + esc(T.signDate) + '"></label>' +
      '      <label class="field opt"><span>기관장 직위</span><input type="text" data-tf="headTitle" value="' + esc(T.headTitle) + '" placeholder="학교장"></label>' +
      '    </div>' +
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
        '  <label class="field req"><span>호봉 (2026 교원 봉급표)</span><select id="t-step" data-tf="step">' + stepOpts.join('') + '</select></label>' +
        '  <label class="field ' + (T.payOverride ? 'req' : 'opt') + '"><span>월 봉급 (원)' + (T.payOverride ? '' : ' — 자동') + '</span>' +
        '    <input type="number" id="t-monthly-pay" data-tf="monthlyPay" step="100" value="' + num(T.monthlyPay) + '"' + (T.payOverride ? '' : ' disabled') + '></label>' +
        '  <div class="field"><span>적용 봉급표</span><div class="readout">2026 [별표 11] ' + calc.step + '호봉</div></div>' +
        '</div>' +
        '<label class="check-line-block"><input type="checkbox" data-tf="payOverride"' + (T.payOverride ? ' checked' : '') + '> <span><b>호봉획정 결과에 따라 월 봉급 직접 입력</b> — 체크하면 월 봉급 칸을 수정할 수 있습니다</span></label>' +
        '<p class="hint">2026년 공무원보수규정 [별표 11] 유·초·중·고 교원 봉급표 기준. ' + T.level + ' · ' + g3.label + ' 지역 안내입니다. 기간제교원은 같은 규정에 따라 고정급으로 지급합니다.</p>' +
        '<details class="salary-details"><summary>2026 교원 봉급표 1~40호봉 전체 보기</summary>' +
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
      '<p class="hint">계산식: <b>(1주 약속 근로시간 ÷ 40) × 8시간 × 시급</b> — 주 15시간 이상 + 1주 만근(소정근로일 개근) + 다음 주 근무 예정일 때만 지급합니다.' +
      (T.fullAttend ? '' : ' <b>현재 “소정근로일 개근”이 꺼져 있어 주휴수당을 계산하지 않습니다.</b>') + '</p>' +
      '<div class="table-scroll"><table class="grid-table"><thead><tr><th>주차</th><th>기간(월~일)</th><th>약속시간</th><th>개근</th><th>다음 주 근무</th><th>주휴수당</th></tr></thead><tbody>';
    if (!calc.weekRows.length) {
      wh += '<tr><td colspan="6" class="empty">계산할 주차가 없습니다.</td></tr>';
    } else {
      calc.weekRows.forEach(function (w) {
        wh += '<tr class="' + (w.eligible ? 'eligible' : '') + '"><td>' + w.label + '</td><td>' + esc(w.range) + '</td><td class="num">' + w.hours + '시간</td>' +
          '<td>' + (w.full ? 'O' : 'X') + '</td><td>' + (w.next ? 'O' : 'X') + '</td><td class="num">' + (w.eligible ? U.comma(w.pay) + '원' : (w.hours < 15 ? '15시간 미만' : '대상 아님')) + '</td></tr>';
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

  function refreshTeacher(opt) {
    opt = opt || {};
    var T = S.teacher;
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
    renderTeacherChecklist();
    var age = ageCheckText(T);
    var ageBox = el('t-age-result');
    if (ageBox) { ageBox.className = 'banner ' + (age.cls === 'ok' ? 'ok' : age.cls === 'err' ? 'err' : 'info'); ageBox.textContent = age.text; }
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
      case 'birthdate': T.birthdate = val; break;
      case 'empName': case 'empBirth': case 'schoolAddress': case 'payDay': case 'bank': case 'acct': case 'signDate': case 'headTitle':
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
        case 'empName': case 'empBirth': case 'schoolAddress': case 'payDay': case 'bank': case 'acct': case 'signDate': case 'headTitle': case 'schoolName': case 'subject':
          T[field] = tg.value; break;
        default:
          if (field.indexOf('rates.') === 0) T.rates[field.split('.')[1]] = num(tg.value);
          break;
      }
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
    el('print-root').innerHTML = DOC.modelToSheetHtml(model);
    window.print();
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
    var months = (isFixed && d.hireStart && s.end) ? (U.diffDays(d.hireStart, s.end) || 0) : null;
    var under9 = isFixed && months != null && months < 270;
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

    /* 전형 배점 안내 */
    add('info', '전형 배점 — 서류 50점(자격 25 + 경력 25) · 면접 50점', '면접전형은 만점의 50% 미만(25점 미만)을 과락으로 불합격 처리합니다. 경력 인정은 최대 3년, 도내 소재 기관·학교의 동일·유사 직종 경력만 인정합니다.');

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
      '<div class="card">' +
      '  <div class="card-head"><h2><span class="step-no">1</span>기관 · 기본정보</h2>' +
      '    <div class="legend"><span class="pill req-pill">노란 칸 = 꼭</span><span class="pill opt-pill">연두 칸 = 알면 넣어요</span></div></div>' +
      '  <p class="hint">입력한 내용은 서버로 전송되지 않고 브라우저 안에서만 문서로 만들어집니다. 아래 <b>기관 기본정보</b>만 이 브라우저(localStorage)에 저장됩니다. 공용 PC에서는 저장값을 지워 주세요.</p>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>기관명</span><input type="text" id="s-org" data-sf="org" value="' + esc(s.org) + '" placeholder="예: 만천초등학교"></label>' +
      '    <label class="field req"><span>기관장 직위</span><input type="text" data-sf="headTitle" value="' + esc(s.headTitle) + '" placeholder="예: 학교장"></label>' +
      '    <label class="field req"><span>접수처</span><input type="text" data-sf="reception" value="' + esc(s.reception) + '" placeholder="예: 만천초등학교 행정실"></label>' +
      '    <label class="field req"><span>공고번호 (제·호 빼고)</span><input type="text" data-sf="noticeNo" value="' + esc(s.noticeNo) + '" placeholder="예: 2026-01"></label>' +
      '    <label class="field req"><span>채용담당자 전화</span><input type="text" data-sf="phone" value="' + esc(s.phone) + '" placeholder="예: 033-000-0000"></label>' +
      '    <label class="field opt"><span>전자우편 접수 주소</span><input type="text" data-sf="email" value="' + esc(s.email) + '" placeholder="예: ****@korea.kr"></label>' +
      '    <label class="field req"><span>예비합격자 비율 (%)</span><input type="number" min="0" max="200" step="5" data-sf="reserveRate" value="' + num(s.reserveRate) + '"></label>' +
      '    <label class="field opt"><span>임금 기준연도</span><input type="number" data-sf="wageYear" value="' + num(s.wageYear) + '"></label>' +
      '    <label class="field opt span-4"><span>기안 근거 (비우면 공정채용 지침)</span><input type="text" data-sf="basis" value="' + esc(s.basis) + '"></label>' +
      '  </div>' +
      '  <div class="row-inline">' +
      '    <button type="button" class="btn sm" id="s-save-inst">기관 정보 저장</button>' +
      '    <button type="button" class="btn sm danger" id="s-clear-inst">저장값 지우기</button>' +
      '    <span id="s-save-note" class="muted">기관 정보는 이 브라우저에만 저장됩니다.</span>' +
      '  </div>' +
      '</div>' +

      '<div class="card">' +
      '  <h2><span class="step-no">2</span>직종 · 근로조건</h2>' +
      '  <div class="form-grid cols-4">' +
      '    <label class="field req"><span>직종 구분</span><select data-sf="jobGroup">' + groupOpts + '</select></label>' +
      '    <label class="field req"><span>직종명</span><select id="s-job" data-sf="job"></select></label>' +
      '    <label class="field req"><span>채용인원 (명)</span><input type="number" min="1" step="1" data-sf="count" value="' + num(s.count) + '"></label>' +
      '    <label class="field opt"><span>채용사유</span><input type="text" data-sf="reason" value="' + esc(s.reason) + '" placeholder="예: 결원 보충"></label>' +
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
      '  <p class="hint">무기계약직종 응시자격은 지침 [붙임1] 직종별 자격요건을 자동으로 채웠습니다. 기간제직종·특수운영직군은 직종별 사업계획에 따릅니다.</p>' +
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
      '</div>';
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
    qsa('#tab-staff .seg-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-s-doc-view') === s.docView);
    });
  }

  function refreshStaff(opt) {
    opt = opt || {};
    var s = S.staff;
    var jobSel = el('s-job');
    if (jobSel && opt.rebuildJobs) jobSel.innerHTML = staffJobOptionsHtml(s.jobGroup, s.job);
    var reqEl = el('s-req');
    if (reqEl && opt.setReq) reqEl.value = s.req;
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
    renderStaffPreview();
    lastStaffValidation = v;
  }
  var lastStaffValidation = null;

  function saveInstitution() {
    var s = S.staff;
    var data = {
      org: s.org, headTitle: s.headTitle, reception: s.reception, noticeNo: s.noticeNo,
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
      ['org', 'headTitle', 'reception', 'noticeNo', 'phone', 'email', 'reserveRate', 'wageYear', 'basis'].forEach(function (k) {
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
      s.req = list.length ? list[0].req : '';
      opt.rebuildJobs = true; opt.setReq = true;
    } else if (field === 'job') {
      s.job = val;
      var r = staffJobReq(s.jobGroup, val);
      if (r) { s.req = r; opt.setReq = true; }
    } else if (field === 'contractType') {
      s.contractType = val;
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
    if (['org', 'headTitle', 'reception', 'noticeNo', 'phone', 'email', 'reserveRate', 'wageYear', 'basis'].indexOf(field) >= 0) {
      saveInstitution();
    }
    refreshStaff(opt);
  }

  function bindStaffEvents() {
    var panel = el('tab-staff');

    panel.addEventListener('change', function (ev) {
      var tg = ev.target;
      var field = tg.getAttribute('data-sf');
      if (field) {
        var val = readInput(tg);
        onStaffFieldChange(field, val);
      }
    });
    panel.addEventListener('input', function (ev) {
      var tg = ev.target;
      var field = tg.getAttribute('data-sf');
      if (!field) return;
      if (tg.type === 'checkbox' || tg.tagName === 'SELECT' || tg.type === 'date' || tg.type === 'number') return; // change에서 처리
      var s = S.staff;
      s[field] = tg.value;
      if (['org', 'headTitle', 'reception', 'noticeNo', 'phone', 'email', 'basis'].indexOf(field) >= 0) saveInstitution();
      /* 문서 미리보기만 가볍게 갱신 */
      if (['duties', 'pref', 'req', 'hours', 'workplace', 'payText', 'reason'].indexOf(field) >= 0) {
        renderStaffPreview();
      }
      if (field === 'org') {
        var oldOrg = S.staff._lastOrg || '만천초등학교';
        if (s.reception === oldOrg + ' 행정실') {
          s.reception = tg.value + ' 행정실';
          qsa('#tab-staff [data-sf="reception"]').forEach(function (i) { i.value = s.reception; });
        }
        S.staff._lastOrg = tg.value;
      }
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
          try { localStorage.removeItem(LS_KEY); } catch (e) { /* ignore */ }
          setSaveNote('저장값을 지웠습니다. (현재 입력칸의 내용은 그대로입니다)');
          toast('저장된 기관 정보를 지웠습니다.');
          break;
        case 's-print': printStaffDoc(); break;
        case 's-dl-doc': dlStaff('doc'); break;
        case 's-dl-docx': dlStaff('docx'); break;
        case 's-dl-hwpx': dlStaff('hwpx'); break;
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
    el('print-root').innerHTML = DOC.modelToSheetHtml(model);
    window.print();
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
    try { history.replaceState(null, '', tab === 'staff' ? '#staff' : '#teacher'); } catch (e) { /* ignore */ }
  }

  function init() {
    S.teacher = defaultTeacher();
    S.staff = defaultStaff();
    loadInstitution();

    el('tab-teacher').innerHTML = teacherShellHtml();
    el('tab-staff').innerHTML = staffShellHtml();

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

    qsa('.main-tab').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
    });
    switchTab(location.hash === '#staff' ? 'staff' : 'teacher');

    refreshTeacher({ rebuildBasic: true });
    refreshStaff({});

    /* 인쇄 후 정리 */
    window.addEventListener('afterprint', function () { /* print-root는 화면에서 숨김 상태 유지 */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
