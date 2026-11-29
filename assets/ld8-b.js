/* KPI LÃNH ĐẠO – chức năng 4 (KPI không cần kê khai) và 5 (Gắn việc với mục tiêu). */
(function (X) {
  'use strict';
  var esc = X.esc, num = X.num, pct = X.pct, sum = X.sum, fdate = X.fdate, plain = X.plain;

  /* ================= 4. KPI KHÔNG CẦN KÊ KHAI ================= */
  var XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  var BOOK = { docs: [], file: '', kind: 'di', cols: {}, err: '' };
  // Thể loại văn bản đi -> mã sản phẩm đề xuất (mức thấp nhất của từng loại; lãnh đạo, cán bộ nâng mức khi kê thật)
  var KIND_CODE = [[/công văn/, 'CV08'], [/kế hoạch/, 'KH01'], [/báo cáo/, 'BC02'], [/thông báo/, 'TB01'], [/quyết định/, 'QĐ01'], [/giấy mời|thư mời/, 'GM01'], [/tờ trình/, 'TTr01'], [/chương trình/, 'CTr01'], [/hướng dẫn/, 'HD01'], [/biên bản/, 'BB01'], [/nghị quyết/, 'NQ02'], [/quy chế/, 'QC01'], [/quy định/, 'QiĐ01'], [/uỷ quyền|ủy quyền/, 'GUQ01']];
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve();
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = XLSX_URL; s.onload = function () { res(); }; s.onerror = function () { rej(new Error('Không tải được thư viện đọc tệp Excel (cần mạng Internet). Kiểm tra mạng rồi thử lại.')); }; document.head.appendChild(s); });
  }
  function isoDate(v) {
    if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
    var s = String(v == null ? '' : v).trim(), m = s.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
    if (/^\d{5}(\.\d+)?$/.test(s)) { var d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 864e5); return d.toISOString().slice(0, 10); }
    return '';
  }
  function parseBook(buf, name) {
    var wb = window.XLSX.read(buf, { type: 'array' }), best = null;
    wb.SheetNames.forEach(function (sn) {
      var rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' });
      for (var i = 0; i < Math.min(rows.length, 40); i++) {
        var hd = rows[i].map(function (c) { return plain(c); });
        if (hd.some(function (c) { return /trich yeu|noi dung van ban/.test(c); })) { if (!best || rows.length > best.rows.length) best = { rows: rows, at: i, hd: hd }; break; }
      }
    });
    if (!best) throw new Error('Không tìm thấy dòng tiêu đề có cột “Trích yếu” trong tệp. Hãy dùng tệp “Báo cáo danh sách văn bản” xuất từ Hệ thống điều hành tác nghiệp.');
    var find = function (re, not) { for (var i = 0; i < best.hd.length; i++) if (re.test(best.hd[i]) && !(not && not.test(best.hd[i]))) return i; return -1; };
    var c = { trich: find(/trich yeu|noi dung van ban/), so: find(/ky hieu|so van ban|so den|so di/), loai: find(/the loai|loai van ban|hinh thuc/), ngay: find(/ngay (tao|ban hanh|van ban|ky|den|nhan)|^ngay/), ky: find(/nguoi ky/), cq: find(/co quan|noi gui|noi ban hanh|don vi (gui|ban hanh|soan)/), yk: find(/y kien|but phe|chi dao|xu ly|chuyen/), nguoi: find(/nguoi (soan|xu ly|nhan|thuc hien)|chuyen vien|can bo/) };
    var docs = [];
    best.rows.slice(best.at + 1).forEach(function (r) {
      var trich = String(r[c.trich] || '').replace(/\s+/g, ' ').trim(); if (!trich) return;
      var g = function (k) { return c[k] >= 0 ? String(r[c[k]] || '').replace(/\s+/g, ' ').trim() : ''; };
      docs.push({ trich: trich, so: g('so'), loai: g('loai'), date: isoDate(c.ngay >= 0 ? r[c.ngay] : ''), ky: g('ky'), cq: g('cq'), yk: g('yk'), nguoi: g('nguoi') });
    });
    if (!docs.length) throw new Error('Tệp không có dòng văn bản nào.');
    BOOK.docs = docs; BOOK.file = name; BOOK.cols = c; BOOK.err = '';
    BOOK.kind = c.cq >= 0 || c.yk >= 0 || /\bden\b/.test(plain(name)) ? 'den' : 'di';
  }
  function tokens(s) { return plain(s).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(function (w) { return w.length > 1 && !/^(ve|viec|va|cua|cac|cho|tai|ngay|thang|nam|so|vv|v)$/.test(w); }); }
  function similar(a, b) { if (a.length < 4 || b.length < 4) return 0; var m = {}, c = 0; a.forEach(function (w) { m[w] = 1; }); b.forEach(function (w) { if (m[w]) { c++; m[w] = 0; } }); return c >= 4 ? c / Math.min(a.length, b.length) : 0; }
  X.page('tudong', {
    no: 4, cls: 't4', icon: 'bolt', title: 'KPI không cần kê khai',
    desc: 'Nạp sổ văn bản đi, đến xuất từ hệ thống điều hành; trang tự đối chiếu với việc đã kê, chỉ ra văn bản chưa được tính và đề xuất sẵn dòng kê khai để cán bộ chỉ việc xác nhận.',
    state: { who: '', kw: '', kind: '', den: '0.5', show: 'chua' },
    metric: function () { return BOOK.docs.length ? BOOK.docs.length + ' văn bản đã nạp' : 'Nạp sổ văn bản'; },
    render: async function (st) {
      var d = await X.data('nam'), cat = await X.catalog();
      if (!d.who[st.who]) st.who = (d.staff[0] || {}).id || '';
      var kind = st.kind || BOOK.kind, person = d.who[st.who];
      var drop = '<label class="x-drop" id="tdDrop"><b>' + (BOOK.docs.length ? 'Đã nạp: ' + esc(BOOK.file) + ' – ' + num(BOOK.docs.length, 0) + ' văn bản. Bấm để nạp tệp khác.' : 'Bấm để chọn hoặc kéo thả tệp sổ văn bản (.xls, .xlsx)') + '</b><span class="x-small">Tệp “Báo cáo danh sách văn bản” đi hoặc đến, xuất từ Hệ thống điều hành tác nghiệp. Tệp chỉ được đọc ngay trong trình duyệt này, không gửi lên máy chủ nào.</span><input type="file" id="tdFile" accept=".xls,.xlsx,.csv"></label>' + (BOOK.err ? '<div class="x-note" style="margin-top:12px"><b>Không đọc được tệp.</b> ' + esc(BOOK.err) + '</div>' : '');
      var steps = '<ol class="x-steps"><li>Nạp sổ văn bản đi hoặc đến của cơ quan.</li><li>Chọn cán bộ và gõ từ khoá nhận diện văn bản của người đó (tên trong ý kiến chuyển, lĩnh vực phụ trách).</li><li>Trang đối chiếu với các việc cán bộ đã kê trong năm theo số ký hiệu và trích yếu.</li><li>Tải bảng đề xuất về Excel, cán bộ rà lại rồi dán vào trang kê khai.</li></ol>';
      if (!BOOK.docs.length) return '<div class="x-grid c21">' + X.card('Bước 1. Nạp sổ văn bản', drop) + X.card('Cách dùng', steps) + '</div>' +
        '<div class="x-info"><b>Vì sao nên làm:</b> phần lớn sản phẩm của cán bộ tham mưu đã có dấu vết trong sổ văn bản đi, đến. Thay vì gõ lại từng dòng, hệ thống đề xuất sẵn và cán bộ chỉ xác nhận; lãnh đạo cũng thấy ngay văn bản nào đã phát hành mà chưa được tính KPI. Trang này không tự ghi vào phiếu của ai.</div>';
      // lọc theo năm của kỳ và theo từ khoá
      var per = {}; d.periods.forEach(function (p) { per[p.start.slice(0, 7)] = p; });
      var kws = st.kw.split(/[,;]/).map(plain).filter(Boolean), outYear = 0, noDate = 0;
      var docs = BOOK.docs.filter(function (x) { if (!x.date) { noDate++; return false; } if (!per[x.date.slice(0, 7)]) { outYear++; return false; } return true; });
      var rel = docs.filter(function (x) { if (!kws.length) return true; var hay = plain(x.trich + ' | ' + x.yk + ' | ' + x.nguoi + ' | ' + x.ky + ' | ' + x.cq + ' | ' + x.so); return kws.some(function (k) { return hay.indexOf(k) >= 0; }); });
      // đối chiếu với việc đã kê của cán bộ
      var mine = d.tasks.filter(function (t) { return t.u === st.who; }).map(function (t) { return { t: t, p: plain(t.name).replace(/\s+/g, ''), tok: tokens(t.name) }; });
      var denH = Number(st.den) || 0.5, K01 = cat.map.K01;
      var rows = rel.map(function (x) {
        var so = plain(x.so).replace(/\s+/g, ''), hit = null, stt = 'chua';
        if (so.length >= 5 && /\d/.test(so)) hit = mine.filter(function (m) { return m.p.indexOf(so) >= 0; })[0];
        if (hit) stt = 'da';
        else { var tk = tokens(x.trich), best = 0; mine.forEach(function (m) { var s = similar(tk, m.tok); if (s > best) { best = s; hit = m; } }); if (best >= 0.75) stt = 'gan'; else hit = null; }
        var code, qty, name;
        if (kind === 'den') { code = 'K01'; qty = denH; name = 'Đọc, nghiên cứu, tham mưu xử lý văn bản đến' + (x.so ? ' số ' + x.so : '') + ': ' + x.trich; }
        else { var lo = plain(x.loai || x.trich), km = KIND_CODE.filter(function (k) { return k[0].test((x.loai || '').toLowerCase()) || new RegExp('^' + plain(k[0].source.split('|')[0])).test(lo); })[0]; code = km && cat.map[km[1]] ? km[1] : 'K01'; qty = 1; name = 'Tham mưu ' + (x.loai ? x.loai.toLowerCase() + ': ' : '') + x.trich; }
        var c = cat.map[code] || K01 || { point: 0, hours: 1, name: '', type: '', purpose: '' };
        return { x: x, stt: stt, hit: hit ? hit.t : null, code: code, qty: qty, name: name, c: c, h: (c.hours || 0) * qty, pt: (c.point || 0) * qty, mc: (x.so ? 'Số ' + x.so + ' ' : '') + 'ngày ' + fdate(x.date) };
      }).sort(function (a, b) { return a.x.date.localeCompare(b.x.date); });
      X._td = { rows: rows, person: person };
      var cnt = { chua: 0, gan: 0, da: 0 }; rows.forEach(function (r) { cnt[r.stt]++; });
      var miss = rows.filter(function (r) { return r.stt === 'chua'; }), view = st.show === 'all' ? rows : rows.filter(function (r) { return r.stt === st.show; });
      var STT = { chua: ['Chưa kê', 'red'], gan: ['Có thể đã kê', 'amber'], da: ['Đã kê', 'green'] };
      var byM = {}; miss.forEach(function (r) { var k = r.x.date.slice(0, 7); (byM[k] || (byM[k] = { n: 0, h: 0, pt: 0 })); byM[k].n++; byM[k].h += r.h; byM[k].pt += r.pt; });
      var months = d.periods.map(function (p) { var o = byM[p.start.slice(0, 7)] || { n: 0, h: 0, pt: 0 }; return { name: p.short, sub: o.n + ' văn bản · ' + num(o.pt, 2) + ' điểm chuẩn', v: o.h, label: num(o.h) + ' giờ' }; });
      var table = !view.length ? '<div class="x-empty">Không có văn bản nào ở mục này.</div>' : '<div class="x-tw"><table class="x-tbl"><thead><tr><th>Ngày</th><th>Số ký hiệu</th><th>Trích yếu</th><th>' + (kind === 'den' ? 'Cơ quan gửi / ý kiến' : 'Thể loại / người ký') + '</th><th>Đối chiếu</th><th>Đề xuất kê khai</th><th class="num">Giờ</th><th class="num">Điểm</th></tr></thead><tbody>' + view.slice(0, 300).map(function (r) {
        return '<tr><td class="nw">' + fdate(r.x.date) + '</td><td class="nw">' + esc(r.x.so || '–') + '</td><td>' + esc(r.x.trich) + '</td><td><small>' + esc(kind === 'den' ? [r.x.cq, r.x.yk].filter(Boolean).join(' · ') : [r.x.loai, r.x.ky].filter(Boolean).join(' · ')) + '</small></td><td>' + X.chip(STT[r.stt][0], STT[r.stt][1]) + (r.hit ? '<br><small>' + esc(r.hit.name.slice(0, 90)) + '</small>' : '') + '</td><td><b>' + esc(r.code) + '</b> <small>' + esc((r.c.name || '').split('\n')[0]) + (r.qty !== 1 ? ' × ' + num(r.qty, 2) : '') + '</small></td><td class="num">' + num(r.h) + '</td><td class="num">' + num(r.pt, 3) + '</td></tr>';
      }).join('') + '</tbody></table></div>' + (view.length > 300 ? '<p class="x-muted x-small" style="padding:8px 14px">Đang hiện 300/' + view.length + ' dòng; tệp Excel tải về có đủ.</p>' : '');
      return '<div class="x-grid c21">' + X.card('Bước 1. Sổ văn bản đã nạp', drop + '<p class="x-muted x-small" style="margin-top:10px">Nhận dạng: sổ văn bản <b>' + (BOOK.kind === 'den' ? 'đến' : 'đi') + '</b>; ' + num(docs.length, 0) + ' văn bản thuộc các kỳ của năm đang xem' + (outYear ? ', ' + outYear + ' văn bản ngoài năm' : '') + (noDate ? ', ' + noDate + ' văn bản không đọc được ngày' : '') + '.</p>') + X.card('Cách dùng', steps) + '</div>' +
        X.card('Bước 2. Chọn cán bộ và cách nhận diện văn bản', '<div class="x-bar" style="margin:0">' + X.select('who', st.who, d.staff.map(function (s) { return [s.id, s.name + ' · ' + s.deptName]; }), 'Cán bộ') +
          '<label>Từ khoá nhận diện (cách nhau dấu phẩy)<input type="text" data-set="kw" value="' + esc(st.kw) + '" placeholder="ví dụ: ' + esc(person ? X.shortName(person.name).split(' ').pop() : 'Nhung') + ', chuyển đổi số" style="min-width:320px"></label>' +
          X.select('kind', kind, [['di', 'Sổ văn bản đi'], ['den', 'Sổ văn bản đến']], 'Loại sổ') + (kind === 'den' ? X.select('den', st.den, [['0.17', '10 phút/văn bản (tiếp nhận, chuyển)'], ['0.5', '30 phút/văn bản (nghiên cứu, theo dõi)'], ['1', '1 giờ/văn bản (tham mưu xử lý)']], 'Định mức cho văn bản đến') : '') + '</div>' +
          '<p class="x-muted x-small" style="margin-top:10px">' + (kws.length ? 'Tìm thấy <b>' + rel.length + '</b> văn bản có từ khoá trong trích yếu, ý kiến chuyển, người ký hoặc cơ quan gửi.' : '<b>Chưa gõ từ khoá nên đang lấy toàn bộ ' + rel.length + ' văn bản của sổ.</b> Sổ văn bản không ghi người soạn thảo, vì vậy cần từ khoá để nhận ra văn bản của cán bộ đang chọn.') + ' Đã đối chiếu với ' + mine.length + ' việc cán bộ kê trong năm.</p>') + '<div style="height:16px"></div>' +
        '<div class="x-grid c4">' + X.stat('Văn bản liên quan', num(rows.length, 0), esc(person ? person.name : '')) + X.stat('Đã kê khai', num(cnt.da, 0), 'khớp số ký hiệu', 'green') + X.stat('Có thể đã kê', num(cnt.gan, 0), 'trích yếu gần giống, cần xem', cnt.gan ? 'amber' : '') + X.stat('Chưa được tính KPI', num(cnt.chua, 0), num(sum(miss, function (r) { return r.h; })) + ' giờ · ' + num(sum(miss, function (r) { return r.pt; }), 2) + ' điểm chuẩn', cnt.chua ? 'red' : 'green') + '</div>' +
        '<div class="x-grid c12">' + X.card('Văn bản chưa kê theo tháng', X.hbars(months, { color: '#06b6d4' })) +
        X.card('Bước 3. Kết quả đối chiếu và dòng đề xuất', '<div class="x-bar" style="padding:12px 14px 0;margin:0">' + X.seg('show', st.show, [['chua', 'Chưa kê (' + cnt.chua + ')'], ['gan', 'Có thể đã kê (' + cnt.gan + ')'], ['da', 'Đã kê (' + cnt.da + ')'], ['all', 'Tất cả']]) + '<span class="sp"></span><button class="x-btn pri" type="button" data-act="tdExcel">Tải bảng đề xuất (Excel)</button></div><div style="height:12px"></div>' + table, { np: true, tag: view.length + ' văn bản' }) + '</div>' +
        '<div class="x-note"><b>Lưu ý khi dùng:</b> mã sản phẩm đề xuất lấy mức thấp nhất của từng thể loại văn bản, cán bộ và người phụ trách cần nâng mức cho đúng độ khó thực tế. Đối chiếu dựa trên số ký hiệu và trích yếu nên có thể sót hoặc thừa; bảng tải về là bản đề xuất để cán bộ xác nhận, không tự ghi vào phiếu.</div>';
    },
    after: function () {
      var inp = document.getElementById('tdFile'), drop = document.getElementById('tdDrop');
      if (!inp) return;
      var take = function (f) {
        if (!f) return;
        X.toast('Đang đọc tệp ' + f.name + '…');
        loadXlsx().then(function () { return f.arrayBuffer(); }).then(function (buf) { parseBook(new Uint8Array(buf), f.name); X.P.tudong.kind = ''; X.toast('Đã đọc ' + BOOK.docs.length + ' văn bản.'); X.refresh(); })
          .catch(function (e) { BOOK.err = e.message || String(e); X.toast(BOOK.err, true); X.refresh(); });
      };
      inp.addEventListener('change', function () { take(inp.files[0]); });
      ['dragover', 'dragenter'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
      ['dragleave', 'drop'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.remove('over'); if (n === 'drop') take(e.dataTransfer.files[0]); }); });
    }
  });
  X.ACT.tdExcel = function () {
    var o = X._td; if (!o || !window.XLSX) return;
    var miss = o.rows.filter(function (r) { return r.stt !== 'da'; });
    if (!miss.length) return X.toast('Không có văn bản nào cần đề xuất.', true);
    var aoa = [['Nội dung công việc', 'Ngày thực hiện', 'Loại sản phẩm', 'Mục đích', 'Tên sản phẩm', 'Mã', 'Số lượng', 'Giờ chuẩn', 'Điểm chuẩn', 'Minh chứng', 'Đối chiếu', 'Việc đã kê gần giống']].concat(miss.map(function (r) {
      return [r.name, fdate(r.x.date), r.c.type || '', r.c.purpose || '', r.c.name || '', r.code, r.qty, Math.round(r.h * 100) / 100, Math.round(r.pt * 1e4) / 1e4, r.mc, r.stt === 'gan' ? 'Có thể đã kê – cần xem' : 'Chưa kê', r.hit ? r.hit.name : ''];
    }));
    var ws = window.XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 70 }, { wch: 12 }, { wch: 16 }, { wch: 22 }, { wch: 44 }, { wch: 8 }, { wch: 9 }, { wch: 9 }, { wch: 10 }, { wch: 30 }, { wch: 20 }, { wch: 50 }];
    var wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, ws, 'De xuat ke khai');
    window.XLSX.writeFile(wb, 'De xuat ke khai KPI - ' + (o.person ? o.person.name : 'can bo') + '.xlsx');
  };

  /* ================= 5. GẮN VIỆC VỚI MỤC TIÊU ================= */
  var GOAL_KEY = 'ld8_goals_v1';
  var GOAL_DEFAULT = [
    { name: 'Chuyển đổi số, cải cách hành chính', kw: 'chuyển đổi số, kpi, phần mềm, số hoá, số hóa, cơ sở dữ liệu, trực tuyến, an ninh mạng, bình dân học vụ số, thủ tục hành chính' },
    { name: 'Giám sát, phản biện xã hội, dân chủ cơ sở', kw: 'giám sát, phản biện, dân chủ, góp ý dự thảo, tham gia ý kiến, tiếp xúc cử tri, kiến nghị, khiếu nại, tố cáo' },
    { name: 'Vận động, an sinh xã hội', kw: 'vì người nghèo, cứu trợ, nhà ở, nhà tạm, an sinh, ủng hộ, hỗ trợ, đại đoàn kết, khu dân cư, nông thôn mới, cuộc vận động' },
    { name: 'Tổ chức, cán bộ, tổ chức thành viên', kw: 'đại hội, nhân sự, kiện toàn, hiệp thương, công nhận chức vụ, tổ chức bộ máy, hội quần chúng, tập huấn, bồi dưỡng, thi đua, khen thưởng' },
    { name: 'Tuyên truyền, đối ngoại nhân dân', kw: 'tuyên truyền, bản tin, tin bài, bài viết, báo chí, truyền thông, đối ngoại, lào, kiều bào, dân tộc, tôn giáo' },
    { name: 'Tổng hợp, tham mưu chiến lược', kw: 'chương trình hành động, chương trình phối hợp, báo cáo tháng, báo cáo quý, báo cáo năm, 6 tháng, 9 tháng, sơ kết, tổng kết, nghị quyết, định hướng, đề án' }
  ];
  var ADMIN_TYPE = /hành chính|văn thư|tham dự|kế toán|trả lời|đối ngoại|danh sách|giấy mời|photo|scan/i;
  function goals() { try { var g = JSON.parse(localStorage.getItem(GOAL_KEY) || 'null'); if (Array.isArray(g) && g.length) return g; } catch (e) { /* dùng mặc định */ } return JSON.parse(JSON.stringify(GOAL_DEFAULT)); }
  function saveGoals(g) { try { localStorage.setItem(GOAL_KEY, JSON.stringify(g)); } catch (e) { X.toast('Trình duyệt không cho lưu danh sách mục tiêu.', true); } }
  function classify(tasks, G) {
    var kw = G.map(function (g) { return String(g.kw || '').split(/[,;]/).map(plain).filter(Boolean); });
    tasks.forEach(function (t) {
      var p = plain(t.name), hit = -1;
      for (var i = 0; i < kw.length && hit < 0; i++) for (var j = 0; j < kw[i].length; j++) if (p.indexOf(kw[i][j]) >= 0) { hit = i; break; }
      t.goal = hit >= 0 ? 'g' + hit : (ADMIN_TYPE.test(t.type) || t.code === 'K01' ? 'suvu' : 'khac');
    });
  }
  X.page('muctieu', {
    no: 5, cls: 't5', icon: 'target', title: 'Gắn việc với mục tiêu',
    desc: 'Đo bao nhiêu phần trăm giờ của cơ quan dành cho nhiệm vụ trọng tâm, bao nhiêu cho sự vụ. Lãnh đạo tự đặt mục tiêu và từ khoá; trang phân loại toàn bộ công việc theo mục tiêu.',
    state: { range: 'nam', sel: '', edit: 'dong' },
    metric: function (d) { var G = goals(); classify(d.tasks, G); var H = sum(d.tasks, function (t) { return t.sh; }), k = sum(d.tasks, function (t) { return /^g/.test(t.goal) ? t.sh : 0; }); return H ? pct(k / H) + ' giờ cho trọng tâm' : 'Đặt mục tiêu'; },
    render: async function (st) {
      var d = await X.data(st.range), G = goals(); classify(d.tasks, G);
      var B = G.map(function (g, i) { return { k: 'g' + i, name: g.name, color: X.COLORS[i % 10] }; }).concat([{ k: 'khac', name: 'Chuyên môn chưa gắn mục tiêu', color: '#94a3b8' }, { k: 'suvu', name: 'Sự vụ, hành chính', color: '#cbd5e1' }]);
      var agg = {}; B.forEach(function (b) { agg[b.k] = { h: 0, n: 0, who: {}, lk: 0, g: 0, sc: 0, per: {}, list: [] }; });
      d.tasks.forEach(function (t) { var a = agg[t.goal]; a.h += t.sh; a.n++; a.who[t.u] = (a.who[t.u] || 0) + t.sh; a.per[t.pid] = (a.per[t.pid] || 0) + t.sh; a.list.push(t); if (t.lk) { a.lk++; a.g += t.g; a.sc += t.sc || 0; } });
      var H = sum(d.tasks, function (t) { return t.sh; }), key = sum(B, function (b) { return /^g/.test(b.k) ? agg[b.k].h : 0; }), active = B.filter(function (b) { return /^g/.test(b.k) && agg[b.k].n; }).length;
      var maxPer = Math.max.apply(null, B.map(function (b) { return Math.max.apply(null, d.periods.map(function (p) { return agg[b.k].per[p.id] || 0; }).concat([0])); }).concat([1]));
      var spark = function (a, color) { return '<span style="display:inline-flex;align-items:flex-end;gap:2px;height:26px">' + d.periods.map(function (p) { var v = a.per[p.id] || 0; return '<i title="' + esc(p.name) + ': ' + num(v) + ' giờ" style="display:block;width:7px;border-radius:2px 2px 0 0;background:' + color + ';height:' + Math.max(2, v / maxPer * 26) + 'px;opacity:' + (v ? 1 : .25) + '"></i>'; }).join('') + '</span>'; };
      var tbl = '<div class="x-tw"><table class="x-tbl"><thead><tr><th>Mục tiêu</th><th class="num">Giờ chuẩn</th><th class="num">Tỷ trọng</th><th class="num">Số việc</th><th class="num">Người tham gia</th><th class="num">Đã chấm</th><th class="num">Hệ số đạt</th><th>Đóng góp nhiều nhất</th>' + (d.periods.length > 1 ? '<th>Theo tháng</th>' : '') + '</tr></thead><tbody>' + B.map(function (b) {
        var a = agg[b.k], top = Object.keys(a.who).sort(function (x, y) { return a.who[y] - a.who[x]; }).slice(0, 3).map(function (u) { return X.shortName(d.who[u].name) + ' (' + num(a.who[u], 0) + ')'; }).join(', ');
        return '<tr class="click" data-act="mtSel" data-k="' + b.k + '" title="Bấm để xem các việc tiêu biểu"><td><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:' + b.color + ';margin-right:7px"></span><b>' + esc(b.name) + '</b></td><td class="num x-b">' + num(a.h) + '</td><td class="num">' + pct(H ? a.h / H : 0, 1) + '</td><td class="num">' + num(a.n, 0) + '</td><td class="num">' + Object.keys(a.who).length + '</td><td class="num">' + (a.n ? pct(a.lk / a.n) : '–') + '</td><td class="num">' + (a.g > 0 ? num(a.sc / a.g, 2) : '–') + '</td><td><small>' + esc(top || '–') + '</small></td>' + (d.periods.length > 1 ? '<td>' + spark(a, b.color) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody><tfoot><tr><td>Cộng</td><td class="num">' + num(H) + '</td><td class="num">100%</td><td class="num">' + num(d.tasks.length, 0) + '</td><td class="num">' + d.staff.length + '</td><td colspan="' + (d.periods.length > 1 ? 4 : 3) + '"></td></tr></tfoot></table></div>';
      var sel = st.sel && agg[st.sel] ? st.sel : '', selCard = '';
      if (sel) { var sb = B.filter(function (b) { return b.k === sel; })[0], L = agg[sel].list.slice().sort(function (a, b) { return b.sh - a.sh; }).slice(0, 15);
        selCard = X.card('Việc tiêu biểu – ' + esc(sb.name), '<div class="x-tw" style="max-height:380px"><table class="x-tbl"><thead><tr><th>Công việc</th><th>Cán bộ</th><th>Ngày</th><th class="num">Giờ chuẩn</th></tr></thead><tbody>' + L.map(function (t) { return '<tr><td>' + esc(t.name) + (t.code ? ' <small>[' + esc(t.code) + ']</small>' : '') + '</td><td class="nw">' + esc(d.who[t.u].name) + '</td><td class="nw">' + (fdate(t.wd) || '–') + '</td><td class="num x-b">' + num(t.sh) + '</td></tr>'; }).join('') + '</tbody></table></div>', { np: true, tag: agg[sel].n + ' việc', id: 'mtSel' }) + '<div style="height:16px"></div>'; }
      // theo phòng/ban và theo cán bộ
      var deptRows = d.depts.filter(function (x) { return !X.S.unit || x.id === X.S.unit; }).map(function (x) {
        var ts = d.tasks.filter(function (t) { return d.who[t.u].dept === x.id; }), tot = sum(ts, function (t) { return t.sh; }), kk = sum(ts, function (t) { return /^g/.test(t.goal) ? t.sh : 0; });
        return '<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13.8px;margin-bottom:4px"><b>' + esc(x.name) + '</b><span>' + num(tot, 0) + ' giờ · <b>' + pct(tot ? kk / tot : 0) + '</b> cho trọng tâm</span></div>' + X.stack(B.map(function (b) { var v = sum(ts, function (t) { return t.goal === b.k ? t.sh : 0; }); return { v: v, color: b.color, title: b.name + ': ' + num(v) + ' giờ (' + pct(tot ? v / tot : 0) + ')' }; }), tot) + '</div>';
      }).join('');
      var pers = d.staff.map(function (s) { var ts = d.tasks.filter(function (t) { return t.u === s.id; }), tot = sum(ts, function (t) { return t.sh; }), kk = sum(ts, function (t) { return /^g/.test(t.goal) ? t.sh : 0; }), sv = sum(ts, function (t) { return t.goal === 'suvu' ? t.sh : 0; }); return { s: s, tot: tot, kk: kk, sv: sv, r: tot ? kk / tot : 0 }; }).filter(function (x) { return x.tot > 0; }).sort(function (a, b) { return b.r - a.r; });
      var persTbl = '<div class="x-tw" style="max-height:420px"><table class="x-tbl"><thead><tr><th>Cán bộ</th><th class="num">Tổng giờ</th><th class="num">Giờ trọng tâm</th><th class="num">Tỷ lệ trọng tâm</th><th class="num">Tỷ lệ sự vụ</th></tr></thead><tbody>' + pers.map(function (x) { return '<tr><td><b>' + esc(x.s.name) + '</b><br><small>' + esc(x.s.deptName) + '</small></td><td class="num">' + num(x.tot) + '</td><td class="num">' + num(x.kk) + '</td><td class="num x-b">' + pct(x.r) + '</td><td class="num">' + pct(x.sv / x.tot) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      var editor = '<p class="x-muted x-small" style="margin-bottom:10px">Mỗi mục tiêu gồm tên và các từ khoá cách nhau dấu phẩy. Việc nào có từ khoá trong tên thì tính cho mục tiêu đó; xét lần lượt từ trên xuống. Danh sách lưu trên trình duyệt này của anh/chị, không ghi vào phần mềm.</p><div class="x-list" id="mtEditor">' + G.map(function (g, i) {
        return '<div class="x-goal"><div class="r1"><i style="background:' + X.COLORS[i % 10] + '"></i><input class="nm" data-gi="' + i + '" data-gf="name" value="' + esc(g.name) + '" placeholder="Tên mục tiêu"><button class="x-btn" type="button" data-act="mtDel" data-k="' + i + '" title="Xoá mục tiêu này">Xoá</button></div><input data-gi="' + i + '" data-gf="kw" value="' + esc(g.kw) + '" placeholder="từ khoá 1, từ khoá 2, …"></div>';
      }).join('') + '</div><div class="x-bar" style="margin:12px 0 0"><button class="x-btn" type="button" data-act="mtAdd">+ Thêm mục tiêu</button><button class="x-btn" type="button" data-act="mtReset">Khôi phục mặc định</button><span class="sp"></span><button class="x-btn pri" type="button" data-act="mtSave">Lưu và tính lại</button></div>';
      return '<div class="x-bar">' + X.seg('range', st.range, [['ky', 'Kỳ đang chọn'], ['nam', 'Cả năm']]) + '<span class="x-muted x-small">' + esc(d.scopeName) + '</span><span class="sp"></span>' + X.seg('edit', st.edit, [['dong', 'Xem kết quả'], ['mo', 'Sửa mục tiêu, từ khoá']]) + '</div>' +
        (st.edit === 'mo' ? X.card('Mục tiêu trọng tâm và từ khoá nhận diện', editor) + '<div style="height:16px"></div>' : '') +
        '<div class="x-grid c4">' + X.stat('Giờ cho nhiệm vụ trọng tâm', pct(H ? key / H : 0), num(key, 0) + '/' + num(H, 0) + ' giờ chuẩn', H && key / H >= 0.5 ? 'green' : 'amber') + X.stat('Giờ cho sự vụ, hành chính', pct(H ? agg.suvu.h / H : 0), num(agg.suvu.h, 0) + ' giờ · ' + num(agg.suvu.n, 0) + ' việc') + X.stat('Chuyên môn chưa gắn mục tiêu', pct(H ? agg.khac.h / H : 0), num(agg.khac.n, 0) + ' việc, nên bổ sung từ khoá', H && agg.khac.h / H > 0.3 ? 'amber' : '') + X.stat('Mục tiêu có hoạt động', active + '/' + G.length, 'có ít nhất một việc') + '</div>' +
        '<div class="x-grid c12">' + X.card('Cơ cấu giờ theo mục tiêu', X.donut(B.map(function (b) { return { name: b.name, v: agg[b.k].h, color: b.color }; }).filter(function (x) { return x.v > 0; }), pct(H ? key / H : 0), 'cho trọng tâm', function (v) { return num(v, 0) + ' giờ'; })) + X.card('Kết quả theo từng mục tiêu', tbl, { np: true, tag: 'bấm một dòng để xem việc' }) + '</div>' + selCard +
        '<div class="x-grid c2">' + X.card('Cơ cấu giờ theo phòng/ban', (deptRows || '<div class="x-empty">Chưa có dữ liệu.</div>') + X.legend(B)) + X.card('Tỷ lệ giờ trọng tâm của từng cán bộ', persTbl, { np: true, tag: pers.length + ' cán bộ' }) + '</div>' +
        '<div class="x-info"><b>Cách đọc:</b> đây là cách tiếp cận của quản trị theo mục tiêu (OKR) và thẻ điểm cân bằng: không chỉ đếm làm bao nhiêu, mà xem công sức có dồn vào việc quan trọng không. Việc phân loại dựa trên từ khoá trong tên công việc nên chỉ gần đúng; mục “Chuyên môn chưa gắn mục tiêu” càng nhỏ thì bộ từ khoá càng sát.</div>';
    },
    after: function () {
      var box = document.getElementById('mtEditor'); if (!box) return;
      box.addEventListener('input', function (e) { var el = e.target; if (el.dataset.gi == null) return; var G = X._goalsDraft || (X._goalsDraft = goals()); if (G[el.dataset.gi]) G[el.dataset.gi][el.dataset.gf] = el.value; });
    }
  });
  function draft() { return X._goalsDraft || (X._goalsDraft = goals()); }
  X.ACT.mtSel = function (el) { X.P.muctieu.sel = X.P.muctieu.sel === el.dataset.k ? '' : el.dataset.k; X.refresh().then(function () { var b = document.getElementById('mtSel'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }); };
  X.ACT.mtSave = function () { var G = draft().filter(function (g) { return String(g.name || '').trim(); }); if (!G.length) return X.toast('Cần ít nhất một mục tiêu.', true); saveGoals(G); X._goalsDraft = null; X.P.muctieu.edit = 'dong'; X.toast('Đã lưu ' + G.length + ' mục tiêu và tính lại.'); X.refresh(); };
  X.ACT.mtAdd = function () { var G = draft(); G.push({ name: 'Mục tiêu mới', kw: '' }); saveGoals(G); X._goalsDraft = null; X.refresh(); };
  X.ACT.mtDel = function (el) { var G = draft(); G.splice(Number(el.dataset.k), 1); if (!G.length) return X.toast('Cần ít nhất một mục tiêu.', true); saveGoals(G); X._goalsDraft = null; X.refresh(); };
  X.ACT.mtReset = function () { try { localStorage.removeItem(GOAL_KEY); } catch (e) { /* bỏ qua */ } X._goalsDraft = null; X.toast('Đã khôi phục bộ mục tiêu mặc định.'); X.refresh(); };
})(window.LD8);
