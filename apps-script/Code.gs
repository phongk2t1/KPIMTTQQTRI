/* ============================================================
 * KPI MTTQ – MÁY CHỦ GOOGLE APPS SCRIPT (dự án KPIMTTQQTRI)
 * Dữ liệu lưu trong bảng tính Google "KPIMTTQQTRI" (xem KPI_SHEET_ID).
 * Dự án gồm 3 tệp: Code.gs (tệp này), Core.gs (bản sao của assets/core.js), Seed.gs (tài khoản khởi đầu).
 *
 * Cách dùng:
 *   1. Chạy hàm setup() một lần để tạo các trang tính và tài khoản quản trị khởi đầu.
 *   2. Triển khai > Ứng dụng web > Thực thi: Tôi; Quyền truy cập: Bất kỳ ai.
 *   3. Dán đường dẫn /exec vào assets/config.js của trang GitHub.
 * ============================================================ */

// Mã của bảng tính "KPIMTTQQTRI" chứa dữ liệu (phần giữa /d/ và /edit trong địa chỉ bảng tính).
// Máy chủ chỉ xin quyền với Google Trang tính, không đụng tới các tệp khác trên Drive.
var KPI_SHEET_ID = '1lfjNlIKGNmCvWaSO1KR3_d64DR0rwzmdknFbSJ3Z1pI';

function getSpreadsheet_() {
  return SpreadsheetApp.openById(KPI_SHEET_ID);
}

/* ---------- Bộ nhớ đệm dữ liệu trang tính ----------
 * Phần chậm nhất của mỗi lượt gọi là đọc các trang tính (getDataRange). Dữ liệu đó giống nhau với mọi người dùng,
 * nên giữ lại trong CacheService của chính dự án (chỉ máy chủ đọc được, không gửi ra ngoài) để lượt sau khỏi đọc lại.
 *
 * Cách bảo đảm không bao giờ dùng số liệu cũ:
 *  - Mỗi khoá đệm mang theo "số phiên bản" của ĐÚNG BẢNG đó (KPI_DATA_VER trong Script Properties giữ cả
 *    danh sách, dạng { Tasks: 7, Users: 2, ... }).
 *  - Mỗi thao tác ghi (thêm, sửa, xoá dòng) chỉ tăng số phiên bản của bảng vừa ghi, nên đệm của bảng đó hết
 *    hiệu lực ngay, còn đệm các bảng khác vẫn dùng được. Nhờ vậy một người lưu phiếu không làm chậm cả cơ quan.
 *  - Đệm cũng tự hết hạn sau KPI_CACHE_SEC giây, phòng khi có người sửa thẳng trên Google Sheet
 *    (lúc đó máy chủ không biết; muốn thấy ngay thì chạy tay hàm xoaBoNhoDem()).
 *  - Chỉ đệm bảng mà mọi ô đều là chuỗi, số hoặc đúng/sai; gặp ô kiểu Ngày (Date) thì bỏ qua bảng đó,
 *    để dữ liệu lấy từ đệm giống hệt dữ liệu đọc thẳng từ trang tính. */
var KPI_CACHE_SEC = 600;       // 10 phút
var KPI_CACHE_CHUNK = 80000;   // đã nén rồi mã hoá base64 nên toàn ký tự ASCII; CacheService cho tối đa 100 KB mỗi khoá
var KPI_CACHE_MAX_CHUNKS = 60; // quá cỡ này (khoảng 4,8 MB sau nén) thì thôi không đệm

/** Số phiên bản của TỪNG bảng, dạng { Tasks: 7, Users: 2, ... }. Nhờ tách theo bảng mà khi một cán bộ
 *  lưu phiếu thì chỉ đệm của bảng vừa ghi hết hiệu lực, còn danh sách cán bộ, đơn vị, kỳ, cấu hình,
 *  danh mục... vẫn dùng lại được, nên lượt sau vẫn nhanh. */
function kpiVers_() {
  var v = PropertiesService.getScriptProperties().getProperty('KPI_DATA_VER');
  if (!v) return {};
  try { var o = JSON.parse(v); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
}
/** Tăng số phiên bản của những bảng vừa bị ghi; không truyền gì thì tăng tất cả (coi như xoá sạch đệm). */
function kpiBumpVers_(tables) {
  var p = PropertiesService.getScriptProperties(), o = kpiVers_();
  var list = (tables && tables.length) ? tables : Object.keys(KPI_TABLES);
  list.forEach(function (t) { o[t] = (Number(o[t]) || 0) + 1; });
  p.setProperty('KPI_DATA_VER', JSON.stringify(o));
  return o;
}

/** Chạy tay trong trình soạn thảo: đo xem đọc mỗi trang tính mất bao lâu và có đệm được không.
 *  Chỉ đọc, không sửa gì. Xem kết quả ở "Nhật ký thực thi". */
function doTocDoDocBang() {
  var ss = getSpreadsheet_(), tong = 0, dong = 0;
  Logger.log('Bảng | số dòng | đọc thẳng (ms) | mọi ô đệm được?');
  Object.keys(KPI_TABLES).forEach(function (t) {
    var sh = ss.getSheetByName(KPI_SHEETS[t]);
    if (!sh) { Logger.log(t + ' | (chưa có trang tính)'); return; }
    var t0 = Date.now(), v = sh.getDataRange().getValues(), ms = Date.now() - t0;
    var hop = true, la = '';
    for (var i = 0; i < v.length && hop; i++) for (var j = 0; j < v[i].length; j++) {
      var k = typeof v[i][j];
      if (k !== 'string' && k !== 'number' && k !== 'boolean') { hop = false; la = k + ' ở dòng ' + (i + 1) + ' cột ' + (j + 1); break; }
    }
    tong += ms; dong += v.length - 1;
    Logger.log(t + ' | ' + (v.length - 1) + ' | ' + ms + ' | ' + (hop ? 'được' : 'KHÔNG (' + la + ')') + ' | JSON ' + Math.round(JSON.stringify(v).length / 1024) + ' KB');
  });
  Logger.log('TỔNG: ' + dong + ' dòng, đọc hết ' + tong + ' ms');
}

/** Chạy tay trong trình soạn thảo: so thời gian đọc thẳng trang tính với thời gian lấy từ bộ nhớ đệm.
 *  Chỉ đọc, không sửa dữ liệu. Xem kết quả ở "Nhật ký thực thi". */
function doBoNhoDem() {
  var ss = getSpreadsheet_();
  kpiBumpVers_(); // bắt đầu với đệm trống cho sạch
  var ver = kpiVers_(), tong1 = 0, tong2 = 0;
  Logger.log('Bảng | lần đầu: đọc trang tính + cất đệm (ms) | lần sau: lấy từ đệm (ms) | số dòng');
  ['Units', 'Users', 'Periods', 'Config', 'Catalog', 'Evaluations', 'Reviews', 'Tasks', 'Library'].forEach(function (t) {
    var t0 = Date.now(); makeSheetStore_(ss, makeTableCache_(ver)).all(t); var m1 = Date.now() - t0;
    var t1 = Date.now(), r = makeSheetStore_(ss, makeTableCache_(ver)).all(t); var m2 = Date.now() - t1;
    tong1 += m1; tong2 += m2;
    Logger.log(t + ' | ' + m1 + ' | ' + m2 + ' | ' + r.length);
  });
  Logger.log('TỔNG: lần đầu ' + tong1 + ' ms, lần sau ' + tong2 + ' ms');
}

/** Chạy tay khi đã sửa thẳng trên Google Sheet và muốn phần mềm thấy ngay. */
function xoaBoNhoDem() { Logger.log('Đã xoá bộ nhớ đệm: ' + JSON.stringify(kpiBumpVers_())); }

function makeTableCache_(vers) {
  var c = CacheService.getScriptCache();
  function key(t, i) { return 'kpi|' + t + '|' + (Number(vers[t]) || 0) + '|' + i; }
  return {
    get: function (t) {
      var n = Number(c.get(key(t, 'n')) || 0);
      if (!(n > 0)) return null;
      var want = [], i;
      for (i = 0; i < n; i++) want.push(key(t, i));
      var got = c.getAll(want), b64 = '';
      for (i = 0; i < n; i++) { var part = got[key(t, i)]; if (part === undefined || part === null) return null; b64 += part; }
      try {
        var gz = Utilities.newBlob(Utilities.base64Decode(b64), 'application/x-gzip', 'd.gz');
        return JSON.parse(Utilities.ungzip(gz).getDataAsString('UTF-8'));
      } catch (e) { return null; }
    },
    put: function (t, data) {
      var b64;
      try {
        // Bảng PhieuDanhGia có hơn 13 nghìn dòng (~3,5 MB JSON). Nén lại rồi mới cất thì chỉ còn vài trăm KB,
        // vừa đủ chỗ trong CacheService và lấy ra vẫn nhanh hơn đọc lại trang tính rất nhiều.
        var gz = Utilities.gzip(Utilities.newBlob(JSON.stringify(data), 'application/json', 'd.json'));
        b64 = Utilities.base64Encode(gz.getBytes());
      } catch (e) { return; }
      var n = Math.ceil(b64.length / KPI_CACHE_CHUNK);
      if (!n || n > KPI_CACHE_MAX_CHUNKS) return;
      var o = {};
      for (var i = 0; i < n; i++) o[key(t, i)] = b64.substr(i * KPI_CACHE_CHUNK, KPI_CACHE_CHUNK);
      o[key(t, 'n')] = String(n);
      try { c.putAll(o, KPI_CACHE_SEC); } catch (e) { /* đệm đầy hoặc quá cỡ thì bỏ qua, chỉ chậm hơn chứ không sai */ }
    }
  };
}

/** Kho dữ liệu trên Google Sheet: mỗi bảng là một trang tính, dòng 1 là tiêu đề cột tiếng Việt (KPI_LABELS). */
function makeSheetStore_(ss, tc) {
  var cache = {}, metas = {}, found = {}, written = {}, info = { trung: [], truot: [], cat: [], khongDem: [] };
  /** Đánh dấu đã ghi vào bảng t: tăng ngay số phiên bản của riêng bảng đó để không ai đọc trúng đệm cũ. */
  function dirty(t) { if (!written[t]) { written[t] = 1; kpiBumpVers_([t]); } }
  /* Chỉ đệm khi mọi ô là kiểu JSON giữ nguyên được (chuỗi, số, đúng/sai).
   * Ô kiểu Ngày (Date) qua JSON sẽ thành chuỗi, khác với khi đọc thẳng trang tính, nên gặp là không đệm bảng đó. */
  function cacheSafe(v) {
    for (var i = 0; i < v.length; i++) for (var j = 0; j < v[i].length; j++) {
      var k = typeof v[i][j];
      if (k !== 'string' && k !== 'number' && k !== 'boolean') return false;
    }
    return true;
  }
  function load(t) {
    if (cache[t]) return cache[t];
    var sh = ss.getSheetByName(KPI_SHEETS[t]);
    if (!sh) throw new Error('Thiếu trang tính "' + KPI_SHEETS[t] + '". Hãy chạy hàm setup().');
    var byLabel = {};
    KPI_TABLES[t].forEach(function (f) { byLabel[KPI_LABELS[t][f]] = f; });
    var tc0 = Date.now(), hit = tc ? tc.get(t) : null;
    if (hit && hit.head && hit.rows) { info.trung.push(t + ':' + (Date.now() - tc0)); return (cache[t] = { sh: sh, head: hit.head, rows: hit.rows }); }
    var tr0 = Date.now();
    var v = sh.getDataRange().getValues();
    info.truot.push(t + ':' + (Date.now() - tr0));
    var head = v[0].map(function (h) { h = String(h).trim(); return byLabel[h] || h; });
    var rows = v.slice(1).map(function (r) {
      var o = {};
      head.forEach(function (h, j) { if (h) o[h] = r[j]; });
      return o;
    });
    if (tc && cacheSafe(v)) { var tp = Date.now(); tc.put(t, { head: head, rows: rows }); info.cat.push(t + ':' + (Date.now() - tp)); }
    else if (tc) info.khongDem.push(t);
    return (cache[t] = { sh: sh, head: head, rows: rows });
  }
  function cell(v) {
    if (v === undefined || v === null) return '';
    if (typeof v === 'string' && /^[=+\-@']/.test(v)) return "'" + v; // chặn công thức chèn vào ô
    return v;
  }
  function toRow(T, o) { return T.head.map(function (h) { return cell(o[h]); }); }
  function indexOf(T, id) {
    for (var i = 0; i < T.rows.length; i++) if (String(T.rows[i].id) === String(id)) return i;
    return -1;
  }
  return {
    /** Gọi sau khi xử lý xong một yêu cầu có ghi: chốt lại số phiên bản để đệm không giữ trạng thái ghi dở. */
    flush: function () { var ts = Object.keys(written); if (ts.length) kpiBumpVers_(ts); },
    /** Chẩn đoán: bảng nào lấy được từ đệm, bảng nào phải đọc trang tính, kèm số mili giây. */
    cacheInfo: function () { return info; },
    all: function (t) { return load(t).rows.filter(function (r) { return String(r.id) !== ''; }); },
    insert: function (t, row) {
      var T = load(t); dirty(t);
      T.sh.getRange(T.rows.length + 2, 1, 1, T.head.length).setNumberFormat('@').setValues([toRow(T, row)]);
      var o = {};
      T.head.forEach(function (h) { if (h) o[h] = row[h] === undefined ? '' : row[h]; });
      T.rows.push(o);
    },
    update: function (t, id, patch) {
      var T = load(t), i = indexOf(T, id); dirty(t);
      if (i < 0) throw new Error('Không tìm thấy bản ghi ' + id + ' trong ' + t);
      Object.keys(patch).forEach(function (k) { T.rows[i][k] = patch[k]; });
      T.sh.getRange(i + 2, 1, 1, T.head.length).setNumberFormat('@').setValues([toRow(T, T.rows[i])]);
    },
    remove: function (t, id) {
      var T = load(t), i = indexOf(T, id); dirty(t);
      if (i < 0) return;
      T.sh.deleteRow(i + 2);
      T.rows.splice(i, 1);
    },
    insertMany: function (t, rows) { // thêm nhiều dòng trong một lần ghi
      if (!rows.length) return;
      var T = load(t); dirty(t);
      T.sh.getRange(T.rows.length + 2, 1, rows.length, T.head.length).setNumberFormat('@').setValues(rows.map(function (r) { return toRow(T, r); }));
      rows.forEach(function (row) {
        var o = {};
        T.head.forEach(function (h) { if (h) o[h] = row[h] === undefined ? '' : row[h]; });
        T.rows.push(o);
      });
    },
    updateMany: function (t, list) { // sửa nhiều dòng, gom các dòng liền nhau thành một lần ghi
      var T = load(t), nums = []; dirty(t);
      list.forEach(function (x) {
        var i = indexOf(T, x.id);
        if (i < 0) return;
        Object.keys(x.patch).forEach(function (k) { T.rows[i][k] = x.patch[k]; });
        if (nums.indexOf(i + 2) < 0) nums.push(i + 2);
      });
      nums.sort(function (a, b) { return a - b; });
      runs(nums).forEach(function (r) {
        var block = [];
        for (var k = 0; k < r[1]; k++) block.push(toRow(T, T.rows[r[0] - 2 + k]));
        T.sh.getRange(r[0], 1, r[1], T.head.length).setNumberFormat('@').setValues(block);
      });
    },
    /* Hai hàm dưới dùng cho bảng lớn (công việc, đánh giá): chỉ tìm và đọc/ghi đúng các dòng của một phiếu,
     * không nạp cả trang tính. */
    group: function (t, field, value) {
      var G = meta(t), nums = locate(G, t, field, value), out = [];
      runs(nums).forEach(function (r) {
        G.sh.getRange(r[0], 1, r[1], G.head.length).getValues().forEach(function (v) {
          var o = {};
          G.head.forEach(function (h, j) { if (h) o[h] = v[j]; });
          out.push(o);
        });
      });
      return out;
    },
    replaceGroup: function (t, field, value, rows) {
      var G = meta(t), old = locate(G, t, field, value), targets = []; dirty(t);
      for (var i = 0; i < rows.length; i++) targets.push(i < old.length ? old[i] : ++G.last); // ghi đè dòng cũ, thừa thì nối cuối
      var k = 0;
      runs(targets).forEach(function (r) {
        var block = rows.slice(k, k + r[1]).map(function (o) { return G.head.map(function (h) { return cell(o[h]); }); });
        G.sh.getRange(r[0], 1, r[1], G.head.length).setNumberFormat('@').setValues(block);
        k += r[1];
      });
      var extra = old.slice(rows.length); // phiếu ít việc hơn trước: xoá trắng các dòng thừa
      if (extra.length) G.sh.getRangeList(runs(extra).map(function (r) { return 'A' + r[0] + ':' + colName(G.head.length) + (r[0] + r[1] - 1); })).clearContent();
      found[t + '|' + field + '|' + value] = targets.slice().sort(function (a, b) { return a - b; });
    }
  };

  function meta(t) { // tiêu đề cột và dòng cuối của một trang tính, không đọc dữ liệu
    if (metas[t]) return metas[t];
    var sh = ss.getSheetByName(KPI_SHEETS[t]);
    if (!sh) throw new Error('Thiếu trang tính "' + KPI_SHEETS[t] + '". Hãy chạy hàm setup() hoặc migrateV2().');
    var byLabel = {};
    KPI_TABLES[t].forEach(function (f) { byLabel[KPI_LABELS[t][f]] = f; });
    var head = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(function (h) { h = String(h).trim(); return byLabel[h] || h; });
    return (metas[t] = { sh: sh, head: head, last: Math.max(sh.getLastRow(), 1) });
  }
  function locate(G, t, field, value) { // số dòng (tăng dần) của các dòng có field = value
    var key = t + '|' + field + '|' + value;
    if (found[key]) return found[key];
    var col = G.head.indexOf(field) + 1, nums = [];
    if (col > 0 && G.last >= 2 && String(value) !== '') {
      G.sh.getRange(2, col, G.last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).matchCase(true).findAll()
        .forEach(function (r) { nums.push(r.getRow()); });
      nums.sort(function (a, b) { return a - b; });
    }
    return (found[key] = nums);
  }
  function runs(nums) { // gom các số dòng liền nhau: [[dòng đầu, số dòng], ...]
    var out = [];
    nums.forEach(function (n) {
      var last = out[out.length - 1];
      if (last && last[0] + last[1] === n) last[1]++; else out.push([n, 1]);
    });
    return out;
  }
  function colName(n) { var s = ''; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; }
}

function makeEnv_() {
  var props = PropertiesService.getScriptProperties();
  return {
    hash: function (s) {
      return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
        .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
    },
    uuid: function () { return Utilities.getUuid(); },
    defaultPass: function () { return typeof KPI_DEFAULT_PASS !== 'undefined' ? KPI_DEFAULT_PASS : null; },
    evidence: evidenceEnv_(),
    secret: function () {
      var s = props.getProperty('KPI_SECRET');
      if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('KPI_SECRET', s); }
      return s;
    }
  };
}

/* ---------- Minh chứng trên Google Drive ----------
 * Tệp nằm trong Drive của tài khoản triển khai: KPIQTRI / <CCCD> / <tên kỳ> / <mã minh chứng>_<tên tệp>.
 * Máy chủ chỉ có quyền với những tệp, thư mục do chính nó tạo (quyền drive.file), không đọc được tệp khác trên Drive.
 * Tệp không chia sẻ công khai; người được xem phiếu tải nội dung qua máy chủ. */
var KPI_DRIVE_ROOT = 'KPIQTRI';

function driveFolder_(name, parentId, fresh) {
  var props = PropertiesService.getScriptProperties(), key = 'DIR|' + (parentId || '') + '|' + name;
  var id = fresh ? null : props.getProperty(key);
  if (id) return id;
  var q = "name = '" + String(name).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and '" + (parentId || 'root') + "' in parents";
  var found = Drive.Files.list({ q: q, fields: 'files(id)', pageSize: 1 }).files || [];
  if (found.length) id = found[0].id;
  else {
    var res = { name: name, mimeType: 'application/vnd.google-apps.folder' };
    if (parentId) res.parents = [parentId];
    id = Drive.Files.create(res, null, { fields: 'id' }).id;
  }
  props.setProperty(key, id);
  return id;
}

function evidenceEnv_() {
  function dirOf(cccd, periodName, fresh) {
    var root = driveFolder_(KPI_DRIVE_ROOT, null, fresh), person = driveFolder_(String(cccd), root, fresh);
    return driveFolder_(String(periodName).replace(/[\\\/]/g, '-'), person, fresh);
  }
  return {
    save: function (cccd, periodName, fileName, mime, base64) {
      var blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, fileName), f;
      try { f = Drive.Files.create({ name: fileName, parents: [dirOf(cccd, periodName, false)] }, blob, { fields: 'id,size' }); }
      catch (e) { f = Drive.Files.create({ name: fileName, parents: [dirOf(cccd, periodName, true)] }, blob, { fields: 'id,size' }); } // thư mục đã bị xoá tay: tạo lại
      return { fileId: f.id, size: Number(f.size) || blob.getBytes().length };
    },
    read: function (fileId) {
      var r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media',
        { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) throw new Error('Không đọc được tệp minh chứng trên Drive (mã ' + r.getResponseCode() + ').');
      return { mime: r.getHeaders()['Content-Type'] || 'application/octet-stream', data: Utilities.base64Encode(r.getContent()) };
    },
    remove: function (fileId) { Drive.Files.update({ trashed: true }, fileId); }
  };
}

/** Chạy MỘT LẦN sau khi nâng cấp: cấp quyền Drive khi Google hỏi và tạo thư mục gốc KPIQTRI. */
function setupDrive() {
  var id = driveFolder_(KPI_DRIVE_ROOT, null, true);
  Logger.log('ĐÃ SẴN SÀNG. Thư mục minh chứng: https://drive.google.com/drive/folders/' + id);
}

/** Nạp kho công việc mẫu từ tệp KhoMau.gs (biến KPI_LIBRARY). Thay toàn bộ kho của từng người có trong tệp. */
function importLibrary() {
  var ss = getSpreadsheet_();
  ensureSheets_(ss);
  var core = KPI_createCore(makeSheetStore_(ss), makeEnv_());
  Logger.log(core.importLibrary(KPI_LIBRARY, true).join('\n'));
}

/** Nạp Danh mục sản phẩm thí điểm từ tệp DanhMuc.gs (biến KPI_CATALOG). Thay toàn bộ danh mục đang có. */
function importCatalog() {
  var ss = getSpreadsheet_();
  ensureSheets_(ss);
  var core = KPI_createCore(makeSheetStore_(ss), makeEnv_());
  Logger.log('ĐÃ NẠP ' + core.importCatalog(KPI_CATALOG) + ' mã sản phẩm vào trang DanhMucSanPham.');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return json_({ ok: true, data: 'Máy chủ KPI MTTQ đang hoạt động.' });
}

/* Các thao tác chỉ đọc không cần xếp hàng chờ khoá: nhiều người đăng nhập, xem phiếu cùng lúc vẫn chạy song song.
 * Chỉ thao tác ghi mới lấy khoá để hai lượt ghi không chen nhau. */
var KPI_READ_ACTIONS = { login: 1, bootstrap: 1, overview: 1, stats: 1, getEvaluation: 1, tasksFrom: 1, adminList: 1,
  evidenceGet: 1, evidenceSources: 1, assignBoard: 1, tvBoard: 1, ldModel: 1, adminLinkSync: 1, leaderBoard: 1, leaderProfile: 1, loadDay: 1, scoreQueue: 1, pp2Get: 1, pp2List: 1, libraryFind: 1, adminLibraryList: 1, rating: 1, catalog: 1 };

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); }
  catch (x) { return json_({ ok: false, error: 'Yêu cầu không hợp lệ.' }); }
  if (req && req.action === 'nq7') return json_(NQ7_handle_(req.data || {})); // trang baocaohocNQ7, tách khỏi dữ liệu KPI
  var lock = null;
  if (!KPI_READ_ACTIONS[req.action]) {
    lock = LockService.getScriptLock();
    try { lock.waitLock(28000); }
    catch (x) { return json_({ ok: false, error: 'Máy chủ đang bận ghi dữ liệu, vui lòng bấm lại sau ít giây.' }); }
  }
  var store = null, t0 = Date.now(), tMark = {};
  try {
    var ss = getSpreadsheet_(); tMark.moBangTinh = Date.now() - t0;
    var env = makeEnv_();
    env.usage = usageEnv_(ss); // nhật ký sử dụng
    env.locked = !!lock;       // chỉ gộp nhật ký cũ khi đang giữ khoá ghi
    env.modelInfo = function (id) { return KPI_modelInfo_(ss, id); }; // KPI lãnh đạo › Giải thích công cụ
    env.linkSync = function (o) { return KPI_linkSync_(ss, o); }; // Quản trị › Cập nhật KPI từ link (tự giữ khoá ghi trong lúc ghi)
    var t1 = Date.now();
    store = makeSheetStore_(ss, makeTableCache_(kpiVers_())); // đọc qua bộ nhớ đệm, tự hết hiệu lực mỗi khi có ghi
    tMark.soPhienBan = Date.now() - t1;
    var core = KPI_createCore(store, env), t2 = Date.now();
    var res = core.handle(req);
    tMark.xuLy = Date.now() - t2;
    tMark.tong = Date.now() - t0;
    tMark.dem = store.cacheInfo();
    if (res && typeof res === 'object') res._ms = tMark; // số đo thời gian máy chủ, để biết chỗ nào chậm
    return json_(res);
  } catch (x) {
    return json_({ ok: false, error: 'Lỗi máy chủ: ' + x.message });
  } finally {
    if (store) { try { store.flush(); } catch (x2) { /* bỏ qua */ } }
    if (lock) lock.releaseLock();
  }
}

/* ---------- Nhật ký sử dụng ----------
 * NhatKy: mỗi lượt đăng nhập, xem, thêm, sửa, xoá một dòng, chỉ ghi nối đuôi (appendRow) nên không làm chậm thao tác chính.
 * NhatKyTongHop: số lượt theo tháng – người – chức năng của những dòng đã quá hạn lưu chi tiết.
 * Hai trang tự tạo khi cần; không thuộc KPI_TABLES. */
function usageEnv_(ss) {
  var HEAD = { NhatKy: ['Thời gian', 'CCCD', 'Loại', 'Chức năng', 'Đối tượng', 'Kết quả (trống = thành công)'],
    NhatKyTongHop: ['Tháng', 'CCCD', 'Loại', 'Chức năng', 'Số lượt', 'Trong đó lỗi'] };
  var cache = CacheService.getScriptCache(), sheets = {};
  function sheet(name) {
    if (sheets[name]) return sheets[name];
    var sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, sh.getMaxRows(), HEAD[name].length).setNumberFormat('@');
      sh.getRange(1, 1, 1, HEAD[name].length).setValues([HEAD[name]]).setFontWeight('bold').setBackground('#dbeafe');
      sh.setFrozenRows(1);
    }
    return (sheets[name] = sh);
  }
  function txt(v) { return v instanceof Date ? Utilities.formatDate(v, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss') : String(v).replace(/^'/, ''); }
  function read(name) {
    var sh = sheet(name), n = sh.getLastRow();
    return n < 2 ? [] : sh.getRange(2, 1, n - 1, HEAD[name].length).getValues().map(function (r) { return r.map(txt); });
  }
  return {
    add: function (row) { sheet('NhatKy').appendRow(row.map(function (v) { return "'" + String(v); }).map(function (v) { return v === "'" ? '' : v; })); },
    head: function () { var sh = sheet('NhatKy'), n = sh.getLastRow(); return { count: Math.max(n - 1, 0), first: n < 2 ? '' : txt(sh.getRange(2, 1).getValue()) }; },
    rows: function () { return read('NhatKy'); },
    drop: function (n) {
      var sh = sheet('NhatKy'), have = sh.getLastRow() - 1;
      if (n <= 0 || have <= 0) return;
      if (n >= have) sh.getRange(2, 1, have, HEAD.NhatKy.length).clearContent(); // không xoá được hết các dòng dưới dòng tiêu đề cố định
      else sh.deleteRows(2, n);
    },
    sums: function () { return read('NhatKyTongHop'); },
    setSums: function (rows) {
      var sh = sheet('NhatKyTongHop'), n = sh.getLastRow(), w = HEAD.NhatKyTongHop.length;
      if (n > 1) sh.getRange(2, 1, n - 1, w).clearContent();
      if (rows.length) sh.getRange(2, 1, rows.length, w).setNumberFormat('@').setValues(rows);
    },
    once: function (key, seconds) { // true nếu trong 'seconds' giây vừa qua chưa gặp khoá này
      var k = 'kpi:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, key, Utilities.Charset.UTF_8));
      if (cache.get(k)) return false;
      cache.put(k, '1', Math.min(Math.max(seconds, 1), 21600));
      return true;
    }
  };
}

/** Chạy tay MỘT LẦN: chuyển 3 dòng của trang "Hiệu" trong bảng tính "Hệ thống kê khai và đánh giá KPI - thử nghiệm" sang PP2 để làm thử.
 *  Tìm kỳ tháng 11/2026 theo ngày; chạy lại không tạo dòng trùng. */
function importPP2Hieu() {
  var lock = LockService.getScriptLock(); lock.waitLock(28000);
  try {
    var store = makeSheetStore_(getSpreadsheet_()), core = KPI_createCore(store, makeEnv_());
    var ps = store.all('Periods').filter(function (p) { return String(p.startDate) <= '2026-11-15' && String(p.endDate) >= '2026-11-15'; })
      .sort(function (a, b) { return (Date.parse(a.endDate) - Date.parse(a.startDate)) - (Date.parse(b.endDate) - Date.parse(b.startDate)); });
    if (!ps.length) throw new Error('Chưa có kỳ đánh giá nào chứa ngày 15/11/2026.');
    Logger.log('Kỳ: ' + ps[0].name + ' (' + ps[0].id + ')');
    Logger.log(core.pp2Import('045099002392', ps[0].id, [
      { name: 'Tham mưu Bài phát biểu của đồng chí Chủ tịch tại buổi làm việc với Bí thư Tỉnh uỷ', workDate: '2026-11-04', code: 'BPB02', actual: 12, qty: 1, h: 1, q: 0.5, t: 1, note: 'Sai sót nghiêm trọng (theo trang Hiệu của bảng tính thử nghiệm)' },
      { name: 'Tham mưu Công văn đồng ý giữ lại trụ sở LMHTX tỉnh tại phía Nam', workDate: '2026-11-10', code: 'CV05', actual: 1, qty: 1, h: 1, q: 1, t: 1 },
      { name: 'Tham dự họp buổi làm việc với đồng chí Bí thư Tỉnh uỷ', workDate: '2026-11-06', code: 'TD03', actual: 4, qty: 4, h: 1, q: 1, t: 1 }
    ]));
  } finally { lock.releaseLock(); }
}

/** Chạy tay MỘT LẦN: đưa các dòng PP2 đã lưu riêng về chung phiếu với PP1 (PP1 và PP2 dùng chung một bộ dữ liệu). */
function migratePP2() {
  var lock = LockService.getScriptLock(); lock.waitLock(28000);
  try {
    var core = KPI_createCore(makeSheetStore_(getSpreadsheet_()), makeEnv_());
    core.pp2Migrate().forEach(function (line) { Logger.log(line); });
  } finally { lock.releaseLock(); }
}

/** Tạo các trang tính còn thiếu, kèm dòng tiêu đề tiếng Việt. */
function ensureSheets_(ss) {
  Object.keys(KPI_TABLES).forEach(function (t) {
    var sh = ss.getSheetByName(KPI_SHEETS[t]) || ss.insertSheet(KPI_SHEETS[t]);
    var head = KPI_TABLES[t].map(function (f) { return KPI_LABELS[t][f]; });
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@');
      sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#dbeafe').setWrap(true);
      sh.setFrozenRows(1);
    } else { // trang đã có: thêm vào cuối dòng tiêu đề những cột mới của bản nâng cấp
      var lastCol = sh.getLastColumn();
      var have = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
      var missing = head.filter(function (h) { return have.indexOf(h) < 0; });
      if (missing.length) {
        if (lastCol + missing.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), lastCol + missing.length - sh.getMaxColumns());
        sh.getRange(1, lastCol + 1, sh.getMaxRows(), missing.length).setNumberFormat('@');
        sh.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]).setFontWeight('bold').setBackground('#dbeafe').setWrap(true);
        Logger.log('Trang ' + KPI_SHEETS[t] + ': thêm cột ' + missing.join(', '));
      }
    }
  });
  ['Sheet1', 'Trang tính1', 'Trang tính 1'].forEach(function (name) {
    var first = ss.getSheetByName(name);
    if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  });
}

/** Chạy MỘT LẦN: tạo các trang tính và tài khoản quản trị khởi đầu (lấy từ Seed.gs nếu có). */
function setup() {
  var ss = getSpreadsheet_();
  ensureSheets_(ss);

  var core = KPI_createCore(makeSheetStore_(ss), makeEnv_());
  var out = core.seed({ admin: typeof KPI_SEED_ADMIN !== 'undefined' ? KPI_SEED_ADMIN : null });
  Logger.log('Bảng dữ liệu: ' + ss.getUrl());
  if (!out.adminId) Logger.log('Hệ thống đã có dữ liệu, không khởi tạo lại.');
  else if (out.adminPassword) Logger.log('Tài khoản quản trị: ' + out.adminId + ' – mật khẩu tạm (đổi ngay lần đầu): ' + out.adminPassword);
  else Logger.log('ĐÃ KHỞI TẠO. Tài khoản quản trị khởi đầu: ' + out.adminId + ' (mật khẩu như đã thống nhất, nên đổi sau khi đăng nhập).');
}

/** Dùng khi quên mật khẩu quản trị: chạy hàm này rồi xem mật khẩu tạm trong Nhật ký thực thi. */
function resetAdminPassword() {
  var store = makeSheetStore_(getSpreadsheet_());
  var env = makeEnv_();
  var admin = store.all('Users').filter(function (u) { return String(u.isAdmin) === '1'; })[0];
  if (!admin) throw new Error('Không tìm thấy tài khoản quản trị. Hãy chạy setup().');
  var pass = 'Kpi' + Utilities.getUuid().replace(/-/g, '').slice(0, 7) + '9';
  var salt = Utilities.getUuid();
  store.update('Users', admin.id, { salt: salt, passHash: env.hash(salt + '|' + pass), mustChange: 1, active: 1 });
  Logger.log('Tài khoản: ' + admin.id + ' – mật khẩu tạm: ' + pass);
}

/** Chạy MỘT LẦN (nếu có tệp DuLieuMau.gs): nạp phiếu mẫu vào bảng tính. Chạy lại sẽ ghi đè các phiếu đó. */
function importSample() {
  if (typeof KPI_SAMPLE_EVALS === 'undefined') throw new Error('Chưa có tệp DuLieuMau.gs trong dự án.');
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var core = KPI_createCore(makeSheetStore_(getSpreadsheet_()), makeEnv_());
    core.importEvals(KPI_SAMPLE_EVALS.userId, KPI_SAMPLE_EVALS.months).forEach(function (line) { Logger.log(line); });
    Logger.log('ĐÃ NẠP XONG.');
  } finally { lock.releaseLock(); }
}

/** Chạy MỘT LẦN khi nâng cấp từ bản cũ (mỗi phiếu một dòng, công việc dạng JSON trong trang "PhieuDanhGia").
 * Trang cũ được đổi tên thành "PhieuDanhGia_cu" và giữ lại làm bản sao lưu; dữ liệu được tách sang 3 trang mới:
 * TongHopPhieu (mỗi phiếu một dòng), PhieuDanhGia (cán bộ tự chấm, mỗi việc một dòng), DanhGia (người phụ trách chấm). */
function migrateV2() {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = getSpreadsheet_(), old = ss.getSheetByName('PhieuDanhGia_cu');
    if (!old) {
      var cur = ss.getSheetByName('PhieuDanhGia');
      var isOld = cur && String(cur.getRange(1, 1).getValue()).trim() === 'Mã phiếu';
      if (isOld) { cur.setName('PhieuDanhGia_cu'); old = cur; }
    }
    ensureSheets_(ss);
    if (!old) { Logger.log('Không có dữ liệu kiểu cũ để chuyển. Đã bảo đảm đủ các trang tính mới.'); return; }
    var map = { 'Mã phiếu': 'id', 'Mã kỳ': 'periodId', 'CCCD': 'userId', 'Trạng thái': 'status', 'Số công việc': 'taskCount', 'Điểm tự chấm': 'selfTotal',
      'Điểm người phụ trách chấm': 'mgrTotal', 'Điểm được công nhận': 'finalTotal', 'Xếp loại': 'rating', 'Tự nhận xét': 'selfComment',
      'Nhận xét của người phụ trách': 'mgrComment', 'Lúc nộp': 'submittedAt', 'Lúc đánh giá': 'reviewedAt', 'CCCD người đánh giá': 'reviewerId', 'Cập nhật': 'updatedAt' };
    var v = old.getDataRange().getValues(), head = v[0].map(function (h) { return String(h).trim(); });
    var core = KPI_createCore(makeSheetStore_(ss), makeEnv_()), n = 0;
    v.slice(1).forEach(function (r) {
      var header = {}, json = '';
      head.forEach(function (h, j) {
        if (map[h]) header[map[h]] = r[j];
        else if (/^Công việc \(/.test(h)) json += String(r[j]);
      });
      if (String(header.id) === '') return;
      var tasks = [];
      try { tasks = JSON.parse(json || '[]'); } catch (e) { Logger.log('Không đọc được công việc của phiếu ' + header.id); }
      Logger.log(core.migrateEval(header, tasks));
      n++;
    });
    Logger.log('ĐÃ CHUYỂN XONG ' + n + ' phiếu. Trang cũ giữ lại với tên PhieuDanhGia_cu.');
  } finally { lock.releaseLock(); }
}

/** Đặt lại mật khẩu mặc định (KPI_DEFAULT_PASS trong Seed.gs) cho mọi tài khoản KHÔNG có quyền quản trị.
 * Mỗi người phải đổi mật khẩu khi đăng nhập lần đầu. Đồng thời điền các cột hệ thống còn trống cho dòng nhập tay. */
function resetAllPasswords() {
  var lock = LockService.getScriptLock();
  lock.waitLock(28000);
  try {
    var core = KPI_createCore(makeSheetStore_(getSpreadsheet_()), makeEnv_());
    var n = core.resetAllPasswords();
    Logger.log('ĐÃ ĐẶT LẠI mật khẩu mặc định cho ' + n.reset + ' tài khoản; giữ nguyên ' + n.admin + ' tài khoản quản trị; bổ sung cột hệ thống cho ' + n.fixed + ' dòng.');
  } finally { lock.releaseLock(); }
}

/** Chạy sau mỗi lần nâng cấp có thêm cột: bổ sung các cột mới vào dòng tiêu đề của những trang tính đã có. Không đụng tới dữ liệu. */
function upgradeSheets() {
  ensureSheets_(getSpreadsheet_());
  Logger.log('ĐÃ KIỂM TRA XONG các trang tính.');
}

/* ---------- Cập nhật KPI từ các bảng kê khai của đơn vị (Quản trị › Cập nhật KPI từ link) ----------
 * o.sources: danh sách nguồn quản trị khai trong phần mềm, mỗi nguồn = { unit, book (mã bảng tính), tab (tên trang của cán bộ), userId (CCCD) }.
 * Mỗi lượt gọi xử lý một đoạn nguồn bắt đầu từ o.from và trả về next để trình duyệt gọi tiếp.
 * o.mode: 'check' rà soát cập nhật (không ghi) · 'write' cập nhật · 'delcheck' rà soát xoá theo link (không ghi) · 'del' xoá theo link.
 * Quy tắc: mỗi dòng vào đúng kỳ tháng theo ngày; dòng không ngày hoặc kỳ đã khoá thì bỏ qua; việc mới thì thêm; việc đổi mã, số lượng, ngày
 * hoặc điểm chấm thì ghi lại; việc đã có minh chứng, phản hồi hoặc do cấp trên giao thì giữ nguyên; dòng chỉ có ở phần mềm thì GIỮ, không xoá.
 * Xoá theo link (chỉ khi quản trị bấm riêng): trong những kỳ tháng mà trang nguồn của cán bộ có dòng, việc nào ở phần mềm không còn trên link thì xoá;
 * giữ lại việc có minh chứng, phản hồi, việc do cấp trên giao, và việc vẫn còn trên link dưới dạng dòng không ngày. Kỳ đã khoá và trang đọc lỗi không bị đụng tới.
 * Đọc nguồn không giữ khoá; chỉ giữ khoá trong lúc ghi để người đang dùng phần mềm không phải chờ lâu. */
var KPI_LINK = { readMs: 12000, maxTabs: 12, maxPlans: 12 }; // mỗi lượt: đọc tối đa 12 giây / 12 trang, ghi tối đa khoảng 12 phiếu để không giữ khoá lâu
function KPI_linkSync_(ss, o) {
  var all = o.sources || [], from = Math.max(0, Number(o.from) || 0), mode = o.mode || 'check', delMode = mode === 'del' || mode === 'delcheck', write = mode === 'write' || mode === 'del', t0 = Date.now();
  var HL = { 'Hoàn thành 100%': 1, 'Hoàn thành từ 80% đến dưới 100%': 0.8, 'Hoàn thành từ 60% đến dưới 80%': 0.5, 'Hoàn thành dưới 60%': 0 },
    QL = { 'Đạt yêu cầu': 1, 'Sai sót cơ bản': 0.8, 'Sai sót nghiêm trọng': 0.5, 'Sản phẩm không sử dụng được': 0 },
    TL = { 'Đúng hoặc trước thời hạn': 1, 'Chậm dưới 01 ngày': 0.8, 'Chậm từ 01 đến dưới 02 ngày': 0.5, 'Chậm từ 02 ngày trở lên': 0 };
  var num = function (v) { var x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : 0; }, pad = function (v) { v = String(v).trim(); return /^\d{9,11}$/.test(v) ? ('000' + v).slice(-12) : v; };
  var PER = {}, PNAME = {}, snap = makeSheetStore_(ss), nz = function (v) { return String(v).replace(/\s+/g, ' ').trim().toLowerCase(); };
  snap.all('Periods').forEach(function (p) { PNAME[String(p.id)] = String(p.name); var m = String(p.startDate).match(/^(\d{4})-(\d{2})/); if (m && String(p.type) === 'thang' && String(p.status) !== 'khoa') PER[m[1] + '-' + m[2]] = String(p.id); });
  var mapped = {}; all.forEach(function (s) { (mapped[s.book] || (mapped[s.book] = {}))[s.tab] = 1; });
  /* 1. Đọc các trang nguồn của đoạn này (không giữ khoá) */
  var books = {}, DATA = [], unmapped = [], i = from;
  for (; i < all.length && (i === from || (Date.now() - t0 < KPI_LINK.readMs && i - from < KPI_LINK.maxTabs)); i++) {
    var s = all[i], d = { i: i, id: pad(s.userId), unit: s.unit, tab: s.tab, groups: {}, extra: [], list: [], rows: 0, add: 0, upd: 0, same: 0, noDate: 0, badCode: 0, kept: 0, del: 0, delScored: 0, keepLink: 0, keepOther: 0, err: '' };
    DATA.push(d);
    try {
      var book = books[s.book];
      if (!book) {
        book = books[s.book] = SpreadsheetApp.openById(s.book);
        book.getSheets().forEach(function (x) { var n = x.getName(); if (/^[ĐD]c\s/i.test(n) && !mapped[s.book][n]) unmapped.push({ unit: s.unit, tab: n }); });
      }
      var sh = book.getSheetByName(s.tab);
      if (!sh) { // trang bị đổi tên hoặc đã xoá: gợi ý các trang của bảng tính này chưa được khai
        var free = book.getSheets().map(function (x) { return x.getName(); }).filter(function (n) { return !mapped[s.book][n]; });
        d.err = 'Không thấy trang “' + s.tab + '” trong bảng tính nguồn (có thể đã đổi tên).' + (free.length ? ' Các trang chưa khai của bảng tính này: ' + free.join(', ') + '.' : '');
        continue;
      }
      var seen = {};
      sh.getDataRange().getDisplayValues().slice(2).forEach(function (r) {
        if (!String(r[1] || '').trim()) return;
        d.rows++;
        var v = String(r[2] || '').trim(), m = v.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/), mk = '', iso = '';
        if (m) { iso = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); mk = m[3] + '-' + ('0' + m[2]).slice(-2); }
        else { var m2 = v.match(/T\s*(\d{1,2})\s*\/\s*(\d{4})/i); if (m2) mk = m2[2] + '-' + ('0' + m2[1]).slice(-2); }
        var name = String(r[1]).trim().replace(/\s*\n\s*/g, ' '), pid = mk ? PER[mk] : null;
        if (!pid) { d.noDate++; d.extra.push(name); return; }
        var k = pid + '|' + name + '|' + iso; seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) name += ' (' + seen[k] + ')';
        var code = String(r[6] || '').trim(), qty = num(r[10]), x = { name: name, workDate: iso, code: code, qty: qty || '' };
        if (!code) { x.type = String(r[3] || '').trim(); x.purpose = String(r[4] || '').trim(); }
        if (r[13] && r[14] && r[15] && (r[13] in HL) && (r[14] in QL) && (r[15] in TL)) { x.h = HL[r[13]]; x.q = QL[r[14]]; x.t = TL[r[15]]; if (String(r[17] || '').trim()) x.note = String(r[17]).trim(); }
        (d.groups[pid] || (d.groups[pid] = [])).push(x);
      });
    } catch (e) { d.err = 'Không đọc được nguồn: ' + e.message; }
  }
  var next = i, lock = null;
  /* 2. So với phần mềm; có ghi thì giữ khoá từ lúc so đến lúc ghi xong */
  if (write) {
    lock = LockService.getScriptLock();
    try { lock.waitLock(25000); } catch (e) { throw new Error('Máy chủ đang bận ghi dữ liệu, vui lòng bấm lại sau ít giây.'); }
  }
  try {
    var store = write ? makeSheetStore_(ss) : snap, users = {}, cat = {}, evBy = {}, tasksBy = {}, rev = {}, evd = {};
    store.all('Users').forEach(function (u) { users[pad(u.id)] = String(u.fullName); });
    store.all('Catalog').forEach(function (c) { cat[String(c.id)] = 1; });
    store.all('Evaluations').forEach(function (e) { evBy[String(e.periodId) + '|' + pad(e.userId)] = e; });
    store.all('Tasks').forEach(function (t) { var k = String(t.evalId); (tasksBy[k] || (tasksBy[k] = [])).push(t); });
    store.all('Reviews').forEach(function (r) { rev[String(r.id)] = r; });
    store.all('Evidence').forEach(function (x) { evd[String(x.taskId)] = 1; });
    DATA.forEach(function (d) {
      d.plans = []; d.name = users[d.id] || '';
      if (d.err) return;
      if (!d.name) { d.err = 'Không thấy người dùng có CCCD ' + d.id + ' trong phần mềm.'; return; }
      var ex = {}; d.extra.forEach(function (n) { n = nz(n); ex[n] = (ex[n] || 0) + 1; });
      Object.keys(d.groups).forEach(function (pid) {
        var ev = evBy[pid + '|' + d.id], ts = ev ? (tasksBy[String(ev.id)] || []) : [], used = {}, add = [], del = [], items = d.groups[pid], match = [];
        items.forEach(function (x, i) { for (var k = 0; k < ts.length; k++) { var t = ts[k]; if (!used[t.id] && String(t.name) === x.name && String(t.workDate) === x.workDate) { used[t.id] = 1; match[i] = t; break; } } });
        items.forEach(function (x, i) { if (match[i]) return; for (var k = 0; k < ts.length; k++) { var t = ts[k]; if (!used[t.id] && String(t.name) === x.name) { used[t.id] = 1; match[i] = t; break; } } });
        if (delMode) { // việc ở phần mềm không khớp dòng nào trên link
          var ids = [];
          ts.forEach(function (t) {
            if (used[t.id]) return;
            var id = String(t.id), n = nz(t.name), keep = evd[id] || String(t.by || '') || String(t.feedback || '');
            if (!keep && ex[n] > 0) { ex[n]--; d.keepLink++; return; }
            if (keep) { d.keepOther++; return; }
            ids.push(id); d.del++; if (rev[id]) d.delScored++;
            if (d.list.length < 400) d.list.push({ p: PNAME[pid] || pid, date: String(t.workDate), code: String(t.code), sc: rev[id] ? 1 : 0, name: String(t.name).slice(0, 160) });
          });
          if (ids.length) d.plans.push({ pid: pid, add: [], del: ids });
          return;
        }
        var nAdd = 0, nUpd = 0;
        items.forEach(function (x, i) {
          if (x.code && !cat[x.code]) { d.badCode++; return; }
          var t = match[i];
          if (!t) { add.push(x); nAdd++; return; }
          var r = rev[String(t.id)], locked = !!r && String(r.lock) === 'Khoá';
          var chg = String(t.code) !== x.code || (x.qty > 0 && Math.abs(Number(t.qty) - Math.round(x.qty * 100) / 100) > 1e-9) || String(t.workDate) !== x.workDate;
          var sc = !!x.code && x.h !== undefined && (!locked || Number(r.h) !== x.h || Number(r.q) !== x.q || Number(r.t) !== x.t);
          if (!chg && !sc) { d.same++; return; }
          if (evd[String(t.id)] || String(t.feedback || '') || String(t.by || '')) { d.kept++; return; }
          var y = x;
          if (x.h === undefined && locked) { y = {}; Object.keys(x).forEach(function (k) { y[k] = x[k]; }); y.h = Number(r.h); y.q = Number(r.q); y.t = Number(r.t); if (String(r.note || '')) y.note = String(r.note); }
          del.push(String(t.id)); add.push(y); nUpd++;
        });
        d.add += nAdd; d.upd += nUpd;
        if (add.length) d.plans.push({ pid: pid, add: add, del: del });
      });
    });
    /* 3. Ghi: xoá bản cũ của các việc có thay đổi rồi nạp lại theo nguồn (xoá theo link: chỉ xoá, nạp danh sách rỗng để phiếu tính lại). Hết giờ thì dừng trước người kế tiếp, lượt sau làm tiếp từ người đó. */
    if (write) {
      var todo = [], nPlans = 0;
      for (var k = 0; k < DATA.length; k++) {
        if (todo.length && nPlans + DATA[k].plans.length > KPI_LINK.maxPlans) { next = DATA[k].i; DATA = DATA.slice(0, k); break; }
        todo.push(DATA[k]); nPlans += DATA[k].plans.length;
      }
      if (nPlans) {
        todo.forEach(function (d) { d.plans.forEach(function (p) { p.del.forEach(function (id) { store.remove('Tasks', id); if (rev[id]) store.remove('Reviews', id); }); }); });
        SpreadsheetApp.flush();
        var core = KPI_createCore(makeSheetStore_(ss), makeEnv_());
        todo.forEach(function (d) { d.plans.forEach(function (p) { core.pp2Import(d.id, p.pid, p.add); }); });
        core.pp2Migrate();
        SpreadsheetApp.flush();
      }
    }
  } finally { if (lock) lock.releaseLock(); }
  return { next: next, total: all.length, write: write, mode: mode, unmapped: unmapped, secs: Math.round((Date.now() - t0) / 1000),
    people: DATA.map(function (d) { return { tab: d.tab, unit: d.unit, name: d.name, rows: d.rows, add: d.add, upd: d.upd, same: d.same, noDate: d.noDate, badCode: d.badCode, kept: d.kept, del: d.del, delScored: d.delScored, keepLink: d.keepLink, keepOther: d.keepOther, list: delMode ? d.list : [], err: d.err }; }) };
}

/* ---------- KPI lãnh đạo › Giải thích công cụ ----------
 * Trang tính mo_hinh: dòng 1 là tên cột (ma, so, cong_cu, tac_gia, muc_dich, cach_lam, cach_doc, luu_y, tai_lieu), mỗi dòng sau là một công cụ.
 * Chỉ đọc; quản trị sửa chữ ngay trên trang tính, lần bấm "Giải thích" kế tiếp hiện nội dung mới. Không liên quan tới các bảng dữ liệu khác. */
function KPI_modelInfo_(ss, id) {
  var sh = ss.getSheetByName('mo_hinh');
  if (!sh) return null;
  var v = sh.getDataRange().getDisplayValues(), head = v[0].map(function (h) { return String(h).trim(); });
  for (var i = 1; i < v.length; i++) {
    if (String(v[i][0]).trim() !== String(id)) continue;
    var o = {};
    head.forEach(function (h, j) { if (h) o[h] = String(v[i][j]); });
    return o;
  }
  return null;
}

/* ---------- Trang baocaohocNQ7 ----------
 * Bảng tính riêng, không đụng dữ liệu KPI. Cột: A họ tên, C số CCCD, F đã học (X), G ngày giờ, I đơn vị cơ sở.
 * Không gửi: chỉ trả thống kê. Có cccd: đánh dấu đã học. Có thêm name + unit: ghi người chưa có trong danh sách.
 * Trang mở công khai: chỉ trả họ tên của đúng số CCCD vừa báo cáo (để chúc mừng), không trả thông tin nào khác. */
var NQ7_SHEET_ID = '12A8Fzae11OQFuz0cDgvM10-zAN4nhdqUMoEkmzFit6U', NQ7_GID = 1634304238;

function NQ7_handle_(d) {
  var lock = null;
  try {
    var cccd = String(d.cccd || '').trim(), out = { status: 'stats' };
    if (cccd) {
      if (!/^\d{12}$/.test(cccd)) return { ok: false, error: 'Số Căn cước công dân phải gồm đúng 12 chữ số.' };
      lock = LockService.getScriptLock();
      try { lock.waitLock(28000); }
      catch (x) { lock = null; return { ok: false, error: 'Máy chủ đang bận ghi dữ liệu, vui lòng bấm lại sau ít giây.' }; }
    }
    var sh = SpreadsheetApp.openById(NQ7_SHEET_ID).getSheets().filter(function (s) { return s.getSheetId() === NQ7_GID; })[0];
    var last = sh.getLastRow(), rows = sh.getRange(1, 1, last, 9).getDisplayValues().slice(1);
    if (cccd) {
      var i = rows.findIndex(function (r) { return r[2].trim() === cccd; }), now = new Date();
      if (i >= 0 && rows[i][5].trim()) {
        out = { status: 'already', time: rows[i][6], name: rows[i][0].trim() }; // giữ ngày giờ báo cáo lần đầu
      } else if (i >= 0) {
        sh.getRange(i + 2, 7).setNumberFormat('dd/MM/yyyy HH:mm:ss');
        sh.getRange(i + 2, 6, 1, 2).setValues([['X', now]]);
        rows[i][5] = 'X'; out = { status: 'marked', name: rows[i][0].trim() };
      } else if (!d.name && !d.unit) {
        out = { status: 'notfound' };
      } else {
        var name = String(d.name || '').normalize('NFC').replace(/\s+/g, ' ').trim(), unit = String(d.unit || '');
        if (!/^\p{L}[\p{L} .'-]{1,79}$/u.test(name)) return { ok: false, error: 'Vui lòng nhập họ và tên (chỉ gồm chữ cái).' };
        if (!unit || !rows.some(function (r) { return r[8].trim() === unit; })) return { ok: false, error: 'Vui lòng chọn đơn vị cơ sở trong danh sách.' };
        sh.insertRowAfter(last);
        sh.getRange(last + 1, 3).setNumberFormat('@'); // giữ số 0 ở đầu
        sh.getRange(last + 1, 7).setNumberFormat('dd/MM/yyyy HH:mm:ss');
        var row = [name.toLocaleUpperCase('vi'), '', cccd, '', '', 'X', now, '', unit];
        sh.getRange(last + 1, 1, 1, 9).setValues([row]);
        rows.push(row); out = { status: 'added', name: row[0] };
      }
      SpreadsheetApp.flush();
    }
    var by = {};
    rows.forEach(function (r) {
      var u = r[8].trim();
      if (!u) return;
      by[u] = by[u] || { name: u, total: 0, done: 0 };
      by[u].total++;
      if (r[5].trim()) by[u].done++;
    });
    out.units = Object.keys(by).map(function (u) { return by[u]; });
    return { ok: true, data: out };
  } catch (x) {
    return { ok: false, error: 'Lỗi máy chủ: ' + x.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}
