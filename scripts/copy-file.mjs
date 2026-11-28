// 크로스플랫폼 파일 복사: node scripts/copy-file.mjs <src> <dest> [dest2 ...]
// (기존 build 스크립트의 PowerShell Copy-Item 대체 — Windows/macOS/Linux 모두 동작)
import { copyFileSync } from 'node:fs';

const [src, ...dests] = process.argv.slice(2);
if (!src || dests.length === 0) {
  console.error('사용법: node scripts/copy-file.mjs <src> <dest> [dest2 ...]');
  process.exit(1);
}
for (const dest of dests) copyFileSync(src, dest);
