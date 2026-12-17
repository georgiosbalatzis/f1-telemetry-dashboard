// Checks src/styles/tokens.css against config/design-tokens.json. Needs no network and no F1 Stories checkout.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const manifest = JSON.parse(read('config/design-tokens.json'));
const css = read('src/styles/tokens.css')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/@import[^;]+;/g, '');
const normalize = (value) => value.trim().replace(/\s+/g, ' ');
const normalizeSelector = (selector) => normalize(selector).replace(/=\s*'([^']*)'/g, '="$1"');
const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
function declarations(selector) {
  const target = normalizeSelector(selector);
  const matches = blocks.filter((match) => normalizeSelector(match[1]) === target);
  assert.ok(matches.length, `Missing token scope: ${selector}`);
  return Object.fromEntries(
    matches.flatMap((match) =>
      [...match[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, key, value]) => [
        key,
        normalize(value),
      ]),
    ),
  );
}
function resolve(key, tokens, seen = []) {
  assert.ok(Object.hasOwn(tokens, key), `Missing token: ${key}`);
  assert.ok(!seen.includes(key), `Circular alias: ${[...seen, key].join(' -> ')}`);
  return tokens[key].replace(/var\((--[\w-]+)\)/g, (_, alias) =>
    resolve(alias, tokens, [...seen, key]),
  );
}

assert.equal(manifest.source, 'styles/editorial.css', 'Main-site CSS remains authoritative');
const light = declarations(':root');
const dark = { ...light, ...declarations(':root[data-theme="dark"]') };
for (const [theme, tokens] of Object.entries({ light, dark })) {
  for (const [key, value] of Object.entries(manifest.themes[theme])) {
    assert.equal(resolve(key, tokens), value, `${theme}: ${key}`);
  }
  for (const [alias, canonical] of Object.entries(manifest.aliases)) {
    assert.equal(
      resolve(alias, tokens),
      manifest.themes[theme][canonical],
      `${theme} alias: ${alias}`,
    );
  }
  for (const [key, value] of Object.entries(manifest.fixedInversion)) {
    assert.equal(resolve(key, tokens), value, `${theme} fixed surface: ${key}`);
  }
}
// Fixed-dark technical panels use the dark UI palette even on a light page.
const technical = { ...light, ...declarations('.gap-card, .track-panel') };
for (const [local, canonical] of Object.entries({
  '--surface': '--bg-surface',
  '--line': '--border',
  '--text': '--text-primary',
  '--text-strong': '--text-primary',
  '--text-muted': '--text-secondary',
  '--text-dim': '--text-secondary',
  '--accent': '--accent',
  '--focus': '--accent',
}))
  assert.equal(
    resolve(local, technical),
    manifest.themes.dark[canonical],
    `Fixed-dark panel: ${local}`,
  );
console.log('Tokens match config/design-tokens.json.');
