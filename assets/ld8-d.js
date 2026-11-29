/* KPI LÃNH ĐẠO – chức năng 9 (Độ tin cậy điểm chấm), 10 (Chỉ số đối trọng và kiểm tra minh chứng), 11 (Biểu đồ kiểm soát), 12 (Cảnh báo làm quá giờ). */
(function (X) {
  'use strict';
  var esc = X.esc, num = X.num, pct = X.pct, sum = X.sum, fdate = X.fdate;
  /** Bộ sinh số ngẫu nhiên có hạt giống: cùng hạt giống thì rút ra cùng một mẫu, để người khác kiểm lại được. */
  function rng(seed) { var s = 0; String(seed).split('').forEach(function (c) { s = (s * 31 + c.charCodeAt(0)) >>> 0; }); s = s || 7; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function sample(list, n, rnd) { var a = list.slice(), out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; }
  function coef(t) { return t.lk && t.sc != null && t.g > 0 ? t.sc / t.g : null; }
  function onTime(t, today) { if (!t.dl) return null; if (t.dn) return t.dn <= t.dl ? 1 : 0; if (t.lk) return 1; return t.dl < today ? 0 : null; }

  /* ================= 9. ĐỘ TIN CẬY ĐIỂM CHẤM ================= */
  X.page('tincay', {
    no: 9, cls: 't9', icon: 'shield', title: 'Độ tin cậy điểm chấm',
    desc: 'Đo xem điểm chấm phụ thuộc bao nhiêu vào người chấm: cùng một loại sản phẩm, các lãnh đạo chấm lệch nhau thế nào. Kèm phiếu rút mẫu để cấp trên trực tiếp chấm đối soát.',
    state: { range: 'nam', n: '5', seed: '1' },
    metric: function (d) { var m = {}; d.tasks.forEach(function (t) { if (coef(t) != null) m[d.who[t.u].managerId] = 1; }); return Object.keys(m).length + ' người chấm'; },
    render: async function (st) {
      var d = await X.data(st.range), cat = await X.catalog();
      var S = d.tasks.map(function (t) { return { t: t, c: coef(t), m: d.who[t.u].managerId || '' }; }).filter(function (x) { return x.c != null; });
      if (S.length < 10) return '<div class="x-bar">' + X.seg('range', st.range, [['ky', 'Kỳ đang chọn'], ['nam', 'Cả năm']]) + '</div><div class="x-card"><div class="x-empty">Phạm vi này mới có ' + S.length + ' việc được chấm, chưa đủ để phân tích. Hãy chọn “Cả năm” hoặc chờ thêm kết quả chấm.</div></div>';
      var mean = sum(S, function (x) { return x.c; }) / S.length, ssT = sum(S, function (x) { return (x.c - mean) * (x.c - mean); });
      var eta = function (key) { var g = X.by(S, key), ssB = 0; Object.keys(g).forEach(function (k) { var a = g[k], mu = sum(a, function (x) { return x.c; }) / a.length; ssB += a.length * (mu - mean) * (mu - mean); }); return ssT > 0 ? ssB / ssT : 0; };
      var eM = eta(function (x) { return x.m; }), eC = eta(function (x) { return x.t.code || '–'; }), eU = eta(function (x) { return x.t.u; });
      // cùng mã sản phẩm, các người chấm khác nhau
      var byCode = X.by(S.filter(function (x) { return x.t.code; }), function (x) { return x.t.code; }), rows = [];
      Object.keys(byCode).forEach(function (code) {
        var g = X.by(byCode[code], function (x) { return x.m; }), ms = Object.keys(g).filter(function (m) { return g[m].length >= 5; }).map(function (m) { return { m: m, n: g[m].length, r: sum(g[m], function (x) { return x.c; }) / g[m].length, cut: g[m].filter(function (x) { return x.c < 1 - 1e-6; }).length / g[m].length }; });
        if (ms.length < 2) return;
        ms.sort(function (a, b) { return a.r - b.r; });
        rows.push({ code: code, name: String((cat.map[code] || {}).name || '').split('\n')[0], n: byCode[code].length, ms: ms, lo: ms[0], hi: ms[ms.length - 1], gap: ms[ms.length - 1].r - ms[0].r });
      });
      rows.sort(function (a, b) { return b.gap - a.gap; });
      var nm = function (id) { return d.names[id] || (id ? id : 'Chưa khai người phụ trách'); };
      var gapTbl = !rows.length ? '<div class="x-empty">Chưa có mã sản phẩm nào được từ hai người chấm trở lên, mỗi người từ 5 việc.</div>' : '<div class="x-tw" style="max-height:520px"><table class="x-tbl"><thead><tr><th>Mã</th><th>Tên sản phẩm</th><th class="num">Việc đã chấm</th><th class="num">Số người chấm</th><th>Chấm thấp nhất</th><th>Chấm cao nhất</th><th class="num">Độ lệch</th><th>Nhận định</th></tr></thead><tbody>' + rows.map(function (r) {
        var v = r.gap >= 0.1 ? ['Lệch lớn, cần thống nhất', 'red'] : r.gap >= 0.04 ? ['Lệch vừa', 'amber'] : ['Thống nhất', 'green'];
        return '<tr><td class="nw x-b">' + esc(r.code) + '</td><td>' + esc(r.name) + '</td><td class="num">' + r.n + '</td><td class="num">' + r.ms.length + '</td><td><b>' + num(r.lo.r, 3) + '</b> <small>' + esc(nm(r.lo.m)) + ' · ' + r.lo.n + ' việc, trừ điểm ' + pct(r.lo.cut) + '</small></td><td><b>' + num(r.hi.r, 3) + '</b> <small>' + esc(nm(r.hi.m)) + ' · ' + r.hi.n + ' việc, trừ điểm ' + pct(r.hi.cut) + '</small></td><td class="num ' + (r.gap >= 0.1 ? 'hot' : '') + '">' + num(r.gap, 3) + '</td><td>' + X.chip(v[0], v[1]) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      var big = rows.filter(function (r) { return r.gap >= 0.1; }).length;
      // rút mẫu chấm đối soát: người chấm thứ hai là cấp trên trực tiếp của người chấm thứ nhất
      var n = Math.max(1, Math.min(20, Number(st.n) || 5)), rnd = rng(X.S.pid + '|' + st.seed + '|' + X.S.unit), byM = X.by(S, function (x) { return x.m; }), picks = [];
      Object.keys(byM).sort().forEach(function (m) { sample(byM[m], n, rnd).forEach(function (x) { picks.push({ x: x, m: m, m2: d.mgr[m] || '' }); }); });
      X._tc = { picks: picks, d: d, nm: nm };
      var pn = {}; d.periods.forEach(function (p) { pn[p.id] = p.short; });
      var pickTbl = '<div class="x-tw" style="max-height:520px"><table class="x-tbl"><thead><tr><th>TT</th><th>Kỳ</th><th>Cán bộ thực hiện</th><th>Công việc</th><th>Mã</th><th class="num">Điểm chuẩn</th><th>Người chấm lần 1</th><th class="num">Hệ số lần 1</th><th>Người chấm đối soát (cấp trên trực tiếp)</th><th>Hệ số lần 2</th></tr></thead><tbody>' + picks.map(function (p, i) {
        return '<tr><td class="c">' + (i + 1) + '</td><td class="nw">' + esc(pn[p.x.t.pid]) + '</td><td class="nw">' + esc(d.who[p.x.t.u].name) + '</td><td>' + esc(p.x.t.name) + '</td><td class="nw">' + esc(p.x.t.code || '–') + '</td><td class="num">' + num(p.x.t.g, 3) + '</td><td class="nw">' + esc(nm(p.m)) + '</td><td class="num x-b">' + num(p.x.c, 2) + '</td><td class="nw">' + (p.m2 ? esc(nm(p.m2)) : '<span class="x-muted">không còn cấp trên trong phạm vi</span>') + '</td><td class="c x-muted">………</td></tr>';
      }).join('') + '</tbody></table></div>';
      return '<div class="x-bar">' + X.seg('range', st.range, [['ky', 'Kỳ đang chọn'], ['nam', 'Cả năm']]) + '<span class="x-muted x-small">' + esc(d.scopeName) + ' · ' + num(S.length, 0) + ' việc đã chấm</span></div>' +
        '<div class="x-grid c4">' + X.stat('Dao động gắn với người chấm', pct(eM, 1), 'phần khác biệt điểm giải thích bởi “ai chấm”', eM >= 0.15 ? 'red' : eM >= 0.05 ? 'amber' : 'green') + X.stat('Dao động gắn với cán bộ', pct(eU, 1), 'phần khác biệt giải thích bởi “ai làm”') + X.stat('Dao động gắn với loại việc', pct(eC, 1), 'phần khác biệt giải thích bởi mã sản phẩm') + X.stat('Mã chấm lệch lớn', big + '/' + rows.length, 'lệch từ 0,10 giữa các người chấm', big ? 'red' : 'green') + '</div>' +
        '<div class="x-note"><b>Đọc con số đầu tiên thế nào:</b> nếu “ai chấm” giải thích nhiều khác biệt điểm thì điểm đang phản ánh thói quen người chấm hơn là chất lượng công việc. Con số này là mức trần, vì mỗi lãnh đạo chấm một nhóm cán bộ khác nhau nên chưa tách được hoàn toàn với năng lực thật của nhóm; muốn tách hẳn phải có hai người chấm cùng một việc (phiếu đối soát bên dưới). Căn cứ: Scullen, Mount và Goff (2000) đo được 53–62% dao động điểm đánh giá đến từ đặc điểm riêng của người chấm.</div>' +
        X.card('Cùng một mã sản phẩm, các người chấm lệch nhau thế nào', gapTbl, { np: true, tag: rows.length + ' mã so sánh được' }) + '<div style="height:16px"></div>' +
        X.card('Phiếu rút mẫu chấm đối soát', '<div class="x-bar no-print" style="padding:12px 14px 0;margin:0">' + X.select('n', st.n, [['3', '3 việc mỗi người chấm'], ['5', '5 việc mỗi người chấm'], ['10', '10 việc mỗi người chấm']], 'Cỡ mẫu') + '<label>Hạt giống rút mẫu<input type="number" data-set="seed" value="' + esc(st.seed) + '" min="1" style="min-width:90px"></label><span class="sp"></span><button class="x-btn" type="button" data-act="tcCsv">Xuất Excel (CSV)</button><button class="x-btn pri" type="button" data-act="tcPrint">In phiếu</button></div><p class="x-muted x-small" style="padding:10px 14px 12px">Mẫu rút ngẫu nhiên từ các việc đã chấm; cùng kỳ, cùng hạt giống thì luôn ra cùng một mẫu để kiểm lại được. Người chấm đối soát là cấp trên trực tiếp của người chấm lần 1 (ví dụ Trưởng ban chấm lại việc Phó ban đã chấm cho chuyên viên). Trang này chỉ lập phiếu; kết quả chấm lần 2 ghi vào phiếu in hoặc tệp Excel, không ghi vào dữ liệu hiện tại của phần mềm.</p>' + pickTbl, { np: true, tag: picks.length + ' việc' });
    }
  });
  X.ACT.tcPrint = function () { window.print(); };
  X.ACT.tcCsv = function () {
    var o = X._tc; if (!o) return;
    var pn = {}; o.d.periods.forEach(function (p) { pn[p.id] = p.name; });
    X.csv('phieu-cham-doi-soat.csv', ['TT', 'Kỳ', 'Cán bộ thực hiện', 'Công việc', 'Mã', 'Ngày', 'Số lượng', 'Điểm chuẩn', 'Người chấm lần 1', 'Hệ số lần 1', 'Người chấm đối soát', 'Hệ số hoàn thành lần 2', 'Hệ số chất lượng lần 2', 'Hệ số tiến độ lần 2', 'Ghi chú'], o.picks.map(function (p, i) {
      var t = p.x.t; return [i + 1, pn[t.pid], o.d.who[t.u].name, t.name, t.code, fdate(t.wd), t.qty, t.g, o.nm(p.m), Math.round(p.x.c * 100) / 100, p.m2 ? o.nm(p.m2) : '', '', '', '', ''];
    }));
  };

  /* ================= 10. CHỈ SỐ ĐỐI TRỌNG VÀ KIỂM TRA MINH CHỨNG ================= */
  function balance(list, quota, today) {
    var o = { n: list.length, h: 0, lk: 0, g: 0, sc: 0, ev: 0, dl: 0, ok: 0 };
    list.forEach(function (t) { o.h += t.sh; if (t.ev) o.ev++; var c = coef(t); if (c != null) { o.lk++; o.g += t.g; o.sc += t.sc; } var ot = onTime(t, today); if (ot != null) { o.dl++; o.ok += ot; } });
    o.load = quota > 0 ? o.h / quota : 0; o.q = o.g > 0 ? o.sc / o.g : null; o.evr = o.n ? o.ev / o.n : null; o.otr = o.dl ? o.ok / o.dl : null; o.done = o.n ? o.lk / o.n : 0;
    return o;
  }
  X.page('doitrong', {
    no: 10, cls: 't10', icon: 'scale', title: 'Chỉ số đối trọng và kiểm tra minh chứng',
    desc: 'Đặt số lượng cạnh chất lượng: ai nhiều giờ nhưng hệ số đạt thấp, thiếu minh chứng, chậm hạn. Rút ngẫu nhiên việc của từng đơn vị để kiểm tra minh chứng, chống “chạy chỉ tiêu”.',
    state: { range: 'ky', n: '3', seed: '1' },
    metric: function (d) { var n = d.tasks.filter(function (t) { return !t.ev; }).length; return d.tasks.length ? pct(n / d.tasks.length) + ' việc chưa có minh chứng' : 'Xem đối trọng'; },
    render: async function (st) {
      var d = await X.data(st.range), Q = sum(d.periods, function (p) { return p.quota; }), today = d.today;
      var R = d.staff.map(function (s) { var o = balance(d.tasks.filter(function (t) { return t.u === s.id; }), Q, today); o.s = s; return o; }).filter(function (o) { return o.n > 0; });
      var all = balance(d.tasks, Q * Math.max(1, d.staff.length), today);
      R.forEach(function (o) {
        o.flags = [];
        if (o.load >= d.L.over && o.q != null && all.q != null && o.q < all.q - 0.03) o.flags.push(['Nhiều giờ, hệ số đạt thấp', 'red']);
        if (o.load >= d.L.over && o.evr != null && o.evr < 0.5) o.flags.push(['Nhiều giờ, thiếu minh chứng', 'red']);
        if (o.otr != null && o.dl >= 3 && o.otr < 0.7) o.flags.push(['Hay chậm hạn', 'amber']);
        if (o.n >= 5 && o.done < 0.3) o.flags.push(['Phần lớn việc chưa được chấm', 'gray']);
        if (o.evr != null && o.n >= 5 && o.evr < 0.3 && !o.flags.some(function (f) { return /minh chứng/.test(f[0]); })) o.flags.push(['Ít minh chứng', 'amber']);
      });
      R.sort(function (a, b) { return b.flags.filter(function (f) { return f[1] === 'red'; }).length - a.flags.filter(function (f) { return f[1] === 'red'; }).length || b.flags.length - a.flags.length || b.load - a.load; });
      // biểu đồ điểm: ngang = % định mức giờ (số lượng), dọc = hệ số đạt (chất lượng)
      var pts = R.filter(function (o) { return o.q != null; }), W = 640, H = 320, L = 52, Rm = 16, T = 16, B = 40, xmax = Math.max(1.5, Math.max.apply(null, pts.map(function (o) { return o.load; }).concat([0])) * 1.05), ymin = Math.min(0.8, Math.min.apply(null, pts.map(function (o) { return o.q; }).concat([1])) - 0.02);
      var px = function (v) { return L + v / xmax * (W - L - Rm); }, py = function (v) { return T + (1 - v) / (1 - ymin) * (H - T - B); }, grid = '';
      for (var i = 0; i <= 4; i++) { var yv = ymin + (1 - ymin) * i / 4; grid += '<line class="gl" x1="' + L + '" x2="' + (W - Rm) + '" y1="' + py(yv) + '" y2="' + py(yv) + '"/><text x="' + (L - 6) + '" y="' + (py(yv) + 4) + '" text-anchor="end">' + num(yv, 2) + '</text>'; var xv = xmax * i / 4; grid += '<text x="' + px(xv) + '" y="' + (H - B + 16) + '" text-anchor="middle">' + pct(xv) + '</text>'; }
      var scatter = !pts.length ? '<div class="x-empty">Chưa có cán bộ nào có việc được chấm trong phạm vi này.</div>' : '<svg class="x-svg" viewBox="0 0 ' + W + ' ' + H + '">' + grid +
        '<rect x="' + px(d.L.over) + '" y="' + py(all.q != null ? all.q - 0.03 : ymin) + '" width="' + Math.max(0, W - Rm - px(d.L.over)) + '" height="' + Math.max(0, H - B - py(all.q != null ? all.q - 0.03 : ymin)) + '" fill="#e02b2b" opacity=".08"/>' +
        '<line x1="' + px(d.L.over) + '" x2="' + px(d.L.over) + '" y1="' + T + '" y2="' + (H - B) + '" stroke="#e02b2b" stroke-dasharray="3 4"/>' + (all.q != null ? '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + py(all.q) + '" y2="' + py(all.q) + '" stroke="#0b2a6f" stroke-dasharray="6 4" opacity=".6"/>' : '') +
        pts.map(function (o) { var bad = o.flags.some(function (f) { return f[1] === 'red'; }); return '<circle cx="' + px(Math.min(o.load, xmax)) + '" cy="' + py(Math.max(o.q, ymin)) + '" r="' + (bad ? 6.5 : 5) + '" fill="' + (bad ? '#e02b2b' : '#2b7de9') + '" fill-opacity=".75" stroke="#fff"><title>' + esc(o.s.name) + ': ' + pct(o.load) + ' định mức giờ, hệ số đạt ' + num(o.q, 3) + ', minh chứng ' + pct(o.evr) + '</title></circle>'; }).join('') +
        '<text x="' + (W - Rm) + '" y="' + (H - 6) + '" text-anchor="end" style="font-weight:800">Số lượng: tổng giờ chuẩn so với định mức →</text><text x="14" y="' + (T + 2) + '" style="font-weight:800" transform="rotate(-90 14 ' + (T + 2) + ')" text-anchor="end">Chất lượng: hệ số đạt →</text></svg>' +
        '<p class="x-muted x-small" style="margin-top:8px">Mỗi chấm là một cán bộ. Vùng đỏ nhạt góc phải dưới: quá tải (từ 110% định mức) mà hệ số đạt thấp hơn mặt bằng chung trên 0,03. Đường đứt ngang là hệ số bình quân chung' + (all.q != null ? ' ' + num(all.q, 3) : '') + '.</p>';
      var tbl = '<div class="x-tw" style="max-height:520px"><table class="x-tbl"><thead><tr><th>Cán bộ</th><th class="num">Số việc</th><th class="num">Giờ chuẩn</th><th class="num">So định mức</th><th class="num">Hệ số đạt</th><th class="num">Có minh chứng</th><th class="num">Đúng hạn</th><th class="num">Đã chấm</th><th>Lưu ý</th></tr></thead><tbody>' + R.map(function (o) {
        return '<tr><td><b>' + esc(o.s.name) + '</b><br><small>' + esc(o.s.deptName) + '</small></td><td class="num">' + o.n + '</td><td class="num">' + num(o.h) + '</td><td class="num ' + (o.load >= d.L.over ? 'hot' : '') + '">' + pct(o.load) + '</td><td class="num x-b">' + (o.q != null ? num(o.q, 3) : '–') + '</td><td class="num ' + (o.evr != null && o.evr < 0.5 ? 'hot' : '') + '">' + pct(o.evr) + '</td><td class="num">' + (o.otr != null ? pct(o.otr) + ' <small>(' + o.dl + ' việc có hạn)</small>' : '–') + '</td><td class="num">' + pct(o.done) + '</td><td>' + (o.flags.length ? o.flags.map(function (f) { return X.chip(f[0], f[1]); }).join(' ') : '<span class="x-muted">–</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      var deptTbl = '<div class="x-tw"><table class="x-tbl"><thead><tr><th>Phòng/Ban</th><th class="num">Số việc</th><th class="num">Giờ chuẩn</th><th class="num">So định mức</th><th class="num">Hệ số đạt</th><th class="num">Có minh chứng</th><th class="num">Đúng hạn</th><th class="num">Đã chấm</th></tr></thead><tbody>' + d.depts.filter(function (x) { return !X.S.unit || x.id === X.S.unit; }).map(function (x) {
        var st2 = d.staff.filter(function (s) { return s.dept === x.id; }), o = balance(d.tasks.filter(function (t) { return d.who[t.u].dept === x.id; }), Q * st2.length, today);
        return '<tr><td><b>' + esc(x.name) + '</b></td><td class="num">' + num(o.n, 0) + '</td><td class="num">' + num(o.h, 0) + '</td><td class="num">' + pct(o.load) + '</td><td class="num x-b">' + (o.q != null ? num(o.q, 3) : '–') + '</td><td class="num">' + pct(o.evr) + '</td><td class="num">' + (o.otr != null ? pct(o.otr) : '–') + '</td><td class="num">' + pct(o.done) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      // rút mẫu kiểm tra minh chứng theo đơn vị
      var n = Math.max(1, Math.min(10, Number(st.n) || 3)), rnd = rng('mc|' + X.S.pid + '|' + st.seed), picks = [];
      d.depts.filter(function (x) { return !X.S.unit || x.id === X.S.unit; }).forEach(function (x) { sample(d.tasks.filter(function (t) { return d.who[t.u].dept === x.id && t.sh >= 1; }), n, rnd).forEach(function (t) { picks.push({ t: t, dept: x.name }); }); });
      X._dt = { picks: picks, d: d };
      var pickTbl = !picks.length ? '<div class="x-empty">Chưa có việc từ 1 giờ trở lên để rút mẫu.</div>' : '<div class="x-tw"><table class="x-tbl"><thead><tr><th>TT</th><th>Phòng/Ban</th><th>Cán bộ</th><th>Công việc</th><th>Ngày</th><th class="num">Giờ chuẩn</th><th>Minh chứng trên phần mềm</th><th>Có sản phẩm thật</th><th>Đúng mã, đúng số lượng</th><th>Ghi chú</th></tr></thead><tbody>' + picks.map(function (p, i) {
        return '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(p.dept) + '</td><td class="nw">' + esc(d.who[p.t.u].name) + '</td><td>' + esc(p.t.name) + (p.t.code ? ' <small>[' + esc(p.t.code) + ' × ' + num(p.t.qty) + ']</small>' : '') + '</td><td class="nw">' + (fdate(p.t.wd) || '–') + '</td><td class="num">' + num(p.t.sh) + '</td><td>' + (p.t.ev ? X.chip('Đã đính kèm', 'green') : X.chip('Chưa có', 'red')) + '</td><td class="c">☐</td><td class="c">☐</td><td style="min-width:120px"></td></tr>';
      }).join('') + '</tbody></table></div>';
      var flagged = R.filter(function (o) { return o.flags.some(function (f) { return f[1] === 'red'; }); }).length;
      return '<div class="x-bar">' + X.seg('range', st.range, [['ky', 'Kỳ đang chọn'], ['nam', 'Cả năm']]) + '<span class="x-muted x-small">' + esc(d.scopeName) + '</span></div>' +
        '<div class="x-grid c4">' + X.stat('Hệ số đạt bình quân', all.q != null ? num(all.q, 3) : '–', pct(all.done) + ' việc đã chấm') + X.stat('Việc có minh chứng', pct(all.evr), num(all.ev, 0) + '/' + num(all.n, 0) + ' việc', all.evr >= 0.7 ? 'green' : all.evr >= 0.4 ? 'amber' : 'red') + X.stat('Việc có hạn làm đúng hạn', all.otr != null ? pct(all.otr) : '–', num(all.dl, 0) + ' việc có ghi hạn', all.otr == null ? '' : all.otr >= 0.9 ? 'green' : 'amber') + X.stat('Cán bộ lệch số lượng – chất lượng', flagged, 'nhiều giờ nhưng hệ số thấp hoặc thiếu minh chứng', flagged ? 'red' : 'green') + '</div>' +
        '<div class="x-grid c2">' + X.card('Số lượng đặt cạnh chất lượng', scatter) + X.card('Theo phòng/ban', deptTbl, { np: true }) + '</div>' +
        X.card('Bảng đối trọng của từng cán bộ', tbl, { np: true, tag: R.length + ' cán bộ' }) + '<div style="height:16px"></div>' +
        X.card('Phiếu kiểm tra minh chứng (rút ngẫu nhiên)', '<div class="x-bar no-print" style="padding:12px 14px 0;margin:0">' + X.select('n', st.n, [['2', '2 việc mỗi đơn vị'], ['3', '3 việc mỗi đơn vị'], ['5', '5 việc mỗi đơn vị'], ['10', '10 việc mỗi đơn vị']], 'Cỡ mẫu') + '<label>Hạt giống rút mẫu<input type="number" data-set="seed" value="' + esc(st.seed) + '" min="1" style="min-width:90px"></label><span class="sp"></span><button class="x-btn" type="button" data-act="dtCsv">Xuất Excel (CSV)</button><button class="x-btn pri" type="button" data-act="tcPrint">In phiếu</button></div><div style="height:12px"></div>' + pickTbl, { np: true, tag: picks.length + ' việc' }) +
        '<div class="x-info" style="margin-top:16px"><b>Vì sao cần đối trọng:</b> nghiên cứu của Bevan và Hood (2006) về hệ thống chỉ tiêu của y tế Anh cho thấy chỗ nào được đo thì đạt, nhưng phải trả giá ở những phần không được đo, và xuất hiện “chạy chỉ tiêu”. Vì vậy mỗi con số về số lượng ở đây luôn đi kèm con số chất lượng, và việc kiểm tra dùng mẫu ngẫu nhiên để không ai đoán trước được việc nào sẽ bị xem.</div>';
    }
  });
  X.ACT.dtCsv = function () { var o = X._dt; if (!o) return; X.csv('phieu-kiem-tra-minh-chung.csv', ['TT', 'Phòng/Ban', 'Cán bộ', 'Công việc', 'Mã', 'Số lượng', 'Ngày', 'Giờ chuẩn', 'Minh chứng trên phần mềm', 'Có sản phẩm thật (có/không)', 'Đúng mã, đúng số lượng (có/không)', 'Ghi chú'], o.picks.map(function (p, i) { var t = p.t; return [i + 1, p.dept, o.d.who[t.u].name, t.name, t.code, t.qty, fdate(t.wd), t.sh, t.ev ? 'Đã đính kèm' : 'Chưa có', '', '', '']; })); };

  /* ================= 11. BIỂU ĐỒ KIỂM SOÁT ================= */
  /** Biểu đồ kiểm soát giá trị riêng lẻ (XmR): giới hạn = trung bình ± 2,66 × khoảng biến thiên trượt bình quân. */
  function xmr(vals) {
    var v = vals.filter(function (x) { return x != null; }), n = v.length; if (n < 2) return null;
    var mean = sum(v) / n, mr = 0; for (var i = 1; i < n; i++) mr += Math.abs(v[i] - v[i - 1]); mr /= (n - 1);
    var ucl = mean + 2.66 * mr, lcl = mean - 2.66 * mr, sig = vals.map(function () { return ''; }), run = 0, side = 0;
    vals.forEach(function (x, i) {
      if (x == null) { run = 0; side = 0; return; }
      if (x > ucl + 1e-9) sig[i] = 'cao'; else if (x < lcl - 1e-9) sig[i] = 'thap';
      var s = x > mean ? 1 : x < mean ? -1 : 0; if (s !== 0 && s === side) run++; else { run = s !== 0 ? 1 : 0; side = s; }
      if (run >= 7 && !sig[i]) sig[i] = s > 0 ? 'chuoi-cao' : 'chuoi-thap';
    });
    return { mean: mean, ucl: ucl, lcl: lcl, sig: sig, n: n };
  }
  var SIG = { cao: ['Vượt giới hạn trên', 'red'], thap: ['Dưới giới hạn dưới', 'blue'], 'chuoi-cao': ['7 kỳ liền trên trung bình', 'amber'], 'chuoi-thap': ['7 kỳ liền dưới trung bình', 'amber'] };
  var MET = { gio: ['Tổng giờ chuẩn', 'giờ', 0], viec: ['Số việc', 'việc', 0], heso: ['Hệ số đạt', '', 3] };
  function series(d, list, metric) {
    return d.periods.map(function (p) {
      var ts = list.filter(function (t) { return t.pid === p.id; }); if (!ts.length) return null;
      if (metric === 'viec') return ts.length;
      if (metric === 'heso') { var g = 0, sc = 0; ts.forEach(function (t) { if (coef(t) != null) { g += t.g; sc += t.sc; } }); return g > 0 ? sc / g : null; }
      return sum(ts, function (t) { return t.sh; });
    });
  }
  X.page('kiemsoat', {
    no: 11, cls: 't11', icon: 'ruler', title: 'Biểu đồ kiểm soát',
    desc: 'Thay cho tô xanh, đỏ theo cảm tính: mỗi cán bộ, mỗi đơn vị có đường trung bình và giới hạn thống kê của chính mình. Chỉ báo động khi thay đổi là thật, không phải dao động bình thường.',
    state: { metric: 'gio', who: '' },
    metric: function () { return 'Tách tín hiệu khỏi nhiễu'; },
    render: async function (st) {
      var d = await X.data('nam'), M = MET[st.metric] || MET.gio;
      if (st.who && st.who !== '*' && !d.who[st.who]) st.who = '';
      var mine = !st.who ? d.tasks : d.tasks.filter(function (t) { return t.u === st.who; }), vals = series(d, mine, st.metric), c = xmr(vals);
      var label = !st.who ? (X.S.unit ? (d.depts.filter(function (x) { return x.id === X.S.unit; })[0] || {}).name : 'Toàn phạm vi') : d.who[st.who].name;
      var chart;
      if (!c || c.n < 4) chart = '<div class="x-empty">Mới có ' + (c ? c.n : 0) + ' kỳ có số liệu, cần ít nhất 4 kỳ để vẽ biểu đồ kiểm soát.</div>';
      else {
        var W = 760, H = 320, L = 64, R = 130, T = 20, B = 40, vs = vals.filter(function (x) { return x != null; }), lo = Math.min(Math.min.apply(null, vs), c.lcl), hi = Math.max(Math.max.apply(null, vs), c.ucl), pad = (hi - lo || 1) * 0.08; lo -= pad; hi += pad; if (st.metric !== 'heso' && lo < 0) lo = 0;
        var n = vals.length, x = function (i) { return L + (n === 1 ? 0 : i * (W - L - R) / (n - 1)); }, y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); }, path = '', dots = '', started = false;
        vals.forEach(function (v, i) {
          dots += '<text x="' + x(i) + '" y="' + (H - 14) + '" text-anchor="middle">' + esc(d.periods[i].short) + '</text>';
          if (v == null) { started = false; return; }
          path += (started ? ' L' : ' M') + x(i) + ' ' + y(v); started = true;
          var s = c.sig[i], col = !s ? '#2b7de9' : SIG[s][1] === 'red' ? '#e02b2b' : SIG[s][1] === 'blue' ? '#0e7490' : '#e69a00';
          dots += '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="' + (s ? 7 : 5) + '" fill="' + col + '" stroke="#fff" stroke-width="2"><title>' + esc(d.periods[i].name) + ': ' + num(v, M[2] || 1) + ' ' + M[1] + (s ? ' – ' + SIG[s][0] : '') + '</title></circle><text x="' + x(i) + '" y="' + (y(v) - 11) + '" text-anchor="middle" style="font-weight:800;fill:#0b2a6f">' + num(v, M[2] || (v < 100 ? 1 : 0)) + '</text>';
        });
        var hl = function (v, col, txt, dash) { return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="' + col + '" stroke-width="1.6"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/><text x="' + (W - R + 6) + '" y="' + (y(v) + 4) + '" style="fill:' + col + ';font-weight:800">' + txt + '</text>'; };
        chart = '<svg class="x-svg" viewBox="0 0 ' + W + ' ' + H + '"><rect x="' + L + '" y="' + y(c.ucl) + '" width="' + (W - L - R) + '" height="' + Math.max(0, y(Math.max(c.lcl, lo)) - y(c.ucl)) + '" fill="#2b7de9" opacity=".06"/>' +
          hl(c.ucl, '#e02b2b', 'Giới hạn trên ' + num(c.ucl, M[2] || 1), '6 4') + hl(c.mean, '#0b2a6f', 'Trung bình ' + num(c.mean, M[2] || 1)) + (c.lcl > lo ? hl(c.lcl, '#0e7490', 'Giới hạn dưới ' + num(c.lcl, M[2] || 1), '6 4') : '') +
          '<path d="' + path + '" fill="none" stroke="#2b7de9" stroke-width="2.4"/>' + dots + '</svg>';
      }
      // quét mọi cán bộ: ai có tín hiệu ở kỳ đang chọn
      var ci = d.periods.map(function (p) { return p.id; }).indexOf(X.S.pid), found = [];
      d.staff.forEach(function (s) {
        var ts = d.tasks.filter(function (t) { return t.u === s.id; }), v = series(d, ts, st.metric), k = xmr(v);
        if (!k || k.n < 4 || ci < 0 || v[ci] == null) return;
        if (k.sig[ci]) found.push({ s: s, v: v[ci], k: k, sig: k.sig[ci] });
      });
      found.sort(function (a, b) { return (SIG[b.sig][1] === 'red') - (SIG[a.sig][1] === 'red') || Math.abs(b.v - b.k.mean) - Math.abs(a.v - a.k.mean); });
      var foundTbl = !found.length ? '<div class="x-empty">Kỳ ' + esc(d.cur.name) + ' không có cán bộ nào vượt giới hạn thống kê của chính mình về ' + M[0].toLowerCase() + '. Các dao động đều nằm trong mức bình thường.</div>' : '<div class="x-tw" style="max-height:420px"><table class="x-tbl"><thead><tr><th>Cán bộ</th><th class="num">' + esc(d.cur.short) + '</th><th class="num">Trung bình của chính người đó</th><th class="num">Giới hạn dưới – trên</th><th>Tín hiệu</th></tr></thead><tbody>' + found.map(function (f) {
        return '<tr class="click" data-act="ksWho" data-k="' + esc(f.s.id) + '" title="Bấm để xem biểu đồ của cán bộ này"><td><b>' + esc(f.s.name) + '</b><br><small>' + esc(f.s.deptName) + '</small></td><td class="num x-b">' + num(f.v, M[2] || 1) + '</td><td class="num">' + num(f.k.mean, M[2] || 1) + '</td><td class="num">' + num(Math.max(f.k.lcl, 0), M[2] || 1) + ' – ' + num(f.k.ucl, M[2] || 1) + '</td><td>' + X.chip(SIG[f.sig][0], SIG[f.sig][1]) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      var sigN = c ? c.sig.filter(Boolean).length : 0;
      return '<div class="x-bar">' + X.seg('metric', st.metric, [['gio', 'Tổng giờ chuẩn'], ['viec', 'Số việc'], ['heso', 'Hệ số đạt']]) + X.select('who', st.who, [['', '— ' + (X.S.unit ? 'Cả phòng/ban đang chọn' : 'Toàn phạm vi') + ' —']].concat(d.staff.map(function (s) { return [s.id, s.name + ' · ' + s.deptName]; })), 'Xem biểu đồ của') + '<span class="x-muted x-small">Năm ' + esc(String(X.period().startDate).slice(0, 4)) + ' · ' + d.periods.length + ' kỳ</span></div>' +
        '<div class="x-grid c4">' + X.stat('Trung bình', c ? num(c.mean, M[2] || 1) : '–', M[0] + ' mỗi kỳ') + X.stat('Giới hạn trên', c ? num(c.ucl, M[2] || 1) : '–', 'vượt mức này là thay đổi thật') + X.stat('Kỳ có tín hiệu', sigN, 'trên biểu đồ đang xem', sigN ? 'amber' : 'green') + X.stat('Cán bộ có tín hiệu kỳ này', found.length, esc(d.cur.name), found.length ? 'amber' : 'green') + '</div>' +
        X.card(M[0] + ' theo kỳ – ' + esc(label), chart + '<div class="x-leg"><span><i style="--c:#2b7de9"></i>dao động bình thường</span><span><i style="--c:#e02b2b"></i>vượt giới hạn trên</span><span><i style="--c:#0e7490"></i>dưới giới hạn dưới</span><span><i style="--c:#e69a00"></i>7 kỳ liền cùng một phía trung bình</span></div>') + '<div style="height:16px"></div>' +
        X.card('Cán bộ có thay đổi thật ở kỳ đang chọn', foundTbl, { np: true, tag: found.length + ' cán bộ' }) +
        '<div class="x-info" style="margin-top:16px"><b>Cách đọc:</b> giới hạn = trung bình ± 2,66 × mức chênh bình quân giữa hai kỳ liền nhau (biểu đồ kiểm soát giá trị riêng lẻ). Điểm nằm trong hai giới hạn là dao động bình thường, không nên khen hay nhắc; điểm vượt giới hạn hoặc 7 kỳ liền nằm một phía mới là thay đổi cần tìm nguyên nhân. Cách làm này theo chương trình “Making Data Count” của y tế Anh, dùng để thay cho việc so hai con số liền nhau rồi tô xanh, đỏ. Lưu ý: mới có tối đa 12 kỳ nên giới hạn còn rộng; số liệu bất thường chưa được làm sạch (chức năng 1) sẽ kéo giãn giới hạn.</div>';
    }
  });
  X.ACT.ksWho = function (el) { X.P.kiemsoat.who = el.dataset.k; X.refresh().then(function () { window.scrollTo({ top: 0, behavior: 'smooth' }); }); };

  /* ================= 12. CẢNH BÁO LÀM QUÁ GIỜ ================= */
  function monday(iso) { var t = new Date(iso + 'T00:00:00Z'), wd = (t.getUTCDay() + 6) % 7; return new Date(t - wd * 864e5).toISOString().slice(0, 10); }
  X.page('quagio', {
    no: 12, cls: 't12', icon: 'bolt', title: 'Cảnh báo làm quá giờ',
    desc: 'Cộng giờ theo từng tuần của mỗi cán bộ, cảnh báo ai vượt 55 giờ/tuần và vượt mấy tuần liền. Làm quá giờ kéo dài là rủi ro sức khoẻ đã được WHO và ILO lượng hoá.',
    state: { range: 'nam', th: '55' },
    metric: function (d) { var m = {}; d.tasks.forEach(function (t) { if (t.wd) { var k = t.u + '|' + monday(t.wd); m[k] = (m[k] || 0) + t.sh; } }); var p = {}; Object.keys(m).forEach(function (k) { if (m[k] >= 55) p[k.split('|')[0]] = 1; }); return Object.keys(p).length + ' người có tuần ≥ 55 giờ'; },
    render: async function (st) {
      var d = await X.data(st.range), TH = Number(st.th) || 55, W = {}, weeks = {};
      d.tasks.forEach(function (t) { if (!t.wd) return; var w = monday(t.wd); weeks[w] = 1; var o = W[t.u] || (W[t.u] = {}); o[w] = (o[w] || 0) + t.sh; });
      var wl = Object.keys(weeks).sort(), noDate = sum(d.tasks, function (t) { return t.wd ? 0 : t.sh; }), totH = sum(d.tasks, function (t) { return t.sh; });
      var R = d.staff.map(function (s) {
        var o = W[s.id] || {}, v = wl.map(function (w) { return o[w] || 0; }), over = 0, run = 0, best = 0, mx = 0, mxW = '';
        v.forEach(function (h, i) { if (h >= TH) { over++; run++; if (run > best) best = run; } else run = 0; if (h > mx) { mx = h; mxW = wl[i]; } });
        var act = v.filter(function (h) { return h > 0; });
        return { s: s, v: v, over: over, best: best, mx: mx, mxW: mxW, avg: act.length ? sum(act) / act.length : 0, o48: v.filter(function (h) { return h >= 48 && h < TH; }).length };
      }).filter(function (r) { return r.mx > 0; }).sort(function (a, b) { return b.best - a.best || b.over - a.over || b.mx - a.mx; });
      var any = R.filter(function (r) { return r.over > 0; }).length, chain = R.filter(function (r) { return r.best >= 4; }).length, wkOver = sum(R, function (r) { return r.over; });
      var strip = function (r) { return '<span class="x-wk">' + r.v.map(function (h, i) { return '<i title="Tuần từ ' + fdate(wl[i]) + ': ' + num(h) + ' giờ" style="background:' + (h >= TH ? '#e02b2b' : h >= 48 ? '#ff9f43' : h >= 40 ? '#6fcf8d' : h > 0 ? '#bfd9fb' : '#eef2f7') + '"></i>'; }).join('') + '</span>'; };
      var tbl = !R.length ? '<div class="x-empty">Chưa có việc nào ghi ngày trong phạm vi này.</div>' : '<div class="x-tw"><table class="x-tbl"><thead><tr><th>Cán bộ</th><th class="num">Tuần từ ' + TH + ' giờ</th><th class="num">Chuỗi liên tiếp dài nhất</th><th class="num">Tuần cao nhất</th><th class="num">Tuần 48 đến dưới ' + TH + '</th><th class="num">Bình quân tuần có việc</th><th>Từng tuần (' + wl.length + ' tuần)</th><th>Mức cảnh báo</th></tr></thead><tbody>' + R.map(function (r) {
        var lv = r.best >= 4 ? ['Nguy cơ cao: từ 4 tuần liền', 'red'] : r.over >= 1 ? ['Cần theo dõi', 'amber'] : r.o48 >= 4 ? ['Thường xuyên trên 48 giờ', 'amber'] : ['Bình thường', 'green'];
        return '<tr><td class="nw"><b>' + esc(r.s.name) + '</b><br><small>' + esc(r.s.deptName.length > 34 ? r.s.deptName.slice(0, 33) + '…' : r.s.deptName) + '</small></td><td class="num ' + (r.over ? 'hot' : '') + '">' + (r.over || '–') + '</td><td class="num ' + (r.best >= 4 ? 'hot' : '') + '">' + (r.best ? r.best + ' tuần' : '–') + '</td><td class="num">' + num(r.mx) + ' giờ<br><small>từ ' + fdate(r.mxW) + '</small></td><td class="num">' + (r.o48 || '–') + '</td><td class="num">' + num(r.avg) + ' giờ</td><td>' + strip(r) + '</td><td>' + X.chip(lv[0], lv[1]) + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="x-leg" style="padding:0 14px 12px"><span><i style="--c:#bfd9fb"></i>dưới 40 giờ</span><span><i style="--c:#6fcf8d"></i>40 đến dưới 48</span><span><i style="--c:#ff9f43"></i>48 đến dưới ' + TH + '</span><span><i style="--c:#e02b2b"></i>từ ' + TH + ' giờ</span><span>Mỗi ô là một tuần (thứ Hai đến Chủ nhật).</span></div>';
      var byWeek = wl.map(function (w, i) { return { w: w, n: R.filter(function (r) { return r.v[i] >= TH; }).length }; }).filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 8);
      return '<div class="x-bar">' + X.seg('range', st.range, [['ky', 'Kỳ đang chọn'], ['nam', 'Cả năm']]) + X.select('th', st.th, [['48', '48 giờ/tuần (trần giờ làm việc bình thường)'], ['55', '55 giờ/tuần (ngưỡng của WHO/ILO)'], ['60', '60 giờ/tuần']], 'Ngưỡng cảnh báo') + '<span class="x-muted x-small">' + esc(d.scopeName) + '</span></div>' +
        '<div class="x-grid c4">' + X.stat('Cán bộ có tuần từ ' + TH + ' giờ', any, 'trên ' + d.staff.length + ' cán bộ', any ? 'amber' : 'green') + X.stat('Từ 4 tuần liền trở lên', chain, 'cần can thiệp giảm tải', chain ? 'red' : 'green') + X.stat('Tổng số tuần-người vượt ngưỡng', num(wkOver, 0), wl.length + ' tuần có số liệu') + X.stat('Giờ không ghi ngày', pct(totH ? noDate / totH : 0), num(noDate, 0) + ' giờ không tính được vào tuần nào', noDate / (totH || 1) > 0.1 ? 'amber' : '') + '</div>' +
        '<div class="x-grid c21">' + X.card('Giờ theo tuần của từng cán bộ', tbl, { np: true, tag: R.length + ' cán bộ' }) + X.card('Tuần có nhiều người vượt ngưỡng nhất', byWeek.length ? X.hbars(byWeek.map(function (x) { return { name: 'Tuần từ ' + fdate(x.w), v: x.n, label: x.n + ' người', color: '#e11d48' }; })) : '<div class="x-empty">Không có tuần nào có người vượt ngưỡng.</div>') + '</div>' +
        '<div class="x-note"><b>Giới hạn của số liệu:</b> phần mềm ghi giờ chuẩn quy đổi của sản phẩm, không phải giờ làm việc thật, nên đây là tín hiệu để lãnh đạo hỏi lại chứ chưa phải kết luận. Các dòng không ghi ngày không tính được; số liệu kê sai (chức năng 1) có thể tạo cảnh báo giả.</div>' +
        '<div class="x-info"><b>Căn cứ khoa học:</b> ước tính chung của WHO và ILO (2021, 194 nước) quy 745.000 ca tử vong năm 2016 do đột quỵ và bệnh tim thiếu máu cục bộ cho việc làm từ 55 giờ/tuần trở lên, so với mức 35–40 giờ. Bộ luật Lao động quy định giờ làm việc bình thường không quá 48 giờ/tuần. Vì vậy trang dùng hai mốc 48 và 55 giờ.</div>';
    }
  });
})(window.LD8);
