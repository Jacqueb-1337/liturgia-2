/** @jest-environment node */
const { readLegacySongs, findFiles, isSQLite } = require('../lib/legacyEasyWorship');
const fs = require('fs');
const os = require('os');
const path = require('path');

function fixture(kind = 'large') {
  const header = 1024, size = 50 + 50 + 30, db = Buffer.alloc(header + 1024);
  db.writeUInt16LE(size, 0); db.writeUInt16LE(header, 2); db[5] = 1;
  db.writeUInt32LE(1, 6); db.writeUInt16LE(1, 14); db.writeUInt16LE(3, 33);
  Buffer.from([1,50,1,50,12,30]).copy(db, 120);
  Buffer.from('Title\0Author\0Words\0').copy(db, 120 + 3 * 6 + 265);
  db.writeInt16LE(0, header + 4);
  const row = db.subarray(header + 6);
  row.write('Test song'); row.write('Test author', 50);
  const rtf = Buffer.from(kind === 'inline' ? '{\\rtf1 hi}' : '{\\rtf1 ' + 'x'.repeat(64) + '}');
  rtf.copy(row, 100, 0, 20);
  row.writeUInt32LE(rtf.length, 124);
  const memo = Buffer.alloc(8192), base = 4096;
  if (kind !== 'inline') {
    const index = kind === 'small' ? 63 : 255;
    row.writeUInt32LE(base + index, 120); row.writeUInt16LE(1, 128);
    memo[base] = kind === 'small' ? 3 : 2; memo.writeUInt16LE(1, base + 1);
    if (kind === 'small') {
      const entry = base + 12 + index * 5;
      memo[entry] = 21; memo[entry + 1] = Math.ceil(rtf.length / 16);
      memo.writeUInt16LE(1, entry + 2); memo[entry + 4] = (rtf.length - 1) % 16 + 1;
      rtf.copy(memo, base + 336);
    } else {
      memo.writeUInt32LE(rtf.length, base + 3); memo.writeUInt16LE(1, base + 7);
      rtf.copy(memo, base + 9);
    }
  }
  return { db, memo, rtf };
}
test.each(['inline','large','small'])('reads %s lyric storage', kind => {
  const { db, memo, rtf } = fixture(kind);
  expect(readLegacySongs(db, memo)).toEqual([{title:'Test song',author:'Test author',copyright:'',rtf:rtf.toString()}]);
});
test('missing companion and invalid memo pointers report specific errors', () => {
  const { db, memo } = fixture();
  expect(() => readLegacySongs(db)).toThrow(/Songs.MB is missing/);
  expect(() => readLegacySongs(db, memo.subarray(0,4096))).toThrow(/memo pointer/);
  memo[4105] = 0;
  expect(() => readLegacySongs(db, memo)).toThrow(/prefix mismatch/);
});
test('rejects an unsupported database instead of importing garbage', () => {
  expect(() => readLegacySongs(Buffer.alloc(120))).toThrow(/header/);
  expect(isSQLite(Buffer.from('SQLite format 3\0'))).toBe(true);
});
test('matches companion names case-insensitively', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-ew-'));
  try {
    fs.writeFileSync(path.join(dir,'SONGS.DB'),'');
    fs.writeFileSync(path.join(dir,'Songs.MB'),'');
    expect(findFiles(dir)).toEqual({songs:path.join(dir,'SONGS.DB'),memo:path.join(dir,'Songs.MB'),words:undefined});
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
