/** Checks the theme's colour pairs against WCAG AA (4.5:1 text, 3:1 icons and outlines), in both themes. */
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// theme.ts imports React Native, so only its plain colour tables are evaluated here.
const src = readFileSync(new URL('../src/lib/theme.ts', import.meta.url), 'utf8');
const js = ts.transpile(src, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext });
const tables = js.slice(js.indexOf('const light = {'), js.indexOf('/** Soft elevation')) + js.slice(js.indexOf('const modeLight'), js.indexOf('export const themes'));
const { light, dark, gradients, gradientsDark, skyLight, skyDark, modeLight, modeDark } = new Function(`${tables}; return { light, dark, gradients, gradientsDark, skyLight, skyDark, modeLight, modeDark };`)();

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const TEXT = [
  ['text', 'bg'], ['text', 'surface'], ['text', 'surfaceAlt'], ['textMuted', 'bg'], ['textMuted', 'surface'], ['textMuted', 'surfaceAlt'],
  ['placeholder', 'surface'], ['placeholder', 'surfaceAlt'], ['primary', 'bg'], ['primary', 'surface'], ['primary', 'primarySoft'], ['primaryDark', 'primarySoft'],
  ['onPrimary', 'primary'], ['onAccent', 'accent'], ['onAlert', 'alert'], ['alert', 'surface'], ['alert', 'bg'], ['alert', 'alertSoft'], ['alertText', 'alertSoft'],
  ['success', 'surface'], ['success', 'successSoft'], ['successText', 'successSoft'], ['warnText', 'warnBg'], ['warnText', 'warnTile'], ['warnText', 'accentSoft'],
  ['text', 'warnBg'], ['textMuted', 'warnBg'], ['coinText', 'coin'], ['billText', 'bill'], ['live', 'liveSoft'],
  ['text', 'wash'], ['textMuted', 'wash'], ['primary', 'wash'], ['text', 'washWarm'], ['textMuted', 'washWarm'], ['textMuted', 'accentSoft'], ['alertText', 'surface'],
];
const OUTLINE = [['borderStrong', 'surface'], ['primary', 'surfaceAlt']];

let bad = 0;
let count = 0;
const check = (name, fg, bg, min) => {
  count += 1;
  const r = ratio(fg, bg);
  if (r < min) {
    bad += 1;
    console.error(`✗ ${name}: ${r.toFixed(2)}:1, needs ${min}:1`);
  }
};
for (const [theme, c, modes, grads, skies] of [['light', light, modeLight, gradients, skyLight], ['dark', dark, modeDark, gradientsDark, skyDark]]) {
  for (const [f, b] of TEXT) check(`${theme} ${f} on ${b}`, c[f], c[b], 4.5);
  for (const [f, b] of OUTLINE) check(`${theme} ${f} on ${b}`, c[f], c[b], 3);
  for (const [mode, m] of Object.entries(modes)) {
    check(`${theme} ${mode} on soft`, m.color, m.soft, 4.5);
    check(`${theme} ${mode} on surface`, m.color, c.surface, 4.5);
    check(`${theme} white on ${mode} solid`, '#FFFFFF', m.solid, 4.5);
  }
  for (const [phase, sky] of Object.entries(skies)) for (const stop of sky.stops) for (const f of ['text', 'textMuted', 'primary']) check(`${theme} ${f} on ${phase} sky ${stop}`, c[f], stop, 4.5);
  for (const g of ['hero', 'alert', 'success']) for (const stop of grads[g]) check(`${theme} white on ${g} gradient ${stop}`, '#FFFFFF', stop, 4.5);
}
console.log(bad ? `${bad} of ${count} colour pairs fail` : `✓ ${count} colour pairs meet WCAG AA`);
process.exit(bad ? 1 : 0);
