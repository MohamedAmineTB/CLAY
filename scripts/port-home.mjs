// Converts prototype index.html pieces into project files. Usage: node scripts/port-home.mjs .
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
const en = fs.readFileSync(path.join(root, 'design-reference/index.html'), 'utf8');
const fr = fs.readFileSync(path.join(root, 'design-reference/index-fr.html'), 'utf8');

const FONT_MAP = [
  [/Anton,\s*Impact,\s*sans-serif/g, 'var(--font-anton),Anton,Impact,sans-serif'],
  [/Archivo,\s*system-ui,\s*sans-serif/g, 'var(--font-archivo),Archivo,system-ui,sans-serif'],
  [/'JetBrains Mono',\s*ui-monospace,\s*monospace/g, "var(--font-jbm),'JetBrains Mono',ui-monospace,monospace"],
];
const fontify = (css) => FONT_MAP.reduce((s, [re, to]) => s.replace(re, to), css);

/* ---------- 1. CSS ---------- */
const headStyle = (html) => html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>'));
let css = headStyle(en);
const frCss = headStyle(fr);
// French-only block: lines present in fr but not en
const enLines = new Set(css.split('\n'));
const frExtra = frCss.split('\n').filter((l) => !enLines.has(l) && l.trim());
// Keep the French rules at their original position in the cascade (later rules in the
// prototype override some of them), scoped so they only apply to <html lang="fr">.
const extra = new Set(frExtra);
const scoped = frCss.split('\n').map((l) => {
  if (!extra.has(l) || l.startsWith('/*')) return l;
  // .m-port/.m-land/.m-hp/.sticky/.paused live ON <html>, so they are attached, not nested.
  const scope = (s) => (/^\.(m-port|m-land|m-hp|sticky|paused)\b/.test(s) ? `:where(html[lang=fr])${s}` : `:where(html[lang=fr]) ${s}`);
  return l.replace(/(^|\})\s*([^{}]+)\{/g, (m, b, sel) => `${b}${sel.split(',').map((s) => scope(s.trim())).join(',')}{`);
}).join('\n');
css = `/* Ported verbatim from design-reference/index.html. Only font-family names were
   replaced with next/font variables, and the French-only rules from index-fr.html were
   kept at their original position, scoped with :where(html[lang=fr]) (zero specificity). */\n` +
  fontify(scoped) + '\n';
fs.mkdirSync(path.join(root, 'src/styles'), { recursive: true });
fs.writeFileSync(path.join(root, 'src/styles/home.css'), css);

/* ---------- 2. SVG -> JSX ---------- */
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const FAMILY = {
  'Anton, Impact, sans-serif': 'var(--font-anton), Anton, Impact, sans-serif',
  'Archivo, system-ui, sans-serif': 'var(--font-archivo), Archivo, system-ui, sans-serif',
  'JetBrains Mono, ui-monospace, monospace': "var(--font-jbm), 'JetBrains Mono', ui-monospace, monospace",
};
function styleObj(str, extra = {}) {
  const o = { ...extra };
  str.split(';').map((d) => d.trim()).filter(Boolean).forEach((d) => {
    const i = d.indexOf(':');
    o[camel(d.slice(0, i).trim())] = d.slice(i + 1).trim();
  });
  return `{{${Object.entries(o).map(([k, v]) => `${k}:${JSON.stringify(v)}`).join(',')}}}`;
}
function attrs(src) {
  const out = [];
  let fontStyle = null, style = '';
  for (const m of src.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"/g)) {
    let [, k, v] = m;
    if (k === 'class') { out.push(`className=${JSON.stringify(v)}`); continue; }
    if (k === 'style') { style = v; continue; }
    if (k === 'font-family') { fontStyle = FAMILY[v] ?? v; continue; }
    if (!k.startsWith('aria-') && !k.startsWith('data-') && k.includes('-')) k = camel(k);
    out.push(`${k}=${JSON.stringify(v)}`);
  }
  if (style || fontStyle) out.push(`style=${styleObj(style, fontStyle ? { fontFamily: fontStyle } : {})}`);
  return out.join(' ');
}
function svgToJsx(svg) {
  // keep <style> blocks as template literals
  const styles = [];
  svg = svg.replace(/<style>([\s\S]*?)<\/style>/g, (_, c) => { styles.push(c); return `@@STYLE${styles.length - 1}@@`; });
  svg = svg.replace(/<([a-zA-Z]+)((?:\s+[^<>]*?)?)\s*(\/?)>/g, (m, tag, a, self) => `<${tag}${a.trim() ? ' ' + attrs(a) : ''}${self ? ' /' : ''}>`);
  svg = svg.replace(/@@STYLE(\d+)@@/g, (_, i) => `<style>{\`${styles[+i]}\`}</style>`);
  return svg;
}

/* Iso illustration (line with class="ph") */
const isoStart = en.indexOf('<svg viewBox="140 50 700 376"');
const isoEnd = en.indexOf('</svg>', isoStart) + 6;
let iso = svgToJsx(en.slice(isoStart, isoEnd));
iso = iso
  .replace(/role="img" aria-label="[^"]*"/, 'role="img" aria-label={labels.aria}')
  .replace('>Waste pit<', '>{labels.c}<').replace('>Lab test<', '>{labels.l}<')
  .replace('>Treatment<', '>{labels.a}<').replace('>Bricks<', '>{labels.y}<');
fs.mkdirSync(path.join(root, 'src/components/home'), { recursive: true });
fs.writeFileSync(path.join(root, 'src/components/home/IsoField.tsx'),
`/* Isometric oil-field illustration, generated from design-reference/index.html (do not hand-edit coordinates). */
export type IsoLabels = { aria: string; c: string; l: string; a: string; y: string };

export default function IsoField({ labels }: { labels: IsoLabels }) {
  return (
    ${iso}
  );
}
`);

/* Rig scene svg */
const rigStart = en.indexOf('<svg id="rig"');
const rigEnd = en.indexOf('</svg>', rigStart) + 6;
let rig = svgToJsx(en.slice(rigStart, rigEnd));
rig = rig
  .replace(/role="img" aria-label="[^"]*"/, 'role="img" aria-label={labels.aria}')
  .replace('>TREATMENT<', '>{labels.treatment}<').replace('>UNIT 01<', '>{labels.unit}<')
  .replace('>OIL WASTE<', '>{labels.oilWaste}<').replace('>LAB OK<', '>{labels.labOk}<');
fs.writeFileSync(path.join(root, 'src/components/home/RigScene.tsx'),
`/* Process-scene rig, generated from design-reference/index.html (do not hand-edit coordinates). */
export type RigLabels = { aria: string; treatment: string; unit: string; oilWaste: string; labOk: string };

export default function RigScene({ labels }: { labels: RigLabels }) {
  return (
    ${rig}
  );
}
`);
console.log('ok', css.length, iso.length, rig.length);
