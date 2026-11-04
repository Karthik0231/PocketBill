import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

// Full Unicode emoji, pictograph, dingbat, and symbol ranges:
// U+1F000-1FAFF (Emojis & Symbols)
// U+2600-27BF (Misc symbols & Dingbats, checkmarks/crosses)
// U+2B00-2BFF (Misc symbols & arrows)
// U+1F1E6-1F1FF (Regional indicator flags)
// FE0F (Variation Selector-16), 200D (Zero Width Joiner)
// Text dingbats: ✔, ✓, ✕, ✖, ⚠️, ⭐
const EMOJI_REGEX = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}✔✓✕✖⚠️⭐]/u;

const BINARY_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.ico', '.woff', '.woff2', '.ttf', '.eot', '.pdf']);

function walk(dir: string, fileList: string[] = []): string[] {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      if (file !== 'node_modules' && file !== 'dist' && file !== '.git') {
        walk(fullPath, fileList);
      }
    } else {
      const ext = path.extname(file).toLowerCase();
      if (!BINARY_EXTS.has(ext)) {
        fileList.push(fullPath);
      }
    }
  }
  return fileList;
}

describe('Zero-Emoji Policy Compliance Test', () => {
  it('scans src/ and public/ and confirms zero emoji / pictograph code points exist', () => {
    const targets = ['src', 'public'];
    const violations: { file: string; line: number; match: string; text: string }[] = [];

    for (const dir of targets) {
      if (fs.existsSync(dir)) {
        const files = walk(dir);
        for (const file of files) {
          // Exclude this test file itself
          if (file.includes('no-emojis.test.ts')) continue;

          const content = fs.readFileSync(file, 'utf8');
          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const match = line.match(EMOJI_REGEX);
            if (match) {
              violations.push({
                file: path.relative('.', file),
                line: i + 1,
                match: match[0],
                text: line.trim(),
              });
            }
          }
        }
      }
    }

    if (violations.length > 0) {
      const summary = violations.map(v => `${v.file}:${v.line} [${v.match}] => ${v.text}`).join('\n');
      expect.fail(`Found ${violations.length} forbidden emoji/symbol code points in codebase:\n${summary}`);
    }

    expect(violations.length).toBe(0);
  });
});

