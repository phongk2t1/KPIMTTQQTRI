/* Giao diện phần mềm KPI CÁN BỘ CÔNG CHỨC */
(function () {
  'use strict';
  var API = window.KPI_API, CFG = window.KPI_CONFIG || {};
  var app = document.getElementById('app'), modal = document.getElementById('modal');
  var S = { user: null, hasReports: false, units: [], periods: [], config: {}, canUpload: false, periodId: '', ov: null, ovKey: '', st: null, cat: null };
  var E = null;   // phiếu đang mở
  var ADMIN = null; // dữ liệu trang quản trị
  var TVQ = { ids: {}, q: '' }; // Quản trị › Quyền xem tivi
  var FQ = { q: '' }; // Quản trị › Phân quyền chức năng: FQ[khoá chức năng][CCCD] = 1
  var LK = { d: null, run: null, add: null }; // Quản trị › Cập nhật KPI từ link
  var USE = { d: null, from: '', to: '', unit: '', kind: '', q: '' }; // trang Nhật ký sử dụng

  var LEVEL = {};
  Object.keys(KPI_LEVELS).forEach(function (k) { LEVEL[k] = KPI_LEVELS[k].name; });
  var STATUS = {
    khong_ke: ['Không tự kê', 'b-gray'], chua_lap: ['Chưa lập', 'b-gray'], nhap: ['Đang soạn', 'b-gray'], cho_duyet: ['Chờ đánh giá', 'b-blue'],
    yeu_cau_sua: ['Yêu cầu sửa', 'b-amber'], da_chot: ['Đã đánh giá', 'b-green']
  };
  var TYPE = { thang: 'Tháng', quy: 'Quý', nam: 'Năm' };
  var APP_TITLE = 'KPI CÁN BỘ CÔNG CHỨC', APP_SUB = 'Phần mềm đánh giá KPI dành cho cán bộ công chức';
  var LOGO = '<svg class="logo" viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>' +
    '<rect width="48" height="48" rx="13" fill="url(#lg)"/><g stroke="#fff" stroke-opacity=".55" stroke-width="1.6"><path d="M12 33 21 22 M21 22 30 27 M30 27 37 14"/></g>' +
    '<circle cx="12" cy="33" r="3" fill="#fff"/><circle cx="21" cy="22" r="3" fill="#fff"/><circle cx="30" cy="27" r="3" fill="#fff"/>' +
    '<path fill="#fff" d="M37 7l1.7 4.3L43 13l-4.3 1.7L37 19l-1.7-4.3L31 13l4.3-1.7z"/></svg>';

  /* ---------- Tiện ích ---------- */
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function has(v) { return v !== undefined && v !== null && v !== ''; }
  function fmt(n) { return has(n) ? Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : '–'; }
  function fdate(s) { if (!s) return ''; var p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; }
  function ftime(s) { try { return new Date(s).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return s; } }
  function badge(st) { var b = STATUS[st] || [st, 'b-gray']; return '<span class="badge ' + b[1] + '">' + h(b[0]) + '</span>'; }
  function unitName(id) { var u = S.units.filter(function (x) { return x.id === id; })[0]; return u ? u.name : ''; }
  function period() { return S.periods.filter(function (p) { return p.id === S.periodId; })[0] || null; }
  function toast(msg, bad) {
    var d = document.createElement('div');
    if (bad) d.className = 'bad';
    d.textContent = msg;
    document.getElementById('toast').appendChild(d);
    setTimeout(function () { d.remove(); }, bad ? 6000 : 3000);
  }
  async function api(action, data) {
    if (!READS[action]) dropKept(); // có thao tác ghi: bản lưu tạm không còn đúng
    try { return await API.call(action, data); }
    catch (e) {
      if (e.code === 'AUTH') { logout(); }
      throw e;
    }
  }
  /** Chạy một thao tác, khoá nút khi đang xử lý, báo lỗi bằng thông báo nổi. */
  async function run(btn, fn) {
    if (btn) btn.disabled = true;
    try { await fn(); }
    catch (e) { toast(e.message || 'Có lỗi xảy ra.', true); }
    finally { if (btn) btn.disabled = false; }
  }
  function setBoot(b) {
    S.user = b.user; S.hasReports = b.hasReports; S.units = b.units; S.periods = b.periods; S.config = b.config; S.canUpload = b.canUpload; S.canAssign = !!b.canAssign; S.canTv = !!b.canTv; S.canLd = !!b.canLd; S.canPp1 = !!b.canPp1;
    S.feat = b.feat || {}; // chức năng được quản trị bật cho người này
    if (!period()) {
      var open = S.periods.filter(function (p) { return p.phase === 'mo'; })[0] || S.periods.filter(function (p) { return p.phase !== 'khoa'; })[0];
      S.periodId = (open || S.periods[0] || { id: '' }).id;
    }
    S.ov = null; S.st = null;
    if (b.pre && b.pre.periodId === S.periodId) { S.ov = b.pre.ov; S.ovKey = S.periodId; S.st = b.pre.st; keep('ov:' + S.periodId, S.ov); keep('st', S.st); }
    try { var c = Object.assign({}, b); delete c.pre; localStorage.setItem('kpi_boot', JSON.stringify(c)); } catch (e) { /* bỏ qua */ }
  }
  /* Bản lưu tạm trên trình duyệt để mở trang là có ngay số liệu lần trước, rồi làm mới ngầm. Mọi thao tác ghi đều xoá bản lưu. */
  var READS = { pp2Get: 1, pp2List: 1, assignBoard: 1, evidenceSources: 1, bootstrap: 1, overview: 1, stats: 1, getEvaluation: 1, tasksFrom: 1, adminList: 1, evidenceGet: 1, libraryFind: 1, adminLibraryList: 1, rating: 1, catalog: 1, adminUsage: 1 };
  function keep(k, v) { try { sessionStorage.setItem('kpi_c:' + k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } }
  function kept(k) { try { return JSON.parse(sessionStorage.getItem('kpi_c:' + k) || 'null'); } catch (e) { return null; } }
  function dropKept() { try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('kpi_c:') === 0) sessionStorage.removeItem(k); }); } catch (e) { /* bỏ qua */ } }
  /** Sau khi làm mới ngầm mà số liệu khác bản đang hiện: vẽ lại, trừ khi đang mở phiếu (tránh mất nội dung đang gõ). */
  function redrawIfList() {
    var r = location.hash.replace(/^#\/?/, '').split('/')[0] || 'tongquan';
    if (['tongquan', 'duyet', 'baocao'].indexOf(r) >= 0 && !modal.innerHTML) render();
  }
  function logout() {
    localStorage.removeItem('kpi_token'); localStorage.removeItem('kpi_boot'); dropKept();
    S.user = null; S.ov = null; S.st = null; E = null; ADMIN = null; DASH = { type: '', id: '' };
    location.hash = '';
    render();
  }
  async function overview(force) {
    if (!S.periodId) return { rows: [], trend: [] };
    if (force || !S.ov || S.ovKey !== S.periodId) {
      var pid = S.periodId, old = force ? null : kept('ov:' + pid);
      var fresh = api('overview', { periodId: pid }).then(function (d) {
        keep('ov:' + pid, d);
        if (S.periodId === pid) { var changed = old && JSON.stringify(old) !== JSON.stringify(d); S.ov = d; S.ovKey = pid; if (changed) redrawIfList(); }
        return d;
      });
      if (old) { S.ov = old; S.ovKey = pid; fresh.catch(function () {}); } else await fresh;
    }
    return S.ov;
  }
  /** Điểm từng kỳ của mọi người trong phạm vi được xem; dùng cho các biểu đồ nhiều kỳ. */
  async function stats() {
    if (!S.st) {
      var old = kept('st');
      var fresh = api('stats').then(function (d) { keep('st', d); var changed = old && JSON.stringify(old) !== JSON.stringify(d); S.st = d; if (changed) redrawIfList(); return d; });
      if (old) { S.st = old; fresh.catch(function () {}); } else await fresh;
    }
    return S.st;
  }

  /* ---------- Đăng nhập ---------- */
  function renderLogin() {
    var note = API.testAccount ? '<p class="muted small" style="margin-top:14px">Đang chạy thử trên máy với dữ liệu mẫu. Tài khoản thử: ' + h(API.testAccount.id) + ' / ' + h(API.testAccount.password) + '</p>' : '';
    app.innerHTML = '<div class="login"><form class="login-card" id="loginForm">' +
      '<div class="brand">' + LOGO + '<div><b>' + APP_TITLE + '</b><small>' + APP_SUB + '</small></div></div>' +
      '<h1>Đăng nhập</h1>' +
      '<label class="f"><span>Tên đăng nhập (số CCCD)</span><input type="text" name="username" inputmode="numeric" autocomplete="username" required autofocus></label>' +
      '<label class="f"><span>Mật khẩu</span><input type="password" name="password" autocomplete="current-password" required></label>' +
      '<div class="err" id="loginErr"></div>' +
      '<button class="btn primary" style="width:100%;justify-content:center">Đăng nhập</button>' + note + '</form></div>';
    $('#loginForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target;
      doLogin(f.username.value, f.password.value, $('button.primary', f));
    });
  }
  async function doLogin(username, password, btn) {
    if (btn) btn.disabled = true;
    try {
      var r = await API.call('login', { username: username, password: password, pre: 1 });
      localStorage.setItem('kpi_token', r.token);
      setBoot(r.boot);
      location.hash = '#/tongquan';
      render();
    } catch (e) {
      var el = $('#loginErr');
      if (el) el.textContent = e.message; else toast(e.message, true);
      if (btn) btn.disabled = false;
    }
  }

  /* ---------- Khung trang ---------- */
  var NAV_GROUP = { ldtong: 'DASHBOARD LÃNH ĐẠO', ldcanbo: 'DASHBOARD LÃNH ĐẠO', ldhoso: 'DASHBOARD LÃNH ĐẠO', ldsosanh: 'DASHBOARD LÃNH ĐẠO', ldngay: 'DASHBOARD LÃNH ĐẠO', kpild: 'DASHBOARD LÃNH ĐẠO', chieutivi: 'DASHBOARD LÃNH ĐẠO', tudanhgia: 'ĐÁNH GIÁ KPI PP1', duyet: 'ĐÁNH GIÁ KPI PP1', pp2: 'ĐÁNH GIÁ KPI PP2', pp2duyet: 'ĐÁNH GIÁ KPI PP2', chamcho: 'ĐÁNH GIÁ KPI PP2' };
  function navOpen() { try { return JSON.parse(localStorage.getItem('kpi_nav') || '{}') || {}; } catch (e) { return {}; } }
  /* Menu theo phân quyền (Quản trị › Phân quyền chức năng).
   *   Ai cũng có: Tự đánh giá (PP2), Hồ sơ của tôi, Đổi mật khẩu; thêm Quản trị nếu là quản trị.
   *   Từ cấp phó trở lên có sẵn: Đánh giá cấp dưới (PP2), Việc chờ chấm, Tải trong ngày.
   *   Mọi chức năng còn lại chỉ hiện khi quản trị bật cho từng người. */
  function navItems() {
    var u = S.user, F = S.feat || {}, items = [];
    if (F.tongquan) items.push(['tongquan', 'Tổng quan']);
    if (F.ld && (S.hasReports || u.isAdmin)) items.push(['ldtong', 'Toàn cơ quan'], ['ldcanbo', 'Khối lượng theo cán bộ'], ['ldhoso', 'Hồ sơ cán bộ'], ['ldsosanh', 'So sánh cán bộ'], ['ldngay', 'Tải trong ngày'], ['kpild', 'KPI lãnh đạo (15 công cụ)']); // mục cuối hiện trang kpi-lanh-dao.html trong khung
    if (F.tv) items.push(['chieutivi', 'Chiếu tivi']); // mở trang tivi-kpi.html toàn màn hình
    if (F.pp1 && u.selfEval) items.push(['tudanhgia', 'Tự đánh giá']);  // nhóm ĐÁNH GIÁ KPI PP1
    if (F.pp1 && S.hasReports) items.push(['duyet', 'Đánh giá cấp dưới']);
    if (u.selfEval) items.push(['pp2', 'Tự đánh giá']);                 // nhóm ĐÁNH GIÁ KPI PP2
    if (F.pp2duyet) items.push(['pp2duyet', 'Đánh giá cấp dưới']);
    if (F.chamcho) items.push(['chamcho', 'Việc chờ chấm']);            // việc cán bộ chuyển sang để mình chấm điểm
    items.push(['hoso', 'Hồ sơ của tôi']);                              // hồ sơ của chính mình, xem được theo từng kỳ
    items.push(['lichtai', 'Lịch tải theo ngày']); // công cụ 2 của KPI lãnh đạo (Karasek): cán bộ thấy lịch của chính mình, từ cấp phó trở lên thấy cả đơn vị
    if (F.giaoviec && S.canAssign) items.push(['giaoviec', 'Giao việc']);
    if (F.baocao) items.push(['baocao', 'KPI tổng hợp']);
    if ((S.config.rule || {}).useRating && F.xeploai) items.push(['xeploai', 'Xếp loại']);
    if (F.tieuchi) items.push(['tieuchi', 'Bảng tiêu chí']);
    if (u.isAdmin) items.push(['quantri', 'Quản trị']);
    items.push(['matkhau', 'Đổi mật khẩu']);
    return items;
  }
  function sideOff() { try { return localStorage.getItem('kpi_side') === 'off'; } catch (e) { return false; } }

  /* ---------- Thanh tab dưới màn hình điện thoại ----------
   * Điện thoại không có chỗ cho menu dọc, nên bốn mục hay dùng nhất đưa xuống thanh tab cố định ở đáy
   * (ngón tay cầm máy với tới được), mục còn lại gom vào nút "Menu" mở đúng bảng điều hướng cũ.
   * Chỉ là lớp điều hướng khác cho cùng danh sách navItems(): không thêm quyền, không thêm trang. */
  var TAB_IC = {
    tongquan: '<path d="M4 13h7V4H4v9Zm0 7h7v-5H4v5Zm9 0h7v-9h-7v9Zm0-16v5h7V4h-7Z"/>',
    pp2: '<path d="M8 3h8l4 4v14H4V3h4Zm0 2H6v14h12V8h-4V5H8Zm-1 7h10v2H7v-2Zm0 4h7v2H7v-2Z"/>',
    pp2duyet: '<path d="M4 4h16v2H4V4Zm0 5h16v2H4V9Zm0 5h9v2H4v-2Zm13.5 6-3-3 1.4-1.4 1.6 1.6 3.6-3.6L22.5 14l-5 6Z"/>',
    chamcho: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm1 3h-2v6l4.5 2.7 1-1.7-3.5-2V7Z"/>',
    lichtai: '<path d="M7 2v2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7Zm12 8v9H5v-9h14Z"/>',
    hoso: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4 0-8 2-8 4.5V21h16v-2.5C20 16 16 14 12 14Z"/>',
    ldtong: '<path d="M4 20h16v2H4v-2Zm2-7h3v6H6v-6Zm5-5h3v11h-3V8Zm5-5h3v16h-3V3Z"/>',
    giaoviec: '<path d="M3 3h18v4H3V3Zm0 6h8v12H3V9Zm10 0h8v5h-8V9Zm0 7h8v5h-8v-5Z"/>',
    baocao: '<path d="M5 3h9l5 5v13H5V3Zm8 1.5V9h4.5L13 4.5ZM7 12h10v2H7v-2Zm0 4h10v2H7v-2Z"/>',
    quantri: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm9 4-2.1 1.3.4 2.4-2.2 1.1-1.7-1.8-2.4.5-.9 2.3h-2.2l-.9-2.3-2.4-.5-1.7 1.8-2.2-1.1.4-2.4L3 12l2.1-1.3-.4-2.4 2.2-1.1 1.7 1.8 2.4-.5.9-2.3h2.2l.9 2.3 2.4.5 1.7-1.8 2.2 1.1-.4 2.4L21 12Z"/>',
    matkhau: '<path d="M12 2a5 5 0 0 0-5 5v3H5v12h14V10h-2V7a5 5 0 0 0-5-5Zm0 2a3 3 0 0 1 3 3v3H9V7a3 3 0 0 1 3-3Z"/>',
    menu: '<path d="M3 6h18v2H3V6Zm0 5h18v2H3v-2Zm0 5h18v2H3v-2Z"/>'
  };
  var TAB_NAME = { pp2: 'Kê khai', pp2duyet: 'Chấm điểm', chamcho: 'Chờ chấm', lichtai: 'Lịch tải', tongquan: 'Tổng quan', hoso: 'Hồ sơ', ldtong: 'Lãnh đạo', giaoviec: 'Giao việc', baocao: 'Tổng hợp', quantri: 'Quản trị', matkhau: 'Mật khẩu' };
  var TAB_ORDER = ['tongquan', 'pp2', 'pp2duyet', 'chamcho', 'lichtai', 'ldtong', 'hoso', 'giaoviec', 'baocao', 'quantri', 'matkhau'];
  /** Bốn tab dưới đáy: lấy theo thứ tự ưu tiên trong số các mục người này được thấy, và luôn có trang đang mở. */
  function tabItems(navAll, route) {
    var có = {}, out = [];
    navAll.forEach(function (n) { có[n[0]] = 1; });
    TAB_ORDER.forEach(function (k) { if (có[k] && TAB_IC[k] && out.length < 4) out.push(k); });
    if (có[route] && TAB_IC[route] && out.indexOf(route) < 0) out[3] = route;
    return out;
  }
  function tabBar(navAll, route) {
    var ic = function (k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + TAB_IC[k] + '</svg>'; };
    var tabs = tabItems(navAll, route).map(function (k) {
      return '<a class="tab' + (route === k ? ' on' : '') + '" href="#/' + k + '">' + ic(k) + '<span>' + h(TAB_NAME[k] || k) + '</span></a>';
    }).join('');
    return '<nav class="tabbar no-print" aria-label="Điều hướng nhanh">' + tabs +
      '<button type="button" class="tab" data-act="toggleSide" aria-label="Mở menu đầy đủ">' + ic('menu') + '<span>Menu</span></button></nav>';
  }
  function shell(route, title, showPeriod) {
    var navLink = function (n) {
      var on = route === n[0] || (n[0] === (S.hasReports ? 'duyet' : 'baocao') && route === 'phieu') || (n[0] === 'pp2duyet' && route === 'pp2phieu');
      return '<a class="nav' + (on ? ' on' : '') + (NAV_GROUP[n[0]] ? ' sub' : '') + '" href="#/' + n[0] + '">' + n[1] + '</a>';
    };
    // Gom menu thành nhóm: PP1 (hai trang có từ trước) và PP2 (hai trang kê khai, chấm theo bảng tính H – Q – T). Các mục khác giữ nguyên thứ tự.
    var navAll = navItems(), nav = '', shown = {};
    navAll.forEach(function (n) {
      var g = NAV_GROUP[n[0]];
      if (!g) { nav += navLink(n); return; }
      if (shown[g]) return;
      shown[g] = true;
      // Nhóm đóng/mở được: bấm tên nhóm để mở menu con, bấm lại để đóng; nhóm chứa trang đang xem luôn mở; trình duyệt nhớ lựa chọn.
      var subs = navAll.filter(function (x) { return NAV_GROUP[x[0]] === g; }), here = subs.some(function (x) { return x[0] === route || (x[0] === 'duyet' && route === 'phieu') || (x[0] === 'pp2duyet' && route === 'pp2phieu'); });
      var open = here || navOpen()[g] === 1;
      nav += '<button type="button" class="navgrp' + (open ? ' open' : '') + '" data-act="navGrp" data-g="' + g + '" aria-expanded="' + open + '"><span>' + g + '</span><i></i></button>' +
        '<div class="navsub"' + (open ? '' : ' hidden') + '>' + subs.map(navLink).join('') + '</div>';
    });
    var sel = showPeriod && S.periods.length ? '<label class="period no-print"><span class="muted small">Kỳ đánh giá</span><select id="periodSel">' +
      S.periods.map(function (p) { return '<option value="' + h(p.id) + '"' + (p.id === S.periodId ? ' selected' : '') + '>' + h(p.name) + (p.phase === 'khoa' ? ' (đã khoá)' : p.phase === 'chot' ? ' (đã chốt nhập)' : '') + '</option>'; }).join('') +
      '</select></label>' : '';
    app.innerHTML = '<div class="shell' + (sideOff() ? ' side-off' : '') + '"><aside class="side">' +
      '<div class="brand">' + LOGO + '<div><b>' + APP_TITLE + '</b><small>' + h(S.config.orgName || APP_SUB) + '</small></div></div>' + nav +
      '<div class="who"><span><b>' + h(S.user.fullName) + '</b>' + h(S.user.title || LEVEL[S.user.level]) + '<br>' + h(unitName(S.user.unitId)) + '</span>' +
      '<button class="btn" data-act="logout">Đăng xuất</button></div></aside>' +
      '<main class="main"><div class="top"><div class="ttl"><button class="burger no-print" data-act="toggleSide" aria-label="Ẩn hoặc hiện bảng điều hướng bên trái" title="Ẩn / hiện bảng bên trái"><span></span><span></span><span></span></button><h1>' + h(title) + '</h1></div>' + sel + '</div><div id="view"><div class="loading">Đang tải…</div></div></main>' + tabBar(navAll, route) + '</div>';
    var ps = $('#periodSel');
    if (ps) ps.addEventListener('change', function () { S.periodId = ps.value; S.ov = null; render(); });
    return $('#view');
  }

  /** Hiện số phiếu đang chờ người dùng xử lý trên mục "Duyệt đánh giá". */
  function updateBadge() {
    if (!S.user || !S.hasReports || !S.periodId) return;
    overview().then(function (ov) {
      var a = $('.side a.nav[href="#/duyet"]');
      if (!a) return;
      var n = ov.rows.filter(function (x) { return x.canReview; }).length;
      var old = $('.count', a);
      if (old) old.remove();
      if (n) a.insertAdjacentHTML('beforeend', '<span class="count">' + n + '</span>');
    }).catch(function () { /* số đếm không quan trọng bằng nội dung trang */ });
  }

  function selectedRows() { var out = []; E.tasks.forEach(function (t, i) { if (E.sel[t.id]) out.push(i); }); return out; }
  /** Người phụ trách chấm (mode 'score') hoặc chỉ gửi nhận xét và mở cho sửa lại (mode 'note') các công việc ở những dòng đã cho. */
  function doScore(rows, mode, btn) {
    if (!rows.length) return toast('Chưa chọn công việc nào. Tích ô ở đầu dòng công việc.', true);
    for (var k = 0; k < rows.length; k++) {
      var t = E.tasks[rows[k]], no = 'Công việc số ' + (rows[k] + 1);
      if (t.isNew && !String(t.name).trim()) return toast(no + ' (việc thêm mới) chưa ghi tên.', true);
      if (mode === 'score' && t.apKind === 'phe' && t.apTo) { // trình cấp trên phê duyệt: cấp trên mới chấm H, Q, T
        if (!t.code) return toast(no + ' chưa có mã trong Danh mục sản phẩm nên không trình phê duyệt được. Hãy chọn “Chấm ký duyệt”.', true);
        continue;
      }
      if (mode === 'score' && !t.code && !KPI_calc(t.m)) return toast(no + ' chưa chọn đủ 5 mức A–E ở khối lãnh đạo chấm.', true);
      if (mode === 'score' && t.code && (t.m || []).some(function (v) { return v; }) && !KPI_calc(t.m)) return toast(no + ': muốn điều chỉnh theo A–E thì chọn đủ 5 mức ở khối lãnh đạo, không thì để trống cả 5.', true);
      if (mode === 'score' && t.code && (Number(t.H) < 1 || Number(t.Q) < 1 || Number(t.T) < 1) && !String(t.note || '').trim()) return toast(no + ' bị giảm điểm (H, Q hoặc T dưới 1): hãy ghi lý do ở ô nhận xét để cán bộ được biết.', true);
      if (mode === 'note' && t.isNew) return toast(no + ' là việc mới thêm, hãy bấm Chấm điểm để lưu.', true);
      if (mode === 'note' && !String(t.note || '').trim()) return toast(no + ' chưa có nhận xét. Ghi nhận xét để cán bộ biết cần điều chỉnh gì.', true);
    }
    if (rows.length > 1 && mode !== 'assign' && !confirm((mode === 'score' ? 'Chấm điểm ' : 'Gửi nhận xét và cho sửa lại ') + rows.length + ' công việc đã chọn?')) return;
    var sent = rows.map(function (i) { return E.tasks[i]; });
    var keep = E.tasks.filter(function (t) { return sent.indexOf(t) < 0; }); // giữ lại những gì đang sửa dở ở các dòng khác
    run(btn, async function () {
      var d = await api('score', {
        periodId: S.periodId, userId: E.d.owner.id, mode: mode,
        tasks: sent.map(function (t) { var x = t.isNew ? { isNew: true, name: t.name, product: t.product, qty: t.qty, month: t.month, m: t.m, note: t.note } : { id: t.id, m: t.m, note: t.note };
          x.progress = t.mProgress; x.doneDate = t.mDone; x.bonus = t.mBonus; x.ot = !!t.ot; x.oq = !!t.oq; // phần người phụ trách xác nhận
          if (t.isNew && t.src) x.src = t.src; // giao nối tiếp từ việc của người giao
          if (t.isNew) { x.workDate = t.workDate; x.actual = t.actual; x.plan = t.plan; }
          if (t.code) { x.code = t.code; x.h = t.H; x.q = t.Q; x.t = t.T; x.deadline = t.deadline; } // việc trong Danh mục sản phẩm
          if (t.apKind === 'phe' && t.apTo) x.approve = { kind: 'phe', to: t.apTo }; // chuyển cấp trên phê duyệt thay vì tự ký duyệt
          return x;
        })
      });
      S.ov = null; S.st = null;
      setEval(d);
      keep.forEach(function (k) {
        if (k.isNew) { E.tasks.push(k); E.sel[k.id] = true; return; }
        var cur = E.tasks.filter(function (x) { return x.id === k.id; })[0];
        if (cur && !cur.locked) { cur.m = k.m; cur.note = k.note; }
      });
      redrawTable();
      var fw = sent.filter(function (t) { return t.apKind === 'phe' && t.apTo; }).length;
      toast(mode === 'assign' ? 'Đã giao ' + sent.length + ' công việc cho cán bộ.'
        : mode === 'score' ? (fw ? 'Đã chuyển ' + fw + ' việc lên cấp trên phê duyệt' + (sent.length > fw ? ', chấm ' + (sent.length - fw) + ' việc.' : '.') : 'Đã chấm điểm ' + sent.length + ' công việc.')
        : 'Đã gửi nhận xét, cán bộ được sửa lại ' + sent.length + ' công việc.');
    });
  }

  var PREV = [];
  async function loadPrev() {
    var box = $('#prevList'), sel = $('#prevSel');
    if (!box || !sel) return;
    try {
      var r = await api('tasksFrom', { periodId: S.periodId, fromPeriodId: sel.value });
      PREV = r.tasks;
      box.className = 'pick';
      box.innerHTML = '<label style="font-weight:700"><input type="checkbox" id="prevAll" checked>Chọn tất cả (' + PREV.length + ')</label>' + PREV.map(function (t, i) {
        var c = KPI_calc(t.s), m = KPI_calc(t.pm);
        return '<label><input type="checkbox" data-i="' + i + '" checked><span>' + h(t.name) + '<br><span class="muted small">' + h(t.product) + ' · SL ' + fmt(t.qty) + (c ? ' · tự chấm ' + c.n : '') + (m ? ' · đã được chấm ' + m.n + ' (' + fmt(m.point) + 'đ)' : '') + (t.repeat ? ' · lặp lại' : '') + '</span></span></label>';
      }).join('');
    } catch (e) { box.textContent = e.message; }
  }
  function redrawDash() {
    if (!S.ov) return render();
    $('#view').innerHTML = dashboardHtml(S.ov);
    var f = document.getElementById('dashFocus');
    if (f) f.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  var TITLES = { tongquan: 'Tổng quan', tudanhgia: 'Phiếu tự đánh giá', phieu: 'Phiếu đánh giá', duyet: 'Đánh giá cấp dưới', baocao: 'KPI tổng hợp', xeploai: 'Xếp loại chất lượng', pp2: 'Tự đánh giá (PP2)', pp2duyet: 'Đánh giá cấp dưới (PP2)', pp2phieu: 'Phiếu đánh giá (PP2)', ldtong: 'Dashboard lãnh đạo', ldcanbo: 'Dashboard lãnh đạo', ldhoso: 'Dashboard lãnh đạo', hoso: 'Hồ sơ của tôi', ldsosanh: 'Dashboard lãnh đạo', ldngay: 'Tải công việc trong ngày', lichtai: 'Lịch tải theo ngày', chamcho: 'Việc cán bộ chuyển đến chờ chấm điểm', kpild: 'KPI lãnh đạo', giaoviec: 'Giao việc và theo dõi tiến độ', quantri: 'Quản trị hệ thống', tieuchi: 'Bảng tiêu chí chấm điểm', matkhau: 'Đổi mật khẩu' };
  var renderSeq = 0;
  async function render() {
    modal.innerHTML = '';
    if (!S.user) return renderLogin();
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    var nav = navItems().map(function (n) { return n[0]; });
    // đăng nhập vào là thấy ngay việc cần làm trong ngày; ai được bật Tổng quan thì vẫn vào Tổng quan như cũ
    var home = nav.indexOf('tongquan') >= 0 ? 'tongquan' : nav.indexOf('lichtai') >= 0 ? 'lichtai' : nav.indexOf('pp2') >= 0 ? 'pp2' : nav[0] || 'matkhau';
    var route = parts[0] || home, arg = parts[1] ? decodeURIComponent(parts[1]) : '';
    var allowed = nav.concat(S.canPp1 && (S.hasReports || S.user.isAdmin || S.canAssign) ? ['phieu'] : [])
      .concat((S.feat || {}).pp2duyet || S.hasReports || S.user.isAdmin || S.canAssign ? ['pp2phieu'] : []);
    if (S.user.mustChange) route = 'matkhau';
    else if (allowed.indexOf(route) < 0) route = home;
    if (route === 'chieutivi') { // lấy mã trình chiếu rồi chuyển sang trang tivi; trang đó tự chạy, tự cập nhật mỗi giờ
      try { var tv = await api('tvOpen', {}); location.replace('tivi-kpi.html' + location.search + '#k=' + encodeURIComponent(tv.key)); } catch (e) { toast(e.message, true); location.hash = '#/ldtong'; }
      return;
    }
    var seq = ++renderSeq;
    S.pp2 = route.indexOf('pp2') === 0; // PP2 dùng chung phiếu, dữ liệu và mọi chức năng với PP1, chỉ khác cách trình bày bảng và cách chấm
    var view = shell(route, TITLES[route], ['tongquan', 'tudanhgia', 'phieu', 'duyet', 'baocao', 'xeploai', 'giaoviec', 'pp2', 'pp2duyet', 'pp2phieu', 'ldtong', 'ldcanbo', 'ldhoso', 'hoso', 'ldsosanh', 'ldngay', 'chamcho'].indexOf(route) >= 0);
    try {
      var needPeriod = ['tongquan', 'tudanhgia', 'phieu', 'duyet', 'baocao', 'xeploai', 'giaoviec', 'pp2', 'pp2duyet', 'pp2phieu', 'ldtong', 'ldcanbo', 'ldhoso', 'hoso', 'ldsosanh', 'chamcho'].indexOf(route) >= 0;
      if (needPeriod && !S.periodId) {
        view.innerHTML = '<div class="card">Chưa có kỳ đánh giá nào. ' + (S.user.isAdmin ? 'Vào <a href="#/quantri/periods">Quản trị › Kỳ đánh giá</a> để tạo.' : 'Vui lòng liên hệ quản trị viên.') + '</div>';
        return;
      }
      var html;
      if (route === 'tongquan') html = dashboardHtml((await Promise.all([overview(), stats()]))[0]);
      else if (route === 'duyet') html = reviewHtml(await overview());
      else if (route === 'baocao') html = reportHtml(await overview());
      else if (route === 'giaoviec') { var gv = await Promise.all([api('assignBoard', { periodId: S.periodId }), ensureCat().catch(function () { return []; })]); GV.d = gv[0]; loadMyTasks(); html = assignHtml(arg); }
      else if (route === 'pp2' || route === 'pp2phieu') {
        var d2 = await api('getEvaluation', { periodId: S.periodId, userId: route === 'pp2phieu' ? arg : '' });
        if (seq !== renderSeq) return;
        await ensureCat().catch(function () { return []; });
        setEval(d2);
        return;
      }
      else if (route === 'lichtai') html = '<iframe src="kpi-lanh-dao.html' + (location.search ? location.search + '&' : '?') + 'khung=1&chi=lich#/lich" title="Lịch tải theo ngày" style="display:block;width:100%;height:calc(100vh - 96px);min-height:560px;border:0;border-radius:16px;background:#eef4fd"></iframe>'; // chỉ công cụ 2 của trang kpi-lanh-dao.html
      else if (route === 'kpild') html = '<iframe src="kpi-lanh-dao.html' + (location.search ? location.search + '&' : '?') + 'khung=1" title="KPI lãnh đạo – 15 công cụ" style="display:block;width:100%;height:calc(100vh - 96px);min-height:560px;border:0;border-radius:16px;background:#eef4fd"></iframe>'; // trang riêng kpi-lanh-dao.html hiện ngay trong khung phần mềm
      else if (route === 'ldtong') html = ldOrgHtml(await ldData());
      else if (route === 'ldcanbo') html = ldStaffHtml(await ldData());
      else if (route === 'ldhoso') { var ld3 = await Promise.all([ldData(), ldProfile(arg)]); html = ldProfileHtml(ld3[0], ld3[1]); }
      else if (route === 'hoso') { var mp = await ldProfile(S.user.id); html = ldProfileHtml({ people: [], period: mp.period }, mp, true); } // hồ sơ của chính mình
      else if (route === 'ldsosanh') { var ld4 = await ldData(); html = ldCompareHtml(ld4, await ldCmpTrends()); }
      else if (route === 'ldngay') html = ldayHtml(await ldayData()); // tải trong ngày: tự chọn ngày, không phụ thuộc kỳ đang chọn
      else if (route === 'chamcho') html = cqHtml(await api('scoreQueue', { periodId: S.periodId }));
      else if (route === 'pp2duyet') html = reviewHtml(await api('overview', { periodId: S.periodId, p2: 1 }));
      else if (route === 'xeploai') { RT = await api('rating', { periodId: S.periodId }); html = ratingHtml(); }
      else if (route === 'tudanhgia' || route === 'phieu') {
        var d = await api('getEvaluation', { periodId: S.periodId, userId: route === 'phieu' ? arg : '' });
        if (seq !== renderSeq) return;
        setEval(d);
        return;
      } else if (route === 'quantri') {
        ADMIN = await api('adminList');
        if (arg === 'catalog') S.cat = (await api('catalog')).items;
        if (arg === 'usage') USE.d = await api('adminUsage', { from: USE.from, to: USE.to });
        if (arg === 'tivi') { TVQ.ids = {}; (await api('adminTvUsers', {})).ids.forEach(function (id) { TVQ.ids[id] = 1; }); }
        if (arg === 'quyen') { var fq = await api('adminFeatureUsers', {}); FQ_GRP.forEach(function (g) { FQ[g[0]] = {}; (fq[g[0]] || []).forEach(function (id) { FQ[g[0]][id] = 1; }); }); }
        if (arg === 'link') LK.d = await api('adminLinkSources', {});
        html = adminHtml(arg || 'users');
      } else if (route === 'tieuchi') html = modelHtml();
      else html = passwordHtml();
      if (seq !== renderSeq) return;
      view.innerHTML = html;
      updateBadge();
    } catch (e) {
      if (seq !== renderSeq || !S.user) return;
      view.innerHTML = '<div class="card"><b>Không tải được dữ liệu.</b><div class="muted">' + h(e.message) + '</div></div>';
    }
  }

  /* ---------- Tổng quan ---------- */
  function daysLeft(p) {
    if (!p || !p.deadline) return null;
    var t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((new Date(p.deadline + 'T00:00:00') - t) / 86400000);
  }
  function trendHtml(trend) {
    var t = trend.filter(function (x) { return x.avg != null || x.periodId === S.periodId; }).slice(-8);
    if (!t.some(function (x) { return x.avg != null; })) return '<div class="muted">Chưa có kỳ nào có phiếu được đánh giá.</div>';
    var top = Math.max.apply(null, t.map(function (x) { return x.avg || 0; })) || 1;
    return '<div class="trend">' + t.map(function (x) {
      return '<div class="col' + (x.periodId === S.periodId ? ' cur' : '') + '"><div class="b" style="height:' + ((x.avg || 0) / top * 100) + '%"><span>' + fmt(x.avg) + '</span></div><small>' + h(x.name) + '</small></div>';
    }).join('') + '</div>';
  }
  var DASH = { type: '', id: '' }; // đang xem chi tiết đơn vị hay người phụ trách nào
  var GROUPS = [['done', 'Đã được đánh giá', 'var(--c-done)'], ['wait', 'Đã nộp, chờ chấm', 'var(--c-wait)'], ['draft', 'Đang soạn / yêu cầu sửa', 'var(--c-draft)'], ['none', 'Chưa lập phiếu', 'var(--c-none)']];
  function groupOf(rs) {
    var g = { done: 0, wait: 0, draft: 0, none: 0, n: 0, sum: 0, tasks: 0 };
    rs.forEach(function (r) {
      if (!r.user.selfEval) return;
      g.n++; g.tasks += r.taskCount || 0;
      if (r.mgrTotal != null) g.sum += r.mgrTotal; // việc đã chấm được cộng ngay
      if (r.status === 'da_chot') g.done++;
      else if (r.status === 'cho_duyet') g.wait++;
      else if (r.status === 'nhap' || r.status === 'yeu_cau_sua') g.draft++;
      else g.none++;
    });
    g.sum = Math.round(g.sum * 100) / 100;
    return g;
  }
  function stackBar(g) {
    if (!g.n) return '<div class="bar"></div>';
    return '<div class="bar" title="' + g.done + ' đã đánh giá, ' + g.wait + ' chờ chấm, ' + g.draft + ' đang soạn, ' + g.none + ' chưa lập">' +
      '<i class="s-done" style="width:' + (g.done / g.n * 100) + '%"></i><i class="s-wait" style="width:' + (g.wait / g.n * 100) + '%"></i><i class="s-draft" style="width:' + (g.draft / g.n * 100) + '%"></i></div>';
  }
  function donut(g) {
    var C = 2 * Math.PI * 46, off = 0, arcs = '';
    GROUPS.forEach(function (x) {
      var len = g.n ? g[x[0]] / g.n * C : 0;
      if (len > 0) arcs += '<circle cx="60" cy="60" r="46" fill="none" stroke="' + x[2] + '" stroke-width="15" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-off) + '"/>';
      off += len;
    });
    return '<div class="donut-wrap"><svg class="donut" viewBox="0 0 120 120" role="img" aria-label="Tiến độ đánh giá"><circle cx="60" cy="60" r="46" fill="none" stroke="var(--c-none)" stroke-width="15"/>' +
      '<g transform="rotate(-90 60 60)">' + arcs + '</g><text class="big" x="60" y="62" text-anchor="middle">' + (g.n ? Math.round(g.done / g.n * 100) : 0) + '%</text><text class="sub" x="60" y="77" text-anchor="middle">đã đánh giá</text></svg>' +
      '<div class="donut-legend">' + GROUPS.map(function (x) { return '<div><i style="background:' + x[2] + '"></i><b>' + g[x[0]] + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div></div>';
  }
  /** Mọi dòng nằm dưới một người trong cây phụ trách (không gồm chính người đó). */
  function underOf(rows, id) {
    var kids = {}, out = [], stack = [id];
    rows.forEach(function (r) { (kids[r.user.managerId] || (kids[r.user.managerId] = [])).push(r); });
    while (stack.length) (kids[stack.pop()] || []).forEach(function (r) { if (out.indexOf(r) < 0) { out.push(r); stack.push(r.user.id); } });
    return out;
  }
  function unitIdsUnder(id) {
    var tree = unitTree(), ids = {}, i = tree.map(function (x) { return x.u.id; }).indexOf(id);
    if (i < 0) return ids;
    ids[id] = true;
    for (var k = i + 1; k < tree.length && tree[k].depth > tree[i].depth; k++) ids[tree[k].u.id] = true;
    return ids;
  }
  /** Một dòng người: tên, thanh tiến độ (của cả nhóm nếu là người phụ trách), điểm. Bấm vào: người phụ trách thì xem nhóm, cá nhân thì mở phiếu. */
  function personHtml(rows, r) {
    var lead = r.reports > 0, team = lead ? [r].concat(underOf(rows, r.user.id)) : [r], g = groupOf(team);
    var sub = lead ? g.done + '/' + g.n + ' người đã được đánh giá' + (g.wait ? ' · ' + g.wait + ' chờ chấm' : '') : (r.user.selfEval ? (r.taskCount || 0) + ' công việc' + (r.selfTotal != null ? ' · tự chấm ' + fmt(r.selfTotal) : '') : 'Không tự kê công việc');
    return '<button class="person" data-act="' + (lead ? 'dashUser' : 'open') + '" data-u="' + h(r.user.id) + '"><span class="nm"><b>' + h(r.user.fullName) + '</b><span>' + h(r.user.title || LEVEL[r.user.level]) + ' · ' + h(unitName(r.user.unitId)) + '</span></span>' +
      '<span class="pg">' + stackBar(g) + '<small>' + sub + '</small></span>' +
      '<span class="rt">' + (lead ? '<b>' + fmt(r.kpi) + '</b> <span class="muted small">KPI</span>' : badge(r.status) + (r.mgrTotal != null ? ' <b>' + fmt(r.mgrTotal) + '</b>' : '')) + '</span></button>';
  }
  function sortPeople(a, b) { return KPI_LEVELS[a.user.level].rank - KPI_LEVELS[b.user.level].rank || a.user.fullName.localeCompare(b.user.fullName, 'vi'); }
  function focusHtml(rows) {
    if (!DASH.type) return '';
    var title, list, crumbs = '<button data-act="dashBack">‹ Đóng</button>';
    if (DASH.type === 'hist') return histHtml(rows);
    if (DASH.type === 'unit') {
      var ids = DASH.own ? {} : unitIdsUnder(DASH.id);
      if (DASH.own) ids[DASH.id] = true;
      list = rows.filter(function (r) { return ids[r.user.unitId]; }).sort(sortPeople);
      title = 'Đơn vị: ' + unitName(DASH.id) + (DASH.own ? ' (cán bộ của chính đơn vị)' : '');
    } else {
      var who = rows.filter(function (r) { return r.user.id === DASH.id; })[0];
      if (!who) return '';
      list = rows.filter(function (r) { return r.user.managerId === DASH.id; }).sort(sortPeople);
      title = 'Do ' + who.user.fullName + ' phụ trách';
      var up = rows.filter(function (r) { return r.user.id === who.user.managerId && r.reports > 0; })[0]; // quay lên cấp trên, nếu nằm trong phạm vi được xem
      if (up) crumbs += '<button data-act="dashUser" data-u="' + h(up.user.id) + '">↑ ' + h(up.user.fullName) + '</button>';
      if (who.user.selfEval) crumbs += '<button data-act="open" data-u="' + h(who.user.id) + '">Phiếu của ' + h(who.user.fullName) + '</button>';
    }
    var g = groupOf(DASH.type === 'unit' ? list : [].concat(list, underOf(rows, DASH.id)));
    return '<div class="card focus" id="dashFocus"><div class="crumbs">' + crumbs + '</div><h2>' + h(title) + ' <span class="muted small" style="font-weight:400">· ' + g.done + '/' + g.n + ' người đã được đánh giá · tổng ' + fmt(g.sum) + ' điểm</span></h2>' +
      '<div class="grid cols-2" style="margin-bottom:12px"><div>' + donut(g) + '</div><div class="muted small" style="align-self:center">' +
      (DASH.type === 'unit' ? 'Danh sách cá nhân trong đơn vị' + (DASH.own ? '.' : ' (gồm đơn vị trực thuộc).') + ' Bấm vào một người để mở phiếu; bấm vào người phụ trách để xem nhóm của họ.' : 'Những người do đồng chí này trực tiếp phụ trách. Bấm vào cấp phó, cấp trưởng để xem tiếp các cá nhân họ phụ trách; bấm vào cá nhân để mở phiếu.') + '</div></div>' +
      '<div class="people">' + (list.map(function (r) { return personHtml(rows, r); }).join('') || '<div class="muted">Không có ai.</div>') + '</div></div>';
  }
  /* ---------- Biểu đồ và bảng nhiều kỳ ---------- */
  var RANK_ALL = false;
  function r2(n) { return Math.round(n * 100) / 100; }
  /** CCCD -> mã kỳ -> điểm của người đó trong kỳ đó. */
  function stIndex() {
    var ix = {};
    ((S.st && S.st.rows) || []).forEach(function (x) { (ix[x.userId] || (ix[x.userId] = {}))[x.periodId] = x; });
    return ix;
  }
  function periodsAsc() { return S.periods.slice().sort(function (a, b) { return String(a.startDate).localeCompare(String(b.startDate)); }); }
  /** Kỳ cùng loại liền trước kỳ đang chọn. */
  function prevPeriod() {
    var p = period();
    if (!p) return null;
    var l = periodsAsc().filter(function (x) { return x.type === p.type && String(x.startDate) < String(p.startDate); });
    return l[l.length - 1] || null;
  }
  function yearOf(p) { return String(p.startDate).slice(0, 4); }
  function scoreAt(ix, userId, p) { var x = p && ix[userId] && ix[userId][p.id]; return x && x.mgrTotal != null ? x.mgrTotal : 0; }
  /** Biểu đồ cột bấm được. items: [{label, v, prev, attrs, on, title}]; withPrev: vẽ thêm cột kỳ trước màu xám. */
  function colsHtml(items, withPrev) {
    if (!items.length) return '<div class="muted">Chưa có số liệu.</div>';
    var H = 150, top = Math.max.apply(null, items.map(function (x) { return Math.max(x.v || 0, withPrev ? x.prev || 0 : 0); })) || 1;
    return '<div class="cols">' + items.map(function (x) {
      return '<button class="c' + (x.on ? ' on' : '') + '" ' + x.attrs + ' title="' + h(x.title || x.label) + '"><span class="bars" style="height:' + (H + 22) + 'px">' +
        (withPrev ? '<i class="prev" style="height:' + Math.max(2, (x.prev || 0) / top * H) + 'px"></i>' : '') +
        '<i style="height:' + Math.max(2, (x.v || 0) / top * H) + 'px"><span>' + fmt(x.v || 0) + '</span></i></span><small>' + h(x.label) + '</small></button>';
    }).join('') + '</div>';
  }
  /** Cột điểm từng đơn vị (chỉ tính cán bộ của chính đơn vị nên các cột không cộng trùng nhau), kèm cột kỳ trước. */
  function unitColsHtml(rows, ix, prev) {
    var by = {};
    rows.forEach(function (r) {
      if (!r.user.selfEval) return;
      var o = by[r.user.unitId] || (by[r.user.unitId] = { v: 0, prev: 0, n: 0 });
      o.n++; o.v += r.mgrTotal || 0; o.prev += scoreAt(ix, r.user.id, prev);
    });
    var items = unitTree().filter(function (x) { return by[x.u.id]; }).map(function (x) {
      var o = by[x.u.id];
      return {
        label: x.u.name, v: r2(o.v), prev: r2(o.prev), on: DASH.type === 'unit' && DASH.own && DASH.id === x.u.id,
        attrs: 'data-act="dashUnit" data-own="1" data-id="' + h(x.u.id) + '"',
        title: x.u.name + ': ' + o.n + ' người, ' + fmt(r2(o.v)) + ' điểm' + (prev ? ' (kỳ trước ' + fmt(r2(o.prev)) + ')' : '')
      };
    });
    if (items.length < 2) return '';
    return colsHtml(items, !!prev) + '<div class="legend">' + (prev ? '<span><i style="background:var(--c-none)"></i>' + h(prev.name) + '</span>' : '') +
      '<span><i style="background:#2563eb"></i>' + h(period().name) + '</span></div><p class="muted small" style="margin:8px 0 0">Điểm đã được chấm của cán bộ thuộc chính đơn vị đó. Bấm vào một cột để xem từng người.</p>';
  }
  /** Cột điểm từng người trong phạm vi được xem, cao xuống thấp. */
  function peopleColsHtml(rows) {
    var list = rows.filter(function (r) { return r.user.selfEval; }).sort(function (a, b) { return (b.mgrTotal || 0) - (a.mgrTotal || 0) || a.user.fullName.localeCompare(b.user.fullName, 'vi'); });
    return colsHtml(list.map(function (r) {
      return {
        label: r.user.fullName, v: r.mgrTotal || 0, on: DASH.type === 'hist' && DASH.id === r.user.id, attrs: 'data-act="dashHist" data-u="' + h(r.user.id) + '"',
        title: r.user.fullName + ' · ' + unitName(r.user.unitId) + ': ' + fmt(r.mgrTotal || 0) + ' điểm'
      };
    }), false) + '<p class="muted small" style="margin:8px 0 0">Điểm đã được chấm trên phiếu của từng người trong kỳ. Bấm vào một cột để xem điểm của người đó qua các kỳ.</p>';
  }
  /** Bảng điểm qua các kỳ của một người: số việc, tự chấm, lãnh đạo chấm, chênh lệch. */
  function histTable(ix, userId) {
    var mine = ix[userId] || {}, ps = periodsAsc().filter(function (p) { return mine[p.id] || p.id === S.periodId; });
    if (!ps.some(function (p) { return mine[p.id]; })) return '<div class="muted">Chưa có phiếu ở kỳ nào.</div>';
    var tS = 0, tM = 0, tN = 0;
    return '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kỳ</th><th class="num">Số việc</th><th class="num">Tự chấm</th><th class="num">Lãnh đạo chấm</th><th class="num">Chênh lệch</th><th>Trạng thái</th></tr></thead><tbody>' +
      ps.map(function (p) {
        var x = mine[p.id] || { status: 'chua_lap' }, d = x.selfTotal != null && x.mgrTotal != null ? r2(x.mgrTotal - x.selfTotal) : null;
        tS += x.selfTotal || 0; tM += x.mgrTotal || 0; tN += x.taskCount || 0;
        return '<tr' + (p.id === S.periodId ? ' class="cur"' : '') + '><td>' + h(p.name) + '</td><td class="num">' + (x.taskCount || '–') + '</td><td class="num">' + fmt(x.selfTotal) + '</td><td class="num"><b>' + fmt(x.mgrTotal) + '</b></td><td class="num">' + diffHtml(d) + '</td><td>' + badge(x.status) + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><td><b>Cộng</b></td><td class="num">' + tN + '</td><td class="num">' + fmt(r2(tS)) + '</td><td class="num"><b>' + fmt(r2(tM)) + '</b></td><td class="num">' + diffHtml(r2(tM - tS)) + '</td><td></td></tr></tfoot></table></div>';
  }
  function diffHtml(d) { return d == null ? '–' : '<span class="' + (d > 0 ? 'up' : d < 0 ? 'down' : 'muted') + '">' + (d > 0 ? '+' : '') + fmt(d) + '</span>'; }
  function histHtml(rows) {
    var who = rows.filter(function (r) { return r.user.id === DASH.id; })[0];
    if (!who) return '';
    return '<div class="card focus" id="dashFocus"><div class="crumbs"><button data-act="dashBack">‹ Đóng</button>' +
      '<button data-act="open" data-u="' + h(who.user.id) + '">Mở phiếu kỳ này</button></div><h2>' + h(who.user.fullName) + ' <span class="muted small" style="font-weight:400">· ' + h(who.user.title || LEVEL[who.user.level]) + ' · ' + h(unitName(who.user.unitId)) + '</span></h2>' +
      histTable(stIndex(), who.user.id) + '</div>';
  }
  /** Xếp hạng cá nhân theo tổng điểm các kỳ cùng loại trong năm của kỳ đang chọn. */
  function rankHtml(rows, ix) {
    var p = period(), y = yearOf(p), ps = S.periods.filter(function (x) { return x.type === p.type && yearOf(x) === y; });
    var list = rows.filter(function (r) { return r.user.selfEval; }).map(function (r) {
      var sum = 0, k = 0;
      ps.forEach(function (q) { var x = ix[r.user.id] && ix[r.user.id][q.id]; if (x && x.mgrTotal != null) { sum += x.mgrTotal; k++; } });
      return { r: r, sum: r2(sum), k: k };
    }).sort(function (a, b) { return b.sum - a.sum || a.r.user.fullName.localeCompare(b.r.user.fullName, 'vi'); });
    var shown = RANK_ALL ? list : list.slice(0, 10);
    return '<div class="card"><h2>Xếp hạng cá nhân năm ' + h(y) + ' <span class="muted small" style="font-weight:400">· cộng ' + ps.length + ' kỳ ' + h((TYPE[p.type] || '').toLowerCase()) + '</span></h2>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">Hạng</th><th>Họ tên</th><th class="num">Số kỳ có điểm</th><th class="num">Tổng điểm</th><th class="num">Bình quân một kỳ</th></tr></thead><tbody>' +
      shown.map(function (x, i) {
        return '<tr class="click" data-act="dashHist" data-u="' + h(x.r.user.id) + '"><td class="num">' + (i + 1) + '</td><td><b>' + h(x.r.user.fullName) + '</b><div class="muted small">' + h(unitName(x.r.user.unitId)) + '</div></td>' +
          '<td class="num">' + x.k + '</td><td class="num"><b>' + fmt(x.sum) + '</b></td><td class="num">' + fmt(x.k ? r2(x.sum / x.k) : null) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (list.length > 10 ? '<div class="actions" style="margin-top:10px"><button class="btn sm" data-act="rankAll">' + (RANK_ALL ? 'Chỉ xem 10 người đầu' : 'Xem tất cả ' + list.length + ' người') + '</button></div>' : '') + '</div>';
  }
  /** Những người tăng, giảm điểm nhiều nhất so với kỳ cùng loại liền trước. */
  function moversHtml(rows, ix, prev) {
    var head = '<div class="card"><h2>So với kỳ trước' + (prev ? ' <span class="muted small" style="font-weight:400">· ' + h(prev.name) + '</span>' : '') + '</h2>';
    if (!prev) return head + '<div class="muted">Chưa có kỳ cùng loại nào trước kỳ này để so sánh.</div></div>';
    var list = rows.filter(function (r) { return r.user.selfEval; }).map(function (r) {
      var cur = r.mgrTotal || 0, old = scoreAt(ix, r.user.id, prev);
      return { r: r, cur: cur, old: old, d: r2(cur - old) };
    }).filter(function (x) { return x.d; }).sort(function (a, b) { return b.d - a.d; });
    if (!list.length) return head + '<div class="muted">Điểm kỳ này chưa khác kỳ trước.</div></div>';
    var up = list.filter(function (x) { return x.d > 0; }).slice(0, 5), down = list.filter(function (x) { return x.d < 0; }).reverse().slice(0, 5);
    function part(title, l) {
      if (!l.length) return '';
      return '<tr class="sub"><td colspan="4">' + title + '</td></tr>' + l.map(function (x) {
        return '<tr class="click" data-act="dashHist" data-u="' + h(x.r.user.id) + '"><td><b>' + h(x.r.user.fullName) + '</b><div class="muted small">' + h(unitName(x.r.user.unitId)) + '</div></td><td class="num">' + fmt(x.old) + '</td><td class="num"><b>' + fmt(x.cur) + '</b></td><td class="num">' + diffHtml(x.d) + '</td></tr>';
      }).join('');
    }
    return head + '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Họ tên</th><th class="num">Kỳ trước</th><th class="num">Kỳ này</th><th class="num">Chênh lệch</th></tr></thead><tbody>' +
      part('Tăng nhiều nhất', up) + part('Giảm nhiều nhất', down) + '</tbody></table></div>' +
      '<p class="muted small" style="margin:8px 0 0">Kỳ đang chấm dở thì điểm còn thấp hơn kỳ trước là bình thường.</p></div>';
  }
  /** Khối chỉ quản trị thấy: tình hình tài khoản và các kỳ đang mở. */
  function systemHtml() {
    var a = S.st && S.st.accounts;
    if (!a) return '';
    var open = S.periods.filter(function (p) { return p.phase === 'mo'; });
    var soon = open.filter(function (p) { var d = daysLeft(p); return d != null && d >= 0 && d <= 7; });
    return '<div class="card"><h2>Hệ thống</h2><div class="stats" style="margin-bottom:12px">' +
      '<div class="stat"><div class="v">' + a.active + '</div><div class="l">Tài khoản đang hoạt động</div><div class="x">' + a.locked + ' tài khoản đã khoá</div></div>' +
      '<div class="stat' + (a.mustChange ? ' s-none' : ' s-done') + '"><div class="v">' + a.mustChange + '</div><div class="l">Chưa đổi mật khẩu lần đầu</div></div>' +
      '<div class="stat' + (a.noManager ? ' s-none' : ' s-done') + '"><div class="v">' + a.noManager + '</div><div class="l">Chưa khai người phụ trách</div><div class="x">phiếu của họ không ai chấm được</div></div>' +
      '<div class="stat"><div class="v">' + open.length + '</div><div class="l">Kỳ đang mở nhập</div><div class="x">' + (soon.length ? 'chốt trong 7 ngày tới: ' + h(soon.map(function (p) { return p.name; }).join(', ')) : 'không có kỳ nào chốt trong 7 ngày tới') + '</div></div></div>' +
      '<div class="actions"><a class="btn" href="#/quantri/users">Quản lý người dùng</a><a class="btn" href="#/quantri/periods">Quản lý kỳ đánh giá</a></div></div>';
  }

  function remindText(ov) {
    var p = period(), late = ov.rows.filter(function (r) { return r.user.selfEval && ['chua_lap', 'nhap', 'yeu_cau_sua'].indexOf(r.status) >= 0; });
    var names = {}; ov.rows.forEach(function (r) { names[r.user.id] = r.user.fullName; });
    var pend = {}; ov.rows.forEach(function (r) { if (r.status === 'cho_duyet') pend[r.user.managerId] = (pend[r.user.managerId] || 0) + 1; });
    var lines = ['NHẮC VIỆC ĐÁNH GIÁ KPI – ' + p.name.toUpperCase() + (p.deadline ? ' (hạn chốt nhập ' + fdate(p.deadline) + ')' : '')];
    if (late.length) { lines.push('', 'Chưa nộp phiếu tự đánh giá (' + late.length + '):'); late.forEach(function (r, i) { lines.push((i + 1) + '. ' + r.user.fullName + ' – ' + unitName(r.user.unitId) + ' (' + STATUS[r.status][0].toLowerCase() + ')'); }); }
    var ks = Object.keys(pend);
    if (ks.length) { lines.push('', 'Người phụ trách còn phiếu chờ chấm:'); ks.forEach(function (k, i) { lines.push((i + 1) + '. ' + (names[k] || 'Chưa khai người phụ trách') + ': ' + pend[k] + ' phiếu'); }); }
    return { text: lines.join('\n'), late: late, pend: pend, names: names };
  }
  function dashboardHtml(ov) {
    var rows = ov.rows, p = period(), me = S.user;
    var mine = rows.filter(function (r) { return r.user.id === me.id; })[0] || { status: 'chua_lap', kpi: 0, people: 0, done: 0, reports: 0, user: me };
    var all = groupOf(rows), others = rows.filter(function (r) { return r.user.id !== me.id; });
    var left = daysLeft(p), dl = '';
    if (p && p.phase === 'khoa') dl = 'Kỳ đã khoá';
    else if (p && p.phase === 'chot') dl = 'Đã chốt nhập' + (p.deadline ? ' từ sau ngày ' + fdate(p.deadline) : '');
    else if (p && left != null) dl = 'Hạn chốt nhập ' + fdate(p.deadline) + ' (còn ' + left + ' ngày)';
    var html = '', ix = stIndex(), prev = prevPeriod();

    if (me.selfEval) {
      html += '<div class="card"><h2>Phiếu của tôi · ' + h(p.name) + '</h2><div class="stats" style="margin-bottom:12px">' +
        '<div class="stat"><div class="l">Trạng thái</div><div class="v" style="font-size:18px;margin-top:6px">' + badge(mine.status) + '</div></div>' +
        '<div class="stat"><div class="v">' + (mine.taskCount || 0) + '</div><div class="l">Công việc đã kê</div></div>' +
        '<div class="stat"><div class="v">' + fmt(mine.selfTotal) + '</div><div class="l">Điểm tự chấm</div></div>' +
        '<div class="stat s-done"><div class="v">' + fmt(mine.mgrTotal) + '</div><div class="l">Điểm đã được chấm</div></div></div>' +
        '<div class="actions"><a class="btn primary" href="#/tudanhgia">Mở phiếu tự đánh giá</a><span class="muted">' + h(dl) + '</span>' +
        (!me.managerId ? '<span class="badge b-amber">Chưa được khai người phụ trách đánh giá</span>' : '') + '</div></div>';
    }
    if (!others.length && !me.isAdmin) return html + '<div class="card"><h2>Điểm của tôi qua các kỳ</h2>' + trendHtml(ov.trend) + '</div>' +
      '<div class="card"><h2>Bảng điểm từng kỳ</h2>' + histTable(ix, me.id) + '</div>';

    var wide = me.isAdmin && !mine.reports; // quản trị không phụ trách ai: xem toàn cơ quan
    var kpi = wide ? all.sum : mine.kpi, people = wide ? all.n : mine.people;
    var unitsUsed = {}; rows.forEach(function (r) { unitsUsed[r.user.unitId] = true; });
    var todo = rows.filter(function (r) { return r.canReview; }).length;
    html += '<div class="stats">' +
      '<div class="stat"><div class="v">' + Object.keys(unitsUsed).length + '</div><div class="l">Đơn vị</div></div>' +
      '<div class="stat"><div class="v">' + rows.length + '</div><div class="l">Cán bộ, công chức</div><div class="x">' + all.n + ' người tự kê công việc</div></div>' +
      '<div class="stat s-done"><div class="v">' + all.done + '</div><div class="l">Đã được đánh giá</div></div>' +
      '<div class="stat s-none"><div class="v">' + (all.n - all.done) + '</div><div class="l">Chưa được đánh giá</div><div class="x">' + all.wait + ' chờ chấm · ' + (all.draft + all.none) + ' chưa nộp</div></div>' +
      '<div class="stat hl"><div class="v">' + fmt(kpi) + '</div><div class="l">KPI tổng hợp ' + (wide ? 'toàn cơ quan' : 'do tôi phụ trách') + '</div><div class="x">bình quân ' + fmt(people ? kpi / people : null) + ' điểm một người</div></div></div>' +
      (todo ? '<div class="banner amber">Có <b>' + todo + '</b> phiếu đang chờ anh/chị chấm. <a href="#/duyet">Mở danh sách</a></div>' : '');
    if (me.isAdmin) html += systemHtml();

    var tree = unitTree(), byUnit = tree.map(function (x) {
      var ids = unitIdsUnder(x.u.id);
      return { u: x.u, depth: x.depth, g: groupOf(rows.filter(function (r) { return ids[r.user.unitId]; })) };
    }).filter(function (x) { return x.g.n; });
    html += '<div class="grid cols-2"><div class="card"><h2>Tiến độ đánh giá · ' + h(p.name) + '</h2>' + donut(all) + (dl ? '<p class="muted small" style="margin:12px 0 0">' + h(dl) + '</p>' : '') + '</div>' +
      '<div class="card"><h2>Tiến độ chấm điểm từng đơn vị</h2>' + byUnit.map(function (x) {
        return '<button class="bar-row' + (DASH.type === 'unit' && !DASH.own && DASH.id === x.u.id ? ' on' : '') + '" data-act="dashUnit" data-id="' + h(x.u.id) + '" title="Bấm để xem danh sách cá nhân"><span>' + pad(x.depth) + h(x.u.name) + '</span>' + stackBar(x.g) +
          '<span class="right small"><b>' + x.g.done + '/' + x.g.n + '</b> · ' + fmt(x.g.sum) + 'đ</span></button>';
      }).join('') + '<div class="legend">' + GROUPS.map(function (x) { return '<span><i style="background:' + x[2] + '"></i>' + x[1] + '</span>'; }).join('') + '</div><p class="muted small" style="margin:8px 0 0">Bấm vào một đơn vị để xem tiến độ từng cá nhân.</p></div></div>';

    var trendCard = '<div class="card"><h2>KPI tổng hợp ' + (wide ? 'của tôi' : 'do tôi phụ trách') + ' qua các kỳ</h2>' + trendHtml(ov.trend) + '</div>';
    var unitCols = unitColsHtml(rows, ix, prev);
    html += unitCols ? '<div class="grid cols-2"><div class="card"><h2>Điểm theo đơn vị · ' + h(p.name) + '</h2>' + unitCols + '</div>' + trendCard + '</div>' : trendCard;
    html += '<div class="card"><h2>Điểm từng người · ' + h(p.name) + '</h2>' + peopleColsHtml(rows) + '</div>';

    html += focusHtml(rows);

    html += '<div class="grid cols-2">' + rankHtml(rows, ix) + moversHtml(rows, ix, prev) + '</div>';

    var base = mine.reports ? rows.filter(function (r) { return r.user.managerId === me.id; }) : rows.filter(function (r) { return r.reports > 0 && !rows.some(function (x) { return x.user.id === r.user.managerId; }); });
    if (base.length) {
      html += '<div class="card"><h2>' + (mine.reports ? 'Những người tôi trực tiếp phụ trách' : 'Theo người phụ trách') + '</h2><div class="people">' + base.sort(sortPeople).map(function (r) { return personHtml(rows, r); }).join('') + '</div>' +
        '<p class="muted small" style="margin:10px 0 0">Bấm vào cấp trưởng, cấp phó để xem các cá nhân họ phụ trách; bấm vào cá nhân để mở phiếu.</p></div>';
    }

    var rm = remindText(ov), ks = Object.keys(rm.pend);
    html += '<div class="card"><h2>Nhắc nhở</h2>' +
      (rm.late.length || ks.length ? '' : '<div class="muted">Không còn ai phải nhắc trong kỳ này.</div>') +
      (rm.late.length ? '<p style="margin:0 0 6px"><b>' + rm.late.length + '</b> người chưa nộp phiếu' + (dl ? ' · <span class="muted">' + h(dl) + '</span>' : '') + '</p><div class="tbl-wrap" style="max-height:240px;overflow:auto"><table class="tbl"><tbody>' + rm.late.map(function (r) {
        return '<tr class="click" data-act="open" data-u="' + h(r.user.id) + '"><td>' + h(r.user.fullName) + '<div class="muted small">' + h(unitName(r.user.unitId)) + '</div></td><td class="right">' + badge(r.status) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '') +
      (ks.length ? '<p style="margin:12px 0 6px"><b>Người phụ trách còn phiếu chờ chấm</b></p>' + ks.map(function (k) { return '<div class="bar-row" style="grid-template-columns:1fr auto"><span>' + h(rm.names[k] || 'Chưa khai người phụ trách') + '</span><span class="badge b-blue">' + rm.pend[k] + ' phiếu</span></div>'; }).join('') : '') +
      (rm.late.length || ks.length ? '<div class="actions" style="margin-top:12px"><button class="btn" data-act="copyRemind">Chép nội dung nhắc nhở</button><span class="muted small">Dán vào Zalo, email để gửi</span></div>' : '') + '</div>';
    return html;
  }

  /* ---------- Đánh giá cấp dưới ---------- */
  function rowsTable(rows, withAction) {
    if (!rows.length) return '<div class="muted">Không có ai.</div>';
    if (S.pp2) {
      var r4 = function (v) { return f4(Math.round((v || 0) * 1e4) / 1e4); }, kp = function (o) { return o && o.G > 0 ? p2Pct((o.GH + o.GHQ + o.GHT) / o.G / 3) : '–'; };
      return '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Họ tên</th><th>Đơn vị</th><th>Cấp</th><th class="num">Số việc</th><th class="num">Điểm chuẩn đã chấm</th><th class="num">Điểm thực đạt</th><th class="num">KPI riêng</th><th class="num">Kết quả tổng hợp (cả cây dưới)</th><th>Trạng thái</th>' + (withAction ? '<th></th>' : '') + '</tr></thead><tbody>' +
        rows.map(function (r) {
          var p = r.p2 || { own: {}, total: {} };
          return '<tr class="click" data-act="open" data-u="' + h(r.user.id) + '"><td><b>' + h(r.user.fullName) + '</b><div class="muted small">' + h(r.user.title) + '</div></td><td>' + h(unitName(r.user.unitId)) + '</td><td>' + h(LEVEL[r.user.level]) + '</td>' +
            '<td class="num">' + (r.taskCount || '–') + '</td><td class="num">' + r4(p.own.G) + '</td><td class="num">' + r4(p.own.P) + '</td><td class="num">' + kp(p.own) + '</td><td class="num"><b>' + r4(p.total.P) + '</b><div class="muted small">KPI ' + kp(p.total) + '</div></td><td>' + badge(r.status) + (r.fb ? ' <span class="badge b-amber" title="Cán bộ phản hồi không tán thành kết quả chấm">' + r.fb + ' phản hồi</span>' : '') + '</td>' +
            (withAction ? '<td class="right"><span class="btn sm primary">Đánh giá</span></td>' : '') + '</tr>';
        }).join('') + '</tbody></table></div>';
    }
    return '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Họ tên</th><th>Đơn vị</th><th>Cấp</th><th class="num">Số việc</th><th class="num">Tự chấm</th><th class="num">Đã được chấm</th><th class="num">KPI tổng hợp</th><th>Trạng thái</th>' + (withAction ? '<th></th>' : '') + '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr class="click" data-act="open" data-u="' + h(r.user.id) + '"><td><b>' + h(r.user.fullName) + '</b><div class="muted small">' + h(r.user.title) + '</div></td><td>' + h(unitName(r.user.unitId)) + '</td><td>' + h(LEVEL[r.user.level]) + '</td>' +
          '<td class="num">' + (r.taskCount || '–') + '</td><td class="num">' + fmt(r.selfTotal) + '</td><td class="num">' + fmt(r.mgrTotal) + '</td><td class="num"><b>' + fmt(r.kpi) + '</b></td><td>' + badge(r.status) + (r.fb ? ' <span class="badge b-amber" title="Cán bộ phản hồi không tán thành kết quả chấm">' + r.fb + ' phản hồi</span>' : '') + '</td>' +
          (withAction ? '<td class="right"><span class="btn sm primary">Đánh giá</span></td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  function reviewHtml(ov) {
    var mine = ov.rows.filter(function (r) { return r.canReview; });
    var direct = ov.rows.filter(function (r) { return r.user.managerId === S.user.id || (r.user.extra || []).indexOf(S.user.id) >= 0; });
    return '<div class="card"><h2>Phiếu chờ anh/chị đánh giá (' + mine.length + ')</h2>' + rowsTable(mine, true) + '</div>' +
      '<div class="card"><h2>Những người anh/chị trực tiếp phụ trách (' + direct.length + ')</h2>' + rowsTable(direct, false) +
      '<p class="muted small">KPI tổng hợp của một người = điểm phiếu của chính người đó đã được công nhận + KPI của những người do người đó phụ trách. Xem toàn bộ các cấp ở mục <a href="#/baocao">KPI tổng hợp</a>.</p></div>';
  }

  /* ---------- Phiếu đánh giá: bảng công việc theo mẫu Excel ---------- */
  var M = KPI_MODEL;
  var HINT_NAME = 'Nêu rất rõ tên công việc đã làm. Ví dụ: “Tham mưu công văn góp ý dự thảo Kế hoạch hành động khắc phục hạn chế, khuyết điểm của Ban Thường vụ Tỉnh uỷ Quý II/2026”. Không ghi chung chung: “Tham mưu công văn góp ý dự thảo Kế hoạch”.';
  var HINT_QTY = 'Việc từ 01 giờ trở lên: nhập 1. Việc dưới 01 giờ: nhập 60 ÷ số phút thực hiện (ví dụ làm 15 phút → 60/15 = 4).';
  function newId() { return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function periodMonths(p) {
    var a = String(p.startDate).split('-'), b = String(p.endDate).split('-'), y = +a[0], m = +a[1], out = [];
    while ((y < +b[0] || (y === +b[0] && m <= +b[1])) && out.length < 36) { out.push('T' + m + '/' + y); if (++m > 12) { m = 1; y++; } }
    return out.length ? out : ['T' + (+a[1] || 1) + '/' + (+a[0] || new Date().getFullYear())];
  }
  function vnToday() { return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10); }
  /** Ngày thực hiện điền sẵn cho dòng mới: hôm nay, nhưng không ra ngoài khoảng của kỳ. */
  function defWorkDate() {
    var p = (E && E.d && E.d.period) || {}, t = vnToday();
    if (p.startDate && t < p.startDate) return p.startDate;
    if (p.endDate && t > p.endDate) return p.endDate;
    return t;
  }
  function blankTask() { return { id: newId(), name: '', product: 'Công văn', qty: 1, month: E.months[E.months.length - 1], s: [0, 0, 0, 0, 0], link: '', workDate: defWorkDate() }; }
  function sumPoints(key) {
    var sum = 0;
    E.tasks.forEach(function (t) { var c = cK(t, key); if (c) sum += (Number(t.qty) || 0) * c.point; });
    return Math.round(sum * 10000) / 10000;
  }
  function ratingOf(score) {
    var rs = (S.config.ratings || []).slice().sort(function (a, b) { return b.min - a.min; });
    for (var i = 0; i < rs.length; i++) if (score >= rs[i].min) return rs[i].name;
    return '';
  }
  function setEval(d) {
    var p = d.perms;
    if (p.canScore) loadMyTasks();
    E = { d: d, tasks: JSON.parse(JSON.stringify(d.ev.tasks || [])), months: periodMonths(d.period), canMgr: p.canScore, onlyMine: !!p.limited, sel: {}, editing: {}, orig: {} };
    E.tasks.forEach(function (t) {
      if (!t.s) t.s = [0, 0, 0, 0, 0];
      if (!t.workTo) t.workTo = ((t.x || {}).wt) || ''; // việc kéo dài nhiều ngày: ngày kết thúc lưu trong ô ghi tự động
      if (E.canMgr && t.code && !t.locked && (t.H === undefined || t.H === null)) { t.H = 1; t.Q = 1; t.T = suggestT(t); } // điền sẵn: hoàn thành đủ, đạt yêu cầu, tiến độ theo hạn
      if (E.canMgr && !t.code && !KPI_calc(t.m)) t.m = (KPI_calc(t.pm) ? t.pm : t.s).slice(); // điền sẵn: việc lặp lại lấy kết quả chấm kỳ trước, việc khác theo mức cán bộ tự chọn; người đánh giá đổi được
      if (E.canMgr && !t.locked && (!p.limited || t.by === S.user.id || rvOf(t) === S.user.id)) E.sel[t.id] = true; // mặc định chọn sẵn các việc chưa chấm mà mình được chấm
      if (E.canMgr && !t.locked) { // điền sẵn phần xác nhận theo cán bộ kê; người đánh giá đổi được
        if (t.mProgress == null) t.mProgress = t.progress != null ? t.progress : 100;
        if (!t.mDone) t.mDone = t.doneDate || '';
        if (t.mBonus == null) t.mBonus = t.bonus || 0;
        if (t.ot == null) t.ot = !!(t.deadline && t.mDone && t.mDone < t.deadline);
      }
    });
    E.showMgr = E.canMgr || E.tasks.some(function (t) { return cK(t, 'm'); });
    E.note = '';
    if (p.canEdit && d.ev.status === 'chua_lap' && d.carry && d.carry.tasks.length) { // việc lặp lại từ kỳ trước
      E.tasks = d.carry.tasks;
      E.note = 'Đã tự đưa sang ' + d.carry.tasks.length + ' công việc lặp lại từ ' + d.carry.from + ' kèm mức tự chấm. Kiểm tra, chỉnh lại nếu cần rồi lưu.';
    }
    if (p.canEdit && !E.tasks.length) E.tasks.push(blankTask());
    $('#view').innerHTML = evalHtml();
    updateTotals();
    updateBadge();
    if ((p.canEdit || p.canScore) && !S.cat) ensureCat().then(function () { var sel = $('#catType'); if (sel) { sel.innerHTML = '<option value="">– chọn loại sản phẩm –</option>' + opts(catTypes(), CATQ.type || ''); var l = $('#catList'); if (l) l.innerHTML = ''; } }, function () { /* danh mục chưa nạp: vẫn kê việc ngoài danh mục được */ });
  }
  function opts(list, cur) {
    return list.map(function (o) { return '<option value="' + h(o[0]) + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + h(o[1]) + '</option>'; }).join('');
  }
  function levelCell(t, ti, key, fi, editable) {
    var f = M.factors[fi], v = (t[key] || [])[fi] || 0;
    if (!editable) return '<td class="lv" data-l="' + f.key + '" data-g="' + key + '">' + (v ? '<b>' + v + '</b> · ' + h(f.levels[v - 1][0]) : '<span class="muted">–</span>') + '</td>';
    return '<td class="lv" data-l="' + f.key + '" data-g="' + key + '"><select data-lv="' + key + '" data-fi="' + fi + '" data-t="' + ti + '" aria-label="' + f.key + ' – ' + h(f.name) + '"' + (v || t.code ? '' : ' class="empty"') + '>' +
      '<option value="0">' + (t.code ? '– theo mã –' : '– chọn –') + '</option>' + opts(f.levels.map(function (l, i) { return [i + 1, (i + 1) + ' · ' + l[0]]; }), v) + '</select></td>';
  }
  function calcCells(t, key) {
    var c = cK(t, key);
    var who = key === 'm' ? ' (LĐ)' : '';
    return '<td class="num calc" data-l="S' + who + '" data-calc="' + key + 'S">' + calcPart(t, key, c, 'S') + '</td><td class="center calc" data-l="Mức N' + who + '" data-calc="' + key + 'N">' + calcPart(t, key, c, 'N') +
      '</td><td class="num calc" data-l="Điểm' + who + '" data-calc="' + key + 'P">' + calcPart(t, key, c, 'P') + '</td>';
  }
  /** Nội dung ô S, N, điểm của một dòng. Việc trong danh mục: ô N ghi mức N của mã (khối tự kê) hoặc hệ số tổng hợp (khối lãnh đạo). */
  function calcPart(t, key, c, part) {
    if (!c) return part === 'P' ? '<b></b>' : '';
    if (part === 'S') return c.s === '' ? '' : fmt(c.s);
    if (part === 'N') return (/^N[1-5]$/.test(c.n) ? '<span class="n n' + c.n.slice(1) + '">' + c.n + '</span>' : '<span class="n">' + h(c.n) + '</span>') +
      (t.code && key === 'm' ? '<div class="muted small" title="Hệ số tổng hợp từ H, Q, T">×' + fmt(KPI_factor(t, (E.d || {}).rule)) + '</div>' : '');
    return '<b>' + f4(c.point) + '</b>';
  }
  function blankMgrTask() { return { id: newId(), isNew: true, name: '', product: 'Công văn', qty: 1, month: E.months[E.months.length - 1], s: [0, 0, 0, 0, 0], m: [0, 0, 0, 0, 0], link: '', note: '' }; }
  function taskRow(t, ti) {
    var canAll = E.d.perms.canEdit, mgr = E.canMgr, selfScore = E.d.perms.selfScore, fixing = !!E.editing[t.id];
    var edit = (canAll && (!t.locked || (selfScore && fixing))) || (mgr && t.isNew); // cán bộ sửa việc chưa bị khoá; người tự chấm bấm Sửa để sửa việc đã chấm; người phụ trách sửa việc mình vừa thêm
    var mEdit = mgr && (!t.locked || fixing || t.isNew) && (!E.onlyMine || t.isNew || t.by === S.user.id || rvOf(t) === S.user.id); // việc cán bộ chuyển sang nhờ chấm cũng do mình chấm                               // người phụ trách: việc đã chấm phải bấm Sửa mới đổi được
    var months = E.months.indexOf(t.month) < 0 && t.month ? E.months.concat([t.month]) : E.months;
    var name = edit ? '<textarea rows="3" data-fld="name" data-t="' + ti + '" placeholder="' + (t.isNew ? 'Tên công việc thêm cho cấp dưới' : 'Tên công việc (ghi thật rõ việc đã làm)') + '">' + h(t.name) + '</textarea>' +
      (t.isNew ? '' : '<div class="ev-add no-print"><input type="url" data-fld="link" data-t="' + ti + '" value="' + h(t.link || '') + '" placeholder="Đường dẫn minh chứng (không bắt buộc)">' +
        '</div>') :
      '<div class="tname">' + h(t.name) + '</div>' + (t.link ? '<a class="small" href="' + h(t.link) + '" target="_blank" rel="noopener">Minh chứng</a>' : '');
    var pc = KPI_calc(t.pm), tags = (t.locked ? '<span class="badge b-green" title="Người phụ trách đã chấm, cán bộ không sửa được">🔒 Đã chấm' + (t.mDate ? ' ' + h(t.mDate.slice(0, 5)) + ' ' + h(String(t.mTime || '').slice(0, 5)) : '') + '</span>' : '') +
      (t.isNew ? '<span class="badge b-amber">Việc mới, chưa lưu</span>' : '') + (t.by ? '<span class="badge b-purple">Người phụ trách thêm</span>' : '') +
      (!edit && t.repeat ? '<span class="badge b-blue">Lặp lại</span>' : '') + (t.from ? '<span class="badge b-gray">Từ ' + h(t.from) + '</span>' : '') +
      (pc ? '<span class="badge b-purple">Kỳ trước chấm ' + pc.n + ' · ' + fmt(pc.point) + 'đ</span>' : '') + apBadge(t);
    name += (edit && !t.isNew ? '<label class="chk small no-print"><input type="checkbox" data-fld="repeat" data-t="' + ti + '"' + (t.repeat ? ' checked' : '') + '>Việc lặp lại: tự đưa sang kỳ sau</label>' : '') + (tags ? '<div class="tags">' + tags + '</div>' : '') +
      (!mgr && t.note ? '<div class="mnote"><b>Nhận xét của người phụ trách:</b> ' + h(t.note) + '</div>' : '') + // người tự chấm thấy nhận xét ngay tại công việc
      extraHtml(t, ti, edit && !t.isNew) + flowHtml(t, ti);
    var cells = '<td class="center c-tt">' + (mgr ? '<label class="pick1"><input type="checkbox" data-sel="' + h(t.id) + '"' + (E.sel[t.id] ? ' checked' : '') + ' aria-label="Chọn công việc ' + (ti + 1) + '"><span>' + (ti + 1) + '</span></label>' : (ti + 1)) + '</td><td class="c-name">' + name + '</td>' +
      (edit ? (t.code ? '<td>' + h(t.product) + '</td>' : '<td><select data-fld="product" data-t="' + ti + '" aria-label="Sản phẩm">' + opts(M.products.map(function (x) { return [x, x]; }), t.product) + '</select></td>') +
        '<td><input type="number" min="0.01" step="any" data-fld="qty" data-t="' + ti + '" value="' + h(t.qty) + '" aria-label="Số lượng sản phẩm">' + (t.code && t.unit ? '<div class="muted small">' + h(t.unit) + '</div>' : '') + '</td>' +
        '<td><select data-fld="month" data-t="' + ti + '" aria-label="Tháng thực hiện">' + opts(months.map(function (x) { return [x, x]; }), t.month) + '</select></td>'
        : '<td>' + h(t.product) + '</td><td class="num">' + fmt(t.qty) + (t.code && t.unit ? '<div class="muted small">' + h(t.unit) + '</div>' : '') + '</td><td class="nowrap">' + h(t.month) + '</td>');
    if (S.pp2) cells = p2Cells(t, ti, edit, mEdit, mgr, name); // cách trình bày PP2: cùng công việc, cùng dữ liệu, chỉ khác cột
    else {
    for (var i = 0; i < 5; i++) cells += levelCell(t, ti, 's', i, edit && (!t.isNew || !!t.code));
    cells += calcCells(t, 's');
    if (E.showMgr) {
      for (var k = 0; k < 5; k++) cells += levelCell(t, ti, 'm', k, mEdit);
      cells += calcCells(t, 'm');
    }
    }
    if (mgr) {
      cells += '<td class="c-note">' + (mEdit ? '<textarea rows="2" data-fld="note" data-t="' + ti + '" placeholder="Nhận xét cho việc này (không bắt buộc)" aria-label="Nhận xét cho công việc ' + (ti + 1) + '">' + h(t.note || '') + '</textarea>' + (t.code ? hqHelpHtml(t, ti) + '<div class="tx mg hq"><b>Hệ số xác nhận</b><div class="hqt">' + hqtSel(t, ti, 'H') + hqtSel(t, ti, 'Q') + hqtSel(t, ti, 'T') + '</div></div>' + approveHtml(t, ti) : '') + confirmHtml(t, ti) : (t.note ? h(t.note) : '<span class="muted">–</span>')) + '</td>' +
        '<td class="no-print center nowrap">' + (mEdit ? '<button type="button" class="btn sm ok" data-act="scoreOne" data-t="' + ti + '">' + (t.code ? 'Xác nhận' : 'Chấm điểm') + '</button>' +
          (fixing && t.locked ? ' <button type="button" class="btn sm" data-act="editCancel" data-t="' + ti + '">Huỷ</button>' : '') +
          (t.isNew ? ' <button type="button" class="btn sm danger" title="Bỏ việc vừa thêm" data-act="taskDel" data-t="' + ti + '">×</button>' : '')
          : '<button type="button" class="btn sm" data-act="editRow" data-t="' + ti + '" title="Sửa lại kết quả đã chấm của việc này">Sửa</button>') + '</td>';
    } else if (canAll) cells += '<td class="no-print center nowrap">' + (selfScore && t.locked ? (fixing ? '<button type="button" class="btn sm" data-act="editCancel" data-t="' + ti + '">Huỷ</button>' : '<button type="button" class="btn sm" data-act="editRow" data-t="' + ti + '" title="Sửa lại việc đã chấm">Sửa</button>')
      : edit ? '<button type="button" class="btn sm danger" title="Xoá dòng này" data-act="taskDel" data-t="' + ti + '">×</button>' : '') + '</td>';
    return '<tr data-row="' + ti + '"' + (t.locked ? ' class="locked"' : '') + '>' + cells + '</tr>';
  }
  function tableHtml() {
    if (S.pp2 && !tableHtml.raw) { tableHtml.raw = 1; try { return p2Wrap(tableHtml()); } finally { tableHtml.raw = 0; } }
    var edit = E.d.perms.canEdit, mgr = E.canMgr, fh = M.factors.map(function (f, i) { return '<th class="fh" title="' + h(f.name) + ' (trọng số ' + M.weights[i] + '%)"><b>' + f.key + '</b> – ' + h(f.name) + '</th>'; }).join('');
    var calcH = '<th class="num">S</th><th>N</th><th class="num">Điểm của N</th>';
    return '<div class="tbl-wrap sheet"><table class="tbl sheet"><thead><tr>' +
      '<th rowspan="2" class="c-tt">' + (mgr ? '<label class="pick1"><input type="checkbox" id="selAll" aria-label="Chọn tất cả công việc"><span>TT</span></label>' : 'TT') + '</th><th rowspan="2" class="c-name">Tên công việc</th><th rowspan="2">Sản phẩm</th><th rowspan="2">Số lượng sản phẩm</th><th rowspan="2">Tháng thực hiện</th>' +
      '<th colspan="5" class="g-self">Cán bộ tự đánh giá</th><th colspan="3" class="g-calc">Công thức tự tính toán</th>' +
      (E.showMgr ? '<th colspan="5" class="g-mgr">Lãnh đạo trực tiếp quản lý chấm</th><th colspan="3" class="g-calc">Công thức tự tính toán</th>' : '') +
      (mgr ? '<th rowspan="2" class="g-mgr">Nhận xét từng việc</th><th rowspan="2" class="no-print g-mgr">Chấm</th>' : edit ? '<th rowspan="2" class="no-print"></th>' : '') + '</tr><tr>' + fh + calcH + (E.showMgr ? fh + calcH : '') + '</tr></thead><tbody>' +
      (E.tasks.map(taskRow).join('') || '<tr><td colspan="30" class="muted center">Phiếu chưa có công việc nào.</td></tr>') + '</tbody>' +
      '<tfoot><tr><td class="c-tt"></td><td class="c-name">Tổng cộng: <span id="tCount"></span> công việc</td><td></td><td class="num" id="tQty"></td><td></td>' +
      '<td colspan="7" class="right">Tổng điểm tự chấm (số lượng × điểm của N)</td><td class="num" id="tSelf"></td>' +
      (E.showMgr ? '<td colspan="7" class="right">Tổng điểm các việc đã được chấm</td><td class="num" id="tMgr"></td>' : '') + (mgr ? '<td></td><td class="no-print"></td>' : edit ? '<td class="no-print"></td>' : '') + '</tr></tfoot></table></div>' +
      kpiStripHtml() +
      (mgr ? '<div class="actions no-print" style="margin-top:12px"><button class="btn ok" data-act="scoreSel">Xác nhận, chấm điểm các việc đã chọn</button><button class="btn primary" data-act="assignSel">Giao việc mới đã chọn (chưa chấm)</button><button class="btn warn" data-act="noteSel">Gửi nhận xét, cho sửa lại</button>' +
        '<button class="btn" data-act="mgrAdd">＋ Thêm việc ngoài danh mục (chấm A–E)</button>' +
        (E.tasks.some(function (t) { return KPI_calc(t.pm); }) ? '<button class="btn" data-act="fillMgr" data-src="pm">Lấy kết quả kỳ trước</button>' : '') + '<button class="btn" data-act="fillMgr" data-src="s">Lấy theo mức tự chấm</button></div>' : '') +
      (edit ? '<div class="actions no-print" style="margin-top:12px"><button class="btn" data-act="taskAdd">＋ Thêm việc ngoài danh mục (tự chấm A–E)</button><button class="btn" data-act="pasteOpen">Dán nhiều dòng từ Excel</button>' + ((E.d.myPeriods || []).length ? '<button class="btn" data-act="prevOpen">Lấy việc từ kỳ trước</button>' : '') + '</div>' : '');
  }
  function redrawTable(focusLast) {
    $('#taskBox').innerHTML = tableHtml();
    updateTotals(); p2Refresh();
    if (focusLast) { var ta = document.querySelectorAll('#taskBox textarea[data-fld="name"]'); if (ta.length) ta[ta.length - 1].focus(); }
  }
  /** Thẻ "Kết quả KPI" trên phiếu: việc tự thực hiện + kết quả của những người do người này phụ trách. */
  function teamHtml() {
    if (S.pp2) return p2TeamHtml();
    var d = E.d, team = d.team || [], k = d.kpi || { own: 0, total: 0, people: 0, done: 0 }, o = d.owner;
    if (!team.length) return '';
    var sub = Math.round((k.total - k.own) * 100) / 100;
    return '<div class="card"><h2>Kết quả KPI của ' + h(o.fullName) + ' · ' + h(d.period.name) + '</h2>' +
      '<div class="stats" style="margin-bottom:14px">' +
      '<div class="stat"><div class="v">' + (o.selfEval ? fmt(k.own) : '–') + '</div><div class="l">Việc tự thực hiện đã được chấm</div>' + (o.selfEval ? '<div class="x">' + E.tasks.filter(function (t) { return t.locked; }).length + '/' + E.tasks.filter(function (t) { return !t.isNew; }).length + ' việc đã chấm</div>' : '') + '</div>' +
      '<div class="stat"><div class="v">' + fmt(sub) + '</div><div class="l">Kết quả của ' + team.length + ' người do đồng chí phụ trách</div></div>' +
      '<div class="stat hl"><div class="v">' + fmt(k.total) + '</div><div class="l">Tổng KPI</div><div class="x">' + k.done + '/' + k.people + ' người trong phạm vi đã được đánh giá</div></div></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Người do đồng chí phụ trách</th><th>Cấp</th><th class="num">Số việc</th><th class="num">Điểm việc tự thực hiện</th><th class="num">Kết quả tính cho ' + h(o.fullName) + '</th><th>Trạng thái phiếu</th></tr></thead><tbody>' +
      team.map(function (r) {
        return '<tr class="click" data-act="open" data-u="' + h(r.user.id) + '"><td><b>' + h(r.user.fullName) + '</b><div class="muted small">' + h(r.user.title) + ' · ' + h(unitName(r.user.unitId)) + '</div></td><td>' + h(LEVEL[r.user.level]) + '</td>' +
          '<td class="num">' + (r.taskCount || '–') + '</td><td class="num">' + fmt(r.mgrTotal) + '</td><td class="num"><b>' + fmt(r.kpi) + '</b>' + (r.reports ? '<div class="muted small">gồm cả ' + r.reports + ' người cấp dưới</div>' : '') + '</td><td>' + badge(r.status) + '</td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><td colspan="4" class="right">' + (o.selfEval ? 'Việc tự thực hiện ' + fmt(k.own) + ' + kết quả cấp dưới ' + fmt(sub) + ' = ' : 'Tổng kết quả cấp dưới = ') + '</td><td class="num">' + fmt(k.total) + '</td><td></td></tr></tfoot></table></div>' +
      '<p class="muted small" style="margin:10px 0 0">Kết quả của một người trong cây đánh giá gồm các việc tự thực hiện đã được chấm (kể cả việc cấp trên thêm) và kết quả của những người ở cây dưới. Việc nào được chấm thì được cộng ngay. Bấm vào một dòng để mở phiếu của người đó.</p></div>';
  }
  function evalHtml() {
    var d = E.d, p = d.perms, ev = d.ev, o = d.owner;
    if (ev.status === 'khong_ke') {
      return (o.id !== S.user.id ? (S.pp2 ? '<p><a href="#/pp2duyet">‹ Quay lại danh sách</a></p>' : '<p><a href="#/baocao">‹ Quay lại KPI tổng hợp</a></p>') : '') +
        '<div class="card"><h2>' + h(o.fullName) + '</h2><div class="muted">' + h(o.title) + ' · ' + h(unitName(o.unitId)) + ' · ' + h(LEVEL[o.level]) + '</div>' +
        '<p>Chức danh này không tự kê công việc. Kết quả KPI là tổng kết quả của những người do đồng chí phụ trách.</p>' + (S.pp2 ? '<div id="p2Kpi">' + p2KpiBlock() + '</div>' : '') + '</div>' + teamHtml();
    }
    var banner = '';
    if (d.period.phase === 'khoa') banner = '<div class="banner gray">Kỳ đánh giá đã khoá, phiếu chỉ xem.</div>';
    else if (ev.status === 'yeu_cau_sua') banner = '<div class="banner amber"><b>Phiếu được yêu cầu sửa.</b> ' + h(ev.mgrComment || '') + '</div>';
    else if (p.canScore && ev.status !== 'da_chot') banner = '<div class="banner blue">' + (ev.status === 'cho_duyet' ? 'Phiếu chờ anh/chị chấm. ' : 'Cán bộ chưa nộp phiếu, anh/chị vẫn chấm trước hoặc thêm việc được. ') + 'Tích ô đầu dòng các việc muốn chấm, chỉnh mức A–E ở khối “Lãnh đạo trực tiếp quản lý chấm” nếu cần, rồi bấm <b>Chấm điểm</b>. Việc lặp lại được điền sẵn kết quả chấm kỳ trước, việc khác điền theo mức cán bộ tự chọn; mức nào cũng đổi được.</div>';
    else if (ev.status === 'cho_duyet') banner = '<div class="banner blue">Phiếu đã nộp, đang chờ ' + h(d.managerName || 'người phụ trách') + ' đánh giá.</div>';
    else if (ev.status === 'da_chot') banner = '<div class="banner green">Kết quả đã được công nhận: <b>' + fmt(ev.finalTotal) + ' điểm' + (ev.rating ? ' – ' + h(ev.rating) : '') + '</b>' +
      (o.id === S.user.id ? '. Việc đã chấm (🔒) không sửa được; việc chưa chấm hoặc bị trả lại thì sửa thoải mái rồi bấm Lưu.' : '') + '</div>';
    if (o.id === S.user.id && d.period.phase === 'chot' && !p.canEdit && ev.status !== 'da_chot' && ev.status !== 'cho_duyet') banner += '<div class="banner amber">Kỳ này đã chốt nhập' + (d.period.deadline ? ' (hạn ' + fdate(d.period.deadline) + ')' : '') + ' nên anh/chị không nhập được nữa.</div>';
    if (p.selfScore && p.canEdit) banner += '<div class="banner blue">Đồng chí thuộc cấp trưởng đơn vị nên <b>tự chấm cho mình</b>: mức A–E tự chọn chính là kết quả và được tính vào KPI ngay khi bấm <b>Lưu và chấm điểm</b>. Việc đã chấm muốn đổi thì bấm <b>Sửa</b> ở cuối dòng, chỉnh lại rồi bấm Lưu và chấm điểm.</div>';
    if (E.note) banner += '<div class="banner blue">' + h(E.note) + '</div>';
    if (d.result) banner = '<div class="banner green">Kết quả xếp loại ' + h(d.period.name) + ': <b>' + h(d.result) + '</b></div>' + banner;
    if (p.canEdit && !d.managerName) banner += '<div class="banner amber">Anh/chị chưa được khai người phụ trách đánh giá nên chưa nộp được phiếu (vẫn lưu nháp được). Vui lòng liên hệ quản trị viên.</div>';
    var guide = p.canEdit ? '<details class="card guide no-print"' + (E.tasks.length <= 1 ? ' open' : '') + '><summary>Cách ghi phiếu' + (d.period.deadline ? ' · hạn chốt nhập <b>' + fdate(d.period.deadline) + '</b>' : '') + '</summary>' +
      '<ul><li><b>Tên công việc:</b> ' + h(HINT_NAME) + '</li><li><b>Số lượng sản phẩm:</b> ' + h(HINT_QTY) + '</li>' +
      '<li><b>Danh mục sản phẩm:</b> chọn loại sản phẩm (ví dụ Công văn), bấm <b>Thêm</b> ở sản phẩm đúng với việc đã làm, hoặc tích nhiều sản phẩm rồi bấm “Thêm các sản phẩm đã tích”. Điểm giao chuẩn = điểm chuẩn của mã × số lượng; người phụ trách xác nhận hệ số H (khối lượng), Q (chất lượng), T (tiến độ).</li>' +
      '<li><b>A, B, C, D, E:</b> với việc trong danh mục thì để trống (điểm theo mã); chọn đủ 5 mức là đề xuất điều chỉnh định mức, chỉ có hiệu lực khi lãnh đạo chọn A–E ở khối đánh giá. Với việc ngoài danh mục: chọn mức phù hợp cho từng công việc; S, mức N và điểm của N tự tính. Xem giải thích từng mức ở <a href="#/tieuchi">Bảng tiêu chí</a>.</li></ul></details>' : '';
    function commentBox(id, label, value, editable, placeholder) {
      if (editable) return '<label class="f"><span>' + label + '</span><textarea id="' + id + '" rows="2" placeholder="' + placeholder + '">' + h(value) + '</textarea></label>';
      return value ? '<p><b>' + label + ':</b> ' + h(value) + '</p>' : '';
    }
    var btns = '';
    // Chỉ còn một nút "Lưu": lưu xong là việc hiện ngay ở Lịch tải theo ngày. Muốn người khác chấm thì bấm "Chuyển để chấm điểm" ở từng việc.
    // Riêng người tự chấm (Trưởng đơn vị, Thủ trưởng) có thêm nút chốt điểm cho chính mình.
    if (p.canEdit) btns += '<button class="btn primary" data-act="saveSelf">Lưu</button>' + (p.selfScore ? '<button class="btn" data-act="saveSelf" data-submit="1">Lưu và chấm điểm</button>' : '');



    if (p.canReopen) btns += '<button class="btn warn" data-act="reopen">Mở lại để đánh giá lại</button>';
    btns += '<button class="btn" data-act="excelEval">Xuất Excel</button><button class="btn" data-act="print">In / Lưu PDF</button>';

    return '<div class="print-head"><b>' + h(S.config.orgName) + '</b><h2 style="margin-top:10px">BẢNG TỰ ĐÁNH GIÁ KẾT QUẢ CÔNG VIỆC</h2><div>' + h(d.period.name) + ' – ' + h(o.fullName) + ', ' + h(o.title) + ', ' + h(unitName(o.unitId)) + '</div></div>' +
      (o.id !== S.user.id ? '<p class="no-print"><a href="#/' + (S.pp2 ? 'pp2duyet' : S.hasReports ? 'duyet' : 'baocao') + '">‹ Quay lại danh sách</a></p>' : '') +
      '<div class="card no-print"><div class="actions" style="justify-content:space-between"><div><h2>' + h(o.fullName) + '</h2><div class="muted">' + h(o.title) + ' · ' + h(unitName(o.unitId)) + '</div><div class="muted small">Người phụ trách đánh giá: ' + (d.managerName ? '<b>' + h(d.managerName) + '</b>' : 'chưa khai') + '</div></div>' + badge(ev.status) + '</div></div>' +
      banner + guide +
      '<div class="card">' + (p.canEdit || p.canScore ? catBoxHtml() : '') + '<div id="taskBox">' + tableHtml() + '</div></div>' + teamHtml() +
      '<div class="card"><h2>Nhận xét</h2>' +
      (commentBox('selfComment', 'Tự nhận xét của cán bộ', ev.selfComment, p.canEdit, 'Không bắt buộc') +
        commentBox('mgrComment', 'Nhận xét chung của người phụ trách', ev.mgrComment, false, '') || '<div class="muted">Chưa có nhận xét.</div>') +
      '<div class="actions no-print" style="margin-top:8px">' + btns + '</div></div>' +
      '<div class="sign"><div><b>Người tự đánh giá</b></div><div></div><div><b>Lãnh đạo trực tiếp quản lý</b></div></div>' +
      (d.history.length ? '<div class="card no-print"><h2>Lịch sử xử lý</h2><ul class="hist">' + d.history.map(function (x) {
        return '<li><b>' + h(x.action) + '</b> · ' + h(x.userName) + ' <span class="muted">· ' + h(ftime(x.time)) + '</span>' + (x.note ? '<div class="muted">' + h(x.note) + '</div>' : '') + '</li>';
      }).join('') + '</ul></div>' : '');
  }
  function updateRow(ti) {
    var tr = $('tr[data-row="' + ti + '"]'), t = E.tasks[ti];
    if (!tr) return;
    ['s', 'm'].forEach(function (key) {
      var c = cK(t, key);
      var set = function (part, html) { var el = $('[data-calc="' + key + part + '"]', tr); if (el) el.innerHTML = html; };
      ['S', 'N', 'P'].forEach(function (part) { set(part, calcPart(t, key, c, part)); });
    });

  }
  function updateTotals() {
    if (!E) return;
    var set = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    var named = E.tasks.filter(function (t) { return t.name || t.code || KPI_calc(t.s); });
    set('tCount', named.length);
    set('tQty', fmt(named.reduce(function (s, t) { return s + (Number(t.qty) || 0); }, 0)));
    set('tSelf', f4(sumPoints('s')));
    set('tMgr', f4(Math.round(E.tasks.reduce(function (a, t) { var c = t.locked ? cK(t, 'm') : null; return a + (c ? (Number(t.qty) || 0) * c.point * (1 + (Number(t.mBonus) || 0) / 100) : 0); }, 0) * 10000) / 10000));
    updateKpiStrip();
  }
  /** Tách văn bản chép từ Excel (các ô cách nhau bằng tab, ô có xuống dòng nằm trong dấu nháy kép). */
  function parseTsv(text) {
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && cell === '') q = true;
      else if (c === '\t') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function levelOf(fi, text) {
    var v = String(text || '').trim().toLowerCase();
    if (/^[1-5]$/.test(v)) return +v;
    var levels = M.factors[fi].levels;
    for (var i = 0; i < levels.length; i++) if (levels[i][0].toLowerCase() === v) return i + 1;
    return 0;
  }
  function tasksFromPaste(text) {
    return parseTsv(text).map(function (r) {
      r = r.map(function (x) { return String(x).trim(); });
      if (/^(tt|stt)$/i.test(r[0]) || /^tên công việc/i.test(r[0]) || /^tên công việc/i.test(r[1] || '')) return null; // dòng tiêu đề
      if (r.length > 1 && /^\d+([.,]0+)?$/.test(r[0])) r = r.slice(1); // bỏ cột TT nếu có
      var name = r[0] || '';
      if (!name) return null;
      var t = blankTask();
      t.name = name.replace(/\s*\n\s*/g, ' ');
      if (M.products.indexOf(r[1]) >= 0) t.product = r[1]; else if (r[1]) t.product = 'Khác';
      var q = Number(String(r[2] || '').replace(',', '.'));
      if (q > 0) t.qty = q;
      if (/^T\d{1,2}\/\d{4}$/.test(r[3] || '')) t.month = r[3];
      for (var i = 0; i < 5; i++) t.s[i] = levelOf(i, r[4 + i]);
      return t;
    }).filter(Boolean);
  }
  async function exportEvalExcel() {
    if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
    var d = E.d, fh = M.factors.map(function (f) { return f.key + ' - ' + f.name; }), blank5 = ['', '', '', '', ''];
    var lv = function (t, key) { return M.factors.map(function (f, i) { var v = (t[key] || [])[i]; return v ? f.levels[v - 1][0] : ''; }); };
    var cc = function (t, key) { var c = cK(t, key); return c ? [c.s, c.n, c.point] : ['', '', '']; };
    var cat = function (t) { var m = cK(t, 'm'), q = Number(t.qty) || 0; return t.code ? [t.code, t.unit || '', t.std, Math.round(t.std * q * 1e4) / 1e4, m ? t.H : '', m ? t.Q : '', m ? t.T : '', m ? Math.round(m.point * q * 1e4) / 1e4 : ''] : ['', '', '', '', '', '', '', '']; };
    var aoa = [
      ['TT', 'Tên công việc', 'Sản phẩm', 'Số lượng sản phẩm', 'Tháng thực hiện', 'Cán bộ tự đánh giá', '', '', '', '', 'Công thức tự tính toán', '', '', 'Lãnh đạo trực tiếp quản lý chấm', '', '', '', '', 'Công thức tự tính toán', '', ''],
      ['', '', '', '', ''].concat(fh, ['S', 'N', 'Điểm của N'], fh, ['S', 'N', 'Điểm của N'], ['Nhận xét của người đánh giá', 'Mã sản phẩm', 'Đơn vị tính', 'Điểm chuẩn', 'Điểm giao chuẩn (G)', 'H', 'Q', 'T', 'Điểm thực đạt (P)'])
    ].concat(E.tasks.map(function (t, i) {
      return [i + 1, t.name, t.product, Number(t.qty) || 0, t.month].concat(lv(t, 's'), cc(t, 's'), E.showMgr ? lv(t, 'm') : blank5, E.showMgr ? cc(t, 'm') : ['', '', ''], [t.note || ''], cat(t));
    }));
    aoa.push(['', 'Tổng điểm (số lượng × điểm của N)', '', '', '', '', '', '', '', '', '', '', sumPoints('s'), '', '', '', '', '', '', '', E.showMgr ? sumPoints('m') : '']);
    var ws = XLSX.utils.aoa_to_sheet(aoa), mg = function (r1, c1, r2, c2) { return { s: { r: r1, c: c1 }, e: { r: r2, c: c2 } }; };
    ws['!merges'] = [mg(0, 0, 1, 0), mg(0, 1, 1, 1), mg(0, 2, 1, 2), mg(0, 3, 1, 3), mg(0, 4, 1, 4), mg(0, 5, 0, 9), mg(0, 10, 0, 12), mg(0, 13, 0, 17), mg(0, 18, 0, 20)];
    ws['!cols'] = [6, 62, 13, 12, 11].concat([24, 24, 24, 24, 24, 7, 6, 10, 24, 24, 24, 24, 24, 7, 6, 10, 40]).map(function (w) { return { wch: w }; });
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, (d.owner.fullName || 'Phiếu').replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31));
    XLSX.writeFile(wb, 'KPI_' + (d.owner.fullName + '_' + d.period.name).replace(/[^\p{L}\p{N}]+/gu, '_') + '.xlsx');
  }
  function modelHtml() {
    return '<div class="card"><h2>Cách tính điểm một công việc</h2>' +
      '<p><b>S</b> = ' + M.factors.map(function (f, i) { return f.key + ' × ' + M.weights[i] + '%'; }).join(' + ') + ' (làm tròn 2 chữ số; mỗi tiêu chí lấy điểm 1–5 theo mức đã chọn).</p>' +
      '<div class="tbl-wrap"><table class="tbl" style="max-width:520px"><thead><tr><th>Mức N</th><th>Điểm S</th><th class="num">Điểm của N</th></tr></thead><tbody>' +
      M.nLevels.map(function (n, i) {
        var from = i ? M.nLevels[i - 1].below / 100 : 1, last = i === M.nLevels.length - 1;
        return '<tr><td><span class="n n' + (i + 1) + '">' + n.name + '</span></td><td>' + (i ? 'Từ ' + fmt(from) : 'Dưới ' + fmt(n.below / 100)) + (i && !last ? ' đến dưới ' + fmt(n.below / 100) : '') + (last ? ' đến 5' : '') + '</td><td class="num"><b>' + fmt(n.point) + '</b></td></tr>';
      }).join('') + '</tbody></table></div><p class="muted small">Tổng điểm của phiếu = tổng (số lượng sản phẩm × điểm của N) của tất cả công việc trong kỳ.</p></div>' +
      M.factors.map(function (f, i) {
        var full = f.levels[0].length > 1;
        return '<div class="card"><h2>Tiêu chí ' + f.key + ' – ' + h(f.name) + ' <span class="muted small" style="font-weight:400">· trọng số ' + M.weights[i] + '%</span></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">Điểm</th><th>Mức</th>' +
          (full ? '<th>Cách diễn giải dễ hiểu</th><th>Ví dụ</th>' : '') + '</tr></thead><tbody>' + f.levels.map(function (l, k) {
            return '<tr><td class="num"><b>' + (k + 1) + '</b></td><td>' + h(l[0]) + '</td>' + (full ? '<td>' + h(l[1]) + '</td><td class="muted">' + h(l[2]) + '</td>' : '') + '</tr>';
          }).join('') + '</tbody></table></div></div>';
      }).join('');
  }

  /* ---------- KPI tổng hợp ---------- */
  var reportUnit = '';
  /** Xếp các dòng theo cây phụ trách; mỗi phần tử kèm độ sâu để thụt đầu dòng. */
  function treeRows(rows) {
    var byId = {}, kids = {}, out = [];
    rows.forEach(function (r) { byId[r.user.id] = r; });
    rows.forEach(function (r) { var m = byId[r.user.managerId] ? r.user.managerId : ''; (kids[m] || (kids[m] = [])).push(r); });
    (function walk(id, depth) {
      (kids[id] || []).sort(function (a, b) { return KPI_LEVELS[a.user.level].rank - KPI_LEVELS[b.user.level].rank || a.user.fullName.localeCompare(b.user.fullName, 'vi'); })
        .forEach(function (r) { out.push({ r: r, depth: depth }); if (depth < 30) walk(r.user.id, depth + 1); });
    })('', 0);
    return out;
  }
  /** Các đơn vị xếp theo cây, kèm độ sâu. */
  function unitTree() {
    var kids = {}, ids = {}, out = [];
    S.units.forEach(function (u) { ids[u.id] = true; });
    S.units.forEach(function (u) { var p = ids[u.parentId] ? u.parentId : ''; (kids[p] || (kids[p] = [])).push(u); });
    (function walk(id, depth) { (kids[id] || []).forEach(function (u) { out.push({ u: u, depth: depth }); if (depth < 30) walk(u.id, depth + 1); }); })('', 0);
    return out;
  }
  function unitStats(ov) {
    var tree = unitTree();
    return tree.map(function (x, i) {
      var inside = {}; inside[x.u.id] = true;
      for (var k = i + 1; k < tree.length && tree[k].depth > x.depth; k++) inside[tree[k].u.id] = true; // đơn vị con, cháu
      var rs = ov.rows.filter(function (r) { return r.user.selfEval && inside[r.user.unitId]; });
      var d = rs.filter(function (r) { return r.status === 'da_chot'; });
      var sum = Math.round(rs.reduce(function (s, r) { return s + (r.mgrTotal || 0); }, 0) * 100) / 100;
      return { u: x.u, depth: x.depth, people: rs.length, done: d.length, kpi: sum, avg: rs.length ? sum / rs.length : null };
    }).filter(function (x) { return x.people; });
  }
  function pad(depth) { return '<span style="display:inline-block;width:' + depth * 20 + 'px"></span>' + (depth ? '<span class="muted">└ </span>' : ''); }
  function reportHtml(ov) {
    var p = period();
    var list = reportUnit ? ov.rows.filter(function (r) { return r.user.unitId === reportUnit; }).map(function (r) { return { r: r, depth: 0 }; }) : treeRows(ov.rows);
    var units = S.units.filter(function (u) { return ov.rows.some(function (r) { return r.user.unitId === u.id; }); });
    var us = unitStats(ov);
    return '<div class="print-head"><b>' + h(S.config.orgName) + '</b><h2 style="margin-top:10px">BẢNG TỔNG HỢP KẾT QUẢ KPI</h2><div>' + h(p.name) + (reportUnit ? ' – ' + h(unitName(reportUnit)) : '') + '</div></div>' +
      '<div class="card"><div class="actions no-print" style="margin-bottom:14px">' +
      (units.length > 1 ? '<select id="reportUnit" style="width:auto"><option value="">Theo cây phụ trách (tất cả)</option>' + units.map(function (u) { return '<option value="' + h(u.id) + '"' + (u.id === reportUnit ? ' selected' : '') + '>' + h(u.name) + '</option>'; }).join('') + '</select>' : '') +
      '<button class="btn primary" data-act="excel">Xuất Excel</button><button class="btn" data-act="print">In / Lưu PDF</button></div>' +
      '<h2>Theo cá nhân</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Họ và tên</th><th>Chức vụ</th><th>Đơn vị</th><th>Cấp</th><th class="num">Số việc</th><th class="num">Tự chấm</th><th class="num">Đã được chấm</th><th class="num">KPI tổng hợp</th><th class="num">Số người / đã đánh giá</th><th class="num">Quy đổi bình quân</th><th>Trạng thái</th></tr></thead><tbody>' +
      (list.map(function (x) {
        var r = x.r;
        return '<tr class="click" data-act="open" data-u="' + h(r.user.id) + '"><td>' + pad(x.depth) + '<b>' + h(r.user.fullName) + '</b></td><td>' + h(r.user.title) + '</td><td>' + h(unitName(r.user.unitId)) + '</td><td>' + h(LEVEL[r.user.level]) + '</td>' +
          '<td class="num">' + (r.taskCount || '–') + '</td><td class="num">' + fmt(r.selfTotal) + '</td><td class="num">' + fmt(r.mgrTotal) + '</td><td class="num"><b>' + fmt(r.kpi) + '</b></td>' +
          '<td class="num">' + r.people + ' / ' + r.done + '</td><td class="num">' + fmt(r.people ? r.kpi / r.people : null) + '</td><td>' + badge(r.status) + '</td></tr>';
      }).join('') || '<tr><td colspan="11" class="muted center">Không có dữ liệu.</td></tr>') + '</tbody></table></div>' +
      '<p class="muted small">KPI tổng hợp = điểm phiếu của chính người đó đã được công nhận + KPI của những người do người đó phụ trách. Quy đổi bình quân = KPI tổng hợp ÷ số người tự kê công việc trong phạm vi.</p></div>' +
      '<div class="card"><h2>Theo đơn vị</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Đơn vị</th><th class="num">Số người tự kê</th><th class="num">Đã đánh giá</th><th class="num">Tổng KPI</th><th class="num">Quy đổi bình quân một người</th></tr></thead><tbody>' +
      (us.map(function (x) {
        return '<tr><td>' + pad(x.depth) + '<b>' + h(x.u.name) + '</b> <span class="muted small">' + h(x.u.id) + '</span></td><td class="num">' + x.people + '</td><td class="num">' + x.done + '</td><td class="num"><b>' + fmt(x.kpi) + '</b></td><td class="num">' + fmt(x.avg) + '</td></tr>';
      }).join('') || '<tr><td colspan="5" class="muted center">Không có dữ liệu.</td></tr>') + '</tbody></table></div>' +
      '<p class="muted small">Tổng KPI của đơn vị gồm cả các đơn vị trực thuộc.</p></div>';
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Không tải được thư viện xuất Excel.')); };
      document.head.appendChild(s);
    });
  }
  async function exportExcel() {
    var ov = await overview(), p = period();
    if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
    var head = ['TT', 'Họ và tên', 'Chức vụ', 'Đơn vị', 'Cấp', 'Người phụ trách', 'Số công việc', 'Điểm tự chấm', 'Điểm đã được chấm', 'KPI tổng hợp', 'Số người trong phạm vi', 'Đã đánh giá', 'Quy đổi bình quân', 'Trạng thái'];
    var names = {};
    ov.rows.forEach(function (r) { names[r.user.id] = r.user.fullName; });
    var data = treeRows(ov.rows).map(function (x, i) {
      var r = x.r;
      return [i + 1, new Array(x.depth + 1).join('   ') + r.user.fullName, r.user.title, unitName(r.user.unitId), LEVEL[r.user.level], names[r.user.managerId] || '', r.taskCount || 0, r.selfTotal, r.mgrTotal, r.kpi, r.people, r.done, r.people ? Math.round(r.kpi / r.people * 100) / 100 : '', (STATUS[r.status] || [r.status])[0]];
    });
    var ws = XLSX.utils.aoa_to_sheet([[S.config.orgName], ['BẢNG TỔNG HỢP KẾT QUẢ KPI – ' + p.name.toUpperCase()], [], head].concat(data));
    ws['!cols'] = [5, 30, 22, 26, 18, 24, 12, 12, 16, 13, 14, 12, 14, 16].map(function (w) { return { wch: w }; });
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 13 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 13 } }];
    var ws2 = XLSX.utils.aoa_to_sheet([['Mã đơn vị', 'Đơn vị', 'Số người tự kê', 'Đã đánh giá', 'Tổng KPI', 'Quy đổi bình quân một người']].concat(unitStats(ov).map(function (x) {
      return [x.u.id, new Array(x.depth + 1).join('   ') + x.u.name, x.people, x.done, x.kpi, x.avg == null ? '' : Math.round(x.avg * 100) / 100];
    })));
    ws2['!cols'] = [14, 40, 14, 12, 12, 24].map(function (w) { return { wch: w }; });
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Theo cá nhân');
    XLSX.utils.book_append_sheet(wb, ws2, 'Theo đơn vị');
    XLSX.writeFile(wb, 'KPI_' + p.name.replace(/[^\p{L}\p{N}]+/gu, '_') + '.xlsx');
  }

  /* ---------- Quản trị ---------- */
  function yn(v) { return v ? 'Có' : '<span class="muted">Không</span>'; }
  function unitOpts(blank) { return (blank ? [['', blank]] : []).concat(unitTree().map(function (x) { return [x.u.id, new Array(x.depth + 1).join('— ') + x.u.name + ' (' + x.u.id + ')']; })); }
  function userName(id) { var u = (ADMIN ? ADMIN.users : []).filter(function (x) { return x.id === id; })[0]; return u ? u.fullName : ''; }
  function managerOpts(selfId) {
    return [['', '(chưa khai)']].concat(ADMIN.users.filter(function (u) { return u.active && u.id !== selfId && KPI_LEVELS[u.level].rank <= KPI_LEVELS.pho.rank; })
      .sort(function (a, b) { return KPI_LEVELS[a.level].rank - KPI_LEVELS[b.level].rank || a.fullName.localeCompare(b.fullName, 'vi'); })
      .map(function (u) { return [u.id, u.fullName + ' – ' + (u.title || LEVEL[u.level]) + ', ' + unitName(u.unitId)]; }));
  }
  var ADM = {
    users: {
      table: 'Users', label: 'Người dùng', add: 'Thêm người dùng', list: function () {
        var order = {}; unitTree().forEach(function (x, i) { order[x.u.id] = i; });
        return ADMIN.users.slice().sort(function (a, b) { return (order[a.unitId] || 0) - (order[b.unitId] || 0) || KPI_LEVELS[a.level].rank - KPI_LEVELS[b.level].rank || a.fullName.localeCompare(b.fullName, 'vi'); });
      },
      cols: [['fullName', 'Họ tên'], ['id', 'CCCD'], ['title', 'Chức vụ'], ['unitId', 'Đơn vị', unitName], ['phone', 'Điện thoại'], ['level', 'Cấp', function (v) { return LEVEL[v]; }],
        ['managerId', 'Người phụ trách đánh giá', function (v) { return v ? h(userName(v) || v) : '<span class="badge b-amber">chưa khai</span>'; }, 1], ['selfEval', 'Tự kê', yn, 1], ['isAdmin', 'Quản trị', yn, 1], ['active', 'Hoạt động', yn, 1]],
      blank: function () { return { level: 'canbo', selfEval: true, active: true, unitId: (S.units[0] || {}).id, managerId: '' }; },
      fields: function (cur, isNew) {
        return [['id', 'Số CCCD (dùng làm tên đăng nhập)', isNew ? 'text' : 'readonly'], ['fullName', 'Họ và tên', 'text'], ['title', 'Chức vụ', 'text'], ['unitId', 'Đơn vị', 'select', unitOpts()],
          ['phone', 'Số điện thoại', 'text'], ['email', 'Email', 'text'],
          ['level', 'Cấp trong cây phụ trách', 'select', Object.keys(LEVEL).map(function (k) { return [k, LEVEL[k]]; })],
          ['managerId', 'Người phụ trách đánh giá (cấp phó trở lên)', 'select', managerOpts(cur.id)],
          ['extra', 'Quản lý vượt cấp: số CCCD của người ngoài cây phụ trách vẫn được giao việc, đánh giá cán bộ này (nhiều người cách nhau dấu phẩy; chỉ dùng trường hợp đặc biệt)', 'text'],
          ['selfEval', 'Tự kê công việc và tự đánh giá (trưởng đơn vị, thủ trưởng thường không chọn)', 'check'], ['isAdmin', 'Có quyền quản trị hệ thống', 'check'],
          ['isStaff', 'Tham mưu tổng hợp xếp loại (thấy bảng xếp loại toàn cơ quan, nhập tiêu chí chung, trình biểu quyết, chốt)', 'check'],
          ['isVoter', 'Thành viên tập thể lãnh đạo biểu quyết xếp loại', 'check'], ['active', 'Đang hoạt động', 'check']];
      },
      wire: function (form) { // đổi cấp thì đặt lại mặc định "tự kê"
        form.elements.level.addEventListener('change', function () { form.elements.selfEval.checked = KPI_LEVELS[form.elements.level.value].selfEval; });
      }
    },
    units: {
      table: 'Units', label: 'Đơn vị', add: 'Thêm đơn vị', list: function () { return unitTree().map(function (x) { return Object.assign({ depth: x.depth }, x.u); }); },
      cols: [['id', 'Mã đơn vị'], ['name', 'Tên đơn vị', function (v, r) { return pad(r.depth) + '<b>' + h(v) + '</b>'; }, 1], ['parentId', 'Đơn vị cha', function (v) { return v ? unitName(v) + ' (' + v + ')' : '(cấp cao nhất)'; }], ['order', 'Thứ tự']],
      blank: function () { return { order: S.units.length + 1, parentId: (S.units[0] || {}).id || '' }; },
      fields: function (cur, isNew) {
        return [['id', 'Mã đơn vị (chữ không dấu, số; ví dụ VP, BAN-TC)', isNew ? 'text' : 'readonly'], ['name', 'Tên đơn vị', 'text'],
          ['parentId', 'Đơn vị cha', 'select', unitOpts('(cấp cao nhất)').filter(function (o) { return o[0] !== cur.id; })], ['order', 'Thứ tự hiển thị', 'number']];
      }
    },
    periods: {
      table: 'Periods', label: 'Kỳ đánh giá', add: 'Thêm kỳ đánh giá', list: function () { return S.periods; },
      cols: [['name', 'Tên kỳ'], ['type', 'Loại', function (v) { return TYPE[v] || v; }], ['startDate', 'Từ ngày', fdate], ['endDate', 'Đến ngày', fdate], ['deadline', 'Hạn nộp', fdate],
        ['status', 'Trạng thái', function (v, r) { var ph = r.phase; return ph === 'mo' ? '<span class="badge b-green">Đang mở nhập</span>' : ph === 'chot' ? '<span class="badge b-amber">Đã chốt nhập' + (v === 'mo' ? ' (quá hạn)' : '') + '</span>' : '<span class="badge b-gray">Đã khoá</span>'; }, 1]],
      blank: function () { return { type: 'thang', status: 'mo' }; },
      fields: function () {
        return [['name', 'Tên kỳ (ví dụ: Tháng 12/2026, Quý IV/2026)', 'text'], ['type', 'Loại kỳ', 'select', Object.keys(TYPE).map(function (k) { return [k, TYPE[k]]; })],
          ['startDate', 'Từ ngày', 'date'], ['endDate', 'Đến ngày', 'date'], ['deadline', 'Hạn chốt nhập (sau ngày này cán bộ không nhập được; mặc định ngày cuối kỳ)', 'date'], ['status', 'Trạng thái', 'select', [['mo', 'Đang mở (tự chốt nhập sau hạn)'], ['chot', 'Đã chốt nhập: cán bộ không nhập, người phụ trách vẫn chấm'], ['khoa', 'Đã khoá hẳn']]]];
      }
    }
  };
  var IMPORT = {
    users: { title: 'Dán danh sách người dùng từ Excel', cols: 'CCCD, Mã đơn vị, Họ tên, Chức vụ, Số điện thoại, Email, Cấp (không bắt buộc), CCCD người phụ trách (không bắt buộc)',
      note: 'Bỏ trống cột Cấp thì hệ thống đoán theo chức vụ (bắt đầu bằng “Phó” → Phó đơn vị; “Trưởng”, “Chánh” → Trưởng đơn vị; “Chủ tịch” → Thủ trưởng cơ quan; còn lại → Cá nhân), sau đó sửa lại được.' },
    units: { title: 'Dán danh sách đơn vị từ Excel', cols: 'Mã đơn vị, Tên đơn vị, Mã đơn vị cha (không bắt buộc)', note: 'Đơn vị cha phải nằm ở dòng phía trên hoặc đã có sẵn.' }
  };
  function levelFrom(text, title) {
    var v = String(text || '').trim().toLowerCase();
    for (var k in LEVEL) if (k === v || LEVEL[k].toLowerCase() === v) return k;
    var t = String(title || '').trim().toLowerCase();
    if (/^phó/.test(t)) return 'pho';
    if (/^(trưởng|chánh)/.test(t)) return 'truong';
    if (/^chủ tịch/.test(t)) return 'thutruong';
    return 'canbo';
  }
  function cccd(v) { v = String(v || '').replace(/[\s'.]/g, ''); return /^\d{11}$/.test(v) ? '0' + v : v; } // Excel hay làm mất số 0 đầu
  function rowsFromPaste(tab, text) {
    return parseTsv(text).map(function (r) {
      r = r.map(function (x) { return String(x).trim(); });
      if (!r[0] || /^(cccd|mã|stt|tt|số)/i.test(r[0])) return null; // dòng trống, dòng tiêu đề
      if (tab === 'units') return { id: r[0], name: r[1] || '', parentId: r[2] || '', order: 0 };
      return { id: cccd(r[0]), unitId: r[1] || '', fullName: r[2] || '', title: r[3] || '', phone: r[4] || '', email: r[5] || '', level: levelFrom(r[6], r[3]), managerId: cccd(r[7]) };
    }).filter(Boolean);
  }
  function treeHtml() {
    var kids = {}, ids = {};
    var users = ADMIN.users.filter(function (u) { return u.active; });
    users.forEach(function (u) { ids[u.id] = true; });
    users.forEach(function (u) { var m = ids[u.managerId] ? u.managerId : ''; (kids[m] || (kids[m] = [])).push(u); });
    function node(u) {
      var c = (kids[u.id] || []).sort(function (a, b) { return KPI_LEVELS[a.level].rank - KPI_LEVELS[b.level].rank || a.fullName.localeCompare(b.fullName, 'vi'); });
      return '<li><b>' + h(u.fullName) + '</b> <span class="muted">' + h(u.title) + ' · ' + h(unitName(u.unitId)) + '</span> <span class="badge b-gray">' + h(LEVEL[u.level]) + '</span>' +
        (u.selfEval ? '' : ' <span class="badge b-blue">không tự kê</span>') + (c.length ? '<ul>' + c.map(node).join('') + '</ul>' : '') + '</li>';
    }
    var roots = kids[''] || [], top = roots.filter(function (u) { return (kids[u.id] || []).length; }), loose = roots.filter(function (u) { return !(kids[u.id] || []).length; });
    return '<div class="card"><h2>Cây phụ trách đánh giá</h2><p class="muted small">Người ở dòng trên đánh giá phiếu của những người thụt vào ngay bên dưới. Muốn thay đổi, vào tab Người dùng, bấm Sửa và chọn lại “Người phụ trách đánh giá”.</p>' +
      (top.length ? '<ul class="tree">' + top.map(node).join('') + '</ul>' : '<div class="muted">Chưa khai quan hệ phụ trách nào.</div>') + '</div>' +
      (loose.length ? '<div class="card"><h2>Chưa có người phụ trách (' + loose.length + ')</h2><p class="muted small">Những người tự kê công việc trong danh sách này chưa nộp được phiếu cho đến khi được khai người phụ trách. Người đứng đầu cơ quan không cần khai.</p><ul class="tree">' + loose.map(node).join('') + '</ul></div>' : '');
  }
  function adminHtml(tab) {
    var tabNames = { users: 'Người dùng', units: 'Đơn vị', tree: 'Cây phụ trách', periods: 'Kỳ đánh giá', catalog: 'Danh mục sản phẩm', config: 'Xếp loại, cơ quan', quyen: 'Phân quyền chức năng', tivi: 'Quyền xem tivi', link: 'Cập nhật KPI từ link', usage: 'Nhật ký sử dụng' };
    if (!tabNames[tab]) tab = 'users';
    var tabs = '<div class="tabs">' + Object.keys(tabNames).map(function (k) { return '<button data-act="tab" data-t="' + k + '" class="' + (k === tab ? 'on' : '') + '">' + tabNames[k] + '</button>'; }).join('') + '</div>';
    if (tab === 'tree') return tabs + treeHtml();
    if (tab === 'catalog') return tabs + catAdminHtml();
    if (tab === 'usage') return tabs + usageHtml();
    if (tab === 'quyen') return tabs + fqHtml();
    if (tab === 'tivi') return tabs + tvqHtml();
    if (tab === 'link') return tabs + linkHtml();
    if (tab === 'config') {
      var rs = (S.config.ratings || []).concat([{ name: '', min: '' }]);
      return tabs + '<div class="card" style="max-width:640px"><label class="f"><span>Tên cơ quan (hiện trên phiếu, báo cáo)</span><input type="text" id="cfgOrg" value="' + h(S.config.orgName) + '"></label>' +
        '<label class="f"><span>Mã sản phẩm ghi nhận công việc chấm điểm cho cán bộ (để trống thì không ghi nhận)</span><input type="text" id="cfgScoreCode" value="' + h(S.config.scoreCode || '') + '" placeholder="ví dụ: CV01"></label>' +
        '<h3 style="margin:16px 0 8px">Mốc giờ trong ngày</h3>' +
        '<div class="cfg-clock"><label class="f"><span>Cán bộ kê khai trước</span><input type="time" id="cfgKe" value="' + h(dayClock().ke) + '"></label>' +
        '<label class="f"><span>Lãnh đạo chấm trước</span><input type="time" id="cfgCham" value="' + h(dayClock().cham) + '"></label></div>' +
        '<p class="muted small">Hai mốc này hiện trên trang <b>Tải trong ngày</b> và <b>Việc chờ chấm</b>, kèm đếm ngược và cảnh báo khi quá hạn mà còn người chưa kê hoặc còn việc chưa chấm.</p>' +
        '<p class="muted small">Mỗi khi chấm xong một việc của cán bộ, phần mềm tự thêm vào phiếu của người chấm một dòng “chấm điểm cho cán bộ” ở kỳ đó, số lượng bằng số việc đã chấm, giờ chuẩn và điểm chuẩn lấy theo mã này trong <a href="#/quantri/catalog">Danh mục sản phẩm</a>.</p>' +
        '<h3 style="margin:8px 0">Mức xếp loại theo điểm phiếu cá nhân (không bắt buộc)</h3><table class="tbl"><thead><tr><th>Tên mức xếp loại</th><th class="num">Từ điểm</th></tr></thead><tbody>' +
        rs.map(function (r) { return '<tr data-rating><td><input type="text" value="' + h(r.name) + '" placeholder="Thêm mức mới (không bắt buộc)"></td><td class="num"><input type="number" min="0" step="any" value="' + h(r.min) + '"></td></tr>'; }).join('') +
        '</tbody></table><p class="muted small">Để trống nếu cơ quan chưa quy định xếp loại. Nếu đặt: mức thấp nhất luôn tính từ 0 điểm; xoá tên để bỏ một mức.</p>' +
        '<h3 style="margin:16px 0 8px">Ngưỡng xếp loại chất lượng theo kỳ</h3>' + [['quota', 'Số người xuất sắc không quá bao nhiêu % số người từ “Hoàn thành tốt” trở lên'], ['minScore', 'Tổng điểm (thang 100) tối thiểu để xét xuất sắc'],
          ['minOver', 'Tỷ lệ % nhiệm vụ vượt mức tối thiểu để xét xuất sắc'], ['common', 'Điểm tối đa của nhóm tiêu chí chung (phần còn lại của thang 100 là kết quả nhiệm vụ)'], ['maxBonus', 'Điểm thưởng tối đa của một công việc (% điểm công việc đó)'],
          ['wH', 'Tỷ trọng khối lượng (H) trong điểm thực đạt P = G × H × (wH + wQ×Q + wT×T) / (wH + wQ + wT)'], ['wQ', 'Tỷ trọng chất lượng (Q); ví dụ 1-1-1 là chia đều, 25-50-25 là ưu tiên chất lượng'], ['wT', 'Tỷ trọng tiến độ (T)'],
          ['useBonus', 'Điểm thưởng: 1 = bật, 0 = tắt (thí điểm theo Báo cáo của Tổ giúp việc KPI: tắt)'], ['useRating', 'Trang xếp loại chất lượng theo kỳ: 1 = bật, 0 = tắt (thí điểm: tắt)']]
          .map(function (x) { return '<label class="f"><span>' + x[1] + '</span><input type="number" min="0" max="100" step="any" data-rule="' + x[0] + '" value="' + h((S.config.rule || {})[x[0]]) + '"></label>'; }).join('') +
        '<button class="btn primary" data-act="saveConfig">Lưu cấu hình</button></div>';
    }
    var def = ADM[tab], list = def.list();
    return tabs + '<div class="card"><div class="actions" style="justify-content:flex-end;margin-bottom:12px">' +
      (IMPORT[tab] ? '<button class="btn" data-act="importOpen" data-t="' + tab + '">Dán danh sách từ Excel</button>' : '') +
      '<button class="btn primary" data-act="admAdd" data-t="' + tab + '">' + def.add + '</button></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr>' + def.cols.map(function (c) { return '<th>' + c[1] + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
      (list.map(function (r) {
        return '<tr>' + def.cols.map(function (c) { var v = r[c[0]]; return '<td>' + (c[2] ? (c[3] ? c[2](v, r) : h(c[2](v, r))) : h(v)) + '</td>'; }).join('') +
          '<td class="right nowrap"><button class="btn sm" data-act="admEdit" data-t="' + tab + '" data-id="' + h(r.id) + '">Sửa</button> ' +
          (tab === 'users' ? '<button class="btn sm" data-act="admReset" data-id="' + h(r.id) + '">Cấp lại mật khẩu</button> ' : '') +
          '<button class="btn sm danger" data-act="admDel" data-t="' + tab + '" data-id="' + h(r.id) + '">Xoá</button></td></tr>';
      }).join('') || '<tr><td colspan="' + (def.cols.length + 1) + '" class="muted center">Chưa có dữ liệu.</td></tr>') + '</tbody></table></div></div>';
  }
  function formDialog(title, fields, val, wire) {
    return new Promise(function (resolve) {
      modal.innerHTML = '<form class="dlg"><h2>' + h(title) + '</h2>' + fields.map(function (f) {
        var k = f[0], v = val[k];
        if (f[2] === 'check') return '<label class="chk"><input type="checkbox" name="' + k + '"' + (v ? ' checked' : '') + '>' + h(f[1]) + '</label>';
        var input;
        if (f[2] === 'select') input = '<select name="' + k + '">' + f[3].map(function (o) { return '<option value="' + h(o[0]) + '"' + (String(o[0]) === String(v == null ? '' : v) ? ' selected' : '') + '>' + h(o[1]) + '</option>'; }).join('') + '</select>';
        else if (f[2] === 'readonly') input = '<input type="text" name="' + k + '" value="' + h(v) + '" readonly style="background:#f3f0ed">';
        else if (f[2] === 'textarea') input = '<textarea name="' + k + '" rows="3">' + h(v) + '</textarea>';
        else input = '<input type="' + f[2] + '" name="' + k + '" value="' + h(v) + '"' + (f[2] === 'number' ? ' step="any"' : '') + '>';
        return '<label class="f"><span>' + h(f[1]) + '</span>' + input + '</label>';
      }).join('') + '<div class="actions"><button type="button" class="btn" data-x>Huỷ</button><button class="btn primary">Lưu</button></div></form>';
      var form = $('form', modal);
      $('[data-x]', form).onclick = function () { modal.innerHTML = ''; resolve(null); };
      form.onsubmit = function (ev) {
        ev.preventDefault();
        var out = {};
        fields.forEach(function (f) { var el = form.elements[f[0]]; out[f[0]] = f[2] === 'check' ? el.checked : el.value; });
        resolve({ values: out, button: $('button.primary', form) });
      };
      if (wire) wire(form);
      var first = $('input:not([readonly]),select,textarea', form);
      if (first) first.focus();
    });
  }
  function showPassword(title, user, pass, usedDefault) {
    if (usedDefault || !pass) {
      modal.innerHTML = '<div class="dlg"><h2>' + h(title) + '</h2><p><b>' + h(user) + '</b> dùng <b>mật khẩu mặc định của cơ quan</b> và phải đổi mật khẩu khi đăng nhập lần đầu.</p><div class="actions"><button class="btn primary" data-act="closeModal">Đóng</button></div></div>';
      return;
    }
    modal.innerHTML = '<div class="dlg"><h2>' + h(title) + '</h2><p>Mật khẩu tạm của <b>' + h(user) + '</b> (chỉ hiện một lần, hãy gửi cho cán bộ):</p><code class="big">' + h(pass) + '</code>' +
      '<p class="muted small">Cán bộ sẽ được yêu cầu đổi mật khẩu ở lần đăng nhập đầu tiên.</p><div class="actions"><button class="btn primary" data-act="closeModal">Đã ghi lại</button></div></div>';
  }
  async function refreshBoot() { setBoot(await api('bootstrap')); }
  async function adminEdit(tab, id) {
    var def = ADM[tab], isNew = !id;
    var cur = id ? def.list().filter(function (r) { return r.id === id; })[0] : def.blank();
    for (;;) {
      var res = await formDialog(isNew ? def.add : 'Sửa: ' + (cur.fullName || cur.name), def.fields(cur, isNew), cur, def.wire);
      if (!res) return;
      cur = Object.assign({}, cur, res.values);
      try {
        res.button.disabled = true;
        var out = await api('adminSave', { table: def.table, row: cur, isNew: isNew });
        modal.innerHTML = '';
        await refreshBoot();
        await render();
        if (out.tempPassword || out.usedDefault) showPassword('Đã tạo tài khoản', cur.fullName + ' (' + cur.id + ')', out.tempPassword, out.usedDefault);
        else toast('Đã lưu.');
        return;
      } catch (e) { toast(e.message, true); }
    }
  }

  /* ---------- Đổi mật khẩu ---------- */
  function passwordHtml() {
    return (S.user.mustChange ? '<div class="banner amber">Đây là lần đăng nhập đầu tiên bằng mật khẩu tạm. Anh/chị cần đặt mật khẩu mới để tiếp tục.</div>' : '') +
      '<form class="card" id="pwForm" style="max-width:420px">' +
      '<label class="f"><span>Mật khẩu hiện tại</span><input type="password" name="oldPassword" autocomplete="current-password" required></label>' +
      '<label class="f"><span>Mật khẩu mới (ít nhất 8 ký tự)</span><input type="password" name="newPassword" autocomplete="new-password" minlength="8" required></label>' +
      '<label class="f"><span>Nhập lại mật khẩu mới</span><input type="password" name="again" autocomplete="new-password" required></label>' +
      '<button class="btn primary">Đổi mật khẩu</button></form>';
  }

  /* ---------- Xử lý thao tác ---------- */
  var ACT = {
    logout: function () { logout(); },
    toggleSide: function () { // ẩn/hiện bảng bên trái, nhớ lựa chọn cho lần sau
      if (window.matchMedia('(max-width: 860px)').matches) { var m = $('.shell'); if (m) m.classList.toggle('nav-open'); return; } // điện thoại: mở/đóng menu trượt
      var off = !sideOff();
      try { localStorage.setItem('kpi_side', off ? 'off' : 'on'); } catch (e) { /* không lưu được thì chỉ đổi trong phiên này */ }
      var sh = $('.shell');
      if (sh) sh.classList.toggle('side-off', off);
    },
    dashUnit: function (el) {
      var own = !!el.dataset.own;
      DASH = DASH.type === 'unit' && DASH.id === el.dataset.id && !!DASH.own === own ? { type: '', id: '' } : { type: 'unit', id: el.dataset.id, own: own };
      redrawDash();
    },
    dashHist: function (el) { DASH = DASH.type === 'hist' && DASH.id === el.dataset.u ? { type: '', id: '' } : { type: 'hist', id: el.dataset.u }; redrawDash(); },
    rankAll: function () { RANK_ALL = !RANK_ALL; redrawDash(); },
    dashUser: function (el) { DASH = { type: 'user', id: el.dataset.u }; redrawDash(); },
    dashBack: function () { DASH = { type: '', id: '' }; redrawDash(); },
    copyRemind: function () {
      var text = remindText(S.ov).text;
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('Đã chép nội dung nhắc nhở.'); }, function () {
        modal.innerHTML = '<div class="dlg"><h2>Nội dung nhắc nhở</h2><textarea rows="12" readonly>' + h(text) + '</textarea><div class="actions"><button class="btn primary" data-act="closeModal">Đóng</button></div></div>';
      });
    },
    fillMgr: function (el) { // người phụ trách điền nhanh: theo kết quả kỳ trước hoặc theo mức cán bộ tự chấm
      var n = 0;
      E.tasks.forEach(function (t) { var src = el.dataset.src === 'pm' ? t.pm : t.s; if (KPI_calc(src)) { t.m = src.slice(); n++; } });
      redrawTable();
      toast(el.dataset.src === 'pm' ? 'Đã lấy kết quả kỳ trước cho ' + n + ' công việc.' : 'Đã điền theo mức cán bộ tự chấm.');
    },
    redo: function (el) {
      var note = prompt('Cho ' + E.d.owner.fullName + ' đánh giá lại phiếu này. Ghi lý do hoặc nội dung cần sửa:');
      if (note === null) return;
      run(el, async function () {
        var d = await api('review', { evalId: E.d.ev.id, decision: 'redo', comment: note });
        S.ov = null; S.st = null;
        setEval(d);
        toast('Đã mở cho cán bộ đánh giá lại.');
      });
    },
    prevOpen: function () {
      var ps = E.d.myPeriods || [];
      modal.innerHTML = '<div class="dlg" style="max-width:760px"><h2>Lấy công việc từ kỳ trước</h2><label class="f"><span>Chọn kỳ</span><select id="prevSel">' +
        ps.map(function (x) { return '<option value="' + h(x.id) + '">' + h(x.name) + ' (' + x.taskCount + ' việc)</option>'; }).join('') + '</select></label>' +
        '<div id="prevList" class="muted">Đang tải…</div><div class="actions"><button class="btn" data-act="closeModal">Huỷ</button><button class="btn primary" data-act="prevApply">Chuyển sang kỳ này</button></div></div>';
      loadPrev();
    },
    prevApply: function () {
      var add = [];
      document.querySelectorAll('#prevList input[type=checkbox]').forEach(function (c) { if (c.checked && c.dataset.i) add.push(PREV[+c.dataset.i]); });
      if (!add.length) return toast('Chưa chọn công việc nào.', true);
      E.tasks = E.tasks.filter(function (t) { return t.name || t.code || KPI_calc(t.s); }).concat(add);
      modal.innerHTML = '';
      redrawTable();
      toast('Đã chuyển ' + add.length + ' công việc sang kỳ này, kèm mức tự chấm.');
    },
    closeModal: function () { modal.innerHTML = ''; },
    print: function () { window.print(); },
    open: function (el) { var pre = S.pp2 ? ['#/pp2', '#/pp2phieu/'] : ['#/tudanhgia', '#/phieu/']; location.hash = el.dataset.u === S.user.id && S.user.selfEval ? pre[0] : pre[1] + encodeURIComponent(el.dataset.u); },
    tab: function (el) { location.hash = '#/quantri/' + el.dataset.t; },
    excel: function (el) { run(el, exportExcel); },

    taskAdd: function () { E.tasks.push(blankTask()); redrawTable(true); },
    mgrAdd: function () { var t = blankMgrTask(); E.tasks.push(t); E.sel[t.id] = true; E.showMgr = true; redrawTable(true); },
    editRow: function (el) { // mở một việc đã chấm để sửa lại kết quả
      var t = E.tasks[+el.dataset.t];
      E.orig[t.id] = JSON.parse(JSON.stringify(t));
      E.editing[t.id] = true;
      if (E.canMgr) E.sel[t.id] = true;
      redrawTable();
    },
    editCancel: function (el) { // bỏ các thay đổi đang sửa dở của việc đó
      var i = +el.dataset.t, t = E.tasks[i];
      if (E.orig[t.id]) E.tasks[i] = E.orig[t.id];
      delete E.editing[t.id]; delete E.orig[t.id];
      if (E.canMgr) E.sel[t.id] = false;
      redrawTable();
    },
    scoreOne: function (el) { doScore([+el.dataset.t], 'score', el); },
    scoreSel: function (el) { doScore(selectedRows(), 'score', el); },
    noteSel: function (el) { doScore(selectedRows(), 'note', el); },
    taskDel: function (el) {
      var t = E.tasks[+el.dataset.t];
      if ((t.name || t.code || KPI_calc(t.s)) && !confirm('Xoá công việc số ' + (+el.dataset.t + 1) + '?')) return;
      E.tasks.splice(+el.dataset.t, 1);
      redrawTable();
    },
    pasteOpen: function () {
      modal.innerHTML = '<div class="dlg" style="max-width:720px"><h2>Dán nhiều dòng từ Excel</h2>' +
        '<p class="small">Trong tệp Excel mẫu, bôi chọn các dòng công việc từ cột <b>Tên công việc</b> đến cột <b>E</b> (có thể chọn cả cột TT), bấm Ctrl+C rồi dán vào ô dưới đây. Thứ tự cột: Tên công việc, Sản phẩm, Số lượng, Tháng thực hiện, A, B, C, D, E.</p>' +
        '<textarea id="pasteBox" rows="10" placeholder="Dán vào đây (Ctrl+V)"></textarea>' +
        '<div class="actions"><button class="btn" data-act="closeModal">Huỷ</button><button class="btn primary" data-act="pasteApply">Thêm vào phiếu</button></div></div>';
      $('#pasteBox').focus();
    },
    pasteApply: function () {
      var add = tasksFromPaste($('#pasteBox').value);
      if (!add.length) return toast('Không nhận ra dòng công việc nào trong nội dung đã dán.', true);
      E.tasks = E.tasks.filter(function (t) { return t.name || t.code || KPI_calc(t.s); }).concat(add);
      modal.innerHTML = '';
      redrawTable();
      var miss = add.filter(function (t) { return !KPI_calc(t.s); }).length;
      toast('Đã thêm ' + add.length + ' công việc.' + (miss ? ' Còn ' + miss + ' dòng chưa đủ mức A–E, cần chọn bổ sung.' : ''));
    },
    excelEval: function (el) { run(el, exportEvalExcel); },
    saveSelf: function (el) {
      var submit = !!el.dataset.submit;
      var tasks = E.tasks.filter(function (t) { return t.name.trim() || t.code || KPI_calc(t.s); });
      if (submit) {
        if (!tasks.length) return toast('Phiếu chưa có công việc nào.', true);
        for (var i = 0; i < E.tasks.length; i++) {
          var t = E.tasks[i];
          if (tasks.indexOf(t) < 0 || (t.locked && !E.editing[t.id])) continue; // việc đã được chấm (kể cả việc người phụ trách thêm) không cần kiểm tra lại
          if (!t.name.trim()) return toast('Công việc số ' + (i + 1) + ' chưa ghi tên.', true);
          if (!cK(t, 's')) return toast('Công việc số ' + (i + 1) + ' chưa chọn đủ 5 tiêu chí A–E.', true);
          if (t.code && (t.s || []).some(function (v) { return v; }) && !KPI_calc(t.s)) return toast('Công việc số ' + (i + 1) + ': muốn điều chỉnh theo A–E thì chọn đủ 5 mức, không thì để trống cả 5.', true);
        }
        if (!E.d.perms.selfScore && !confirm('Nộp phiếu gồm ' + tasks.length + ' công việc, tổng ' + fmt(sumPoints('s')) + ' điểm tự chấm? Sau khi nộp anh/chị không sửa được, trừ khi được yêu cầu sửa.')) return;
      }
      run(el, async function () {
        var d = await api('saveSelf', { periodId: S.periodId, tasks: tasks, comment: $('#selfComment').value, submit: submit });
        S.ov = null; S.st = null;
        setEval(d);
        toast(!submit ? 'Đã lưu. Công việc đã hiện ở Lịch tải theo ngày; muốn người khác chấm thì bấm “Chuyển để chấm điểm” ở từng việc.' : d.perms.selfScore ? 'Đã lưu và chấm điểm.' : 'Đã nộp phiếu.');
      });
    },
    decide: function (el) {
      var ret = el.dataset.d === 'return', comment = $('#mgrComment').value.trim();
      if (ret && !comment) return toast('Vui lòng ghi nội dung yêu cầu sửa vào ô nhận xét.', true);
      if (!ret) {
        for (var i = 0; i < E.tasks.length; i++) if (!cK(E.tasks[i], 'm')) return toast('Công việc số ' + (i + 1) + ' chưa chấm đủ 5 tiêu chí A–E.', true);
        var total = sumPoints('m'), rating = ratingOf(total);
        if (!confirm('Công nhận kết quả ' + fmt(total) + ' điểm' + (rating ? ' – ' + rating : '') + ' cho ' + E.d.owner.fullName + '?')) return;
      }
      run(el, async function () {
        var d = await api('review', { evalId: E.d.ev.id, tasks: E.tasks.map(function (t) { return { id: t.id, m: t.m }; }), comment: comment, decision: el.dataset.d });
        S.ov = null; S.st = null;
        setEval(d);
        toast(ret ? 'Đã gửi yêu cầu sửa.' : 'Đã công nhận kết quả.');
      });
    },
    reopen: function (el) {
      var note = prompt('Lý do mở lại phiếu để đánh giá lại:');
      if (note === null) return;
      run(el, async function () {
        var d = await api('reopen', { evalId: E.d.ev.id, note: note });
        S.ov = null; S.st = null;
        setEval(d);
        toast('Đã mở lại phiếu.');
      });
    },

    importOpen: function (el) {
      var im = IMPORT[el.dataset.t];
      modal.innerHTML = '<div class="dlg" style="max-width:760px"><h2>' + im.title + '</h2><p class="small">Trong Excel, bôi chọn các dòng theo đúng thứ tự cột: <b>' + im.cols + '</b>. Bấm Ctrl+C rồi dán vào ô dưới đây.</p>' +
        '<p class="muted small">' + im.note + '</p><textarea id="importBox" rows="10" placeholder="Dán vào đây (Ctrl+V)"></textarea>' +
        '<div class="actions"><button class="btn" data-act="closeModal">Huỷ</button><button class="btn primary" data-act="importApply" data-t="' + el.dataset.t + '">Nhập danh sách</button></div></div>';
      $('#importBox').focus();
    },
    importApply: function (el) {
      var tab = el.dataset.t, rows = rowsFromPaste(tab, $('#importBox').value);
      if (!rows.length) return toast('Không nhận ra dòng nào trong nội dung đã dán.', true);
      run(el, async function () {
        var res = (await api('adminImport', { table: ADM[tab].table, rows: rows })).results;
        await refreshBoot();
        await render();
        var ok = res.filter(function (r) { return r.ok; });
        modal.innerHTML = '<div class="dlg" style="max-width:760px"><h2>Kết quả nhập: ' + ok.length + ' / ' + res.length + ' dòng</h2>' +
          (tab === 'users' && ok.length ? '<p class="small">Mật khẩu tạm chỉ hiện <b>một lần</b>. Bấm “Chép danh sách” rồi dán vào Excel để gửi cho từng người; mỗi người phải đổi mật khẩu khi đăng nhập lần đầu.</p>' : '') +
          '<div class="tbl-wrap" style="max-height:50vh;overflow:auto"><table class="tbl"><thead><tr><th>' + (tab === 'users' ? 'CCCD' : 'Mã') + '</th><th>Tên</th>' + (tab === 'users' ? '<th>Mật khẩu tạm</th>' : '') + '<th>Kết quả</th></tr></thead><tbody>' +
          res.map(function (r) { return '<tr><td>' + h(r.id) + '</td><td>' + h(r.name) + '</td>' + (tab === 'users' ? '<td>' + (r.usedDefault ? 'Mật khẩu mặc định' : '<code>' + h(r.tempPassword || '') + '</code>') + '</td>' : '') + '<td>' + (r.ok && !r.error ? '<span class="badge b-green">Đã thêm</span>' : '<span class="badge ' + (r.ok ? 'b-amber' : 'b-red') + '">' + h(r.error) + '</span>') + '</td></tr>'; }).join('') +
          '</tbody></table></div><div class="actions">' + (tab === 'users' && ok.length ? '<button class="btn" data-act="copyImport">Chép danh sách</button>' : '') + '<button class="btn primary" data-act="closeModal">Đóng</button></div></div>';
        ACT.copyImport.text = ok.map(function (r) { return r.id + '\t' + r.name + '\t' + (r.usedDefault ? 'Mật khẩu mặc định' : r.tempPassword); }).join('\n');
      });
    },
    copyImport: function () {
      var text = ACT.copyImport.text || '';
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('Đã chép. Dán vào Excel để lưu.'); }, function () { toast('Không chép tự động được, hãy bôi chọn bảng và chép tay.', true); });
    },
    admAdd: function (el) { adminEdit(el.dataset.t, ''); },
    admEdit: function (el) { adminEdit(el.dataset.t, el.dataset.id); },
    admDel: function (el) {
      if (!confirm('Xoá bản ghi này? Thao tác không hoàn lại được.')) return;
      run(el, async function () {
        await api('adminDelete', { table: ADM[el.dataset.t].table, id: el.dataset.id });
        await refreshBoot();
        await render();
        toast('Đã xoá.');
      });
    },
    admReset: function (el) {
      var u = ADMIN.users.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (!confirm('Cấp lại mật khẩu tạm cho ' + u.fullName + '?')) return;
      run(el, async function () {
        var r = await api('adminResetPassword', { userId: u.id });
        showPassword('Đã cấp lại mật khẩu', u.fullName + ' (' + u.id + ')', r.tempPassword, r.usedDefault);
      });
    },
    saveConfig: function (el) {
      var ratings = [];
      document.querySelectorAll('[data-rating]').forEach(function (tr) {
        var ins = tr.querySelectorAll('input');
        if (ins[0].value.trim()) ratings.push({ name: ins[0].value.trim(), min: Number(ins[1].value) || 0 });
      });
      run(el, async function () {
        var rl = {};
        document.querySelectorAll('[data-rule]').forEach(function (x) { rl[x.dataset.rule] = x.value; });
        S.config = await api('adminSaveConfig', { config: { orgName: $('#cfgOrg').value, scoreCode: $('#cfgScoreCode').value, dayClock: { ke: $('#cfgKe').value, cham: $('#cfgCham').value }, ratings: ratings, rule: rl } });
        await render();
        toast('Đã lưu cấu hình.');
      });
    }
  };

  /* =====================================================================
   * BỔ SUNG: tiến độ – vượt mức – điểm thưởng, minh chứng trên Drive, phản hồi,
   * kho công việc mẫu, xếp loại (tham mưu tổng hợp, biểu quyết)
   * ===================================================================== */
  var RATE_SHORT = { xs: 'Xuất sắc', tot: 'Tốt', ht: 'Hoàn thành', kht: 'Không hoàn thành' };
  var RATE_BADGE = { xs: 'b-green', tot: 'b-blue', ht: 'b-gray', kht: 'b-amber' };
  function fsize(n) { n = Number(n) || 0; return n >= 1048576 ? fmt(n / 1048576) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function evName(x) { return x.id + '_' + x.name; }
  function evLinks(t) {
    return (t.ev || []).map(function (x) { return '<a href="#" class="evl" data-act="evView" data-id="' + h(x.id) + '" title="Mở minh chứng">📎 ' + h(evName(x)) + '</a>'; }).join('');
  }
  /** Phần bổ sung dưới tên công việc: hạn, ngày hoàn thành, tiến độ, điểm thưởng, minh chứng, kết quả xác nhận, phản hồi. */
  function extraHtml(t, ti, edit) {
    var d = E.d, out = t.code ? catInfoHtml(t, ti) : '', maxB = (d.rule || {}).maxBonus || 5, mine = d.owner.id === S.user.id;
    if (edit) {
      out += '<div class="tx no-print"><label>Hạn hoàn thành<input type="date" data-fld="deadline" data-t="' + ti + '" value="' + h(t.deadline || '') + '"></label>' +
        '<label>Ngày hoàn thành<input type="date" data-fld="doneDate" data-t="' + ti + '" value="' + h(t.doneDate || '') + '"></label>' +
        '<label>Tiến độ (%)<input type="number" min="0" max="100" step="1" data-fld="progress" data-t="' + ti + '" value="' + h(t.progress == null ? '' : t.progress) + '" placeholder="100"></label>' +
        ((d.rule || {}).useBonus ? '<label>Điểm thưởng đề xuất (%)<input type="number" min="0" max="' + maxB + '" step="0.5" data-fld="bonus" data-t="' + ti + '" value="' + h(t.bonus || '') + '" placeholder="0"></label>' : '') +
        (d.canUpload ? '<button type="button" class="btn sm" data-act="evOpen" data-t="' + ti + '">📎 Minh chứng (' + (t.ev || []).length + '/' + KPI_MAX_EVIDENCE + ')</button>' : '') + '</div>';
    }
    var chips = '';
    if (!edit) {
      if (t.deadline) chips += '<span class="badge b-gray">Hạn ' + h(fdate(t.deadline)) + '</span>';
      if (t.doneDate) chips += '<span class="badge b-gray">Xong ' + h(fdate(t.doneDate)) + '</span>';
      if (t.progress != null && t.progress !== '') chips += '<span class="badge b-gray">Tiến độ ' + h(t.progress) + '%</span>';
      if (Number(t.bonus)) chips += '<span class="badge b-gray">Đề xuất thưởng ' + fmt(t.bonus) + '%</span>';
    }
    if (t.locked && cK(t, 'm')) {
      if (t.mProgress != null && Number(t.mProgress) < 100) chips += '<span class="badge b-amber">Xác nhận hoàn thành ' + h(t.mProgress) + '%</span>';
      if (!(d.rule || {}).useRating) { /* thí điểm: không xét vượt mức */ } else if (t.ot && t.oq) chips += '<span class="badge b-green">★ Vượt mức</span>';
      else if (t.ot) chips += '<span class="badge b-blue">Vượt tiến độ</span>';
      else if (t.oq) chips += '<span class="badge b-blue">Vượt chất lượng</span>';
      if (Number(t.mBonus)) chips += '<span class="badge b-green">Thưởng +' + fmt(t.mBonus) + '%</span>';
    }
    if (chips) out += '<div class="tags">' + chips + '</div>';
    if ((t.ev || []).length) out += '<div class="evs">' + evLinks(t) + '</div>';
    if (t.fb) out += '<div class="mnote fb"><b>Phản hồi của cán bộ' + (t.fbDone ? ' (đã được xem xét)' : ' (chờ người phụ trách xem xét)') + ':</b> ' + h(t.fb) + '</div>';
    if (mine && t.locked && t.mBy && t.mBy !== S.user.id && d.period.phase !== 'khoa') out += '<div class="no-print" style="margin-top:6px"><button type="button" class="btn sm" data-act="fbOpen" data-t="' + ti + '">' + (t.fb ? 'Sửa phản hồi' : 'Phản hồi không tán thành') + '</button></div>';
    return out;
  }
  /* ======================= DASHBOARD LÃNH ĐẠO (viết thêm, chỉ đọc dữ liệu) =======================
   * Ba trang: Toàn cơ quan (ldtong), Khối lượng theo cán bộ (ldcanbo), Hồ sơ cán bộ (ldhoso).
   * Số liệu lấy từ phiếu, công việc, kết quả chấm đang có; không ghi gì vào bảng tính. */
  var LD = { d: null, key: '', unit: '', time: 'ky', st: '', prof: null, profKey: '', cmp: [], cmpQ: '' };
  var LD_ST = { qua: ['Quá tải', 'ld-red'], can: ['Cân bằng', 'ld-green'], it: ['Ít việc', 'ld-blue'] };
  var LD_IC = {
    chart: '<svg viewBox="0 0 24 24"><path d="M4 20V10h3v10H4zm6 0V4h3v16h-3zm6 0v-7h3v7h-3z"/></svg>',
    bank: '<svg viewBox="0 0 24 24"><path d="M12 2 2 7v2h20V7L12 2zM4 11h3v7H4v-7zm6.5 0h3v7h-3v-7zM17 11h3v7h-3v-7zM2 20h20v2H2v-2z"/></svg>',
    people: '<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5zM5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm14 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/></svg>',
    doc: '<svg viewBox="0 0 24 24"><path d="M6 2h8l5 5v15H6V2zm8 1.5V8h4.5L14 3.5zM8 12h8v1.6H8V12zm0 3.5h8v1.6H8v-1.6zM8 8.5h4v1.6H8V8.5z"/></svg>',
    target: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 10 10h-2.2A7.8 7.8 0 1 1 12 4.2V2zm0 5a5 5 0 1 0 5 5h-2.2A2.8 2.8 0 1 1 12 9.2V7zm9.5-4.5-2 .3-.3 2-5 5a2 2 0 1 0 1.4 1.4l5-5 2-.3.3-2-1.4-1.4z"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><path d="M7 2v2H4v18h16V4h-3V2h-2v2H9V2H7zM6 9h12v11H6V9zm2 2v2h2v-2H8zm3 0v2h2v-2h-2zm3 0v2h2v-2h-2zm-6 3v2h2v-2H8zm3 0v2h2v-2h-2z"/></svg>',
    bell: '<svg viewBox="0 0 24 24"><path d="M12 22a2.5 2.5 0 0 0 2.4-2H9.6A2.5 2.5 0 0 0 12 22zm7-5v-6a7 7 0 0 0-5.5-6.8V3a1.5 1.5 0 0 0-3 0v1.2A7 7 0 0 0 5 11v6l-2 2v1h18v-1l-2-2z"/></svg>',
    bulb: '<svg viewBox="0 0 24 24"><path d="M9 21h6v-1.5H9V21zm3-19a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>',
    layers: '<svg viewBox="0 0 24 24"><path d="m12 2 10 5-10 5L2 7l10-5zm-7.8 9L12 14.9 19.8 11 22 12.1 12 17 2 12.1 4.2 11zm0 5L12 19.9l7.8-3.9L22 17.1 12 22 2 17.1 4.2 16z"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M5 3h14v18H5V3zm3 5 1.2 1.2L11.5 7l.9.9-3.2 3.2L7.1 8.9 8 8zm5 .5h4V10h-4V8.5zM8 14l1.2 1.2 2.3-2.2.9.9-3.2 3.2-2.1-2.2.9-.9zm5 .5h4V16h-4v-1.5z"/></svg>',
    warn: '<svg viewBox="0 0 24 24"><path d="M12 2 1 21h22L12 2zm-1 7h2v6h-2V9zm0 8h2v2h-2v-2z"/></svg>',
    cup: '<svg viewBox="0 0 24 24"><path d="M7 3h10v2h3v3a4 4 0 0 1-3.6 4A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 7.600 12 4 4 0 0 1 4 8V5h3V3zM6 7v1a2 2 0 0 0 1 1.700V7H6zm11 0v2.700A2 2 0 0 0 18 8V7h-1z"/></svg>',
    pie: '<svg viewBox="0 0 24 24"><path d="M11 2.100A10 10 0 1 0 21.9 13H11V2.100zM13 2v9h9A9 9 0 0 0 13 2z"/></svg>',
    search: '<svg viewBox="0 0 24 24"><path d="M10 3a7 7 0 1 0 4.300 12.500l5 5 1.400-1.400-5-5A7 7 0 0 0 10 3zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10z"/></svg>'
  };
  function ldIc(k) { return '<i class="ld-ic">' + LD_IC[k] + '</i>'; }
  function ldN(v, d) { return Number(v || 0).toLocaleString('vi-VN', { maximumFractionDigits: d == null ? 2 : d }); }
  function ldKpi(o) { return o && o.G > 0 ? (o.GH + o.GHQ + o.GHT) / o.G / 3 : null; }
  function ldPc(v) { return v == null ? '–' : (v * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%'; }
  function ldSum(list) { var s = { G: 0, GH: 0, GHQ: 0, GHT: 0, P: 0, n: 0, done: 0 }; list.forEach(function (o) { if (o) Object.keys(s).forEach(function (k) { s[k] += o[k] || 0; }); }); return s; }
  async function ldData(force) {
    var pid = S.periodId;
    if (!force && LD.d && LD.key === pid) return LD.d;
    var old = force ? null : kept('ld:' + pid);
    var fresh = api('leaderBoard', { periodId: pid }).then(function (d) {
      keep('ld:' + pid, d);
      var changed = old && JSON.stringify(old) !== JSON.stringify(d);
      if (S.periodId === pid) { LD.d = d; LD.key = pid; if (changed && /^#\/ld(tong|canbo)/.test(location.hash)) render(); }
      return d;
    });
    if (old) { LD.d = old; LD.key = pid; fresh.catch(function () { /* giữ bản đang hiện */ }); return old; }
    return fresh;
  }
  /** Phòng/ban của một đơn vị: đơn vị cấp ngay dưới cơ quan (đơn vị gốc); cán bộ thuộc thẳng cơ quan thì tính cho cơ quan. */
  function ldDept(unitId) {
    var by = {}; S.units.forEach(function (u) { by[u.id] = u; });
    var id = unitId, guard = 0;
    while (guard++ < 20) { var u = by[id]; if (!u) break; var up = by[u.parentId]; if (!up || !by[up.parentId]) break; id = up.id; }
    return id;
  }
  function ldWeek(today) {
    var t = new Date(today + 'T00:00:00Z'), wd = (t.getUTCDay() + 6) % 7, a = new Date(t - wd * 864e5), b = new Date(+a + 6 * 864e5);
    return [a.toISOString().slice(0, 10), b.toISOString().slice(0, 10)];
  }
  function ldInTime(t, d) {
    if (LD.time === 'ky') return true;
    var ds = [t.wd, t.dl, t.dn].filter(Boolean);
    if (!ds.length) return false;
    if (LD.time === 'nay') return ds.indexOf(d.today) >= 0;
    var w = ldWeek(d.today);
    return ds.some(function (x) { return x >= w[0] && x <= w[1]; });
  }
  /** Định mức giờ chuẩn: 8 giờ/ngày, 1.904 giờ/năm (158,67 giờ/tháng một người). Bản dữ liệu cũ còn lưu ở trình duyệt chưa có định mức thì dùng số mặc định. */
  function ldLoad(d) {
    var L = d.load || {}, ok = L.quota > 0;
    return { year: L.year || 1904, day: L.day || 8, over: ok ? L.over : 1.1, under: ok ? L.under : 0.5, quota: ok ? L.quota : 1904 / 12 };
  }
  /** Định mức giờ của một người trong khoảng thời gian đang xem: cả kỳ, một tuần (5 ngày) hoặc một ngày. */
  function ldQuota(d, useTime) { var L = ldLoad(d); return useTime && LD.time === 'tuan' ? L.day * 5 : useTime && LD.time === 'nay' ? L.day : L.quota; }
  /** Xếp loại khối lượng theo tổng giờ chuẩn so với định mức giờ: từ 110% là quá tải (cho phép vượt dưới 10%), từ 50% đến dưới 110% là cân bằng, dưới 50% là ít việc. */
  function ldClass(hours, quota, load) { var r = quota > 0 ? hours / quota : 0; return r >= load.over - 1e-9 ? 'qua' : r >= load.under - 1e-9 ? 'can' : 'it'; }
  function ldPct(v) { return (v * 100).toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + '%'; }
  function ldChip(k, extra) { return '<span class="ld-chip ' + LD_ST[k][1] + '">' + LD_ST[k][0] + (extra || '') + '</span>'; }
  /** Gom số liệu: theo người (chỉ người có kê khai công việc) và theo phòng/ban. */
  function ldModel(d, useTime) {
    var staff = d.people.filter(function (p) { return p.user.selfEval; }), by = {};
    var L = ldLoad(d), quota = ldQuota(d, useTime);
    staff.forEach(function (p) { by[p.user.id] = { p: p, n: 0, g: 0, hrs: 0, sh: 0, open: 0, today: 0, tasks: [] }; });
    d.tasks.forEach(function (t) {
      var r = by[t.u];
      if (!r || (useTime && !ldInTime(t, d))) return;
      r.n++; r.g += t.g || 0; r.hrs += t.hrs || 0; r.sh += t.sh || 0; r.tasks.push(t);
      if (!t.lk) r.open++;
      if (!t.lk && (t.wd === d.today || t.dl === d.today)) r.today++;
    });
    var rows = staff.map(function (p) { return by[p.user.id]; }), depts = {}, order = [];
    rows.forEach(function (r) {
      r.quota = quota; r.pct = quota > 0 ? r.sh / quota : 0; r.st = ldClass(r.sh, quota, L);
      var id = ldDept(r.p.user.unitId), x = depts[id];
      if (!x) { x = depts[id] = { id: id, name: unitName(id) || 'Chưa xếp đơn vị', n: 0, g: 0, sh: 0, people: 0, wait: 0, open: 0, rows: [] }; order.push(x); }
      x.n += r.n; x.g += r.g; x.sh += r.sh; x.people++; x.open += r.open; x.rows.push(r);
      if (r.p.status === 'cho_duyet') x.wait++;
    });
    var totalN = rows.reduce(function (s, r) { return s + r.n; }, 0), totalH = rows.reduce(function (s, r) { return s + r.sh; }, 0), avg = rows.length ? totalN / rows.length : 0;
    // Đơn vị: định mức giờ = số cán bộ × định mức một người; xếp loại theo tổng giờ của đơn vị so với định mức đó
    order.forEach(function (x) { x.per = x.people ? x.n / x.people : 0; x.perH = x.people ? x.sh / x.people : 0; x.quota = x.people * quota; x.pct = x.quota > 0 ? x.sh / x.quota : 0; x.st = ldClass(x.sh, x.quota, L); });
    return { rows: rows, depts: order, avg: avg, avgH: rows.length ? totalH / rows.length : 0, totalN: totalN, totalH: totalH, quota: quota, load: L };
  }
  /** Biểu đồ cột đôi: mỗi mục (cán bộ, đơn vị hoặc tháng) có cột TỔNG GIỜ (trục trái) và cột TỔNG SỐ VIỆC (trục phải);
   *  đường nối đỉnh các cột giờ, đường nối đỉnh các cột việc; đường thẳng bình quân giờ và bình quân việc; đường định mức giờ khi các mục cùng định mức. */
  function ldCols(items, o) {
    o = o || {};
    if (!items.length) return '<div class="muted">Chưa có dữ liệu.</div>';
    var n = items.length, slot = n > 14 ? 58 : n > 8 ? 70 : 92, L = 54, R = 50, T = 30, B = n > 8 ? 92 : 58, W = Math.max(o.minW || 620, L + R + n * slot), H = 330, pw = W - L - R, ph = H - T - B;
    slot = pw / n;
    var nice = function (v) { var st = v <= 5 ? 1 : v <= 10 ? 2 : v <= 25 ? 5 : v <= 50 ? 10 : v <= 100 ? 20 : v <= 250 ? 50 : v <= 500 ? 100 : v <= 1000 ? 200 : v <= 2500 ? 500 : 1000; return { st: st, top: Math.max(st, Math.ceil(v * 1.08 / st) * st) }; };
    var sameQ = o.quota > 0, hMax = Math.max.apply(null, items.map(function (x) { return x.sh; }).concat([sameQ ? o.quota * o.over : 0, o.avgH || 0, 1])), nMax = Math.max.apply(null, items.map(function (x) { return x.n; }).concat([o.avgN || 0, 1]));
    var ah = nice(hMax), an = nice(nMax), yh = function (v) { return T + ph - v / ah.top * ph; }, yn = function (v) { return T + ph - v / an.top * ph; }, bw = Math.min(26, slot * 0.3), g = '', cols = '', lh = '', ln = '', dots = '', rot = n > 8;
    for (var i = 0; i <= 4; i++) { var yy = T + ph - i / 4 * ph; g += '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/><text class="axh" x="' + (L - 7) + '" y="' + (yy + 4) + '" text-anchor="end">' + ldN(ah.top * i / 4, 0) + '</text><text class="axn" x="' + (W - R + 7) + '" y="' + (yy + 4) + '">' + ldN(an.top * i / 4, 1) + '</text>'; }
    items.forEach(function (x, k) {
      var cx = L + slot * (k + 0.5), x1 = cx - bw - 2, x2 = cx + 2, h1 = yh(x.sh), h2 = yn(x.n), nm = h(x.short || x.name);
      cols += '<g class="cg' + (x.act ? ' click' : '') + (x.cur ? ' cur' : '') + '"' + (x.act ? ' data-act="' + x.act + '" data-u="' + h(x.u) + '"' : '') + '><title>' + h(x.name) + ': ' + ldN(x.sh, 1) + ' giờ' + (x.quota > 0 ? ' (' + ldPct(x.sh / x.quota) + ' định mức ' + ldN(x.quota, 1) + ' giờ – ' + LD_ST[x.st][0] + ')' : '') + ', ' + x.n + ' việc</title>' +
        '<rect class="hit" x="' + (cx - slot / 2) + '" y="' + T + '" width="' + slot + '" height="' + (ph + B) + '"/>' +
        '<rect class="bh ' + LD_ST[x.st][1] + '" x="' + x1 + '" y="' + h1 + '" width="' + bw + '" height="' + Math.max(T + ph - h1, 0) + '" rx="3"/><rect class="bn" x="' + x2 + '" y="' + h2 + '" width="' + bw + '" height="' + Math.max(T + ph - h2, 0) + '" rx="3"/>' +
        '<text class="vh" x="' + (x1 + bw / 2) + '" y="' + (h1 - 5) + '" text-anchor="middle">' + ldN(x.sh, x.sh < 100 ? 1 : 0) + '</text><text class="vn" x="' + (x2 + bw / 2) + '" y="' + (h2 - 5) + '" text-anchor="middle">' + x.n + '</text>' +
        (rot ? '<text class="xl" transform="translate(' + (cx + 4) + ' ' + (T + ph + 14) + ') rotate(-40)" text-anchor="end">' + nm + '</text>' : '<text class="xl" x="' + cx + '" y="' + (T + ph + 18) + '" text-anchor="middle">' + nm + '</text>') + '</g>';
      lh += (k ? ' L' : 'M') + (x1 + bw / 2) + ' ' + h1; ln += (k ? ' L' : 'M') + (x2 + bw / 2) + ' ' + h2;
      dots += '<circle class="dh" cx="' + (x1 + bw / 2) + '" cy="' + h1 + '" r="3.2"/><circle class="dn" cx="' + (x2 + bw / 2) + '" cy="' + h2 + '" r="3.2"/>';
    });
    var hl = function (cls, y, txt, right) { return '<line class="' + cls + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/><text class="' + cls + 't" x="' + (right ? W - R - 4 : L + 4) + '" y="' + (y - 4) + '"' + (right ? ' text-anchor="end"' : '') + '>' + txt + '</text>'; }, lines = '';
    if (sameQ) lines += hl('lq', yh(o.quota * o.over), 'Ngưỡng quá tải ' + ldN(o.quota * o.over, 1) + ' giờ (110% định mức)') + hl('lu', yh(o.quota * o.under), 'Ngưỡng ít việc ' + ldN(o.quota * o.under, 1) + ' giờ (50%)');
    if (o.avgH != null) lines += hl('lah', yh(o.avgH), 'Bình quân giờ: ' + ldN(o.avgH, 1) + ' giờ/' + (o.per || 'người'));
    if (o.avgN != null) lines += hl('lan', yn(o.avgN), 'Bình quân việc: ' + ldN(o.avgN, 1) + ' việc/' + (o.per || 'người'), true);
    var leg = '<div class="ld-cols-leg"><span><i class="k-bh ld-red"></i><i class="k-bh ld-green"></i><i class="k-bh ld-blue"></i>Cột tổng giờ chuẩn (đỏ: quá tải, xanh lá: cân bằng, xanh dương: ít việc)</span><span><i class="k-bn"></i>Cột tổng số việc</span><span><i class="k-lh"></i>Đường nối đỉnh cột giờ</span><span><i class="k-ln"></i>Đường nối đỉnh cột việc</span>' +
      (o.avgH != null ? '<span><i class="k-ah"></i>Bình quân giờ</span><span><i class="k-an"></i>Bình quân việc</span>' : '') + (sameQ ? '<span><i class="k-lq"></i>Ngưỡng quá tải / ít việc</span>' : '') + '</div>';
    return '<div class="ld-cols"><div class="sc"><svg viewBox="0 0 ' + W + ' ' + H + '" style="min-width:' + Math.min(W, o.scrollW || W) + 'px;max-width:' + Math.round(W * 1.45) + 'px" role="img" aria-label="' + h(o.label || 'Tổng giờ và tổng số việc') + '">' +
      '<text class="ayt axh" x="' + L + '" y="14" text-anchor="end">Giờ</text><text class="ayt axn" x="' + (W - R) + '" y="14">Việc</text>' + g + cols + lines + (n > 1 ? '<path class="ph" d="' + lh + '"/><path class="pn" d="' + ln + '"/>' : '') + dots + '</svg></div>' + leg + '</div>';
  }
  function ldShort(name) { var w = String(name || '').trim().split(/\s+/); return w.length > 2 ? w.slice(-2).join(' ') : w.join(' '); }
  function ldHead(no, title, sub) {
    return '<div class="ld-head"><div class="ld-logo">' + (no ? '<b>' + no + '</b>' : LD_IC.chart) + '</div><div class="ld-tt"><h2>' + title + '</h2><div class="ld-line"></div></div></div><div class="ld-sub">' + sub + '</div>';
  }
  function ldCard(ic, label, value, cls, tail, go) {
    return '<button type="button" class="ld-kpi ' + (cls || '') + '" data-act="ldGo" data-go="' + (go || '') + '">' + ldIc(ic) + '<div><span>' + label + '</span><b>' + value + '</b></div>' + (tail || '') + '</button>';
  }
  function ldPanel(ic, title, body, cls, tail) { return '<section class="ld-panel ' + (cls || '') + '"><header>' + ldIc(ic) + '<h3>' + title + '</h3>' + (tail || '') + '</header><div class="ld-body">' + body + '</div></section>'; }
  function ldNames(list) { return list.length <= 1 ? list.join('') : list.slice(0, -1).join(', ') + ' và ' + list[list.length - 1]; }

  /* ---- Trang 1: Toàn cơ quan ---- */
  function ldOrgHtml(d) {
    var m = ldModel(d, false), wait = d.people.filter(function (p) { return p.status === 'cho_duyet'; }).length;
    var kpi = ldKpi(ldSum(d.people.map(function (p) { return p.p2; }))), prev = d.prev ? ldKpi(d.prev.p2) : null, delta = kpi != null && prev != null ? (kpi - prev) * 100 : null;
    var max = Math.max.apply(null, m.depts.map(function (x) { return x.pct * 100; }).concat([110])), step = max <= 150 ? 25 : max <= 300 ? 50 : 100, top = Math.ceil(max / step) * step, ticks = [];
    for (var v = 0; v <= top; v += step) ticks.push(v);
    var sorted = m.depts.slice().sort(function (a, b) { return b.pct - a.pct || b.sh - a.sh; });
    var bars = !m.depts.length ? '<div class="muted">Chưa có dữ liệu.</div>' : '<div class="ld-unit">Đơn vị: % tổng giờ chuẩn so với định mức giờ của đơn vị</div><div class="ld-hbars">' + sorted.map(function (x) {
      return '<button class="ld-hbar" data-act="ldUnit" data-u="' + h(x.id) + '" title="' + h(x.name) + ': ' + ldN(x.sh, 1) + ' giờ / định mức ' + ldN(x.quota, 1) + ' giờ (' + x.people + ' cán bộ), ' + x.n + ' việc. Bấm để xem từng cán bộ."><span class="nm">' + h(x.name) + '<small>' + ldN(x.sh, 0) + '/' + ldN(x.quota, 0) + ' giờ · ' + x.n + ' việc</small></span><span class="tr"><i class="' + LD_ST[x.st][1] + '" style="width:' + Math.max(x.pct * 100 / top * 100, x.sh ? 8 : 0) + '%"><em>' + ldPct(x.pct) + '</em></i></span></button>';
    }).join('') + '<div class="ld-axis"><span class="nm"></span><span class="tr">' + ticks.map(function (t) { return '<small style="left:' + (t / top * 100) + '%">' + t + '%</small>'; }).join('') + '</span></div></div>' +
      '<p class="muted small" style="margin:14px 0 0">Định mức giờ của đơn vị = số cán bộ × ' + ldN(m.quota, 2) + ' giờ (8 giờ/ngày, ' + ldN(m.load.year, 0) + ' giờ chuẩn/năm). Từ 110% là quá tải, từ 50% đến dưới 110% là cân bằng, dưới 50% là ít việc. Bấm vào một đơn vị để xem từng cán bộ.</p>';
    var orgCols = ldCols(sorted.map(function (x) { return { name: x.name, short: x.name.replace(/^Ban\s+/i, '').split(/[,–-]/)[0].trim(), sh: x.sh, n: x.n, st: x.st, quota: x.quota, act: 'ldUnit', u: x.id }; }), { avgH: m.depts.length ? m.totalH / m.depts.length : 0, avgN: m.depts.length ? m.totalN / m.depts.length : 0, per: 'đơn vị', label: 'Tổng giờ và tổng số việc theo phòng/ban' }) +
      '<p class="muted small" style="margin:8px 0 0">Toàn phạm vi: <b>' + ldN(m.totalH, 1) + ' giờ chuẩn</b> / định mức ' + ldN(m.rows.length * m.quota, 1) + ' giờ của ' + m.rows.length + ' cán bộ (' + ldPct(m.rows.length ? m.totalH / (m.rows.length * m.quota) : 0) + '), <b>' + m.totalN + ' việc</b>. Bình quân mỗi cán bộ: ' + ldN(m.avgH, 1) + ' giờ, ' + ldN(m.avg, 1) + ' việc.</p>';
    var cnt = { qua: 0, can: 0, it: 0 }; m.depts.forEach(function (x) { cnt[x.st]++; });
    var state = [['qua', 'Nhiều việc (quá tải)', '!'], ['can', 'Cân bằng', '!'], ['it', 'Ít việc', '✓']].map(function (x) {
      return '<button type="button" class="ld-state ' + LD_ST[x[0]][1] + (x[0] === 'can' ? ' ld-amber' : '') + '" data-act="ldState" data-k="' + x[0] + '" title="Xem các đơn vị ở mức này"><i>' + x[2] + '</i><span>' + x[1] + '</span><b>' + cnt[x[0]] + ' đơn vị</b></button>';
    }).join('');
    var over = sorted.filter(function (x) { return x.st === 'qua'; }), low = sorted.filter(function (x) { return x.st === 'it'; }).reverse();
    var tip = !m.totalN ? 'Kỳ này chưa có công việc nào được kê khai.' : over.length ? 'Hỗ trợ thêm cho <b>' + ldNames(over.map(function (x) { return h(x.name); })) + '</b> để giảm quá tải.' + (low.length ? ' Có thể điều phối từ <em>' + ldNames(low.map(function (x) { return h(x.name); })) + '</em> (đang ít việc).' : '')
      : low.length ? 'Chưa có đơn vị quá tải. <em>' + ldNames(low.map(function (x) { return h(x.name); })) + '</em> đang ít việc, có thể nhận thêm nhiệm vụ.' : 'Tổng giờ của các đơn vị đều trong mức cân bằng so với định mức, chưa cần điều phối.';
    var pri = sorted.slice().sort(function (a, b) { return (b.st === 'qua') - (a.st === 'qua') || b.wait - a.wait || b.pct - a.pct; }).filter(function (x) { return x.st === 'qua' || x.wait > 0; }).slice(0, 5);
    var table = !pri.length ? '<div class="muted">Hôm nay chưa có đơn vị nào cần ưu tiên: không có đơn vị quá tải và không có phiếu chờ chấm.</div>' :
      '<div class="tbl-wrap"><table class="ld-tbl"><thead><tr><th>TT</th><th>Phòng/Ban</th><th>Cán bộ</th><th>Số việc</th><th>Tổng giờ</th><th>Định mức giờ</th><th>Tỷ lệ</th><th>Phiếu chờ chấm</th><th>Tình trạng</th><th>Ưu tiên</th></tr></thead><tbody>' + pri.map(function (x, i) {
        return '<tr class="click" data-act="ldUnit" data-u="' + h(x.id) + '"><td class="c">' + (i + 1) + '</td><td><b>' + h(x.name) + '</b></td><td class="c">' + x.people + '</td><td class="c">' + x.n + '</td><td class="c ' + (x.st === 'qua' ? 'hot' : '') + '">' + ldN(x.sh, 1) + '</td><td class="c">' + ldN(x.quota, 1) + '</td><td class="c ' + (x.st === 'qua' ? 'hot' : '') + '">' + ldPct(x.pct) + '</td><td class="c">' + (x.wait || '–') + '</td><td class="c">' + ldChip(x.st) + '</td><td class="c">' + (x.st === 'qua' ? '<span class="ld-pill red">Ưu tiên cao</span>' : '<span class="ld-pill amber">Chấm phiếu</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    return '<div class="ld">' + ldHead('', 'DASHBOARD LÃNH ĐẠO – ' + (d.admin ? 'TOÀN CƠ QUAN' : 'PHẠM VI PHỤ TRÁCH'), 'Tổng quan khối lượng theo giờ chuẩn, tình trạng quá tải theo Phòng/Ban · ' + h(d.period.name)) +
      '<div class="ld-kpis k4">' + ldCard('bank', 'Phòng/Ban', m.depts.length, '', '', 'scroll:ldBars') + ldCard('people', 'Cán bộ', d.people.length, '', '', 'staff') + ldCard('doc', 'Hồ sơ chờ duyệt', wait, wait ? 'red' : '', '', '#/pp2duyet') +
      ldCard('target', 'KPI bình quân', ldPc(kpi), '', delta == null ? '' : '<span class="ld-delta ' + (delta >= 0 ? 'up' : 'down') + '" title="So với ' + h(d.prev.name) + '">' + (delta >= 0 ? '▲ +' : '▼ ') + ldN(delta, 1) + '%</span>', '#/baocao') + '</div>' + '<div id="ldDetail"></div>' +
      '<div class="ld-grid g0">' + ldPanel('chart', 'TỔNG GIỜ VÀ TỔNG SỐ VIỆC THEO PHÒNG/BAN', orgCols, '', '<span class="ld-when">' + h(d.period.name) + '</span>') + '</div>' +
      '<div class="ld-grid g1" id="ldBars">' + ldPanel('chart', 'MỨC SỬ DỤNG GIỜ CHUẨN THEO PHÒNG/BAN', bars, 'a') +
      ldPanel('layers', 'TÌNH TRẠNG KHỐI LƯỢNG', state, 'b') + ldPanel('bulb', 'GỢI Ý ĐIỀU PHỐI', '<div class="ld-tip"' + (over[0] || low[0] ? ' data-act="ldUnit" data-u="' + h((over[0] || low[0]).id) + '" role="button" tabindex="0" title="Xem cán bộ của đơn vị này"' : '') + '><div class="ld-swap"><i class="p1">' + LD_IC.people + '</i><span>➜</span><i class="p2">' + LD_IC.people + '</i></div><p>' + tip + '</p></div>', 'c') +
      ldPanel('list', 'ĐƠN VỊ CẦN ƯU TIÊN HÔM NAY', table, 'e') + '</div>' + ldFoot() + '</div>';
  }
  function ldFoot() {
    return '<div class="ld-legend"><b>TRẠNG THÁI KHỐI LƯỢNG:</b><button type="button" data-act="ldSt" data-k="qua"><i class="ld-red"></i>Quá tải (từ 110% định mức giờ)</button><button type="button" data-act="ldSt" data-k="can"><i class="ld-green"></i>Cân bằng (50% đến dưới 110%)</button><button type="button" data-act="ldSt" data-k="it"><i class="ld-blue"></i>Ít việc (dưới 50%)</button><span class="muted small">Định mức: 8 giờ/ngày, 1.904 giờ chuẩn/năm.</span>' +
      '<button class="btn sm no-print" data-act="ldReload">Làm mới số liệu</button></div>';
  }

  /* ---- Trang 2: Khối lượng theo cán bộ ---- */
  function ldStaffHtml(d) {
    var all = ldModel(d, true), deptIds = all.depts.map(function (x) { return x.id; });
    if (LD.unit && deptIds.indexOf(LD.unit) < 0) LD.unit = '';
    var rows = (LD.unit ? all.depts.filter(function (x) { return x.id === LD.unit; })[0].rows : all.rows).slice().sort(function (a, b) { return b.sh - a.sh || b.n - a.n || a.p.user.fullName.localeCompare(b.p.user.fullName, 'vi'); });
    var tot = rows.reduce(function (s, r) { return s + r.n; }, 0), totH = rows.reduce(function (s, r) { return s + r.sh; }, 0), avg = rows.length ? tot / rows.length : 0, avgH = rows.length ? totH / rows.length : 0, quota = all.quota, L = all.load, max = Math.max.apply(null, rows.map(function (r) { return r.pct; }).concat([L.over]));
    var allRows = rows, unitQ = rows.length * quota, unitSt = ldClass(totH, unitQ, L);
    var chart = ldCols(allRows.map(function (r) { return { name: r.p.user.fullName, short: ldShort(r.p.user.fullName), sh: r.sh, n: r.n, st: r.st, quota: quota, act: 'ldWho', u: r.p.user.id }; }), { quota: quota, over: L.over, under: L.under, avgH: avgH, avgN: avg, per: 'người', scrollW: 1500, label: 'Tổng giờ và tổng số việc của từng cán bộ' }) +
      '<div class="ld-sumline">' + ldChip(unitSt) + '<span>' + (LD.unit ? h(unitName(LD.unit)) : 'Toàn phạm vi') + ': <b>' + ldN(totH, 1) + ' giờ chuẩn</b> / định mức <b>' + ldN(unitQ, 1) + ' giờ</b> (' + rows.length + ' cán bộ × ' + ldN(quota, 2) + ' giờ) = <b>' + ldPct(unitQ > 0 ? totH / unitQ : 0) + '</b> · <b>' + tot + ' việc</b> · bình quân ' + ldN(avgH, 1) + ' giờ và ' + ldN(avg, 1) + ' việc mỗi người (' + ldN(avgH / (quota / L.day || 1), 1) + ' giờ/ngày làm việc).</span></div>';
    if (LD.st) rows = rows.filter(function (r) { return r.st === LD.st; });
    var open = allRows.reduce(function (s, r) { return s + r.open; }, 0), today = allRows.reduce(function (s, r) { return s + r.today; }, 0), over = allRows.filter(function (r) { return r.st === 'qua'; }), low = allRows.filter(function (r) { return r.st === 'it'; }).reverse();
    var w = ldWeek(d.today), timeName = LD.time === 'tuan' ? 'Tuần: ' + fdate(w[0]).slice(0, 5) + ' – ' + fdate(w[1]) : LD.time === 'nay' ? 'Hôm nay: ' + fdate(d.today) : h(d.period.name);
    var table = !rows.length ? '<div class="muted">' + (LD.st ? 'Không có cán bộ nào ở mức “' + LD_ST[LD.st][0] + '” trong phạm vi này.' : 'Chưa có cán bộ nào trong phạm vi này.') + '</div>' : '<div class="ld-rank"><div class="hd"><span>TT</span><span>Cán bộ</span><span>Tổng giờ chuẩn so với định mức ' + ldN(quota, 1) + ' giờ</span><span></span></div>' + rows.map(function (r, i) {
      return '<button class="rw" data-act="ldWho" data-u="' + h(r.p.user.id) + '" title="Mở hồ sơ cán bộ"><span class="tt">' + (i + 1) + '</span><span class="nm"><b>' + h(r.p.user.fullName) + '</b><small>' + h(unitName(r.p.user.unitId)) + ' · ' + r.n + ' việc' + (r.g ? ' · điểm chuẩn ' + ldN(r.g) : '') + (r.hrs ? ' · thực tế ' + ldN(r.hrs, 1) + ' giờ' : '') + '</small></span>' +
        '<span class="br"><i class="tr"><i class="' + LD_ST[r.st][1] + '" style="width:' + Math.min(r.pct / max * 100, 100) + '%"></i></i><b class="hp">' + ldN(r.sh, 1) + ' giờ<small>' + ldPct(r.pct) + '</small></b></span><span class="st">' + ldChip(r.st) + '</span></button>';
    }).join('') + '</div>';
    // Đề xuất: chuyển một việc chưa chấm của người nhiều giờ nhất sang người ít giờ nhất cùng phạm vi
    var from = over[0], to = low[0] || allRows.filter(function (r) { return r.st !== 'qua'; }).slice(-1)[0], sug = ''; // không có người ít việc thì chọn người đang ít giờ nhất trong phạm vi
    if (from && to) {
      var cand = from.tasks.filter(function (t) { return !t.lk; }).sort(function (a, b) { return (b.dl || '9').localeCompare(a.dl || '9'); })[0];
      sug = cand ? '<div class="ld-sug"><p>' + ldIc('doc') + '<span>Giao mới: <b>' + h(cand.name || cand.type) + '</b></span></p><div class="ft"><span class="ld-chip ld-red">Từ: ' + h(from.p.user.fullName) + '</span><i>➜</i><span class="ld-chip ld-green">Đến: ' + h(to.p.user.fullName) + '</span></div>' +
        (S.canAssign ? '<button class="ld-go no-print" data-act="ldAssign" data-u="' + h(to.p.user.id) + '" data-n="' + h(cand.name) + '">GIAO VIỆC NGAY</button>' : '') +
        '<small class="muted">Gợi ý để tham khảo: việc chưa chấm của người nhiều giờ nhất, người nhận đang ít giờ nhất. Bấm nút để mở trang Giao việc đã chọn sẵn người nhận.</small></div>' : '';
    }
    if (!sug) sug = '<div class="muted">' + (!over.length ? 'Chưa có cán bộ quá tải (từ 110% định mức giờ) nên chưa cần điều chuyển công việc.' : 'Chưa tìm được người đang ít việc để nhận bớt.') + '</div>';
    var need = !over.length ? '<div class="muted">Không có cán bộ nào vượt ngưỡng quá tải.</div>' : over.slice(0, 6).map(function (r, i) {
      return '<button class="ld-need" data-act="ldWho" data-u="' + h(r.p.user.id) + '"><i>' + (i + 1) + '</i><b>' + h(r.p.user.fullName) + '</b>' + ldChip('qua', ' (' + ldN(r.sh, 0) + ' giờ · ' + ldPct(r.pct) + ')') + '</button>';
    }).join('');
    var filter = '<label><span>' + ldIc('people') + 'Chọn phòng/ban</span><select data-ld="unit"><option value="">Tất cả phòng/ban</option>' + all.depts.map(function (x) { return '<option value="' + h(x.id) + '"' + (x.id === LD.unit ? ' selected' : '') + '>' + h(x.name) + '</option>'; }).join('') + '</select></label>' +
      '<label><span>' + ldIc('cal') + 'Chọn thời gian</span><select data-ld="time">' + [['ky', 'Cả kỳ đang chọn'], ['tuan', 'Tuần hiện tại'], ['nay', 'Hôm nay']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === LD.time ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
      '<label><span>' + ldIc('layers') + 'Tình trạng</span><select data-ld="st">' + [['', 'Tất cả'], ['qua', 'Quá tải'], ['can', 'Cân bằng'], ['it', 'Ít việc']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === LD.st ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
      '<button class="ld-view no-print" data-act="ldReload">' + ldIc('search') + 'XEM DỮ LIỆU</button><p class="muted small">Tuần, hôm nay: tính theo ngày thực hiện, hạn hoàn thành hoặc ngày hoàn thành của công việc; định mức khi đó là 40 giờ/tuần, 8 giờ/ngày.</p>';
    return '<div class="ld">' + ldHead('2', 'DASHBOARD LÃNH ĐẠO – KHỐI LƯỢNG THEO CÁN BỘ', 'Khối lượng theo giờ chuẩn của từng cán bộ • Nhận diện quá tải – ít việc theo định mức 8 giờ/ngày • Đề xuất phân bổ hợp lý') +
      '<div class="ld-kpis k3">' + ldCard('doc', 'CÔNG VIỆC CHỜ CHẤM', open, '', '<span class="ld-tag">Công việc</span>', '#/pp2duyet') + ldCard('cal', 'CÔNG VIỆC HÔM NAY', today, '', '<span class="ld-tag">Công việc</span>', 'time:nay') + ldCard('bell', 'CẢNH BÁO QUÁ TẢI', over.length, 'red', '<span class="ld-tag">Cán bộ</span>', 'st:qua') + '</div>' +
      '<div class="ld-grid g0">' + ldPanel('chart', 'TỔNG GIỜ VÀ TỔNG SỐ VIỆC CỦA TỪNG CÁN BỘ' + (LD.unit ? ' – ' + h(unitName(LD.unit)).toUpperCase() : ''), chart, '', '<span class="ld-when">' + timeName + '</span>') + '</div>' +
      '<div class="ld-grid g2">' + ldPanel('layers', 'BỘ LỌC DỮ LIỆU', filter, 'f flt') + ldPanel('chart', 'KHỐI LƯỢNG THEO CÁN BỘ (GIỜ CHUẨN)', table, 'm', '<span class="ld-when">' + timeName + '</span>') +
      '<div class="r">' + ldPanel('target', 'ĐỀ XUẤT GIAO VIỆC', sug) + ldPanel('people', 'CÁN BỘ CẦN HỖ TRỢ', need) + '</div></div>' + ldFoot() + '</div>';
  }

  /* ---- Trang 3: Hồ sơ cán bộ ---- */
  function ldLine(tr) {
    var pts = tr.map(function (x) { var k = ldKpi(x.p2); return k == null ? null : k * 100; }), vals = pts.filter(function (v) { return v != null; });
    if (!vals.length) return '<div class="muted">Chưa có kỳ nào có công việc được chấm.</div>';
    var lo = Math.floor((Math.min.apply(null, vals) - 5) / 5) * 5, hi = Math.ceil((Math.max.apply(null, vals) + 3) / 5) * 5, W = 380, H = 200, L = 40, R = 22, T = 28, B = 32;
    if (hi - lo < 10) hi = lo + 10;
    var x = function (i) { return L + (tr.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (tr.length - 1)); }, y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); }, grid = '', path = '', dots = '', first = null, last = null;
    for (var g = lo; g <= hi; g += (hi - lo) / 4) grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '"/><text x="' + (L - 8) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + ldN(g, 0) + '</text>';
    pts.forEach(function (v, i) {
      dots += '<text class="xl" x="' + x(i) + '" y="' + (H - 10) + '" text-anchor="middle">' + h(tr[i].name.replace(/^Tháng\s*/i, 'T').replace(/\/\d{4}$/, '')) + '</text>';
      if (v == null) return;
      path += (path ? ' L' : 'M') + x(i) + ' ' + y(v); if (first == null) first = i; last = i;
      dots += '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="5"/><text class="vl' + (i === pts.length - 1 ? ' cur' : '') + '" x="' + x(i) + '" y="' + (y(v) - 11) + '" text-anchor="middle">' + ldN(v, 1) + '</text>';
    });
    return '<svg class="ld-line-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="KPI theo các kỳ"><g class="gr">' + grid + '</g>' + (first !== last ? '<path class="ar" d="' + path + ' L' + x(last) + ' ' + y(lo) + ' L' + x(first) + ' ' + y(lo) + ' Z"/>' : '') + '<path class="ln" d="' + path + '"/>' + dots + '</svg>';
  }
  var LD_COL = ['#2b7de9', '#22a652', '#f5a524', '#e5383b', '#7c3aed', '#06b6d4', '#94a3b8'];
  /* ---------- Hồ sơ cán bộ: những lựa chọn người xem bấm ngay trên trang ----------
   * Chỉ nằm trong trình duyệt, không gửi gì lên máy chủ và không ghi vào phiếu.
   *   who  : đang xem hồ sơ của ai (đổi người thì bỏ hết lựa chọn cũ)
   *   type : loại công việc đã bấm ở biểu đồ tròn, dùng để lọc bảng việc gần đây; '' là xem tất cả
   *   s1, s2: các đường đang bật ở hai biểu đồ xu hướng (mặc định bật hết) */
  var LDPF = { who: '', type: '', s1: null, s2: null };
  /** Gom công việc theo loại sản phẩm, gộp phần đuôi vào "Loại khác" đúng như biểu đồ tròn đang vẽ. */
  function ldTypeBuckets(tasks) {
    var by = {}, keys = [], map = {};
    tasks.forEach(function (t) { var k = t.type || 'Khác'; if (!(k in by)) { by[k] = 0; keys.push(k); } by[k]++; });
    keys.sort(function (a, b) { return by[b] - by[a]; });
    keys.forEach(function (k) { map[k] = k; });
    if (keys.length > 6) {
      var rest = keys.slice(5), n = rest.reduce(function (x, k) { return x + by[k]; }, 0);
      rest.forEach(function (k) { map[k] = 'Loại khác'; delete by[k]; });
      keys = keys.slice(0, 5); by['Loại khác'] = n; keys.push('Loại khác');
    }
    return { keys: keys, by: by, map: map };
  }
  function ldDonut(tasks, sel) {
    if (!tasks.length) return '<div class="muted">Kỳ này chưa có công việc nào.</div>';
    var b = ldTypeBuckets(tasks), keys = b.keys, by = b.by;
    var C = 2 * Math.PI * 42, off = 0, arcs = '';
    keys.forEach(function (k, i) {
      var len = by[k] / tasks.length * C, on = sel === k;
      arcs += '<circle class="sl' + (sel && !on ? ' mo' : '') + '" cx="60" cy="60" r="42" fill="none" stroke="' + LD_COL[i % LD_COL.length] +
        '" stroke-width="' + (on ? 26 : 22) + '" stroke-dasharray="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-off) +
        '" data-act="ldPfType" data-k="' + h(k) + '"><title>' + h(k) + ': ' + by[k] + ' việc – bấm để lọc danh sách</title></circle>';
      off += len;
    });
    // Bấm vào một loại thì bảng "Hồ sơ / công việc gần đây" chỉ còn việc thuộc loại đó; bấm lại để xem tất cả.
    return '<div class="ld-donut"><svg viewBox="0 0 120 120" role="img" aria-label="Loại công việc"><g transform="rotate(-90 60 60)">' + arcs + '</g><text class="n" x="60" y="60" text-anchor="middle">' + tasks.length + '</text><text class="t" x="60" y="74" text-anchor="middle">công việc</text></svg>' +
      '<ul>' + keys.map(function (k, i) {
        return '<li><button type="button" class="ld-dk' + (sel === k ? ' on' : '') + '" data-act="ldPfType" data-k="' + h(k) + '" aria-pressed="' + (sel === k) + '">' +
          '<i style="background:' + LD_COL[i % LD_COL.length] + '"></i>' + h(k) + ' (' + Math.round(by[k] / tasks.length * 100) + '%)</button></li>';
      }).join('') + '</ul>' +
      (sel ? '<p class="ld-dk-note">Đang lọc danh sách việc theo <b>' + h(sel) + '</b>. <button type="button" class="ld-dk-clr" data-act="ldPfType" data-k="">Xem tất cả</button></p>' : '<p class="ld-dk-note muted">Bấm vào một loại để lọc danh sách việc bên dưới.</p>') +
      '</div>';
  }
  /* ---------- Trang 5: Tải công việc trong ngày (6 dải màu) ----------
   * Cán bộ kê giờ dự kiến từ đầu ngày; lãnh đạo mở trang này là thấy ngay ai đang quá tải và Ban/Văn phòng nào đang quá tải.
   * Giờ của một việc = giờ dự kiến cán bộ kê; bỏ trống thì quy đổi theo giờ chuẩn của mã sản phẩm.
   * Đơn vị tính bằng tổng giờ của Ban/Văn phòng chia số cán bộ, cùng một dải màu. Chỉ đọc, không ghi gì. */
  var LDAY = { date: '', key: '', d: null, open: '' };
  var LDAY_BANDS = [
    { k: 'b0', name: 'Chưa kê việc nào', hint: '0 giờ' },
    { k: 'b1', name: 'Ít việc', hint: 'dưới 4 giờ' },
    { k: 'b2', name: 'Nhẹ', hint: 'từ 4 đến 6 giờ' },
    { k: 'b3', name: 'Vừa sức', hint: 'trên 6 đến 8 giờ' },
    { k: 'b4', name: 'Tải cao', hint: 'trên 8 đến 10 giờ' },
    { k: 'b5', name: 'Quá tải', hint: 'trên 10 giờ' }
  ];
  function ldayBand(hrs) { var x = Number(hrs) || 0; return x <= 0 ? 'b0' : x < 4 ? 'b1' : x <= 6 ? 'b2' : x <= 8 ? 'b3' : x <= 10 ? 'b4' : 'b5'; }
  /** Tên và mô tả của một dải: ưu tiên bảng máy chủ trả về để hai nơi không lệch nhau. */
  function ldayInfo(k) {
    var list = (LDAY.d && LDAY.d.bands && LDAY.d.bands.length) ? LDAY.d.bands : LDAY_BANDS;
    return list.filter(function (b) { return b.k === k; })[0] || list[0];
  }
  function ldayTag(k) { var b = ldayInfo(k); return '<span class="lday-tag ' + k + '">' + h(b.name) + '</span>'; }
  async function ldayData(force) {
    if (force) LDAY.key = '';
    if (LDAY.key !== (LDAY.date || '?') || !LDAY.d) {
      LDAY.d = await api('loadDay', LDAY.date ? { date: LDAY.date } : {});
      LDAY.date = LDAY.d.date; LDAY.key = LDAY.date;
    }
    return LDAY.d;
  }
  /** Gom giờ của từng cán bộ về Ban/Văn phòng: tổng giờ, số cán bộ, giờ bình quân một người (số dùng để tô màu đơn vị). */
  function ldayUnits(d) {
    var by = {}, order = [];
    d.people.forEach(function (p) {
      var id = ldDept(p.user.unitId) || '';
      if (!by[id]) { by[id] = { id: id, n: 0, hrs: 0, over: 0, idle: 0, tasks: 0 }; order.push(id); }
      var u = by[id];
      u.n++; u.hrs = Math.round((u.hrs + p.hrs) * 100) / 100; u.tasks += p.n;
      if (ldayBand(p.hrs) === 'b5') u.over++;
      if (p.hrs <= 0) u.idle++;
    });
    return order.map(function (id) {
      var u = by[id];
      u.avg = u.n ? Math.round(u.hrs / u.n * 100) / 100 : 0; u.band = ldayBand(u.avg); u.name = unitName(id) || 'Chưa xếp đơn vị';
      return u;
    }).sort(function (a, b) { return b.avg - a.avg; });
  }
  function ldayLegend() {
    return '<div class="lday-leg">' + LDAY_BANDS.map(function (b) {
      return '<span class="lday-lg ' + b.k + '"><i></i><b>' + h(b.name) + '</b> <em>' + h(b.hint) + '</em></span>';
    }).join('') + '</div>';
  }
  function ldayUnitsHtml(d) {
    var us = ldayUnits(d);
    if (!us.length) return '<div class="muted">Không có cán bộ nào trong phạm vi anh/chị phụ trách.</div>';
    return ldayLegend() + '<div class="lday-units">' + us.map(function (u) {
      return '<div class="lday-unit ' + u.band + '"><h4>' + h(u.name) + '</h4>' +
        '<div class="big">' + ldN(u.avg, 1) + ' <span>giờ/người</span></div>' +
        ldayTag(u.band) +
        '<p class="muted small">Tổng <b>' + ldN(u.hrs, 1) + ' giờ</b> · <b>' + u.n + '</b> cán bộ · ' + u.tasks + ' việc' +
        (u.over ? ' · <b class="warn">' + u.over + ' người quá tải</b>' : '') + (u.idle ? ' · ' + u.idle + ' người chưa kê' : '') + '</p></div>';
    }).join('') + '</div>' +
      '<p class="muted small" style="margin:10px 0 0">Màu của Ban/Văn phòng lấy theo <b>tổng giờ của cả đơn vị chia số cán bộ</b>, đúng thang màu của từng cán bộ.</p>';
  }
  function ldayPeopleHtml(d) {
    var by = {}, order = [];
    d.people.slice().sort(function (a, b) { return b.hrs - a.hrs || a.user.fullName.localeCompare(b.user.fullName, 'vi'); }).forEach(function (p) {
      var id = ldDept(p.user.unitId) || '';
      if (!by[id]) { by[id] = []; order.push(id); }
      by[id].push(p);
    });
    if (!order.length) return '<div class="muted">Không có cán bộ nào trong phạm vi anh/chị phụ trách.</div>';
    return order.map(function (id) {
      return '<h4 class="lday-h">' + h(unitName(id) || 'Chưa xếp đơn vị') + '</h4><div class="lday-grid">' + by[id].map(function (p) {
        var k = ldayBand(p.hrs), tip = p.items.length ? p.items.map(function (x) { return '• ' + x.name + ' (' + ldN(x.hrs, 1) + ' giờ' + (x.plan ? ', cán bộ kê' : ', theo giờ chuẩn') +
          ((x.days || 1) > 1 ? ', việc ' + x.days + ' ngày làm việc nên chia đều' : '') + (x.guess ? ', tạm tính theo ngày hoàn thành vì chưa khai ngày thực hiện' : '') + ')'; }).join('\n') : 'Ngày này chưa kê việc nào.';
        return '<button type="button" class="lday-one ' + k + '" data-act="ldGo" data-go="#/ldhoso/' + encodeURIComponent(p.user.id) + '" title="' + h(tip) + '">' +
          '<span class="nm">' + h(p.user.fullName) + '</span><span class="hh">' + ldN(p.hrs, 1) + ' giờ</span><span class="st">' + h(ldayInfo(k).name) + ' · ' + p.n + ' việc</span></button>';
      }).join('') + '</div>';
    }).join('');
  }
  function ldayHtml(d) {
    var head = ldHead('5', 'TẢI CÔNG VIỆC TRONG NGÀY', 'Giờ cán bộ kê cho một ngày · nhận diện ngay cán bộ và Ban/Văn phòng đang quá tải');
    var pick = '<label class="ld-pick no-print"><span>Ngày:</span><input type="date" data-ld="day" value="' + h(d.date) + '" max="' + h(d.today) + '"></label>' +
      '<button type="button" class="btn sm no-print" data-act="ldayNow">Hôm nay</button><button type="button" class="btn sm no-print" data-act="ldayRe">Làm mới</button>';
    var crumb = '<div class="ld-crumb"><span class="hm">⌂</span><a href="#/ldtong">Dashboard lãnh đạo</a><i>›</i><b>Tải trong ngày</b><span class="sp"></span>' + pick +
      '<span class="ky">' + (d.period ? 'Kỳ: <b>' + h(d.period.name) + '</b>' : '<b>Ngày này không thuộc kỳ nào</b>') + '</span></div>';
    var tot = d.people.reduce(function (s, p) { return s + p.hrs; }, 0), n = d.people.length;
    var avg = n ? tot / n : 0, over = d.people.filter(function (p) { return ldayBand(p.hrs) === 'b5'; }), idle = d.people.filter(function (p) { return p.hrs <= 0; });
    var sum = '<div class="ld-quick">' + ldIc('chart') + '<p><b>Ngày ' + h(fdate(d.date)) + ':</b> ' + n + ' cán bộ kê tổng <b>' + ldN(tot, 1) + ' giờ</b>, bình quân <b>' + ldN(avg, 1) + ' giờ/người</b> (định mức ' + (d.day || 8) + ' giờ/ngày). ' +
      (over.length ? '<b class="warn">Quá tải (trên 10 giờ): ' + over.slice(0, 6).map(function (p) { return h(p.user.fullName) + ' ' + ldN(p.hrs, 1) + ' giờ'; }).join(', ') + (over.length > 6 ? ' và ' + (over.length - 6) + ' người khác' : '') + '.</b> ' : 'Không ai vượt 10 giờ trong ngày. ') +
      (idle.length ? 'Chưa kê việc nào: <b>' + idle.length + '</b> cán bộ.' : 'Mọi cán bộ đều đã kê việc.') + '</p></div>';
    if (!d.period) sum = '<div class="ld-quick">' + ldIc('chart') + '<p>Ngày ' + h(fdate(d.date)) + ' không nằm trong kỳ đánh giá nào nên chưa có số liệu. Hãy chọn một ngày khác, hoặc nhờ quản trị tạo kỳ cho tháng này.</p></div>';
    return '<div class="ld">' + head + crumb + clockBar(d, '', d.pastKe && idle.length) +
      (d.pastKe && idle.length ? '<div class="clk-warn">Đã quá hạn kê khai ' + hhmmText((d.clock || dayClock()).ke) + ' mà <b>' + idle.length + ' cán bộ</b> chưa kê việc nào: ' +
        idle.slice(0, 8).map(function (p) { return h(p.user.fullName); }).join(', ') + (idle.length > 8 ? ' và ' + (idle.length - 8) + ' người khác' : '') + '.</div>' : '') +
      ldayNoDateHtml(d) +
      '<div class="ld-grid g0">' + ldPanel('bank', 'TẢI CỦA CÁC BAN, VĂN PHÒNG', ldayUnitsHtml(d)) + '</div>' +
      '<div class="ld-grid g0">' + ldPanel('people', 'TẢI CỦA TỪNG CÁN BỘ', ldayPeopleHtml(d)) + '</div>' +
      '<div class="ld-grid g0">' + ldPanel('target', 'NHẬN ĐỊNH NHANH', sum) + '</div></div>';
  }
  /** Việc chưa khai ngày thực hiện thì không tính được vào ngày nào: nhắc để cán bộ bổ sung, nêu đích danh người còn nhiều nhất. */
  function ldayNoDateHtml(d) {
    var who = (d.people || []).filter(function (p) { return (p.noDate || 0) > 0; }).sort(function (a, b) { return b.noDate - a.noDate; });
    if (!who.length) return '';
    var tot = who.reduce(function (s, p) { return s + p.noDate; }, 0);
    return '<div class="clk-warn nd">Còn <b>' + tot + ' việc</b> chưa khai ngày thực hiện nên chưa tính vào tải của ngày nào: ' +
      who.slice(0, 8).map(function (p) { return h(p.user.fullName) + ' (' + p.noDate + ')'; }).join(', ') +
      (who.length > 8 ? ' và ' + (who.length - 8) + ' người khác' : '') +
      '. Đề nghị cán bộ mở phiếu, điền “Ngày thực hiện” cho các việc này.</div>';
  }
  ACT.ldayNow = function () { LDAY.date = ''; LDAY.key = ''; render(); };
  ACT.ldayRe = function () { ldayData(true).then(function () { render(); toast('Đã lấy lại số liệu mới nhất.'); }); };

  /* ---------- Bảng lỗi sai sót của hồ sơ cán bộ ----------
   * Gom từng lỗi theo đúng mức đã chấm trong Danh mục sản phẩm (KPI_HQT) và nêu đích danh các sản phẩm bị lỗi,
   * ví dụ: "Chất lượng – Sai sót nghiêm trọng (hệ số 0,5): 05 sản phẩm" kèm tên từng sản phẩm.
   * Chỉ đọc lại pf.tasks mà máy chủ đã trả cho hồ sơ, không gọi thêm máy chủ, không ghi gì. */
  var LD_ERR_KIND = { H: ['Khối lượng', 'H'], Q: ['Chất lượng', 'Q'], T: ['Tiến độ', 'T'] };
  function ldErrLabel(k, v) {
    var row = (KPI_HQT[k] || []).filter(function (o) { return o[0] === Number(v); })[0];
    return row ? row[1] : 'Hệ số ' + ldN(Number(v), 2);
  }
  /** Các nhóm lỗi đếm được từ danh sách việc của kỳ, nặng trước nhẹ sau. */
  function ldErrRows(pf) {
    var T = pf.tasks || [], rows = [];
    ['Q', 'T', 'H'].forEach(function (k) {
      var by = {};
      T.forEach(function (t) {
        if (!t.lk || t[k] == null || t[k] === '') return;
        var v = Number(t[k]);
        if (!(v < 1)) return;
        (by[v] = by[v] || []).push(t);
      });
      Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).forEach(function (v) {
        rows.push({ kind: LD_ERR_KIND[k][0], k: k, v: v, label: ldErrLabel(k, v), items: by[v] });
      });
    });
    var late = T.filter(function (t) { return t.dl && ((t.dn && t.dn > t.dl) || (!t.dn && !t.lk && t.dl < pf.today)); });
    if (late.length) rows.push({ kind: 'Tiến độ', k: '', v: null, label: 'Quá hạn so với hạn hoàn thành đã khai', items: late });
    var fb = T.filter(function (t) { return t.fb; });
    if (fb.length) rows.push({ kind: 'Hồ sơ', k: '', v: null, label: 'Bị nhận xét, yêu cầu làm lại', items: fb });
    var noEv = T.filter(function (t) { return !t.ev; });
    if (noEv.length) rows.push({ kind: 'Hồ sơ', k: '', v: null, label: 'Chưa có minh chứng kèm theo', items: noEv });
    return rows;
  }
  function ldErrTableHtml(pf) {
    var rows = ldErrRows(pf), o = pf.owner, T = pf.tasks || [];
    if (!T.length) return '<div class="muted">Kỳ ' + h(pf.period.name) + ' cán bộ chưa kê khai công việc nào nên chưa có gì để soát lỗi.</div>';
    if (!rows.length) return '<div class="ld-err-none">Trong <b>' + h(pf.period.name) + '</b>, ' + h(o.fullName) + ' <b>không có sản phẩm nào bị ghi nhận sai sót</b> về chất lượng, tiến độ hay khối lượng; hồ sơ minh chứng đầy đủ.</div>';
    var n2 = function (x) { return (x < 10 ? '0' : '') + x; };
    var lead = rows.filter(function (r) { return r.k; }).slice(0, 3).map(function (r) {
      return r.kind + ' ' + r.k + ' – ' + r.label.replace(/\s*\(.*$/, '').toLowerCase() + ': <b>' + n2(r.items.length) + ' sản phẩm</b>';
    });
    var head = '<p class="ld-err-lead">Trong <b>' + h(pf.period.name) + '</b>, ' + h(o.fullName) + (lead.length ? ' bị ghi nhận: ' + lead.join('; ') + '.' : ' bị ghi nhận các lỗi về hồ sơ, tiến độ dưới đây.') + '</p>';
    var body = rows.map(function (r) {
      var list = r.items.slice().sort(function (a, b) { return (a.wd || a.dn || '').localeCompare(b.wd || b.dn || ''); }).map(function (t, i) {
        return '<li><span class="nm">' + h(t.name || t.type || 'Không ghi nội dung') + '</span>' +
          '<span class="mt">' + (t.code ? 'Mã ' + h(t.code) : 'Không có mã') + (t.wd || t.dn ? ' · ' + h(fdate(t.wd || t.dn)) : '') + (t.qty > 1 ? ' · ' + ldN(t.qty, 0) + ' sản phẩm' : '') + '</span></li>';
      }).join('');
      return '<tr><td>' + h(r.kind) + (r.k ? ' <b>' + h(r.k) + '</b>' : '') + '</td><td>' + h(r.label) + '</td><td class="c">' + (r.v == null ? '–' : ldN(r.v, 1)) + '</td><td class="c"><b>' + n2(r.items.length) + '</b></td>' +
        '<td><ol class="ld-err-list">' + list + '</ol></td></tr>';
    }).join('');
    return head + '<div class="tbl-wrap"><table class="ld-tbl ld-err-tbl"><thead><tr><th>Chỉ số</th><th>Mức đánh giá</th><th>Hệ số</th><th>Số SP</th><th>Cụ thể là những sản phẩm nào</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
      '<p class="muted small" style="margin:8px 0 0">Mức đánh giá lấy đúng theo thang hệ số H, Q, T của Danh mục sản phẩm; “Số SP” là số dòng công việc bị chấm ở mức đó. Một sản phẩm có thể xuất hiện ở nhiều dòng nếu vừa sai sót chất lượng vừa chậm tiến độ.</p>';
  }
  /** Hai biểu đồ xu hướng của một cán bộ: hệ số a, b, c và KPI (%), rồi điểm chuẩn G và điểm thực đạt P. */
  function ldProfTrends(pf) {
    var tr = (pf.trend || []).filter(function (x) { return x && x.name; });
    if (tr.length < 2) return '<div class="muted">Chưa đủ hai kỳ có số liệu để vẽ xu hướng.</div>';
    var labels = tr.map(function (x) { return x.name; }), ab = tr.map(function (x) { return ldAbc(x.p2); });
    var pick = function (f) { return ab.map(function (x) { return f(x) == null ? null : f(x); }); };
    var s1 = [
      { name: 'a – khối lượng', color: '#2b7de9', values: pick(function (x) { return x.a; }).map(function (v) { return v == null ? null : v * 100; }) },
      { name: 'b – chất lượng', color: '#e5383b', values: pick(function (x) { return x.b; }).map(function (v) { return v == null ? null : v * 100; }) },
      { name: 'c – tiến độ', color: '#16a34a', values: pick(function (x) { return x.c; }).map(function (v) { return v == null ? null : v * 100; }) },
      { name: 'KPI', color: '#7c3aed', values: pick(function (x) { return x.kpi; }).map(function (v) { return v == null ? null : v * 100; }) }
    ];
    var s2 = [
      { name: 'G – điểm chuẩn', color: '#0b2a6f', values: ab.map(function (x) { return x.G || 0; }) },
      { name: 'P – điểm thực đạt', color: '#f59e0b', values: ab.map(function (x) { return x.P || 0; }) }
    ];
    if (!LDPF.s1 || LDPF.s1.length !== s1.length) LDPF.s1 = s1.map(function () { return 1; });
    if (!LDPF.s2 || LDPF.s2.length !== s2.length) LDPF.s2 = s2.map(function () { return 1; });
    return '<div class="ld-trend2">' +
      '<div><h4>Hệ số a, b, c và KPI (%)</h4><div id="pfS1">' + ldSeriesBox(labels, s1, LDPF.s1, 's1', { unit: '%', label: 'Xu hướng hệ số và KPI' }) + '</div></div>' +
      '<div><h4>Điểm chuẩn G và điểm thực đạt P</h4><div id="pfS2">' + ldSeriesBox(labels, s2, LDPF.s2, 's2', { unit: ' điểm', dec: 2, step: 1, min0: true, label: 'Xu hướng điểm G và P' }) + '</div></div></div>';
  }
  /** Chú giải có ô tích: ô nào tích thì đường đó hiện trên biểu đồ. Mặc định tích hết.
   *  Bỏ tích hết thì không còn gì để vẽ, nên báo một dòng thay vì để khung trống. */
  function ldSeriesBox(labels, series, on, grp, o) {
    var leg = '<div class="ld-cmp-leg ld-pick">' + series.map(function (x, i) {
      return '<label><input type="checkbox" data-pfser="' + grp + '" data-i="' + i + '"' + (on[i] ? ' checked' : '') + '><i style="background:' + x.color + '"></i>' + h(x.name) + '</label>';
    }).join('') + '</div>';
    var show = series.filter(function (x, i) { return on[i]; });
    return leg + (show.length ? ldLines(labels, show, o) : '<div class="muted">Chưa chọn đường nào để vẽ. Hãy tích ít nhất một ô ở trên.</div>');
  }
  /** Bảng "Hồ sơ / công việc gần đây".
   *  Chưa lọc thì hiện 8 việc mới nhất; đã bấm một loại ở biểu đồ tròn thì hiện HẾT việc thuộc loại đó. */
  function ldProfTasksHtml(pf, evHash) {
    var T = pf.tasks || [], o = pf.owner, sel = LDPF.type;
    if (!T.length) return '<div class="muted">Kỳ này cán bộ chưa kê khai công việc nào.</div>';
    var map = ldTypeBuckets(T).map;
    var list = sel ? T.filter(function (t) { return map[t.type || 'Khác'] === sel; }) : T;
    list = list.slice().sort(function (x, y) { return (y.date || y.wd || y.dn || y.dl || '').localeCompare(x.date || x.wd || x.dn || x.dl || ''); });
    var shown = sel ? list : list.slice(0, 8);
    var stOf = function (t) { return t.lk ? ['Đã chấm', 'ld-green', '✓'] : pf.status === 'yeu_cau_sua' ? ['Cần bổ sung', 'ld-red', '!'] : pf.status === 'cho_duyet' || pf.status === 'da_chot' ? ['Chờ duyệt', 'ld-amber', '◷'] : ['Đang soạn', 'ld-gray', '…']; };
    if (!shown.length) return '<div class="muted">Kỳ này không có công việc nào thuộc loại <b>' + h(sel) + '</b>. <button type="button" class="ld-dk-clr" data-act="ldPfType" data-k="">Xem tất cả</button></div>';
    var head = sel ? '<p class="muted small" style="margin:0 0 8px">Đang lọc theo loại <b>' + h(sel) + '</b>: ' + shown.length + ' việc. <button type="button" class="ld-dk-clr" data-act="ldPfType" data-k="">Xem tất cả</button></p>' : '';
    return head + '<div class="tbl-wrap"><table class="ld-tbl"><thead><tr><th>TT</th><th>Nội dung công việc</th><th>Ngày</th><th>Trạng thái</th></tr></thead><tbody>' + shown.map(function (t, i) {
      var st = stOf(t);
      return '<tr class="click" data-act="ldGo" data-go="' + evHash + '" title="Mở phiếu đánh giá"><td class="c">' + (i + 1) + '</td><td>' + h(t.name || t.type) + (t.by ? '<div class="muted small">Giao bởi ' + h(t.by) + '</div>' : '') + '</td><td class="c">' + (fdate(t.wd || t.dn || t.dl || t.date) || '–') + '</td><td class="c"><span class="ld-chip ' + st[1] + '"><em>' + st[2] + '</em> ' + st[0] + '</span></td></tr>';
    }).join('') + '</tbody></table></div>' +
      (!sel && T.length > shown.length ? '<p class="muted small" style="margin:8px 0 0">Hiện ' + shown.length + '/' + T.length + ' việc gần nhất. Bấm một loại ở biểu đồ tròn để xem đủ theo loại.</p>' : '') +
      '<p style="margin:10px 0 0" class="no-print"><a href="' + evHash + '">Mở phiếu đánh giá của ' + h(o.fullName) + ' ›</a></p>';
  }
  function ldProfileHtml(d, pf, selfOnly) {
    // selfOnly = trang "Hồ sơ của tôi" của cán bộ: cùng cách trình bày, nhưng chỉ hồ sơ của chính mình, không có ô chọn cán bộ
    var staff = (d.people || []).filter(function (p) { return p.user.selfEval; }).sort(function (a, b) { return a.user.fullName.localeCompare(b.user.fullName, 'vi'); });
    var evHash = selfOnly ? '#/pp2' : '#/pp2phieu/' + encodeURIComponent((pf && pf.owner.id) || '');
    var pick = selfOnly ? '' : '<label class="ld-pick no-print"><span>Cán bộ:</span><select data-ld="who"><option value="">– chọn cán bộ –</option>' + staff.map(function (p) { return '<option value="' + h(p.user.id) + '"' + (pf && p.user.id === pf.owner.id ? ' selected' : '') + '>' + h(p.user.fullName) + ' · ' + h(unitName(p.user.unitId)) + '</option>'; }).join('') + '</select></label>';
    var head = selfOnly ? ldHead('', 'HỒ SƠ CỦA TÔI – THEO DÕI VÀ ĐÁNH GIÁ', 'Kết quả công việc, chất lượng thực hiện và đánh giá của chính anh/chị theo từng kỳ')
      : ldHead('3', 'HỒ SƠ CÁN BỘ – THEO DÕI VÀ ĐÁNH GIÁ', 'Theo dõi kết quả công việc, chất lượng thực hiện và đánh giá toàn diện cán bộ');
    var crumb = function (name) {
      if (selfOnly) return '<div class="ld-crumb"><span class="hm">⌂</span><b>Hồ sơ của tôi</b><span class="sp"></span><span class="ky">Kỳ theo dõi: <b>' + h(d.period.name) + '</b></span></div>';
      return '<div class="ld-crumb"><span class="hm">⌂</span><a href="#/ldtong">Dashboard lãnh đạo</a><i>›</i><a href="#/ldcanbo">Hồ sơ cán bộ</a>' + (name ? '<i>›</i><b>' + h(name) + '</b>' : '') + '<span class="sp"></span>' + pick + '<span class="ky">Kỳ theo dõi: <b>' + h(d.period.name) + '</b></span></div>';
    };
    if (!pf) return '<div class="ld">' + head + crumb('') + '<div class="card">Chọn một cán bộ ở ô <b>Cán bộ</b> phía trên, hoặc bấm tên cán bộ ở trang <a href="#/ldcanbo">Khối lượng theo cán bộ</a>.</div></div>';
    // Đổi cán bộ hoặc đổi kỳ thì bỏ bộ lọc loại việc và bật lại đủ các đường biểu đồ.
    var khoa = String(pf.owner.id) + '|' + String(pf.period.id);
    if (LDPF.who !== khoa) { LDPF.who = khoa; LDPF.type = ''; LDPF.s1 = null; LDPF.s2 = null; }
    LDPF.pf = pf; LDPF.evHash = evHash;
    var o = pf.owner, cur = pf.trend[pf.trend.length - 1] || { p2: {} }, p2 = cur.p2, G = p2.G || 0, has2 = G > 0, a = has2 ? p2.GH / G : null, b = has2 ? p2.GHQ / G : null, c = has2 ? p2.GHT / G : null, kpi = ldKpi(p2), pre = pf.trend.length > 1 ? ldKpi(pf.trend[pf.trend.length - 2].p2) : null;
    var lab = function (v) { return v == null ? 'Chưa chấm' : v >= 1 ? 'Tốt' : v >= 0.9 ? 'Đạt' : 'Cần cố gắng'; }, f2 = function (v) { return v == null ? '–' : Number(v).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    var idx = [['G', 'g', has2 ? f2(G) : '–', 'Điểm chuẩn'], ['P', 'p', has2 ? f2(p2.P) : '–', 'Thực đạt'], ['a', 'a', f2(a), lab(a)], ['b', 'b', f2(b), lab(b)], ['c', 'c', f2(c), lab(c)], ['KPI', 'k', ldPc(kpi), kpi == null ? 'Chưa chấm' : kpi >= 1 ? 'Hoàn thành tốt' : kpi >= 0.9 ? 'Hoàn thành' : 'Cần cố gắng']]
      .map(function (x) { return '<button type="button" class="ld-idx i-' + x[1] + '" data-act="ldGo" data-go="' + evHash + '" title="Mở phiếu đánh giá"><i>' + x[0] + '</i><b>' + x[2] + '</b><span>' + x[3] + '</span></button>'; }).join('');
    var T = pf.tasks, late = T.filter(function (t) { return t.dl && ((t.dn && t.dn > t.dl) || (!t.dn && !t.lk && t.dl < pf.today)); }).length, noEv = T.filter(function (t) { return !t.ev; }).length, fbs = Math.max(pf.fbs, T.filter(function (t) { return t.fb; }).length);
    var withDl = T.filter(function (t) { return t.dl; }).length, scored = T.filter(function (t) { return t.lk; }), qAvg = scored.filter(function (t) { return t.Q != null; }), qv = qAvg.length ? qAvg.reduce(function (s, t) { return s + Number(t.Q); }, 0) / qAvg.length : null;
    // các loại lỗi người chấm đã chọn khi trả lại việc, cộng dồn theo danh mục của Mô hình vận hành KPI
    var rtN = {};
    T.forEach(function (t) { (t.rt || []).forEach(function (k) { rtN[k] = (rtN[k] || 0) + 1; }); });
    var rtRows = (S.config.returnKinds || RETURN_KINDS).filter(function (k) { return rtN[k[0]]; })
      .sort(function (a, b) { return rtN[b[0]] - rtN[a[0]]; }).map(function (k) { return [k[1], rtN[k[0]], 'lần']; });
    var errs = rtRows.concat([['Chậm tiến độ (quá hạn hoàn thành)', late, 'việc'], ['Thiếu minh chứng', noEv, 'việc'], ['Bị yêu cầu sửa, đánh giá lại', pf.redo, 'lần'], ['Phản hồi không tán thành kết quả', fbs, 'lần']]).map(function (x) {
      return '<button type="button" class="ld-err' + (x[1] ? '' : ' ok') + '" data-act="ldGo" data-go="' + evHash + '" title="Mở phiếu để xem chi tiết"><span>' + x[0] + '</span><b>' + (x[1] ? x[1] + ' ' + x[2] : 'Không') + '</b></button>';
    }).join('');
    var tbl = '<div id="pfTasks">' + ldProfTasksHtml(pf, evHash) + '</div>';
    var good = [], need = [];
    if (withDl && !late) good.push('Hoàn thành đúng hạn ' + withDl + '/' + withDl + ' việc có hạn');
    if (qv != null && qv >= 1) good.push('Chất lượng sản phẩm đạt yêu cầu trở lên');
    if (T.length && !noEv) good.push('Minh chứng đầy đủ cho mọi công việc');
    if (kpi != null && kpi >= 1) good.push('KPI đạt từ 100% trở lên');
    if (pre != null && kpi != null && kpi > pre) good.push('Kết quả tăng so với kỳ trước');
    if (late) need.push('Cập nhật tiến độ, hoàn thành đúng hạn (' + late + ' việc chậm)');
    if (noEv) need.push('Bổ sung minh chứng cho ' + noEv + ' việc');
    if (pf.redo) need.push('Rà soát kỹ phiếu trước khi nộp (' + pf.redo + ' lần phải sửa)');
    if (qv != null && qv < 1) need.push('Nâng chất lượng sản phẩm (hệ số chất lượng bình quân ' + f2(qv) + ')');
    if (pf.status === 'chua_lap' || pf.status === 'nhap') need.push('Kê khai và nộp phiếu của kỳ');
    var li = function (a2, empty) { return a2.length ? '<ul>' + a2.map(function (x) { return '<li>' + h(x) + '</li>'; }).join('') + '</ul>' : '<ul><li class="muted">' + empty + '</li></ul>'; };
    var quick = !T.length ? 'Kỳ ' + h(pf.period.name) + ' cán bộ chưa kê khai công việc nên chưa có số liệu để nhận định.' :
      '<b>Kết quả ' + h(pf.period.name) + ': ' + (kpi == null ? 'chưa có việc nào được chấm' : 'KPI ' + ldPc(kpi) + (pre != null ? ' (' + (kpi >= pre ? 'tăng ' : 'giảm ') + ldN(Math.abs(kpi - pre) * 100, 1) + ' điểm % so với kỳ trước)' : '')) + '.</b> ' +
      'Đã chấm ' + scored.length + '/' + T.length + ' việc' + (has2 ? ', điểm chuẩn ' + f2(G) + ', thực đạt ' + f2(p2.P) : '') + '. ' +
      (need.length ? 'Cần lưu ý: ' + h(need[0].charAt(0).toLowerCase() + need[0].slice(1)) + (need[1] ? '; ' + h(need[1].charAt(0).toLowerCase() + need[1].slice(1)) : '') + '.' : 'Chưa ghi nhận lỗi nào về tiến độ, minh chứng trong kỳ.') + (pf.result ? ' Xếp loại kỳ: <b>' + h(pf.result) + '</b>.' : '');
    var PL = ldLoad(pf), hasH = pf.trend.some(function (x) { return x.sh != null; }), curH = cur.sh || 0, curQ = cur.quota || PL.quota, curSt = ldClass(curH, curQ, PL);
    var mcols = !hasH ? '<div class="muted">Máy chủ chưa trả số giờ theo tháng. Bấm “Làm mới số liệu” ở trang Khối lượng theo cán bộ rồi mở lại hồ sơ.</div>' :
      ldCols(pf.trend.map(function (x, i) { var q = x.quota || PL.quota; return { name: x.name, short: x.name.replace(/^Tháng\s*/i, 'T'), sh: x.sh || 0, n: x.n || 0, st: ldClass(x.sh || 0, q, PL), quota: q, cur: i === pf.trend.length - 1 }; }), { quota: curQ, over: PL.over, under: PL.under, minW: 520, label: 'Tổng giờ và tổng số việc theo tháng của cán bộ' }) +
      '<div class="ld-sumline">' + ldChip(curSt) + '<span>' + h(pf.period.name) + ': <b>' + ldN(curH, 1) + ' giờ chuẩn</b> / định mức <b>' + ldN(curQ, 1) + ' giờ</b> = <b>' + ldPct(curQ > 0 ? curH / curQ : 0) + '</b> · <b>' + (cur.n || 0) + ' việc</b> · chia đều ' + ldN(curH / (curQ / PL.day || 1), 1) + ' giờ/ngày làm việc (chuẩn ' + PL.day + ' giờ/ngày).</span></div>';
    var ini = o.fullName.trim().split(/\s+/).slice(-2).map(function (w2) { return w2.charAt(0); }).join('').toUpperCase();
    return '<div class="ld">' + head + crumb(o.fullName) +
      '<div class="ld-grid g3a">' + ldPanel('people', 'THÔNG TIN CÁN BỘ', '<div class="ld-who"><div class="av">' + h(ini) + '</div><div><h3>' + h(o.fullName) + '</h3><p>' + ldIc('bank') + h(unitName(o.unitId)) + '</p><p>' + ldIc('people') + h(o.title || LEVEL[o.level]) + '</p><p class="muted small">Người phụ trách đánh giá: ' + h(pf.managerName || 'chưa khai') + ' · ' + badge(pf.status) + '</p></div></div>') +
      ldPanel('target', 'CHỈ SỐ ĐÁNH GIÁ (' + h(pf.period.name.toUpperCase()) + ')', '<div class="ld-idxs">' + idx + '</div>', '', '<span class="ld-when">KPI: <b>' + ldPc(kpi) + '</b></span>') + '</div>' +
      '<div class="ld-grid g0">' + ldPanel('chart', 'TỔNG GIỜ VÀ TỔNG SỐ VIỆC TRONG THÁNG', mcols, '', '<span class="ld-when">' + ldChip(curSt) + '</span>') + '</div>' +
      '<div class="ld-grid g0">' + ldPanel('chart', 'XU HƯỚNG CÁC CHỈ SỐ QUA CÁC KỲ', '<div id="pfTrends">' + ldProfTrends(pf) + '</div>') + '</div>' +
      '<div class="ld-grid g0">' + ldPanel('warn', 'BẢNG LỖI SAI SÓT – ' + h(pf.period.name.toUpperCase()), ldErrTableHtml(pf), '', '<span class="ld-when">' + ldErrRows(pf).reduce(function (s, r) { return s + r.items.length; }, 0) + ' lượt ghi nhận</span>') + '</div>' +
      '<div class="ld-grid g3">' + ldPanel('chart', 'KẾT QUẢ THEO THỜI GIAN', ldLine(pf.trend) + '<p class="muted small" style="margin:4px 0 0">KPI (%) của các kỳ gần nhất, tính trên các việc đã được chấm.</p>') + ldPanel('pie', 'LOẠI CÔNG VIỆC', '<div id="pfDonut">' + ldDonut(T, LDPF.type) + '</div>') + ldPanel('warn', 'LỖI THƯỜNG GẶP', errs) +
      ldPanel('doc', 'HỒ SƠ / CÔNG VIỆC GẦN ĐÂY', tbl) + ldPanel('cup', 'ĐIỂM MẠNH & CẦN HỖ TRỢ', '<div class="ld-sw good"><b>★ Điểm mạnh</b>' + li(good, 'Chưa đủ số liệu để ghi nhận') + '</div><div class="ld-sw need"><b>✚ Cần hỗ trợ</b>' + li(need, 'Chưa ghi nhận điểm nào cần hỗ trợ') + '</div>') +
      ldPanel('target', 'NHẬN ĐỊNH NHANH', '<div class="ld-quick">' + ldIc('chart') + '<p>' + quick + '</p></div>') + '</div></div>';
  }
  /* ---------- Trang 4: So sánh cán bộ ----------
   * Chọn từ 2 đến 4 cán bộ, đặt cạnh nhau 6 chỉ số của kỳ đang xem: G, P, a, b, c, KPI
   * (a = Σ(G×H)/ΣG khối lượng, b = Σ(G×H×Q)/ΣG chất lượng, c = Σ(G×H×T)/ΣG tiến độ, KPI = (a+b+c)/3),
   * kèm khối lượng giờ chuẩn, biểu đồ cột so sánh và biểu đồ đường KPI qua các kỳ. Chỉ đọc, không ghi gì. */
  var LD_CMP_MAX = 4;
  var LD_CMP_COL = ['#2b7de9', '#e5383b', '#16a34a', '#b45309'];
  var LD_TREND = {};
  /** Sáu chỉ số của một người từ số liệu gộp của kỳ; chưa có việc nào được chấm thì trả về null để hiện dấu "–". */
  function ldAbc(p2) {
    var G = (p2 && p2.G) || 0;
    if (!(G > 0)) return { G: 0, P: 0, a: null, b: null, c: null, kpi: null };
    return { G: G, P: p2.P || 0, a: p2.GH / G, b: p2.GHQ / G, c: p2.GHT / G, kpi: (p2.GH + p2.GHQ + p2.GHT) / G / 3 };
  }
  async function ldCmpTrends() {
    var out = {};
    await Promise.all(LD.cmp.map(async function (id) {
      var k = S.periodId + '|' + id;
      if (!LD_TREND[k]) {
        try { LD_TREND[k] = (await api('leaderProfile', { periodId: S.periodId, userId: id })).trend || []; }
        catch (e) { LD_TREND[k] = []; }
      }
      out[id] = LD_TREND[k];
    }));
    return out;
  }
  /** Biểu đồ cột nhóm: mỗi nhóm là một chỉ số, trong nhóm mỗi cán bộ một cột theo màu riêng. */
  function ldCmpBars(groups, series, o) {
    o = o || {};
    var n = groups.length, m = series.length, dec = o.dec == null ? 2 : o.dec;
    var L = 52, R = 18, T = 26, B = 46, H = 280;
    var W = Math.max(560, L + R + n * Math.max(96, m * 38 + 30)), pw = W - L - R, ph = H - T - B, slot = pw / n;
    var vals = [];
    series.forEach(function (s) { s.values.forEach(function (v) { if (v != null) vals.push(v); }); });
    var top = Math.max(o.min || 0, vals.length ? Math.max.apply(null, vals) * 1.15 : 1) || 1;
    // Trục có thể bắt đầu từ một mốc khác 0 khi các giá trị sát nhau (hệ số quanh 0,9) để nhìn rõ chênh lệch; có ghi chú bên dưới.
    var base = 0;
    if (o.zoom && vals.length) { var mn = Math.min.apply(null, vals); if (mn > 0.4 * top) base = Math.floor((mn - (top - mn) * 0.25) * 20) / 20; }
    if (!(base > 0)) base = 0;
    var y = function (v) { return T + ph - (v - base) / (top - base) * ph; }, grid = '';
    for (var i = 0; i <= 4; i++) {
      var yy = T + ph - i / 4 * ph;
      grid += '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/>' +
        '<text class="ax" x="' + (L - 7) + '" y="' + (yy + 4) + '" text-anchor="end">' + ldN(base + (top - base) * i / 4, dec) + '</text>';
    }
    var bw = Math.max(12, Math.min(34, (slot - 26) / m)), bars = '';
    groups.forEach(function (g, k) {
      var cx = L + slot * (k + 0.5), x0 = cx - m * bw / 2;
      series.forEach(function (s, j) {
        var v = s.values[k], x1 = x0 + j * bw;
        if (v == null) { bars += '<text class="xl" x="' + (x1 + bw / 2) + '" y="' + (T + ph - 6) + '" text-anchor="middle">–</text>'; return; }
        bars += '<g><title>' + h(s.name) + ' · ' + h(g.label) + ': ' + ldN(v, dec + 1) + '</title>' +
          '<rect x="' + x1 + '" y="' + y(v) + '" width="' + Math.max(bw - 4, 5) + '" height="' + Math.max(T + ph - y(v), 0) + '" rx="3" fill="' + s.color + '"/>' +
          '<text class="vv" x="' + (x1 + (bw - 4) / 2) + '" y="' + (y(v) - 5) + '" text-anchor="middle" fill="' + s.color + '">' + ldN(v, dec) + '</text></g>';
      });
      bars += '<text class="xl" x="' + cx + '" y="' + (T + ph + 20) + '" text-anchor="middle">' + h(g.label) + '</text>' +
        (g.note ? '<text class="xs" x="' + cx + '" y="' + (T + ph + 36) + '" text-anchor="middle">' + h(g.note) + '</text>' : '');
    });
    return '<div class="ld-cols ld-cmp"><div class="sc"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + h(o.label || 'So sánh chỉ số') + '">' + grid + bars + '</svg></div>' +
      (base > 0 ? '<p class="muted small" style="margin:6px 0 0">Trục dọc bắt đầu từ ' + ldN(base, dec) + ' (không từ 0) để thấy rõ chênh lệch giữa các cán bộ; số ghi trên mỗi cột là giá trị thật.</p>' : '') + '</div>';
  }
  /** Biểu đồ đường nhiều chuỗi trên cùng trục thời gian: labels là tên các kỳ, mỗi series là một đường.
   *  o.unit là đơn vị ghi trong chú giải khi rê chuột ('%' hoặc 'điểm'), o.dec số chữ số thập phân, o.step bước chia trục. */
  function ldLines(labels, series, o) {
    o = o || {};
    var dec = o.dec == null ? 1 : o.dec, step = o.step || 5, unit = o.unit || '';
    var all = [];
    series.forEach(function (s) { s.values.forEach(function (v) { if (v != null) all.push(v); }); });
    if (!all.length) return '<div class="muted">' + h(o.empty || 'Chưa có số liệu để vẽ xu hướng.') + '</div>';
    var lo = Math.floor((Math.min.apply(null, all) - step) / step) * step, hi = Math.ceil((Math.max.apply(null, all) + step) / step) * step;
    if (o.min0 && lo < 0) lo = 0;
    if (hi - lo < step * 2) hi = lo + step * 2;
    var n = labels.length, L = 50, R = 20, T = 24, B = 40, H = 270, W = Math.max(560, L + R + n * 92), pw = W - L - R, ph = H - T - B;
    var x = function (i) { return L + (n === 1 ? pw / 2 : i * pw / (n - 1)); }, y = function (v) { return T + (hi - v) / (hi - lo) * ph; };
    var grid = '';
    for (var i = 0; i <= 4; i++) { var v = lo + (hi - lo) * i / 4, yy = y(v); grid += '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/><text class="ax" x="' + (L - 7) + '" y="' + (yy + 4) + '" text-anchor="end">' + ldN(v, dec === 0 ? 0 : (hi - lo > 20 ? 0 : dec)) + '</text>'; }
    var body = '';
    labels.forEach(function (nm, i) { body += '<text class="xl" x="' + x(i) + '" y="' + (T + ph + 20) + '" text-anchor="middle">' + h(nm.replace(/^Tháng\s*/i, 'T').replace(/\/\d{4}$/, '')) + '</text>'; });
    series.forEach(function (s) {
      var d = '', dots = '';
      s.values.forEach(function (v, i) {
        if (v == null) return;
        d += (d ? ' L' : 'M') + x(i) + ' ' + y(v);
        dots += '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="4" fill="#fff" stroke="' + s.color + '" stroke-width="2.6"><title>' + h(s.name) + ' · ' + h(labels[i]) + ': ' + ldN(v, dec) + unit + '</title></circle>';
      });
      body += (d ? '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2.6" stroke-linejoin="round"/>' : '') + dots;
    });
    return '<div class="ld-cols ld-cmp"><div class="sc"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + h(o.label || 'Xu hướng theo kỳ') + '">' + grid + body + '</svg></div></div>';
  }
  /** Biểu đồ đường KPI qua các kỳ, mỗi cán bộ một đường. */
  function ldCmpLines(people, trends) {
    var names = [], seen = {};
    people.forEach(function (p) { (trends[p.id] || []).forEach(function (t) { if (!seen[t.name]) { seen[t.name] = 1; names.push(t.name); } }); });
    if (names.length < 2) return '<div class="muted">Chưa đủ hai kỳ có số liệu để vẽ xu hướng.</div>';
    var series = people.map(function (p, i) {
      var by = {};
      (trends[p.id] || []).forEach(function (t) { var k = ldKpi(t.p2); by[t.name] = k == null ? null : k * 100; });
      return { name: p.name, color: LD_CMP_COL[i % LD_CMP_COL.length], values: names.map(function (nm) { return nm in by ? by[nm] : null; }) };
    });
    return ldLines(names, series, { unit: '%', label: 'KPI qua các kỳ', empty: 'Các kỳ trước chưa có việc nào được chấm.' });
  }
  /** Chú giải cho biểu đồ đường: mỗi chuỗi tự mang màu của nó. */
  function ldLegend(series) {
    return '<div class="ld-cmp-leg">' + series.map(function (s) { return '<span><i style="background:' + s.color + '"></i>' + h(s.name) + '</span>'; }).join('') + '</div>';
  }
  function ldCmpLegend(people) {
    return '<div class="ld-cmp-leg">' + people.map(function (p, i) {
      return '<span><i style="background:' + LD_CMP_COL[i % LD_CMP_COL.length] + '"></i>' + h(p.name) + '</span>';
    }).join('') + '</div>';
  }
  function ldCmpListHtml(d) {
    var q = (LD.cmpQ || '').trim().toLowerCase(), by = {}, order = [], n = 0;
    d.people.filter(function (p) { return p.user.selfEval; }).forEach(function (p) {
      if (q && (p.user.fullName + ' ' + (p.user.title || '') + ' ' + unitName(p.user.unitId)).toLowerCase().indexOf(q) < 0) return;
      var id = ldDept(p.user.unitId);
      if (!by[id]) { by[id] = []; order.push(id); }
      by[id].push(p); n++;
    });
    return !n ? '<div class="muted">Không có cán bộ nào khớp.</div>' : order.map(function (id) {
      return '<h4>' + h(unitName(id) || 'Chưa xếp đơn vị') + '</h4><div class="ld-cmp-grid">' + by[id].sort(function (a, b) { return a.user.fullName.localeCompare(b.user.fullName, 'vi'); }).map(function (p) {
        var on = LD.cmp.indexOf(p.user.id) >= 0, i = LD.cmp.indexOf(p.user.id);
        return '<label class="ld-cmp-one' + (on ? ' on' : '') + '"' + (on ? ' style="--k:' + LD_CMP_COL[i % LD_CMP_COL.length] + '"' : '') + '>' +
          '<input type="checkbox" class="ldcmp" value="' + h(p.user.id) + '"' + (on ? ' checked' : '') + '>' +
          '<span><b>' + h(p.user.fullName) + '</b><br><span class="muted">' + h(p.user.title || LEVEL[p.user.level]) + '</span></span></label>';
      }).join('') + '</div>';
    }).join('');
  }
  function ldCmpPickHtml(d) {
    return ldPanel('people', 'CHỌN CÁN BỘ ĐỂ SO SÁNH', '<p class="muted small" style="margin:0 0 8px">Đánh dấu từ 2 đến ' + LD_CMP_MAX + ' cán bộ. Đang chọn: <b>' + LD.cmp.length + '</b>.' +
      (LD.cmp.length ? ' <button type="button" class="btn sm" data-act="ldCmpClear">Bỏ chọn tất cả</button>' : '') + '</p>' +
      '<input type="search" id="ldCmpQ" placeholder="Tìm theo tên, chức vụ, đơn vị…" value="' + h(LD.cmpQ || '') + '" style="max-width:340px;margin-bottom:6px">' +
      '<div id="ldCmpList">' + ldCmpListHtml(d) + '</div>');
  }
  function ldCompareHtml(d, trends) {
    var head = ldHead('4', 'SO SÁNH CÁN BỘ', 'Đặt cạnh nhau các chỉ số G, P, a, b, c và KPI của cùng một kỳ · ' + h(d.period.name));
    var crumb = '<div class="ld-crumb"><span class="hm">⌂</span><a href="#/ldtong">Dashboard lãnh đạo</a><i>›</i><b>So sánh cán bộ</b><span class="sp"></span><span class="ky">Kỳ so sánh: <b>' + h(d.period.name) + '</b></span></div>';
    var M = ldModel(d), load = {};
    M.rows.forEach(function (r) { load[r.p.user.id] = r; });
    var people = LD.cmp.map(function (id) {
      var p = d.people.filter(function (x) { return x.user.id === id; })[0];
      if (!p) return null;
      var o = ldAbc(p.p2), r = load[id] || { n: 0, sh: 0, quota: M.quota, st: 'it' };
      return { id: id, name: p.user.fullName, short: ldShort(p.user.fullName), unit: unitName(p.user.unitId), title: p.user.title || LEVEL[p.user.level], o: o, r: r, status: p.status };
    }).filter(Boolean);
    if (people.length < 2) {
      return '<div class="ld">' + head + crumb + ldCmpPickHtml(d) +
        '<div class="card" style="margin-top:16px">Hãy chọn ít nhất <b>hai</b> cán bộ ở khung trên để xem bảng và biểu đồ so sánh.</div></div>';
    }
    var cols = [
      { k: 'n', label: 'Số việc', get: function (p) { return p.r.n; }, dec: 0, cao: true },
      { k: 'sh', label: 'Giờ chuẩn', get: function (p) { return p.r.sh; }, dec: 1, cao: true },
      { k: 'G', label: 'G – điểm chuẩn', get: function (p) { return p.o.G || null; }, dec: 2, cao: true },
      { k: 'P', label: 'P – thực đạt', get: function (p) { return p.o.G > 0 ? p.o.P : null; }, dec: 2, cao: true },
      { k: 'a', label: 'a – khối lượng', get: function (p) { return p.o.a; }, dec: 3, cao: true },
      { k: 'b', label: 'b – chất lượng', get: function (p) { return p.o.b; }, dec: 3, cao: true },
      { k: 'c', label: 'c – tiến độ', get: function (p) { return p.o.c; }, dec: 3, cao: true },
      { k: 'kpi', label: 'KPI', get: function (p) { return p.o.kpi; }, dec: 3, cao: true, pc: true }
    ];
    var best = {};
    cols.forEach(function (c) {
      var vs = people.map(c.get).filter(function (v) { return v != null; });
      best[c.k] = vs.length ? Math.max.apply(null, vs) : null;
    });
    var tbl = '<div class="tbl-wrap"><table class="ld-tbl"><thead><tr><th>Chỉ số</th>' +
      people.map(function (p, i) { return '<th style="color:' + LD_CMP_COL[i % LD_CMP_COL.length] + '">' + h(p.name) + '<div class="muted small" style="font-weight:600">' + h(p.unit) + '</div></th>'; }).join('') +
      '</tr></thead><tbody>' + cols.map(function (c) {
        return '<tr><td><b>' + h(c.label) + '</b></td>' + people.map(function (p) {
          var v = c.get(p), top = v != null && best[c.k] != null && Math.abs(v - best[c.k]) < 1e-9 && people.length > 1;
          return '<td class="c' + (top ? ' win' : '') + '">' + (v == null ? '–' : c.pc ? ldPc(v) : ldN(v, c.dec)) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="muted small" style="margin:8px 0 0">Ô tô đậm là người cao nhất ở chỉ số đó. Chỉ số a, b, c và KPI chỉ tính khi phiếu không còn dòng kê thiếu hoặc chưa chấm.</p>';
    var abc = [
      { label: 'a', note: 'khối lượng' }, { label: 'b', note: 'chất lượng' }, { label: 'c', note: 'tiến độ' }, { label: 'KPI', note: '(a+b+c)/3' }
    ];
    var sAbc = people.map(function (p, i) {
      return { name: p.name, color: LD_CMP_COL[i % LD_CMP_COL.length], values: [p.o.a, p.o.b, p.o.c, p.o.kpi] };
    });
    var sDiem = people.map(function (p, i) {
      return { name: p.name, color: LD_CMP_COL[i % LD_CMP_COL.length], values: [p.o.G || null, p.o.G > 0 ? p.o.P : null, p.r.sh || null] };
    });
    var diem = [{ label: 'G', note: 'điểm chuẩn' }, { label: 'P', note: 'thực đạt' }, { label: 'Giờ chuẩn', note: 'khối lượng' }];
    var leg = ldCmpLegend(people);
    // Nhận định nhanh: ai dẫn đầu từng hệ số, chênh lệch KPI giữa người cao nhất và thấp nhất
    var win = function (k) {
      var top = null;
      people.forEach(function (p) { var v = p.o[k]; if (v != null && (!top || v > top.v)) top = { p: p, v: v }; });
      return top;
    };
    var wk = win('kpi'), lowK = null;
    people.forEach(function (p) { if (p.o.kpi != null && (!lowK || p.o.kpi < lowK.v)) lowK = { p: p, v: p.o.kpi }; });
    var lines = [];
    [['a', 'khối lượng'], ['b', 'chất lượng'], ['c', 'tiến độ']].forEach(function (x) {
      var t = win(x[0]);
      if (t) lines.push('Hệ số <b>' + x[0] + '</b> (' + x[1] + ') cao nhất: <b>' + h(t.p.name) + '</b> ' + ldN(t.v, 3) + '.');
    });
    if (wk && lowK && wk.p !== lowK.p) lines.push('KPI cách nhau <b>' + ldN((wk.v - lowK.v) * 100, 1) + ' điểm %</b> giữa ' + h(wk.p.name) + ' (' + ldPc(wk.v) + ') và ' + h(lowK.p.name) + ' (' + ldPc(lowK.v) + ').');
    var hi = people.slice().sort(function (a, b) { return b.r.sh - a.r.sh; })[0], lo = people.slice().sort(function (a, b) { return a.r.sh - b.r.sh; })[0];
    if (hi && lo && hi !== lo) lines.push('Khối lượng: <b>' + h(hi.name) + '</b> ' + ldN(hi.r.sh, 1) + ' giờ chuẩn (' + ldPct(hi.r.pct || 0) + ' định mức), <b>' + h(lo.name) + '</b> ' + ldN(lo.r.sh, 1) + ' giờ (' + ldPct(lo.r.pct || 0) + ').');
    var chuaDu = people.filter(function (p) { return p.o.kpi == null; });
    if (chuaDu.length) lines.push('<i>Chưa tính được KPI cho ' + ldNames(chuaDu.map(function (p) { return '<b>' + h(p.name) + '</b>'; })) + ' vì phiếu còn dòng kê thiếu hoặc chưa chấm.</i>');
    var box = function (html2) { return '<div style="margin-top:16px">' + html2 + '</div>'; };
    return '<div class="ld">' + head + crumb + ldCmpPickHtml(d) +
      box(ldPanel('list', 'BẢNG CHỈ SỐ ĐỐI CHIẾU', tbl)) +
      box(ldPanel('chart', 'HỆ SỐ a, b, c VÀ KPI', leg + ldCmpBars(abc, sAbc, { dec: 2, min: 1, zoom: true, label: 'So sánh hệ số' }))) +
      box(ldPanel('cup', 'ĐIỂM VÀ KHỐI LƯỢNG', leg + ldCmpBars(diem, sDiem, { dec: 1, label: 'So sánh điểm và giờ' }))) +
      box(ldPanel('target', 'KPI QUA CÁC KỲ (%)', leg + ldCmpLines(people, trends))) +
      box(ldPanel('bulb', 'NHẬN ĐỊNH NHANH', '<ul class="ld-cmp-note">' + lines.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>')) + '</div>';
  }
  ACT.ldCmpClear = function () { LD.cmp = []; render(); };
  document.addEventListener('input', function (ev) {
    if (ev.target.id !== 'ldCmpQ') return;
    LD.cmpQ = ev.target.value;
    var el = $('#ldCmpList');
    if (el && LD.d) el.innerHTML = ldCmpListHtml(LD.d);
  });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (!el.classList || !el.classList.contains('ldcmp')) return;
    var id = el.value, i = LD.cmp.indexOf(id);
    // Lấy theo đúng trạng thái ô đánh dấu, không lật qua lật lại, để bấm nhanh nhiều ô không bị lệch.
    if (!el.checked) { if (i < 0) return; LD.cmp.splice(i, 1); }
    else if (i >= 0) return;
    else if (LD.cmp.length >= LD_CMP_MAX) { el.checked = false; toast('Mỗi lần so sánh nhiều nhất ' + LD_CMP_MAX + ' cán bộ. Hãy bỏ bớt một người.', true); return; }
    else LD.cmp.push(id);
    // Vẽ lại trang nhưng giữ nguyên chỗ đang xem, để chọn người thứ hai, thứ ba không bị nhảy lên đầu trang.
    var y = window.scrollY;
    Promise.resolve(render()).then(function () { window.scrollTo(0, y); });
  });

  async function ldProfile(id) {
    if (!id) return null;
    var key = S.periodId + '|' + id;
    if (LD.prof && LD.profKey === key) return LD.prof;
    LD.prof = await api('leaderProfile', { periodId: S.periodId, userId: id }); LD.profKey = key;
    return LD.prof;
  }
  ACT.ldUnit = function (el) { LD.unit = el.dataset.u; LD.st = ''; location.hash = '#/ldcanbo'; };
  ACT.ldWho = function (el) { location.hash = '#/ldhoso/' + encodeURIComponent(el.dataset.u); };
  /** Thẻ, ô trông như nút: bấm là tới đúng nơi xem chi tiết. */
  /** Bấm một loại ở biểu đồ tròn của hồ sơ cán bộ: lọc bảng việc gần đây theo loại đó, bấm lại thì bỏ lọc.
   *  Chỉ vẽ lại hai ô liên quan, không gọi lại máy chủ. */
  ACT.ldPfType = function (el) {
    var k = el.dataset.k || '';
    LDPF.type = (LDPF.type === k) ? '' : k;
    var pf = LDPF.pf; if (!pf) return;
    var dn = document.getElementById('pfDonut'), tb = document.getElementById('pfTasks');
    if (dn) dn.innerHTML = ldDonut(pf.tasks || [], LDPF.type);
    if (tb) tb.innerHTML = ldProfTasksHtml(pf, LDPF.evHash);
    if (tb && LDPF.type) tb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  ACT.ldGo = function (el) {
    var go = el.dataset.go || '';
    if (go.charAt(0) === '#') { location.hash = go; return; }
    if (go === 'staff') { LD.unit = ''; LD.st = ''; location.hash = '#/ldcanbo'; return; }
    if (go.indexOf('scroll:') === 0) { var box = document.getElementById(go.slice(7)); if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (go.indexOf('time:') === 0) { LD.time = LD.time === go.slice(5) ? 'ky' : go.slice(5); render(); return; }
    if (go.indexOf('st:') === 0) { LD.st = LD.st === go.slice(3) ? '' : go.slice(3); render(); }
  };
  ACT.ldSt = function (el) { LD.st = LD.st === el.dataset.k ? '' : el.dataset.k; if (location.hash.indexOf('#/ldcanbo') === 0) render(); else { LD.unit = ''; location.hash = '#/ldcanbo'; } };
  /** Trang 1: bấm một dòng tình trạng thì liệt kê ngay các đơn vị ở mức đó. */
  ACT.ldState = function (el) {
    var box = document.getElementById('ldDetail'), k = el.dataset.k;
    if (!box || !LD.d) return;
    if (box.dataset.k === k) { box.innerHTML = ''; box.dataset.k = ''; return; }
    var list = ldModel(LD.d, false).depts.filter(function (x) { return x.st === k; });
    box.dataset.k = k;
    box.innerHTML = '<div class="ld-detail ' + LD_ST[k][1] + '"><b>' + LD_ST[k][0] + ' (' + list.length + ' đơn vị):</b> ' + (list.length ? list.map(function (x) {
      return '<button type="button" class="ld-chip ' + LD_ST[k][1] + '" data-act="ldUnit" data-u="' + h(x.id) + '">' + h(x.name) + ' · ' + ldN(x.sh, 0) + '/' + ldN(x.quota, 0) + ' giờ (' + ldPct(x.pct) + ') · ' + x.n + ' việc · ' + x.people + ' người</button>';
    }).join(' ') : 'không có đơn vị nào.') + '</div>';
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  ACT.ldReload = function () { LD.d = null; LD.prof = null; try { sessionStorage.removeItem('kpi_c:ld:' + S.periodId); } catch (e) { /* bỏ qua */ } toast('Đang tải lại số liệu mới nhất…'); render(); };
  ACT.ldAssign = function (el) {
    GV.pick = {}; GV.pick[el.dataset.u] = true;
    var name = el.dataset.n || '', n = 0;
    location.hash = '#/giaoviec/moi';
    var id = el.dataset.u;
    var iv = setInterval(function () {
      var box = document.getElementById('gvName'), gone = location.hash.indexOf('#/giaoviec') !== 0;
      if (box) { if (!box.value) box.value = name; clearInterval(iv); if (![].some.call(document.querySelectorAll('[data-gvp]'), function (c) { return c.dataset.gvp === id; })) toast('Cán bộ được đề xuất không nằm trong phạm vi giao việc của anh/chị. Hãy chọn người nhận khác hoặc nhờ người phụ trách giao.', true); }
      else if (gone || ++n > 120) clearInterval(iv);
      else if (n > 6 && document.querySelector('#view .card') && !document.querySelector('#view .loading')) { clearInterval(iv); if (!document.getElementById('gvPeople')) toast('Anh/chị chưa có ai trong phạm vi giao việc nên không giao trực tiếp được từ đây.', true); }
    }, 150);
  };
  document.addEventListener('change', function (ev) {
    var el = ev.target, k = el && el.dataset ? el.dataset.ld : '';
    if (!k) return;
    if (k === 'who') { location.hash = '#/ldhoso/' + encodeURIComponent(el.value); return; }
    if (k === 'day') { LDAY.date = el.value; LDAY.key = ''; render(); return; }
    LD[k] = el.value; render();
  });

  /* ======================= PP2 DÙNG CHUNG PHIẾU VỚI PP1 =======================
   * Một công việc chỉ lưu một dòng (PhieuDanhGia, DanhGia) dù mở bằng PP1 hay PP2. Trang PP2 dùng lại toàn bộ phiếu PP1
   * (kê khai, danh mục, minh chứng, phản hồi, giao việc, xác nhận, gia hạn, chấm, nhận xét, lịch sử), chỉ đổi các cột của bảng:
   * ngày thực hiện, loại – mục đích – tên sản phẩm, mã, thời gian chuẩn, giờ thực tế, số lượng, điểm chuẩn, H – Q – T, điểm thực đạt, và khối a, b, c, KPI. */
  function p2Lv(t, ti, key) {
    return '<span class="p2lv">' + M.factors.map(function (f, fi) {
      var cur = (t[key] || [])[fi] || 0;
      return '<label title="' + h(f.name) + '">' + f.key + '<select data-lv="' + key + '" data-fi="' + fi + '" data-t="' + ti + '"><option value="0">–</option>' +
        [1, 2, 3, 4, 5].map(function (v) { return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + ' title="' + h(f.levels[v - 1][0]) + '">' + v + '</option>'; }).join('') + '</select></label>';
    }).join('') + '</span>';
  }
  function p2Num(t) {
    var q = Number(t.qty) || 0, s = cK(t, 's'), m = cK(t, 'm'), g = (t.code && m ? m.base : s ? s.point : 0) * q;
    return { q: q, s: s, m: m, g: Math.round(g * 1e4) / 1e4, p: m ? Math.round(m.point * q * (1 + (Number(t.mBonus) || 0) / 100) * 1e4) / 1e4 : null };
  }
  function p2Cells(t, ti, edit, mEdit, mgr, name) {
    var c = t.code ? (S.cat || []).filter(function (x) { return x.id === t.code; })[0] : null, v = p2Num(t), months = E.months;
    var td = function (label, cls, inner) { return '<td data-l="' + label + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + inner + '</td>'; };
    var hq = function (k) { return td({ H: 'Hệ số hoàn thành', Q: 'Hệ số chất lượng', T: 'Hệ số tiến độ' }[k], 'hq', mEdit ? hqtSel(t, ti, k) : (t.locked || (t[k] !== undefined && t[k] !== null && t[k] !== '' && mgr) ? '<b>' + fmt(t[k]) + '</b><div class="muted small">' + h((KPI_HQT[k].filter(function (o) { return o[0] === Number(t[k]); })[0] || ['', ''])[1]) + '</div>' : '<span class="muted">–</span>')); };
    return '<td class="center c-tt">' + (mgr ? '<label class="pick1"><input type="checkbox" data-sel="' + h(t.id) + '"' + (E.sel[t.id] ? ' checked' : '') + ' aria-label="Chọn công việc ' + (ti + 1) + '"><span>' + (ti + 1) + '</span></label>' : (ti + 1)) + '</td><td class="c-name" data-l="Nội dung công việc">' + name + '</td>' +
      td('Ngày thực hiện', '', edit ? '<input type="date" data-fld="workDate" data-t="' + ti + '" value="' + h(t.workDate || '') + '" aria-label="Ngày thực hiện">' +
        '<div class="wto no-print">đến ngày <input type="date" data-fld="workTo" data-t="' + ti + '" value="' + h(t.workTo || '') + '" min="' + h(t.workDate || '') + '" aria-label="Làm đến ngày (việc kéo dài nhiều ngày)"></div>'
        : (t.workDate ? h(fdate(t.workDate)) + (t.workTo && t.workTo > t.workDate ? ' – ' + h(fdate(t.workTo)) : '') : '<span class="muted">–</span>')) +
      td('Loại sản phẩm', '', c ? h(c.type) : edit ? '<select data-fld="product" data-t="' + ti + '" aria-label="Sản phẩm">' + opts(M.products.map(function (x) { return [x, x]; }), t.product) + '</select>' : h(t.product)) +
      td('Mục đích', '', c ? h(c.purpose) : '<span class="muted">–</span>') +
      td('Tên sản phẩm', 'c-sp', c ? h(c.name) : '<span class="muted">Việc ngoài danh mục, định mức theo 5 mức A–E</span>' + (edit && !t.isNew ? '<div class="no-print">Tự chọn mức: ' + p2Lv(t, ti, 's') + '</div>' : v.s ? '<div class="small">Tự kê: ' + h(v.s.n) + ' · ' + f4(v.s.point) + ' điểm</div>' : '')) +
      td('Mã', 'auto center', '<b>' + h(t.code || '') + '</b>') + td('Thời gian chuẩn', 'auto', h(c ? c.time : '')) +
      td('Giờ dự kiến', '', edit ? '<input type="number" min="0" max="24" step="any" data-fld="plan" data-t="' + ti + '" value="' + h(t.plan || '') + '" placeholder="kê đầu ngày" aria-label="Giờ dự kiến kê từ đầu ngày">' : (t.plan ? fmt(t.plan) : '<span class="muted">–</span>')) +
      td('Giờ thực tế', '', edit ? '<input type="number" min="0.01" step="any" data-fld="actual" data-t="' + ti + '" value="' + h(t.actual || '') + '" placeholder="số giờ" aria-label="Giờ thực tế">' : (t.actual ? fmt(t.actual) : '<span class="muted">–</span>')) +
      td('Số lượng', '', edit ? '<input type="number" min="0.01" step="any" data-fld="qty" data-t="' + ti + '" value="' + h(t.qty) + '" aria-label="Số lượng sản phẩm">' : fmt(t.qty)) +
      td('Đơn vị tính', 'auto', h(t.unit || (c ? c.unit : ''))) + td('Điểm chuẩn', 'auto num', '<b data-p2g="' + ti + '">' + (v.g ? f4(v.g) : '') + '</b>') +
      (t.code ? hq('H') + hq('Q') + hq('T') : '<td data-l="Cách chấm" class="hq" colspan="3">' + (mEdit ? 'Lãnh đạo chấm theo 5 mức A–E: ' + p2Lv(t, ti, 'm') : KPI_calc(t.m) && (t.locked || mgr) ? 'Lãnh đạo chấm theo A–E: <b>' + h(v.m ? v.m.n : '') + '</b> · ' + (v.m ? f4(v.m.point) : '') + ' điểm/đơn vị' : '<span class="muted">Chấm theo 5 mức A–E (chưa chấm)</span>') + '</td>') +
      td('Điểm thực đạt', 'auto num', '<b data-p2p="' + ti + '">' + (v.p == null || !(t.locked || mgr) ? '' : f4(v.p)) + '</b>');
  }
  /** a, b, c và KPI tính trên các việc đã được chấm của phiếu (việc theo mã dùng H, Q, T; việc chấm A–E lấy điểm lãnh đạo chấm làm điểm thực đạt). */
  function p2Live() {
    var o = { G: 0, GH: 0, GHQ: 0, GHT: 0, P: 0, n: 0, done: 0 };
    E.tasks.forEach(function (t) {
      if (t.isNew) return;
      o.n++;
      var v = p2Num(t);
      if (!t.locked || !v.m) return;
      if (t.code) { o.G += v.g; o.GH += v.g * t.H; o.GHQ += v.g * t.H * t.Q; o.GHT += v.g * t.H * t.T; o.P += v.p; }
      else { o.G += v.g; o.GH += v.p; o.GHQ += v.p; o.GHT += v.p; o.P += v.p; }
      o.done++;
    });
    return o;
  }
  function p2Abc(o) { var G = o.G; return G > 0 ? { a: o.GH / G, b: o.GHQ / G, c: o.GHT / G, kpi: (o.GH + o.GHQ + o.GHT) / G / 3 } : { a: null, b: null, c: null, kpi: null }; }
  /** Kết quả cây dưới (tổng của máy chủ trừ phần việc tự thực hiện) và tổng = việc tự thực hiện đang hiện trên màn hình + cây dưới. */
  function p2Tree(own) {
    var s = (E.d.p2 || {}), t = s.total || {}, w = s.own || {}, sub = {}, tot = {};
    ['G', 'GH', 'GHQ', 'GHT', 'P', 'n', 'done'].forEach(function (k) { sub[k] = Math.max(0, (t[k] || 0) - (w[k] || 0)); tot[k] = own[k] + sub[k]; });
    return { sub: sub, total: tot, people: s.people || 0 };
  }
  /** a, b, c và KPI: việc tự thực hiện đã chấm + kết quả của những người ở cây dưới (việc theo mã dùng H, Q, T; việc chấm A–E lấy điểm lãnh đạo chấm làm điểm thực đạt). */
  function p2KpiBlock() {
    var own = p2Live(), lead = (E.d.team || []).length > 0, tr = p2Tree(own), x = p2Abc(lead ? tr.total : own), n = own.n, done = own.done, self = E.d.owner.selfEval;
    var r = function (v) { return f4(Math.round(v * 1e4) / 1e4); }, T = lead ? tr.total : own;
    return '<div class="stats" style="margin:0 0 10px"><div class="stat"><div class="v">' + (p2Pct(x.a) || '–') + '</div><div class="l">Hệ số a · khối lượng hoàn thành</div></div>' +
      '<div class="stat"><div class="v">' + (p2Pct(x.b) || '–') + '</div><div class="l">Hệ số b · có xét chất lượng</div></div>' +
      '<div class="stat"><div class="v">' + (p2Pct(x.c) || '–') + '</div><div class="l">Hệ số c · có xét tiến độ</div></div>' +
      '<div class="stat hl"><div class="v">' + (p2Pct(x.kpi) || '–') + '</div><div class="l">KPI = trung bình của a, b, c</div><div class="x">Điểm chuẩn ' + r(T.G) + ' · thực đạt ' + r(T.P) + '</div></div></div>' +
      (lead ? '<p style="margin:0 0 6px"><b>Cách tính:</b> ' + (self ? 'việc tự thực hiện đã chấm (điểm chuẩn ' + r(own.G) + ' · thực đạt ' + r(own.P) + ' · KPI ' + (p2Pct(p2Abc(own).kpi) || '–') + ') + ' : '') + 'kết quả của ' + tr.people + ' người ở cây dưới (điểm chuẩn ' + r(tr.sub.G) + ' · thực đạt ' + r(tr.sub.P) + ' · KPI ' + (p2Pct(p2Abc(tr.sub).kpi) || '–') + ') = điểm chuẩn <b>' + r(T.G) + '</b> · thực đạt <b>' + r(T.P) + '</b>.</p>' : '') +
      (self ? '<p style="margin:0 0 12px"><b>Trạng thái:</b> ' + (!n ? 'Phiếu chưa có công việc nào.' : done === n ? 'Đã chấm đủ ' + n + ' việc.' : 'Đã chấm ' + done + '/' + n + ' việc; còn ' + (n - done) + ' việc chưa chấm. Các hệ số trên tính trên những việc đã chấm.') + '</p>' : '');
  }
  /** Thẻ "Kết quả KPI" của PP2: cùng ý tưởng với PP1 (việc tự thực hiện + kết quả cây dưới), số liệu theo cách chấm PP2. */
  function p2TeamHtml() {
    var d = E.d, team = d.team || [], o = d.owner;
    if (!team.length) return '';
    var own = p2Live(), tr = p2Tree(own), r = function (v) { return f4(Math.round(v * 1e4) / 1e4); }, pc = function (a) { return p2Pct(p2Abc(a).kpi) || '–'; };
    return '<div class="card" id="p2Team"><h2>Kết quả KPI của ' + h(o.fullName) + ' · ' + h(d.period.name) + '</h2>' +
      '<div class="stats" style="margin-bottom:14px">' +
      '<div class="stat"><div class="v">' + (o.selfEval ? r(own.P) : '–') + '</div><div class="l">Điểm thực đạt việc tự thực hiện đã được chấm</div>' + (o.selfEval ? '<div class="x">' + own.done + '/' + own.n + ' việc đã chấm · KPI ' + pc(own) + '</div>' : '') + '</div>' +
      '<div class="stat"><div class="v">' + r(tr.sub.P) + '</div><div class="l">Kết quả của ' + team.length + ' người do đồng chí phụ trách</div><div class="x">KPI ' + pc(tr.sub) + '</div></div>' +
      '<div class="stat hl"><div class="v">' + r(tr.total.P) + '</div><div class="l">Tổng điểm thực đạt · KPI ' + pc(tr.total) + '</div><div class="x">' + (d.kpi ? d.kpi.done + '/' + d.kpi.people + ' người trong phạm vi đã được đánh giá' : '') + '</div></div></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Người do đồng chí phụ trách</th><th>Cấp</th><th class="num">Số việc</th><th class="num">Điểm chuẩn việc tự thực hiện</th><th class="num">Điểm thực đạt việc tự thực hiện</th><th class="num">KPI riêng</th><th class="num">Kết quả tính cho ' + h(o.fullName) + '</th><th>Trạng thái phiếu</th></tr></thead><tbody>' +
      team.map(function (x) {
        var p = x.p2 || { own: {}, total: {} };
        return '<tr class="click" data-act="open" data-u="' + h(x.user.id) + '"><td><b>' + h(x.user.fullName) + '</b><div class="muted small">' + h(x.user.title) + ' · ' + h(unitName(x.user.unitId)) + '</div></td><td>' + h(LEVEL[x.user.level]) + '</td>' +
          '<td class="num">' + (x.taskCount || '–') + '</td><td class="num">' + r(p.own.G || 0) + '</td><td class="num">' + r(p.own.P || 0) + '</td><td class="num">' + pc(p.own) + '</td>' +
          '<td class="num"><b>' + r(p.total.P || 0) + '</b><div class="muted small">chuẩn ' + r(p.total.G || 0) + ' · KPI ' + pc(p.total) + (x.reports ? ' · gồm cả ' + x.reports + ' người cấp dưới' : '') + '</div></td><td>' + badge(x.status) + '</td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><td colspan="6" class="right">' + (o.selfEval ? 'Việc tự thực hiện ' + r(own.P) + ' + kết quả cấp dưới ' + r(tr.sub.P) + ' = ' : 'Tổng kết quả cấp dưới = ') + '</td><td class="num">' + r(tr.total.P) + '</td><td></td></tr></tfoot></table></div>' +
      '<p class="muted small" style="margin:10px 0 0">Kết quả của một người trong cây đánh giá gồm các việc tự thực hiện đã được chấm (kể cả việc cấp trên thêm) và kết quả của những người ở cây dưới. Việc nào được chấm thì được cộng ngay. Hệ số a, b, c và KPI tính trên tổng điểm chuẩn của cả phần tự thực hiện và cây dưới. Bấm vào một dòng để mở phiếu của người đó.</p></div>';
  }
  function p2Wrap(html) {
    var mgr = E.canMgr, edit = E.d.perms.canEdit, tail = mgr ? '<th class="hq">Nhận xét từng việc</th><th class="no-print hq">Chấm</th>' : edit ? '<th class="no-print"></th>' : '';
    var head = '<thead><tr><th class="c-tt">' + (mgr ? '<label class="pick1"><input type="checkbox" id="selAll" aria-label="Chọn tất cả công việc"><span>TT</span></label>' : 'TT') + '</th><th class="c-name">Nội dung công việc<div class="hint">cán bộ nhập</div></th><th>Ngày thực hiện</th><th>Loại sản phẩm</th><th>Mục đích</th><th>Tên sản phẩm</th>' +
      '<th class="auto">Mã<div class="hint">tự nhảy</div></th><th class="auto">Thời gian chuẩn</th><th>Giờ dự kiến<div class="hint">kê từ đầu ngày</div></th><th>Giờ thực tế<div class="hint">chỉ nhập số giờ</div></th><th>Số lượng</th><th class="auto">Đơn vị tính</th><th class="auto">Điểm chuẩn</th>' +
      '<th class="hq">Hệ số hoàn thành<div class="hint">lãnh đạo chọn</div></th><th class="hq">Hệ số chất lượng</th><th class="hq">Hệ số tiến độ</th><th class="auto">Điểm thực đạt</th>' + tail + '</tr></thead>';
    var foot = '<tfoot><tr><td class="c-tt"></td><td class="c-name">Tổng cộng: <span id="tCount"></span> công việc</td><td colspan="8"></td><td class="num" id="tQty"></td><td></td><td class="num" id="p2TG"></td><td colspan="3" class="right">Tổng điểm thực đạt</td><td class="num" id="p2TP"></td>' + (mgr ? '<td></td><td class="no-print"></td>' : edit ? '<td class="no-print"></td>' : '') + '</tr></tfoot>';
    return '<div id="p2Kpi">' + p2KpiBlock() + '</div>' + html.replace('<table class="tbl sheet">', '<table class="tbl sheet pp2mode">').replace(/<thead>[\s\S]*?<\/thead>/, head).replace(/<tfoot>[\s\S]*?<\/tfoot>/, foot);
  }
  /** Cập nhật điểm chuẩn, điểm thực đạt từng dòng và khối a, b, c, KPI khi đang chọn hệ số, đổi số lượng. */
  function p2Refresh() {
    if (!S.pp2 || !E) return;
    var k = document.getElementById('p2Kpi'), TG = 0, TP = 0;
    if (k) k.innerHTML = p2KpiBlock();
    var tm = document.getElementById('p2Team'); if (tm) tm.outerHTML = p2TeamHtml();
    E.tasks.forEach(function (t, ti) {
      var v = p2Num(t), g = document.querySelector('[data-p2g="' + ti + '"]'), p = document.querySelector('[data-p2p="' + ti + '"]');
      if (g) g.textContent = v.g ? f4(v.g) : '';
      if (p) p.textContent = v.p == null || !(t.locked || E.canMgr) ? '' : f4(v.p);
      TG += v.g; if (t.locked && v.p != null) TP += v.p;
    });
    var set = function (id, x) { var el = document.getElementById(id); if (el) el.textContent = f4(Math.round(x * 1e4) / 1e4); };
    set('p2TG', TG); set('p2TP', TP);
  }
  ['change', 'input'].forEach(function (evt) {
    document.addEventListener(evt, function (ev) {
      var ds = ev.target && ev.target.dataset;
      if (S.pp2 && E && ds && (ds.hqt || ds.lv || ds.help || ds.fld === 'qty')) setTimeout(p2Refresh, 0);
    });
  });

  /* ======================= ĐÁNH GIÁ KPI PP2 =======================
   * Kê khai theo ngày và chấm H – Q – T đúng cách làm của bảng tính "Hệ thống kê khai và đánh giá KPI":
   * cán bộ nhập nội dung, ngày, chọn Loại → Mục đích → Tên sản phẩm, giờ thực tế, số lượng; mã, thời gian chuẩn, đơn vị, điểm chuẩn tự nhảy;
   * lãnh đạo chọn ba hệ số; điểm thực đạt = điểm chuẩn × H × (1 + Q + T) / 3; KPI = trung bình của a, b, c và chỉ hiện khi mọi dòng đã đủ. */
  var P2 = { d: null, rows: [], list: null, sel: {} };
  function p2Set(d) { P2.d = d; P2.rows = JSON.parse(JSON.stringify(d.rows || [])); P2.rows.forEach(function (r) { r.h0 = r.H; r.q0 = r.Q; r.t0 = r.T; r.n0 = r.note || ''; }); P2.sel = {};
    // Người chấm: gài sẵn H = Q = T = 1 cho các dòng đã kê đủ mà chưa chấm; chỉ phải đổi dòng có sai sót hoặc chậm.
    if (d.perms.canScore) P2.rows.forEach(function (r) { if (r.src !== 'pp1' && !r.locked && !p2Missing(r).length && (r.H === '' || r.H == null)) { r.H = 1; r.Q = 1; r.T = 1; } }); }
  function p2Cat() { return (S.cat || []).filter(function (c) { return c.active; }); }
  function p2Pct(v) { return v == null ? '' : (v * 100).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'; }
  function p2G(r) { return r.src === 'pp1' ? Number(r.g) || 0 : r.code && Number(r.qty) > 0 ? Math.round(Number(r.std) * Number(r.qty) * 1e4) / 1e4 : 0; }
  function p2P(r) { return r.src === 'pp1' ? (r.p == null ? null : r.p) : r.H === '' || r.H == null || r.Q === '' || r.Q == null || r.T === '' || r.T == null ? null : Math.round(p2G(r) * Number(r.H) * (1 + Number(r.Q) + Number(r.T)) / 3 * 1e4) / 1e4; }
  function p2Missing(r) {
    var m = [];
    if (r.src === 'pp1') { if (!(Number(r.g) > 0)) m.push(r.code ? 'Điểm chuẩn' : 'Chưa chọn đủ A–E ở phiếu PP1'); return m; }
    if (!String(r.name || '').trim()) m.push('Nội dung'); if (!r.workDate) m.push('Ngày'); if (!r.type) m.push('Loại'); if (!r.purpose) m.push('Mục đích'); if (!r.code) m.push('Tên sản phẩm');
    if (!(Number(r.actual) > 0)) m.push('Giờ thực tế'); if (!(Number(r.qty) > 0)) m.push('Số lượng');
    return m;
  }
  /** Chuẩn hoá để so khớp: bỏ dấu, chữ thường, chỉ giữ chữ và số (như KPI_GY_ChuanHoa_ của bảng tính). */
  function p2Norm(x) { return String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim(); }
  var P2_STOP = {}; 'cua cho voi cac mot nhung nhieu theo tren duoi da dang duoc ve tai khi sau truoc khac va hoac cong viec thuc hien noi dung trong ngoai tu den tham gia don vi tinh thang nam mttq viet nam co quan ban nganh phuc vu lien quan'.split(' ').forEach(function (w) { P2_STOP[w] = 1; });
  function p2Terms(x) { var seen = {}, out = []; p2Norm(x).split(' ').forEach(function (w) { if (w.length >= 3 && !P2_STOP[w] && !seen[w]) { seen[w] = 1; out.push(w); } }); return out; }
  /** Gợi ý 5 mã sản phẩm khớp nhất với nội dung công việc (thuật toán chấm điểm của hàm KPI_GY_Tim_ trong Mã.gs của bảng tính). */
  function p2Suggest(text) {
    var q = p2Norm(text), terms = p2Terms(text), cat = p2Cat();
    if (!q || !terms.length) return [];
    var typeMatch = cat.map(function (c) { return p2Norm(c.type); }).filter(function (t) { return t && t.length > 3 && (' ' + q + ' ').indexOf(' ' + t + ' ') >= 0; }).sort(function (a, b) { return b.length - a.length; })[0] || '';
    var pairs = []; for (var i = 0; i < terms.length - 1; i++) pairs.push(terms[i] + ' ' + terms[i + 1]);
    var ranked = [];
    cat.forEach(function (c, idx) {
      var typ = p2Norm(c.type), nam = p2Norm(c.name), muc = p2Norm(c.purpose), vd = p2Norm(c.example), set = function (x) { var o = {}; p2Terms(x).forEach(function (w) { o[w] = 1; }); return o; };
      var ns = set(nam), ms = set(muc), vs = set(vd), score = 0, matched = [];
      terms.forEach(function (w) { if (ns[w]) { score += 6; matched.push(w); } else if (ms[w]) { score += 3; matched.push(w); } else if (vs[w]) { score += 1.5; matched.push(w); } });
      if (!matched.length) return;
      if (typeMatch) score += typ === typeMatch ? 18 : -20;
      pairs.forEach(function (pr) { if ((' ' + nam + ' ').indexOf(' ' + pr + ' ') >= 0) score += 5; else if ((' ' + muc + ' ').indexOf(' ' + pr + ' ') >= 0) score += 2; else if ((' ' + vd + ' ').indexOf(' ' + pr + ' ') >= 0) score += 0.5; });
      if (nam && q.indexOf(nam) >= 0) score += 16;
      ranked.push({ c: c, score: score, matched: matched.slice(0, 7), idx: idx });
    });
    ranked.sort(function (a, b) { return b.score - a.score || a.idx - b.idx; });
    return ranked.slice(0, 5);
  }
  function p2HqtSel(r, ri, k, can) {
    var cur = r[k];
    if (!can) return cur === '' || cur == null ? '<span class="muted">–</span>' : '<b>' + fmt(Number(cur)) + '</b><div class="muted small">' + h((KPI_HQT[k].filter(function (o) { return o[0] === Number(cur); })[0] || ['', ''])[1]) + '</div>';
    return '<select data-p2h="' + k + '" data-r="' + ri + '" aria-label="Hệ số ' + k + '"><option value="">– chọn –</option>' +
      KPI_HQT[k].map(function (o) { return '<option value="' + o[0] + '"' + (cur !== '' && cur != null && Number(cur) === o[0] ? ' selected' : '') + '>' + fmt(o[0]) + ' · ' + h(o[1]) + '</option>'; }).join('') + '</select>';
  }
  function p2RowHtml(r, ri) {
    var d = P2.d, old = r.src === 'pp1', edit = (d.perms.canEdit && !r.locked && !old) || (d.perms.canScore && !!r.isNew), mgr = d.perms.canScore, cat = p2Cat(), g = p2G(r), p = p2P(r), miss = p2Missing(r);
    var pp1Link = '#/' + (d.owner.id === S.user.id ? 'tudanhgia' : 'phieu/' + encodeURIComponent(d.owner.id));
    var types = [], seenT = {}; cat.forEach(function (c) { if (!seenT[c.type]) { seenT[c.type] = 1; types.push(c.type); } });
    var purposes = [], seenP = {}; cat.forEach(function (c) { if (c.type === r.type && !seenP[c.purpose]) { seenP[c.purpose] = 1; purposes.push(c.purpose); } });
    var prods = cat.filter(function (c) { return c.type === r.type && c.purpose === r.purpose; });
    var cur = r.code ? (S.cat || []).filter(function (c) { return c.id === r.code; })[0] : null;
    var td = function (label, cls, inner) { return '<td data-l="' + label + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + inner + '</td>'; };
    var tags = (r.isNew ? '<span class="badge b-amber">Việc mới, chưa giao</span>' : '') + (r.asg ? '<span class="badge b-purple">Lãnh đạo giao</span>' : '') + (r.deadline ? '<span class="badge b-gray">Hạn ' + h(fdate(r.deadline)) + '</span>' : '') + (old ? '<a class="badge b-purple no-print" href="' + pp1Link + '" title="Việc này kê ở phiếu PP1; sửa và chấm tại phiếu PP1">Kê ở phiếu PP1 ›</a>' : '') + (r.locked ? '<span class="badge b-green">🔒 Đã chấm' + (r.at ? ' ' + h(String(r.at).slice(0, 5)) : '') + (r.byName ? ' · ' + h(r.byName) : '') + '</span>' : miss.length ? '<span class="badge b-amber">Thiếu: ' + h(miss.join(', ')) + '</span>' : '<span class="badge b-blue">Đủ, chờ chấm</span>');
    return '<tr data-p2row="' + ri + '"' + (r.locked ? ' class="locked"' : '') + '>' +
      td('TT', 'c-tt center', (mgr && !old ? '<label class="pick1"><input type="checkbox" data-p2sel="' + ri + '"' + (P2.sel[ri] ? ' checked' : '') + ' aria-label="Chọn dòng ' + (ri + 1) + '"><span>' + (ri + 1) + '</span></label>' : String(ri + 1))) +
      td('Nội dung công việc', 'c-name', (edit ? '<textarea rows="3" data-p2f="name" data-r="' + ri + '" placeholder="Ghi rõ việc đã làm, ví dụ: Tham mưu công văn góp ý dự thảo kế hoạch…">' + h(r.name || '') + '</textarea>' +
        '<div class="flow no-print"><button type="button" class="btn sm" data-act="p2Sug" data-r="' + ri + '">Gợi ý mã từ nội dung</button><input type="url" data-p2f="link" data-r="' + ri + '" value="' + h(r.link || '') + '" placeholder="Đường dẫn minh chứng (không bắt buộc)" style="flex:1 1 160px"></div>'
        : '<div class="tname">' + h(r.name) + '</div>' + (r.link ? '<a class="small" href="' + h(r.link) + '" target="_blank" rel="noopener">Minh chứng</a>' : '')) +
        (mgr && r.isNew ? '<div class="flow no-print"><label class="small">Hạn hoàn thành <input type="date" data-p2f="deadline" data-r="' + ri + '" value="' + h(r.deadline || '') + '"></label></div>' : '') +
        '<div class="tags">' + tags + '</div>' + (!mgr && r.note ? '<div class="mnote"><b>Nhận xét của lãnh đạo:</b> ' + h(r.note) + '</div>' : '')) +
      td('Ngày thực hiện', '', edit ? '<input type="date" data-p2f="workDate" data-r="' + ri + '" value="' + h(r.workDate || '') + '" min="' + h(d.period.startDate || '') + '" max="' + h(d.period.endDate || '') + '">' : h(fdate(r.workDate))) +
      td('Loại sản phẩm', '', edit ? '<select data-p2c="type" data-r="' + ri + '"><option value="">– chọn –</option>' + opts(types.map(function (x) { return [x, x]; }), r.type) + '</select>' : h(r.type)) +
      td('Mục đích', '', edit ? '<select data-p2c="purpose" data-r="' + ri + '"' + (r.type ? '' : ' disabled') + '><option value="">– chọn –</option>' + opts(purposes.map(function (x) { return [x, x]; }), r.purpose) + '</select>' : h(r.purpose)) +
      td('Tên sản phẩm', 'c-sp', (edit ? '<select data-p2c="code" data-r="' + ri + '"' + (r.purpose ? '' : ' disabled') + '><option value="">– chọn –</option>' + opts(prods.map(function (c) { return [c.id, c.name]; }), r.code) + '</select>' : h(r.spName || (cur ? cur.name : ''))) +
        (cur && cur.example ? '<div class="no-print"><a role="button" style="cursor:pointer" class="small" data-act="p2Ex" data-r="' + ri + '">Xem ví dụ sản phẩm</a></div>' : '')) +
      td('Mã', 'auto center', '<b>' + h(r.code || '') + '</b>') + td('Thời gian chuẩn', 'auto', h(cur ? cur.time : r.timeStd || '')) +
      td('Giờ dự kiến', '', edit ? '<input type="number" min="0" max="24" step="any" data-p2f="plan" data-r="' + ri + '" value="' + h(r.plan === '' || r.plan == null ? '' : r.plan) + '" placeholder="kê đầu ngày">' : (r.plan ? fmt(r.plan) : '<span class="muted">–</span>')) +
      td('Giờ thực tế', '', edit ? '<input type="number" min="0.01" step="any" data-p2f="actual" data-r="' + ri + '" value="' + h(r.actual === '' || r.actual == null ? '' : r.actual) + '" placeholder="số giờ">' : fmt(r.actual)) +
      td('Số lượng', '', edit ? '<input type="number" min="0.01" step="any" data-p2f="qty" data-r="' + ri + '" value="' + h(r.qty === '' || r.qty == null ? '' : r.qty) + '">' : fmt(r.qty)) +
      td('Đơn vị tính', 'auto', h(cur ? cur.unit : r.unit || '')) + td('Điểm chuẩn', 'auto num', '<b data-p2g="' + ri + '">' + (g ? f4(g) : '') + '</b>') +
      (old && r.ae ? '<td data-l="Cách chấm" class="hq" colspan="3">' + (r.locked ? 'Lãnh đạo chấm theo 5 mức A–E ở phiếu PP1' + (r.n ? ' · ' + h(r.n) : '') : '<span class="muted">Chấm theo 5 mức A–E ở phiếu PP1 (chưa chấm)</span>') + '</td>' :
        td('H – hoàn thành', 'hq', p2HqtSel(r, ri, 'H', mgr && !old)) + td('Q – chất lượng', 'hq', p2HqtSel(r, ri, 'Q', mgr && !old)) + td('T – tiến độ', 'hq', p2HqtSel(r, ri, 'T', mgr && !old))) +
      td('Điểm thực đạt', 'auto num', '<b data-p2p="' + ri + '">' + (p == null ? '' : f4(p)) + '</b>') +
      (mgr ? td('Nhận xét, lý do', 'c-note', old ? (r.note ? h(r.note) : '') + '<div class="no-print"><a class="small" href="' + pp1Link + '">Mở phiếu PP1 để chấm việc này</a></div>' : '<textarea rows="2" data-p2f="note" data-r="' + ri + '" placeholder="Bắt buộc khi H, Q hoặc T dưới 1">' + h(r.note || '') + '</textarea>' +
        '<div class="flow no-print">' + (r.isNew ? '<button type="button" class="btn sm danger" data-act="p2Del" data-r="' + ri + '">Bỏ dòng</button>' :
          '<button type="button" class="btn sm ok" data-act="p2ScoreOne" data-r="' + ri + '">' + (r.locked ? 'Lưu sửa điểm' : 'Chấm điểm') + '</button>' +
          (r.locked ? '<button type="button" class="btn sm warn" data-act="p2Open" data-r="' + ri + '">Bỏ chấm, trả lại</button>' : r.asg === S.user.id ? '<button type="button" class="btn sm danger" data-act="p2Drop" data-r="' + ri + '">Rút việc</button>' : '')) + '</div>') : '') +
      (d.perms.canEdit ? td('', 'no-print center', old ? '<a class="btn sm" href="' + pp1Link + '">Sửa ở PP1</a>' : edit ? '<button type="button" class="btn sm danger" data-act="p2Del" data-r="' + ri + '">Xoá</button>' : '') : '') + '</tr>';
  }
  function p2TableHtml() {
    var d = P2.d, mgr = d.perms.canScore;
    return '<div class="tbl-wrap p2w"><table class="tbl p2t"><thead><tr><th>' + (mgr ? '<label class="pick1"><input type="checkbox" id="p2SelAll" aria-label="Chọn tất cả các dòng"><span>TT</span></label>' : 'TT') + '</th><th>Nội dung công việc<div class="hint">cán bộ nhập</div></th><th>Ngày thực hiện</th><th>Loại sản phẩm</th><th>Mục đích</th><th>Tên sản phẩm</th>' +
      '<th class="auto">Mã<div class="hint">tự nhảy</div></th><th class="auto">Thời gian chuẩn</th><th>Giờ dự kiến<div class="hint">kê từ đầu ngày</div></th><th>Giờ thực tế<div class="hint">chỉ nhập số giờ</div></th><th>Số lượng</th><th class="auto">Đơn vị tính</th><th class="auto">Điểm chuẩn</th>' +
      '<th class="hq">Hệ số hoàn thành<div class="hint">lãnh đạo chọn</div></th><th class="hq">Hệ số chất lượng</th><th class="hq">Hệ số tiến độ</th><th class="auto">Điểm thực đạt</th>' + (mgr ? '<th class="hq">Nhận xét, lý do</th>' : '') + (d.perms.canEdit ? '<th class="no-print"></th>' : '') + '</tr></thead><tbody>' +
      (P2.rows.map(p2RowHtml).join('') || '<tr><td colspan="19" class="muted center">Chưa có dòng kê khai nào.</td></tr>') + '</tbody></table></div>';
  }
  function p2KpiHtml() {
    var sm = P2.d.sum;
    return '<div class="card"><h2>Bảng tính KPI</h2><div class="stats" style="margin-bottom:10px">' +
      '<div class="stat"><div class="v">' + (p2Pct(sm.a) || '–') + '</div><div class="l">Hệ số a · khối lượng hoàn thành</div></div>' +
      '<div class="stat"><div class="v">' + (p2Pct(sm.b) || '–') + '</div><div class="l">Hệ số b · có xét chất lượng</div></div>' +
      '<div class="stat"><div class="v">' + (p2Pct(sm.c) || '–') + '</div><div class="l">Hệ số c · có xét tiến độ</div></div>' +
      '<div class="stat hl"><div class="v">' + (p2Pct(sm.kpi) || '–') + '</div><div class="l">KPI = trung bình của a, b, c</div><div class="x">Điểm chuẩn ' + f4(sm.G) + ' · thực đạt ' + f4(sm.P) + '</div></div></div>' +
      (function () {
        var st = P2.d.stats || {}, over = st.workHours && st.stdHours > st.workHours;
        return '<div class="stats" style="margin-bottom:10px"><div class="stat"><div class="v">' + sm.rows + '</div><div class="l">Tổng số dòng công việc</div><div class="x">' + (st.fromPp1 || 0) + ' dòng kê ở PP1 · ' + (st.assigned || 0) + ' việc lãnh đạo giao</div></div>' +
          '<div class="stat s-done"><div class="v">' + sm.done + '</div><div class="l">Dòng đã chấm</div></div>' +
          '<div class="stat"><div class="v">' + sm.wait + '</div><div class="l">Dòng chờ chấm</div></div>' +
          '<div class="stat s-none"><div class="v">' + sm.lack + '</div><div class="l">Dòng kê khai thiếu</div></div>' +
          '<div class="stat"><div class="v">' + fmt(st.stdHours || 0) + ' giờ</div><div class="l">Giờ chuẩn quy đổi của phiếu</div><div class="x">quỹ giờ làm việc của kỳ: ' + fmt(st.workHours || 0) + ' giờ' + (over ? ' · <b>vượt quỹ giờ, cần kiểm tra</b>' : '') + '</div></div>' +
          '<div class="stat"><div class="v">' + fmt(st.actHours || 0) + ' giờ</div><div class="l">Giờ thực tế đã kê (các dòng PP2)</div></div></div>';
      })() +
      '<p style="margin:0"><b>Trạng thái:</b> ' + h(sm.status) + (sm.issues.length ? ' <a role="button" style="cursor:pointer" data-act="p2Why">Kiểm tra vì sao KPI chưa hiện</a>' : '') + '</p>' +
      '<p class="muted small" style="margin:6px 0 0">Số liệu tính theo lần lưu gần nhất. KPI chỉ hiện khi mọi dòng đã kê đủ và đã được chấm đủ H, Q, T.</p></div>';
  }
  function p2Pp1Html() {
    var x = P2.d.pp1, o = P2.d.owner;
    if (!x || !x.rows.length) return '<div class="card"><h2>Kết quả theo PP1 trong cùng kỳ</h2><p class="muted" style="margin:0">Kỳ này ' + (o.id === S.user.id ? 'anh/chị' : h(o.fullName)) + ' chưa có phiếu theo PP1.</p></div>';
    return '<div class="card"><h2>Kết quả theo PP1 trong cùng kỳ (chỉ xem để đối chiếu)</h2><div class="stats" style="margin-bottom:10px"><div class="stat"><div class="v">' + f4(x.G) + '</div><div class="l">Điểm giao chuẩn đã xác nhận (G)</div></div>' +
      '<div class="stat s-done"><div class="v">' + f4(x.P) + '</div><div class="l">Điểm thực đạt (P)</div></div><div class="stat hl"><div class="v">' + (p2Pct(x.kpi) || '–') + '</div><div class="l">Tỷ lệ KPI theo PP1 = P / G</div></div></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>TT</th><th>Công việc</th><th>Mã</th><th class="num">Số lượng</th><th>Mức N</th><th class="num">Điểm giao</th><th>H · Q · T</th><th class="num">Điểm thực đạt</th><th>Tình trạng</th></tr></thead><tbody>' +
      x.rows.map(function (t, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + h(t.name) + (t.note ? '<div class="muted small">' + h(t.note) + '</div>' : '') + '</td><td>' + h(t.code || '–') + '</td><td class="num">' + fmt(t.qty) + '</td><td>' + h(t.n || '') + '</td><td class="num">' + f4(t.g) + '</td>' +
          '<td class="nowrap">' + (t.H == null ? '<span class="muted">chấm theo A–E</span>' : fmt(t.H) + ' · ' + fmt(t.Q) + ' · ' + fmt(t.T)) + '</td><td class="num"><b>' + (t.p == null ? '' : f4(t.p)) + '</b></td><td>' + (t.locked ? '<span class="badge b-green">Đã chấm</span>' : '<span class="badge b-gray">Chưa chấm</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="muted small" style="margin:8px 0 0">Số liệu lấy trực tiếp từ phiếu PP1, không sao chép. Mở phiếu PP1: <a href="#/' + (o.id === S.user.id ? 'tudanhgia' : 'phieu/' + encodeURIComponent(o.id)) + '">xem phiếu</a>.</p></div>';
  }
  function p2Html() {
    var d = P2.d, o = d.owner, mine = o.id === S.user.id, p = d.perms;
    var banner = p.canEdit ? '' : p.canScore ? '<div class="banner blue">Anh/chị là người chấm. Các dòng đã kê đủ được gài sẵn H = Q = T = 1; chỉ đổi dòng có sai sót hoặc chậm (hệ số dưới 1 phải ghi lý do). Tích đầu dòng rồi bấm “Xác nhận, chấm điểm các việc đã chọn”, hoặc bấm “Chấm điểm” ở cuối từng dòng. Dòng đã chấm vẫn sửa được.</div>' :
      mine ? '<div class="banner amber">Kỳ này đã chốt nhập hoặc tài khoản không tự kê, nên chỉ xem được.</div>' : '';
    return (mine ? '' : '<p class="no-print"><a href="#/pp2duyet">‹ Quay lại danh sách</a></p>') +
      '<div class="card"><h2>' + h(o.fullName) + '</h2><div class="muted">' + h(o.title || '') + ' · ' + h(unitName(o.unitId)) + ' · ' + h(d.period.name) + '</div>' +
      '<div class="muted small">Người phụ trách đánh giá: <b>' + h(d.managerName || 'chưa khai') + '</b></div></div>' + banner +
      (p.canEdit ? '<details class="card guide no-print"' + (P2.rows.length ? '' : ' open') + '><summary>Cách kê khai theo PP2</summary><ol><li>Ghi <b>nội dung công việc</b> và <b>ngày thực hiện</b>.</li><li>Bấm <b>Gợi ý mã từ nội dung</b>, hoặc tự chọn lần lượt <b>Loại sản phẩm → Mục đích → Tên sản phẩm</b>. Mã, thời gian chuẩn, đơn vị tính và điểm chuẩn tự nhảy.</li>' +
        '<li>Nhập <b>giờ thực tế</b> (chỉ số giờ, ví dụ 0,5 hoặc 2) và <b>số lượng</b>.</li><li>Bấm <b>Lưu kê khai</b>. Lãnh đạo trực tiếp sẽ chấm H, Q, T; dòng đã chấm bị khoá.</li></ol></details>' : '') +
      p2KpiHtml() + '<div class="card"><h2>Bảng kê khai' + (p.canScore ? ' và chấm H – Q – T' : '') + '</h2><div id="p2Box">' + p2TableHtml() + '</div>' +
      '<div class="actions no-print" style="margin-top:12px">' + (p.canEdit ? '<button class="btn" data-act="p2Add">＋ Thêm dòng</button><button class="btn primary" data-act="p2Save">Lưu kê khai</button>' : '') +
      (p.canScore ? '<button class="btn ok" data-act="p2Score">Xác nhận, chấm điểm các việc đã chọn</button><button class="btn primary" data-act="p2Assign">Giao việc mới (chưa chấm)</button>' +
        '<button class="btn warn" data-act="p2OpenSel">Gửi nhận xét, cho sửa lại</button><button class="btn" data-act="p2AddM">＋ Thêm việc giao cho cán bộ</button>' : '') + '</div>' +
      (P2.rows.some(function (r) { return r.src === 'pp1'; }) ? '<p class="muted small" style="margin:10px 0 0">Các dòng có nhãn “Kê ở phiếu PP1” là công việc đã kê theo PP1 trong cùng kỳ, được tính chung vào bảng này. Muốn sửa hoặc chấm các dòng đó thì mở phiếu PP1.</p>' : '') + '</div>';
  }
  function p2Redraw() { var b = document.getElementById('p2Box'); if (b) b.innerHTML = p2TableHtml(); }
  function p2ListHtml() {
    var rows = P2.list.rows.slice().sort(function (a, b) { return (b.wait - a.wait) || a.user.fullName.localeCompare(b.user.fullName, 'vi'); });
    var wait = rows.reduce(function (n, r) { return n + r.wait; }, 0), ready = rows.filter(function (r) { return r.kpi != null; }).length;
    var sum = function (k) { return rows.reduce(function (n, r) { return n + (Number(r[k]) || 0); }, 0); }, tG = sum('G'), tP = sum('P'), tRows = sum('rows'), tDone = sum('done'), tLack = sum('lack'), tAsg = sum('assigned');
    return '<div class="stats"><div class="stat hl"><div class="v">' + rows.length + '</div><div class="l">Người trong danh sách</div></div><div class="stat"><div class="v">' + wait + '</div><div class="l">Dòng đang chờ chấm H, Q, T</div></div>' +
      '<div class="stat s-done"><div class="v">' + ready + '</div><div class="l">Người đã có KPI</div></div>' +
      '<div class="stat"><div class="v">' + tRows + '</div><div class="l">Tổng số dòng công việc</div><div class="x">' + tDone + ' đã chấm · ' + tLack + ' kê thiếu · ' + tAsg + ' việc đã giao</div></div>' +
      '<div class="stat"><div class="v">' + f4(Math.round(tG * 1e4) / 1e4) + '</div><div class="l">Tổng điểm chuẩn đã chấm (G)</div></div>' +
      '<div class="stat"><div class="v">' + f4(Math.round(tP * 1e4) / 1e4) + '</div><div class="l">Tổng điểm thực đạt (P)</div><div class="x">' + (tG > 0 ? 'bình quân ' + p2Pct(tP / tG) : '') + '</div></div></div>' +
      '<div class="card"><h2>Đánh giá cấp dưới theo PP2 · ' + h(P2.list.period.name) + '</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Họ tên</th><th>Đơn vị</th><th class="num">Số dòng</th><th class="num">Đã chấm</th><th class="num">Chờ chấm</th><th class="num">Kê thiếu</th><th class="num">Việc giao</th><th class="num">Điểm chuẩn</th><th class="num">Thực đạt</th><th class="num">Giờ chuẩn</th><th class="num">Giờ thực tế</th>' +
      '<th class="num">a</th><th class="num">b</th><th class="num">c</th><th class="num">KPI</th><th>Trạng thái</th></tr></thead><tbody>' +
      (rows.map(function (r) {
        return '<tr class="click" data-act="p2Go" data-u="' + h(r.user.id) + '"><td><b>' + h(r.user.fullName) + '</b><div class="muted small">' + h(r.user.title || '') + '</div></td><td>' + h(unitName(r.user.unitId)) + '</td><td class="num">' + r.rows + '</td><td class="num">' + r.done + '</td>' +
          '<td class="num">' + (r.wait ? '<span class="badge b-amber">' + r.wait + '</span>' : 0) + '</td><td class="num">' + r.lack + '</td><td class="num">' + (r.assigned || 0) + '</td><td class="num">' + f4(r.G) + '</td><td class="num">' + f4(r.P) + '</td><td class="num"' + (P2.list.workHours && r.stdHours > P2.list.workHours ? ' style="color:var(--red);font-weight:700" title="Vượt quỹ giờ của kỳ"' : '') + '>' + fmt(r.stdHours || 0) + '</td><td class="num">' + fmt(r.actHours || 0) + '</td><td class="num">' + p2Pct(r.a) + '</td><td class="num">' + p2Pct(r.b) + '</td><td class="num">' + p2Pct(r.c) + '</td><td class="num"><b>' + p2Pct(r.kpi) + '</b></td><td class="small">' + h(r.rows ? r.status : 'Chưa kê khai') + '</td></tr>';
      }).join('') || '<tr><td colspan="16" class="muted">Anh/chị chưa phụ trách đánh giá ai.</td></tr>') + '</tbody></table></div><p class="muted small" style="margin:8px 0 0">Bấm vào một dòng để mở bảng kê khai của người đó và chấm H, Q, T.</p></div>';
  }
  function p2ApplyCode(r, code) {
    var c = (S.cat || []).filter(function (x) { return x.id === code; })[0];
    if (!c) { r.code = ''; r.spName = ''; r.std = 0; r.unit = ''; r.timeStd = ''; return; }
    r.type = c.type; r.purpose = c.purpose; r.code = c.id; r.spName = c.name; r.std = Number(c.point) || 0; r.unit = c.unit; r.timeStd = c.time;
  }
  document.addEventListener('input', function (ev) {
    var el = ev.target;
    if (!P2.d || !el.dataset || !el.dataset.p2f) return;
    var r = P2.rows[+el.dataset.r]; if (!r) return;
    r[el.dataset.p2f] = el.value;
    if (el.dataset.p2f === 'qty') { var g = p2G(r), gb = document.querySelector('[data-p2g="' + el.dataset.r + '"]'); if (gb) gb.textContent = g ? f4(g) : ''; }
  });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (!P2.d || !el.dataset) return;
    if (el.id === 'p2SelAll') { P2.rows.forEach(function (x, i) { if (x.src !== 'pp1') P2.sel[i] = el.checked; }); document.querySelectorAll('input[data-p2sel]').forEach(function (c) { c.checked = el.checked; }); return; }
    if (el.dataset.p2sel !== undefined) { P2.sel[+el.dataset.p2sel] = el.checked; return; }
    var r = P2.rows[+el.dataset.r]; if (!r) return;
    if (el.dataset.p2c) {
      if (el.dataset.p2c === 'type') { r.type = el.value; r.purpose = ''; p2ApplyCode(r, ''); }
      else if (el.dataset.p2c === 'purpose') { r.purpose = el.value; p2ApplyCode(r, ''); }
      else p2ApplyCode(r, el.value);
      p2Redraw();
    } else if (el.dataset.p2sel !== undefined) { P2.sel[+el.dataset.p2sel] = el.checked;
    } else if (el.dataset.p2h) {
      r[el.dataset.p2h] = el.value === '' ? '' : Number(el.value);
      if (el.dataset.p2h === 'Q' && r.Q === 0) r.H = 0;
      p2Redraw();
    } else if (el.dataset.p2f && (el.dataset.p2f === 'workDate' || el.dataset.p2f === 'actual' || el.dataset.p2f === 'plan' || el.dataset.p2f === 'qty')) p2Redraw();
  });

  /* ---------- Trợ giúp chấm H, Q, T đúng Báo cáo thí điểm KPI ---------- */
  var HELP_Q = [['1|', 'Đạt yêu cầu'], ['0.8|Có lỗi chính tả ở lần trình chính thức thứ nhất', '0,8 · Có lỗi chính tả ở lần trình chính thức thứ nhất'],
    ['0.8|Sai thể thức thuộc trách nhiệm người soạn thảo', '0,8 · Sai thể thức thuộc trách nhiệm người soạn thảo'], ['0.8|Thiếu nội dung cơ bản cần bổ sung', '0,8 · Thiếu nội dung cơ bản, không phải làm lại phần lớn'],
    ['0.5|Lần trình chính thức thứ hai vẫn còn lỗi chính tả', '0,5 · Lần trình chính thức thứ hai vẫn còn lỗi chính tả'], ['0.5|Sai nội dung nghiêm trọng, phải làm lại từ 50% dự thảo', '0,5 · Sai nội dung nghiêm trọng, phải làm lại từ 50% dự thảo'],
    ['0|Sản phẩm không sử dụng được, không được chấp nhận', '0 · Sản phẩm không sử dụng được, không được chấp nhận (H cũng bằng 0)']];
  var HELP_T = [['auto|', 'Tính theo hạn và ngày hoàn thành'], ['1|Chậm do nguyên nhân khách quan, không trừ điểm tiến độ', '1 · Chậm do nguyên nhân khách quan (không trừ)'],
    ['0.8|Chậm dưới 01 ngày làm việc do chủ quan', '0,8 · Chậm dưới 01 ngày làm việc do chủ quan'], ['0.5|Chậm từ 01 đến dưới 02 ngày làm việc do chủ quan', '0,5 · Chậm từ 01 đến dưới 02 ngày làm việc do chủ quan'],
    ['0|Chậm từ 02 ngày làm việc trở lên do chủ quan', '0 · Chậm từ 02 ngày làm việc trở lên do chủ quan']];
  function hqHelpHtml(t, ti) {
    return '<details class="tx mg hq no-print" style="display:block"><summary><b>Trợ giúp chấm đúng quy định</b></summary>' +
      '<label>Số lượng được chấp nhận (giao ' + fmt(t.qty) + ')<input type="number" min="0" step="any" data-help="acc" data-t="' + ti + '" placeholder="' + h(t.qty) + '"></label>' +
      '<label>Tình trạng chất lượng<select data-help="q" data-t="' + ti + '"><option value="">– chọn –</option>' + opts(HELP_Q, '') + '</select></label>' +
      '<label>Tình trạng tiến độ<select data-help="t" data-t="' + ti + '"><option value="">– chọn –</option>' + opts(HELP_T, '') + '</select></label>' +
      '<div class="muted small">H tính theo số lượng đã hoàn thành và được chấp nhận, không theo ước lượng của cán bộ. Mỗi sản phẩm chỉ một mức Q theo lỗi nặng nhất; sửa văn phong, bố cục không tính là lỗi. Việc không có hạn hoặc chậm do khách quan thì T = 1. Sản phẩm thiếu sót nhưng đã được chấp nhận vẫn tính đủ H, phần thiếu sót trừ ở Q.</div></details>';
  }
  function addNote(t, text) { if (text && String(t.note || '').indexOf(text) < 0) t.note = (t.note ? String(t.note).replace(/\s+$/, '') + '. ' : '') + text; }
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (!E || !el.dataset || !el.dataset.help) return;
    var t = E.tasks[+el.dataset.t], v = el.value;
    if (!t || v === '') return;
    if (el.dataset.help === 'acc') {
      var r = Number(v) / (Number(t.qty) || 1);
      if (!(r >= 0)) return;
      t.H = r >= 1 ? 1 : r >= 0.8 ? 0.8 : r >= 0.6 ? 0.5 : 0;
      if (r < 1) addNote(t, 'Được chấp nhận ' + fmt(Number(v)) + '/' + fmt(t.qty) + ' (' + Math.round(r * 100) + '%)');
    } else {
      var p = v.split('|'), k = el.dataset.help === 'q' ? 'Q' : 'T';
      t[k] = p[0] === 'auto' ? suggestT(t) : Number(p[0]);
      if (k === 'Q' && t.Q === 0) t.H = 0;
      addNote(t, p[1]);
    }
    redrawTable();
    toast('Đã đặt H = ' + fmt(t.H) + ', Q = ' + fmt(t.Q) + ', T = ' + fmt(t.T) + '. Kiểm tra lại rồi bấm Xác nhận.');
  });

  /* ---------- Trang Giao việc: giao việc mới và theo dõi tiến độ, cảnh báo ---------- */
  var GV = { d: null, lv: '', who: '', q: '', pick: {}, by: '', unit: '' };
  var GV_LV = { late: ['Quá hạn', 'b-red'], soon: ['Sắp đến hạn', 'b-amber'], ok: ['Trong hạn', 'b-green'], nodl: ['Chưa đặt hạn', 'b-gray'], wait: ['Chờ xác nhận', 'b-amber'], fb: ['Có phản hồi', 'b-amber'], review: ['Chờ đánh giá', 'b-blue'], done: ['Đã đánh giá', 'b-green'] };
  function gvDays(a, b) { return Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000); }
  /** Mức cảnh báo của một việc đã giao. */
  function gvLevel(t) {
    var today = GV.d.today;
    if (t.locked) return { k: 'done', x: '' };
    if (t.acc === 'fb') return { k: 'fb', x: '' };
    if (t.doneDate || (t.progress != null && t.progress >= 100)) return { k: 'review', x: t.deadline && t.doneDate && t.doneDate > t.deadline ? 'xong chậm ' + gvDays(t.doneDate, t.deadline) + ' ngày' : '' };
    if (t.deadline && t.deadline < today) return { k: 'late', x: gvDays(today, t.deadline) + ' ngày' };
    if (t.acc === 'cho') return { k: 'wait', x: '' };
    if (!t.deadline) return { k: 'nodl', x: '' };
    var left = gvDays(t.deadline, today);
    return left <= 2 ? { k: 'soon', x: left === 0 ? 'hôm nay' : 'còn ' + left + ' ngày' } : { k: 'ok', x: 'còn ' + left + ' ngày' };
  }
  function assignHtml(tab) {
    tab = tab === 'moi' ? 'moi' : 'theodoi';
    var tabs = '<div class="tabs"><button data-act="gvTab" data-t="theodoi" class="' + (tab === 'theodoi' ? 'on' : '') + '">Theo dõi tiến độ</button><button data-act="gvTab" data-t="moi" class="' + (tab === 'moi' ? 'on' : '') + '">Giao việc mới</button></div>';
    return tabs + (tab === 'moi' ? assignFormHtml() : '<div id="gvBody">' + assignBoardHtml() + '</div>');
  }
  function assignBoardHtml() {
    var d = GV.d, out = d.tasks.filter(function (t) { return t.dir === 'out'; }), inn = d.tasks.filter(function (t) { return t.dir === 'in'; }), cnt = {};
    out.forEach(function (t) { t.lv = gvLevel(t); cnt[t.lv.k] = (cnt[t.lv.k] || 0) + 1; });
    inn.forEach(function (t) { t.lv = gvLevel(t); });
    var keys = ['late', 'soon', 'ok', 'nodl', 'wait', 'fb', 'review', 'done'], openN = out.length - (cnt.done || 0);
    var tiles = '<div class="stats"><div class="stat hl"><div class="v">' + out.length + '</div><div class="l">' + (d.admin ? 'Việc đã giao toàn cơ quan trong kỳ' : 'Việc tôi đã giao trong kỳ') + '</div><div class="x">' + openN + ' việc chưa đánh giá</div></div>' +
      '<div class="stat s-none"><div class="v">' + (cnt.late || 0) + '</div><div class="l">Quá hạn</div></div><div class="stat"><div class="v">' + (cnt.soon || 0) + '</div><div class="l">Sắp đến hạn (trong 2 ngày)</div></div>' +
      '<div class="stat"><div class="v">' + ((cnt.wait || 0) + (cnt.fb || 0)) + '</div><div class="l">Chờ xác nhận / có phản hồi</div></div>' +
      '<div class="stat"><div class="v">' + (cnt.review || 0) + '</div><div class="l">Đã báo xong, chờ đánh giá</div></div><div class="stat s-done"><div class="v">' + (cnt.done || 0) + '</div><div class="l">Đã đánh giá</div></div></div>';
    var chart = colsHtml(keys.map(function (k) { return { label: GV_LV[k][0], v: cnt[k] || 0, attrs: 'data-act="gvLv" data-k="' + k + '"', on: GV.lv === k, title: 'Bấm để lọc: ' + GV_LV[k][0] }; }));
    var people = {}; out.forEach(function (t) { people[t.userId] = d.names[t.userId] || t.userId; });
    var q = GV.q.trim().toLowerCase();
    var givers = {}; out.forEach(function (t) { givers[t.by] = d.names[t.by] || t.by; });
    var uok = d.admin && GV.unit ? useUnitIds(GV.unit) : null;
    var rows = out.filter(function (t) { return (!GV.lv || t.lv.k === GV.lv) && (!GV.who || t.userId === GV.who) && (!GV.by || t.by === GV.by) && (!uok || uok[d.unitOf[t.userId]]) && (!q || (t.name + ' ' + t.code + ' ' + (d.names[t.userId] || '')).toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return keys.indexOf(a.lv.k) - keys.indexOf(b.lv.k) || (a.deadline || '9999').localeCompare(b.deadline || '9999'); });
    var bar = function (t) { var p = t.locked ? (t.progress == null ? 100 : t.progress) : t.progress == null ? (t.doneDate ? 100 : 0) : t.progress; return '<div class="gvbar"><i style="width:' + Math.max(0, Math.min(100, p)) + '%"></i></div><div class="muted small">' + p + '%' + (t.doneDate ? ' · xong ' + h(fdate(t.doneDate)) : '') + '</div>'; };
    var row = function (t, mineIn) {
      var who = mineIn ? (d.names[t.by] || t.by) : (d.names[t.userId] || t.userId);
      return '<tr><td><b>' + h(who) + '</b>' + (d.admin && !mineIn ? '<div class="muted small">' + h(unitName(d.unitOf[t.userId]) || '') + '<br>Người giao: ' + h(d.names[t.by] || t.by) + '</div>' : '') + '</td><td>' + (t.code ? '<span class="badge b-gray">' + h(t.code) + '</span> ' : '') + h(t.name) + '<div class="muted small">Số lượng ' + fmt(t.qty) + (t.unit ? ' ' + h(t.unit) : '') + (t.src ? ' · nối tiếp' : '') + (t.ext ? ' · đã gia hạn ' + t.ext + ' lần' : '') + '</div></td>' +
        '<td class="nowrap">' + (t.deadline ? h(fdate(t.deadline)) : '<span class="muted">–</span>') + '</td><td style="min-width:120px">' + bar(t) + '</td>' +
        '<td><span class="badge ' + GV_LV[t.lv.k][1] + '">' + GV_LV[t.lv.k][0] + '</span>' + (t.lv.x ? '<div class="muted small">' + h(t.lv.x) + '</div>' : '') + '</td>' +
        '<td class="nowrap">' + (t.locked ? 'H ' + h(fmt(Number(t.h))) + ' · Q ' + h(fmt(Number(t.q))) + ' · T ' + h(fmt(Number(t.t))) + '<div class="small"><b>' + f4(t.score) + '</b> / ' + f4(t.g) + ' điểm</div>' : '<span class="muted">chưa chấm</span>') + '</td>' +
        '<td class="right no-print"><a class="btn sm' + (!mineIn && t.lv.k === 'review' ? ' primary' : '') + '" href="#/' + (mineIn ? 'tudanhgia' : 'phieu/' + encodeURIComponent(t.userId)) + '">' + (mineIn ? 'Mở phiếu của tôi' : t.locked ? 'Xem phiếu' : d.admin && t.by !== S.user.id ? 'Mở phiếu (gia hạn, rút việc)' : 'Mở phiếu để chấm') + '</a></td></tr>';
    };
    var head = function (c) { return '<thead><tr><th>' + c + '</th><th>Công việc</th><th>Hạn</th><th>Tiến độ</th><th>Cảnh báo</th><th>Kết quả chấm</th><th class="no-print"></th></tr></thead>'; };
    GV.rows = rows; // các dòng đang hiện, dùng cho nhắc tiến độ và xuất Excel
    return tiles + '<div class="grid cols-2"><div class="card"><h2>Việc đã giao theo mức cảnh báo</h2>' + chart + '<p class="muted small">Bấm một cột để lọc bảng bên dưới; bấm lại để bỏ lọc.</p></div>' +
      '<div class="card"><h2>Các mức cảnh báo</h2><p class="small" style="margin:0;line-height:1.9"><span class="badge b-red">Quá hạn</span> đã qua hạn mà chưa báo xong · <span class="badge b-amber">Sắp đến hạn</span> còn từ 0 đến 2 ngày · <span class="badge b-green">Trong hạn</span> còn trên 2 ngày · ' +
      '<span class="badge b-gray">Chưa đặt hạn</span> · <span class="badge b-amber">Chờ xác nhận</span> cán bộ chưa nhận việc · <span class="badge b-amber">Có phản hồi</span> cán bộ báo việc chưa hợp lý · <span class="badge b-blue">Chờ đánh giá</span> cán bộ đã báo xong · <span class="badge b-green">Đã đánh giá</span>.</p>' +
      '<p class="muted small">Chấm kết quả việc đã giao như chấm KPI: mở phiếu của cán bộ, chọn H, Q, T cho việc mình giao rồi bấm Xác nhận. Việc do người khác giao thì người đó hoặc người phụ trách trực tiếp chấm.</p></div></div>' +
      '<div class="card"><h2>' + (d.admin ? 'Tất cả việc đã giao trong cơ quan' : 'Việc tôi giao') + ' (' + rows.length + '/' + out.length + ')</h2><div class="usebar no-print" style="margin-bottom:10px">' +
      (d.admin ? '<label>Đơn vị người nhận<select id="gvUnit"><option value="">Tất cả</option>' + opts(S.units.map(function (u) { return [u.id, u.name]; }), GV.unit) + '</select></label><label>Người giao<select id="gvBy"><option value="">Tất cả</option>' + opts(Object.keys(givers).map(function (k) { return [k, givers[k]]; }), GV.by) + '</select></label>' : '') + '<label>Người nhận<select id="gvWho"><option value="">Tất cả</option>' + opts(Object.keys(people).map(function (k) { return [k, people[k]]; }), GV.who) + '</select></label>' +
      '<label>Mức cảnh báo<select id="gvLvSel"><option value="">Tất cả</option>' + opts(keys.map(function (k) { return [k, GV_LV[k][0]]; }), GV.lv) + '</select></label><label class="grow">Tìm theo tên việc, mã, người nhận<input type="search" id="gvQ" value="' + h(GV.q) + '"></label>' +
      '<button class="btn" data-act="gvRemind">Chép nội dung nhắc tiến độ</button><button class="btn" data-act="gvExport">Xuất Excel</button></div>' +
      '<div class="tbl-wrap"><table class="tbl">' + head('Người nhận') + '<tbody>' + (rows.map(function (t) { return row(t, false); }).join('') || '<tr><td colspan="7" class="muted">Chưa có việc nào khớp. Vào thẻ “Giao việc mới” để giao.</td></tr>') + '</tbody></table></div></div>' +
      (inn.length ? '<div class="card"><h2>Việc tôi được giao (' + inn.length + ')</h2><div class="tbl-wrap"><table class="tbl">' + head('Người giao') + '<tbody>' + inn.map(function (t) { return row(t, true); }).join('') + '</tbody></table></div></div>' : '');
  }
  function assignFormHtml() {
    var d = GV.d, units = {}, types = catTypes();
    d.people.forEach(function (u) { (units[u.unitId] || (units[u.unitId] = [])).push(u); });
    var list = Object.keys(units).map(function (uid) {
      return '<div class="gvunit"><b>' + h(unitName(uid) || uid) + '</b>' + units[uid].sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'vi'); }).map(function (u) {
        return '<label class="ck" data-name="' + h(u.fullName.toLowerCase()) + '"><input type="checkbox" data-gvp="' + h(u.id) + '"' + (GV.pick[u.id] ? ' checked' : '') + '>' + h(u.fullName) + ' <span class="muted small">' + h(u.title || LEVEL[u.level]) + '</span></label>';
      }).join('') + '</div>';
    }).join('');
    if (!d.people.length) return '<div class="card">Anh/chị chưa có ai trong phạm vi được giao việc. Phạm vi gồm: người do mình phụ trách đánh giá, mọi cấp dưới trong cây phụ trách, và (với Trưởng, Phó đơn vị) người cấp thấp hơn trong đơn vị mình cùng các đơn vị con.</div>';
    return '<div class="grid cols-2"><div class="card"><h2>1. Chọn người nhận việc (' + d.people.length + ' người trong phạm vi)</h2><input type="search" id="gvPQ" placeholder="Tìm theo họ tên…" style="margin-bottom:8px"><div class="gvpeople" id="gvPeople">' + list + '</div>' +
      '<p class="muted small">Phạm vi giao việc: người do anh/chị phụ trách đánh giá hoặc quản lý vượt cấp; mọi cấp dưới trong cây phụ trách; Trưởng, Phó đơn vị giao cho người cấp thấp hơn trong đơn vị mình và các đơn vị con.</p></div>' +
      '<div class="card"><h2>2. Nội dung công việc</h2>' +
      '<label class="f"><span>Loại sản phẩm (Danh mục sản phẩm)</span><select id="gvType"><option value="">– việc ngoài danh mục –</option>' + opts(types, '') + '</select></label>' +
      '<label class="f"><span>Mã sản phẩm</span><select id="gvCode"><option value="">– chọn loại sản phẩm trước –</option></select></label>' +
      '<label class="f"><span>Tên công việc cụ thể (để trống thì lấy tên của mã)</span><textarea id="gvName" rows="2" placeholder="Ví dụ: Báo cáo kết quả giám sát quý IV"></textarea></label>' +
      '<div class="usebar"><label>Số lượng<input type="number" id="gvQty" min="0.01" step="any" value="1"></label><label>Hạn hoàn thành<input type="date" id="gvDl" min="' + h(d.today) + '"></label></div>' +
      (MYT.tasks.length ? '<label class="f" style="margin-top:10px"><span>Giao nối tiếp từ nhiệm vụ của tôi (không bắt buộc)</span><select id="gvSrc"><option value="">– không nối tiếp –</option>' + opts(MYT.tasks.map(function (m) { return [m.id, m.name.slice(0, 90)]; }), '') + '</select></label>' : '') +
      '<div class="actions" style="margin-top:14px"><button class="btn primary" data-act="gvSend">Giao việc cho những người đã chọn</button></div>' +
      '<p class="muted small">Việc được giao nằm trong phiếu của cán bộ ở trạng thái Chờ xác nhận. Việc theo mã danh mục được chấm bằng H, Q, T; việc ngoài danh mục được chấm bằng 5 mức A–E.</p></div></div>';
  }
  function gvRedraw() { var b = document.getElementById('gvBody'); if (b) b.innerHTML = assignBoardHtml(); }
  document.addEventListener('input', function (ev) {
    if (ev.target.id === 'gvQ') { GV.q = ev.target.value; var pos = ev.target.selectionStart; gvRedraw(); var n = document.getElementById('gvQ'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* bỏ qua */ } } }
    if (ev.target.id === 'gvPQ') { var q = ev.target.value.trim().toLowerCase(); document.querySelectorAll('#gvPeople label.ck').forEach(function (l) { l.style.display = !q || l.dataset.name.indexOf(q) >= 0 ? '' : 'none'; }); }
  });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.id === 'gvWho') { GV.who = el.value; gvRedraw(); }
    if (el.id === 'gvBy') { GV.by = el.value; gvRedraw(); }
    if (el.id === 'gvUnit') { GV.unit = el.value; gvRedraw(); }
    if (el.id === 'gvLvSel') { GV.lv = el.value; gvRedraw(); }
    if (el.dataset && el.dataset.gvp) GV.pick[el.dataset.gvp] = el.checked;
    if (el.id === 'gvType') { var c = document.getElementById('gvCode'); c.innerHTML = '<option value="">– chọn mã –</option>' + opts((S.cat || []).filter(function (x) { return x.active && x.type === el.value; }).map(function (x) { return [x.id, x.id + ' · ' + String(x.name).slice(0, 80) + ' (' + x.level + ', ' + f4(x.point) + 'đ/' + (x.unit || 'sp') + ')']; }), ''); }
  });

  /* ---------- Giao – nhận nhiệm vụ: trạng thái từng việc, xác nhận, phản hồi, giao lại, gia hạn, giao nối tiếp ---------- */
  var MYT = { key: '', tasks: [] }; // các việc của chính người đang đăng nhập ở kỳ này, để chọn làm nhiệm vụ nguồn khi giao nối tiếp
  function loadMyTasks() {
    var key = S.periodId + '|' + S.user.id;
    if (MYT.key === key || !S.user.selfEval) return;
    MYT = { key: key, tasks: [] };
    API.call('getEvaluation', { periodId: S.periodId }).then(function (d) {
      if (MYT.key !== key) return;
      MYT.tasks = ((d.ev || {}).tasks || []).map(function (t) { return { id: t.id, name: t.name }; });
      if (E && E.canMgr && E.tasks.some(function (t) { return t.isNew; })) redrawTable();
    }, function () { /* không lấy được thì bỏ qua phần giao nối tiếp */ });
  }
  /** Mốc thời gian máy chủ ghi theo giờ quốc tế, hiện theo giờ Việt Nam: 04/12/2026 18:37. */
  function vnTime(iso) {
    var d = new Date(String(iso || ''));
    if (!iso || isNaN(d.getTime())) return '';
    var v = new Date(d.getTime() + 7 * 3600000).toISOString();
    return fdate(v.slice(0, 10)) + ' ' + v.slice(11, 16);
  }
  /* ---------- Việc chờ chấm: những việc cán bộ đã chuyển sang cho mình chấm điểm ---------- */
  function cqHtml(d) {
    var rows = d.tasks || [], g = {};
    rows.forEach(function (t) { (g[t.userId] || (g[t.userId] = { name: t.userName, items: [] })).items.push(t); });
    var ids = Object.keys(g).sort(function (a, b) { return g[a].name.localeCompare(g[b].name, 'vi'); });
    var head = '<div class="card"><div class="cq-top"><div><h2 style="margin:0">Việc cán bộ chuyển đến chờ chấm điểm</h2>' +
      '<div class="muted small">' + h(d.period.name) + ' · tính đến ' + fdate(d.today) + '</div></div>' +
      '<div class="cq-sum"><b>' + rows.length + '</b> việc chờ chấm<span class="muted"> · đã chấm ' + d.scored + ' việc trong kỳ</span></div></div>' +
      clockBar(d, 'cham', d.pastCham && rows.length) +
      (d.pastCham && rows.length ? '<div class="clk-warn">Đã quá hạn chấm ' + hhmmText((d.clock || dayClock()).cham) + ' mà còn <b>' + rows.length + ' việc</b> chưa chấm.</div>' : '') +
      '<p class="muted small" style="margin:8px 0 0">Cán bộ bấm “Chuyển để chấm điểm” ở từng việc trong phiếu của mình thì việc hiện ở đây. Bấm <b>Mở phiếu để chấm</b> để xác nhận hệ số H, Q, T; nếu cán bộ chọn sai mã công việc thì bấm <b>Trả lại việc</b> ngay trên dòng việc đó trong phiếu.' +
      (!d.scoreCode && S.user.isAdmin ? ' <b>Lưu ý:</b> chưa khai mã sản phẩm cho việc chấm điểm ở <a href="#/quantri/config">Quản trị › Cấu hình</a> nên công sức chấm điểm chưa được ghi nhận vào phiếu của người chấm.' : '') + '</p></div>';
    if (!rows.length) return head + '<div class="card muted center">Chưa có việc nào được chuyển đến. Khi cán bộ chuyển việc sang, việc sẽ hiện ở đây.</div>';
    return head + ids.map(function (uid) {
      var u = g[uid];
      return '<div class="card"><div class="cq-who"><b>' + h(u.name) + '</b><span class="badge b-blue">' + u.items.length + ' việc</span>' +
        '<a class="btn sm primary" href="#/pp2phieu/' + encodeURIComponent(uid) + '">Mở phiếu để chấm</a></div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="c-tt">TT</th><th class="c-name">Công việc</th><th>Mã</th><th class="num">Số lượng</th><th>Tháng</th><th>Hạn</th><th>Chuyển lúc</th></tr></thead><tbody>' +
        u.items.map(function (t, i) {
          var late = t.deadline && t.deadline < d.today && !t.doneDate;
          return '<tr><td class="center">' + (i + 1) + '</td><td class="c-name">' + h(t.name) + '</td>' +
            '<td class="nowrap">' + (t.code ? '<span class="badge b-gray">' + h(t.code) + '</span>' : '<span class="muted">ngoài danh mục</span>') + '</td>' +
            '<td class="num">' + fmt(t.qty) + (t.unit ? ' <span class="muted small">' + h(t.unit) + '</span>' : '') + '</td>' +
            '<td class="nowrap">' + h(t.month) + '</td>' +
            '<td class="nowrap">' + (t.deadline ? (late ? '<b class="late">' + h(fdate(t.deadline)) + '</b>' : h(fdate(t.deadline))) : '<span class="muted">–</span>') + '</td>' +
            '<td class="nowrap muted small">' + h(vnTime(t.at)) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }).join('');
  }
  /* ---------- Mốc giờ trong ngày: kê khai trước 16h30, chấm trước 17h30 ---------- */
  var DAY_CLOCK = { ke: '16:30', cham: '17:30' };
  function dayClock() { return S.config.dayClock || DAY_CLOCK; }
  function hhmmText(t) { return String(t || '').replace(':', 'h'); }
  /** Còn bao lâu đến mốc giờ, tính theo giờ hiện tại của máy chủ (chuỗi HH:MM). */
  function clockLeft(now, mark) {
    var a = String(now || '').split(':'), b = String(mark || '').split(':');
    if (a.length < 2 || b.length < 2) return null;
    return (+b[0] * 60 + +b[1]) - (+a[0] * 60 + +a[1]);
  }
  function clockText(now, mark, label) {
    var m = clockLeft(now, mark);
    if (m === null) return '';
    if (m <= 0) return '<span class="clk late">Đã quá hạn ' + label + ' ' + hhmmText(mark) + '</span>';
    var hrs = Math.floor(m / 60), mins = m % 60;
    return '<span class="clk' + (m <= 60 ? ' soon' : '') + '">Hạn ' + label + ' ' + hhmmText(mark) + ' · còn ' +
      (hrs ? hrs + ' giờ ' : '') + mins + ' phút</span>';
  }
  /** Dải mốc giờ hiện trên đầu trang Tải trong ngày và Việc chờ chấm. */
  function clockBar(d, which, hideLate) {
    var c = d.clock || dayClock(), today = d.date ? d.date === d.today : true;
    if (!today) return '<div class="clk-bar"><span class="clk">Hạn kê khai ' + hhmmText(c.ke) + ' · hạn chấm ' + hhmmText(c.cham) + ' (ngày đã qua)</span></div>';
    var part = function (mark, label) { // đã có dải cảnh báo đỏ ngay dưới thì không nhắc lại cùng một câu
      var txt = clockText(d.now, mark, label);
      return hideLate && / class="clk late"/.test(txt) ? '' : txt;
    };
    var bar = (which !== 'cham' ? part(c.ke, 'kê khai') : '') + (which !== 'ke' ? part(c.cham, 'chấm') : '');
    return bar ? '<div class="clk-bar">' + bar + '</div>' : '';
  }
  var RETURN_KINDS = [['ct','Lỗi chính tả'],['sl','Sai số liệu'],['tn','Thiếu nội dung'],['td','Trích dẫn chưa phù hợp'],['dt','Định dạng, trình bày'],['kh','Khác']];
  function returnKindName(k) { var l = (S.config.returnKinds || RETURN_KINDS).filter(function (x) { return x[0] === k; })[0]; return l ? l[1] : k; }
  /* ---------- Chuyển việc để chấm điểm: cán bộ chọn người phụ trách cho từng việc ---------- */
  function rvOf(t) { return String(((t || {}).x || {}).rv || ''); }
  /** Huy hiệu cho biết việc đang chờ cấp trên phê duyệt hay đã được phê duyệt. */
  function apBadge(t) {
    var ap = ((t || {}).x || {}).ap;
    if (!ap) return '';
    var to = apName(ap.to), by = apName(ap.by);
    return ap.done
      ? '<span class="badge b-green">Đã phê duyệt' + (to ? ': ' + h(to) : '') + '</span>'
      : '<span class="badge b-amber">Chờ ' + (to ? h(to) : 'cấp trên') + ' phê duyệt' + (by ? ' (do ' + h(by) + ' trình)' : '') + '</span>';
  }
  function rvName(id) { return ((E.d.reviewers || []).filter(function (u) { return u.id === id; })[0] || {}).fullName || ''; }
  /** Ô chọn người chấm và nút Trình chấm của một dòng việc (chỉ hiện trên phiếu của chính cán bộ, việc chưa chấm). */
  function rvHtml(t, ti) {
    var d = E.d, x = t.x || {}, mine = d.owner.id === S.user.id, list = d.reviewers || [], out = '';
    if (x.rt && (x.rt.note || (x.rt.k || []).length)) out += '<div class="mnote rv"><b>' + h(rvName(x.rt.by) || 'Người chấm') + ' trả lại việc này</b>' +
      ((x.rt.k || []).length ? '<div class="rt-tags">' + x.rt.k.map(function (k) { return '<span class="badge b-amber">' + h(returnKindName(k)) + '</span>'; }).join('') + '</div>' : '') +
      (x.rt.note ? '<div>' + h(x.rt.note) + '</div>' : '') +
      (x.rt.at ? '<div class="muted small">' + h(vnTime(x.rt.at)) + '</div>' : '') + '</div>';
    if (t.locked) return out + (rvOf(t) ? '<div class="muted small">Người chấm được chọn: ' + h(rvName(rvOf(t)) || rvOf(t)) + '</div>' : '');
    if (!mine || t.isNew || d.period.phase === 'khoa') return out + (rvOf(t) && !mine ? '<div class="muted small">Cán bộ trình chấm cho: ' + h(rvName(rvOf(t)) || rvOf(t)) + '</div>' : '');
    if (!list.length) return out;
    if (x.sb) return out + '<div class="flow no-print rv"><span class="muted small">Đã chuyển cho <b>' + h(rvName(rvOf(t)) || rvOf(t)) + '</b> chấm điểm</span>' +
      '<button type="button" class="btn sm" data-act="rvBack" data-t="' + ti + '" title="Thu hồi để chọn người khác hoặc sửa lại việc">Thu hồi</button></div>';
    return out + '<div class="tx no-print rv"><label style="flex:1 1 100%">Chuyển để chấm điểm (không bắt buộc – để trống thì người phụ trách trực tiếp chấm)' +
      '<select id="rv' + ti + '" aria-label="Người chấm điểm công việc ' + (ti + 1) + '"><option value="">– người phụ trách trực tiếp –</option>' +
      opts(list.map(function (u) { return [u.id, u.fullName + (u.title ? ' – ' + u.title : '')]; }), rvOf(t)) + '</select></label>' +
      '<button type="button" class="btn sm primary" data-act="rvGo" data-t="' + ti + '">Chuyển để chấm điểm</button></div>';
  }
  function flowHtml(t, ti) {
    var d = E.d, x = t.x || {}, mine = d.owner.id === S.user.id, boss = E.canMgr, open = d.period.phase !== 'khoa', out = '', chips = '', st = null;
    if (t.isNew) {
      if (boss && MYT.tasks.length) out += '<div class="tx no-print"><label style="flex:1 1 100%">Giao nối tiếp từ nhiệm vụ của tôi (không bắt buộc)<select data-fld="src" data-t="' + ti + '"><option value="">– không nối tiếp –</option>' +
        opts(MYT.tasks.map(function (m) { return [m.id, m.name.slice(0, 90)]; }), t.src || '') + '</select></label></div>';
      return out;
    }
    if (!t.locked) {
      if (x.acc === 'cho') st = ['Chờ xác nhận', 'b-amber'];
      else if (x.acc === 'fb') st = ['Đã phản hồi, chờ giao lại', 'b-amber'];
      else if (x.sb) st = ['Đã trình chấm', 'b-blue'];
      else if (x.rt) st = ['Bị trả lại, cần sửa', 'b-amber'];
      else if (t.note) st = ['Bị trả lại, cần sửa', 'b-amber'];
      else if (d.ev.status === 'cho_duyet') st = ['Chờ đánh giá', 'b-blue'];
      else if (x.acc === 'ok') st = ['Đã xác nhận', 'b-blue'];
      else st = ['Nháp', 'b-gray'];
      chips += '<span class="badge ' + st[1] + '">' + st[0] + '</span>';
    }
    if (x.src) chips += '<span class="badge b-purple" title="' + h(x.src.n || '') + '">Nối tiếp từ việc của người giao</span>';
    if ((x.ext || []).length) { var last = x.ext[x.ext.length - 1]; chips += '<span class="badge b-gray" title="' + h(last.why || '') + '">Đã gia hạn ' + x.ext.length + ' lần' + (last.from ? ' (hạn cũ ' + h(fdate(last.from)) + ')' : '') + '</span>'; }
    if (chips) out += '<div class="tags">' + chips + '</div>';
    if (x.src && x.src.n) out += '<div class="muted small">Nhiệm vụ nguồn: ' + h(x.src.n) + '</div>';
    if (x.fbNote) out += '<div class="mnote fb"><b>Cán bộ phản hồi nhiệm vụ chưa hợp lý' + (x.acc === 'fb' ? ' (chờ người giao xử lý)' : ' (đã giao lại)') + ':</b> ' + h(x.fbNote) + '</div>';
    out += rvHtml(t, ti);
    var btn = '';
    if (!t.locked && open && rvOf(t) === S.user.id && !mine) btn += '<button type="button" class="btn sm warn" data-act="taskBack" data-t="' + ti + '" title="Cán bộ chọn sai mã công việc hoặc kê chưa đúng: trả lại để cán bộ sửa">Trả lại việc</button>';
    if (mine && open && x.acc === 'cho') btn += '<button type="button" class="btn sm ok" data-act="taskOk" data-t="' + ti + '">Xác nhận nhiệm vụ</button>' +
      (x.fbUsed ? '' : '<button type="button" class="btn sm warn" data-act="taskFb" data-t="' + ti + '">Phản hồi chưa hợp lý</button>');
    var adm = !boss && S.user.isAdmin && !mine && !!t.by; // quản trị: gia hạn, giao lại, rút việc đã giao thay người giao
    if ((boss || adm) && open) {
      if (x.acc === 'fb') btn += '<button type="button" class="btn sm ok" data-act="taskRe" data-t="' + ti + '">Giao lại</button>';
      if (!t.locked && (t.by === S.user.id || adm)) btn += '<button type="button" class="btn sm danger" data-act="taskDrop" data-t="' + ti + '">Rút việc</button>';
      if (!t.locked && (!E.onlyMine || t.by === S.user.id)) btn += '<span class="ext"><input type="date" id="ext' + ti + '" min="' + h(t.deadline || '') + '" aria-label="Hạn hoàn thành mới"><button type="button" class="btn sm" data-act="taskExt" data-t="' + ti + '">Gia hạn</button></span>';
    }
    if (btn) out += '<div class="flow no-print">' + btn + '</div>';
    return out;
  }
  /** Lưu phiếu của chính mình trước khi thao tác trên một dòng việc, để việc vừa kê và các sửa đổi chưa lưu không bị mất. */
  async function flowAutoSave() {
    var p = E.d.perms || {};
    if (E.d.owner.id !== S.user.id || !p.canEdit) return false;
    var tasks = E.tasks.filter(function (t) { return String(t.name || '').trim() || t.code || KPI_calc(t.s); });
    setEval(await api('saveSelf', { periodId: S.periodId, tasks: tasks, comment: (($('#selfComment') || {}).value || ''), submit: false }));
    return true;
  }
  function flowCall(el, action, extra, msg) {
    var t = E.tasks[+el.dataset.t];
    run(el, async function () {
      // bấm là gửi: tự lưu phiếu trước (việc vừa kê chưa lưu thì máy chủ chưa biết), lưu không được thì vẫn thử gửi
      try { await flowAutoSave(); } catch (e) { /* lưu không được thì gửi theo bản đã lưu trước đó */ }
      setEval(await api(action, Object.assign({ periodId: S.periodId, userId: E.d.owner.id, taskId: t.id }, extra || {})));
      S.ov = null; toast(msg);
    });
  }
  ACT.gvTab = function (el) { location.hash = '#/giaoviec/' + el.dataset.t; };
  ACT.gvLv = function (el) { GV.lv = GV.lv === el.dataset.k ? '' : el.dataset.k; gvRedraw(); };
  /** Nội dung nhắc tiến độ theo các dòng đang hiện: nhắc người nhận việc quá hạn, sắp đến hạn, chưa xác nhận; nhắc người giao việc chờ đánh giá, có phản hồi. */
  ACT.gvRemind = function () {
    var d = GV.d, rows = GV.rows || [], lines = ['NHẮC TIẾN ĐỘ CÔNG VIỆC ĐƯỢC GIAO – ' + String(d.period || '').toUpperCase() + ' (tính đến ' + fdate(d.today) + ')'];
    var part = function (title, keys, whoKey, tail) {
      var g = {}, n = 0;
      rows.filter(function (t) { return keys.indexOf(t.lv.k) >= 0; }).forEach(function (t) { (g[t[whoKey]] || (g[t[whoKey]] = [])).push(t); n++; });
      if (!n) return;
      lines.push('', title + ' (' + n + ' việc):');
      Object.keys(g).sort(function (a, b) { return (d.names[a] || a).localeCompare(d.names[b] || b, 'vi'); }).forEach(function (id) {
        lines.push('• ' + (d.names[id] || id) + ':');
        g[id].forEach(function (t) { lines.push('   - ' + (t.code ? t.code + ' ' : '') + t.name + (t.deadline ? ' – hạn ' + fdate(t.deadline) : '') + (t.lv.x ? ' (' + GV_LV[t.lv.k][0].toLowerCase() + ' ' + t.lv.x + ')' : '') + tail(t)); });
      });
    };
    var giver = function (t) { return ' – người giao: ' + (d.names[t.by] || t.by); }, taker = function (t) { return ' – người nhận: ' + (d.names[t.userId] || t.userId); };
    part('I. Việc QUÁ HẠN, đề nghị khẩn trương hoàn thành và cập nhật kết quả', ['late'], 'userId', giver);
    part('II. Việc sắp đến hạn (trong 2 ngày)', ['soon'], 'userId', giver);
    part('III. Việc được giao chưa xác nhận', ['wait'], 'userId', giver);
    part('IV. Việc đã báo xong, đề nghị người giao đánh giá', ['review'], 'by', taker);
    part('V. Việc có phản hồi của cán bộ, đề nghị người giao xem xét', ['fb'], 'by', taker);
    if (lines.length === 1) return toast('Các dòng đang hiện không có việc nào cần nhắc.');
    var text = lines.join('\n');
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('Đã chép nội dung nhắc tiến độ. Dán vào Zalo hoặc thư để gửi.'); }, function () {
      modal.innerHTML = '<div class="dlg" style="max-width:720px"><h2>Nội dung nhắc tiến độ</h2><textarea rows="16" readonly>' + h(text) + '</textarea><div class="actions"><button class="btn" data-act="closeModal">Đóng</button></div></div>';
    });
  };
  ACT.gvExport = function (el) {
    run(el, async function () {
      if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
      var d = GV.d, rows = GV.rows || [];
      var aoa = [[S.config.orgName], ['BÁO CÁO TÌNH HÌNH GIAO VIỆC – ' + String(d.period || '').toUpperCase() + ' (tính đến ' + fdate(d.today) + ')'], [],
        ['TT', 'Người nhận', 'Đơn vị', 'Người giao', 'Mã', 'Công việc', 'Số lượng', 'Hạn hoàn thành', 'Ngày hoàn thành', 'Tiến độ (%)', 'Cảnh báo', 'Chi tiết', 'H', 'Q', 'T', 'Điểm giao chuẩn G', 'Điểm thực đạt P', 'Số lần gia hạn']]
        .concat(rows.map(function (t, i) {
          var u = d.unitOf[t.userId] || (d.people.filter(function (p) { return p.id === t.userId; })[0] || {}).unitId;
          return [i + 1, d.names[t.userId] || t.userId, unitName(u) || '', d.names[t.by] || t.by, t.code, t.name, t.qty, t.deadline ? fdate(t.deadline) : '', t.doneDate ? fdate(t.doneDate) : '', t.progress == null ? '' : t.progress,
            GV_LV[t.lv.k][0], t.lv.x, t.locked ? Number(t.h) : '', t.locked ? Number(t.q) : '', t.locked ? Number(t.t) : '', t.g || '', t.locked ? t.score : '', t.ext || ''];
        }));
      var cnt = {}; rows.forEach(function (t) { cnt[t.lv.k] = (cnt[t.lv.k] || 0) + 1; });
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Việc đã giao');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Mức cảnh báo', 'Số việc']].concat(Object.keys(GV_LV).map(function (k) { return [GV_LV[k][0], cnt[k] || 0]; }), [['Tổng', rows.length]])), 'Tổng hợp');
      XLSX.writeFile(wb, 'GiaoViec_' + String(d.period || '').replace(/[^\p{L}\p{N}]+/gu, '_') + '.xlsx');
    });
  };
  ACT.gvSend = function (el) {
    var ids = Object.keys(GV.pick).filter(function (k) { return GV.pick[k]; }), code = $('#gvCode').value, name = $('#gvName').value.trim();
    if (!ids.length) return toast('Chưa chọn người nhận việc.', true);
    if (!code && !name) return toast('Chọn mã sản phẩm hoặc ghi tên công việc.', true);
    if (!confirm('Giao việc này cho ' + ids.length + ' người đã chọn?')) return;
    run(el, async function () {
      var r = await api('assignMany', { periodId: S.periodId, userIds: ids, task: { code: code, name: name, qty: $('#gvQty').value, deadline: $('#gvDl').value, src: ($('#gvSrc') || {}).value || '' } });
      var bad = r.results.filter(function (x) { return !x.ok; });
      toast('Đã giao cho ' + (r.results.length - bad.length) + ' người.' + (bad.length ? ' Không giao được cho ' + bad.length + ' người: ' + bad.map(function (x) { return (GV.d.names[x.userId] || x.userId) + ' (' + x.error + ')'; }).join('; ') : ''), !!bad.length);
      GV.pick = {}; S.ov = null;
      location.hash = '#/giaoviec/theodoi'; render();
    });
  };
  ACT.p2Add = function () { P2.rows.push({ id: '', name: '', workDate: '', type: '', purpose: '', code: '', actual: '', plan: '', qty: 1, std: 0 }); p2Redraw(); var ta = document.querySelectorAll('#p2Box textarea[data-p2f=name]'); if (ta.length) ta[ta.length - 1].focus(); };
  ACT.p2Del = function (el) { var r = P2.rows[+el.dataset.r]; if (r && (!String(r.name || '').trim() || confirm('Xoá dòng kê khai này?'))) { P2.rows.splice(+el.dataset.r, 1); p2Redraw(); } };
  ACT.p2Save = function (el) {
    run(el, async function () {
      p2Set(await api('pp2Save', { periodId: S.periodId, rows: P2.rows.filter(function (r) { return r.src !== 'pp1'; }).map(function (r) { return { id: r.id, name: r.name, workDate: r.workDate, type: r.type, purpose: r.purpose, code: r.code, actual: r.actual, plan: r.plan, qty: r.qty, link: r.link }; }) }));
      $('#view').innerHTML = p2Html();
      toast('Đã lưu kê khai. ' + P2.d.sum.status);
    });
  };
  ACT.p2Sug = function (el) {
    var ri = +el.dataset.r, r = P2.rows[ri], list = p2Suggest(r.name);
    if (!String(r.name || '').trim()) return toast('Hãy ghi nội dung công việc trước rồi bấm gợi ý.', true);
    modal.innerHTML = '<div class="dlg" style="max-width:760px"><h2>Gợi ý mã sản phẩm</h2><p class="small">' + h(r.name) + '</p>' + (list.length ? '<div class="tbl-wrap"><table class="tbl"><tbody>' + list.map(function (x) {
      var c = x.c;
      return '<tr><td><b>' + h(c.id) + '</b> · ' + h(c.name) + '<div class="muted small">' + h(c.type) + ' › ' + h(c.purpose) + ' · ' + h(c.level) + ' · ' + f4(c.point) + ' điểm/' + h(c.unit || 'sản phẩm') + ' · ' + h(c.time || '') + '</div>' +
        '<div class="muted small">Từ khớp: ' + h(x.matched.join(', ')) + '</div>' + (c.example ? '<details class="small"><summary>Ví dụ sản phẩm</summary>' + h(c.example) + '</details>' : '') + '</td>' +
        '<td class="right"><button class="btn sm primary" data-act="p2Pick" data-r="' + ri + '" data-id="' + h(c.id) + '">Chọn</button></td></tr>';
    }).join('') + '</tbody></table></div>' : '<p class="muted">Chưa tìm được mã phù hợp. Hãy ghi nội dung rõ hơn (nêu loại văn bản, sản phẩm), hoặc tự chọn Loại sản phẩm → Mục đích → Tên sản phẩm.</p>') +
      '<p class="muted small">Gợi ý chỉ để tham khảo; cán bộ chịu trách nhiệm chọn đúng mã, lãnh đạo kiểm tra khi chấm.</p><div class="actions"><button class="btn" data-act="closeModal">Đóng</button></div></div>';
  };
  ACT.p2Pick = function (el) { p2ApplyCode(P2.rows[+el.dataset.r], el.dataset.id); modal.innerHTML = ''; p2Redraw(); };
  ACT.p2Ex = function (el) {
    var r = P2.rows[+el.dataset.r], c = (S.cat || []).filter(function (x) { return x.id === r.code; })[0];
    if (c) modal.innerHTML = '<div class="dlg" style="max-width:680px"><h2>' + h(c.id) + ' · ' + h(c.name) + '</h2><p class="muted small">' + h(c.type) + ' › ' + h(c.purpose) + ' · thời gian chuẩn ' + h(c.time || '') + ' · ' + h(c.level) + ' · ' + f4(c.point) + ' điểm/' + h(c.unit || 'sản phẩm') + '</p><p style="white-space:pre-wrap">' + h(c.example || 'Chưa có ví dụ.') + '</p><div class="actions"><button class="btn" data-act="closeModal">Đóng</button></div></div>';
  };
  ACT.p2Why = function () {
    var sm = P2.d.sum;
    modal.innerHTML = '<div class="dlg" style="max-width:640px"><h2>Kiểm tra vì sao KPI chưa hiện</h2><p>Đã chấm đủ: <b>' + sm.done + '</b> dòng · Kê khai chưa đủ: <b>' + sm.lack + '</b> dòng · Chưa chấm H, Q, T: <b>' + sm.wait + '</b> dòng · Tổng điểm chuẩn của các dòng đã chấm: <b>' + f4(sm.G) + '</b></p>' +
      (sm.issues.length ? '<p><b>Các dòng cần xử lý:</b></p><ul>' + sm.issues.slice(0, 25).map(function (x) { return '<li>' + h(x) + '</li>'; }).join('') + '</ul>' + (sm.issues.length > 25 ? '<p class="muted">… còn ' + (sm.issues.length - 25) + ' dòng khác.</p>' : '') : '<p>Không có dòng vướng dữ liệu.</p>') +
      '<div class="actions"><button class="btn" data-act="closeModal">Đóng</button></div></div>';
  };
  ACT.p2Go = function (el) { location.hash = '#/pp2phieu/' + encodeURIComponent(el.dataset.u); };
  ACT.p2Fill = function () { var n = 0; P2.rows.forEach(function (r) { if (r.src !== 'pp1' && !r.locked && !p2Missing(r).length && (r.H === '' || r.H == null)) { r.H = 1; r.Q = 1; r.T = 1; n++; } }); p2Redraw(); toast(n ? 'Đã điền 1 – 1 – 1 cho ' + n + ' dòng. Sửa lại dòng nào có sai sót hoặc chậm rồi bấm Lưu chấm điểm.' : 'Không có dòng nào đủ điều kiện để điền.'); };
  function p2Reload(d, msg) { p2Set(d); $('#view').innerHTML = p2Html(); toast(msg + ' ' + P2.d.sum.status); }
  /** Chấm một nhóm dòng: kiểm tra đủ H, Q, T và lý do rồi gửi một lượt. */
  function p2DoScore(rows, btn) {
    rows = rows.filter(function (r) { return r && r.src !== 'pp1' && !r.isNew; });
    if (!rows.length) return toast('Chưa chọn dòng nào để chấm. Tích ô đầu dòng (hoặc ô TT trên tiêu đề để chọn hết) rồi bấm lại.', true);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], label = '“' + String(r.name).slice(0, 40) + '”', miss = p2Missing(r);
      if (miss.length) return toast('Dòng ' + label + ' còn thiếu ' + miss.join(', ') + ' nên chưa chấm được. Bỏ tích dòng này hoặc nhắc cán bộ kê đủ.', true);
      if (r.H === '' || r.H == null || r.Q === '' || r.Q == null || r.T === '' || r.T == null) return toast('Dòng ' + label + ' chưa chọn đủ H, Q, T.', true);
      if ((r.H < 1 || r.Q < 1 || r.T < 1) && !String(r.note || '').trim()) return toast('Dòng ' + label + ' bị giảm điểm: hãy ghi lý do ở ô nhận xét.', true);
    }
    run(btn, async function () {
      p2Reload(await api('pp2Score', { periodId: S.periodId, userId: P2.d.owner.id, items: rows.map(function (r) { return { id: r.id, h: r.H, q: r.Q, t: r.T, note: r.note || '' }; }) }), 'Đã chấm điểm ' + rows.length + ' dòng.');
    });
  }
  ACT.p2Score = function (el) { p2DoScore(P2.rows.filter(function (r, i) { return P2.sel[i]; }), el); };
  ACT.p2ScoreOne = function (el) { p2DoScore([P2.rows[+el.dataset.r]], el); };
  ACT.p2AddM = function () { P2.rows.push({ id: '', isNew: true, name: '', workDate: '', type: '', purpose: '', code: '', actual: '', plan: '', qty: 1, std: 0, deadline: '' }); p2Redraw(); var ta = document.querySelectorAll('#p2Box textarea[data-p2f=name]'); if (ta.length) ta[ta.length - 1].focus(); };
  ACT.p2Assign = function (el) {
    var items = P2.rows.filter(function (r) { return r.isNew && (String(r.name || '').trim() || r.code); });
    if (!items.length) return toast('Chưa có việc mới. Bấm “＋ Thêm việc giao cho cán bộ”, ghi nội dung hoặc chọn sản phẩm rồi bấm lại.', true);
    run(el, async function () {
      p2Reload(await api('pp2Assign', { periodId: S.periodId, userId: P2.d.owner.id, items: items.map(function (r) { return { name: r.name, workDate: r.workDate, type: r.type, purpose: r.purpose, code: r.code, actual: r.actual, plan: r.plan, qty: r.qty, deadline: r.deadline }; }) }), 'Đã giao ' + items.length + ' việc.');
    });
  };
  ACT.p2Drop = function (el) {
    var r = P2.rows[+el.dataset.r];
    if (!confirm('Rút việc này khỏi phiếu của cán bộ?')) return;
    run(el, async function () { p2Reload(await api('pp2Score', { periodId: S.periodId, userId: P2.d.owner.id, mode: 'drop', items: [{ id: r.id }] }), 'Đã rút việc.'); });
  };
  function p2DoOpen(rows, btn) {
    rows = rows.filter(function (r) { return r && r.src !== 'pp1' && !r.isNew; });
    if (!rows.length) return toast('Chưa chọn dòng nào. Tích ô đầu dòng rồi bấm lại.', true);
    for (var i = 0; i < rows.length; i++) if (!String(rows[i].note || '').trim()) return toast('Dòng “' + String(rows[i].name).slice(0, 40) + '” chưa có nhận xét. Ghi nhận xét để cán bộ biết cần sửa gì.', true);
    run(btn, async function () {
      p2Reload(await api('pp2Score', { periodId: S.periodId, userId: P2.d.owner.id, mode: 'open', items: rows.map(function (r) { return { id: r.id, note: r.note }; }) }), 'Đã gửi nhận xét và trả lại ' + rows.length + ' dòng cho cán bộ sửa.');
    });
  }
  ACT.p2OpenSel = function (el) { p2DoOpen(P2.rows.filter(function (r, i) { return P2.sel[i]; }), el); };
  ACT.p2Open = function (el) { p2DoOpen([P2.rows[+el.dataset.r]], el); };
  ACT.navGrp = function (el) {
    var box = el.nextElementSibling, open = box.hasAttribute('hidden'), st = navOpen();
    if (open) box.removeAttribute('hidden'); else box.setAttribute('hidden', '');
    el.classList.toggle('open', open); el.setAttribute('aria-expanded', String(open));
    st[el.dataset.g] = open ? 1 : 0;
    try { localStorage.setItem('kpi_nav', JSON.stringify(st)); } catch (e) { /* không lưu được thì chỉ đổi trong phiên này */ }
  };
  ACT.taskOk = function (el) { flowCall(el, 'taskAccept', { ok: 1 }, 'Đã xác nhận nhiệm vụ.'); };
  ACT.taskFb = function (el) {
    var note = prompt('Lý do nhiệm vụ này chưa hợp lý (mỗi nhiệm vụ chỉ phản hồi được một lần):');
    if (note === null) return;
    if (!note.trim()) return toast('Hãy ghi lý do phản hồi.', true);
    flowCall(el, 'taskAccept', { ok: 0, note: note.trim() }, 'Đã gửi phản hồi cho người giao việc.');
  };
  ACT.taskRe = function (el) { flowCall(el, 'taskReassign', {}, 'Đã giao lại; nhiệm vụ chuyển sang Đã xác nhận.'); };
  ACT.taskDrop = function (el) { if (confirm('Rút công việc này khỏi phiếu của cán bộ?')) flowCall(el, 'taskReassign', { drop: 1 }, 'Đã rút công việc.'); };
  /** Người chấm mặc định khi cán bộ để trống ô chọn: người phụ trách trực tiếp, không có thì người cấp cao nhất trong danh sách. */
  function rvDefault() {
    var list = (E.d.reviewers || []), mg = String((E.d.owner || {}).managerId || '');
    return (list.filter(function (u) { return u.id === mg; })[0] || list[0] || {}).id || '';
  }
  ACT.rvGo = function (el) {
    // bấm là gửi: để trống ô chọn thì gửi thẳng cho người phụ trách trực tiếp, không bắt cán bộ chọn lại
    var v = (($('#rv' + el.dataset.t) || {}).value || '').trim() || rvDefault();
    if (!v) return toast('Chưa có người phụ trách để chấm việc này. Hãy báo quản trị khai người phụ trách trực tiếp.', true);
    flowCall(el, 'taskSubmit', { reviewerId: v }, 'Đã chuyển việc sang bảng việc của người được chọn.');
  };
  ACT.rvBack = function (el) { flowCall(el, 'taskSubmit', { reviewerId: '' }, 'Đã thu hồi việc đã trình chấm.'); };
  /** Hộp thoại trả lại việc: chọn loại lỗi theo danh mục rồi ghi thêm lý do nếu cần. */
  function returnDialog(taskName) {
    var kinds = S.config.returnKinds || RETURN_KINDS;
    return new Promise(function (resolve) {
      modal.innerHTML = '<form class="dlg" style="max-width:560px"><h2>Trả lại việc cho cán bộ sửa</h2>' +
        '<p class="muted small">' + h(taskName) + '</p>' +
        '<fieldset class="rt-kinds"><legend>Loại lỗi <span class="req">*</span></legend>' +
        kinds.map(function (k) { return '<label class="chk"><input type="checkbox" name="k" value="' + h(k[0]) + '">' + h(k[1]) + '</label>'; }).join('') +
        '</fieldset>' +
        '<label class="f"><span>Ghi chú cho cán bộ (bắt buộc nếu chọn “Khác”)</span>' +
        '<textarea name="note" rows="3" placeholder="Ví dụ: chọn sai mã công việc, mã đúng là CV01"></textarea></label>' +
        '<div class="actions"><button type="button" class="btn" data-x>Huỷ</button><button class="btn warn">Trả lại việc</button></div></form>';
      var form = $('form', modal);
      $('[data-x]', form).onclick = function () { modal.innerHTML = ''; resolve(null); };
      form.onsubmit = function (ev) {
        ev.preventDefault();
        var ks = [...form.querySelectorAll('input[name=k]:checked')].map(function (i) { return i.value; });
        var note = form.elements.note.value.trim();
        if (!ks.length) return toast('Hãy chọn ít nhất một loại lỗi.', true);
        if (ks.indexOf('kh') >= 0 && !note) return toast('Chọn “Khác” thì phải ghi rõ lý do trả lại.', true);
        modal.innerHTML = '';
        resolve({ kinds: ks, note: note });
      };
    });
  }
  ACT.taskBack = async function (el) {
    var t = E.tasks[+el.dataset.t];
    var r = await returnDialog(t.name);
    if (!r) return;
    flowCall(el, 'taskReturn', r, 'Đã trả lại việc cho cán bộ sửa.');
  };
  ACT.taskExt = function (el) {
    var v = ($('#ext' + el.dataset.t) || {}).value;
    if (!v) return toast('Chọn hạn hoàn thành mới ở ô ngày bên cạnh rồi bấm Gia hạn.', true);
    var why = prompt('Lý do gia hạn (không bắt buộc):');
    if (why === null) return;
    flowCall(el, 'taskExtend', { deadline: v, why: why.trim() }, 'Đã gia hạn đến ' + fdate(v) + '.');
  };
  ACT.evSrc = function (el) {
    var ti = +el.dataset.t, t = E.tasks[ti];
    run(el, async function () {
      var r = await api('evidenceSources', { periodId: S.periodId, taskId: t.id }), box = $('#evSrcBox');
      if (!box) return;
      box.innerHTML = '<h3 style="margin:14px 0 6px">Việc đã được đánh giá của cấp dưới có tệp kết quả</h3>' + (r.items.length ? '<div class="tbl-wrap"><table class="tbl"><tbody>' + r.items.map(function (x) {
        return '<tr><td><b>' + h(x.fullName) + '</b>' + (x.linked ? ' <span class="badge b-purple">nối tiếp từ việc này</span>' : '') + '<div class="small">' + h(x.name) + '</div><div class="muted small">' + x.files.map(function (f) { return '📎 ' + h(f.name); }).join(' · ') + '</div></td>' +
          '<td class="right"><button class="btn sm primary" data-act="evBorrow" data-t="' + ti + '" data-u="' + h(x.userId) + '" data-k="' + h(x.taskId) + '">Lấy</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="muted">Chưa có việc nào của cấp dưới vừa được đánh giá vừa có tệp minh chứng ở kỳ này.</p>');
    });
  };
  ACT.evBorrow = function (el) {
    var ti = +el.dataset.t, t = E.tasks[ti];
    run(el, async function () {
      t.ev = (await api('evidenceBorrow', { periodId: S.periodId, taskId: t.id, fromUserId: el.dataset.u, fromTaskId: el.dataset.k })).items;
      redrawTable(); evModal(ti);
      toast('Đã lấy tệp kết quả của cấp dưới làm minh chứng.');
    });
  };

  /** Tên người, tìm trong danh sách cấp trên và danh sách người chấm mà máy chủ đã gửi kèm phiếu. */
  function apName(id) {
    var u = (E.d.bosses || []).concat(E.d.reviewers || []).filter(function (x) { return String(x.id) === String(id); })[0];
    return u ? String(u.fullName || '') : '';
  }
  /** Ô chọn hình thức duyệt: ký duyệt (tự mình duyệt) hay phê duyệt (chuyển cấp trên duyệt tiếp).
   *  Chỉ hiện với việc có mã trong Danh mục sản phẩm, vì phải có điểm chuẩn mới tính được điểm phê duyệt. */
  function approveHtml(t, ti) {
    var bs = E.d.bosses || [];
    if (!t.code || t.isNew || !bs.length) return '';
    var phe = t.apKind === 'phe';
    return '<div class="tx mg ap"><b>Hình thức duyệt</b>' +
      '<label class="ck"><input type="radio" name="ap' + ti + '" data-fld="apKind" data-t="' + ti + '" value="ky"' + (phe ? '' : ' checked') + '>Chấm ký duyệt<div class="muted small">Mình duyệt, không chuyển cho ai nữa. Điểm tính cho cán bộ trình việc và cho mình.</div></label>' +
      '<label class="ck"><input type="radio" name="ap' + ti + '" data-fld="apKind" data-t="' + ti + '" value="phe"' + (phe ? ' checked' : '') + '>Chấm phê duyệt<div class="muted small">Chuyển việc sang cấp trên chấm tiếp. Cấp trên được điểm tối đa, mình được đúng điểm cấp trên vừa chấm.</div></label>' +
      '<div id="apTo' + ti + '"' + (phe ? '' : ' hidden') + '><label>Cấp trên phê duyệt<select data-fld="apTo" data-t="' + ti + '">' +
      opts(bs.map(function (b) { return [b.id, b.fullName + (b.title ? ' – ' + b.title : '')]; }), t.apTo || bs[0].id) + '</select></label></div></div>';
  }

  /** Ô người phụ trách xác nhận khi chấm một việc. */
  function confirmHtml(t, ti) {
    var rl = E.d.rule || {}, maxB = rl.maxBonus || 5;
    return '<div class="tx mg"><label>Tiến độ xác nhận (%)<input type="number" min="0" max="100" step="1" data-fld="mProgress" data-t="' + ti + '" value="' + h(t.mProgress == null ? 100 : t.mProgress) + '"></label>' +
      '<label>Ngày hoàn thành<input type="date" data-fld="mDone" data-t="' + ti + '" value="' + h(t.mDone || '') + '"></label>' +
      (rl.useBonus ? '<label>Điểm thưởng (%)<input type="number" min="0" max="' + maxB + '" step="0.5" data-fld="mBonus" data-t="' + ti + '" value="' + h(t.mBonus || 0) + '"></label>' : '') +
      (rl.useRating ? '<label class="ck"><input type="checkbox" data-fld="ot" data-t="' + ti + '"' + (t.ot ? ' checked' : '') + '>Vượt tiến độ</label>' +
      '<label class="ck"><input type="checkbox" data-fld="oq" data-t="' + ti + '"' + (t.oq ? ' checked' : '') + '>Vượt chất lượng</label>' : '') + '</div>';
  }

  /* ---------- Minh chứng ---------- */
  function evModal(ti) {
    var t = E.tasks[ti], d = E.d, list = t.ev || [], can = d.perms.canEdit && d.owner.id === S.user.id && (!t.locked || d.perms.selfScore);
    modal.innerHTML = '<div class="dlg" style="max-width:640px"><h2>Minh chứng của công việc số ' + (ti + 1) + '</h2><p class="small">' + h(t.name || '(chưa ghi tên công việc)') + '</p>' +
      '<div class="tbl-wrap"><table class="tbl"><tbody>' + (list.map(function (x) {
        return '<tr><td>📎 <b>' + h(x.id) + '</b>_' + h(x.name) + '<div class="muted small">' + fsize(x.size) + '</div></td><td class="right nowrap"><button class="btn sm" data-act="evView" data-id="' + h(x.id) + '">Xem</button>' +
          (can ? ' <button class="btn sm danger" data-act="evDel" data-id="' + h(x.id) + '" data-t="' + ti + '">Xoá</button>' : '') + '</td></tr>';
      }).join('') || '<tr><td class="muted">Chưa có minh chứng nào.</td></tr>') + '</tbody></table></div>' +
      (can && list.length < KPI_MAX_EVIDENCE ? '<label class="f" style="margin-top:12px"><span>Chọn tệp để tải lên (tối đa 10 MB)</span><input type="file" id="evFile"></label>' : '') +
      '<p class="muted small">Tệp được lưu trên Google Drive của cơ quan tại <b>KPIQTRI / ' + h(d.owner.id) + ' / ' + h(d.period.name.replace(/[\\\/]/g, '-')) + '</b>, tên tệp có mã minh chứng ở đầu. Mỗi công việc tối đa ' + KPI_MAX_EVIDENCE + ' minh chứng. Chỉ anh/chị, những người phụ trách phía trên và quản trị xem được.</p>' +
      '<div id="evSrcBox"></div><div class="actions"><button class="btn" data-act="closeModal">Đóng</button>' +
      (can && S.hasReports && list.length < KPI_MAX_EVIDENCE ? '<button class="btn" data-act="evSrc" data-t="' + ti + '">Lấy tệp kết quả của cấp dưới</button>' : '') +
      (can && list.length < KPI_MAX_EVIDENCE ? '<button class="btn primary" data-act="evUpload" data-t="' + ti + '">Tải lên</button>' : '') + '</div></div>';
  }
  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { reject(new Error('Không đọc được tệp.')); };
      r.readAsDataURL(file);
    });
  }
  function b64Blob(data, mime) {
    var bin = atob(data), n = bin.length, a = new Uint8Array(n);
    for (var i = 0; i < n; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: mime || 'application/octet-stream' });
  }

  /* ---------- Tìm và thêm việc từ kho công việc mẫu (trên phiếu tự đánh giá) ---------- */
  var LIBQ = { items: null, loading: false, sel: {} };
  function libBoxHtml() {
    return '<div class="lib no-print"><div class="lib-top"><label for="libQ"><b>Thêm việc từ kho công việc mẫu</b></label>' +
      '<input type="search" id="libQ" placeholder="Gõ mã công việc (ví dụ CV00012) hoặc một phần tên công việc" autocomplete="off">' +
      '<label class="ck"><input type="checkbox" id="libUnit">Tìm cả kho của người cùng đơn vị</label><button type="button" class="btn sm" data-act="libShow">Xem cả kho</button></div><div id="libList"></div></div>';
  }
  function plain(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'); }
  function libMatches() {
    var q = plain(($('#libQ') || {}).value).trim(), unit = ($('#libUnit') || {}).checked, words = q.split(/\s+/).filter(Boolean);
    return (LIBQ.items || []).filter(function (x) {
      if (!unit && x.userId !== S.user.id) return false;
      var hay = plain(x.id + ' ' + x.name + ' ' + x.product);
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }
  function libRender(force) {
    var box = $('#libList');
    if (!box) return;
    var q = ($('#libQ') || {}).value || '';
    if (!q.trim() && !force && !LIBQ.open) { box.innerHTML = ''; return; }
    if (!LIBQ.items) {
      box.innerHTML = '<div class="muted small" style="padding:8px 0">Đang tải kho công việc mẫu…</div>';
      if (!LIBQ.loading) {
        LIBQ.loading = true;
        api('libraryFind').then(function (r) { LIBQ.items = r.items; LIBQ.loading = false; libRender(force); }, function (e) { LIBQ.loading = false; box.innerHTML = '<div class="muted small">' + h(e.message) + '</div>'; });
      }
      return;
    }
    var all = libMatches(), list = all.slice(0, 60), have = {};
    E.tasks.forEach(function (t) { have[plain(t.name) + '|' + t.product] = true; });
    if (!all.length) { box.innerHTML = '<div class="muted small" style="padding:8px 0">' + (LIBQ.items.length ? 'Không thấy việc mẫu nào khớp.' : 'Kho công việc mẫu của anh/chị chưa có việc nào. Quản trị viên nhập kho ở mục Quản trị › Kho công việc mẫu.') + '</div>'; return; }
    box.innerHTML = '<div class="pick">' + list.map(function (x) {
      var c = KPI_calc(x.s), dup = have[plain(x.name) + '|' + x.product];
      return '<label><input type="checkbox" data-lib="' + h(x.id) + '"' + (LIBQ.sel[x.id] ? ' checked' : '') + '><span><b>' + h(x.id) + '</b> · ' + h(x.name) +
        '<br><span class="muted small">' + h(x.product) + ' · SL ' + fmt(x.qty) + (c ? ' · mức ' + x.s.join('-') + ' → ' + c.n + ' (' + fmt(c.point) + 'đ)' : ' · chưa có mức A–E') +
        (x.userId !== S.user.id ? ' · kho của ' + h(x.ownerName) : '') + (dup ? ' · <b>đã có trong phiếu</b>' : '') + '</span></span></label>';
    }).join('') + '</div><div class="actions" style="margin-top:8px"><button type="button" class="btn primary" data-act="libAdd">Thêm các việc đã tích vào phiếu</button>' +
      '<button type="button" class="btn" data-act="libAll">Tích tất cả việc đang thấy</button><button type="button" class="btn" data-act="libHide">Đóng danh sách</button>' +
      '<span class="muted small">Thấy ' + list.length + (all.length > list.length ? ' trong ' + all.length + ' việc khớp, gõ thêm để thu hẹp' : ' việc') + '</span></div>';
  }

  /* ---------- Quản trị kho công việc mẫu ---------- */
  var LIB = { unit: '', user: '', items: [], counts: {} };
  async function libLoad() {
    LIB.counts = (await api('adminLibraryList', {})).counts;
    LIB.items = LIB.user ? (await api('adminLibraryList', { userId: LIB.user })).items : [];
  }
  function libUsers() { return ADMIN.users.filter(function (u) { return u.unitId === LIB.unit; }).sort(function (a, b) { return KPI_LEVELS[a.level].rank - KPI_LEVELS[b.level].rank || a.fullName.localeCompare(b.fullName, 'vi'); }); }
  function libAdminHtml() {
    var users = LIB.unit ? libUsers() : [], who = ADMIN.users.filter(function (u) { return u.id === LIB.user; })[0], total = 0;
    Object.keys(LIB.counts).forEach(function (k) { total += LIB.counts[k]; });
    var html = '<div class="card"><h2>Kho công việc mẫu <span class="muted small" style="font-weight:400">· ' + total + ' việc mẫu của ' + Object.keys(LIB.counts).length + ' vị trí</span></h2>' +
      '<div class="grid cols-2"><label class="f"><span>1. Chọn đơn vị</span><select id="lbUnit"><option value="">– chọn đơn vị –</option>' + opts(unitOpts(), LIB.unit) + '</select></label>' +
      '<label class="f"><span>2. Chọn cá nhân trong đơn vị</span><select id="lbUser"' + (LIB.unit ? '' : ' disabled') + '><option value="">– chọn cá nhân –</option>' +
      opts(users.map(function (u) { return [u.id, u.fullName + ' – ' + (u.title || LEVEL[u.level]) + ' (' + (LIB.counts[u.id] || 0) + ' việc mẫu)']; }), LIB.user) + '</select></label></div>';
    if (!who) return html + '<p class="muted">Chọn đơn vị rồi chọn cá nhân để xem, thêm, sửa kho công việc mẫu của vị trí đó. Mỗi việc mẫu gắn với số CCCD của vị trí; cán bộ tìm theo mã hoặc tên rồi thêm vào phiếu tự đánh giá, kèm sẵn mức A–E.</p></div>';
    html += '<div class="actions" style="justify-content:space-between;margin:4px 0 12px"><div><b>' + h(who.fullName) + '</b> <span class="muted">· CCCD ' + h(who.id) + ' · ' + LIB.items.length + ' việc mẫu</span></div><div class="actions">' +
      '<button class="btn" data-act="lbImportOpen">Đẩy lên kho bằng Excel</button><button class="btn" data-act="lbExcel">Xuất ra Excel</button><button class="btn primary" data-act="lbEdit" data-id="">Thêm việc mẫu</button></div></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Mã công việc</th><th class="num">TT</th><th>Tên công việc</th><th>Sản phẩm</th><th class="num">Số lượng</th>' +
      M.factors.map(function (f) { return '<th class="center" title="' + h(f.name) + '">' + f.key + '</th>'; }).join('') + '<th class="num">S</th><th>N</th><th class="num">Điểm</th><th></th></tr></thead><tbody>' +
      (LIB.items.map(function (x, i) {
        var c = KPI_calc(x.s);
        return '<tr><td class="nowrap"><b>' + h(x.id) + '</b></td><td class="num">' + (i + 1) + '</td><td>' + h(x.name) + '</td><td>' + h(x.product) + '</td><td class="num">' + fmt(x.qty) + '</td>' +
          x.s.map(function (v, k) { return '<td class="center" title="' + (v ? h(M.factors[k].levels[v - 1][0]) : 'Chưa chọn') + '">' + (v || '<span class="muted">–</span>') + '</td>'; }).join('') +
          '<td class="num">' + (c ? fmt(c.s) : '') + '</td><td>' + (c ? '<span class="n n' + c.n.slice(1) + '">' + c.n + '</span>' : '') + '</td><td class="num"><b>' + (c ? fmt(c.point) : '') + '</b></td>' +
          '<td class="right nowrap"><button class="btn sm" data-act="lbEdit" data-id="' + h(x.id) + '">Sửa</button> <button class="btn sm danger" data-act="lbDel" data-id="' + h(x.id) + '">Xoá</button></td></tr>';
      }).join('') || '<tr><td colspan="14" class="muted center">Vị trí này chưa có việc mẫu nào.</td></tr>') + '</tbody></table></div></div>';
    return html;
  }
  function libRedraw() { $('#view').innerHTML = adminHtml('library'); }
  /** Chuyển các dòng của một sheet theo mẫu "Văn phòng" (TT, Tên công việc, Sản phẩm, Số lượng, Tháng, A, B, C, D, E) thành việc mẫu; việc trùng tên và sản phẩm chỉ giữ một, ưu tiên dòng đã đủ mức A–E. */
  function libFromRows(rows) {
    var map = {}, order = [];
    rows.forEach(function (r) {
      r = (r || []).map(function (x) { return String(x == null ? '' : x).trim(); });
      if (!r.length || /^(tt|stt)$/i.test(r[0]) || /^tên công việc/i.test(r[0]) || /^tên công việc/i.test(r[1] || '') || /^[A-E] - /.test(r[5] || '')) return;
      if (r.length > 1 && (/^\d+([.,]0+)?$/.test(r[0]) || r[0] === '')) r = r.slice(1);
      var name = (r[0] || '').replace(/\s*\n\s*/g, ' ').trim();
      if (!name) return;
      var q = Number(String(r[2] || '').replace(',', '.')), s = [0, 0, 0, 0, 0];
      for (var i = 0; i < 5; i++) s[i] = levelOf(i, r[4 + i]);
      var it = { name: name, product: M.products.indexOf(r[1]) >= 0 ? r[1] : 'Khác', qty: q > 0 ? q : 1, month: /^T\d{1,2}\/\d{4}$/.test(r[3] || '') ? r[3] : '', s: s };
      var key = plain(name) + '|' + it.product;
      if (!map[key]) { map[key] = it; order.push(key); }
      else if (!KPI_calc(map[key].s) && KPI_calc(s)) map[key] = it;
    });
    return order.map(function (k) { return map[k]; });
  }
  var LBX = null; // tệp Excel đang chọn để đẩy lên kho
  function lbImportBody() {
    if (!LBX) return '<p class="muted small">Chưa chọn tệp.</p>';
    var items = LBX.sheets[LBX.sheet] || [], miss = items.filter(function (x) { return !KPI_calc(x.s); }).length;
    return '<label class="f"><span>Sheet chứa công việc của vị trí này</span><select id="lbSheet">' + opts(Object.keys(LBX.sheets).map(function (n) { return [n, n + ' (' + LBX.sheets[n].length + ' việc)']; }), LBX.sheet) + '</select></label>' +
      '<p class="small">Nhận ra <b>' + items.length + '</b> việc khác nhau' + (miss ? ', trong đó ' + miss + ' việc chưa đủ mức A–E (vẫn đưa vào kho, cán bộ tự chọn mức khi dùng)' : '') + '.</p>' +
      '<div class="pick" style="max-height:30vh">' + items.slice(0, 200).map(function (x) { var c = KPI_calc(x.s); return '<label style="cursor:default"><span>' + h(x.name) + '<br><span class="muted small">' + h(x.product) + ' · SL ' + fmt(x.qty) + (c ? ' · ' + c.n : ' · chưa có mức') + '</span></span></label>'; }).join('') + '</div>' +
      '<label class="chk" style="margin-top:12px"><input type="checkbox" id="lbReplace">Thay toàn bộ kho hiện có của vị trí này (không tích: chỉ thêm việc chưa có)</label>';
  }

  /* ---------- Xếp loại ---------- */
  var RT = null;
  function rateSel(kind, r, cur) {
    return '<select data-rk="' + kind + '" data-u="' + h(r.user.id) + '"><option value="">–</option>' + opts(Object.keys(RATE_SHORT).map(function (k) { return [k, RATE_SHORT[k]]; }), cur) + '</select>';
  }
  function rateBadge(k) { return k ? '<span class="badge ' + RATE_BADGE[k] + '">' + RATE_SHORT[k] + '</span>' : '<span class="muted">–</span>'; }
  function ratingHtml() {
    var d = RT, rl = d.rule, open = d.phase !== 'khoa', staff = d.role.staff && open, rows = d.rows.slice().sort(function (a, b) { return b.total - a.total || a.user.fullName.localeCompare(b.user.fullName, 'vi'); });
    var anyProp = open && rows.some(function (r) { return r.can.propose; }), anyVote = open && rows.some(function (r) { return r.can.vote; });
    var q = d.quota, p = period();
    var html = '<div class="card"><h2>Xếp loại chất lượng · ' + h(p.name) + '</h2><div class="stats" style="margin-bottom:12px">' +
      '<div class="stat"><div class="v">' + rows.length + '</div><div class="l">Người trong danh sách</div></div>' +
      '<div class="stat' + (q.proposed > q.proposedMax ? ' s-none' : '') + '"><div class="v">' + q.proposed + ' / ' + q.proposedMax + '</div><div class="l">Tham mưu đề xuất xuất sắc / mức tối đa</div><div class="x">không quá ' + rl.quota + '% của ' + q.proposedBase + ' người từ “Tốt” trở lên</div></div>' +
      '<div class="stat s-done"><div class="v">' + q.decided + ' / ' + q.decidedMax + '</div><div class="l">Đã chốt xuất sắc / mức tối đa</div><div class="x">' + q.decidedBase + ' người đã chốt từ “Tốt” trở lên</div></div>' +
      '<div class="stat"><div class="v">' + d.voters + '</div><div class="l">Thành viên biểu quyết</div><div class="x">' + (d.voters ? 'quản trị khai ở Quản trị › Người dùng' : 'chưa khai: chốt theo đề xuất của tham mưu') + '</div></div></div>' +
      '<p class="muted small" style="margin:0">Quy trình: lãnh đạo trực tiếp đề xuất → bộ phận tham mưu tổng hợp, nhập điểm tiêu chí chung và trình → tập thể lãnh đạo biểu quyết → chốt kết quả. ' +
      'Tổng điểm (thang 100) = tiêu chí chung (tối đa ' + rl.common + ') + kết quả nhiệm vụ (tối đa ' + (100 - rl.common) + ', theo tiến độ được xác nhận của các việc đã chấm). ' +
      'Điều kiện xét xuất sắc: tổng điểm từ ' + rl.minScore + ', hoàn thành 100% nhiệm vụ, ít nhất ' + rl.minOver + '% nhiệm vụ vượt mức cả tiến độ lẫn chất lượng.</p></div>';
    if (!open) html += '<div class="banner gray">Kỳ đánh giá đã khoá, bảng xếp loại chỉ xem.</div>';
    html += '<div class="card"><div class="tbl-wrap"><table class="tbl rate"><thead><tr><th>Họ tên</th><th class="num">Việc đã chấm</th><th class="num">Hoàn thành</th><th class="num">Vượt mức</th><th class="num">Điểm KPI</th>' +
      '<th class="num">Tiêu chí chung</th><th class="num">Kết quả nhiệm vụ</th><th class="num">Tổng điểm</th><th class="center">Đủ điều kiện xuất sắc</th><th>Lãnh đạo đề xuất</th><th>Tham mưu đề xuất</th><th>Biểu quyết</th><th>Kết quả</th></tr></thead><tbody>' +
      (rows.map(function (r) {
        var tally = Object.keys(RATE_SHORT).filter(function (k) { return r.tally[k]; }).map(function (k) { return RATE_SHORT[k] + ': ' + r.tally[k]; }).join(', ');
        var edit = staff && !r.result;
        return '<tr><td><b>' + h(r.user.fullName) + '</b><div class="muted small">' + h(r.user.title || LEVEL[r.user.level]) + ' · ' + h(unitName(r.user.unitId)) + '</div></td>' +
          '<td class="num">' + r.scored + '/' + r.tasks + '</td><td class="num">' + fmt(r.donePct) + '%</td><td class="num">' + fmt(r.overPct) + '%</td><td class="num">' + fmt(r.points) + '</td>' +
          '<td class="num">' + (edit ? '<input type="number" min="0" max="' + rl.common + '" step="0.5" data-rk="common" data-u="' + h(r.user.id) + '" value="' + h(r.common) + '">' : fmt(r.common)) + '</td>' +
          '<td class="num">' + fmt(r.taskScore) + '</td><td class="num"><b>' + fmt(r.total) + '</b></td>' +
          '<td class="center">' + (r.eligible ? '<span class="badge b-green">Đủ</span>' : '<span class="badge b-gray" title="' + h(r.why) + '">Chưa</span><div class="muted small">' + h(r.why) + '</div>') + '</td>' +
          '<td>' + (open && r.can.propose ? rateSel('mgr', r, r.mgrLevel) : rateBadge(r.mgrLevel)) + '</td>' +
          '<td>' + (edit ? rateSel('staff', r, r.staffLevel) : rateBadge(r.staffLevel)) + (r.submitted && !r.result ? '<div class="muted small">đã trình</div>' : '') + '</td>' +
          '<td>' + (open && r.can.vote ? rateSel('vote', r, r.myVote) : (r.myVote ? 'Tôi: ' + RATE_SHORT[r.myVote] : '')) + (r.votes ? '<div class="muted small">' + r.votes + ' phiếu' + (tally ? ' · ' + h(tally) : '') + '</div>' : (r.submitted && !r.result ? '<div class="muted small">chưa có phiếu</div>' : '')) + '</td>' +
          '<td>' + (r.result ? '<b>' + h(KPI_RATE[r.result]) + '</b>' + (staff ? '<div><button class="btn sm" data-act="rtReopen" data-u="' + h(r.user.id) + '">Mở lại</button></div>' : '') : '<span class="muted">Chưa chốt</span>') + '</td></tr>';
      }).join('') || '<tr><td colspan="13" class="muted center">Không có ai trong phạm vi của anh/chị.</td></tr>') + '</tbody></table></div>' +
      '<div class="actions no-print" style="margin-top:12px">' + (anyProp ? '<button class="btn primary" data-act="rtSave" data-m="mgr">Lưu đề xuất của tôi</button>' : '') +
      (staff ? '<button class="btn" data-act="rtSave" data-m="staff">Lưu tham mưu</button><button class="btn primary" data-act="rtSave" data-m="submit">Lưu và trình biểu quyết</button><button class="btn ok" data-act="rtSave" data-m="decide">Chốt kết quả</button>' : '') +
      (anyVote ? '<button class="btn primary" data-act="rtSave" data-m="vote">Gửi phiếu biểu quyết</button>' : '') + '<button class="btn" data-act="rtExcel">Xuất Excel</button></div></div>';
    return html;
  }

  Object.assign(ACT, {
    evOpen: function (el) { evModal(+el.dataset.t); },
    evUpload: function (el) {
      var ti = +el.dataset.t, t = E.tasks[ti], file = ($('#evFile').files || [])[0];
      if (!file) return toast('Chưa chọn tệp.', true);
      if (file.size > 10 * 1024 * 1024) return toast('Tệp quá lớn (tối đa 10 MB).', true);
      run(el, async function () {
        toast('Đang tải tệp lên Google Drive…');
        var r = await api('evidenceAdd', { periodId: S.periodId, taskId: t.id, name: file.name, mime: file.type, data: await readFile(file) });
        t.ev = r.items;
        redrawTable(); evModal(ti);
        toast('Đã tải lên ' + file.name + '.');
      });
    },
    evDel: function (el) {
      var ti = +el.dataset.t;
      if (!confirm('Xoá minh chứng này? Tệp trên Drive sẽ vào thùng rác.')) return;
      run(el, async function () {
        E.tasks[ti].ev = (await api('evidenceRemove', { id: el.dataset.id })).items;
        redrawTable(); evModal(ti);
        toast('Đã xoá minh chứng.');
      });
    },
    evView: function (el) {
      var w = window.open('', '_blank'); // mở sẵn cửa sổ ngay lúc bấm để trình duyệt không chặn
      run(el.tagName === 'BUTTON' ? el : null, async function () {
        try {
          var r = await api('evidenceGet', { id: el.dataset.id }), url = URL.createObjectURL(b64Blob(r.data, r.mime));
          if (w) w.location = url;
          else { var a = document.createElement('a'); a.href = url; a.download = r.name; document.body.appendChild(a); a.click(); a.remove(); }
        } catch (e) { if (w) w.close(); throw e; }
      });
    },
    fbOpen: function (el) {
      var ti = +el.dataset.t, t = E.tasks[ti];
      modal.innerHTML = '<div class="dlg"><h2>Phản hồi không tán thành kết quả chấm</h2><p class="small">' + h(t.name) + '</p>' +
        '<label class="f"><span>Nội dung phản hồi gửi người phụ trách</span><textarea id="fbText" rows="4" placeholder="Nêu rõ không tán thành điểm nào và căn cứ">' + h(t.fb || '') + '</textarea></label>' +
        '<div class="actions"><button class="btn" data-act="closeModal">Huỷ</button><button class="btn primary" data-act="fbSend" data-t="' + ti + '">Gửi phản hồi</button></div></div>';
      $('#fbText').focus();
    },
    fbSend: function (el) {
      var t = E.tasks[+el.dataset.t], text = $('#fbText').value.trim();
      if (!text) return toast('Chưa ghi nội dung phản hồi.', true);
      var dirty = E.d.perms.canEdit && !confirm('Gửi phản hồi sẽ tải lại phiếu; các thay đổi chưa lưu trên phiếu sẽ mất. Tiếp tục?');
      if (dirty) return;
      run(el, async function () {
        var d = await api('feedback', { periodId: S.periodId, taskId: t.id, text: text });
        modal.innerHTML = ''; S.ov = null;
        setEval(d);
        toast('Đã gửi phản hồi cho người phụ trách.');
      });
    },
    libShow: function () { LIBQ.open = true; libRender(true); },
    libHide: function () { LIBQ.open = false; LIBQ.sel = {}; var q = $('#libQ'); if (q) q.value = ''; libRender(); },
    libAll: function () { libMatches().slice(0, 60).forEach(function (x) { LIBQ.sel[x.id] = true; }); libRender(true); },
    libAdd: function () {
      var add = (LIBQ.items || []).filter(function (x) { return LIBQ.sel[x.id]; }).map(function (x) {
        var t = blankTask();
        t.name = x.name; t.product = x.product; t.qty = x.qty; t.s = x.s.slice();
        return t;
      });
      if (!add.length) return toast('Chưa tích việc mẫu nào.', true);
      E.tasks = E.tasks.filter(function (t) { return t.name || t.code || KPI_calc(t.s); }).concat(add);
      LIBQ.sel = {};
      redrawTable(); libRender(true);
      toast('Đã thêm ' + add.length + ' việc từ kho vào phiếu, kèm sẵn sản phẩm, số lượng và mức A–E. Kiểm tra rồi lưu phiếu.');
    },

    lbEdit: function (el) {
      var cur = LIB.items.filter(function (x) { return x.id === el.dataset.id; })[0] || { name: '', product: 'Công văn', qty: 1, s: [0, 0, 0, 0, 0] };
      var val = { name: cur.name, product: cur.product, qty: cur.qty };
      var fields = [['name', 'Tên công việc', 'textarea'], ['product', 'Sản phẩm', 'select', M.products.map(function (x) { return [x, x]; })], ['qty', 'Số lượng sản phẩm', 'number']];
      M.factors.forEach(function (f, i) {
        val['s' + i] = cur.s[i] || 0;
        fields.push(['s' + i, f.key + ' – ' + f.name, 'select', [[0, '– chưa chọn –']].concat(f.levels.map(function (l, k) { return [k + 1, (k + 1) + ' · ' + l[0]]; }))]);
      });
      formDialog(cur.id ? 'Sửa việc mẫu ' + cur.id : 'Thêm việc mẫu', fields, val).then(async function (res) {
        if (!res) return;
        try {
          res.button.disabled = true;
          var v = res.values, item = { id: cur.id || '', name: v.name, product: v.product, qty: v.qty, month: cur.month || '', s: [0, 1, 2, 3, 4].map(function (i) { return +v['s' + i]; }) };
          var r = await api('adminLibrarySave', { userId: LIB.user, item: item });
          LIB.items = r.items; LIB.counts[LIB.user] = r.items.length; LIBQ.items = null;
          modal.innerHTML = ''; libRedraw();
          toast('Đã lưu việc mẫu ' + r.id + '.');
        } catch (e) { res.button.disabled = false; toast(e.message, true); }
      });
    },
    lbDel: function (el) {
      if (!confirm('Xoá việc mẫu ' + el.dataset.id + ' khỏi kho?')) return;
      run(el, async function () {
        LIB.items = (await api('adminLibraryDelete', { id: el.dataset.id })).items; LIB.counts[LIB.user] = LIB.items.length; LIBQ.items = null;
        libRedraw(); toast('Đã xoá.');
      });
    },
    lbExcel: function (el) {
      run(el, async function () {
        if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
        var who = ADMIN.users.filter(function (u) { return u.id === LIB.user; })[0], fh = M.factors.map(function (f) { return f.key + ' - ' + f.name; });
        var aoa = [['TT', 'Tên công việc', 'Sản phẩm', 'Số lượng sản phẩm', 'Tháng thực hiện', 'Cán bộ tự đánh giá', '', '', '', '', 'Công thức tự tính toán', '', '', 'CCCD', 'Mã công việc'],
          ['', '', '', '', ''].concat(fh, ['S', 'N', 'Điểm của N', '', ''])];
        LIB.items.forEach(function (x, i) {
          var c = KPI_calc(x.s);
          aoa.push([i + 1, x.name, x.product, x.qty, x.month].concat(x.s.map(function (v, k) { return v ? M.factors[k].levels[v - 1][0] : ''; }), c ? [c.s, c.n, c.point] : ['', '', ''], [who.id, x.id]));
        });
        var ws = XLSX.utils.aoa_to_sheet(aoa);
        ws['!cols'] = [{ wch: 5 }, { wch: 60 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 22 }, { wch: 30 }, { wch: 30 }, { wch: 30 }, { wch: 30 }, { wch: 6 }, { wch: 6 }, { wch: 10 }, { wch: 14 }, { wch: 12 }];
        var wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, who.fullName.replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31));
        XLSX.writeFile(wb, 'KhoCongViecMau_' + who.fullName.replace(/[^\p{L}\p{N}]+/gu, '_') + '.xlsx');
      });
    },
    lbImportOpen: function () {
      LBX = null;
      var who = ADMIN.users.filter(function (u) { return u.id === LIB.user; })[0];
      modal.innerHTML = '<div class="dlg" style="max-width:720px"><h2>Đẩy lên kho bằng Excel · ' + h(who.fullName) + '</h2>' +
        '<p class="small">Chọn tệp Excel theo mẫu như tệp <b>Văn phòng.xlsx</b>: mỗi vị trí một sheet, các cột TT, Tên công việc, Sản phẩm, Số lượng sản phẩm, Tháng thực hiện, A, B, C, D, E. Tệp do nút “Xuất ra Excel” tạo ra cũng dùng được.</p>' +
        '<label class="f"><span>Tệp Excel (.xlsx)</span><input type="file" id="lbFile" accept=".xlsx,.xls"></label><div id="lbBody">' + lbImportBody() + '</div>' +
        '<div class="actions"><button class="btn" data-act="closeModal">Huỷ</button><button class="btn primary" data-act="lbImportApply">Đẩy lên kho</button></div></div>';
    },
    lbImportApply: function (el) {
      var items = LBX ? LBX.sheets[LBX.sheet] || [] : [];
      if (!items.length) return toast('Chưa có việc nào để đẩy lên. Chọn tệp và sheet trước.', true);
      var replace = $('#lbReplace').checked;
      if (replace && !confirm('Thay toàn bộ ' + LIB.items.length + ' việc mẫu hiện có của vị trí này bằng ' + items.length + ' việc trong tệp?')) return;
      run(el, async function () {
        var r = await api('adminLibraryImport', { userId: LIB.user, items: items, replace: replace });
        LIB.items = r.items; LIB.counts[LIB.user] = r.items.length; LIBQ.items = null;
        modal.innerHTML = ''; libRedraw();
        toast('Đã đưa ' + r.added + ' việc mẫu vào kho' + (r.added < items.length ? ' (bỏ qua ' + (items.length - r.added) + ' việc đã có)' : '') + '.');
      });
    },

    rtSave: function (el) {
      var mode = el.dataset.m, pick = function (kind) {
        var out = {};
        document.querySelectorAll('[data-rk="' + kind + '"]').forEach(function (x) { out[x.dataset.u] = x.value; });
        return out;
      };
      var action, data = { periodId: S.periodId }, msg;
      if (mode === 'mgr') { var m = pick('mgr'); action = 'ratingPropose'; data.items = Object.keys(m).map(function (u) { return { userId: u, level: m[u] }; }); msg = 'Đã lưu đề xuất.'; }
      else if (mode === 'vote') { var v = pick('vote'); action = 'ratingVote'; data.items = Object.keys(v).map(function (u) { return { userId: u, level: v[u] }; }); msg = 'Đã ghi phiếu biểu quyết.'; }
      else if (mode === 'decide') { if (!confirm('Chốt kết quả xếp loại cho những người đã trình biểu quyết?')) return; action = 'ratingDecide'; msg = 'Đã chốt kết quả.'; }
      else {
        var st = pick('staff'), cm = pick('common');
        action = 'ratingStaff'; data.submit = mode === 'submit';
        data.items = Object.keys(st).filter(function (u) { return !data.submit || st[u]; }).map(function (u) { return { userId: u, level: st[u], common: cm[u] }; });
        if (data.submit && !data.items.length) return toast('Chưa đề xuất mức xếp loại cho ai.', true);
        if (data.submit && !confirm('Trình tập thể biểu quyết ' + data.items.length + ' người đã có đề xuất?')) return;
        msg = data.submit ? 'Đã trình biểu quyết ' + data.items.length + ' người.' : 'Đã lưu phần tham mưu.';
      }
      run(el, async function () { RT = await api(action, data); $('#view').innerHTML = ratingHtml(); toast(msg); });
    },
    rtReopen: function (el) {
      if (!confirm('Mở lại kết quả đã chốt của người này để biểu quyết, chốt lại?')) return;
      run(el, async function () { RT = await api('ratingReopen', { periodId: S.periodId, userId: el.dataset.u }); $('#view').innerHTML = ratingHtml(); toast('Đã mở lại.'); });
    },
    rtExcel: function (el) {
      run(el, async function () {
        if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
        var p = period(), lv = function (k) { return k ? KPI_RATE[k] : ''; };
        var aoa = [[S.config.orgName], ['BẢNG TỔNG HỢP XẾP LOẠI CHẤT LƯỢNG – ' + p.name.toUpperCase()], [],
          ['TT', 'Họ tên', 'CCCD', 'Chức vụ', 'Đơn vị', 'Việc đã chấm', 'Tổng số việc', 'Hoàn thành (%)', 'Vượt mức (%)', 'Điểm KPI', 'Tiêu chí chung', 'Kết quả nhiệm vụ', 'Tổng điểm', 'Đủ điều kiện xuất sắc', 'Lãnh đạo đề xuất', 'Tham mưu đề xuất', 'Số phiếu biểu quyết', 'Kết quả']];
        RT.rows.slice().sort(function (a, b) { return b.total - a.total; }).forEach(function (r, i) {
          aoa.push([i + 1, r.user.fullName, r.user.id, r.user.title, unitName(r.user.unitId), r.scored, r.tasks, r.donePct, r.overPct, r.points == null ? '' : r.points, r.common, r.taskScore, r.total, r.eligible ? 'Đủ' : 'Chưa: ' + r.why, lv(r.mgrLevel), lv(r.staffLevel), r.votes, lv(r.result)]);
        });
        var wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Xếp loại');
        XLSX.writeFile(wb, 'XepLoai_' + p.name.replace(/[^\p{L}\p{N}]+/gu, '_') + '.xlsx');
      });
    }
  });
  document.addEventListener('input', function (ev) { if (ev.target.id === 'libQ') libRender(); });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.id === 'libUnit') return libRender(true);
    if (el.dataset && el.dataset.lib !== undefined) { LIBQ.sel[el.dataset.lib] = el.checked; return; }
    if (el.id === 'lbUnit') { LIB.unit = el.value; LIB.user = ''; LIB.items = []; return libRedraw(); }
    if (el.id === 'lbUser') { LIB.user = el.value; LIB.items = []; libRedraw(); if (LIB.user) run(null, async function () { LIB.items = (await api('adminLibraryList', { userId: LIB.user })).items; libRedraw(); }); return; }
    if (el.id === 'lbSheet' && LBX) { LBX.sheet = el.value; $('#lbBody').innerHTML = lbImportBody(); return; }
    if (el.id === 'lbFile' && el.files[0]) {
      var file = el.files[0];
      run(null, async function () {
        if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
        var wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }), sheets = {};
        wb.SheetNames.forEach(function (n) { var items = libFromRows(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false })); if (items.length) sheets[n] = items; });
        var names = Object.keys(sheets);
        if (!names.length) { LBX = null; $('#lbBody').innerHTML = '<p class="muted small">Không nhận ra công việc nào trong tệp.</p>'; return; }
        var who = ADMIN.users.filter(function (u) { return u.id === LIB.user; })[0], last = plain(who.fullName).split(' ').slice(-2);
        var guess = names.filter(function (n) { return plain(n).indexOf(last.join(' ')) >= 0; })[0] || names.filter(function (n) { return plain(n).split(/[^a-z]+/).indexOf(last[1]) >= 0; })[0] ||
          names.slice().sort(function (x, y) { return sheets[y].length - sheets[x].length; })[0]; // không khớp tên thì lấy sheet nhiều việc nhất
        LBX = { sheets: sheets, sheet: guess };
        $('#lbBody').innerHTML = lbImportBody();
      });
    }
  });

  /* =====================================================================
   * DANH MỤC SẢN PHẨM (thí điểm KPI của Tổ giúp việc): chọn loại → chọn sản phẩm → thêm vào phiếu;
   * điểm giao chuẩn G = điểm chuẩn × số lượng; người phụ trách xác nhận hệ số H, Q, T; điểm thực đạt P.
   * ===================================================================== */
  function cK(t, key) { return KPI_taskCalc(t, key, (E && E.d && E.d.rule) || S.config.rule); }
  function f4(n) { return has(n) ? Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 4 }) : '–'; }
  var CATQ = { sel: {} };
  async function ensureCat() { if (!S.cat) S.cat = (await api('catalog')).items; return S.cat; }
  function catTypes() { var seen = {}, out = []; (S.cat || []).forEach(function (c) { if (c.active && !seen[c.type]) { seen[c.type] = 0; out.push(c.type); } if (c.active) seen[c.type]++; }); return out.map(function (t) { return [t, t + ' (' + seen[t] + ')']; }); }
  function catBoxHtml() {
    return '<div class="lib no-print"><div class="lib-top"><label for="catType"><b>Thêm công việc từ Danh mục sản phẩm</b></label>' +
      '<select id="catType"><option value="">– chọn loại sản phẩm –</option>' + opts(catTypes(), CATQ.type || '') + '</select>' +
      '<input type="search" id="catQ" placeholder="hoặc gõ mã, tên sản phẩm (ví dụ: CV03, báo cáo tháng)" autocomplete="off"></div><div id="catList">' + (S.cat ? '' : '<div class="muted small" style="padding:8px 0">Đang tải danh mục sản phẩm…</div>') + '</div></div>';
  }
  function catMatches() {
    var type = ($('#catType') || {}).value || '', words = plain(($('#catQ') || {}).value).trim().split(/\s+/).filter(Boolean);
    if (!type && !words.length) return null;
    var q = words.join(' '), rank = function (c) { return plain(c.id) === q ? 0 : plain(c.id + ' ' + c.name).indexOf(q) >= 0 ? 1 : words.every(function (w) { return plain(c.id + ' ' + c.name + ' ' + c.type).indexOf(w) >= 0; }) ? 2 : 3; };
    return (S.cat || []).filter(function (c) {
      if (!c.active || (type && c.type !== type)) return false;
      var hay = plain(c.id + ' ' + c.name + ' ' + c.type + ' ' + c.purpose + ' ' + c.example);
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    }).sort(function (a, b) { return words.length ? rank(a) - rank(b) || a.order - b.order : a.order - b.order; }); // khớp mã, tên xếp trước; khớp ở phần ví dụ xếp sau
  }
  function catRender() {
    var box = $('#catList');
    if (!box || !S.cat) return;
    var list = catMatches();
    if (!list) { box.innerHTML = ''; return; }
    if (!list.length) { box.innerHTML = '<div class="muted small" style="padding:8px 0">Không có sản phẩm nào khớp. Việc chưa có trong danh mục: chọn loại “Khác” (mã K01, tính theo số giờ thực hiện) và ghi rõ nội dung.</div>'; return; }
    box.innerHTML = '<div class="pick cat">' + list.map(function (c) {
      return '<label><input type="checkbox" data-cat="' + h(c.id) + '"' + (CATQ.sel[c.id] ? ' checked' : '') + '><span><b>' + h(c.id) + '</b> · ' + h(c.name) +
        '<br><span class="muted small">' + h(c.level) + ' · <b>' + f4(c.point) + ' điểm</b>/' + h(c.unit || 'sản phẩm') + ' · thời gian chuẩn ' + h(c.time) + (c.purpose && c.purpose !== c.type ? ' · ' + h(c.purpose) : '') +
        (c.example ? '<br>Ví dụ: ' + h(c.example.slice(0, 260)) + (c.example.length > 260 ? '…' : '') : '') + '</span></span>' +
        '<button type="button" class="btn sm primary" data-act="catOne" data-id="' + h(c.id) + '">Thêm</button></label>';
    }).join('') + '</div><div class="actions" style="margin-top:8px"><button type="button" class="btn primary" data-act="catAdd">Thêm các sản phẩm đã tích vào phiếu</button>' +
      '<button type="button" class="btn" data-act="catAll">Tích tất cả đang thấy</button><button type="button" class="btn" data-act="catHide">Đóng danh sách</button>' +
      '<span class="muted small">' + list.length + ' sản phẩm. Thêm xong, ghi rõ tên việc đã làm và nhập số lượng.</span></div>';
  }
  /** Tạo dòng công việc từ một mã trong danh mục. Người phụ trách thêm cho cấp dưới thì là việc mới chờ giao hoặc xác nhận. */
  function catTask(c) {
    var t = E.canMgr ? blankMgrTask() : blankTask();
    t.code = c.id; t.name = c.name; t.product = c.type; t.unit = c.unit; t.std = c.point; t.hours = c.hours; t.n = c.level; t.qty = 1;
    if (E.canMgr) { t.H = 1; t.Q = 1; t.T = 1; E.sel[t.id] = true; E.showMgr = true; }
    return t;
  }
  function catPush(ids) {
    var add = (S.cat || []).filter(function (c) { return ids.indexOf(c.id) >= 0; }).map(catTask);
    if (!add.length) return toast('Chưa tích sản phẩm nào.', true);
    E.tasks = E.tasks.filter(function (t) { return t.name || t.code || KPI_calc(t.s); }).concat(add);
    CATQ.sel = {};
    redrawTable(); catRender();
    toast('Đã thêm ' + add.length + ' công việc từ danh mục. Ghi rõ tên việc, nhập số lượng' + (E.canMgr ? ' rồi bấm Giao việc hoặc Xác nhận.' : ' rồi lưu phiếu.'));
  }
  /** Gợi ý hệ số tiến độ theo số ngày làm việc chậm so với hạn. */
  function suggestT(t) {
    var done = t.mDone || t.doneDate;
    if (!t.deadline || !done || done <= t.deadline) return 1;
    var n = 0, d = new Date(t.deadline + 'T00:00:00'), e = new Date(done + 'T00:00:00');
    for (var g = 0; d < e && g < 400; g++) { d = new Date(d.getTime() + 86400000); var w = d.getDay(); if (w >= 1 && w <= 5) n++; }
    return n <= 0 ? 1 : n < 2 ? 0.5 : 0;
  }
  function hqtSel(t, ti, k) {
    return '<label>' + k + '<select data-hqt="' + k + '" data-t="' + ti + '" title="' + { H: 'Khối lượng hoàn thành', Q: 'Chất lượng sản phẩm', T: 'Tiến độ thực hiện' }[k] + '">' +
      KPI_HQT[k].map(function (o) { return '<option value="' + o[0] + '"' + (Number(t[k]) === o[0] ? ' selected' : '') + ' title="' + h(o[1]) + '">' + fmt(o[0]) + ' · ' + h(o[1]) + '</option>'; }).join('') + '</select></label>';
  }
  /** Ô gộp 5 cột A–E của việc trong danh mục. Khối tự kê: thông tin mã; khối lãnh đạo: hệ số H, Q, T. */
  function catCells(t, ti, key, editable) {
    if (key === 's') return '<td class="lv cat" colspan="5"><b>' + h(t.code) + '</b> · ' + h(t.n) + ' · điểm chuẩn <b>' + f4(t.std) + '</b>/' + h(t.unit || 'sản phẩm') + '<div class="muted small" data-g="' + ti + '">' + gText(t) + '</div></td>';
    if (editable) return '<td class="lv cat" colspan="5"><div class="hqt">' + hqtSel(t, ti, 'H') + hqtSel(t, ti, 'Q') + hqtSel(t, ti, 'T') + '</div></td>';
    return '<td class="lv cat" colspan="5">' + (cK(t, 'm') ? 'H <b>' + fmt(t.H) + '</b> · Q <b>' + fmt(t.Q) + '</b> · T <b>' + fmt(t.T) + '</b><div class="muted small">Điểm thực đạt P = G × ' + fmt(KPI_factor(t, (E.d || {}).rule)) + ' = <b>' + f4(Math.round(cK(t, 'm').point * (Number(t.qty) || 0) * 1e4) / 1e4) + '</b></div>' : '<span class="muted">Chưa xác nhận</span>') + '</td>';
  }
  /** Dòng tính điểm của việc trong danh mục: G theo điểm chuẩn (hoặc theo A–E nếu đã điều chỉnh), và P sau khi người phụ trách xác nhận. */
  function gText(t) {
    var q = Number(t.qty) || 0, s = cK(t, 's'), m = cK(t, 'm'), r = function (x) { return f4(Math.round(x * 1e4) / 1e4); };
    var g = m ? m.base : s.point;
    var out = 'Điểm giao chuẩn G = ' + f4(g) + ' × ' + fmt(q) + ' = <b>' + r(g * q) + '</b>' +
      (m && m.adj ? ' (lãnh đạo điều chỉnh định mức theo A–E: ' + h(m.n) + ' thay cho ' + h(t.n) + ')' :
        s.prop ? '<br><span class="muted">Cán bộ đề xuất điều chỉnh theo A–E: ' + h(s.prop.n) + ' (' + f4(s.prop.point) + ' điểm) – chỉ có hiệu lực khi lãnh đạo chọn A–E ở khối đánh giá.</span>' : '');
    if (m) out += '<br>Xác nhận: H <b>' + fmt(t.H) + '</b> · Q <b>' + fmt(t.Q) + '</b> · T <b>' + fmt(t.T) + '</b>' +
      ' → điểm thực đạt P = <b>' + r(m.point * q * (1 + (Number(t.mBonus) || 0) / 100)) + '</b>';
    return out;
  }
  function catInfoHtml(t, ti) {
    return '<div class="catinfo"><span class="badge b-blue">' + h(t.code) + '</span> ' + h(t.n) + ' · điểm chuẩn <b>' + f4(t.std) + '</b>/' + h(t.unit || 'sản phẩm') +
      '<div class="muted small" data-g="' + ti + '">' + gText(t) + '</div></div>';
  }
  /** Dải chỉ số của phiếu: G, P, tỷ lệ KPI, giờ chuẩn quy đổi so với quỹ giờ làm việc của kỳ. */
  function kpiStripHtml() {
    return '<div class="stats kpi-strip" style="margin:14px 0 0"><div class="stat"><div class="v" id="kG">–</div><div class="l">Điểm giao chuẩn đã xác nhận (G)</div></div>' +
      '<div class="stat s-done"><div class="v" id="kP">–</div><div class="l">Điểm thực đạt (P)</div></div>' +
      '<div class="stat hl"><div class="v" id="kPct">–</div><div class="l">Tỷ lệ KPI = P / G</div></div>' +
      '<div class="stat"><div class="v" id="kH">–</div><div class="l">Giờ chuẩn quy đổi của phiếu</div><div class="x" id="kHx"></div></div></div>';
  }
  function updateKpiStrip() {
    var set = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    var G = 0, P = 0, hours = 0;
    document.querySelectorAll('#taskBox [data-g]').forEach(function (el) { var x = E.tasks[+el.dataset.g]; if (x) el.innerHTML = gText(x); });
    E.tasks.forEach(function (t) {
      var q = Number(t.qty) || 0, s = cK(t, 's'), m = t.locked ? cK(t, 'm') : null;
      hours += q * (t.code ? Number(t.hours) || 0 : s ? s.point * 4 : 0);
      if (m && s) { G += q * (t.code ? m.base : s.point); P += q * m.point * (1 + (Number(t.mBonus) || 0) / 100); }
    });
    set('kG', f4(Math.round(G * 10000) / 10000)); set('kP', f4(Math.round(P * 10000) / 10000));
    set('kPct', G ? fmt(P / G * 100) + '%' : '–'); set('kH', fmt(hours) + ' giờ');
    var wh = E.d.workHours || 0;
    set('kHx', wh ? 'quỹ giờ làm việc của kỳ: ' + fmt(wh) + ' giờ' + (hours > wh ? ' · vượt quỹ giờ, cần rà soát kê khai' : '') : '');
  }

  /* ---------- Quản trị Danh mục sản phẩm ---------- */
  var CADM = { type: '' };
  function hoursFromTime(time, point, unit) {
    var t = String(time || '').toLowerCase().replace(/,/g, '.'), fr = function (x) { var p = x.split('/'); return p.length === 2 ? Number(p[0]) / Number(p[1]) : Number(x); }, m;
    if (unit === 'Trang' || /bộ hồ sơ/.test(t)) return Math.round(point * 4 * 1e6) / 1e6;
    if ((m = /^\s*(\d+(?:\/\d+)?)\s*-\s*(\d+(?:\/\d+)?)\s*giờ/.exec(t))) return Math.round((fr(m[1]) + fr(m[2])) / 2 * 1e4) / 1e4;
    if ((m = /^\s*(\d+)\s*phút/.exec(t))) return Math.round(Number(m[1]) / 60 * 1e4) / 1e4;
    if ((m = /^\s*(\d+(?:\/\d+)?)\s*giờ/.exec(t))) return Math.round(fr(m[1]) * 1e4) / 1e4;
    return Math.round(point * 4 * 1e6) / 1e6;
  }
/* ---------- Nhật ký sử dụng (quản trị) ---------- */
  function useUnitIds(id) { // đơn vị được chọn và các đơn vị con
    var ok = {}; ok[id] = true;
    for (var g = 0, more = true; more && g < 20; g++) { more = false; S.units.forEach(function (u) { if (ok[u.parentId] && !ok[u.id]) { ok[u.id] = more = true; } }); }
    return ok;
  }
  function useLabel(a) { return (KPI_LOG_ACTIONS[a] || ['khac', a])[1]; }
  function useKind(a) { return (KPI_LOG_ACTIONS[a] || ['khac'])[0]; }
  function usageHtml() {
    var d = USE.d;
    return '<div class="card no-print"><div class="usebar">' +
      '<label>Từ ngày<input type="date" id="useFrom" value="' + h(d.from) + '"></label><label>Đến ngày<input type="date" id="useTo" value="' + h(d.to) + '"></label>' +
      '<button class="btn primary" data-act="useLoad">Xem</button>' +
      '<label>Đơn vị<select id="useUnit"><option value="">Tất cả đơn vị</option>' + opts(S.units.map(function (u) { return [u.id, u.name]; }), USE.unit) + '</select></label>' +
      '<label>Loại thao tác<select id="useKind"><option value="">Tất cả</option>' + opts(Object.keys(KPI_LOG_KINDS).map(function (k) { return [k, KPI_LOG_KINDS[k]]; }), USE.kind) + '</select></label>' +
      '<label class="grow">Tìm theo họ tên hoặc số CCCD<input type="search" id="useQ" value="' + h(USE.q) + '" placeholder="Gõ tên người dùng…"></label>' +
      '<button class="btn" data-act="useExport">Xuất Excel</button></div>' +
      '<p class="muted small" style="margin:10px 0 0">Mỗi lượt đăng nhập và mỗi thao tác xem, thêm, sửa, xoá được ghi một dòng (ai, lúc nào, chức năng gì, trên đối tượng nào, kết quả); không ghi mật khẩu hay nội dung dữ liệu. ' +
      'Cùng một người xem lại cùng một nội dung trong ' + Math.round(d.viewGap / 60) + ' phút chỉ tính một lượt. Đang lưu <b>' + fmt(d.stored) + '</b> dòng chi tiết (tối đa ' + fmt(d.maxRows) + '). ' +
      'Dòng cũ hơn <input type="number" id="useKeep" min="7" max="3650" value="' + h(d.keepDays) + '" style="width:70px"> ngày được gộp thành số lượt theo tháng rồi xoá. <button class="btn sm" data-act="useKeep">Lưu số ngày</button></p></div>' +
      '<div id="useBody">' + usageBody() + '</div>';
  }
  /** Lọc khối số liệu theo đơn vị, loại, tên rồi dựng các bảng. */
  function usageData() {
    var d = USE.d, users = {}, unitOk = USE.unit ? useUnitIds(USE.unit) : null, q = USE.q.trim().toLowerCase();
    ADMIN.users.forEach(function (u) { users[u.id] = u; });
    function pass(uid, action) {
      var u = users[uid];
      if (unitOk && !(u && unitOk[u.unitId])) return false;
      if (USE.kind && useKind(action) !== USE.kind) return false;
      if (q && (u ? u.fullName : '').toLowerCase().indexOf(q) < 0 && String(uid).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }
    var by = { day: {}, user: {}, action: {}, unit: {} }, tot = { all: 0, bad: 0 };
    Object.keys(KPI_LOG_KINDS).forEach(function (k) { tot[k] = 0; });
    function cell(map, key) { var c = map[key]; if (!c) { c = map[key] = { all: 0, bad: 0, last: '' }; Object.keys(KPI_LOG_KINDS).forEach(function (k) { c[k] = 0; }); } return c; }
    d.cube.forEach(function (r) {
      if (!pass(r[1], r[2])) return;
      var n = r[4], k = useKind(r[2]), u = users[r[1]];
      [cell(by.day, r[0]), cell(by.user, r[1]), cell(by.action, r[2]), cell(by.unit, u ? u.unitId : '?')].forEach(function (c) {
        if (r[3]) { c.all += n; c[k] += n; } else c.bad += n;
        if (r[5] > c.last) c.last = r[5];
      });
      if (r[3]) { tot.all += n; tot[k] += n; } else tot.bad += n;
    });
    var people = ADMIN.users.filter(function (u) { return u.active && (!unitOk || unitOk[u.unitId]) && (!q || u.fullName.toLowerCase().indexOf(q) >= 0 || String(u.id).indexOf(q) >= 0); });
    return { by: by, tot: tot, users: users, people: people, pass: pass };
  }
  function usageBody() {
    var d = USE.d, x = usageData(), by = x.by, tot = x.tot, K = ['dangnhap', 'xem', 'them', 'sua', 'xoa'];
    var active = x.people.filter(function (u) { return by.user[u.id] && by.user[u.id].all; }).length;
    var tiles = '<div class="stats"><div class="stat hl"><div class="v">' + fmt(tot.all) + '</div><div class="l">Tổng lượt sử dụng</div><div class="x">' + fdate(d.from) + ' – ' + fdate(d.to) + '</div></div>' +
      '<div class="stat s-done"><div class="v">' + active + ' / ' + x.people.length + '</div><div class="l">Người có sử dụng</div><div class="x">' + (x.people.length - active) + ' người chưa dùng</div></div>' +
      K.map(function (k) { return '<div class="stat"><div class="v">' + fmt(tot[k]) + '</div><div class="l">Lượt ' + KPI_LOG_KINDS[k].toLowerCase() + '</div></div>'; }).join('') +
      '<div class="stat s-none"><div class="v">' + fmt(tot.bad) + '</div><div class="l">Lượt không thành công</div><div class="x">sai mật khẩu, thiếu quyền, nhập sai</div></div></div>';
    // biểu đồ theo ngày (khoảng dài hơn 62 ngày hoặc số liệu đã gộp thì theo tháng)
    var days = Object.keys(by.day).sort(), span = (Date.parse(d.to) - Date.parse(d.from)) / 86400000 + 1, monthly = span > 62 || days.some(function (k) { return k.length === 7; }), series = {};
    if (!monthly) for (var t = Date.parse(d.from + 'T00:00:00Z'); t <= Date.parse(d.to + 'T00:00:00Z'); t += 86400000) series[new Date(t).toISOString().slice(0, 10)] = 0;
    days.forEach(function (k) { var key = monthly ? k.slice(0, 7) : k; series[key] = (series[key] || 0) + by.day[k].all; });
    var chart = colsHtml(Object.keys(series).sort().map(function (k) {
      return { label: monthly ? k.slice(5, 7) + '/' + k.slice(0, 4) : k.slice(8, 10) + '/' + k.slice(5, 7), v: series[k], attrs: 'type="button"', title: (monthly ? 'Tháng ' : 'Ngày ') + (monthly ? k.slice(5, 7) + '/' + k.slice(0, 4) : fdate(k)) + ': ' + series[k] + ' lượt' };
    }));
    var kindChart = colsHtml(Object.keys(KPI_LOG_KINDS).map(function (k) { return { label: KPI_LOG_KINDS[k], v: tot[k], attrs: 'data-act="useSetKind" data-k="' + k + '"', on: USE.kind === k, title: 'Bấm để lọc theo loại ' + KPI_LOG_KINDS[k] }; }));
    var th = K.map(function (k) { return '<th class="num">' + KPI_LOG_KINDS[k] + '</th>'; }).join('') + '<th class="num">Tổng</th><th class="num">Lỗi</th>';
    var td = function (c) { c = c || {}; return K.map(function (k) { return '<td class="num">' + (c[k] ? fmt(c[k]) : '') + '</td>'; }).join('') + '<td class="num"><b>' + fmt(c.all || 0) + '</b></td><td class="num">' + (c.bad ? fmt(c.bad) : '') + '</td>'; };
    var last = function (c) { return c && c.last ? h(fdate(c.last) + ' ' + c.last.slice(11, 16)) : ''; };
    // theo đơn vị
    var unitRows = S.units.map(function (u) {
      var mem = x.people.filter(function (p) { return p.unitId === u.id; }), c = by.unit[u.id];
      if (!mem.length && !c) return '';
      var act = mem.filter(function (p) { return by.user[p.id] && by.user[p.id].all; }).length;
      return '<tr><td><a role="button" style="cursor:pointer;font-weight:600" data-act="useSetUnit" data-id="' + h(u.id) + '">' + h(u.name) + '</a></td><td class="num">' + act + ' / ' + mem.length + '</td>' + td(c) + '</tr>';
    }).join('') + (by.unit['?'] ? '<tr><td class="muted">Không xác định (tên đăng nhập không có trong hệ thống)</td><td class="num"></td>' + td(by.unit['?']) + '</tr>' : '');
    // theo người dùng: cả người chưa dùng lần nào
    var ids = {}; x.people.forEach(function (u) { ids[u.id] = true; }); Object.keys(by.user).forEach(function (id) { ids[id] = true; });
    var userRows = Object.keys(ids).filter(function (id) { return !USE.kind || by.user[id]; }).sort(function (a, b) {
      return ((by.user[b] || {}).all || 0) - ((by.user[a] || {}).all || 0) || ((x.users[a] || {}).fullName || a).localeCompare((x.users[b] || {}).fullName || b, 'vi');
    }).map(function (id, i) {
      var u = x.users[id], c = by.user[id];
      return '<tr' + (c && c.all ? '' : ' class="muted"') + '><td class="num">' + (i + 1) + '</td><td>' + (u ? '<a role="button" style="cursor:pointer;font-weight:600" data-act="useSetQ" data-q="' + h(u.fullName) + '">' + h(u.fullName) + '</a><div class="muted small">' + h(u.title || '') + '</div>' : '<span class="muted">' + h(id) + ' (không có trong hệ thống)</span>') +
        '</td><td>' + h(u ? unitName(u.unitId) : '') + '</td>' + td(c) + '<td>' + (last(c) || '<span class="badge b-gray">chưa dùng</span>') + '</td></tr>';
    }).join('');
    // theo chức năng
    var actRows = Object.keys(by.action).sort(function (a, b) { return by.action[b].all - by.action[a].all; }).map(function (a) {
      var c = by.action[a];
      return '<tr><td>' + h(useLabel(a)) + '</td><td><span class="badge b-gray">' + h(KPI_LOG_KINDS[useKind(a)]) + '</span></td><td class="num"><b>' + fmt(c.all) + '</b></td><td class="num">' + (c.bad ? fmt(c.bad) : '') + '</td><td>' + last(c) + '</td></tr>';
    }).join('');
    // chi tiết
    var det = d.detail.filter(function (r) { return x.pass(r[1], r[3]); }), shown = det.slice(0, 200);
    var detRows = shown.map(function (r) {
      var u = x.users[r[1]];
      return '<tr><td style="white-space:nowrap">' + h(fdate(r[0]) + ' ' + r[0].slice(11, 19)) + '</td><td>' + h(u ? u.fullName : r[1]) + '</td><td>' + h(useLabel(r[3])) + '</td><td><span class="badge b-gray">' + h(KPI_LOG_KINDS[r[2]] || r[2]) + '</span></td><td class="small">' + h(r[4]) + '</td><td class="small">' + (r[5] ? '<span class="badge b-amber">Lỗi</span> ' + h(r[5]) : '<span class="badge b-green">Thành công</span>') + '</td></tr>';
    }).join('');
    var none = '<tr><td colspan="9" class="muted">Không có số liệu trong khoảng đã chọn.</td></tr>';
    return tiles +
      '<div class="grid cols-2"><div class="card"><h2>Lượt sử dụng theo ' + (monthly ? 'tháng' : 'ngày') + '</h2>' + chart + '</div><div class="card"><h2>Theo loại thao tác</h2>' + kindChart + '<p class="muted small">Bấm một cột để lọc; bấm lại để bỏ lọc.</p></div></div>' +
      '<div class="card"><h2>Theo đơn vị</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Đơn vị (bấm để lọc)</th><th class="num">Người có dùng</th>' + th + '</tr></thead><tbody>' + (unitRows || none) + '</tbody></table></div></div>' +
      '<div class="card"><h2>Theo người dùng</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">TT</th><th>Họ tên</th><th>Đơn vị</th>' + th + '<th>Lần gần nhất</th></tr></thead><tbody>' + (userRows || none) + '</tbody></table></div></div>' +
      '<div class="card"><h2>Theo chức năng</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Chức năng</th><th>Loại</th><th class="num">Số lượt</th><th class="num">Lỗi</th><th>Lần gần nhất</th></tr></thead><tbody>' + (actRows || none) + '</tbody></table></div></div>' +
      '<div class="card"><h2>Nhật ký chi tiết</h2><p class="muted small">Hiện ' + shown.length + ' / ' + det.length + ' dòng mới nhất khớp bộ lọc' + (d.inRange > d.detail.length ? ' (máy chủ gửi về ' + d.detail.length + ' dòng mới nhất trong ' + fmt(d.inRange) + ' dòng của khoảng ngày này; thu hẹp khoảng ngày hoặc Xuất Excel để xem thêm)' : '') + '.</p>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Thời gian</th><th>Người dùng</th><th>Chức năng</th><th>Loại</th><th>Đối tượng</th><th>Kết quả</th></tr></thead><tbody>' + (detRows || none) + '</tbody></table></div></div>';
  }
  function usageRender() { var el = document.getElementById('useBody'); if (el) el.innerHTML = usageBody(); }
  document.addEventListener('input', function (ev) { if (ev.target.id === 'useQ') { USE.q = ev.target.value; usageRender(); } });
  document.addEventListener('change', function (ev) {
    if (ev.target.id === 'useUnit') { USE.unit = ev.target.value; usageRender(); }
    if (ev.target.id === 'useKind') { USE.kind = ev.target.value; usageRender(); }
  });
  /* ---------- Quản trị › Quyền xem tivi ---------- */
  function tvqAuto(u) { return u.isAdmin || u.level === 'thutruong'; }
  function tvqList() {
    var q = TVQ.q.trim().toLowerCase(), by = {}, n = 0;
    ADMIN.users.filter(function (u) { return u.active; }).forEach(function (u) {
      if (q && (u.fullName + ' ' + u.title + ' ' + unitName(u.unitId)).toLowerCase().indexOf(q) < 0) return;
      (by[u.unitId] || (by[u.unitId] = [])).push(u); n++;
    });
    if (!n) return '<div class="muted">Không có người nào khớp.</div>';
    return S.units.map(function (un) { return un.id; }).concat(Object.keys(by).filter(function (id) { return !S.units.some(function (un) { return un.id === id; }); })).filter(function (id) { return by[id]; }).map(function (id) {
      var us = by[id].sort(function (a, b) { return KPI_LEVELS[a.level].rank - KPI_LEVELS[b.level].rank || a.fullName.localeCompare(b.fullName, 'vi'); });
      return '<h3 style="margin:14px 0 6px">' + h(unitName(id) || 'Chưa xếp đơn vị') + '</h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:4px 14px">' + us.map(function (u) {
        var auto = tvqAuto(u);
        return '<label class="chk small" style="margin:0;padding:6px 8px;border-radius:10px;color:inherit' + (auto || TVQ.ids[u.id] ? ';background:var(--pri-l)' : '') + '"><input type="checkbox" class="tvq" value="' + h(u.id) + '"' + (auto || TVQ.ids[u.id] ? ' checked' : '') + (auto ? ' disabled' : '') + '>' +
          '<span><b>' + h(u.fullName) + '</b><br><span class="muted">' + h(u.title || LEVEL[u.level]) + (auto ? ' · <i>' + (u.isAdmin ? 'quản trị' : 'thủ trưởng') + ', luôn xem được</i>' : '') + '</span></span></label>';
      }).join('') + '</div>';
    }).join('');
  }
  function tvqCount() { var act = {}; ADMIN.users.forEach(function (u) { if (u.active) act[u.id] = u; }); return { auto: Object.keys(act).filter(function (id) { return tvqAuto(act[id]); }).length, pick: Object.keys(TVQ.ids).filter(function (id) { return act[id] && !tvqAuto(act[id]); }).length }; }
  function tvqNote() { var c = tvqCount(); return 'Đang xem được: <b>' + (c.auto + c.pick) + '</b> người (' + c.auto + ' quản trị, thủ trưởng · ' + c.pick + ' được phân quyền).'; }
  function tvqHtml() {
    return '<div class="card"><h2>Ai được mở màn hình “Chiếu tivi”</h2><p class="muted small">Người được đánh dấu sẽ thấy mục <b>Dashboard lãnh đạo › Chiếu tivi</b>. Quản trị và Thủ trưởng cơ quan luôn xem được nên không bỏ dấu được. Đánh dấu xong bấm <b>Lưu phân quyền</b>; người được phân quyền thấy mục này từ lần mở phần mềm kế tiếp.</p>' +
      '<div class="actions" style="margin-bottom:6px"><input type="search" id="tvqQ" placeholder="Tìm theo tên, chức vụ, đơn vị…" value="' + h(TVQ.q) + '" style="flex:1 1 240px;max-width:360px"><button class="btn primary" data-act="tvqSave">Lưu phân quyền</button><span class="muted small" id="tvqNote">' + tvqNote() + '</span></div>' +
      '<div id="tvqList">' + tvqList() + '</div></div>';
  }
  document.addEventListener('input', function (ev) { if (ev.target.id === 'tvqQ') { TVQ.q = ev.target.value; var el = $('#tvqList'); if (el) el.innerHTML = tvqList(); } });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (!el.classList || !el.classList.contains('tvq')) return;
    if (el.checked) TVQ.ids[el.value] = 1; else delete TVQ.ids[el.value];
    el.closest('label').style.background = el.checked ? 'var(--pri-l)' : '';
    var n = $('#tvqNote'); if (n) n.innerHTML = tvqNote() + ' <b style="color:var(--warn,#b45309)">Chưa lưu.</b>';
  });
  ACT.tvqSave = function (el) {
    run(el, async function () {
      var r = await api('adminTvUsers', { ids: Object.keys(TVQ.ids) });
      TVQ.ids = {}; r.ids.forEach(function (id) { TVQ.ids[id] = 1; });
      toast('Đã lưu phân quyền xem tivi.'); await render();
    });
  };

  /* ---------- Quản trị › Phân quyền chức năng ----------
   * Hai nhóm menu chỉ hiện với người được đánh dấu: DASHBOARD LÃNH ĐẠO và ĐÁNH GIÁ KPI PP1. Quản trị luôn thấy cả hai. */
  /* [khoá, tên cột, có sẵn cho cấp phó trở lên?]. Giống KPI_FEATURES bên máy chủ; "Chiếu tivi" khai riêng ở thẻ Quyền xem tivi. */
  var FQ_GRP = [['tongquan', 'Tổng quan', 0], ['ld', 'Dashboard lãnh đạo', 0], ['pp1', 'Đánh giá KPI PP1', 0],
    ['giaoviec', 'Giao việc', 0], ['pp2duyet', 'Đánh giá cấp dưới (PP2)', 1], ['chamcho', 'Việc chờ chấm', 1],
    ['baocao', 'KPI tổng hợp', 0], ['xeploai', 'Xếp loại', 0], ['tieuchi', 'Bảng tiêu chí', 0]];
  function fqAuto(u) { return !!u.isAdmin || u.id === KPI_ROOT_ADMIN; }
  /** Ô đã có sẵn, không cần bật: quản trị thấy mọi thứ; từ cấp phó trở lên có sẵn mấy chức năng theo quy định. */
  function fqFixed(u, g) { return fqAuto(u) || (g[2] && KPI_LEVELS[u.level] && KPI_LEVELS[u.level].rank <= KPI_LEVELS.pho.rank); }
  function fqList() {
    var q = FQ.q.trim().toLowerCase(), by = {}, n = 0;
    ADMIN.users.filter(function (u) { return u.active; }).forEach(function (u) {
      if (q && (u.fullName + ' ' + u.title + ' ' + unitName(u.unitId)).toLowerCase().indexOf(q) < 0) return;
      (by[u.unitId] || (by[u.unitId] = [])).push(u); n++;
    });
    if (!n) return '<div class="muted">Không có người nào khớp.</div>';
    var ids = S.units.map(function (un) { return un.id; }).concat(Object.keys(by).filter(function (id) { return !S.units.some(function (un) { return un.id === id; }); })).filter(function (id) { return by[id]; });
    return '<div class="tbl-wrap fqw"><table class="tbl"><thead><tr><th>Họ và tên</th><th>Chức vụ</th>' +
      FQ_GRP.map(function (g) { return '<th style="text-align:center">' + g[1] + (g[2] ? '<div class="muted small" style="font-weight:400">phó trở lên có sẵn</div>' : '') + '</th>'; }).join('') + '</tr></thead><tbody>' +
      ids.map(function (id) {
        var us = by[id].sort(function (a, b) { return KPI_LEVELS[a.level].rank - KPI_LEVELS[b.level].rank || a.fullName.localeCompare(b.fullName, 'vi'); });
        return '<tr><th colspan="' + (2 + FQ_GRP.length) + '" style="text-align:left;background:var(--pri-l)"><span class="fqu">' + h(unitName(id) || 'Chưa xếp đơn vị') + '</span></th></tr>' + us.map(function (u) {
          var auto = fqAuto(u);
          return '<tr><td>' + h(u.fullName) + '</td><td class="muted">' + h(u.title || LEVEL[u.level]) +
            (u.id === KPI_ROOT_ADMIN ? ' · <i>quản trị gốc, luôn thấy</i>' : auto ? ' · <i>quản trị, luôn thấy</i>' : '') + '</td>' +
            FQ_GRP.map(function (g) {
              var fix = fqFixed(u, g);
              return '<td style="text-align:center"><input type="checkbox" class="fq" data-g="' + g[0] + '" value="' + h(u.id) + '"' + (fix || (FQ[g[0]] || {})[u.id] ? ' checked' : '') + (fix ? ' disabled' : '') + ' aria-label="' + h(g[1] + ' – ' + u.fullName) + '"></td>';
            }).join('') + '</tr>';
        }).join('');
      }).join('') + '</tbody></table></div>';
  }
  function fqNote() {
    var act = {};
    ADMIN.users.forEach(function (u) { if (u.active) act[u.id] = u; });
    return FQ_GRP.map(function (g) {
      var n = Object.keys(act).filter(function (id) { return fqFixed(act[id], g) || (FQ[g[0]] || {})[id]; }).length;
      return g[1] + ': <b>' + n + '</b>';
    }).join(' · ') + ' người';
  }
  function fqHtml() {
    return '<div class="card"><h2>Ai được thấy chức năng nào</h2>' +
      '<p class="muted small">Mặc định mọi cán bộ chỉ thấy <b>Lịch tải theo ngày</b> (của riêng mình), <b>Tự đánh giá</b>, <b>Hồ sơ của tôi</b> và <b>Đổi mật khẩu</b>. Từ <b>cấp phó trở lên</b> có sẵn thêm <b>Đánh giá cấp dưới (PP2)</b> và <b>Việc chờ chấm</b>, đồng thời Lịch tải theo ngày mở rộng ra cả đơn vị mình (các ô để mờ là đã có sẵn, không cần bật). Mọi chức năng khác chỉ hiện với người được đánh dấu ở đây.</p>' +
      '<p class="muted small">Quản trị luôn thấy tất cả. Riêng CCCD <b>' + h(KPI_ROOT_ADMIN) + '</b> là quản trị gốc, bao giờ cũng giữ được nút Quản trị để bật, tắt chức năng cho người khác. Mục <b>Chiếu tivi</b> khai riêng ở thẻ Quyền xem tivi.</p>' +
      '<p class="muted small">Lưu ý: người được phân quyền Dashboard lãnh đạo nhưng không phụ trách cán bộ nào thì vẫn chưa mở được, vì các trang này chỉ hiện cán bộ thuộc phạm vi mình phụ trách.</p>' +
      '<div class="actions" style="margin-bottom:6px"><input type="search" id="fqQ" placeholder="Tìm theo tên, chức vụ, đơn vị…" value="' + h(FQ.q) + '" style="flex:1 1 240px;max-width:360px"><button class="btn primary" data-act="fqSave">Lưu phân quyền</button><span class="muted small" id="fqNote">' + fqNote() + '</span></div>' +
      '<div id="fqList">' + fqList() + '</div></div>';
  }
  document.addEventListener('input', function (ev) { if (ev.target.id === 'fqQ') { FQ.q = ev.target.value; var el = $('#fqList'); if (el) el.innerHTML = fqList(); } });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (!el.classList || !el.classList.contains('fq')) return;
    if (!FQ[el.dataset.g]) FQ[el.dataset.g] = {};
    if (el.checked) FQ[el.dataset.g][el.value] = 1; else delete FQ[el.dataset.g][el.value];
    var n = $('#fqNote'); if (n) n.innerHTML = fqNote() + ' <b style="color:var(--warn,#b45309)">Chưa lưu.</b>';
  });
  ACT.fqSave = function (el) {
    run(el, async function () {
      var send = {};
      FQ_GRP.forEach(function (g) { send[g[0]] = Object.keys(FQ[g[0]] || {}); });
      var r = await api('adminFeatureUsers', send);
      FQ_GRP.forEach(function (g) { FQ[g[0]] = {}; (r[g[0]] || []).forEach(function (id) { FQ[g[0]][id] = 1; }); });
      toast('Đã lưu phân quyền chức năng.'); await render();
    });
  };

  /* ---------- Quản trị › Cập nhật KPI từ link ----------
   * Máy chủ đọc các bảng kê khai của đơn vị và ghi vào phần mềm theo từng lượt ngắn; trang này gọi nối tiếp các lượt và cộng dồn kết quả. */
  function lkUser(id) { return ADMIN.users.filter(function (u) { return u.id === id; })[0] || null; }
  function lkSum(people) {
    var t = { n: people.length, rows: 0, add: 0, upd: 0, same: 0, noDate: 0, badCode: 0, kept: 0, del: 0, delScored: 0, keepLink: 0, keepOther: 0, err: 0 };
    people.forEach(function (p) { Object.keys(t).forEach(function (k) { if (k !== 'n' && k !== 'err') t[k] += p[k] || 0; }); if (p.err) t.err++; });
    return t;
  }
  function lkText(R) {
    var t = lkSum(R.people), w = R.mode === 'write' || R.mode === 'del';
    if (R.mode === 'del' || R.mode === 'delcheck') return (w ? 'Đã xoá ' : 'Sẽ xoá ') + fmt(t.del) + ' việc không còn trên link' + (t.delScored ? ' (trong đó ' + fmt(t.delScored) + ' việc đã chấm)' : '') + '; giữ ' + fmt(t.keepLink) + ' việc còn trên link dưới dạng dòng không ngày' +
      (t.keepOther ? ', giữ ' + fmt(t.keepOther) + ' việc có minh chứng, phản hồi hoặc do cấp trên giao' : '') + '; đọc ' + t.n + ' trang' + (t.err ? '; ' + t.err + ' trang lỗi (không đụng tới)' : '') + '.';
    return (w ? 'Đã thêm ' : 'Sẽ thêm ') + fmt(t.add) + ' việc, ' + (w ? 'ghi lại ' : 'sẽ ghi lại ') + fmt(t.upd) + ' việc có thay đổi; ' + fmt(t.same) + ' việc đã khớp; đọc ' + t.n + ' trang, ' + fmt(t.rows) + ' dòng' +
      (t.noDate ? '; ' + fmt(t.noDate) + ' dòng không ngày hoặc kỳ đã khoá' : '') + (t.badCode ? '; ' + fmt(t.badCode) + ' dòng sai mã sản phẩm' : '') + (t.kept ? '; ' + fmt(t.kept) + ' việc giữ nguyên vì đã có minh chứng, phản hồi hoặc do cấp trên giao' : '') + (t.err ? '; ' + t.err + ' trang lỗi' : '') + '.';
  }
  var LK_DOING = { check: 'Đang rà soát', write: 'Đang cập nhật', delcheck: 'Đang rà soát việc không còn trên link', del: 'Đang xoá' }, LK_DONE = { check: 'Rà soát xong (chưa ghi gì). ', write: 'Cập nhật xong. ', delcheck: 'Rà soát xong (chưa xoá gì). ', del: 'Xoá xong. ' };
  function lkRunHtml() {
    var R = LK.run, last = LK.d.last, out = '';
    if (!R) return last && last.at ? '<p class="muted small" style="margin:10px 0 0">Lần chạy gần nhất: <b>' + h(ftime(last.at)) + '</b>' + (last.by ? ' bởi ' + h(last.by) : '') + '. ' + h(last.text) + '</p>' : '<p class="muted small" style="margin:10px 0 0">Chưa chạy lần nào từ trang này.</p>';
    var pct = R.total ? Math.round(R.next / R.total * 100) : 0, t = lkSum(R.people), doing = R.busy ? LK.d.sources[R.next] : null, isDel = R.mode === 'del' || R.mode === 'delcheck', w = R.mode === 'write' || R.mode === 'del', clean = !R.busy && !R.fail && !R.stop;
    out += '<div style="margin:14px 0 6px;display:flex;gap:10px;align-items:center"><div class="bar" style="flex:1;height:14px"><i class="s-fill" style="width:' + pct + '%"></i></div><b style="min-width:92px;text-align:right">' + R.next + ' / ' + R.total + ' trang</b></div>';
    out += '<p style="margin:0 0 10px">' + (R.busy ? LK_DOING[R.mode] + (doing ? ': <b>' + h(doing.unit) + ' › ' + h(doing.tab) + '</b>…' : '…') + (R.wait ? ' <span class="muted">(' + h(R.wait) + ')</span>' : '')
      : R.fail ? '<b style="color:#b91c1c">Dừng vì lỗi: ' + h(R.fail) + '</b> Bấm lại nút để chạy tiếp; những trang đã xong không bị làm lại.'
      : R.stop ? '<b>Đã dừng theo yêu cầu.</b> ' + h(lkText(R)) : '<b>' + LK_DONE[R.mode] + '</b>' + h(lkText(R))) + '</p>';
    if (clean && R.mode === 'check' && t.add + t.upd > 0) out += '<div class="actions" style="margin-bottom:10px"><button class="btn primary" data-act="lkGo" data-m="write">Ghi ' + fmt(t.add + t.upd) + ' thay đổi này vào phần mềm</button></div>';
    if (clean && R.mode === 'delcheck' && t.del > 0) out += '<div class="actions" style="margin-bottom:10px"><button class="btn danger" data-act="lkGo" data-m="del">Xoá ' + fmt(t.del) + ' việc dưới đây khỏi phần mềm</button><span class="muted small">Xoá rồi không lấy lại được. Xem kỹ danh sách trước khi bấm.</span></div>';
    if (R.unmapped.length) out += '<div style="margin:0 0 10px;padding:10px 12px;border-radius:12px;background:#fff7ed;border:1px solid #fed7aa"><b>' + R.unmapped.length + ' trang cán bộ có trong bảng tính nguồn nhưng chưa khai</b> (chưa được cập nhật): ' +
      R.unmapped.map(function (u, i) { return '<button class="btn sm" data-act="lkPick" data-i="' + i + '" style="margin:2px">' + h(u.unit + ' › ' + u.tab) + ' +</button>'; }).join('') + '<div class="muted small">Bấm một trang để khai nguồn cho trang đó ở bảng bên dưới.</div></div>';
    var ps = R.people.slice().sort(function (a, b) { return (b.err ? 1 : 0) - (a.err ? 1 : 0) || (isDel ? b.del - a.del : (b.add + b.upd) - (a.add + a.upd)); });
    if (isDel) {
      if (R.mode === 'delcheck') {
        var rows = [];
        R.people.forEach(function (p) { (p.list || []).forEach(function (x) { rows.push('<tr><td>' + h(p.unit) + '</td><td>' + h(p.name) + '</td><td>' + h(x.p) + '</td><td>' + h(x.date ? x.date.split('-').reverse().join('/') : '') + '</td><td>' + h(x.code) + '</td><td>' + (x.sc ? '<span class="badge b-amber">đã chấm</span>' : '') + '</td><td>' + h(x.name) + '</td></tr>'); }); });
        if (rows.length) out += '<h3 style="margin:10px 0 6px">Các việc sẽ xoá (' + fmt(t.del) + ')' + (rows.length < t.del ? ' – hiện ' + rows.length + ' việc đầu' : '') + '</h3><div class="tbl-wrap" style="max-height:46vh;overflow:auto;margin-bottom:12px"><table class="tbl"><thead><tr><th>Đơn vị</th><th>Cán bộ</th><th>Kỳ</th><th>Ngày</th><th>Mã</th><th></th><th>Nội dung công việc</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
      }
      ps = ps.filter(function (p) { return p.err || p.del || p.keepLink || p.keepOther; });
      if (ps.length) out += '<div class="tbl-wrap" style="max-height:40vh;overflow:auto"><table class="tbl"><thead><tr><th>Đơn vị</th><th>Trang</th><th>Cán bộ</th><th class="num">' + (w ? 'Đã xoá' : 'Sẽ xoá') + '</th><th class="num">Trong đó đã chấm</th><th class="num">Giữ: còn trên link (không ngày)</th><th class="num">Giữ: minh chứng, phản hồi, được giao</th><th>Ghi chú</th></tr></thead><tbody>' +
        ps.map(function (p) { return '<tr><td>' + h(p.unit) + '</td><td>' + h(p.tab) + '</td><td>' + h(p.name) + '</td><td class="num">' + (p.del ? '<b>' + fmt(p.del) + '</b>' : '0') + '</td><td class="num">' + (p.delScored || '') + '</td><td class="num">' + (p.keepLink || '') + '</td><td class="num">' + (p.keepOther || '') + '</td><td class="small">' + (p.err ? '<span class="badge b-red">Lỗi</span> ' + h(p.err) : '') + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><th colspan="3">Cộng</th><th class="num">' + fmt(t.del) + '</th><th class="num">' + fmt(t.delScored) + '</th><th class="num">' + fmt(t.keepLink) + '</th><th class="num">' + fmt(t.keepOther) + '</th><th></th></tr></tfoot></table></div>';
      return out;
    }
    if (ps.length) out += '<div class="tbl-wrap" style="max-height:52vh;overflow:auto"><table class="tbl"><thead><tr><th>Đơn vị</th><th>Trang</th><th>Cán bộ</th><th class="num">Dòng nguồn</th><th class="num">' + (w ? 'Đã thêm' : 'Sẽ thêm') + '</th><th class="num">' + (w ? 'Đã ghi lại' : 'Sẽ ghi lại') + '</th><th class="num">Đã khớp</th><th class="num">Bỏ qua</th><th>Ghi chú</th></tr></thead><tbody>' +
      ps.map(function (p) {
        var skip = p.noDate + p.badCode + p.kept, note = p.err ? '<span class="badge b-red">Lỗi</span> ' + h(p.err) : [p.noDate ? p.noDate + ' không ngày / kỳ khoá' : '', p.badCode ? p.badCode + ' sai mã' : '', p.kept ? p.kept + ' giữ nguyên' : ''].filter(Boolean).join(' · ');
        return '<tr><td>' + h(p.unit) + '</td><td>' + h(p.tab) + '</td><td>' + h(p.name) + '</td><td class="num">' + fmt(p.rows) + '</td><td class="num">' + (p.add ? '<b>' + fmt(p.add) + '</b>' : '0') + '</td><td class="num">' + (p.upd ? '<b>' + fmt(p.upd) + '</b>' : '0') + '</td><td class="num">' + fmt(p.same) + '</td><td class="num">' + (skip || '') + '</td><td class="small">' + note + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><th colspan="3">Cộng ' + t.n + ' trang</th><th class="num">' + fmt(t.rows) + '</th><th class="num">' + fmt(t.add) + '</th><th class="num">' + fmt(t.upd) + '</th><th class="num">' + fmt(t.same) + '</th><th class="num">' + fmt(t.noDate + t.badCode + t.kept) + '</th><th></th></tr></tfoot></table></div>';
    return out;
  }
  function lkBtns() {
    var busy = LK.run && LK.run.busy, off = !LK.d.sources.length || !LK.d.ready ? ' disabled' : '';
    return busy ? '<button class="btn warn" data-act="lkStop">Dừng</button>'
      : '<button class="btn primary" data-act="lkGo" data-m="write"' + off + '>Cập nhật KPI từ link</button><button class="btn" data-act="lkGo" data-m="check"' + off + '>Chỉ rà soát, chưa ghi</button>' +
        '<button class="btn" data-act="lkGo" data-m="delcheck"' + off + ' style="margin-left:auto;color:#b91c1c;border-color:#fecaca">Xoá theo link…</button>';
  }
  function lkDraw() { var a = $('#lkRun'), b = $('#lkBtns'); if (a) a.innerHTML = lkRunHtml(); if (b) b.innerHTML = lkBtns(); }
  function lkSrcHtml() {
    var src = LK.d.sources, books = {}, A = LK.add || {}, unitOf = {};
    src.forEach(function (s) { books[s.book] = 1; unitOf[s.unit] = s.book; });
    var users = ADMIN.users.filter(function (u) { return u.active; }).sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'vi'); }), used = {};
    src.forEach(function (s) { used[s.userId] = 1; });
    return '<div class="card"><h2>Nguồn dữ liệu: ' + src.length + ' trang cán bộ · ' + Object.keys(books).length + ' bảng tính</h2><p class="muted small">Mỗi dòng là một trang kê khai của một cán bộ trong bảng tính của đơn vị. Phần mềm chỉ <b>đọc</b> các bảng tính này, không sửa gì trên đó. Tài khoản Google chủ của máy chủ phải mở được bảng tính.</p>' +
      '<div class="actions" style="align-items:flex-end;margin-bottom:10px;padding:10px 12px;border:1px dashed var(--line);border-radius:12px">' +
      '<label class="f" style="margin:0;flex:0 1 110px"><span>Đơn vị</span><input type="text" id="lkUnit" value="' + h(A.unit || '') + '" placeholder="VP"></label>' +
      '<label class="f" style="margin:0;flex:1 1 260px"><span>Link bảng tính Google Sheet</span><input type="text" id="lkBook" value="' + h(A.book ? 'https://docs.google.com/spreadsheets/d/' + A.book : '') + '" placeholder="https://docs.google.com/spreadsheets/d/…"></label>' +
      '<label class="f" style="margin:0;flex:0 1 150px"><span>Tên trang</span><input type="text" id="lkTab" value="' + h(A.tab || '') + '" placeholder="Đc Phong"></label>' +
      '<label class="f" style="margin:0;flex:1 1 220px"><span>Cán bộ trong phần mềm</span><select id="lkWho"><option value="">— chọn cán bộ —</option>' + users.map(function (u) { return '<option value="' + h(u.id) + '"' + (used[u.id] ? ' disabled' : '') + '>' + h(u.fullName) + ' – ' + h(unitName(u.unitId)) + (used[u.id] ? ' (đã khai)' : '') + '</option>'; }).join('') + '</select></label>' +
      '<button class="btn primary" data-act="lkAdd">Thêm nguồn</button></div>' +
      (src.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">TT</th><th>Đơn vị</th><th>Bảng tính</th><th>Tên trang</th><th>Cán bộ trong phần mềm</th><th></th></tr></thead><tbody>' + src.map(function (s, i) {
        var u = lkUser(s.userId);
        return '<tr><td class="num">' + (i + 1) + '</td><td>' + h(s.unit) + '</td><td><a href="https://docs.google.com/spreadsheets/d/' + h(s.book) + '" target="_blank" rel="noopener">Mở bảng tính ↗</a></td><td>' + h(s.tab) + '</td><td>' + (u ? h(u.fullName) + (u.active ? '' : ' <span class="badge b-gray">đã khoá</span>') : '<span class="badge b-red">không thấy ' + h(s.userId) + '</span>') + '</td><td class="num"><button class="btn sm danger" data-act="lkDel" data-i="' + i + '">Bỏ</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="muted">Chưa khai nguồn nào. Điền bốn ô ở trên rồi bấm Thêm nguồn.</div>') + '</div>';
  }
  function linkHtml() {
    return '<div class="card"><h2>Cập nhật KPI từ link</h2><p class="muted small">Đọc các bảng kê khai KPI của đơn vị rồi đưa vào cơ sở dữ liệu của phần mềm: việc mới thì <b>thêm</b>; việc đổi mã sản phẩm, số lượng, ngày hoặc điểm chấm thì <b>ghi lại</b>; việc đã khớp thì bỏ qua. ' +
      'Dòng không có ngày hoặc thuộc kỳ đã khoá không được nhập. Việc đã có minh chứng, phản hồi hoặc do cấp trên giao được giữ nguyên. <b>Không xoá</b> việc nào đang có trong phần mềm. Bấm nhiều lần không sinh dòng trùng.</p>' +
      '<p class="muted small"><b>Xoá theo link…</b> là việc riêng, chỉ làm khi anh/chị muốn phần mềm khớp hẳn với link: nút này trước hết liệt kê những việc đang có ở phần mềm nhưng không còn trên link (trong các tháng mà trang của cán bộ có dòng), xem xong mới có nút xoá. Nên bấm <b>Cập nhật KPI từ link</b> trước rồi mới xoá.</p>' +
      (LK.d.ready ? '' : '<p><span class="badge b-amber">Chạy thử trên máy</span> Máy này không đọc được bảng tính nguồn; nút cập nhật chỉ chạy trên máy chủ thật.</p>') +
      '<div class="actions" id="lkBtns">' + lkBtns() + '</div><div id="lkRun">' + lkRunHtml() + '</div></div>' + lkSrcHtml();
  }
  ACT.lkStop = function () { if (LK.run) { LK.run.stop = true; LK.run.wait = 'sẽ dừng sau lượt đang chạy'; lkDraw(); } };
  ACT.lkGo = async function (el) {
    if (LK.run && LK.run.busy) return;
    var mode = el.dataset.m || 'check', write = mode === 'write' || mode === 'del';
    if (mode === 'del') { var n0 = LK.run ? lkSum(LK.run.people).del : 0; if (!confirm('Xoá ' + fmt(n0) + ' việc không còn trên link khỏi phần mềm? Việc này không lấy lại được.')) return; }
    var R = LK.run = { mode: mode, next: 0, total: LK.d.sources.length, people: [], unmapped: [], busy: true, stop: false, fail: '', wait: '' }, tries = 0;
    lkDraw();
    while (R.next < R.total && !R.stop) {
      try {
        var r = await api('adminLinkSync', { from: R.next, mode: mode });
        tries = 0; R.wait = '';
        R.people = R.people.concat(r.people); R.total = r.total;
        r.unmapped.forEach(function (u) { if (!R.unmapped.some(function (x) { return x.unit === u.unit && x.tab === u.tab; })) R.unmapped.push(u); });
        if (!(r.next > R.next)) { R.fail = 'Máy chủ không tiến thêm được.'; break; }
        R.next = r.next;
      } catch (e) {
        if (++tries > 3) { R.fail = e.message || 'Không kết nối được máy chủ.'; break; }
        R.wait = 'máy chủ bận, thử lại lần ' + tries; lkDraw();
        await new Promise(function (ok) { setTimeout(ok, 5000 * tries); });
      }
      if (LK.run !== R) return;
      lkDraw();
    }
    R.busy = false;
    if (write && !R.fail && R.people.length) { try { LK.d.last = await api('adminLinkDone', { text: (R.stop ? 'Dừng giữa chừng. ' : '') + lkText(R) }); } catch (e) { /* không ghi được mốc thì kết quả vẫn đã vào phần mềm */ } }
    lkDraw();
    if (!R.fail && !R.stop) toast(mode === 'write' ? 'Đã cập nhật KPI từ link.' : mode === 'del' ? 'Đã xoá theo link.' : 'Rà soát xong.');
  };
  async function lkSave(el, list, okMsg) {
    await run(el, async function () { LK.d = Object.assign(LK.d, await api('adminLinkSources', { sources: list })); LK.add = null; toast(okMsg); await render(); });
  }
  ACT.lkAdd = function (el) {
    var o = { unit: $('#lkUnit').value.trim(), book: $('#lkBook').value.trim(), tab: $('#lkTab').value.trim(), userId: $('#lkWho').value };
    LK.add = { unit: o.unit, book: (o.book.match(/\/d\/([A-Za-z0-9_-]{20,})/) || [0, o.book])[1], tab: o.tab };
    if (!o.unit || !o.book || !o.tab || !o.userId) return toast('Điền đủ đơn vị, link bảng tính, tên trang và chọn cán bộ.', true);
    lkSave(el, LK.d.sources.concat([o]), 'Đã thêm nguồn ' + o.unit + ' › ' + o.tab + '.');
  };
  ACT.lkDel = function (el) {
    var i = +el.dataset.i, s = LK.d.sources[i];
    if (!s || !confirm('Bỏ nguồn ' + s.unit + ' › ' + s.tab + '? Dữ liệu đã nhập vào phần mềm vẫn giữ nguyên, chỉ là lần cập nhật sau không đọc trang này nữa.')) return;
    lkSave(el, LK.d.sources.filter(function (x, k) { return k !== i; }), 'Đã bỏ nguồn.');
  };
  ACT.lkPick = function (el) {
    var u = LK.run && LK.run.unmapped[+el.dataset.i]; if (!u) return;
    var same = LK.d.sources.filter(function (s) { return s.unit === u.unit; })[0];
    LK.add = { unit: u.unit, book: same ? same.book : '', tab: u.tab };
    $('#lkUnit').value = u.unit; $('#lkBook').value = same ? 'https://docs.google.com/spreadsheets/d/' + same.book : ''; $('#lkTab').value = u.tab;
    $('#lkWho').focus(); $('#lkUnit').scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  ACT.useLoad = function () { USE.from = $('#useFrom').value; USE.to = $('#useTo').value; render(); };
  ACT.useKeep = function (el) { run(el, async function () { USE.d = await api('adminUsage', { from: USE.from, to: USE.to, keepDays: $('#useKeep').value }); toast('Đã lưu: giữ nhật ký chi tiết ' + USE.d.keepDays + ' ngày.'); await render(); }); };
  ACT.useSetKind = function (el) { USE.kind = USE.kind === el.dataset.k ? '' : el.dataset.k; var s = $('#useKind'); if (s) s.value = USE.kind; usageRender(); };
  ACT.useSetUnit = function (el) { USE.unit = USE.unit === el.dataset.id ? '' : el.dataset.id; var s = $('#useUnit'); if (s) s.value = USE.unit; usageRender(); };
  ACT.useSetQ = function (el) { USE.q = el.dataset.q; var s = $('#useQ'); if (s) s.value = USE.q; usageRender(); };
  ACT.useExport = function (el) {
    run(el, async function () {
      if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
      var d = USE.d, x = usageData(), K = ['dangnhap', 'xem', 'them', 'sua', 'xoa'], hk = K.map(function (k) { return KPI_LOG_KINDS[k]; }).concat(['Tổng', 'Lỗi']);
      var nums = function (c) { c = c || {}; return K.map(function (k) { return c[k] || 0; }).concat([c.all || 0, c.bad || 0]); };
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['NHẬT KÝ SỬ DỤNG HỆ THỐNG – ' + fdate(d.from) + ' đến ' + fdate(d.to)], [], ['CCCD', 'Họ tên', 'Chức vụ', 'Đơn vị'].concat(hk, ['Lần gần nhất'])].concat(
        x.people.map(function (u) { var c = x.by.user[u.id]; return [u.id, u.fullName, u.title || '', unitName(u.unitId)].concat(nums(c), [c ? c.last : '']); }))), 'Theo người dùng');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Đơn vị'].concat(hk)].concat(S.units.filter(function (u) { return x.by.unit[u.id]; }).map(function (u) { return [u.name].concat(nums(x.by.unit[u.id])); }))), 'Theo đơn vị');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Chức năng', 'Loại', 'Số lượt', 'Lỗi']].concat(Object.keys(x.by.action).map(function (a) { return [useLabel(a), KPI_LOG_KINDS[useKind(a)], x.by.action[a].all, x.by.action[a].bad]; }))), 'Theo chức năng');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Thời gian', 'CCCD', 'Họ tên', 'Loại', 'Chức năng', 'Đối tượng', 'Kết quả']].concat(d.detail.filter(function (r) { return x.pass(r[1], r[3]); }).map(function (r) {
        return [r[0], r[1], (x.users[r[1]] || {}).fullName || '', KPI_LOG_KINDS[r[2]] || r[2], useLabel(r[3]), r[4], r[5] || 'Thành công']; }))), 'Chi tiết');
      XLSX.writeFile(wb, 'NhatKySuDung_' + d.from + '_' + d.to + '.xlsx');
    });
  };

  function catAdminHtml() {
    var all = S.cat || [], types = [], seen = {};
    all.forEach(function (c) { if (!seen[c.type]) { seen[c.type] = 1; types.push(c.type); } });
    var list = all.filter(function (c) { return !CADM.type || c.type === CADM.type; });
    return '<div class="card"><div class="actions" style="justify-content:space-between;margin-bottom:12px"><div><h2 style="margin:0">Danh mục sản phẩm <span class="muted small" style="font-weight:400">· ' + all.length + ' mã, ' + types.length + ' loại</span></h2>' +
      '<label class="f" style="margin:8px 0 0;max-width:340px"><span>Lọc theo loại sản phẩm</span><select id="caType"><option value="">Tất cả các loại</option>' + opts(types.map(function (t) { return [t, t]; }), CADM.type) + '</select></label></div>' +
      '<div class="actions"><button class="btn" data-act="caImportOpen">Nạp từ Excel</button><button class="btn" data-act="caExcel">Xuất ra Excel</button><button class="btn primary" data-act="caEdit" data-id="">Thêm mã sản phẩm</button></div></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th class="num">TT</th><th>Loại sản phẩm</th><th>Mã</th><th>Tên sản phẩm</th><th>Thời gian chuẩn</th><th>Mức N</th><th class="num">Điểm chuẩn</th><th>Đơn vị tính</th><th class="num">Giờ chuẩn</th><th></th></tr></thead><tbody>' +
      (list.map(function (c) {
        return '<tr' + (c.active ? '' : ' style="opacity:.55"') + '><td class="num">' + c.order + '</td><td>' + h(c.type) + '</td><td class="nowrap"><b>' + h(c.id) + '</b></td><td>' + h(c.name) + (c.example ? '<div class="muted small">' + h(c.example.slice(0, 180)) + (c.example.length > 180 ? '…' : '') + '</div>' : '') + '</td>' +
          '<td class="nowrap">' + h(c.time) + '</td><td>' + h(c.level) + '</td><td class="num"><b>' + f4(c.point) + '</b></td><td>' + h(c.unit) + '</td><td class="num">' + f4(c.hours) + '</td>' +
          '<td class="right nowrap"><button class="btn sm" data-act="caEdit" data-id="' + h(c.id) + '">Sửa</button> <button class="btn sm danger" data-act="caDel" data-id="' + h(c.id) + '">Xoá</button></td></tr>';
      }).join('') || '<tr><td colspan="10" class="muted center">Danh mục chưa có mã nào. Bấm “Nạp từ Excel” để nạp tệp danh mục của cơ quan.</td></tr>') + '</tbody></table></div>' +
      '<p class="muted small" style="margin:10px 0 0">Điểm giao chuẩn của một công việc = điểm chuẩn của mã × số lượng. Sửa danh mục chỉ áp dụng cho các việc kê sau đó; việc đã kê giữ điểm chuẩn tại thời điểm kê. Giờ chuẩn dùng để đối chiếu với quỹ giờ làm việc của kỳ.</p></div>';
  }
  function caRedraw() { $('#view').innerHTML = adminHtml('catalog'); }
  var CAX = null;
  /** Đọc sheet theo mẫu "DANH MỤC SẢN PHẨM": TT, Loại sản phẩm, Mục đích, Tên sản phẩm, Mã, Ví dụ, Thời gian tiêu chuẩn, Mức N, Điểm theo mức N, Đơn vị tính, (số lượng), Điểm chuẩn. Ô gộp ở cột Loại, Mục đích được điền xuống. */
  function catFromRows(rows) {
    var out = [], type = '', purpose = '';
    rows.forEach(function (r) {
      r = (r || []).map(function (x) { return String(x == null ? '' : x).trim(); });
      if (!r.length || /^tt$/i.test(r[0]) || /mã sản phẩm/i.test(r[4] || '')) return;
      if (r[1]) type = r[1];
      if (r[2]) purpose = r[2];
      var id = r[4] || '', point = Number(String(r[11] || r[8] || '').replace(',', '.'));
      if (!id || !(point > 0)) return;
      var name = (r[3] || '').replace(/\s*\n\s*/g, ' ').trim(), note = /\(Cân nhắc\)/i.test(name) ? ' (đang cân nhắc)' : '';
      name = name.replace(/\s*\(Cân nhắc\)\s*/i, ' ').trim();
      out.push({ order: Number(r[0]) || out.length + 1, type: type, purpose: purpose, name: name, id: id, example: (r[5] || '').replace(/\s+/g, ' ').trim(), time: r[6] || '', level: (r[7] || '') + note,
        point: point, unit: r[9] || '', hours: hoursFromTime(r[6], point, r[9] || '') });
    });
    return out;
  }

  Object.assign(ACT, {
    catOne: function (el) { catPush([el.dataset.id]); },
    catAdd: function () { catPush(Object.keys(CATQ.sel).filter(function (k) { return CATQ.sel[k]; })); },
    catAll: function () { (catMatches() || []).forEach(function (c) { CATQ.sel[c.id] = true; }); catRender(); },
    catHide: function () { CATQ.sel = {}; CATQ.type = ''; var a = $('#catType'), b = $('#catQ'); if (a) a.value = ''; if (b) b.value = ''; catRender(); },
    assignSel: function (el) {
      var rows = selectedRows().filter(function (i) { return E.tasks[i].isNew; });
      if (!rows.length) return toast('Chưa có việc mới nào được chọn để giao. Thêm việc từ danh mục rồi tích ô đầu dòng.', true);
      doScore(rows, 'assign', el);
    },
    caEdit: function (el) {
      var cur = (S.cat || []).filter(function (c) { return c.id === el.dataset.id; })[0], isNew = !cur;
      cur = cur || { id: '', type: CADM.type || '', purpose: '', name: '', example: '', time: '', level: 'N1', point: 0.25, unit: '', hours: '', active: true };
      formDialog(isNew ? 'Thêm mã sản phẩm' : 'Sửa mã ' + cur.id, [['id', 'Mã sản phẩm (ví dụ CV14)', isNew ? 'text' : 'readonly'], ['type', 'Loại sản phẩm', 'text'], ['purpose', 'Mục đích, nhóm nghiệp vụ', 'text'],
        ['name', 'Tên sản phẩm', 'textarea'], ['example', 'Ví dụ sản phẩm thực tế', 'textarea'], ['time', 'Thời gian tiêu chuẩn (ví dụ 02 - 04 giờ)', 'text'], ['level', 'Mức N (ví dụ N2, N1/2)', 'text'],
        ['point', 'Điểm chuẩn một đơn vị (N1 = 0,25; N2 = 0,5; N3 = 1; N4 = 2; N5 = 4)', 'number'], ['unit', 'Đơn vị tính', 'text'], ['hours', 'Giờ chuẩn quy đổi một đơn vị (để trống: tự tính)', 'number'], ['active', 'Đang dùng (bỏ tích để ẩn khỏi danh sách chọn)', 'check']], cur).then(async function (res) {
        if (!res) return;
        try {
          res.button.disabled = true;
          var v = res.values;
          if (!Number(v.hours)) v.hours = hoursFromTime(v.time, Number(v.point) || 0, v.unit);
          v.order = cur.order || 0;
          var r = await api('adminCatalogSave', { item: v, isNew: isNew });
          S.cat = r.items; modal.innerHTML = ''; caRedraw(); toast('Đã lưu mã ' + r.id + '.');
        } catch (e) { res.button.disabled = false; toast(e.message, true); }
      });
    },
    caDel: function (el) {
      if (!confirm('Xoá mã ' + el.dataset.id + ' khỏi danh mục? Các việc đã kê theo mã này vẫn giữ nguyên điểm.')) return;
      run(el, async function () { S.cat = (await api('adminCatalogDelete', { id: el.dataset.id })).items; caRedraw(); toast('Đã xoá.'); });
    },
    caExcel: function (el) {
      run(el, async function () {
        if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
        var aoa = [['TT', 'Loại sản phẩm', 'Mục đích', 'Tên sản phẩm', 'Mã Sản phẩm', 'Ví dụ sản phẩm thực tế', 'Thời gian tiêu chuẩn', 'Mức N', 'Điểm theo mức N', 'Đơn vị tính', 'Cán bộ nhập số lượng', 'Điểm chuẩn', 'Giờ chuẩn quy đổi']]
          .concat((S.cat || []).map(function (c) { return [c.order, c.type, c.purpose, c.name, c.id, c.example, c.time, c.level, c.point, c.unit, 1, c.point, c.hours]; }));
        var ws = XLSX.utils.aoa_to_sheet(aoa);
        ws['!cols'] = [5, 18, 22, 56, 9, 70, 16, 10, 10, 14, 10, 10, 10].map(function (w) { return { wch: w }; });
        var wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'DM_SAN_PHAM');
        XLSX.writeFile(wb, 'DanhMucSanPham_KPI.xlsx');
      });
    },
    caImportOpen: function () {
      CAX = null;
      modal.innerHTML = '<div class="dlg" style="max-width:760px"><h2>Nạp Danh mục sản phẩm từ Excel</h2>' +
        '<p class="small">Chọn tệp theo mẫu <b>DANH MỤC SẢN PHẨM (THÍ ĐIỂM KPI).xlsx</b>: các cột TT, Loại sản phẩm, Mục đích, Tên sản phẩm, Mã Sản phẩm, Ví dụ, Thời gian tiêu chuẩn, Mức N, Điểm theo mức N, Đơn vị tính, Cán bộ nhập số lượng, Điểm chuẩn. Mã đã có thì cập nhật, mã mới thì thêm.</p>' +
        '<label class="f"><span>Tệp Excel (.xlsx)</span><input type="file" id="caFile" accept=".xlsx,.xls"></label><div id="caBody"><p class="muted small">Chưa chọn tệp.</p></div>' +
        '<label class="chk" style="margin-top:12px"><input type="checkbox" id="caReplace">Thay toàn bộ danh mục (xoá những mã không có trong tệp)</label>' +
        '<div class="actions"><button class="btn" data-act="closeModal">Huỷ</button><button class="btn primary" data-act="caImportApply">Nạp danh mục</button></div></div>';
    },
    caImportApply: function (el) {
      if (!CAX || !CAX.length) return toast('Chưa có mã nào để nạp. Chọn tệp trước.', true);
      var replace = $('#caReplace').checked;
      if (replace && !confirm('Thay toàn bộ danh mục bằng ' + CAX.length + ' mã trong tệp?')) return;
      run(el, async function () {
        var r = await api('adminCatalogImport', { items: CAX, replace: replace });
        S.cat = r.items; modal.innerHTML = ''; caRedraw(); toast('Đã nạp ' + r.saved + ' mã sản phẩm.');
      });
    }
  });
  document.addEventListener('input', function (ev) { if (ev.target.id === 'catQ') catRender(); });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.id === 'catType') { CATQ.type = el.value; return catRender(); }
    if (el.dataset && el.dataset.cat !== undefined) { CATQ.sel[el.dataset.cat] = el.checked; return; }
    if (el.dataset && el.dataset.hqt && E) { // đổi hệ số H, Q, T: tính lại điểm thực đạt của dòng
      var t = E.tasks[+el.dataset.t];
      t[el.dataset.hqt] = Number(el.value);
      if (el.dataset.hqt === 'Q' && t.Q === 0) { t.H = 0; var hs = $('select[data-hqt="H"][data-t="' + el.dataset.t + '"]'); if (hs) hs.value = '0'; }
      updateRow(+el.dataset.t); updateTotals(); return;
    }
    if (el.id === 'caType') { CADM.type = el.value; return caRedraw(); }
    if (el.id === 'caFile' && el.files[0]) {
      var file = el.files[0];
      run(null, async function () {
        if (!window.XLSX) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
        var wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }), best = [];
        wb.SheetNames.forEach(function (n) { var items = catFromRows(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: true })); if (items.length > best.length) best = items; });
        CAX = best;
        var types = {}; best.forEach(function (c) { types[c.type] = 1; });
        $('#caBody').innerHTML = best.length ? '<p class="small">Nhận ra <b>' + best.length + '</b> mã sản phẩm thuộc <b>' + Object.keys(types).length + '</b> loại.</p><div class="pick" style="max-height:30vh">' +
          best.slice(0, 300).map(function (c) { return '<label style="cursor:default"><span><b>' + h(c.id) + '</b> · ' + h(c.name) + '<br><span class="muted small">' + h(c.type) + ' · ' + h(c.level) + ' · ' + f4(c.point) + ' điểm/' + h(c.unit) + ' · ' + f4(c.hours) + ' giờ</span></span></label>'; }).join('') + '</div>'
          : '<p class="muted small">Không nhận ra mã sản phẩm nào trong tệp.</p>';
      });
    }
  });

  /* Ô tích bật tắt từng đường của hai biểu đồ xu hướng trong hồ sơ cán bộ.
     Dùng sự kiện change riêng vì bộ xử lý click chung có preventDefault, sẽ chặn mất ô tích. */
  document.addEventListener('change', function (ev) {
    var el = ev.target, g = el && el.dataset && el.dataset.pfser;
    if (!g || !LDPF[g] || !LDPF.pf) return;
    LDPF[g][+el.dataset.i] = el.checked ? 1 : 0;
    var box = document.getElementById('pfTrends');
    if (box) box.innerHTML = ldProfTrends(LDPF.pf);
  });
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (ev.target.closest('a[href]') && el.tagName === 'TR') return;
    var fn = ACT[el.dataset.act];
    if (fn) { if (el.tagName !== 'A') ev.preventDefault(); fn(el); }
  });
  document.addEventListener('input', function (ev) {
    var el = ev.target;
    if (!E || !el.dataset || !el.dataset.fld || el.tagName === 'SELECT' || el.dataset.t === undefined) return;
    E.tasks[+el.dataset.t][el.dataset.fld] = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.fld === 'qty') updateTotals();
    if (el.dataset.fld === 'name') updateTotals();
    if (el.dataset.fld === 'apKind') { var ap = document.getElementById('apTo' + el.dataset.t); if (ap) ap.hidden = el.value !== 'phe'; }
  });
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (!el.dataset) return;
    if (el.id === 'reportUnit') { reportUnit = el.value; render(); return; }
    if (el.id === 'prevSel') { loadPrev(); return; }
    if (E && el.dataset.sel !== undefined) { E.sel[el.dataset.sel] = el.checked; return; }
    if (E && el.id === 'selAll') { E.tasks.forEach(function (t) { E.sel[t.id] = el.checked; }); document.querySelectorAll('input[data-sel]').forEach(function (c) { c.checked = el.checked; }); return; }
    if (el.id === 'prevAll') { document.querySelectorAll('#prevList input[data-i]').forEach(function (c) { c.checked = el.checked; }); return; }
    if (!E) return;
    var ti = +el.dataset.t;
    if (el.dataset.lv) { // chọn mức A..E: tính lại S, N, điểm của dòng
      var t = E.tasks[ti];
      if (!t[el.dataset.lv]) t[el.dataset.lv] = [0, 0, 0, 0, 0];
      t[el.dataset.lv][+el.dataset.fi] = +el.value;
      el.classList.toggle('empty', !+el.value && !t.code);
      updateRow(ti); updateTotals();
    } else if (el.dataset.fld === 'qty') {
      var q = Number(el.value);
      if (!(q > 0)) q = 1;
      el.value = q; E.tasks[ti].qty = q;
      updateTotals();
    } else if (el.dataset.fld && el.tagName === 'SELECT') {
      E.tasks[ti][el.dataset.fld] = el.value;
    } else if (el.dataset.upfile !== undefined && el.files[0]) {
      var file = el.files[0], row = +el.dataset.upfile;
      if (file.size > 5 * 1024 * 1024) return toast('Tệp quá lớn (tối đa 5 MB). Hãy tải lên Drive rồi dán đường dẫn.', true);
      var reader = new FileReader();
      reader.onload = function () {
        toast('Đang tải tệp lên…');
        run(null, async function () {
          var r = await api('upload', { name: file.name, mime: file.type, data: String(reader.result).split(',')[1] });
          E.tasks[row].link = r.url;
          var input = $('input[data-fld="link"][data-t="' + row + '"]');
          if (input) input.value = r.url;
          toast('Đã đính kèm ' + file.name);
        });
      };
      reader.readAsDataURL(file);
    }
  });
  document.addEventListener('submit', function (ev) {
    if (ev.target.id !== 'pwForm') return;
    ev.preventDefault();
    var f = ev.target;
    if (f.newPassword.value !== f.again.value) return toast('Hai lần nhập mật khẩu mới không khớp.', true);
    run($('button', f), async function () {
      var r = await api('changePassword', { oldPassword: f.oldPassword.value, newPassword: f.newPassword.value });
      localStorage.setItem('kpi_token', r.token);
      S.user = r.user;
      toast('Đã đổi mật khẩu.');
      location.hash = '#/tongquan';
      render();
    });
  });
  // Điện thoại: chạm ra ngoài menu trượt thì đóng menu, không kích hoạt nút bên dưới.
  document.addEventListener('click', function (ev) {
    var sh = document.querySelector('.shell.nav-open');
    if (!sh || ev.target.closest('.side') || ev.target.closest('.burger')) return;
    sh.classList.remove('nav-open'); ev.preventDefault(); ev.stopPropagation();
  }, true);
  window.addEventListener('hashchange', render);

  /* ---------- Khởi động ---------- */
  (async function start() {
    if (localStorage.getItem('kpi_token')) {
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem('kpi_boot') || 'null'); } catch (e) { saved = null; }
      if (saved && saved.user) {
        // Đã có thông tin lần trước: hiện trang ngay, rồi hỏi lại máy chủ ngầm.
        setBoot(saved);
        render();
        API.call('bootstrap', { pre: 1, periodId: S.periodId }).then(function (b) {
          var same = JSON.stringify(Object.assign({}, b, { pre: 0 })) === JSON.stringify(Object.assign({}, saved, { pre: 0 }));
          var ov = S.ov, st = S.st, key = S.ovKey, before = JSON.stringify([S.ov, S.st]);
          setBoot(b);
          if (!S.ov && ov && key === S.periodId) { S.ov = ov; S.ovKey = key; }
          if (!S.st) S.st = st;
          if (!same) { var r = location.hash.replace(/^#\/?/, '').split('/')[0]; if (r !== 'tudanhgia' && r !== 'phieu') render(); }
          else if (JSON.stringify([S.ov, S.st]) !== before) redrawIfList();
        }).catch(function (e) { if (e.code === 'AUTH') logout(); });
        return;
      }
      try { setBoot(await API.call('bootstrap', { pre: 1 })); } catch (e) { localStorage.removeItem('kpi_token'); }
    }
    render();
  })();
})();
