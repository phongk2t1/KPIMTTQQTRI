// Chạy: node apps-script/nq7.test.js — thử NQ7_handle_ với bảng tính giả.
const fs = require('fs'), assert = require('assert'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8');
let locks = 0;
const row = (n, c, f, u) => [n, '', c, '', '', f, '', '', u];
const data = [row('Họ và tên', 'Số CCCD', 'Đã học', 'Đơn vị cơ sở'), row('A', '000000000001', '', 'ĐV1'), row('B', '000000000002', '', ' ĐV2 ')];
const sheet = {
  getSheetId: () => 1634304238, getLastRow: () => data.length,
  insertRowAfter: n => data.splice(n, 0, row('', '', '', '')),
  getRange: (r, c, h = 1, w = 1) => ({
    getDisplayValues: () => data.slice(r - 1, r - 1 + h).map(x => x.slice(c - 1, c - 1 + w).map(String)),
    setNumberFormat() {}, setValues: v => v.forEach((x, i) => x.forEach((y, j) => { data[r - 1 + i][c - 1 + j] = y; }))
  })
};
const run = new Function('SpreadsheetApp', 'LockService', src + '\nreturn NQ7_handle_;')(
  { openById: () => ({ getSheets: () => [sheet] }), flush() {} },
  { getScriptLock: () => ({ waitLock: () => locks++, releaseLock: () => locks-- }) });
module.exports = run;
if (require.main === module) {
  assert.deepStrictEqual(run({}).data.units, [{ name: 'ĐV1', total: 1, done: 0 }, { name: 'ĐV2', total: 1, done: 0 }]);
  assert(!run({ cccd: '123' }).ok);
  const m = run({ cccd: '000000000002' }).data; assert.equal(m.status, 'marked'); assert.equal(m.name, 'B');
  assert.equal(data[2][5], 'X'); assert(data[2][6] instanceof Date); assert.equal(data[1][5], '');
  const t = data[2][6];
  assert.equal(run({ cccd: '000000000002' }).data.status, 'already'); assert.strictEqual(data[2][6], t);
  assert.equal(run({ cccd: '000000000009' }).data.status, 'notfound'); assert.equal(data.length, 3);
  assert(!run({ cccd: '000000000009', name: '=1+1', unit: 'ĐV1' }).ok);
  assert(!run({ cccd: '000000000009', name: 'Lê Na', unit: 'lạ' }).ok); assert.equal(data.length, 3);
  const d = run({ cccd: '000000000009', name: ' lê  thị na ', unit: 'ĐV2' }).data;
  assert.equal(d.status, 'added'); assert.equal(d.name, 'LÊ THỊ NA'); assert.deepStrictEqual(d.units[1], { name: 'ĐV2', total: 2, done: 2 });
  assert.equal(data[3][0], 'LÊ THỊ NA'); assert.equal(data[3][2], '000000000009'); assert.equal(data[3][8], 'ĐV2');
  assert.equal(locks, 0);
  console.log('NQ7: đạt');
}
