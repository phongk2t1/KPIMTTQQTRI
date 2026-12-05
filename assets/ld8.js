/* KPI LÃNH ĐẠO – khung trang, lớp dữ liệu dùng chung và trang chính có 8 nút.
 * Trang riêng, chỉ đọc: gọi các hành động sẵn có của máy chủ (bootstrap, leaderBoard, catalog); không ghi gì vào cơ sở dữ liệu. */
window.LD8 = (function () {
  'use strict';
  var API = window.KPI_API, root = document.getElementById('ld8');
  var EMB = window.self !== window.top; // đang hiện trong khung của phần mềm KPI: bỏ nút quay về, mở đăng nhập ở cửa sổ ngoài
  if (EMB) document.documentElement.classList.add('x-emb');
  // ?chi=<mã công cụ>: chỉ mở đúng một công cụ (phần mềm KPI dùng để cho cấp phó trở lên xem "Lịch tải theo ngày"),
  // không hiện trang chính 15 nút và không cho chuyển sang công cụ khác.
  var ONLY = (String(location.search).match(/[?&]chi=([a-z0-9]+)/i) || [])[1] || '';
  var S = { boot: null, pid: '', unit: '', boards: {}, pending: {}, cat: null, err: '' };
  var PAGES = {}, ORDER = [], ACT = {}, P = {}; // P: trạng thái riêng của từng trang (bộ lọc đang chọn)
  var COLORS = ['#2b7de9', '#22a652', '#f5a524', '#e5383b', '#7c3aed', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#14b8a6', '#6366f1', '#94a3b8'];

  /* ---------- tiện ích ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v, d) { return Number(v || 0).toLocaleString('vi-VN', { maximumFractionDigits: d == null ? 1 : d }); }
  function pct(v, d) { return isFinite(v) ? (v * 100).toLocaleString('vi-VN', { maximumFractionDigits: d == null ? 0 : d }) + '%' : '–'; }
  function sum(a, f) { var s = 0; for (var i = 0; i < a.length; i++) s += f ? f(a[i]) : a[i]; return s; }
  function by(a, f) { var o = {}; a.forEach(function (x) { var k = f(x); (o[k] || (o[k] = [])).push(x); }); return o; }
  function fdate(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function plain(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim(); }
  function shortDept(n) { return String(n || '').split(/,\s*Cơ quan/i)[0].trim() || 'Chưa xếp đơn vị'; }
  function shortName(n) { var w = String(n || '').trim().split(/\s+/); return w.length > 2 ? w.slice(-2).join(' ') : w.join(' '); }
  function toast(msg, bad) { var box = document.getElementById('ld8-toast'), d = document.createElement('div'); d.textContent = msg; if (bad) d.className = 'bad'; box.appendChild(d); setTimeout(function () { d.remove(); }, bad ? 6000 : 3200); }
  function chip(text, kind) { return '<span class="x-chip k-' + (kind || 'gray') + '">' + esc(text) + '</span>'; }
  function download(name, mime, content) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: mime })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csv(name, head, rows) {
    var q = function (v) { v = String(v == null ? '' : v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    download(name, 'text/csv;charset=utf-8', '﻿' + [head].concat(rows).map(function (r) { return r.map(q).join(','); }).join('\r\n'));
  }
  /** Thanh ngang: rows = [{name, sub, v, color, go, title, mark}] */
  function hbars(rows, o) {
    o = o || {};
    if (!rows.length) return '<div class="x-empty">Chưa có dữ liệu.</div>';
    var max = o.max || Math.max.apply(null, rows.map(function (r) { return r.v; }).concat([1e-9]));
    return '<div class="x-hb' + (o.wide ? ' wide' : '') + '">' + rows.map(function (r) {
      var tag = r.act ? 'button' : 'div';
      return '<' + tag + ' class="rw"' + (r.act ? ' type="button" data-act="' + r.act + '" data-k="' + esc(r.k) + '"' : '') + (r.title ? ' title="' + esc(r.title) + '"' : '') + '><span class="nm">' + esc(r.name) + (r.sub ? '<small>' + esc(r.sub) + '</small>' : '') + '</span>' +
        '<span class="tr"><i style="width:' + Math.min(100, Math.max(0, r.v / max * 100)) + '%;--c:' + (r.color || o.color || '#2b7de9') + '"></i>' + (o.mark != null ? '<span class="mk" style="left:' + Math.min(100, o.mark / max * 100) + '%"></span>' : '') + '</span><span class="vl">' + (r.label != null ? r.label : (o.fmt ? o.fmt(r.v) : num(r.v))) + '</span></' + tag + '>';
    }).join('') + '</div>';
  }
  /** Thanh xếp chồng: parts = [{v, color, title}] */
  function stack(parts, total) {
    total = total || sum(parts, function (p) { return p.v; }) || 1;
    return '<div class="x-stack">' + parts.filter(function (p) { return p.v > 0; }).map(function (p) { return '<i style="width:' + (p.v / total * 100) + '%;background:' + p.color + '" title="' + esc(p.title || '') + '"></i>'; }).join('') + '</div>';
  }
  function legend(items) { return '<div class="x-leg">' + items.map(function (x) { return '<span><i style="--c:' + x.color + '"></i>' + esc(x.name) + '</span>'; }).join('') + '</div>'; }
  /** Biểu đồ vành khăn: items = [{name, v, color}] */
  function donut(items, centerN, centerT, fmt) {
    var tot = sum(items, function (x) { return x.v; });
    if (!(tot > 0)) return '<div class="x-empty">Chưa có dữ liệu.</div>';
    var C = 2 * Math.PI * 42, off = 0, arcs = '';
    items.forEach(function (x) { var len = x.v / tot * C; arcs += '<circle cx="60" cy="60" r="42" fill="none" stroke="' + x.color + '" stroke-width="20" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-off) + '"><title>' + esc(x.name) + ': ' + (fmt ? fmt(x.v) : num(x.v)) + ' (' + pct(x.v / tot) + ')</title></circle>'; off += len; });
    return '<div class="x-donut"><svg viewBox="0 0 120 120"><g transform="rotate(-90 60 60)">' + arcs + '</g><text class="n" x="60" y="62" text-anchor="middle">' + esc(centerN) + '</text><text class="t" x="60" y="75" text-anchor="middle">' + esc(centerT) + '</text></svg><ul>' +
      items.map(function (x) { return '<li><i style="background:' + x.color + '"></i><span>' + esc(x.name) + '</span><b>' + (fmt ? fmt(x.v) : num(x.v)) + ' · ' + pct(x.v / tot) + '</b></li>'; }).join('') + '</ul></div>';
  }
  function card(title, body, o) { o = o || {}; return '<section class="x-card ' + (o.cls || '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '><header><h3>' + title + '</h3>' + (o.tag ? '<span class="tag">' + o.tag + '</span>' : '') + (o.tail || '') + '</header><div class="bd' + (o.np ? ' np' : '') + '">' + body + '</div></section>'; }
  function stat(label, value, sub, cls) { return '<div class="x-stat ' + (cls || '') + '"><span>' + label + '</span><b>' + value + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  function seg(key, cur, opts) { return '<span class="x-seg">' + opts.map(function (o) { return '<button type="button" data-seg="' + key + '" data-v="' + esc(o[0]) + '" class="' + (String(cur) === String(o[0]) ? 'on' : '') + '">' + esc(o[1]) + '</button>'; }).join('') + '</span>'; }
  function select(key, cur, opts, label) { return '<label>' + (label || '') + '<select data-set="' + key + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(cur) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; }

  /* ---------- dữ liệu ---------- */
  function period(id) { return S.boot.periods.filter(function (p) { return p.id === (id || S.pid); })[0] || null; }
  function unitsById() { var o = {}; S.boot.units.forEach(function (u) { o[u.id] = u; }); return o; }
  /** Phòng/ban: đơn vị cấp ngay dưới cơ quan (cùng cách tính của Dashboard lãnh đạo). */
  function deptOf(unitId, map) { var id = unitId, g = 0; while (g++ < 20) { var u = map[id]; if (!u) break; var up = map[u.parentId]; if (!up || !map[up.parentId]) break; id = up.id; } return id; }
  function board(pid) {
    if (S.boards[pid]) return Promise.resolve(S.boards[pid]);
    if (S.pending[pid]) return S.pending[pid];
    return (S.pending[pid] = API.call('leaderBoard', { periodId: pid }).then(function (d) { S.boards[pid] = d; delete S.pending[pid]; return d; }, function (e) { delete S.pending[pid]; throw e; }));
  }
  function catalog() { return S.cat ? Promise.resolve(S.cat) : API.call('catalog', {}).then(function (d) { var m = {}; (d.items || []).forEach(function (c) { m[c.id] = c; }); return (S.cat = { items: d.items || [], map: m }); }); }
  /** Các kỳ tháng cùng năm với kỳ đang chọn (cũ đến mới). */
  function yearPids() {
    var cur = period(), y = cur ? String(cur.startDate).slice(0, 4) : '';
    return S.boot.periods.filter(function (p) { return p.type === 'thang' && String(p.startDate).slice(0, 4) === y; }).sort(function (a, b) { return a.startDate.localeCompare(b.startDate); }).map(function (p) { return p.id; });
  }
  function loadMany(pids, onStep) {
    var out = [], i = 0, done = 0;
    return new Promise(function (res, rej) {
      function next() { if (i >= pids.length) return; var k = i++; board(pids[k]).then(function (d) { out[k] = d; done++; if (onStep) onStep(done, pids.length); if (done === pids.length) res(out); else next(); }, rej); }
      if (!pids.length) return res([]);
      for (var w = 0; w < Math.min(3, pids.length); w++) next();
    });
  }
  /** Gom dữ liệu theo phạm vi: range 'ky' = kỳ đang chọn, 'nam' = các tháng trong năm. Trả về cán bộ (đã lọc theo phòng/ban đang chọn), công việc, định mức. */
  function data(range) {
    var pids = range === 'nam' ? yearPids() : [S.pid];
    if (pids.indexOf(S.pid) < 0) pids.push(S.pid);
    var box = root.querySelector('.x-prog i'), lab = root.querySelector('.x-progt');
    return loadMany(pids, function (a, b) { if (box) box.style.width = (a / b * 100) + '%'; if (lab) lab.textContent = 'Đang tải số liệu ' + a + '/' + b + ' kỳ…'; }).then(function (boards) {
      var map = unitsById(), people = {}, tasks = [], periods = [], quotaAll = {}, L = null, today = '', mgr = {}, titles = {};
      boards.forEach(function (b, i) {
        var q = b.load && b.load.quota > 0 ? b.load.quota : 1904 / 12;
        L = { over: b.load && b.load.quota > 0 ? b.load.over : 1.1, under: b.load && b.load.quota > 0 ? b.load.under : 0.5, day: (b.load && b.load.day) || 8 };
        today = b.today || today;
        periods.push({ id: pids[i], name: b.period.name, short: b.period.name.replace(/^Tháng\s*/i, 'T').replace(/\/\d{4}$/, ''), start: b.period.startDate, end: b.period.endDate, quota: q });
        quotaAll[pids[i]] = q;
        b.people.forEach(function (p) {
          if (!p.user.selfEval) return;
          var dep = deptOf(p.user.unitId, map), o = people[p.user.id] || (people[p.user.id] = { id: p.user.id, name: p.user.fullName, unitId: p.user.unitId, unit: (map[p.user.unitId] || {}).name || '', dept: dep, deptName: shortDept((map[dep] || {}).name), managerId: p.user.managerId, title: p.user.title || '', status: {}, p2: {}, reports: 0 });
          o.status[pids[i]] = p.status; o.p2[pids[i]] = p.p2 || {}; o.reports = Math.max(o.reports, p.reports || 0);
        });
        b.tasks.forEach(function (t) {
          var p = people[t.u]; if (!p) return;
          tasks.push({ pid: pids[i], u: t.u, id: t.id, name: t.name || t.type || '', type: t.type || 'Khác', code: t.code || '', qty: t.qty, g: t.g || 0, hrs: t.hrs || 0, sh: t.sh || 0, wd: t.wd || '', dl: t.dl || '', dn: t.dn || '', by: t.by || '', lk: t.lk, sc: t.sc, ev: t.ev, fb: t.fb });
        });
      });
      var depts = {}, dlist = [];
      Object.keys(people).forEach(function (k) { var p = people[k]; if (!depts[p.dept]) { depts[p.dept] = { id: p.dept, name: p.deptName }; dlist.push(depts[p.dept]); } });
      dlist.sort(function (a, b) { return a.name.localeCompare(b.name, 'vi'); });
      if (S.unit && !depts[S.unit]) S.unit = '';
      var staff = Object.keys(people).map(function (k) { return people[k]; }).filter(function (p) { return !S.unit || p.dept === S.unit; }).sort(function (a, b) { return a.deptName.localeCompare(b.deptName, 'vi') || a.name.localeCompare(b.name, 'vi'); });
      var ok = {}; staff.forEach(function (p) { ok[p.id] = p; });
      var names = {}; Object.keys(people).forEach(function (k) { names[k] = people[k].name; });
      boards.forEach(function (b) { b.people.forEach(function (p) { names[p.user.id] = p.user.fullName; mgr[p.user.id] = p.user.managerId || ''; titles[p.user.id] = p.user.title || ''; }); });
      return { range: range === 'nam' ? 'nam' : 'ky', periods: periods, cur: periods.filter(function (p) { return p.id === S.pid; })[0], staff: staff, who: ok, names: names, mgr: mgr, titles: titles, depts: dlist, tasks: tasks.filter(function (t) { return ok[t.u]; }), quota: quotaAll, L: L || { over: 1.1, under: 0.5, day: 8 }, today: today,
        scopeName: (S.unit ? depts[S.unit].name : 'Toàn phạm vi') + ' · ' + (range === 'nam' ? 'Năm ' + String(period().startDate).slice(0, 4) + ' (' + periods.length + ' kỳ)' : period().name) };
    });
  }
  function loadClass(h, q, L) { var r = q > 0 ? h / q : 0; return r >= L.over - 1e-9 ? 'qua' : r >= L.under - 1e-9 ? 'can' : 'it'; }
  var ST = { qua: ['Quá tải', 'red'], can: ['Cân bằng', 'green'], it: ['Ít việc', 'blue'] };

  /* ---------- khung trang ---------- */
  var ICON = {
    logo: '<svg viewBox="0 0 24 24"><path d="M4 20V10h3v10H4zm6 0V4h3v16h-3zm6 0v-7h3v7h-3z"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 2 4 5v6c0 5 3.400 9.700 8 11 4.600-1.300 8-6 8-11V5l-8-3zm-1.200 14.200-3.500-3.500 1.400-1.400 2.100 2.100 4.500-4.500 1.400 1.400-5.900 5.900z"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><path d="M7 2v2H4v18h16V4h-3V2h-2v2H9V2H7zM6 9h12v11H6V9zm2 2v2h2v-2H8zm3 0v2h2v-2h-2zm3 0v2h2v-2h-2zm-6 3v2h2v-2H8zm3 0v2h2v-2h-2z"/></svg>',
    doc: '<svg viewBox="0 0 24 24"><path d="M6 2h8l5 5v15H6V2zm8 1.500V8h4.500L14 3.500zM8 12h8v1.600H8V12zm0 3.500h8v1.600H8v-1.600zM8 8.500h4v1.600H8V8.500z"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z"/></svg>',
    target: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 10 10h-2.200A7.800 7.800 0 1 1 12 4.200V2zm0 5a5 5 0 1 0 5 5h-2.200A2.800 2.800 0 1 1 12 9.200V7zm9.500-4.500-2 .3-.3 2-5 5a2 2 0 1 0 1.400 1.400l5-5 2-.3.3-2-1.400-1.400z"/></svg>',
    ruler: '<svg viewBox="0 0 24 24"><path d="M3 17 17 3l4 4L7 21l-4-4zm3.500-.700 1.400 1.400 1-1-1.400-1.400-1 1zm2.800-2.800 1.400 1.400 1-1-1.400-1.400-1 1zm2.800-2.800 1.400 1.400 1-1-1.400-1.400-1 1zm2.800-2.800 1.400 1.400 1-1-1.400-1.400-1 1z"/></svg>',
    scale: '<svg viewBox="0 0 24 24"><path d="M11 3h2v2.200l5 1.300 3 7a3.500 3.500 0 0 1-7 0l2.600-6-3.600-.900V19h4v2H7v-2h4V6.600l-3.600.900 2.600 6a3.500 3.500 0 0 1-7 0l3-7 5-1.300V3zM6.500 9.300 4.900 13h3.200L6.500 9.300zm11 0L15.900 13h3.200l-1.600-3.700z"/></svg>',
    people: '<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.300 0-8 1.700-8 5v1h16v-1c0-3.300-4.700-5-8-5zM5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm14 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/></svg>'
  };
  function top() {
    var pers = S.boot ? S.boot.periods : [], depts = S.deptList || [];
    var brand = ONLY ? '<span class="x-brand"><i>' + ICON.logo + '</i><span><b>KPI LÃNH ĐẠO</b><small>Công cụ phân tích dành cho lãnh đạo · chỉ đọc số liệu</small></span></span>'
      : '<a class="x-brand" href="#/"><i>' + ICON.logo + '</i><span><b>KPI LÃNH ĐẠO</b><small>15 công cụ phân tích dành cho lãnh đạo · chỉ đọc số liệu</small></span></a>';
    return '<div class="x-top"><div class="in">' + brand +
      (S.boot ? '<label>Kỳ <select data-top="pid">' + pers.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === S.pid ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label>' +
        '<label>Phòng/Ban <select data-top="unit"><option value="">Tất cả</option>' + depts.map(function (d) { return '<option value="' + esc(d.id) + '"' + (d.id === S.unit ? ' selected' : '') + '>' + esc(d.name) + '</option>'; }).join('') + '</select></label>' +
        '<button class="lk" type="button" data-act="reload" title="Tải lại số liệu mới nhất từ máy chủ">↻ Làm mới</button>' : '') +
      (EMB ? '' : '<a class="lk" href="index.html">← Phần mềm KPI</a>') + '</div></div>';
  }
  function hero(pg, sub) {
    return (ONLY ? '' : '<div class="x-crumb"><a href="#/">KPI lãnh đạo</a><span>›</span><b>' + pg.no + '. ' + esc(pg.title) + '</b></div>') +
      '<div class="x-hero ' + pg.cls + '"><div class="no">' + pg.no + '</div><div><h1>' + esc(pg.title) + '</h1><p>' + (sub || esc(pg.desc)) + '</p>' + author(pg.key, 'x-au') + '</div><span class="sp"></span><a class="x-btn no-print" href="#/giaithich/' + pg.key + '" title="Công cụ này để làm gì, làm thế nào, dựa trên công trình nào">Giải thích</a>' + (ONLY ? '' : '<a class="x-btn no-print" href="#/">← 15 chức năng</a>') + '</div>';
  }
  /* ---------- tác giả phương pháp và trang giải thích từng công cụ ----------
   * Bản gốc nằm trong assets/ld8-mh.js; bản đang dùng nằm ở trang tính mo_hinh, mỗi lần mở trang giải thích đều đọc lại từ máy chủ. */
  function MHof(k) { return (window.LD8_MODELS || {})[k] || null; }
  function author(k, cls) { var m = MHof(k); return m && m.tacGia ? '<p class="' + cls + '"><b>Tác giả phương pháp:</b> ' + esc(m.tacGia) + '</p>' : ''; }
  function paras(text) {
    var out = '', list = [];
    var flush = function () { if (list.length) { out += '<ul>' + list.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; list = []; } };
    String(text || '').split(/\r?\n/).forEach(function (l) { l = l.trim(); if (!l) return; if (/^[-•]\s+/.test(l)) list.push(l.replace(/^[-•]\s+/, '')); else { flush(); out += '<p>' + esc(l) + '</p>'; } });
    flush();
    return out;
  }
  function refs(text) {
    var rows = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var a = l.split('||'), name = a[0].trim(), url = (a[1] || '').trim();
      return '<li>' + esc(name) + (/^https?:\/\/\S+$/i.test(url) ? '<br><a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + ' ↗</a>' : '') + '</li>';
    });
    return rows.length ? '<ol class="x-refs">' + rows.join('') + '</ol>' : '<p class="x-muted">Chưa ghi tài liệu.</p>';
  }
  function explainHtml(k, m, note) {
    var pg = PAGES[k], sec = function (t, body) { return body ? '<section><h3>' + t + '</h3>' + body + '</section>' : ''; };
    return '<div class="x-crumb"><a href="#/">KPI lãnh đạo</a><span>›</span><a href="#/' + k + '">' + pg.no + '. ' + esc(pg.title) + '</a><span>›</span><b>Giải thích</b></div>' +
      '<div class="x-hero ' + pg.cls + '"><div class="no">' + pg.no + '</div><div><h1>Giải thích: ' + esc(pg.title) + '</h1><p>' + esc(pg.desc) + '</p></div><span class="sp"></span><a class="x-btn pri no-print" href="#/' + k + '">Mở công cụ ›</a><a class="x-btn no-print" href="#/">← 15 chức năng</a></div>' +
      (note ? '<div class="x-note">' + note + '</div>' : '') +
      '<article class="x-card x-explain"><div class="bd">' +
      sec('Tác giả phương pháp', m.tacGia ? '<p class="who">' + esc(m.tacGia) + '</p>' : '') +
      sec('Công cụ này để làm gì', paras(m.mucDich)) + sec('Làm như thế nào', paras(m.cachLam)) + sec('Đọc kết quả thế nào', paras(m.cachDoc)) + sec('Lưu ý khi dùng', paras(m.luuY)) +
      sec('Bài báo, tài liệu khoa học mà công cụ dựa vào', refs(m.taiLieu)) +
      '</div></article><div class="x-foot">Nội dung giải thích lấy từ trang tính mo_hinh của bảng dữ liệu; quản trị sửa chữ ngay trên trang tính đó.</div>';
  }
  async function explain(k, my) {
    try { await Promise.all([needTool(k), needModels()]); } catch (e) { /* vẫn hiện phần đọc từ máy chủ */ }
    if (my !== seq) return;
    var pg = PAGES[k];
    if (!pg) { root.innerHTML = top() + '<div class="x-wrap"><div class="x-note">Không có công cụ này.</div></div>'; return; }
    document.title = 'Giải thích: ' + pg.title + ' – KPI lãnh đạo';
    root.innerHTML = top() + '<div class="x-wrap">' + hero(pg) + progress() + '</div>';
    var m = null, note = '';
    try { var r = await API.call('ldModel', { id: k }); m = r && r.item && (r.item.mucDich || r.item.cachLam) ? r.item : null; if (!m) note = 'Trang tính mo_hinh chưa có nội dung cho công cụ này; đang hiện bản gốc kèm theo phần mềm.'; }
    catch (e) { note = 'Chưa đọc được trang tính mo_hinh (' + esc(e.message || e) + '); đang hiện bản gốc kèm theo phần mềm.'; }
    if (my !== seq) return;
    m = m || MHof(k);
    root.innerHTML = top() + '<div class="x-wrap">' + (m ? explainHtml(k, m, note) : hero(pg) + '<div class="x-note">Chưa có nội dung giải thích cho công cụ này.</div>') + '</div>';
  }
  ACT.giaithich = function (el) { location.hash = '#/giaithich/' + el.dataset.k; };
  function progress() { return '<div class="x-card"><div class="bd"><p class="x-progt x-muted" style="margin-bottom:8px">Đang tải số liệu…</p><div class="x-prog"><i style="width:4%"></i></div></div></div>'; }
  /* ---------- Nạp mô-đun theo yêu cầu ----------
   * Mỗi tệp ld8-a…e giữ 2–4 công cụ. Trang chỉ tải đúng tệp của công cụ đang mở
   * (ví dụ cán bộ mở "Lịch tải theo ngày" thì chỉ tải ld8-a.js), thay vì tải cả 5 tệp như trước.
   * Trang chính 15 nút mới cần đủ cả 5 tệp; phần giải thích mới cần ld8-mh.js. */
  var TOOL_GROUP = { soat: 'a', lich: 'a', baocao: 'a', tudong: 'b', muctieu: 'b', dinhmuc: 'c', canchinh: 'c', nangluc: 'c',
    tincay: 'd', doitrong: 'd', kiemsoat: 'd', quagio: 'd', camket: 'e', phanhoi: 'e', xeploai: 'e' };
  var GROUP_VER = { a: '1', b: '1', c: '2', d: '1', e: '2', mh: '1' }, waiting = {};
  function loadFile(name) {
    if (waiting[name]) return waiting[name];
    return (waiting[name] = new Promise(function (res, rej) {
      var sc = document.createElement('script');
      sc.src = 'assets/ld8-' + name + '.js?v=' + (GROUP_VER[name] || '1');
      sc.onload = function () { res(); };
      sc.onerror = function () { delete waiting[name]; rej(new Error('Không tải được phần mã của công cụ (ld8-' + name + '.js). Hãy kiểm tra đường truyền rồi bấm Thử lại.')); };
      document.head.appendChild(sc);
    }));
  }
  /** Bảo đảm đã nạp tệp chứa công cụ 'key'. */
  function needTool(key) { var g = TOOL_GROUP[key]; return g ? loadFile(g) : Promise.resolve(); }
  /** Trang chính 15 nút: cần tên, mô tả và tác giả của mọi công cụ. */
  function needAll() { return Promise.all(['a', 'b', 'c', 'd', 'e', 'mh'].map(loadFile)); }
  function needModels() { return loadFile('mh'); }

  function needLogin(msg) {
    root.innerHTML = top() + '<div class="x-wrap"><div class="x-card" style="max-width:640px;margin:60px auto"><header><h3>KPI lãnh đạo</h3></header><div class="bd"><p style="margin-bottom:12px">' + msg + '</p><a class="x-btn pri" href="index.html" target="_top">Mở phần mềm KPI để đăng nhập</a> <button class="x-btn" data-act="retry" type="button">Thử lại</button></div></div></div>';
  }
  var seq = 0;
  async function render() {
    var my = ++seq, parts = location.hash.replace(/^#\/?/, '').split('/'), key = parts[0] || '';
    if (!S.boot) return;
    window.scrollTo(0, 0);
    // chỉ tải phần mã của đúng công cụ đang mở; trang chính 15 nút mới tải cả 5 tệp
    try { await (ONLY ? needTool(ONLY) : (TOOL_GROUP[key] ? needTool(key) : (key === 'giaithich' ? Promise.all([needTool(parts[1]), needModels()]) : needAll()))); }
    catch (e) { root.innerHTML = top() + '<div class="x-wrap"><div class="x-note"><b>Không mở được công cụ.</b> ' + esc(e.message || e) + '</div><button class="x-btn" data-act="retry" type="button">Thử lại</button></div>'; return; }
    if (my !== seq) return;
    var pg = PAGES[key];
    if (ONLY) { // chỉ được mở một công cụ: mọi đường dẫn khác đều đưa về công cụ đó
      if (key === 'giaithich' && parts[1] === ONLY) return explain(ONLY, my);
      key = ONLY; pg = PAGES[ONLY];
      if (!pg) { root.innerHTML = top() + '<div class="x-wrap"><div class="x-note">Không có công cụ này.</div></div>'; return; }
    } else {
    if (key === 'giaithich' && PAGES[parts[1]]) return explain(parts[1], my);
    if (!pg) { root.innerHTML = top() + '<div class="x-wrap">' + hubHtml(null) + '</div>'; document.title = 'KPI LÃNH ĐẠO'; hubFill(my); return; }
    }
    document.title = pg.title + ' – KPI lãnh đạo';
    root.innerHTML = top() + '<div class="x-wrap">' + hero(pg) + progress() + '</div>';
    try {
      var html = await pg.render(P[key] || (P[key] = Object.assign({}, pg.state || {})));
      if (my !== seq) return;
      root.innerHTML = top() + '<div class="x-wrap">' + hero(pg) + html + foot() + '</div>';
      if (pg.after) pg.after(P[key]);
    } catch (e) {
      if (my !== seq) return;
      root.innerHTML = top() + '<div class="x-wrap">' + hero(pg) + '<div class="x-note"><b>Không lấy được số liệu.</b> ' + esc(e.message || e) + '</div><button class="x-btn" data-act="retry" type="button">Thử lại</button></div>';
    }
  }
  function foot() { return '<div class="x-foot">Trang chỉ đọc số liệu từ phần mềm KPI, không thay đổi dữ liệu. Định mức: 8 giờ/ngày, 1.904 giờ chuẩn/năm (158,67 giờ/tháng một cán bộ).</div>'; }
  /** Vẽ lại riêng phần thân trang (giữ vị trí cuộn) khi đổi bộ lọc của trang. */
  async function refresh() {
    var key = ONLY || (location.hash.replace(/^#\/?/, '').split('/')[0] || ''), pg = PAGES[key], y = window.scrollY, my = ++seq;
    if (!pg) return render();
    try {
      var html = await pg.render(P[key]);
      if (my !== seq) return;
      root.innerHTML = top() + '<div class="x-wrap">' + hero(pg) + html + foot() + '</div>';
      if (pg.after) pg.after(P[key]);
      window.scrollTo(0, y);
    } catch (e) { toast(e.message || String(e), true); }
  }

  /* ---------- trang chính: 8 nút ---------- */
  var GROUPS = [
    ['A', 'Độ tin cậy', 'Số liệu và điểm chấm có tin được không?', ['soat', 'canchinh', 'tincay', 'doitrong']],
    ['B', 'Tải và sức khoẻ', 'Ai đang quá tải, có bền không?', ['lich', 'kiemsoat', 'quagio']],
    ['C', 'Kết quả và mục tiêu', 'Làm được gì, có đúng trọng tâm không?', ['baocao', 'muctieu', 'camket', 'phanhoi', 'xeploai']],
    ['D', 'Danh mục và phân công', 'Định mức, phân công đã hợp lý chưa?', ['tudong', 'dinhmuc', 'nangluc']]
  ];
  function hubHtml(d) {
    var tile = function (k) {
      var pg = PAGES[k]; if (!pg) return '';
      return '<a class="x-tile ' + pg.cls + '" href="#/' + k + '"><div class="hd"><span class="no">' + pg.no + '</span><span class="ic">' + ICON[pg.icon] + '</span></div><h2>' + esc(pg.title) + '</h2><p>' + esc(pg.desc) + '</p>' + author(k, 'au') + '<div class="ft"><span class="mt" data-metric="' + k + '">…</span><span class="ex" role="button" tabindex="0" data-act="giaithich" data-k="' + k + '" title="Công cụ này để làm gì, làm thế nào, dựa trên công trình nào">Giải thích</span><span class="go">Mở ›</span></div></a>';
    };
    var groups = GROUPS.map(function (g) { return '<section class="x-grp"><header><b>' + g[0] + '</b><div><h2>' + esc(g[1]) + '</h2><p>' + esc(g[2]) + '</p></div></header><div class="x-hub">' + g[3].map(tile).join('') + '</div></section>'; }).join('');
    return '<div class="x-hub-head"><div><h1>KPI LÃNH ĐẠO</h1><p>Mười lăm công cụ, chia bốn nhóm theo bốn câu hỏi của người lãnh đạo: số liệu có tin được không, ai đang quá tải, kết quả có đúng trọng tâm không, định mức và phân công đã hợp lý chưa.</p></div></div>' +
      '<div class="x-strip" id="hubStrip">' + stat('Cán bộ kê khai', '…') + stat('Công việc', '…') + stat('Tổng giờ chuẩn', '…') + stat('So với định mức', '…') + stat('Đã chấm', '…') + '</div>' + groups +
      '<div class="x-info" style="margin-top:18px"><b>Nguyên tắc sử dụng:</b> nên dùng KPI trước hết để điều phối công việc, cân tải và bồi dưỡng cán bộ; thận trọng khi gắn ngay với thu nhập. Nghiên cứu của Weibel, Rost và Osterloh (2010) và tổng kết của OECD (2019) cho thấy trả theo kết quả ở khu vực công chỉ hiệu quả khi mục tiêu rõ, kết quả phụ thuộc vào chính cá nhân và việc đánh giá khách quan; nếu không dễ làm giảm động lực và sinh “chạy chỉ tiêu”.</div>' + foot();
  }
  async function hubFill(my) {
    try {
      var d = await data('ky');
      if (my !== seq) return;
      S.deptList = d.depts;
      var sel = root.querySelector('[data-top="unit"]');
      if (sel && sel.options.length <= 1) sel.innerHTML = '<option value="">Tất cả</option>' + d.depts.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === S.unit ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('');
      var H = sum(d.tasks, function (t) { return t.sh; }), Q = d.staff.length * d.cur.quota, lk = d.tasks.filter(function (t) { return t.lk; }).length, st = loadClass(H, Q, d.L);
      document.getElementById('hubStrip').innerHTML = stat('Cán bộ kê khai', d.staff.length, esc(d.scopeName)) + stat('Công việc', num(d.tasks.length, 0), num(d.staff.length ? d.tasks.length / d.staff.length : 0) + ' việc/người') +
        stat('Tổng giờ chuẩn', num(H, 0), num(d.staff.length ? H / d.staff.length : 0) + ' giờ/người') + stat('So với định mức', pct(Q ? H / Q : 0), ST[st][0] + ' · định mức ' + num(Q, 0) + ' giờ', st === 'qua' ? 'red' : st === 'can' ? 'green' : 'amber') +
        stat('Đã chấm', pct(d.tasks.length ? lk / d.tasks.length : 0), num(lk, 0) + '/' + num(d.tasks.length, 0) + ' việc');
      ORDER.forEach(function (k) {
        var el = root.querySelector('[data-metric="' + k + '"]'), txt = '';
        try { txt = PAGES[k].metric ? PAGES[k].metric(d) : ''; } catch (e) { txt = ''; }
        if (el) el.textContent = txt || 'Sẵn sàng';
      });
    } catch (e) {
      if (my !== seq) return;
      var box = document.getElementById('hubStrip');
      if (box) box.outerHTML = '<div class="x-note"><b>Chưa lấy được số liệu của kỳ.</b> ' + esc(e.message || e) + '</div>';
      ORDER.forEach(function (k) { var el = root.querySelector('[data-metric="' + k + '"]'); if (el) el.textContent = '–'; });
    }
  }

  /* ---------- sự kiện ---------- */
  ACT.reload = function () { S.boards = {}; S.cat = null; toast('Đang tải lại số liệu mới nhất…'); render(); };
  ACT.retry = function () { start(); };
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act],[data-seg]');
    if (!el || !root.contains(el)) return;
    if (el.dataset.seg) { var key = (location.hash.replace(/^#\/?/, '').split('/')[0] || ''); if (P[key]) { P[key][el.dataset.seg] = el.dataset.v; refresh(); } return; }
    var f = ACT[el.dataset.act];
    if (f) { ev.preventDefault(); f(el, ev); }
  });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (!el.dataset) return;
    if (el.dataset.top === 'pid') { S.pid = el.value; try { sessionStorage.setItem('ld8_pid', S.pid); } catch (e) { /* bỏ qua */ } render(); return; }
    if (el.dataset.top === 'unit') { S.unit = el.value; render(); return; }
    if (el.dataset.set) { var key = (location.hash.replace(/^#\/?/, '').split('/')[0] || ''); if (P[key]) { P[key][el.dataset.set] = el.type === 'checkbox' ? el.checked : el.value; refresh(); } }
  });
  window.addEventListener('hashchange', render);

  /** Chọn kỳ hiển thị; trả về false nếu phần mềm chưa có kỳ nào. */
  function pickPeriod() {
    var saved = ''; try { saved = sessionStorage.getItem('ld8_pid') || ''; } catch (e) { /* bỏ qua */ }
    var ps = S.boot.periods || [], pick = ps.filter(function (p) { return p.id === saved; })[0] || ps.filter(function (p) { return p.phase === 'mo' && p.type === 'thang' && p.startDate <= new Date().toISOString().slice(0, 10); })[0] || ps.filter(function (p) { return p.phase !== 'khoa'; })[0] || ps[0];
    if (!pick) return false;
    S.pid = pick.id;
    return true;
  }
  /** Cửa chặn: trang 15 công cụ chỉ dành cho lãnh đạo và quản trị; chế độ một công cụ (?chi=) thì ai cũng mở được. */
  function blocked() { return !ONLY && !S.boot.user.isAdmin && !S.boot.hasReports; }

  async function start() {
    root.innerHTML = '<div class="x-loading">Đang tải…</div>';
    if (!localStorage.getItem('kpi_token')) return needLogin('Anh/chị chưa đăng nhập phần mềm KPI trên trình duyệt này. Hãy đăng nhập ở phần mềm KPI, sau đó quay lại trang này.');
    // Phần mềm KPI đã lưu sẵn thông tin đăng nhập ở lần trước (cùng một trình duyệt): dùng ngay để vẽ trang,
    // rồi hỏi lại máy chủ ở phía sau. Nhờ vậy bớt được một lượt gọi Apps Script (khoảng 2–3 giây) mỗi lần mở trang.
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem('kpi_boot') || 'null'); } catch (e) { saved = null; }
    if (saved && saved.user && (saved.periods || []).length) {
      S.boot = saved;
      if (!blocked() && pickPeriod()) {
        render();
        API.call('bootstrap', {}).then(function (b2) {
          var same = JSON.stringify(b2) === JSON.stringify(saved);
          S.boot = b2;
          if (blocked()) return needLogin('Trang này dành cho lãnh đạo có cán bộ do mình phụ trách và quản trị hệ thống.');
          if (!same) { pickPeriod(); render(); }
        }, function (e) { if (e && e.code === 'AUTH') needLogin('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại ở phần mềm KPI.'); });
        return;
      }
      S.boot = null;
    }
    try { S.boot = await API.call('bootstrap', {}); } catch (e) { S.boot = null; return needLogin('Phiên đăng nhập đã hết hạn hoặc không kết nối được máy chủ (' + esc(e.message || e) + ').'); }
    if (blocked()) return needLogin('Trang này dành cho lãnh đạo có cán bộ do mình phụ trách và quản trị hệ thống.');
    if (!pickPeriod()) return needLogin('Phần mềm chưa có kỳ đánh giá nào.');
    render();
  }

  // tự khởi động (trước đây do ld8-e.js gọi); hoãn một nhịp để window.LD8 kịp có giá trị cho các tệp nạp sau
  setTimeout(start, 0);

  return {
    S: S, P: P, ACT: ACT, ST: ST, COLORS: COLORS, ICON: ICON,
    page: function (key, def) { def.key = key; PAGES[key] = def; ORDER.push(key); },
    start: start, render: render, refresh: refresh, data: data, catalog: catalog, period: period, loadClass: loadClass,
    esc: esc, num: num, pct: pct, sum: sum, by: by, fdate: fdate, plain: plain, shortName: shortName, toast: toast, chip: chip, download: download, csv: csv,
    hbars: hbars, stack: stack, legend: legend, donut: donut, card: card, stat: stat, seg: seg, select: select
  };
})();
