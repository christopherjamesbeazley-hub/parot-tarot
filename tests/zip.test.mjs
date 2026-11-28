import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createZip, crc32 } from '../js/zip.js';

test('crc32 matches the reference value', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('zip opens and verifies with an independent reader', () => {
  const bytes = new Uint8Array(5000).map((_, i) => (i * 31) % 256);
  const zip = createZip([
    { name: 'data/deck.json', data: '{"ok":true}' },
    { name: 'assets/cards/custom/major-00.webp', data: bytes },
    { name: 'naïve-ünïcode.txt', data: 'hello' },
  ]);
  const dir = mkdtempSync(join(tmpdir(), 'zip-'));
  const file = join(dir, 'a.zip');
  writeFileSync(file, zip);
  const out = execFileSync('python3', ['-I', '-c', `
import zipfile,sys,json
z=zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
print(json.dumps({n:len(z.read(n)) for n in z.namelist()}))`, file]).toString();
  assert.deepEqual(JSON.parse(out), { 'data/deck.json': 11, 'assets/cards/custom/major-00.webp': 5000, 'naïve-ünïcode.txt': 5 });
});
