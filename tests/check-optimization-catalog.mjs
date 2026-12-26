// Verifies the client optimization catalog and PowerShell OptimizeDefs stay in sync.
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('web/optimize-data.js', 'utf8'), ctx);

const app = fs.readFileSync('web/app.js', 'utf8');
const i = app.indexOf('var OPT_TWEAKS = [');
const j = app.indexOf('\n  ];', i);
if (i < 0 || j < 0) throw new Error('base OPT_TWEAKS block not found');
const baseCtx = {};
vm.createContext(baseCtx);
vm.runInContext(app.slice(i, j + 5), baseCtx);

const all = [...baseCtx.OPT_TWEAKS, ...ctx.OPT_EXTRA];
const ids = all.map(t => t.id);
const problems = [];
if (all.length < 100) problems.push('client catalog has only ' + all.length + ' tweaks');
if (new Set(ids).size !== ids.length) problems.push('duplicate client tweak ids');
for (const t of all) {
  if (!t.id || !t.cat || !t.ru || !t.en) problems.push('bad metadata: ' + t.id);
  else if (!t.ru.title || !t.en.title || !t.ru.summary || !t.en.summary || !t.ru.what || !t.en.what || !t.ru.why || !t.en.why) problems.push('incomplete metadata: ' + t.id);
  if (t.ru && !t.ru.caution || t.en && !t.en.caution) problems.push('missing caution: ' + t.id);
  if (!ctx.OPT_TIERS[t.id]) problems.push('missing tier: ' + t.id);
}
const ps = fs.readFileSync('engine/Optimization.ps1', 'utf8');
const cut = ps.indexOf('function Get-OptimizeBackupPath');
if (cut < 0) throw new Error('Optimization.ps1 marker not found');
const engineIds = [...ps.slice(0, cut).matchAll(/^    '([a-z0-9-]+)' = @\{/gm)].map(m => m[1]);
const engineAdmin = {};
for (const m of ps.slice(0, cut).matchAll(/^    '([a-z0-9-]+)' = @\{\r?\n        Kind = '[^']+'; RequiresAdmin = \$(true|false)/gm)) engineAdmin[m[1]] = m[2] === 'true';
const clientSet = new Set(ids);
const engineSet = new Set(engineIds);
if (engineIds.length !== all.length) problems.push('engine count ' + engineIds.length + ' != client count ' + all.length);
for (const id of ids) if (!engineSet.has(id)) problems.push('no engine definition: ' + id);
for (const id of engineIds) if (!clientSet.has(id)) problems.push('no client metadata: ' + id);
for (const t of all) if (engineAdmin[t.id] !== !!t.admin) problems.push('admin mismatch: ' + t.id);

if (problems.length) {
  console.error(problems.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log('Optimization catalog OK: ' + all.length + ' tweaks, ' + new Set(all.map(t => t.cat)).size + ' categories.');
