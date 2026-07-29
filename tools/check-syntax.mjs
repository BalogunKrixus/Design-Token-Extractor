/**
 * Parses every shipped file.
 *
 * This exists because of a specific failure mode: a stray backtick inside the
 * stylesheet's template literal terminates the string early. Nothing throws,
 * the extension loads, and the panel renders completely unstyled — while a
 * DOM-level test suite goes on passing. Parsing first catches it in a second.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { glob } from 'node:fs/promises';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const files = [];
for await (const f of glob('{src,tools,test}/**/*.{js,mjs}', { cwd: ROOT })) files.push(f);
files.sort();

let failed = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', join(ROOT, file)], { stdio: 'pipe' });
  } catch (err) {
    failed++;
    console.error(`  parse error  ${file}`);
    console.error(String(err.stderr || err.message).split('\n').slice(0, 4).join('\n'));
  }
}

// The stylesheet is a string, so a syntax error inside it is invisible to the
// parser. Check the CSS body separately for the character that would end it.
const styles = readFileSync(join(ROOT, 'src/ui/styles.js'), 'utf8');
const open = styles.indexOf('DTE.styles = `');
const close = styles.lastIndexOf('`;');
const css = styles.slice(open + 14, close);
if (css.includes('`')) {
  failed++;
  console.error('  stray backtick inside the stylesheet template literal');
}
const braces = (css.match(/{/g) || []).length - (css.match(/}/g) || []).length;
if (braces !== 0) {
  failed++;
  console.error(`  unbalanced braces in the stylesheet (${braces > 0 ? '+' : ''}${braces})`);
}

console.log(failed ? `${failed} problem(s)` : `${files.length}/${files.length} files parse`);
process.exit(failed ? 1 : 0);
