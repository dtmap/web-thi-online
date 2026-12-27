// Một lệnh chạy toàn bộ test: node tests/run.mjs
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
const files = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.test.mjs')).sort();
let failed = 0;
for (const f of files) {
  console.log('\n== ' + f);
  try { execFileSync(process.execPath, [new URL(f, import.meta.url).pathname], { stdio: 'inherit' }); }
  catch { failed++; }
}
console.log(failed ? `\n${failed} file test HỎNG` : `\nTất cả ${files.length} file test đạt`);
process.exit(failed ? 1 : 0);
