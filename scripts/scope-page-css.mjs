// Scopes each ported page stylesheet under `.pg-<page>` so page CSS loaded during client-side
// navigation can't leak into other pages. Usage: node scripts/scope-page-css.mjs
import fs from 'node:fs';

function scope(css, prefix) {
  let out = '', i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) { out += css.slice(i); break; }
    const head = css.slice(i, open).trim();
    // find matching close brace
    let depth = 1, j = open + 1;
    while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    const body = css.slice(open + 1, j - 1);
    if (head.startsWith('@media') || head.startsWith('@supports')) out += `${head}{${scope(body, prefix)}}\n`;
    else if (head.startsWith('@')) out += `${head}{${body}}\n`;
    else if (head.startsWith('/*')) {
      const end = head.indexOf('*/') + 2;
      out += head.slice(0, end) + '\n';
      const sel = head.slice(end).trim();
      out += `${sel.split(',').map((s) => `${prefix} ${s.trim()}`).join(',')}{${body}}\n`;
    } else out += `${head.split(',').map((s) => `${prefix} ${s.trim()}`).join(',')}{${body}}\n`;
    i = j;
  }
  return out;
}

for (const p of ['login', 'batch', 'lab', 'marketplace', 'shop', 'impact', 'signup']) {
  const f = `src/styles/${p}.css`;
  let css = fs.readFileSync(f, 'utf8');
  const banner = css.startsWith('/*') ? css.slice(0, css.indexOf('*/') + 2) : '';
  if (css.includes(`.pg-${p} `)) continue;
  css = css.slice(banner.length);
  fs.writeFileSync(f, `${banner}\n/* Scoped under .pg-${p} (scripts/scope-page-css.mjs). */\n${scope(css, `.pg-${p}`)}`);
  console.log('scoped', p);
}
