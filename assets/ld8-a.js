/* KPI LÃNH ĐẠO – chức năng 1 (Soát chất lượng số liệu), 2 (Lịch tải theo ngày), 3 (Báo cáo tháng tự sinh). */
(function (X) {
  'use strict';
  var esc = X.esc, num = X.num, pct = X.pct, sum = X.sum, fdate = X.fdate, plain = X.plain;
  function dow(iso) { return new Date(iso + 'T00:00:00Z').getUTCDay(); }
  function days(a, b) { var out = [], d = new Date(a + 'T00:00:00Z'), e = new Date(b + 'T00:00:00Z'), g = 0; for (; d <= e && g < 400; d = new Date(+d + 864e5), g++) out.push(d.toISOString().slice(0, 10)); return out; }

  /* ================= 1. SOÁT CHẤT LƯỢNG SỐ LIỆU ================= */
  var RULES = {
    ngay24: ['Một ngày kê quá 24 giờ', 2, 'Một người không thể làm quá 24 giờ trong một ngày. Thường do nhập nhầm số lượng hoặc dồn nhiều ngày vào một ngày.', 'Đề nghị cán bộ tách theo đúng ngày thực hiện hoặc sửa số lượng.'],
    ngay12: ['Một ngày kê từ trên 12 đến 24 giờ', 1, 'Vượt xa 8 giờ chuẩn của một ngày làm việc. Có thể đúng (làm thêm giờ, đi cơ sở) nhưng cần xác nhận.', 'Người phụ trách xác nhận lại với cán bộ trước khi chấm.'],
    thang: ['Cả tháng vượt 150% định mức giờ', 2, 'Tổng giờ chuẩn trong tháng vượt xa 158,67 giờ định mức. Nếu số liệu đúng thì cán bộ đang quá tải nặng; nếu sai thì làm lệch toàn bộ thống kê của đơn vị.', 'Rà từng dòng lớn của cán bộ; xem có dòng không ngày bị dồn vào tháng này không.'],
    soluong: ['Số lượng lớn bất thường trên một dòng', 1, 'Mã tính theo giờ mà kê quá 16 giờ trên một dòng, hoặc mã khác kê từ 20 đơn vị trở lên và quy ra từ 20 giờ.', 'Kiểm tra đơn vị tính của mã; tách dòng theo ngày nếu là việc kéo dài.'],
    dongLon: ['Một dòng quy đổi từ 40 giờ trở lên', 1, 'Một dòng công việc tương đương cả tuần làm việc. Nên có minh chứng rõ.', 'Đối chiếu sản phẩm, minh chứng; cân nhắc tách thành các đầu việc cụ thể.'],
    khongNgay: ['Dòng không ghi ngày thực hiện', 1, 'Không có ngày thì không xếp được vào lịch tải, không biết thuộc tuần nào và dễ bị tính sai kỳ.', 'Đề nghị cán bộ bổ sung ngày thực hiện.'],
    ngoaiKy: ['Ngày thực hiện nằm ngoài kỳ', 1, 'Ngày ghi trên dòng không thuộc tháng của phiếu.', 'Chuyển dòng về đúng kỳ hoặc sửa lại ngày.'],
    trung: ['Dòng trùng (cùng tên việc, cùng ngày)', 1, 'Cùng một cán bộ có hai dòng giống hệt tên và ngày. Có thể kê trùng.', 'Giữ một dòng và cộng số lượng nếu thật sự làm nhiều lần.'],
    lechGio: ['Giờ thực tế lệch xa giờ chuẩn', 1, 'Giờ thực tế cán bộ kê gấp đôi hoặc chưa bằng một nửa giờ chuẩn của mã.', 'Xem lại mã sản phẩm đã chọn; nếu nhiều người cùng lệch thì xem lại định mức của mã (chức năng 6).'],
    cuoiTuan: ['Việc kê vào thứ Bảy, Chủ nhật', 0, 'Không sai, nhưng nên biết để ghi nhận làm thêm hoặc phát hiện ghi nhầm ngày.', 'Chỉ cần lưu ý.'],
    k01: ['Phần lớn giờ là việc ngoài danh mục', 0, 'Từ 60% giờ của cán bộ là mã K01 hoặc việc chưa có mã. Danh mục chưa phản ánh đúng công việc của vị trí này.', 'Xem chức năng 6 để đề xuất bổ sung mã sản phẩm.']
  };
  var SEV = [['Lưu ý', 'blue'], ['Cần xem', 'amber'], ['Nghiêm trọng', 'red']];
  function audit(d, cat) {
    var F = [], per = {}; d.periods.forEach(function (p) { per[p.id] = p; });
    var add = function (rule, t, msg, u, pid, list) { F.push({ rule: rule, sev: RULES[rule][1], u: u || t.u, pid: pid || t.pid, t: t || null, msg: msg, list: list || null }); };
    var byDay = {}, byMonth = {}, seen = {};
    d.tasks.forEach(function (t) {
      var p = per[t.pid], c = cat.map[t.code], hourUnit = c && /giờ/i.test(c.unit || '');
      var km = t.u + '|' + t.pid; (byMonth[km] || (byMonth[km] = { h: 0, k: 0, n: 0 })).h += t.sh; byMonth[km].n++;
      if (!t.code || t.code === 'K01') byMonth[km].k += t.sh;
      if (!t.wd) add('khongNgay', t, 'Chưa ghi ngày thực hiện');
      else {
        if (p && (t.wd < p.start || t.wd > p.end)) add('ngoaiKy', t, 'Ngày ' + fdate(t.wd) + ' không thuộc ' + p.name);
        var kd = km + '|' + t.wd; (byDay[kd] || (byDay[kd] = { h: 0, list: [] })).h += t.sh; byDay[kd].list.push(t);
        var w = dow(t.wd); if (w === 0 || w === 6) add('cuoiTuan', t, 'Kê vào ' + (w === 0 ? 'Chủ nhật' : 'thứ Bảy') + ' ' + fdate(t.wd));
        var ks = kd + '|' + plain(t.name); if (seen[ks]) add('trung', t, 'Trùng tên và ngày với một dòng khác'); seen[ks] = 1;
      }
      var big = false;
      if (hourUnit && t.qty > 16) { add('soluong', t, 'Mã ' + t.code + ' tính theo giờ, kê ' + num(t.qty) + ' giờ trên một dòng'); big = true; }
      else if (!hourUnit && t.qty >= 20 && t.sh >= 20) { add('soluong', t, 'Số lượng ' + num(t.qty) + ' ' + ((c && c.unit) || 'đơn vị') + ' = ' + num(t.sh) + ' giờ'); big = true; }
      if (!big && t.sh >= 40) add('dongLon', t, 'Một dòng quy đổi ' + num(t.sh) + ' giờ');
      if (t.hrs > 0 && t.sh > 0 && Math.abs(t.hrs - t.sh) >= 2 && (t.hrs / t.sh > 2 || t.hrs / t.sh < 0.5)) add('lechGio', t, 'Thực tế ' + num(t.hrs) + ' giờ, chuẩn ' + num(t.sh) + ' giờ');
    });
    Object.keys(byDay).forEach(function (k) {
      var o = byDay[k], a = k.split('|');
      if (o.h > 24) add('ngay24', null, 'Ngày ' + fdate(a[2]) + ' kê ' + num(o.h) + ' giờ trên ' + o.list.length + ' dòng', a[0], a[1], o.list);
      else if (o.h > 12) add('ngay12', null, 'Ngày ' + fdate(a[2]) + ' kê ' + num(o.h) + ' giờ trên ' + o.list.length + ' dòng', a[0], a[1], o.list);
    });
    Object.keys(byMonth).forEach(function (k) {
      var o = byMonth[k], a = k.split('|'), q = d.quota[a[1]];
      if (o.h >= q * 1.5) add('thang', null, per[a[1]].name + ': ' + num(o.h) + ' giờ = ' + pct(o.h / q) + ' định mức, ' + o.n + ' dòng', a[0], a[1]);
      if (o.h >= 20 && o.k / o.h >= 0.6) add('k01', null, per[a[1]].name + ': ' + pct(o.k / o.h) + ' giờ (' + num(o.k) + '/' + num(o.h) + ') là việc ngoài danh mục', a[0], a[1]);
    });
    return { F: F, byMonth: byMonth };
  }
  X.page('soat', {
    no: 1, cls: 't1', icon: 'shield', title: 'Soát chất lượng số liệu',
    desc: 'Tự phát hiện dòng kê khai bất thường: một ngày quá 24 giờ, số lượng lớn, dòng trùng, dòng không ngày, giờ lệch chuẩn. Số liệu sạch thì mọi thống kê mới đáng tin.',
    state: { range: 'ky', rule: '', sev: '', who: '', q: '' },
    metric: function (d) { var bad = d.tasks.filter(function (t) { return !t.wd; }).length; return bad ? bad + ' dòng không ngày' : 'Xem cảnh báo'; },
    render: async function (st) {
      var d = await X.data(st.range), cat = await X.catalog(), A = audit(d, cat), F = A.F;
      var badRows = {}, people = {}; F.forEach(function (f) { if (f.sev >= 1) { if (f.t) badRows[f.t.pid + '|' + f.t.id] = 1; people[f.u] = 1; } });
      var nBad = Object.keys(badRows).length, trust = d.tasks.length ? 1 - nBad / d.tasks.length : 1, red = F.filter(function (f) { return f.sev === 2; }).length;
      var cnt = {}; F.forEach(function (f) { cnt[f.rule] = (cnt[f.rule] || 0) + 1; });
      var bars = X.hbars(Object.keys(RULES).filter(function (k) { return cnt[k]; }).sort(function (a, b) { return RULES[b][1] - RULES[a][1] || cnt[b] - cnt[a]; }).map(function (k) {
        return { name: RULES[k][0], sub: RULES[k][2], v: cnt[k], color: ['#2b7de9', '#e69a00', '#e02b2b'][RULES[k][1]], act: 'soatRule', k: k, label: num(cnt[k], 0), title: 'Bấm để lọc bảng chi tiết theo loại này' };
      }), { wide: true });
      var per = {}; F.forEach(function (f) { var o = per[f.u] || (per[f.u] = [0, 0, 0]); o[f.sev]++; });
      var H = {}; d.tasks.forEach(function (t) { H[t.u] = (H[t.u] || 0) + t.sh; });
      var Q = sum(d.periods, function (p) { return p.quota; });
      var who = Object.keys(per).map(function (u) { return { p: d.who[u], c: per[u] }; }).filter(function (x) { return x.p; }).sort(function (a, b) { return b.c[2] - a.c[2] || b.c[1] - a.c[1]; });
      var whoTbl = !who.length ? '<div class="x-empty">Không có cảnh báo nào trong phạm vi này.</div>' : '<div class="x-tw" style="max-height:430px"><table class="x-tbl"><thead><tr><th>Cán bộ</th><th class="c">Nghiêm trọng</th><th class="c">Cần xem</th><th class="c">Lưu ý</th><th class="num">Giờ đã kê</th><th class="num">So định mức</th></tr></thead><tbody>' + who.map(function (x) {
        return '<tr class="click" data-act="soatWho" data-k="' + esc(x.p.id) + '" title="Bấm để lọc chi tiết theo cán bộ này"><td><b>' + esc(x.p.name) + '</b><br><small>' + esc(x.p.deptName) + '</small></td><td class="c ' + (x.c[2] ? 'hot' : '') + '">' + (x.c[2] || '–') + '</td><td class="c">' + (x.c[1] || '–') + '</td><td class="c">' + (x.c[0] || '–') + '</td><td class="num">' + num(H[x.p.id] || 0) + '</td><td class="num ' + ((H[x.p.id] || 0) / Q >= 1.5 ? 'hot' : '') + '">' + pct((H[x.p.id] || 0) / Q) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      var q = plain(st.q), list = F.filter(function (f) { return (!st.rule || f.rule === st.rule) && (st.sev === '' || String(f.sev) === st.sev) && (!st.who || f.u === st.who) && (!q || plain((f.t ? f.t.name : '') + ' ' + f.msg + ' ' + (d.who[f.u] || {}).name).indexOf(q) >= 0); })
        .sort(function (a, b) { return b.sev - a.sev || (d.who[a.u].name).localeCompare(d.who[b.u].name, 'vi'); });
      X._soat = { list: list, d: d };
      var pn = {}; d.periods.forEach(function (p) { pn[p.id] = p.short; });
      var detail = !list.length ? '<div class="x-empty">Không có dòng nào khớp bộ lọc.</div>' : '<div class="x-tw"><table class="x-tbl"><thead><tr><th>Mức</th><th>Cán bộ</th><th>Kỳ</th><th>Loại cảnh báo</th><th>Nội dung</th><th>Công việc</th><th class="num">Số lượng</th><th class="num">Giờ chuẩn</th><th>Cách xử lý</th></tr></thead><tbody>' + list.slice(0, 400).map(function (f) {
        var p = d.who[f.u];
        return '<tr><td>' + X.chip(SEV[f.sev][0], SEV[f.sev][1]) + '</td><td class="nw"><b>' + esc(p.name) + '</b><br><small>' + esc(p.deptName) + '</small></td><td class="nw">' + esc(pn[f.pid]) + '</td><td>' + esc(RULES[f.rule][0]) + '</td><td>' + esc(f.msg) + '</td><td>' + (f.t ? esc(f.t.name) + (f.t.code ? ' <small>[' + esc(f.t.code) + ']</small>' : '') : f.list ? f.list.slice().sort(function (x, y) { return y.sh - x.sh; }).slice(0, 3).map(function (x) { return esc(x.name.slice(0, 80)) + ' <small>(' + num(x.sh) + ' giờ)</small>'; }).join('<br>') + (f.list.length > 3 ? '<br><small>… và ' + (f.list.length - 3) + ' dòng khác</small>' : '') : '<small>(tổng hợp cả tháng)</small>') + '</td><td class="num">' + (f.t ? num(f.t.qty) : '') + '</td><td class="num">' + (f.t ? num(f.t.sh) : '') + '</td><td><small>' + esc(RULES[f.rule][3]) + '</small></td></tr>';
      }).join('') + '</tbody></table></div>' + (list.length > 400 ? '<p class="x-muted x-small" style="padding:8px 14px">Đang hiện 400/' + list.length + ' dòng. Thu hẹp bộ lọc hoặc bấm “Xuất Excel (CSV)” để lấy đủ.</p>' : '');
      var ruleOpts = [['', 'Tất cả loại cảnh báo']].concat(Object.keys(RULES).filter(function (k) { return cnt[k]; }).map(function (k) { return [k, RULES[k][0] + ' (' + cnt[k] + ')']; }));
      var whoOpts = [['', 'Tất cả cán bộ']].concat(who.map(function (x) { return [x.p.id, x.p.name]; }));
      return '<div class="x-bar">' + X.seg('range', st.range, [['ky', 'Kỳ đang chọn'], ['nam', 'Cả năm']]) + '<span class="x-muted x-small">' + esc(d.scopeName) + '</span></div>' +
        '<div class="x-grid c4">' + X.stat('Dòng đã soát', num(d.tasks.length, 0), d.staff.length + ' cán bộ') + X.stat('Dòng có cảnh báo', num(nBad, 0), pct(d.tasks.length ? nBad / d.tasks.length : 0) + ' số dòng', nBad ? 'amber' : 'green') + X.stat('Cảnh báo nghiêm trọng', num(red, 0), Object.keys(people).length + ' cán bộ có dòng cần xem', red ? 'red' : 'green') + X.stat('Độ tin cậy số liệu', pct(trust), 'tỷ lệ dòng không có cảnh báo', trust >= 0.9 ? 'green' : trust >= 0.75 ? 'amber' : 'red') + '</div>' +
        '<div class="x-grid c2">' + X.card('Cảnh báo theo loại', bars || '<div class="x-empty">Không có cảnh báo.</div>', { tag: F.length + ' cảnh báo' }) + X.card('Cảnh báo theo cán bộ', whoTbl, { np: true, tag: who.length + ' cán bộ' }) + '</div>' +
        X.card('Chi tiết từng dòng cần xem', '<div class="x-bar" style="padding:12px 14px 0;margin:0">' + X.select('rule', st.rule, ruleOpts, 'Loại cảnh báo') + X.select('sev', st.sev, [['', 'Tất cả mức'], ['2', 'Nghiêm trọng'], ['1', 'Cần xem'], ['0', 'Lưu ý']], 'Mức') + X.select('who', st.who, whoOpts, 'Cán bộ') +
          '<label>Tìm trong nội dung<input type="search" data-set="q" value="' + esc(st.q) + '" placeholder="gõ rồi nhấn Enter"></label><span class="sp"></span><button class="x-btn" type="button" data-act="soatClear">Bỏ lọc</button><button class="x-btn pri" type="button" data-act="soatCsv">Xuất Excel (CSV)</button></div><div style="height:12px"></div>' + detail, { np: true, tag: list.length + ' dòng', id: 'soatDetail' }) +
        '<div class="x-info" style="margin-top:16px"><b>Cách đọc:</b> “Nghiêm trọng” là số liệu gần như chắc chắn sai hoặc làm lệch thống kê; “Cần xem” là số liệu có thể đúng nhưng cần người phụ trách xác nhận; “Lưu ý” chỉ để biết. Trang này chỉ phát hiện, việc sửa do cán bộ và người phụ trách thực hiện trên phiếu.</div>';
    }
  });
  X.ACT.soatRule = function (el) { X.P.soat.rule = X.P.soat.rule === el.dataset.k ? '' : el.dataset.k; X.refresh().then(function () { var b = document.getElementById('soatDetail'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); };
  X.ACT.soatWho = function (el) { X.P.soat.who = X.P.soat.who === el.dataset.k ? '' : el.dataset.k; X.refresh().then(function () { var b = document.getElementById('soatDetail'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); };
  X.ACT.soatClear = function () { var s = X.P.soat; s.rule = ''; s.sev = ''; s.who = ''; s.q = ''; X.refresh(); };
  X.ACT.soatCsv = function () {
    var o = X._soat; if (!o) return;
    var pn = {}; o.d.periods.forEach(function (p) { pn[p.id] = p.name; });
    X.csv('soat-chat-luong-so-lieu.csv', ['Mức', 'Cán bộ', 'Phòng/Ban', 'Kỳ', 'Loại cảnh báo', 'Nội dung', 'Công việc', 'Mã', 'Ngày', 'Số lượng', 'Giờ chuẩn', 'Cách xử lý'], o.list.map(function (f) {
      var p = o.d.who[f.u], t = f.t || {};
      return [SEV[f.sev][0], p.name, p.deptName, pn[f.pid], RULES[f.rule][0], f.msg, t.name || (f.list ? f.list.map(function (x) { return x.name; }).join(' | ') : ''), t.code || '', fdate(t.wd), t.qty == null ? '' : t.qty, t.sh == null ? '' : t.sh, RULES[f.rule][3]];
    }));
  };

  /* ================= 2. LỊCH TẢI THEO NGÀY ================= */
  function heatCls(h) { return h <= 0 ? 'h0' : h < 4 ? 'h1' : h < 6 ? 'h2' : h <= 8.8 ? 'h3' : h <= 12 ? 'h4' : h <= 24 ? 'h5' : 'h6'; }
  X.page('lich', {
    no: 2, cls: 't2', icon: 'cal', title: 'Lịch tải theo ngày',
    desc: 'Bản đồ nhiệt từng ngày của từng cán bộ so với chuẩn 8 giờ/ngày. Thấy ngay quá tải dồn vào ngày nào, tuần nào và những việc sắp đến hạn.',
    state: { sel: '', sort: 'dv' },
    metric: function (d) { var m = {}; d.tasks.forEach(function (t) { if (t.wd) { var k = t.u + '|' + t.wd; m[k] = (m[k] || 0) + t.sh; } }); var n = Object.keys(m).filter(function (k) { return m[k] > 8.8; }).length; return n + ' ngày-người vượt 8 giờ'; },
    render: async function (st) {
      var d = await X.data('ky'), p = d.cur, D = days(p.start, p.end), idx = {}; D.forEach(function (x, i) { idx[x] = i; });
      var rows = d.staff.map(function (s) { return { s: s, day: D.map(function () { return 0; }), list: D.map(function () { return []; }), none: 0, noneList: [], tot: 0 }; }), map = {};
      rows.forEach(function (r) { map[r.s.id] = r; });
      d.tasks.forEach(function (t) { var r = map[t.u]; if (!r) return; r.tot += t.sh; if (t.wd && idx[t.wd] != null) { r.day[idx[t.wd]] += t.sh; r.list[idx[t.wd]].push(t); } else { r.none += t.sh; r.noneList.push(t); } });
      rows.forEach(function (r) { r.over = r.day.filter(function (h) { return h > 8.8; }).length; r.max = Math.max.apply(null, r.day.concat([0])); });
      if (st.sort === 'gio') rows.sort(function (a, b) { return b.tot - a.tot; }); else if (st.sort === 'vuot') rows.sort(function (a, b) { return b.over - a.over || b.max - a.max; });
      var colTot = D.map(function (x, i) { return sum(rows, function (r) { return r.day[i]; }); }), work = D.filter(function (x) { var w = dow(x); return w >= 1 && w <= 5; }).length;
      var over8 = sum(rows, function (r) { return r.over; }), over12 = sum(rows, function (r) { return r.day.filter(function (h) { return h > 12; }).length; }), noneH = sum(rows, function (r) { return r.none; }), totH = sum(rows, function (r) { return r.tot; });
      var peakI = colTot.indexOf(Math.max.apply(null, colTot)), cap = rows.length * d.L.day;
      var WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
      var head = '<tr><th class="nm">Cán bộ</th>' + D.map(function (x) { var w = dow(x); return '<th class="' + (w === 0 || w === 6 ? 'we' : '') + '">' + Number(x.slice(8)) + '<small>' + WD[w] + '</small></th>'; }).join('') + '<th title="Giờ của các dòng không ghi ngày hoặc ngày ngoài kỳ">Không<small>ngày</small></th><th>Tổng<small>giờ</small></th><th title="Số ngày vượt 8 giờ (đã cho phép 10%)">Ngày<small>&gt;8 giờ</small></th></tr>';
      var body = '', lastDept = null;
      rows.forEach(function (r) {
        if (st.sort === 'dv' && r.s.dept !== lastDept) { lastDept = r.s.dept; body += '<tr><td class="grp" colspan="' + (D.length + 4) + '">' + esc(r.s.deptName) + '</td></tr>'; }
        body += '<tr><td class="nm" title="' + esc(r.s.name + ' – ' + r.s.unit) + '"><b>' + esc(r.s.name) + '</b><small>' + esc(r.s.title || r.s.deptName) + '</small></td>' + r.day.map(function (h, i) {
          var w = dow(D[i]), k = r.s.id + '|' + D[i];
          return '<td class="cl ' + heatCls(h) + (w === 0 || w === 6 ? ' we' : '') + (st.sel === k ? ' sel' : '') + '"' + (h > 0 ? ' data-act="lichCell" data-k="' + esc(k) + '" title="' + esc(r.s.name) + ' – ' + fdate(D[i]) + ': ' + num(h) + ' giờ, ' + r.list[i].length + ' việc"' : '') + '>' + (h > 0 ? num(h, h < 10 ? 1 : 0) : '') + '</td>';
        }).join('') + '<td class="cl ' + (r.none > 0 ? 'h4' : 'h0') + (st.sel === r.s.id + '|none' ? ' sel' : '') + '"' + (r.none > 0 ? ' data-act="lichCell" data-k="' + esc(r.s.id) + '|none" title="Giờ của các dòng không ghi ngày"' : '') + '>' + (r.none > 0 ? num(r.none, 0) : '') + '</td><td class="sm ' + (r.tot >= p.quota * d.L.over ? 'hot' : '') + '" title="' + pct(r.tot / p.quota) + ' định mức tháng">' + num(r.tot, 0) + '</td><td class="sm ' + (r.over ? 'hot' : '') + '">' + (r.over || '–') + '</td></tr>';
      });
      var footR = '<tr><td class="nm"><b>Tổng giờ cả phạm vi</b><small>sức chứa ' + num(cap, 0) + ' giờ/ngày làm việc</small></td>' + colTot.map(function (h, i) { var w = dow(D[i]); return '<td class="cl ' + (h <= 0 ? 'h0' : h > cap * 1.1 ? 'h5' : h >= cap * 0.5 ? 'h3' : 'h1') + (w === 0 || w === 6 ? ' we' : '') + '" title="' + fdate(D[i]) + ': ' + num(h) + ' giờ = ' + pct(cap ? h / cap : 0) + ' sức chứa">' + (h > 0 ? num(h, 0) : '') + '</td>'; }).join('') + '<td class="sm">' + num(noneH, 0) + '</td><td class="sm">' + num(totH, 0) + '</td><td class="sm">' + (over8 || '–') + '</td></tr>';
      var heat = !rows.length ? '<div class="x-empty">Chưa có cán bộ trong phạm vi này.</div>' : '<div class="x-heat"><table><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + footR + '</tfoot></table></div>' +
        '<div class="x-leg" style="padding:0 14px 12px"><span><i style="--c:#d9e8fd"></i>dưới 4 giờ</span><span><i style="--c:#bfe8cb"></i>4 đến dưới 6</span><span><i style="--c:#6fcf8d"></i>6 đến 8,8 (đủ ngày)</span><span><i style="--c:#ffd66b"></i>trên 8,8 đến 12</span><span><i style="--c:#ff9f43"></i>trên 12 đến 24</span><span><i style="--c:#e5383b"></i>quá 24 giờ</span><span>Ô gạch chéo: thứ Bảy, Chủ nhật. Bấm vào ô có số để xem công việc của ngày đó.</span></div>';
      // chi tiết ô đang chọn
      var det = '';
      if (st.sel) {
        var a = st.sel.split('|'), r = map[a[0]];
        if (r) { var list = a[1] === 'none' ? r.noneList : r.list[idx[a[1]]] || []; det = X.card('Công việc của ' + esc(r.s.name) + (a[1] === 'none' ? ' – các dòng không ghi ngày' : ' – ngày ' + fdate(a[1])), '<div class="x-tw" style="max-height:340px"><table class="x-tbl"><thead><tr><th>TT</th><th>Công việc</th><th>Mã</th><th class="num">Số lượng</th><th class="num">Giờ chuẩn</th><th>Tình trạng</th></tr></thead><tbody>' + list.slice().sort(function (x, y) { return y.sh - x.sh; }).map(function (t, i) {
          return '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(t.name) + '</td><td class="nw">' + esc(t.code || '–') + '</td><td class="num">' + num(t.qty) + '</td><td class="num x-b">' + num(t.sh) + '</td><td>' + (t.lk ? X.chip('Đã chấm', 'green') : X.chip('Chưa chấm', 'gray')) + '</td></tr>'; }).join('') + '</tbody><tfoot><tr><td colspan="4">Cộng</td><td class="num">' + num(sum(list, function (t) { return t.sh; })) + '</td><td></td></tr></tfoot></table></div>', { np: true, tag: list.length + ' việc', id: 'lichDet', tail: '<button class="x-btn no-print" style="margin-left:8px" type="button" data-act="lichClose">Đóng</button>' }); }
      }
      // theo tuần
      var weeks = [], wk = null;
      D.forEach(function (x, i) { var w = dow(x); if (!wk || w === 1) { wk = { a: x, b: x, h: 0, wd: 0 }; weeks.push(wk); } wk.b = x; wk.h += colTot[i]; if (w >= 1 && w <= 5) wk.wd++; });
      var weekBars = X.hbars(weeks.map(function (w, i) { var c = rows.length * d.L.day * w.wd, r = c ? w.h / c : 0; return { name: 'Tuần ' + (i + 1) + ' (' + fdate(w.a).slice(0, 5) + '–' + fdate(w.b).slice(0, 5) + ')', sub: w.wd + ' ngày làm việc · sức chứa ' + num(c, 0) + ' giờ', v: r * 100, color: r >= 1.1 ? '#e02b2b' : r >= 0.5 ? '#1fa64a' : '#2b7de9', label: num(w.h, 0) + ' giờ · ' + pct(r) }; }), { max: Math.max(120, Math.max.apply(null, weeks.map(function (w) { var c = rows.length * d.L.day * w.wd; return c ? w.h / c * 100 : 0; }))), mark: 100 });
      // sắp đến hạn, quá hạn
      var t0 = d.today || new Date().toISOString().slice(0, 10), t7 = new Date(new Date(t0 + 'T00:00:00Z').getTime() + 7 * 864e5).toISOString().slice(0, 10);
      var due = d.tasks.filter(function (t) { return t.dl && !t.lk && !t.dn && t.dl <= t7; }).sort(function (a, b) { return a.dl.localeCompare(b.dl); });
      var dueHtml = !due.length ? '<div class="x-empty">Không có việc nào quá hạn hoặc đến hạn trong 7 ngày tới (tính các việc có ghi hạn hoàn thành và chưa chấm).</div>' : '<div class="x-list">' + due.slice(0, 14).map(function (t) {
        var late = t.dl < t0; return '<div class="x-item">' + X.chip(late ? 'Quá hạn ' + fdate(t.dl) : 'Hạn ' + fdate(t.dl), late ? 'red' : 'amber') + ' <b>' + esc(d.who[t.u].name) + '</b> · ' + esc(t.name) + ' <small class="x-muted">(' + num(t.sh) + ' giờ)</small></div>'; }).join('') + (due.length > 14 ? '<p class="x-muted x-small">… và ' + (due.length - 14) + ' việc khác.</p>' : '') + '</div>';
      return '<div class="x-grid c5">' + X.stat('Ngày làm việc trong kỳ', work, esc(p.name)) + X.stat('Ngày-người vượt 8 giờ', num(over8, 0), 'đã cho phép vượt 10%', over8 ? 'amber' : 'green') + X.stat('Ngày-người trên 12 giờ', num(over12, 0), 'cần xác nhận lại', over12 ? 'red' : 'green') +
        X.stat('Ngày cao điểm', colTot[peakI] > 0 ? fdate(D[peakI]).slice(0, 5) : '–', colTot[peakI] > 0 ? num(colTot[peakI], 0) + ' giờ = ' + pct(cap ? colTot[peakI] / cap : 0) + ' sức chứa' : '') + X.stat('Giờ không ghi ngày', num(noneH, 0), pct(totH ? noneH / totH : 0) + ' tổng giờ, không xếp được vào lịch', noneH ? 'amber' : 'green') + '</div>' +
        '<div class="x-bar"><span class="x-b">Sắp xếp:</span>' + X.seg('sort', st.sort, [['dv', 'Theo phòng/ban'], ['gio', 'Nhiều giờ nhất'], ['vuot', 'Nhiều ngày vượt nhất']]) + '<span class="x-muted x-small">' + esc(d.scopeName) + ' · ' + rows.length + ' cán bộ</span></div>' +
        X.card('Bản đồ nhiệt giờ chuẩn theo ngày', heat, { np: true, tag: 'chuẩn ' + d.L.day + ' giờ/ngày' }) + '<div style="height:16px"></div>' + (det ? det + '<div style="height:16px"></div>' : '') +
        '<div class="x-grid c2">' + X.card('Mức sử dụng sức chứa theo tuần', weekBars + '<p class="x-muted x-small" style="margin-top:10px">Sức chứa của tuần = số cán bộ × 8 giờ × số ngày làm việc. Vạch đậm là mức 100%.</p>') + X.card('Việc quá hạn và đến hạn trong 7 ngày tới', dueHtml, { tag: due.length + ' việc' }) + '</div>';
    }
  });
  X.ACT.lichCell = function (el) { X.P.lich.sel = X.P.lich.sel === el.dataset.k ? '' : el.dataset.k; X.refresh().then(function () { var b = document.getElementById('lichDet'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }); };
  X.ACT.lichClose = function () { X.P.lich.sel = ''; X.refresh(); };

  /* ================= 3. BÁO CÁO THÁNG TỰ SINH ================= */
  function groupTasks(list, merge) {
    var g = {}, order = [];
    list.forEach(function (t) {
      var k = merge ? plain(t.name).replace(/\d+([\/.\-]\d+)*/g, '#') : t.id + '|' + t.pid;
      var o = g[k]; if (!o) { o = g[k] = { name: t.name, n: 0, sh: 0, qty: 0, lk: 0, dn: 0, dl: '', wd: '', u: t.u, type: t.type, names: {} }; order.push(o); }
      o.n++; o.sh += t.sh; o.qty += t.qty || 0; if (t.lk) o.lk++; if (t.dn || t.lk) o.dn++; if (t.dl > o.dl) o.dl = t.dl; if (t.wd > o.wd) o.wd = t.wd; o.names[t.name] = 1;
    });
    return order.sort(function (a, b) { return b.sh - a.sh; });
  }
  function nextMonth(p) { var m = String(p.startDate).match(/^(\d{4})-(\d{2})/), y = Number(m[1]), mm = Number(m[2]) + 1; if (mm > 12) { mm = 1; y++; } return { y: y, m: mm, key: y + '-' + String(mm).padStart(2, '0') }; }
  X.page('baocao', {
    no: 3, cls: 't3', icon: 'doc', title: 'Báo cáo tháng tự sinh',
    desc: 'Từ số liệu KPI, tự dựng “Báo cáo nhiệm vụ công tác tháng và triển khai nhiệm vụ tháng sau” theo mẫu của cơ quan. Cán bộ chỉ rà, sửa, in hoặc tải về Word.',
    state: { who: '', merge: 'co', small: 'hien' },
    metric: function (d) { return d.staff.length + ' báo cáo có thể dựng'; },
    render: async function (st) {
      var d = await X.data('ky'), P0 = X.period(), nm = nextMonth(P0), mm = Number(String(P0.startDate).slice(5, 7)), yy = String(P0.startDate).slice(0, 4);
      var has = {}; d.tasks.forEach(function (t) { has[t.u] = (has[t.u] || 0) + 1; });
      var withTasks = d.staff.filter(function (s) { return has[s.id]; });
      if (st.who !== '*' && !d.who[st.who]) st.who = withTasks.length ? withTasks[0].id : (d.staff[0] || {}).id || '';
      var nextP = X.S.boot.periods.filter(function (p) { return p.type === 'thang' && String(p.startDate).slice(0, 7) === nm.key; })[0], nextTasks = [];
      if (nextP) { try { var keep = X.S.pid; X.S.pid = nextP.id; var d2; try { d2 = await X.data('ky'); } finally { X.S.pid = keep; } nextTasks = d2.tasks; } catch (e) { nextTasks = []; } }
      var all = st.who === '*', people = all ? withTasks : d.staff.filter(function (s) { return s.id === st.who; });
      var mine = d.tasks.filter(function (t) { return all || t.u === st.who; }), merge = st.merge === 'co';
      var units = X.S.boot.units, rootU = units.filter(function (u) { return !u.parentId; })[0], deptName = people.length && !all ? people[0].deptName : (X.S.unit ? (d.depts.filter(function (x) { return x.id === X.S.unit; })[0] || {}).name : '');
      var orgLines = String((rootU && rootU.name) || 'CƠ QUAN').replace(/^Cơ quan\s*/i, '').toUpperCase();
      var mgr = function (u) { var p = d.who[u], n = p && d.names[p.managerId]; return n ? 'Đ/c ' + X.shortName(n).split(' ').pop() : ''; };
      var who = function (u) { return 'Đ/c ' + X.shortName(d.who[u].name).split(' ').pop(); };
      var rowsOf = function (list, done) {
        var out = '', i = 0;
        (all ? people : [null]).forEach(function (s) {
          var g = groupTasks(s ? list.filter(function (t) { return t.u === s.id; }) : list, merge);
          if (st.small === 'an') g = g.filter(function (o) { return o.sh >= 1; });
          g.forEach(function (o) {
            var name = o.name + (o.n > 1 ? ' (' + o.n + ' lượt)' : '');
            var due = o.n > 1 ? 'Thực hiện thường xuyên' : (fdate(o.dl || o.wd) || '');
            var stt = !done ? (o.n > 1 ? 'Thực hiện thường xuyên' : '') : o.dn === o.n ? 'Đã hoàn thành' : o.dn > 0 ? 'Đã hoàn thành ' + o.dn + '/' + o.n : 'Đang thực hiện';
            out += '<tr><td style="text-align:center">' + (++i) + '</td><td>' + esc(name) + '</td><td style="text-align:center">' + esc(mgr(o.u)) + '</td><td style="text-align:center">' + esc(who(o.u)) + '</td><td style="text-align:center">' + esc(due) + '</td><td style="text-align:center">' + esc(stt) + '</td></tr>';
          });
        });
        return { html: out, n: i };
      };
      var part1 = rowsOf(mine, true);
      // Phần II: lấy việc đã kê của tháng sau nếu có; nếu chưa có thì gợi ý các việc thường xuyên của tháng này
      var mine2 = nextTasks.filter(function (t) { return all ? d.who[t.u] : t.u === st.who; }), part2, src2;
      if (mine2.length) { part2 = rowsOf(mine2, false); src2 = 'lấy từ các việc đã kê của tháng ' + nm.m + '/' + nm.y; }
      else {
        var rec = [], j = 0, re = new RegExp('tháng\\s*0?' + mm + '(\\s*/\\s*' + yy + ')?', 'gi');
        (all ? people : [d.who[st.who]]).forEach(function (s) {
          if (!s) return;
          groupTasks(mine.filter(function (t) { return t.u === s.id; }), true).filter(function (o) { return o.n > 1 || /tuần|tháng|thường xuyên|định kỳ|hằng|hàng/i.test(o.name); }).slice(0, 12).forEach(function (o) {
            rec.push('<tr><td style="text-align:center">' + (++j) + '</td><td>' + esc(o.name.replace(re, 'tháng ' + nm.m + '/' + nm.y)) + '</td><td style="text-align:center">' + esc(mgr(s.id)) + '</td><td style="text-align:center">' + esc(who(s.id)) + '</td><td style="text-align:center">' + (o.n > 1 ? 'Thực hiện thường xuyên' : 'Trong tháng') + '</td><td></td></tr>');
          });
          rec.push('<tr><td style="text-align:center">' + (++j) + '</td><td>Thực hiện các nhiệm vụ khác theo sự phân công của lãnh đạo</td><td style="text-align:center">' + esc(mgr(s.id)) + '</td><td style="text-align:center">' + esc(who(s.id)) + '</td><td style="text-align:center">Khi có yêu cầu</td><td></td></tr>');
        });
        part2 = { html: rec.join(''), n: j }; src2 = 'gợi ý từ các việc thường xuyên, định kỳ của tháng ' + mm + ' (tháng ' + nm.m + ' chưa có việc nào được kê)';
      }
      var H = sum(mine, function (t) { return t.sh; }), lk = mine.filter(function (t) { return t.lk; }).length, byType = X.by(mine, function (t) { return t.type; }), types = Object.keys(byType).sort(function (a, b) { return byType[b].length - byType[a].length; }).slice(0, 6);
      var Q = people.length * d.cur.quota;
      var summary = !mine.length ? 'Trong tháng chưa có công việc nào được kê khai trên phần mềm KPI.' : 'Trong tháng ' + mm + '/' + yy + ', ' + (all ? people.length + ' cán bộ' : 'đồng chí ' + esc(people[0].name)) + ' đã thực hiện <b>' + mine.length + ' công việc</b>, quy đổi <b>' + num(H) + ' giờ chuẩn</b> (bằng ' + pct(Q ? H / Q : 0) + ' định mức ' + num(Q) + ' giờ); ' + lk + '/' + mine.length + ' việc đã được người phụ trách đánh giá. Cơ cấu sản phẩm: ' + types.map(function (k) { return esc(k) + ' ' + byType[k].length + ' việc'; }).join('; ') + '.';
      var doc = '<div class="x-doc" id="bcDoc" contenteditable="true" spellcheck="false"><table class="hd"><tr><td style="width:40%">' + esc(orgLines).replace(/(TỈNH )/, '<br>$1') + (deptName ? '<br>' + esc(deptName.toUpperCase()) : '') + '<br>———</td><td>CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM<br>Độc lập - Tự do - Hạnh phúc<br>————————<br><i>Quảng Trị, ngày&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;tháng ' + mm + ' năm ' + yy + '</i></td></tr></table>' +
        '<h2>Báo cáo nhiệm vụ công tác tháng ' + mm + '/' + yy + ' và triển khai nhiệm vụ công tác tháng ' + nm.m + '/' + nm.y + '</h2><div class="sub">———</div><p class="sum">' + summary + '</p>' +
        '<table class="tb"><thead><tr><th style="width:5%">TT</th><th>Nhiệm vụ/công việc</th><th style="width:12%">Lãnh đạo phụ trách</th><th style="width:12%">Cán bộ tham mưu</th><th style="width:14%">Thời hạn hoàn thành</th><th style="width:14%">Trạng thái thực hiện</th></tr></thead><tbody>' +
        '<tr class="sec"><td colspan="6">I. BÁO CÁO NHIỆM VỤ CÔNG TÁC THÁNG ' + mm + '/' + yy + '</td></tr>' + (part1.html || '<tr><td colspan="6" style="text-align:center"><i>Chưa có công việc được kê khai</i></td></tr>') +
        '<tr class="sec"><td colspan="6">II. NHIỆM VỤ CÔNG TÁC THÁNG ' + nm.m + '/' + nm.y + '</td></tr>' + (part2.html || '<tr><td colspan="6" style="text-align:center"><i>Chưa có nội dung</i></td></tr>') + '</tbody></table>' +
        '<table class="sign"><tr><td style="width:60%"></td><td>Người báo cáo<br><br><br><br>' + (all ? '' : esc(people[0] ? people[0].name : '')) + '</td></tr></table></div>';
      var whoOpts = [['*', '— Cả phạm vi đang chọn (' + withTasks.length + ' cán bộ có việc) —']].concat(d.staff.map(function (s) { return [s.id, s.name + ' · ' + s.deptName + (has[s.id] ? ' (' + has[s.id] + ' việc)' : ' (chưa kê)')]; }));
      return '<div class="x-bar no-print">' + X.select('who', st.who, whoOpts, 'Báo cáo của') + '<label>Việc lặp lại' + X.seg('merge', st.merge, [['co', 'Gộp'], ['khong', 'Để riêng']]) + '</label><label>Việc dưới 1 giờ' + X.seg('small', st.small, [['hien', 'Hiện'], ['an', 'Ẩn']]) + '</label><span class="sp"></span>' +
        '<button class="x-btn" type="button" data-act="bcCopy">Sao chép</button><button class="x-btn" type="button" data-act="bcWord">Tải Word</button><button class="x-btn pri" type="button" data-act="bcPrint">In / Lưu PDF</button></div>' +
        '<div class="x-info no-print"><b>Bản nháp tự dựng, sửa được ngay trên trang:</b> bấm vào bất kỳ chỗ nào trong văn bản để sửa câu chữ, xoá hoặc thêm dòng trước khi in. Phần I có ' + part1.n + ' dòng từ ' + mine.length + ' việc đã kê; phần II ' + src2 + '. Nội dung sửa ở đây không ghi vào phần mềm KPI.</div>' + doc;
    }
  });
  X.ACT.bcPrint = function () { window.print(); };
  X.ACT.bcCopy = function () { var el = document.getElementById('bcDoc'), r = document.createRange(); r.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } s.removeAllRanges(); X.toast(ok ? 'Đã sao chép báo cáo. Dán vào Word hoặc thư điện tử.' : 'Trình duyệt không cho sao chép tự động. Hãy bôi đen và sao chép bằng tay.', !ok); };
  X.ACT.bcWord = function () {
    var el = document.getElementById('bcDoc').cloneNode(true); el.removeAttribute('contenteditable');
    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>@page{size:A4 landscape;margin:2cm 1.5cm 2cm 2cm}body{font-family:"Times New Roman";font-size:13pt}table{border-collapse:collapse;width:100%}.tb th,.tb td{border:1px solid #000;padding:4pt 5pt;vertical-align:top}.hd td,.sign td{border:0;text-align:center;font-weight:bold}h2{text-align:center;font-size:14pt}.sub{text-align:center}.sec td{font-weight:bold;background:#f2f2f2}.sum{text-align:justify}</style></head><body>' + el.innerHTML + '</body></html>';
    var p = X.period(); X.download('Bao cao nhiem vu ' + p.name.replace(/\//g, '-') + '.doc', 'application/msword', '﻿' + html);
  };
})(window.LD8);
