/* KPI LÃNH ĐẠO – chức năng 13 (Cam kết mục tiêu tháng), 14 (Phiếu phản hồi tháng), 15 (Phiếu xếp loại năm). */
(function (X) {
  'use strict';
  var esc = X.esc, num = X.num, pct = X.pct, sum = X.sum, fdate = X.fdate, plain = X.plain;
  function coef(t) { return t.lk && t.sc != null && t.g > 0 ? t.sc / t.g : null; }
  function onTime(t, today) { if (!t.dl) return null; if (t.dn) return t.dn <= t.dl ? 1 : 0; if (t.lk) return 1; return t.dl < today ? 0 : null; }
  function load(key) { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { return {}; } }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { X.toast('Trình duyệt không cho lưu trên máy này.', true); return false; } }
  function docWord(id, name) {
    var el = document.getElementById(id).cloneNode(true); el.removeAttribute('contenteditable');
    [].forEach.call(el.querySelectorAll('input'), function (i) { var s = document.createElement('span'); s.textContent = i.value; i.parentNode.replaceChild(s, i); });
    X.download(name + '.doc', 'application/msword', '﻿<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>@page{size:A4;margin:2cm 1.5cm 2cm 2.5cm}body{font-family:"Times New Roman";font-size:13pt}table{border-collapse:collapse;width:100%}.tb th,.tb td{border:1px solid #000;padding:4pt 5pt;vertical-align:top}.hd td,.sign td{border:0;text-align:center;font-weight:bold}h2{text-align:center;font-size:14pt}.sub{text-align:center}.sec td{font-weight:bold;background:#f2f2f2}.sum{text-align:justify}</style></head><body>' + el.innerHTML + '</body></html>');
  }
  function orgHead(deptName, place) {
    var rootU = X.S.boot.units.filter(function (u) { return !u.parentId; })[0], org = String((rootU && rootU.name) || 'CƠ QUAN').replace(/^Cơ quan\s*/i, '').toUpperCase();
    return '<table class="hd"><tr><td style="width:42%">' + esc(org).replace(/(TỈNH )/, '<br>$1') + (deptName ? '<br>' + esc(deptName.toUpperCase()) : '') + '<br>———</td><td>CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM<br>Độc lập - Tự do - Hạnh phúc<br>————————<br><i>' + place + '</i></td></tr></table>';
  }

  /* ================= 13. CAM KẾT MỤC TIÊU THÁNG ================= */
  var CK = 'ld8_camket_v1';
  function goalsOf(pid, uid) { return (load(CK)[pid + '|' + uid] || []).slice(); }
  function match(goal, tasks) { var kw = String(goal.kw || goal.t || '').split(/[,;]/).map(plain).filter(function (k) { return k.length >= 2; }); if (!kw.length) return []; return tasks.filter(function (t) { var p = plain(t.name); return kw.some(function (k) { return p.indexOf(k) >= 0; }); }); }
  function goalState(list) { if (!list.length) return ['Chưa có việc tương ứng', 'red']; var lk = list.filter(function (t) { return t.lk; }).length; return lk === list.length ? ['Đã hoàn thành, đã chấm', 'green'] : lk > 0 ? ['Đang thực hiện, đã chấm một phần', 'amber'] : ['Đã có việc, chờ chấm', 'blue']; }
  X.page('camket', {
    no: 13, cls: 't13', icon: 'target', title: 'Cam kết mục tiêu tháng',
    desc: 'Đầu tháng ghi 3–5 mục tiêu cụ thể cho từng cán bộ; cuối tháng trang tự đối chiếu với việc đã kê để biết mục tiêu nào đã có sản phẩm. Kèm tỷ lệ hoàn thành các việc được giao có hạn.',
    state: { who: '' },
    metric: function (d) { var all = load(CK), n = 0; Object.keys(all).forEach(function (k) { if (k.indexOf(X.S.pid + '|') === 0) n += all[k].length; }); return n ? n + ' mục tiêu đã ghi' : 'Ghi mục tiêu đầu tháng'; },
    render: async function (st) {
      var d = await X.data('ky'), pid = X.S.pid, today = d.today;
      if (!d.who[st.who]) st.who = (d.staff[0] || {}).id || '';
      var person = d.who[st.who], mine = d.tasks.filter(function (t) { return t.u === st.who; }), G = goalsOf(pid, st.who);
      X._ck = { pid: pid, uid: st.who };
      var rowsG = G.map(function (g, i) {
        var m = match(g, mine), s = goalState(m), h = sum(m, function (t) { return t.sh; });
        return '<tr><td class="c">' + (i + 1) + '</td><td><input class="x-in w" data-ck="' + i + '" data-f="t" value="' + esc(g.t) + '" placeholder="Mục tiêu cụ thể, đo được, ví dụ: Hoàn thành báo cáo quý trước ngày 20"></td><td><input class="x-in w" data-ck="' + i + '" data-f="kw" value="' + esc(g.kw) + '" placeholder="từ khoá nhận diện, cách nhau dấu phẩy"></td><td class="num">' + m.length + '</td><td class="num">' + num(h) + '</td><td>' + X.chip(s[0], s[1]) + (m.length ? '<br><small>' + esc(m.slice().sort(function (a, b) { return b.sh - a.sh; })[0].name.slice(0, 70)) + '</small>' : '') + '</td><td class="c no-print"><button class="x-btn" type="button" data-act="ckDel" data-k="' + i + '">Xoá</button></td></tr>';
      }).join('');
      var done = G.filter(function (g) { return match(g, mine).length; }).length;
      var given = mine.filter(function (t) { return t.by || t.dl; }), gOk = given.filter(function (t) { return onTime(t, today) === 1; }).length, gLate = given.filter(function (t) { return onTime(t, today) === 0; }).length;
      var givenTbl = !given.length ? '<div class="x-empty">Tháng này cán bộ không có việc nào được giao hoặc có ghi hạn hoàn thành.</div>' : '<div class="x-tw" style="max-height:360px"><table class="x-tbl"><thead><tr><th>Công việc</th><th>Người giao</th><th>Hạn</th><th>Hoàn thành</th><th>Kết quả</th></tr></thead><tbody>' + given.slice().sort(function (a, b) { return (a.dl || '9').localeCompare(b.dl || '9'); }).map(function (t) {
        var o = onTime(t, today); return '<tr><td>' + esc(t.name) + '</td><td class="nw">' + esc(d.names[t.by] || '–') + '</td><td class="nw">' + (fdate(t.dl) || '–') + '</td><td class="nw">' + (fdate(t.dn) || (t.lk ? 'đã chấm' : '–')) + '</td><td>' + (o === 1 ? X.chip('Đúng hạn', 'green') : o === 0 ? X.chip('Chậm hạn', 'red') : t.lk ? X.chip('Đã chấm', 'green') : X.chip('Đang làm', 'gray')) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      // tổng hợp cả phạm vi
      var all = load(CK), over = d.staff.map(function (s) {
        var ts = d.tasks.filter(function (t) { return t.u === s.id; }), g = all[pid + '|' + s.id] || [], hit = g.filter(function (x) { return match(x, ts).length; }).length, gv = ts.filter(function (t) { return t.dl; }), ok = gv.filter(function (t) { return onTime(t, today) === 1; }).length, lt = gv.filter(function (t) { return onTime(t, today) === 0; }).length;
        return { s: s, g: g.length, hit: hit, gv: gv.length, ok: ok, lt: lt, n: ts.length };
      });
      var overTbl = '<div class="x-tw" style="max-height:420px"><table class="x-tbl"><thead><tr><th>Cán bộ</th><th class="num">Mục tiêu đã ghi</th><th class="num">Đã có sản phẩm</th><th class="num">Việc có hạn</th><th class="num">Đúng hạn</th><th class="num">Chậm hạn</th><th class="num">Tổng việc tháng</th></tr></thead><tbody>' + over.map(function (o) {
        return '<tr class="click" data-act="ckWho" data-k="' + esc(o.s.id) + '"><td><b>' + esc(o.s.name) + '</b><br><small>' + esc(o.s.deptName) + '</small></td><td class="num">' + (o.g || '<span class="x-muted">chưa ghi</span>') + '</td><td class="num x-b">' + (o.g ? o.hit + '/' + o.g : '–') + '</td><td class="num">' + (o.gv || '–') + '</td><td class="num">' + (o.gv ? o.ok : '–') + '</td><td class="num ' + (o.lt ? 'hot' : '') + '">' + (o.lt || '–') + '</td><td class="num">' + o.n + '</td></tr>'; }).join('') + '</tbody></table></div>';
      var totG = sum(over, function (o) { return o.g; }), totHit = sum(over, function (o) { return o.hit; }), totGv = sum(over, function (o) { return o.gv; }), totOk = sum(over, function (o) { return o.ok; });
      return '<div class="x-grid c4">' + X.stat('Cán bộ đã ghi mục tiêu', over.filter(function (o) { return o.g; }).length + '/' + d.staff.length, esc(d.cur.name)) + X.stat('Mục tiêu đã có sản phẩm', totG ? totHit + '/' + totG : '–', totG ? pct(totHit / totG) + ' số mục tiêu' : 'chưa ghi mục tiêu nào', totG && totHit / totG >= 0.8 ? 'green' : totG ? 'amber' : '') + X.stat('Việc có hạn làm đúng hạn', totGv ? pct(totOk / totGv) : '–', totOk + '/' + totGv + ' việc có ghi hạn') + X.stat('Mục tiêu của ' + esc(person ? X.shortName(person.name) : ''), G.length ? done + '/' + G.length : '–', 'đã có việc tương ứng') + '</div>' +
        '<div class="x-bar no-print">' + X.select('who', st.who, d.staff.map(function (s) { return [s.id, s.name + ' · ' + s.deptName]; }), 'Cán bộ') + '<span class="sp"></span><button class="x-btn" type="button" data-act="ckExport">Tải tệp mục tiêu</button><label class="x-btn" style="cursor:pointer">Nạp tệp mục tiêu<input type="file" id="ckFile" accept=".json" style="display:none"></label></div>' +
        X.card('Mục tiêu tháng của ' + esc(person ? person.name : '') + ' – ' + esc(d.cur.name), '<div class="x-tw"><table class="x-tbl" id="ckTbl"><thead><tr><th>TT</th><th style="min-width:300px">Mục tiêu cam kết</th><th style="min-width:200px">Từ khoá nhận diện</th><th class="num">Việc tương ứng</th><th class="num">Giờ chuẩn</th><th>Tình trạng</th><th class="no-print"></th></tr></thead><tbody>' + (rowsG || '<tr><td colspan="7" class="x-empty">Chưa ghi mục tiêu nào cho tháng này. Bấm “Thêm mục tiêu”.</td></tr>') + '</tbody></table></div><div class="x-bar no-print" style="padding:12px 14px;margin:0"><button class="x-btn" type="button" data-act="ckAdd">+ Thêm mục tiêu</button><span class="x-muted x-small">Nên ghi 3–5 mục tiêu, mỗi mục tiêu có sản phẩm và thời hạn rõ.</span><span class="sp"></span><button class="x-btn pri" type="button" data-act="ckSave">Lưu và đối chiếu</button></div>', { np: true, tag: G.length + ' mục tiêu' }) + '<div style="height:16px"></div>' +
        '<div class="x-grid c2">' + X.card('Việc được giao và việc có hạn của ' + esc(person ? X.shortName(person.name) : ''), givenTbl, { np: true, tag: given.length + ' việc · đúng hạn ' + gOk + ', chậm ' + gLate }) + X.card('Tổng hợp cả phạm vi', overTbl, { np: true, tag: 'bấm một dòng để mở' }) + '</div>' +
        '<div class="x-note"><b>Nơi lưu mục tiêu:</b> để không đụng tới dữ liệu của phần mềm, mục tiêu được lưu trên trình duyệt của máy này. Muốn dùng ở máy khác hoặc gửi cho người khác thì bấm “Tải tệp mục tiêu” rồi “Nạp tệp mục tiêu” ở máy kia. Việc đối chiếu dựa vào từ khoá trong tên công việc nên chỉ gần đúng.</div>' +
        '<div class="x-info"><b>Căn cứ khoa học:</b> tổng kết 35 năm nghiên cứu của Locke và Latham (2002) cho thấy mục tiêu cụ thể và có độ khó cho kết quả cao hơn mục tiêu dễ hoặc lời dặn “cố gắng hết sức”. Vì vậy mỗi mục tiêu nên nêu rõ sản phẩm, số lượng và thời hạn.</div>';
    },
    after: function () {
      var tb = document.getElementById('ckTbl'), f = document.getElementById('ckFile');
      if (tb) tb.addEventListener('input', function (e) { var el = e.target; if (el.dataset.ck == null) return; var D = draft(); if (D[el.dataset.ck]) D[el.dataset.ck][el.dataset.f] = el.value; });
      if (f) f.addEventListener('change', function () { var file = f.files[0]; if (!file) return; file.text().then(function (txt) { var o = JSON.parse(txt), cur = load(CK), n = 0; Object.keys(o).forEach(function (k) { if (Array.isArray(o[k])) { cur[k] = o[k]; n++; } }); save(CK, cur); X._ckDraft = null; X.toast('Đã nạp mục tiêu của ' + n + ' phiếu.'); X.refresh(); }).catch(function () { X.toast('Tệp không đúng định dạng.', true); }); });
    }
  });
  function draft() { var c = X._ck; if (!X._ckDraft || X._ckDraft.key !== c.pid + '|' + c.uid) X._ckDraft = { key: c.pid + '|' + c.uid, list: goalsOf(c.pid, c.uid) }; return X._ckDraft.list; }
  function commit(list) { var c = X._ck, all = load(CK); list = list.filter(function (g) { return String(g.t || '').trim(); }); if (list.length) all[c.pid + '|' + c.uid] = list; else delete all[c.pid + '|' + c.uid]; X._ckDraft = null; return save(CK, all); }
  X.ACT.ckAdd = function () { var l = draft(); l.push({ t: 'Mục tiêu mới', kw: '' }); var c = X._ck, all = load(CK); all[c.pid + '|' + c.uid] = l; save(CK, all); X._ckDraft = null; X.refresh(); };
  X.ACT.ckDel = function (el) { var l = draft(); l.splice(Number(el.dataset.k), 1); commit(l); X.refresh(); };
  X.ACT.ckSave = function () { if (commit(draft())) X.toast('Đã lưu mục tiêu và đối chiếu lại.'); X.refresh(); };
  X.ACT.ckWho = function (el) { X.P.camket.who = el.dataset.k; X._ckDraft = null; X.refresh().then(function () { window.scrollTo({ top: 0, behavior: 'smooth' }); }); };
  X.ACT.ckExport = function () { X.download('muc-tieu-thang.json', 'application/json', JSON.stringify(load(CK), null, 1)); };

  /* ================= 14. PHIẾU PHẢN HỒI THÁNG ================= */
  function monthStat(list, quota, today) {
    var o = { n: list.length, h: sum(list, function (t) { return t.sh; }), g: 0, sc: 0, lk: 0, ev: 0, dl: 0, ok: 0 };
    list.forEach(function (t) { var c = coef(t); if (c != null) { o.lk++; o.g += t.g; o.sc += t.sc; } if (t.ev) o.ev++; var ot = onTime(t, today); if (ot != null) { o.dl++; o.ok += ot; } });
    o.load = quota ? o.h / quota : 0; o.q = o.g > 0 ? o.sc / o.g : null; o.evr = o.n ? o.ev / o.n : null; o.otr = o.dl ? o.ok / o.dl : null;
    return o;
  }
  X.page('phanhoi', {
    no: 14, cls: 't14', icon: 'doc', title: 'Phiếu phản hồi tháng',
    desc: 'Tự dựng phiếu nhận xét cho từng cán bộ: so với chính người đó các tháng trước, nêu điểm tiến bộ và việc cụ thể cần chú ý. Hướng vào công việc, không xếp hạng người với người.',
    state: { who: '' },
    metric: function (d) { return d.staff.length + ' phiếu có thể dựng'; },
    render: async function (st) {
      var d = await X.data('nam'), today = d.today, ci = d.periods.map(function (p) { return p.id; }).indexOf(X.S.pid);
      var has = {}; d.tasks.forEach(function (t) { if (t.pid === X.S.pid) has[t.u] = 1; });
      if (!d.who[st.who]) st.who = (d.staff.filter(function (s) { return has[s.id]; })[0] || d.staff[0] || {}).id || '';
      var s = d.who[st.who]; if (!s) return '<div class="x-card"><div class="x-empty">Chưa có cán bộ trong phạm vi này.</div></div>';
      var mine = d.tasks.filter(function (t) { return t.u === s.id; }), cur = d.cur, M = d.periods.map(function (p) { return monthStat(mine.filter(function (t) { return t.pid === p.id; }), p.quota, today); }), now = M[ci];
      var prev = M.slice(0, ci).filter(function (m) { return m.n > 0; }), avg = function (f) { var v = prev.map(f).filter(function (x) { return x != null; }); return v.length ? sum(v) / v.length : null; };
      var base = { n: avg(function (m) { return m.n; }), h: avg(function (m) { return m.h; }), q: avg(function (m) { return m.q; }), evr: avg(function (m) { return m.evr; }), otr: avg(function (m) { return m.otr; }) };
      var arrow = function (a, b, tol, goodUp) { if (a == null || b == null) return ['–', 'x-flat', 'chưa có tháng trước để so']; var df = a - b; if (Math.abs(df) <= tol) return ['giữ mức', 'x-flat', 'tương đương các tháng trước']; var up = df > 0; return [(up ? '▲ tăng' : '▼ giảm'), (up === goodUp ? 'x-up' : 'x-down'), '']; };
      var rows = [
        ['Số công việc', num(now.n, 0), base.n != null ? num(base.n, 1) : '–', arrow(now.n, base.n, Math.max(1, (base.n || 0) * 0.1), true)],
        ['Tổng giờ chuẩn', num(now.h) + ' giờ (' + pct(now.load) + ' định mức)', base.h != null ? num(base.h) + ' giờ' : '–', arrow(now.h, base.h, Math.max(4, (base.h || 0) * 0.1), true)],
        ['Hệ số đạt (điểm thực đạt / điểm chuẩn)', now.q != null ? num(now.q, 3) : 'chưa chấm', base.q != null ? num(base.q, 3) : '–', arrow(now.q, base.q, 0.02, true)],
        ['Việc có hạn làm đúng hạn', now.otr != null ? pct(now.otr) + ' (' + now.ok + '/' + now.dl + ')' : 'không có việc ghi hạn', base.otr != null ? pct(base.otr) : '–', arrow(now.otr, base.otr, 0.05, true)],
        ['Việc có minh chứng', now.evr != null ? pct(now.evr) + ' (' + now.ev + '/' + now.n + ')' : '–', base.evr != null ? pct(base.evr) : '–', arrow(now.evr, base.evr, 0.05, true)]
      ];
      var curT = mine.filter(function (t) { return t.pid === X.S.pid; }), low = curT.filter(function (t) { var c = coef(t); return c != null && c < 1 - 1e-6; }).sort(function (a, b) { return coef(a) - coef(b); }), late = curT.filter(function (t) { return onTime(t, today) === 0; }), noEv = curT.filter(function (t) { return !t.ev && t.sh >= 2; }).sort(function (a, b) { return b.sh - a.sh; }), top = curT.slice().sort(function (a, b) { return b.sh - a.sh; }).slice(0, 3);
      var good = [], need = [];
      rows.forEach(function (r) { if (r[3][1] === 'x-up') good.push(r[0] + ' ' + r[3][0].replace(/^. /, '') + ' so với bình quân các tháng trước (' + r[1] + ' so với ' + r[2] + ').'); });
      if (now.q != null && now.q >= 1 - 1e-6 && now.lk >= 3) good.push('Toàn bộ ' + now.lk + ' việc đã chấm đều đạt đủ điểm.');
      if (now.otr === 1 && now.dl >= 2) good.push('Hoàn thành đúng hạn cả ' + now.dl + ' việc có ghi hạn.');
      if (top.length) good.push('Sản phẩm nổi bật: ' + top.map(function (t) { return t.name.slice(0, 80); }).join('; ') + '.');
      low.slice(0, 4).forEach(function (t) { need.push('Việc “' + t.name.slice(0, 90) + '” được chấm hệ số ' + num(coef(t), 2) + ': cùng người phụ trách xem lại yêu cầu của sản phẩm và chỗ cần sửa.'); });
      late.slice(0, 3).forEach(function (t) { need.push('Việc “' + t.name.slice(0, 90) + '” quá hạn ' + fdate(t.dl) + ': trao đổi về nguyên nhân và mốc hoàn thành mới.'); });
      if (noEv.length) need.push('Bổ sung minh chứng cho ' + noEv.length + ' việc từ 2 giờ trở lên, trước hết là “' + noEv[0].name.slice(0, 80) + '”.');
      if (now.load >= d.L.over) need.push('Tổng giờ tháng này bằng ' + pct(now.load) + ' định mức: người phụ trách cân nhắc giãn hoặc chuyển bớt việc tháng tới.');
      if (!curT.length) need.push('Tháng này chưa kê khai công việc nào trên phần mềm.');
      if (now.n && now.lk / now.n < 0.5) need.push('Mới có ' + now.lk + '/' + now.n + ' việc được chấm, nên phần nhận xét về chất lượng còn chưa đầy đủ.');
      var li = function (a, empty) { return a.length ? '<ul style="margin:4px 0 8px 22px;padding:0">' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<p><i>' + empty + '</i></p>'; };
      var mm = Number(String(cur.start).slice(5, 7)), yy = String(cur.start).slice(0, 4), mgrName = d.names[s.managerId] || '';
      var doc = '<div class="x-doc" id="phDoc" contenteditable="true" spellcheck="false">' + orgHead(s.deptName, 'Quảng Trị, ngày&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;tháng&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;năm ' + yy) +
        '<h2>PHIẾU PHẢN HỒI KẾT QUẢ CÔNG VIỆC THÁNG ' + mm + '/' + yy + '</h2><div class="sub">Cán bộ: <b>' + esc(s.name) + '</b>' + (s.title ? ' – ' + esc(s.title) : '') + ' · Người phụ trách: <b>' + esc(mgrName || '……………') + '</b></div>' +
        '<p class="sum"><b>1. Kết quả tháng so với chính đồng chí ở các tháng trước</b> (bình quân ' + prev.length + ' tháng trước trong năm có kê khai)</p><table class="tb"><thead><tr><th>Nội dung</th><th style="width:26%">Tháng ' + mm + '</th><th style="width:20%">Bình quân các tháng trước</th><th style="width:14%">Xu hướng</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td style="text-align:center">' + esc(r[1]) + '</td><td style="text-align:center">' + esc(r[2]) + '</td><td style="text-align:center">' + esc(r[3][0]) + '</td></tr>'; }).join('') + '</tbody></table>' +
        '<p class="sum" style="margin-top:12px"><b>2. Những điểm làm tốt</b></p>' + li(good, 'Chưa đủ số liệu để ghi nhận; người phụ trách bổ sung nhận xét.') +
        '<p class="sum"><b>3. Những việc cụ thể cần chú ý</b></p>' + li(need, 'Tháng này chưa ghi nhận việc nào cần lưu ý về chất lượng, tiến độ, minh chứng.') +
        '<p class="sum"><b>4. Thống nhất cho tháng tới</b></p><p>- Việc ưu tiên: ………………………………………………………………………………………</p><p>- Hỗ trợ cần có từ người phụ trách: ………………………………………………………………</p>' +
        '<table class="sign"><tr><td style="width:50%">CÁN BỘ<br><br><br><br>' + esc(s.name) + '</td><td>NGƯỜI PHỤ TRÁCH<br><br><br><br>' + esc(mgrName) + '</td></tr></table></div>';
      return '<div class="x-bar no-print">' + X.select('who', st.who, d.staff.map(function (x) { return [x.id, x.name + ' · ' + x.deptName + (has[x.id] ? '' : ' (chưa kê tháng này)')]; }), 'Phiếu phản hồi của') + '<span class="x-muted x-small">' + esc(cur.name) + '</span><span class="sp"></span><button class="x-btn" type="button" data-act="phCopy">Sao chép</button><button class="x-btn" type="button" data-act="phWord">Tải Word</button><button class="x-btn pri" type="button" data-act="bcPrint">In / Lưu PDF</button></div>' +
        '<div class="x-info no-print"><b>Vì sao phiếu viết theo cách này:</b> phân tích gộp của Kluger và DeNisi (1996; 607 kết quả, 23.663 quan sát) cho thấy phản hồi nhìn chung làm tăng hiệu suất nhưng hơn một phần ba trường hợp lại làm giảm. Vì vậy phiếu chỉ so cán bộ với chính mình, nêu việc cụ thể và cách làm tiếp, không xếp hạng với người khác. Đây là bản nháp: bấm vào văn bản để sửa trước khi in; nội dung sửa không ghi vào phần mềm.</div>' + doc;
    }
  });
  X.ACT.phWord = function () { docWord('phDoc', 'Phieu phan hoi thang'); };
  X.ACT.phCopy = function () { var el = document.getElementById('phDoc') || document.getElementById('xlDoc'), r = document.createRange(); r.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } s.removeAllRanges(); X.toast(ok ? 'Đã sao chép. Dán vào Word hoặc thư điện tử.' : 'Hãy bôi đen và sao chép bằng tay.', !ok); };

  /* ================= 15. PHIẾU XẾP LOẠI NĂM ================= */
  var XL = 'ld8_xeploai_v1', XLC = 'ld8_xeploai_cfg_v1';
  function cfg() { var c = load(XLC); return { kq: Number(c.kq) || 70, chung: Number(c.chung) || 30, xs: Number(c.xs) || 90, tot: Number(c.tot) || 70, ht: Number(c.ht) || 50 }; }
  function isLeader(s) { return s.reports > 0 || /trưởng|phó|chánh|chủ tịch|giám đốc/i.test(s.title || ''); }
  function yearOf(d, s, C, store) {
    var G = 0, GH = 0, GHQ = 0, GHT = 0, months = [], n = 0, lk = 0;
    d.periods.forEach(function (p) { var o = s.p2[p.id] || {}, ts = d.tasks.filter(function (t) { return t.u === s.id && t.pid === p.id; }); n += ts.length; lk += ts.filter(function (t) { return t.lk; }).length;
      months.push({ p: p, n: ts.length, G: o.G || 0, a: o.G > 0 ? o.GH / o.G : null, b: o.G > 0 ? o.GHQ / o.G : null, c: o.G > 0 ? o.GHT / o.G : null }); G += o.G || 0; GH += o.GH || 0; GHQ += o.GHQ || 0; GHT += o.GHT || 0; });
    var r = { s: s, months: months, n: n, lk: lk, G: G, a: G > 0 ? GH / G : null, b: G > 0 ? GHQ / G : null, c: G > 0 ? GHT / G : null, leader: isLeader(s) }, k = store[d.year + '|' + s.id] || {};
    r.in = { chung: k.chung, d: k.d, dd: k.dd, e: k.e };
    var parts = [r.a, r.b, r.c], pctOf = function (v) { return v === '' || v == null || isNaN(Number(v)) ? null : Math.max(0, Math.min(100, Number(v))) / 100; };
    if (r.leader) parts = parts.concat([pctOf(k.d), pctOf(k.dd), pctOf(k.e)]);
    r.full = parts.every(function (x) { return x != null; });
    r.kq = r.full ? sum(parts) / parts.length * C.kq : null;
    r.chung = k.chung === '' || k.chung == null || isNaN(Number(k.chung)) ? null : Math.max(0, Math.min(C.chung, Number(k.chung)));
    r.tong = r.kq != null && r.chung != null ? r.kq + r.chung : null;
    r.muc = r.tong == null ? null : r.tong >= C.xs ? ['Hoàn thành xuất sắc nhiệm vụ', 'green'] : r.tong >= C.tot ? ['Hoàn thành tốt nhiệm vụ', 'blue'] : r.tong >= C.ht ? ['Hoàn thành nhiệm vụ', 'amber'] : ['Không hoàn thành nhiệm vụ', 'red'];
    return r;
  }
  X.page('xeploai', {
    no: 15, cls: 't15', icon: 'people', title: 'Phiếu xếp loại năm',
    desc: 'Tính sẵn điểm kết quả thực hiện nhiệm vụ cả năm từ số lượng, chất lượng, tiến độ của 12 tháng; lãnh đạo nhập điểm tiêu chí chung, trang ra tổng điểm, mức xếp loại và phiếu in cho từng cán bộ.',
    state: { who: '', view: 'bang' },
    metric: function (d) { return 'Hạn xếp loại: trước 15/12'; },
    render: async function (st) {
      var d = await X.data('nam'), C = cfg(), store = load(XL); d.year = String(X.period().startDate).slice(0, 4);
      var R = d.staff.map(function (s) { return yearOf(d, s, C, store); });
      X._xl = { year: d.year };
      var inp = function (r, f, max, ph) { return '<input class="x-in" type="number" min="0" max="' + max + '" step="0.5" data-xl="' + esc(r.s.id) + '" data-f="' + f + '" value="' + (r.in[f] == null ? '' : esc(r.in[f])) + '" placeholder="' + ph + '">'; };
      var done = R.filter(function (r) { return r.tong != null; }), cnt = {}; done.forEach(function (r) { cnt[r.muc[0]] = (cnt[r.muc[0]] || 0) + 1; });
      var cover = sum(R, function (r) { return r.n; }), coverLk = sum(R, function (r) { return r.lk; });
      var tbl = '<div class="x-tw"><table class="x-tbl" id="xlTbl"><thead><tr><th>Cán bộ</th><th class="num">Việc cả năm</th><th class="num">Đã chấm</th><th class="num">a<br><small>số lượng</small></th><th class="num">b<br><small>chất lượng</small></th><th class="num">c<br><small>tiến độ</small></th><th class="c">d · đ · e<br><small>(lãnh đạo, %)</small></th><th class="num">Điểm kết quả<br><small>tối đa ' + C.kq + '</small></th><th class="c">Tiêu chí chung<br><small>tối đa ' + C.chung + '</small></th><th class="num">Tổng điểm</th><th>Mức xếp loại</th><th class="no-print"></th></tr></thead><tbody>' + R.map(function (r) {
        return '<tr><td class="nw"><b>' + esc(r.s.name) + '</b><br><small>' + esc(r.s.title || 'Cán bộ') + ' · ' + esc(r.s.deptName.length > 30 ? r.s.deptName.slice(0, 29) + '…' : r.s.deptName) + '</small></td><td class="num">' + r.n + '</td><td class="num ' + (r.n && r.lk / r.n < 0.7 ? 'hot' : '') + '">' + (r.n ? pct(r.lk / r.n) : '–') + '</td><td class="num">' + (r.a != null ? pct(r.a, 1) : '–') + '</td><td class="num">' + (r.b != null ? pct(r.b, 1) : '–') + '</td><td class="num">' + (r.c != null ? pct(r.c, 1) : '–') + '</td><td class="c nw">' + (r.leader ? inp(r, 'd', 100, 'd') + ' ' + inp(r, 'dd', 100, 'đ') + ' ' + inp(r, 'e', 100, 'e') : '<span class="x-muted">không áp dụng</span>') + '</td><td class="num x-b">' + (r.kq != null ? num(r.kq, 2) : '<span class="x-muted">thiếu số liệu</span>') + '</td><td class="c">' + inp(r, 'chung', C.chung, '0–' + C.chung) + '</td><td class="num x-b">' + (r.tong != null ? num(r.tong, 2) : '–') + '</td><td>' + (r.muc ? X.chip(r.muc[0], r.muc[1]) : '<span class="x-muted">chưa đủ điểm</span>') + '</td><td class="no-print"><button class="x-btn" type="button" data-act="xlWho" data-k="' + esc(r.s.id) + '">Phiếu</button></td></tr>';
      }).join('') + '</tbody></table></div>';
      var cfgBar = '<div class="x-bar no-print" style="padding:12px 14px 0;margin:0"><label>Điểm kết quả tối đa<input class="x-in" type="number" data-xc="kq" value="' + C.kq + '"></label><label>Tiêu chí chung tối đa<input class="x-in" type="number" data-xc="chung" value="' + C.chung + '"></label><label>Xuất sắc từ<input class="x-in" type="number" data-xc="xs" value="' + C.xs + '"></label><label>Tốt từ<input class="x-in" type="number" data-xc="tot" value="' + C.tot + '"></label><label>Hoàn thành từ<input class="x-in" type="number" data-xc="ht" value="' + C.ht + '"></label><span class="sp"></span><button class="x-btn" type="button" data-act="xlCsv">Xuất Excel (CSV)</button><button class="x-btn pri" type="button" data-act="xlSave">Lưu điểm đã nhập và tính lại</button></div><div style="height:12px"></div>';
      X._xlRows = R; X._xlCfg = C;
      // phiếu cá nhân
      var docHtml = '';
      if (st.who && d.who[st.who]) {
        var r = R.filter(function (x) { return x.s.id === st.who; })[0], s = r.s;
        docHtml = '<div class="x-bar no-print" id="xlDocBar"><b>Phiếu của ' + esc(s.name) + '</b><span class="sp"></span><button class="x-btn" type="button" data-act="phCopy">Sao chép</button><button class="x-btn" type="button" data-act="xlWord">Tải Word</button><button class="x-btn pri" type="button" data-act="bcPrint">In / Lưu PDF</button><button class="x-btn" type="button" data-act="xlClose">Đóng phiếu</button></div>' +
          '<div class="x-doc" id="xlDoc" contenteditable="true" spellcheck="false">' + orgHead(s.deptName, 'Quảng Trị, ngày&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;tháng 12 năm ' + d.year) + '<h2>PHIẾU THEO DÕI, ĐÁNH GIÁ, XẾP LOẠI CHẤT LƯỢNG NĂM ' + d.year + '</h2><div class="sub">Họ và tên: <b>' + esc(s.name) + '</b> · Chức vụ, chức danh: ' + esc(s.title || '……………') + ' · Đơn vị: ' + esc(s.deptName) + '</div>' +
          '<p class="sum"><b>I. Kết quả thực hiện nhiệm vụ theo từng tháng</b> (lấy từ phần mềm KPI; a, b, c là tỷ lệ về số lượng, chất lượng, tiến độ)</p><table class="tb"><thead><tr><th>Tháng</th><th>Số việc</th><th>Điểm chuẩn đã chấm</th><th>a – số lượng</th><th>b – chất lượng</th><th>c – tiến độ</th></tr></thead><tbody>' + r.months.map(function (m) { return '<tr><td style="text-align:center">' + esc(m.p.name.replace(/^Tháng\s*/i, '')) + '</td><td style="text-align:center">' + (m.n || '–') + '</td><td style="text-align:center">' + (m.G ? num(m.G, 2) : '–') + '</td><td style="text-align:center">' + (m.a != null ? pct(m.a, 1) : '–') + '</td><td style="text-align:center">' + (m.b != null ? pct(m.b, 1) : '–') + '</td><td style="text-align:center">' + (m.c != null ? pct(m.c, 1) : '–') + '</td></tr>'; }).join('') +
          '<tr class="sec"><td style="text-align:center">Cả năm</td><td style="text-align:center">' + r.n + '</td><td style="text-align:center">' + num(r.G, 2) + '</td><td style="text-align:center">' + (r.a != null ? pct(r.a, 1) : '–') + '</td><td style="text-align:center">' + (r.b != null ? pct(r.b, 1) : '–') + '</td><td style="text-align:center">' + (r.c != null ? pct(r.c, 1) : '–') + '</td></tr></tbody></table>' +
          '<p class="sum" style="margin-top:12px"><b>II. Tính điểm</b></p><table class="tb"><tbody><tr><td>1. Điểm tiêu chí kết quả thực hiện nhiệm vụ (tối đa ' + C.kq + ' điểm) = ' + (r.leader ? '(a + b + c + d + đ + e) / 6' : '(a + b + c) / 3') + ' × ' + C.kq + '</td><td style="width:18%;text-align:center"><b>' + (r.kq != null ? num(r.kq, 2) : '………') + '</b></td></tr>' + (r.leader ? '<tr><td>&nbsp;&nbsp;&nbsp;Trong đó d, đ, e (kết quả lĩnh vực phụ trách; khả năng tổ chức triển khai; năng lực tập hợp, đoàn kết): ' + [r.in.d, r.in.dd, r.in.e].map(function (v) { return v == null || v === '' ? '……' : v + '%'; }).join(' · ') + '</td><td></td></tr>' : '') +
          '<tr><td>2. Điểm tiêu chí chung (tối đa ' + C.chung + ' điểm)</td><td style="text-align:center"><b>' + (r.chung != null ? num(r.chung, 2) : '………') + '</b></td></tr><tr class="sec"><td>Tổng điểm (thang 100)</td><td style="text-align:center">' + (r.tong != null ? num(r.tong, 2) : '………') + '</td></tr><tr class="sec"><td>Mức xếp loại theo điểm</td><td style="text-align:center">' + (r.muc ? esc(r.muc[0]) : '………') + '</td></tr></tbody></table>' +
          '<p class="sum" style="margin-top:12px"><b>III. Quy trình xếp loại</b></p><table class="tb"><thead><tr><th style="width:34%">Bước</th><th>Ý kiến, mức xếp loại</th><th style="width:22%">Ký, ghi rõ họ tên</th></tr></thead><tbody><tr><td>1. Cá nhân tự đánh giá, xếp loại</td><td style="height:54px"></td><td></td></tr><tr><td>2. Cấp trên trực tiếp thẩm định, đề xuất</td><td style="height:54px"></td><td></td></tr><tr><td>3. Cấp có thẩm quyền quyết định</td><td style="height:54px"></td><td></td></tr></tbody></table>' +
          '<p style="margin-top:10px"><i>Ghi chú: ' + r.lk + '/' + r.n + ' việc trong năm đã được chấm; các việc chưa chấm chưa được tính vào a, b, c.</i></p></div>';
      }
      return '<div class="x-grid c4">' + X.stat('Cán bộ trong phạm vi', R.length, 'Năm ' + d.year + ' · ' + d.periods.length + ' kỳ') + X.stat('Đã đủ điểm để xếp loại', done.length + '/' + R.length, 'cần nhập điểm tiêu chí chung', done.length === R.length ? 'green' : 'amber') + X.stat('Việc cả năm đã được chấm', cover ? pct(coverLk / cover) : '–', num(coverLk, 0) + '/' + num(cover, 0) + ' việc', cover && coverLk / cover >= 0.9 ? 'green' : 'red') + X.stat('Hoàn thành xuất sắc', (cnt['Hoàn thành xuất sắc nhiệm vụ'] || 0) + (done.length ? ' (' + pct((cnt['Hoàn thành xuất sắc nhiệm vụ'] || 0) / done.length) + ')' : ''), 'trong số đã đủ điểm') + '</div>' +
        '<div class="x-note"><b>Cần anh/chị xác nhận trước khi dùng chính thức:</b> trang tính theo cấu trúc của Nghị định 335/2025/NĐ-CP mà em tra cứu được: kết quả thực hiện nhiệm vụ tối đa 70 điểm, công chức không giữ chức vụ tính (a + b + c)/3, lãnh đạo quản lý tính (a + b + c + d + đ + e)/6; tiêu chí chung tối đa 30 điểm; từ 90 điểm là hoàn thành xuất sắc. Ngưỡng của ba mức còn lại (70, 50) là số tạm, sửa được ở thanh bên dưới. Cơ quan trong hệ thống Mặt trận còn phải theo Quy định 366-QĐ/TW; mẫu phiếu chính thức và tỷ lệ khống chế mức xuất sắc cần lấy theo văn bản và hướng dẫn hiện hành.' + (cover && coverLk / cover < 0.9 ? ' <b>Hiện mới ' + pct(coverLk / cover) + ' việc cả năm được chấm</b>, nên a, b, c chưa phản ánh đủ; cần chấm xong trước khi chốt.' : '') + '</div>' +
        X.card('Bảng tính điểm và mức xếp loại năm ' + d.year, cfgBar + tbl, { np: true, tag: R.length + ' cán bộ' }) + (docHtml ? '<div style="height:16px"></div>' + docHtml : '') +
        '<div class="x-info" style="margin-top:16px"><b>Cách tính:</b> a, b, c lấy từ kết quả lãnh đạo đã chấm cả năm trên phần mềm (tổng điểm chuẩn nhân hệ số hoàn thành, chất lượng, tiến độ chia tổng điểm chuẩn), đúng cách phần mềm đang tính KPI ở PP2. Điểm tiêu chí chung và các tỷ lệ d, đ, e do lãnh đạo nhập; để không đụng tới dữ liệu phần mềm, các điểm này lưu trên trình duyệt của máy đang dùng. Quy trình ba bước ở phiếu in theo Quy định 366-QĐ/TW.</div>';
    },
    after: function () {
      var b = document.getElementById('xlDocBar'); if (b && X._xlScroll) { X._xlScroll = false; b.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }
  });
  function xlCollect() {
    var store = load(XL), y = X._xl.year;
    [].forEach.call(document.querySelectorAll('#xlTbl input[data-xl]'), function (i) { var k = y + '|' + i.dataset.xl, o = store[k] || (store[k] = {}); o[i.dataset.f] = i.value === '' ? '' : Number(i.value); });
    var c = {}; [].forEach.call(document.querySelectorAll('input[data-xc]'), function (i) { c[i.dataset.xc] = Number(i.value) || ''; });
    return save(XL, store) && save(XLC, c);
  }
  X.ACT.xlSave = function () { if (xlCollect()) X.toast('Đã lưu điểm và tính lại mức xếp loại.'); X.refresh(); };
  X.ACT.xlWho = function (el) { xlCollect(); X.P.xeploai.who = el.dataset.k; X._xlScroll = true; X.refresh(); };
  X.ACT.xlClose = function () { X.P.xeploai.who = ''; X.refresh(); };
  X.ACT.xlWord = function () { docWord('xlDoc', 'Phieu xep loai nam'); };
  X.ACT.xlCsv = function () {
    var R = X._xlRows || [], C = X._xlCfg;
    X.csv('xep-loai-nam.csv', ['Cán bộ', 'Chức danh', 'Phòng/Ban', 'Việc cả năm', 'Việc đã chấm', 'a số lượng (%)', 'b chất lượng (%)', 'c tiến độ (%)', 'd (%)', 'đ (%)', 'e (%)', 'Điểm kết quả (tối đa ' + C.kq + ')', 'Tiêu chí chung (tối đa ' + C.chung + ')', 'Tổng điểm', 'Mức xếp loại'], R.map(function (r) {
      var p = function (v) { return v == null ? '' : Math.round(v * 1000) / 10; };
      return [r.s.name, r.s.title, r.s.deptName, r.n, r.lk, p(r.a), p(r.b), p(r.c), r.leader ? r.in.d : '', r.leader ? r.in.dd : '', r.leader ? r.in.e : '', r.kq == null ? '' : Math.round(r.kq * 100) / 100, r.chung == null ? '' : r.chung, r.tong == null ? '' : Math.round(r.tong * 100) / 100, r.muc ? r.muc[0] : ''];
    }));
  };

  X.start();
})(window.LD8);
