/* KPI LÃNH ĐẠO – chức năng 6 (Hiệu chỉnh định mức), 7 (Cân chỉnh mức chấm), 8 (Bản đồ năng lực). */
(function (X) {
  'use strict';
  var esc = X.esc, num = X.num, pct = X.pct, sum = X.sum, fdate = X.fdate, plain = X.plain;

  /* ================= 6. HIỆU CHỈNH ĐỊNH MỨC TỪ DỮ LIỆU THẬT ================= */
  var STOP = /^(và|của|các|cho|tại|về|việc|theo|trong|với|đến|từ|là|có|được|một|những|này|khi|để|do|ngày|tháng|năm|số|v\/v|vv|thực|hiện|công|tác)$/;
  /** Nhóm việc ngoài danh mục lặp lại nhiều lần: gom theo 4 từ đầu của tên việc (thiếu thì 3 từ đầu), là ứng viên để bổ sung mã sản phẩm. */
  function phrases(tasks) {
    var words = function (t) { return String(t.name).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(function (w) { return w && !/^\d+$/.test(w); }); };
    var grp = function (list, n) { var m = {}; list.forEach(function (t) { var w = words(t); if (w.length < n) return; var k = w.slice(0, n).join(' '), o = m[k] || (m[k] = { k: k, n: 0, h: 0, who: {}, ex: t.name, list: [] }); o.n++; o.h += t.sh; o.who[t.u] = 1; o.list.push(t); }); return Object.keys(m).map(function (k) { return m[k]; }); };
    var g4 = grp(tasks, 4).filter(function (o) { return o.n >= 3; }), used = {};
    g4.forEach(function (o) { o.list.forEach(function (t) { used[t.pid + '|' + t.id] = 1; }); });
    var g3 = grp(tasks.filter(function (t) { return !used[t.pid + '|' + t.id]; }), 3).filter(function (o) { return o.n >= 3; });
    return g4.concat(g3).sort(function (a, b) { return b.h - a.h || b.n - a.n; }).slice(0, 14);
  }
  X.page('dinhmuc', {
    no: 6, cls: 't6', icon: 'ruler', title: 'Hiệu chỉnh định mức từ dữ liệu thật',
    desc: 'So giờ thực tế với giờ chuẩn của từng mã sản phẩm, chỉ ra mã cần tăng, giảm định mức, mã không ai dùng và các nhóm việc ngoài danh mục nên bổ sung mã mới.',
    state: { range: 'nam' },
    metric: function (d) { var H = sum(d.tasks, function (t) { return t.sh; }), k = sum(d.tasks, function (t) { return !t.code || t.code === 'K01' ? t.sh : 0; }); return H ? pct(k / H) + ' giờ ngoài danh mục' : 'Xem danh mục'; },
    render: async function (st) {
      var d = await X.data(st.range), cat = await X.catalog(), C = {};
      d.tasks.forEach(function (t) {
        var k = t.code || '(chưa có mã)', o = C[k] || (C[k] = { k: k, n: 0, qty: 0, h: 0, who: {}, an: 0, aq: 0, ah: 0 });
        o.n++; o.qty += t.qty || 0; o.h += t.sh; o.who[t.u] = 1;
        if (t.hrs > 0 && t.qty > 0) { o.an++; o.aq += t.qty; o.ah += t.hrs; }
      });
      var H = sum(d.tasks, function (t) { return t.sh; }), off = d.tasks.filter(function (t) { return !t.code || t.code === 'K01'; }), offH = sum(off, function (t) { return t.sh; });
      var rows = Object.keys(C).map(function (k) { var o = C[k], c = cat.map[k] || {}; o.c = c; o.std = c.hours || 0; o.act = o.aq > 0 ? o.ah / o.aq : null; o.r = o.act != null && o.std > 0 ? o.act / o.std : null; o.rate = c.hours > 0 ? c.point / c.hours : null;
        o.adv = o.r == null || o.an < 5 ? ['Chưa đủ dữ liệu giờ thực tế', 'gray'] : o.r > 1.3 ? ['Xem tăng định mức', 'red'] : o.r < 0.7 ? ['Xem giảm định mức', 'amber'] : ['Phù hợp', 'green']; return o; }).sort(function (a, b) { return b.h - a.h; });
      var used = rows.filter(function (o) { return cat.map[o.k]; }).length, active = cat.items.filter(function (c) { return c.active !== false; }), unused = active.filter(function (c) { return !C[c.id]; }), withAct = rows.filter(function (o) { return o.an >= 5; }), adj = rows.filter(function (o) { return o.adv[1] === 'red' || o.adv[1] === 'amber'; });
      var top = X.hbars(rows.slice(0, 12).map(function (o) { return { name: o.k + (o.c.name ? ' – ' + String(o.c.name).split('\n')[0] : ''), sub: num(o.n, 0) + ' lượt kê · ' + Object.keys(o.who).length + ' người · ' + pct(H ? o.h / H : 0, 1) + ' tổng giờ', v: o.h, label: num(o.h, 0) + ' giờ', color: o.k === 'K01' || !cat.map[o.k] ? '#94a3b8' : '#8b5cf6' }; }));
      var tbl = '<div class="x-tw"><table class="x-tbl"><thead><tr><th>Mã</th><th>Tên sản phẩm</th><th class="num">Lượt kê</th><th class="num">Người dùng</th><th class="num">Tổng số lượng</th><th class="num">Tổng giờ chuẩn</th><th class="num">Giờ chuẩn/đơn vị</th><th class="num">Giờ thực tế/đơn vị</th><th class="num">Thực tế/chuẩn</th><th class="num">Điểm/giờ</th><th>Nhận định</th></tr></thead><tbody>' + rows.map(function (o) {
        return '<tr><td class="nw x-b">' + esc(o.k) + '</td><td>' + esc(String(o.c.name || (o.k === '(chưa có mã)' ? 'Việc chấm theo tiêu chí A–E, chưa gắn mã' : '')).split('\n')[0]) + (o.c.unit ? ' <small>(' + esc(o.c.unit) + ')</small>' : '') + '</td><td class="num">' + num(o.n, 0) + '</td><td class="num">' + Object.keys(o.who).length + '</td><td class="num">' + num(o.qty) + '</td><td class="num x-b">' + num(o.h) + '</td><td class="num">' + (o.std ? num(o.std, 2) : '–') + '</td><td class="num">' + (o.act != null ? num(o.act, 2) + ' <small>(' + o.an + ' mẫu)</small>' : '–') + '</td><td class="num ' + (o.r != null && o.an >= 5 && (o.r > 1.3 || o.r < 0.7) ? 'hot' : '') + '">' + (o.r != null ? pct(o.r) : '–') + '</td><td class="num">' + (o.rate != null ? num(o.rate, 3) : '–') + '</td><td>' + X.chip(o.adv[0], o.adv[1]) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      var ph = phrases(off), phTbl = !ph.length ? '<div class="x-empty">Chưa thấy nhóm việc ngoài danh mục nào lặp lại từ 3 lần trở lên.</div>' : '<div class="x-tw" style="max-height:460px"><table class="x-tbl"><thead><tr><th>Nhóm việc (theo các từ đầu của tên việc)</th><th class="num">Số lần</th><th class="num">Người làm</th><th class="num">Tổng giờ</th><th class="num">Giờ bình quân/lần</th><th>Ví dụ</th></tr></thead><tbody>' + ph.map(function (o) {
        return '<tr><td class="x-b">“' + esc(o.k) + '”</td><td class="num">' + o.n + '</td><td class="num">' + Object.keys(o.who).length + '</td><td class="num x-b">' + num(o.h) + '</td><td class="num">' + num(o.h / o.n, 2) + '</td><td><small>' + esc(o.ex.slice(0, 110)) + '</small></td></tr>'; }).join('') + '</tbody></table></div>';
      var unusedHtml = !unused.length ? '<div class="x-empty">Mọi mã trong danh mục đều đã được dùng.</div>' : '<p class="x-muted x-small" style="margin-bottom:10px">Các mã chưa có lượt kê nào trong phạm vi đang xem. Có thể do chưa phát sinh việc, do tên mã khó hiểu, hoặc trùng với mã khác.</p><div style="display:flex;flex-wrap:wrap;gap:6px">' + unused.map(function (c) { return '<span class="x-chip k-gray" title="' + esc(String(c.name).split('\n')[0]) + '">' + esc(c.id) + ' · ' + esc(String(c.name).split('\n')[0].slice(0, 38)) + '</span>'; }).join('') + '</div>';
      return '<div class="x-bar">' + X.seg('range', st.range, [['ky', 'Kỳ đang chọn'], ['nam', 'Cả năm']]) + '<span class="x-muted x-small">' + esc(d.scopeName) + ' · ' + num(d.tasks.length, 0) + ' việc</span></div>' +
        '<div class="x-grid c4">' + X.stat('Mã đang được dùng', used + '/' + active.length, unused.length + ' mã chưa ai dùng') + X.stat('Giờ ngoài danh mục', pct(H ? offH / H : 0), num(offH, 0) + ' giờ ở mã K01 và việc chưa có mã', H && offH / H > 0.3 ? 'red' : H && offH / H > 0.15 ? 'amber' : 'green') + X.stat('Mã có đủ giờ thực tế', withAct.length, 'từ 5 mẫu trở lên để so sánh', withAct.length ? '' : 'amber') + X.stat('Mã nên xem lại định mức', adj.length, 'thực tế lệch trên 30% so với chuẩn', adj.length ? 'red' : 'green') + '</div>' +
        (withAct.length ? '' : '<div class="x-note"><b>Chưa so được giờ thực tế với giờ chuẩn.</b> Trong phạm vi này hầu như chưa có dòng nào ghi “thời gian thực hiện thực tế”, nên cột “Thực tế/chuẩn” còn trống. Khi cán bộ ghi giờ thực tế trên phiếu, trang này sẽ tự chỉ ra mã cần tăng, giảm định mức. Các phân tích còn lại (mã dùng nhiều, mã không dùng, việc ngoài danh mục) vẫn dùng được ngay.</div>') +
        '<div class="x-grid c2">' + X.card('12 mã chiếm nhiều giờ nhất', top) + X.card('Việc ngoài danh mục lặp lại – ứng viên mã mới', phTbl, { np: true, tag: num(off.length, 0) + ' việc ngoài danh mục' }) + '</div>' +
        X.card('Toàn bộ mã sản phẩm đã dùng', tbl, { np: true, tag: rows.length + ' mã' }) + '<div style="height:16px"></div>' + X.card('Mã chưa được dùng', unusedHtml, { tag: unused.length + ' mã' }) +
        '<div class="x-info" style="margin-top:16px"><b>Cách đọc:</b> “Thực tế/chuẩn” trên 130% nghĩa là cán bộ thường mất nhiều thời gian hơn định mức, nên xem tăng; dưới 70% thì xem giảm. “Điểm/giờ” cho biết mỗi giờ chuẩn của mã được bao nhiêu điểm; mã lệch xa mức phổ biến 0,25 là chỗ danh mục chưa nhất quán. Nhóm việc ngoài danh mục lặp lại nhiều là căn cứ để Tổ giúp việc bổ sung mã mới.</div>';
    }
  });

  /* ================= 7. CÂN CHỈNH MỨC CHẤM GIỮA CÁC LÃNH ĐẠO ================= */
  function scoreAgg(list) {
    var o = { n: list.length, lk: 0, g: 0, sc: 0, full: 0, mid: 0, low: 0 };
    list.forEach(function (t) { if (!t.lk || t.sc == null || !(t.g > 0)) return; o.lk++; o.g += t.g; o.sc += t.sc; var r = t.sc / t.g; if (r >= 1 - 1e-6) o.full++; else if (r >= 0.8 - 1e-6) o.mid++; else o.low++; });
    o.r = o.g > 0 ? o.sc / o.g : null; o.cut = o.lk ? (o.mid + o.low) / o.lk : 0; o.done = o.n ? o.lk / o.n : 0;
    return o;
  }
  function verdict(o, all) {
    if (o.lk < 10 || o.done < 0.3) return ['Chưa đủ dữ liệu', 'gray'];
    if (o.cut === 0 && o.lk >= 20) return ['Chấm tối đa đồng loạt', 'amber'];
    if (o.r < all.r - 0.03) return ['Chặt hơn mặt bằng', 'purple'];
    if (o.r > all.r + 0.03) return ['Rộng hơn mặt bằng', 'amber'];
    return ['Tương đồng', 'green'];
  }
  X.page('canchinh', {
    no: 7, cls: 't7', icon: 'scale', title: 'Cân chỉnh mức chấm giữa các lãnh đạo',
    desc: 'So mức chấm của từng người phụ trách: ai chấm rộng, ai chấm chặt, ai còn tồn nhiều việc chưa chấm, để việc xếp loại công bằng giữa các phòng, ban.',
    state: { range: 'nam' },
    metric: function (d) { var a = scoreAgg(d.tasks); return a.n ? num(a.n - a.lk, 0) + ' việc chưa chấm' : 'Xem mức chấm'; },
    render: async function (st) {
      var d = await X.data(st.range), all = scoreAgg(d.tasks);
      var byMgr = X.by(d.tasks, function (t) { return d.who[t.u].managerId || ''; }), staffOf = X.by(d.staff, function (s) { return s.managerId || ''; });
      var M = Object.keys(staffOf).map(function (id) { var o = scoreAgg(byMgr[id] || []); o.id = id; o.name = d.names[id] || (id ? 'Người phụ trách ' + id : 'Chưa khai người phụ trách'); o.staff = staffOf[id].length; o.v = verdict(o, all); return o; }).sort(function (a, b) { return (b.r == null ? -1 : b.r) - (a.r == null ? -1 : a.r); });
      var Dp = d.depts.filter(function (x) { return !X.S.unit || x.id === X.S.unit; }).map(function (x) { var o = scoreAgg(d.tasks.filter(function (t) { return d.who[t.u].dept === x.id; })); o.name = x.name; o.staff = d.staff.filter(function (s) { return s.dept === x.id; }).length; o.v = verdict(o, all); return o; });
      var dist = function (o) { return o.lk ? X.stack([{ v: o.full, color: '#22a652', title: 'Đạt đủ 100%: ' + o.full + ' việc' }, { v: o.mid, color: '#f5a524', title: 'Bị trừ nhẹ (hệ số từ 0,8 đến dưới 1): ' + o.mid + ' việc' }, { v: o.low, color: '#e5383b', title: 'Bị trừ nhiều (hệ số dưới 0,8): ' + o.low + ' việc' }], o.lk) : '<span class="x-muted x-small">chưa chấm</span>'; };
      var row = function (o) { return '<tr><td><b>' + esc(o.name) + '</b></td><td class="num">' + o.staff + '</td><td class="num">' + num(o.n, 0) + '</td><td class="num">' + num(o.lk, 0) + '</td><td class="num ' + (o.done < 0.5 && o.n ? 'hot' : '') + '">' + (o.n ? pct(o.done) : '–') + '</td><td class="num x-b">' + (o.r != null ? num(o.r, 3) : '–') + '</td><td class="num">' + (o.lk ? pct(o.cut, 1) : '–') + '</td><td style="min-width:150px">' + dist(o) + '</td><td>' + X.chip(o.v[0], o.v[1]) + '</td></tr>'; };
      var head = function (first) { return '<thead><tr><th>' + first + '</th><th class="num">Cán bộ</th><th class="num">Số việc</th><th class="num">Đã chấm</th><th class="num">Tỷ lệ chấm</th><th class="num">Hệ số bình quân</th><th class="num">Việc bị trừ</th><th>Phân bố kết quả</th><th>Nhận định</th></tr></thead>'; };
      var scored = M.filter(function (o) { return o.r != null; });
      var bars = !scored.length ? '<div class="x-empty">Chưa có việc nào được chấm trong phạm vi này.</div>' : X.hbars(scored.map(function (o) { return { name: o.name, sub: o.staff + ' cán bộ · ' + num(o.lk, 0) + ' việc đã chấm', v: o.r, label: num(o.r, 3), color: o.v[1] === 'green' ? '#22a652' : o.v[1] === 'purple' ? '#7c3aed' : o.v[1] === 'amber' ? '#e69a00' : '#94a3b8' }; }), { max: 1, mark: all.r }) + '<p class="x-muted x-small" style="margin-top:10px">Vạch đậm là hệ số bình quân chung ' + (all.r != null ? num(all.r, 3) : '–') + '. Hệ số 1,000 nghĩa là mọi việc đều được chấm đủ điểm.</p>';
      var backlog = M.filter(function (o) { return o.n - o.lk > 0; }).sort(function (a, b) { return (b.n - b.lk) - (a.n - a.lk); });
      var backHtml = !backlog.length ? '<div class="x-empty">Không còn việc nào chờ chấm.</div>' : X.hbars(backlog.map(function (o) { return { name: o.name, sub: 'đã chấm ' + pct(o.done) + ' của ' + num(o.n, 0) + ' việc', v: o.n - o.lk, label: num(o.n - o.lk, 0) + ' việc', color: '#ec4899' }; }));
      var per = d.staff.map(function (s) { var o = scoreAgg(d.tasks.filter(function (t) { return t.u === s.id; })); o.s = s; return o; }).filter(function (o) { return o.lk >= 5; }).sort(function (a, b) { return a.r - b.r; }).slice(0, 12);
      var perTbl = !per.length ? '<div class="x-empty">Chưa có cán bộ nào có từ 5 việc đã chấm.</div>' : '<div class="x-tw" style="max-height:400px"><table class="x-tbl"><thead><tr><th>Cán bộ</th><th>Người phụ trách chấm</th><th class="num">Việc đã chấm</th><th class="num">Hệ số bình quân</th><th class="num">Việc bị trừ</th></tr></thead><tbody>' + per.map(function (o) { return '<tr><td><b>' + esc(o.s.name) + '</b><br><small>' + esc(o.s.deptName) + '</small></td><td>' + esc(d.names[o.s.managerId] || '–') + '</td><td class="num">' + o.lk + '</td><td class="num x-b">' + num(o.r, 3) + '</td><td class="num">' + pct(o.cut, 1) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      return '<div class="x-bar">' + X.seg('range', st.range, [['ky', 'Kỳ đang chọn'], ['nam', 'Cả năm']]) + '<span class="x-muted x-small">' + esc(d.scopeName) + '</span></div>' +
        '<div class="x-grid c4">' + X.stat('Việc đã được chấm', pct(all.done), num(all.lk, 0) + '/' + num(all.n, 0) + ' việc', all.done >= 0.8 ? 'green' : all.done >= 0.5 ? 'amber' : 'red') + X.stat('Hệ số bình quân chung', all.r != null ? num(all.r, 3) : '–', 'điểm thực đạt / điểm chuẩn') + X.stat('Việc bị trừ điểm', all.lk ? pct(all.cut, 1) : '–', num(all.mid + all.low, 0) + ' việc có hệ số dưới 1') + X.stat('Người phụ trách chấm', M.length, M.filter(function (o) { return o.v[1] === 'amber' || o.v[1] === 'purple'; }).length + ' người lệch mặt bằng') + '</div>' +
        '<div class="x-grid c2">' + X.card('Hệ số bình quân theo người phụ trách', bars) + X.card('Việc còn chờ chấm theo người phụ trách', backHtml, { tag: num(all.n - all.lk, 0) + ' việc' }) + '</div>' +
        X.card('Mức chấm của từng người phụ trách', '<div class="x-tw"><table class="x-tbl">' + head('Người phụ trách chấm') + '<tbody>' + M.map(row).join('') + '</tbody><tfoot><tr><td>Chung</td><td class="num">' + d.staff.length + '</td><td class="num">' + num(all.n, 0) + '</td><td class="num">' + num(all.lk, 0) + '</td><td class="num">' + pct(all.done) + '</td><td class="num">' + (all.r != null ? num(all.r, 3) : '–') + '</td><td class="num">' + (all.lk ? pct(all.cut, 1) : '–') + '</td><td>' + dist(all) + '</td><td></td></tr></tfoot></table></div>' + X.legend([{ name: 'Đạt đủ 100%', color: '#22a652' }, { name: 'Trừ nhẹ (0,8 đến dưới 1)', color: '#f5a524' }, { name: 'Trừ nhiều (dưới 0,8)', color: '#e5383b' }]).replace('class="x-leg"', 'class="x-leg" style="padding:0 14px 12px"'), { np: true, tag: M.length + ' người' }) + '<div style="height:16px"></div>' +
        '<div class="x-grid c2">' + X.card('Mức chấm theo phòng/ban', '<div class="x-tw"><table class="x-tbl">' + head('Phòng/Ban') + '<tbody>' + Dp.map(row).join('') + '</tbody></table></div>', { np: true }) + X.card('Cán bộ có hệ số bình quân thấp nhất', perTbl, { np: true, tag: 'từ 5 việc đã chấm' }) + '</div>' +
        '<div class="x-info"><b>Cách đọc:</b> hệ số của một việc = điểm thực đạt / điểm chuẩn, tức tích ba hệ số hoàn thành, chất lượng, tiến độ. “Chấm tối đa đồng loạt” là người phụ trách chưa trừ điểm việc nào trong ít nhất 20 việc; “Chặt/Rộng hơn mặt bằng” là lệch quá 0,03 so với bình quân chung. Số liệu dùng để các lãnh đạo thống nhất cách chấm trong họp giao ban, không dùng để xếp hạng người chấm; mức chấm khác nhau có thể đúng vì chất lượng công việc thực tế khác nhau.</div>';
    }
  });

  /* ================= 8. BẢN ĐỒ NĂNG LỰC ================= */
  X.page('nangluc', {
    no: 8, cls: 't8', icon: 'people', title: 'Bản đồ năng lực',
    desc: 'Ma trận ai đã làm loại sản phẩm nào, bao nhiêu giờ. Tìm người phù hợp để giao việc, thấy loại việc chỉ một người làm được và nhu cầu bồi dưỡng của từng phòng, ban.',
    state: { range: 'nam', type: '' },
    metric: function (d) { var t = {}; d.tasks.forEach(function (x) { t[x.type] = 1; }); return Object.keys(t).length + ' loại sản phẩm'; },
    render: async function (st) {
      var d = await X.data(st.range), TH = {}, cell = {}, tot = {};
      d.tasks.forEach(function (t) { TH[t.type] = (TH[t.type] || 0) + t.sh; var k = t.u + '|' + t.type, c = cell[k] || (cell[k] = { h: 0, n: 0, g: 0, sc: 0 }); c.h += t.sh; c.n++; if (t.lk && t.sc != null) { c.g += t.g; c.sc += t.sc; } tot[t.u] = (tot[t.u] || 0) + t.sh; });
      var types = Object.keys(TH).sort(function (a, b) { return TH[b] - TH[a]; }), show = types.slice(0, 16), MIN = d.periods.length > 1 ? 12 : 4;
      if (!types.length) return '<div class="x-bar">' + X.seg('range', st.range, [['ky', 'Kỳ đang chọn'], ['nam', 'Cả năm']]) + '</div><div class="x-card"><div class="x-empty">Chưa có công việc nào trong phạm vi này.</div></div>';
      if (types.indexOf(st.type) < 0) st.type = types[0];
      var col = {}; types.forEach(function (ty) { var hs = d.staff.map(function (s) { return (cell[s.id + '|' + ty] || { h: 0 }).h; }), mx = Math.max.apply(null, hs.concat([0])), who = hs.filter(function (h) { return h >= MIN; }).length, topI = hs.indexOf(mx); col[ty] = { max: mx, who: who, top: d.staff[topI], share: TH[ty] ? mx / TH[ty] : 0, dep: TH[ty] >= 20 && mx / TH[ty] >= 0.6 }; });
      var info = d.staff.map(function (s) { var mine = types.map(function (ty) { return [ty, (cell[s.id + '|' + ty] || { h: 0 }).h]; }).filter(function (x) { return x[1] > 0; }).sort(function (a, b) { return b[1] - a[1]; }); return { s: s, tot: tot[s.id] || 0, kinds: mine.filter(function (x) { return x[1] >= MIN; }).length, strong: mine.slice(0, 2).map(function (x) { return x[0]; }) }; });
      var lv = function (h, mx) { if (!(h > 0)) return 'h0'; var r = mx ? h / mx : 0; return r >= 0.66 ? 'h3' : r >= 0.33 ? 'h2' : 'h1'; };
      var head = '<tr><th class="nm">Cán bộ</th>' + show.map(function (ty) { return '<th class="rot" title="' + esc(ty) + ': ' + num(TH[ty], 0) + ' giờ"><div>' + esc(ty.length > 20 ? ty.slice(0, 19) + '…' : ty) + '</div></th>'; }).join('') + '<th>Tổng<small>giờ</small></th><th>Số loại<small>làm được</small></th></tr>', body = '', last = null;
      info.forEach(function (x) {
        if (x.s.dept !== last) { last = x.s.dept; body += '<tr><td class="grp" colspan="' + (show.length + 3) + '">' + esc(x.s.deptName) + '</td></tr>'; }
        body += '<tr><td class="nm" title="' + esc(x.s.name) + '"><b>' + esc(x.s.name) + '</b><small>' + esc(x.strong.length ? 'Thế mạnh: ' + x.strong.join(', ') : 'chưa có dữ liệu') + '</small></td>' + show.map(function (ty) { var c = cell[x.s.id + '|' + ty]; return '<td class="cl ' + lv(c ? c.h : 0, col[ty].max) + '"' + (c ? ' title="' + esc(x.s.name) + ' – ' + esc(ty) + ': ' + num(c.h) + ' giờ, ' + c.n + ' việc' + (c.g > 0 ? ', hệ số đạt ' + num(c.sc / c.g, 2) : '') + '"' : '') + '>' + (c ? num(c.h, 0) : '') + '</td>'; }).join('') + '<td class="sm">' + num(x.tot, 0) + '</td><td class="sm">' + x.kinds + '</td></tr>';
      });
      var footR = '<tr><td class="nm"><b>Số người làm được</b><small>từ ' + MIN + ' giờ trở lên</small></td>' + show.map(function (ty) { return '<td class="cl ' + (col[ty].dep || col[ty].who <= 1 ? 'h6' : col[ty].who <= 2 ? 'h4' : 'h2') + '" title="' + esc(ty) + ': ' + col[ty].who + ' người; người làm nhiều nhất chiếm ' + pct(col[ty].share) + ' giờ">' + col[ty].who + '</td>'; }).join('') + '<td class="sm"></td><td class="sm"></td></tr>';
      var matrix = '<div class="x-heat x-mx"><table><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + footR + '</tfoot></table></div><div class="x-leg" style="padding:0 14px 12px"><span><i style="--c:#d9e8fd"></i>ít kinh nghiệm</span><span><i style="--c:#bfe8cb"></i>có kinh nghiệm</span><span><i style="--c:#6fcf8d"></i>thành thạo nhất nhóm</span><span>Số trong ô là giờ chuẩn đã thực hiện. Hàng cuối đỏ: chỉ một người làm được hoặc một người gánh từ 60% giờ.</span>' + (types.length > show.length ? '<span>Đang hiện 16/' + types.length + ' loại nhiều giờ nhất.</span>' : '') + '</div>';
      // tìm người cho việc
      var ty = st.type, curQ = d.cur.quota, curH = {}; d.tasks.forEach(function (t) { if (t.pid === X.S.pid) curH[t.u] = (curH[t.u] || 0) + t.sh; });
      var cand = d.staff.map(function (s) { var c = cell[s.id + '|' + ty]; return { s: s, c: c || { h: 0, n: 0, g: 0, sc: 0 }, load: (curH[s.id] || 0) / curQ }; }).filter(function (x) { return x.c.h > 0; }).sort(function (a, b) { return b.c.h - a.c.h; });
      var free = cand.filter(function (x) { return x.load < d.L.over; }).slice(0, 3).map(function (x) { return x.s.id; });
      var candTbl = !cand.length ? '<div class="x-empty">Chưa ai làm loại sản phẩm này trong phạm vi đang xem.</div>' : '<div class="x-tw" style="max-height:420px"><table class="x-tbl"><thead><tr><th>TT</th><th>Cán bộ</th><th class="num">Kinh nghiệm (giờ)</th><th class="num">Số việc</th><th class="num">Hệ số đạt</th><th class="num">Tải ' + esc(d.cur.short) + '</th><th>Gợi ý</th></tr></thead><tbody>' + cand.slice(0, 15).map(function (x, i) {
        var stl = X.loadClass(x.load * curQ, curQ, d.L);
        return '<tr><td class="c">' + (i + 1) + '</td><td class="nw"><b>' + esc(x.s.name) + '</b><br><small>' + esc(x.s.deptName.length > 30 ? x.s.deptName.slice(0, 29) + '…' : x.s.deptName) + '</small></td><td class="num x-b">' + num(x.c.h) + '</td><td class="num">' + x.c.n + '</td><td class="num">' + (x.c.g > 0 ? num(x.c.sc / x.c.g, 2) : '–') + '</td><td class="num">' + X.chip(pct(x.load) + ' · ' + X.ST[stl][0], X.ST[stl][1]) + '</td><td>' + (free.indexOf(x.s.id) >= 0 ? X.chip('Nên giao', 'green') : x.load >= d.L.over ? X.chip('Đang quá tải', 'red') : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
      var risks = types.filter(function (t2) { return col[t2].dep || (col[t2].who <= 1 && TH[t2] >= 10); }), riskHtml = !risks.length ? '<div class="x-empty">Chưa thấy loại sản phẩm nào phụ thuộc vào một người.</div>' : '<div class="x-list">' + risks.slice(0, 10).map(function (t2) { var c = col[t2]; return '<div class="x-item">' + X.chip(pct(c.share) + ' do một người', 'red') + ' <b>' + esc(t2) + '</b> · ' + num(TH[t2], 0) + ' giờ · người làm chính: <b>' + esc(c.top ? c.top.name : '–') + '</b> · ' + c.who + ' người làm được. <span class="x-muted">Nên phân công người thứ hai cùng làm để có người thay.</span></div>'; }).join('') + '</div>';
      var core = show.slice(0, 8), train = d.depts.filter(function (x) { return !X.S.unit || x.id === X.S.unit; }).map(function (x) { var st2 = d.staff.filter(function (s) { return s.dept === x.id; }), gaps = core.filter(function (t2) { var has = d.tasks.some(function (t) { return t.type === t2 && d.who[t.u].dept === x.id; }); return has && st2.filter(function (s) { return (cell[s.id + '|' + t2] || { h: 0 }).h >= MIN; }).length <= 1; }); return { x: x, n: st2.length, gaps: gaps }; }).filter(function (o) { return o.gaps.length; });
      var trainHtml = !train.length ? '<div class="x-empty">Mỗi phòng/ban đều có từ hai người làm được các loại sản phẩm chính của mình.</div>' : '<div class="x-list">' + train.map(function (o) { return '<div class="x-item"><b>' + esc(o.x.name) + '</b> (' + o.n + ' cán bộ): chỉ có tối đa một người thành thạo ' + o.gaps.map(function (g) { return X.chip(g, 'amber'); }).join(' ') + '</div>'; }).join('') + '</div>';
      var multi = info.filter(function (x) { return x.kinds >= 5; }).length;
      return '<div class="x-bar">' + X.seg('range', st.range, [['ky', 'Kỳ đang chọn'], ['nam', 'Cả năm']]) + '<span class="x-muted x-small">' + esc(d.scopeName) + '</span></div>' +
        '<div class="x-grid c4">' + X.stat('Loại sản phẩm đã làm', types.length, num(d.tasks.length, 0) + ' việc') + X.stat('Cán bộ đa năng', multi, 'làm được từ 5 loại sản phẩm', multi ? 'green' : '') + X.stat('Loại việc phụ thuộc một người', risks.length, 'cần có người dự phòng', risks.length ? 'red' : 'green') + X.stat('Phòng/ban cần bồi dưỡng', train.length, 'thiếu người thứ hai cho việc chính', train.length ? 'amber' : 'green') + '</div>' +
        X.card('Ma trận cán bộ × loại sản phẩm (giờ chuẩn)', matrix, { np: true, tag: d.staff.length + ' cán bộ × ' + show.length + ' loại' }) + '<div style="height:16px"></div>' +
        '<div class="x-grid c2">' + X.card('Tìm người cho việc', '<div class="x-bar" style="padding:12px 14px 0;margin:0">' + X.select('type', st.type, types.map(function (t2) { return [t2, t2 + ' (' + num(TH[t2], 0) + ' giờ)']; }), 'Loại sản phẩm cần giao') + '</div><div style="height:12px"></div>' + candTbl + '<p class="x-muted x-small" style="padding:8px 14px 12px">Xếp theo kinh nghiệm; “Nên giao” là ba người nhiều kinh nghiệm nhất mà tải tháng đang chọn chưa tới ngưỡng quá tải 110%.</p>', { np: true, tag: cand.length + ' người đã làm' }) +
        '<div style="display:grid;gap:16px;align-content:start">' + X.card('Rủi ro phụ thuộc một người', riskHtml, { tag: risks.length + ' loại' }) + X.card('Nhu cầu bồi dưỡng theo phòng/ban', trainHtml, { tag: train.length + ' đơn vị' }) + '</div></div>' +
        '<div class="x-info"><b>Cách đọc:</b> năng lực ở đây suy ra từ việc đã làm (giờ chuẩn theo loại sản phẩm), không phải tự đánh giá. Nên xem theo cả năm để đủ dữ liệu. “Làm được” tính từ ' + MIN + ' giờ trở lên cho một loại sản phẩm. Kết quả là gợi ý để phân công và lập kế hoạch bồi dưỡng, người phụ trách vẫn quyết định cuối cùng.</div>';
    }
  });

  X.start();
})(window.LD8);
