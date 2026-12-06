'use strict';

// Read-only importer for legacy EasyWorship Paradox song tables (v7 layout).
// No BDE, external runtime, or conversion utility is required.
const fs = require('fs');
const path = require('path');
const decoder = new TextDecoder('windows-1252');
const decode = b => decoder.decode(b.subarray(0, b.indexOf(0) < 0 ? b.length : b.indexOf(0))).trim();
const sqliteMagic = Buffer.from('SQLite format 3\0');
function findFiles(dir) {
  const names = fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name);
  const get = name => { const found = names.find(n => n.toLowerCase() === name); return found && path.join(dir, found); };
  return { songs: get('songs.db'), words: get('songwords.db'), memo: get('songs.mb') };
}
function isSQLite(data) { return data.subarray(0, 16).equals(sqliteMagic); }
function invalid(message) { throw new Error('Legacy EasyWorship: ' + message); }
function readLegacySongs(db, memo) {
  if (db.length < 120 || isSQLite(db)) invalid('not a supported Paradox song table.');
  const recordSize = db.readUInt16LE(0), headerSize = db.readUInt16LE(2);
  const count = db.readUInt32LE(6), fieldCount = db.readUInt16LE(33);
  const blockSize = db[5] * 1024;
  if (db[4] !== 0 || !recordSize || !fieldCount || fieldCount > 255 || headerSize > db.length || headerSize < 120 + fieldCount * 6 + 265 || blockSize < recordSize + 6 || (db.length - headerSize) % blockSize !== 0) invalid('unsupported or damaged song table header.');
  const fields = new Map();
  let nameOffset = 120 + fieldCount * 6 + 265, offset = 0;
  for (let i = 0; i < fieldCount; i++) {
    const type = db[120 + i * 2], size = db[121 + i * 2];
    const end = db.indexOf(0, nameOffset);
    if (!size || end < nameOffset || end >= headerSize) invalid('damaged field definitions.');
    const name = decode(db.subarray(nameOffset, end)).toLowerCase();
    fields.set(name, {type, size, offset});
    nameOffset = end + 1; offset += size;
  }
  if (offset !== recordSize || fields.get('title')?.type !== 1 || fields.get('author')?.type !== 1 || ![12,13].includes(fields.get('words')?.type) || fields.get('words').size < 10) invalid('unsupported song table schema.');
  const field = (row, name) => { const f = fields.get(name); return f ? row.subarray(f.offset, f.offset + f.size) : Buffer.alloc(0); };
  function readWords(row) {
    const words = field(row, 'words'), leader = words.length - 10;
    const pointer = words.readUInt32LE(leader), length = words.readUInt32LE(leader + 4), modification = words.readUInt16LE(leader + 8);
    if (!length) return '';
    let bytes;
    if (length <= leader) bytes = words.subarray(0, length);
    else {
      if (!memo) invalid('Songs.MB is missing. Copy it from the same EasyWorship database folder as Songs.DB.');
      const index = pointer & 255, base = pointer - index;
      if (!base || base % 4096 || base + 4096 > memo.length) invalid('invalid lyrics memo pointer.');
      const type = memo[base], blocks = memo.readUInt16LE(base + 1);
      let start, end;
      if (type === 2 && index === 255) {
        start = base + 9; end = start + length;
        if (!blocks || base + blocks * 4096 > memo.length || end > base + blocks * 4096 || memo.readUInt32LE(base + 3) !== length || memo.readUInt16LE(base + 7) !== modification) invalid('invalid large lyrics memo.');
      } else if (type === 3 && index < 64) {
        const entry = base + 12 + index * 5;
        const units = memo[entry + 1], tail = memo[entry + 4];
        start = base + memo[entry] * 16; end = start + length;
        const storedLength = (units - 1) * 16 + tail;
        if (start < base + 332 || end > base + 4096 || !units || tail > 16 || storedLength !== length || memo.readUInt16LE(entry + 2) !== modification) invalid('invalid small lyrics memo.');
      } else invalid('unsupported lyrics memo block.');
      bytes = memo.subarray(start, end);
      if (!bytes.subarray(0, leader).equals(words.subarray(0, leader))) invalid('Songs.MB does not match Songs.DB (lyrics prefix mismatch).');
    }
    return decoder.decode(bytes).replace(/\0+$/, '').trim();
  }
  const result = [], visited = new Set();
  let block = db.readUInt16LE(14), previous = 0, seen = 0;
  const maxBlocks = (db.length - headerSize) / blockSize;
  while (block) {
    if (block > maxBlocks || visited.has(block)) invalid('damaged song block chain.');
    visited.add(block);
    const base = headerSize + (block - 1) * blockSize;
    const next = db.readUInt16LE(base), prev = db.readUInt16LE(base + 2), used = db.readInt16LE(base + 4);
    if (prev !== previous || used < -recordSize || used % recordSize !== 0 || used + recordSize + 6 > blockSize) invalid('damaged song block.');
    for (let pos = 0; pos < used + recordSize; pos += recordSize) {
      const row = db.subarray(base + 6 + pos, base + 6 + pos + recordSize);
      seen++;
      const title = decode(field(row, 'title')), author = decode(field(row, 'author'));
      const rtf = readWords(row);
      if (!title || !rtf) continue;
      result.push({ title, author: author || 'Unknown', copyright: decode(field(row, 'copyright')), rtf });
    }
    previous = block; block = next;
  }
  if (seen !== count) invalid('song record count does not match table header.');
  return result;
}
module.exports = { findFiles, isSQLite, readLegacySongs };
