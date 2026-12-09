#!/usr/bin/env node
/**
 * Hosting check: keeps the design-library kit's own commits from starting app builds and deploys.
 *
 * The kit commits only its own files (scripts/design-library/, design-library/). Hosts that build on every
 * push would otherwise rebuild, or redeploy, the app for those commits. This finds where the repo deploys
 * and sets each host's "skip" rule for the kit's paths.
 *
 *   node scripts/design-library/hosts.mjs              show what was found and what each host needs (changes nothing)
 *   node scripts/design-library/hosts.mjs --apply      apply: edits vercel.json / netlify.toml; Cloudflare Workers via API
 *   --previews off                                     Cloudflare Workers: also turn off builds for non-production branches
 *
 * Cloudflare Workers needs CLOUDFLARE_API_TOKEN (a user-owned token with Workers Builds Configuration: Edit and
 * Workers Scripts: Read) and CLOUDFLARE_ACCOUNT_ID. Without them it prints the settings to make in the dashboard.
 * It only adds to existing lists, never removes anything, and changes nothing that is already set otherwise.
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const ROOT = path.resolve(opt('root') || process.cwd());
const apply = argv.includes('--apply');
const previewsOff = opt('previews') === 'off';
const KIT_GLOBS = ['design-library/*', 'scripts/design-library/*'];
const read = (f) => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { return null; } };
const rows = [];
const say = (host, state, msg, next) => rows.push({ host, state, msg, next });

// ---------- Cloudflare (wrangler config) ----------
const wranglerFile = ['wrangler.jsonc', 'wrangler.json', 'wrangler.toml'].find((f) => read(f) != null);
const wranglerTxt = wranglerFile ? read(wranglerFile) : '';
const wName = wranglerFile ? ((wranglerTxt.match(/^\s*name\s*=\s*["']([^"']+)["']/m) || wranglerTxt.match(/"name"\s*:\s*"([^"]+)"/) || [])[1] || null) : null;
const isPages = /pages_build_output_dir/.test(wranglerTxt);

async function cloudflareWorkers() {
  const dash = `Workers & Pages → ${wName || '(your Worker)'} → Settings → Build`;
  const manual = [`${dash} → Build watch paths: exclude ${KIT_GLOBS.join(' and ')} (production and previews)`, ...(previewsOff ? [`${dash} → Branch control: untick "Builds for non-production branches"`] : [])];
  const token = process.env.CLOUDFLARE_API_TOKEN, acct = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !acct) return say('Cloudflare Workers', apply ? 'manual' : 'todo', `Worker "${wName || '?'}" (${wranglerFile}). Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID to apply by API, or set it in the dashboard.`, manual);
  const api = async (p, init = {}) => {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}${p}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok && j.success !== false, status: r.status, j };
  };
  const scripts = await api('/workers/scripts');
  if (!scripts.ok) return say('Cloudflare Workers', 'error', `Cloudflare refused the token (HTTP ${scripts.status}: ${scripts.j?.errors?.[0]?.message || 'no detail'}). Builds settings need a user-owned token.`, manual);
  const s = (scripts.j.result || []).find((x) => x.id === wName);
  if (!s) return say('Cloudflare Workers', 'skip', `No Worker named "${wName}" in this account; nothing to set.`, []);
  const cfg = await api(`/builds/workers/${s.tag}`);
  if (!cfg.ok) return say('Cloudflare Workers', 'skip', `Worker "${wName}" has no Git repository connected, so pushes don't build it. Nothing to set.`, []);
  const c = cfg.j.result || {};
  const prodEx = c.production_settings?.path_excludes || [], prevEx = c.previews_base_config?.path_excludes || [];
  const body = {};
  const addProd = KIT_GLOBS.filter((g) => !prodEx.includes(g)), addPrev = KIT_GLOBS.filter((g) => !prevEx.includes(g));
  if (addProd.length) body.production_settings = { path_excludes: [...prodEx, ...addProd] };
  if (addPrev.length) body.previews_base_config = { path_excludes: [...prevEx, ...addPrev] };
  if (previewsOff && c.previews_enabled) body.previews_enabled = false;
  const repo = c.git_repository ? `${c.git_repository.provider_account_name || ''}/${c.git_repository.repo_name || ''}`.replace(/^\//, '') : '?';
  const desc = `Worker "${wName}" builds from ${repo} (production branch ${c.git_repository?.branch || '?'}; previews ${c.previews_enabled ? 'on' : 'off'}).`;
  if (!Object.keys(body).length) return say('Cloudflare Workers', 'ok', `${desc} The kit's paths are already excluded.`, []);
  if (!apply) return say('Cloudflare Workers', 'todo', `${desc} Would set: ${JSON.stringify(body)}`, ['run with --apply']);
  const r = await api(`/builds/workers/${s.tag}`, { method: 'PATCH', body: JSON.stringify(body) });
  if (!r.ok) return say('Cloudflare Workers', 'error', `${desc} Cloudflare refused the change (HTTP ${r.status}: ${r.j?.errors?.[0]?.message || 'no detail'}).`, manual);
  say('Cloudflare Workers', 'done', `${desc} Excluded ${KIT_GLOBS.join(', ')}${body.previews_enabled === false ? '; turned off non-production builds' : ''}.`, []);
}

// ---------- Vercel ----------
function vercel() {
  const has = read('vercel.json') != null || fs.existsSync(path.join(ROOT, '.vercel', 'project.json'));
  if (!has) return;
  const cmd = `git diff --quiet HEAD^ HEAD -- . ':(exclude)design-library' ':(exclude)scripts/design-library'`;
  let j = {}; const raw = read('vercel.json');
  if (raw != null) { try { j = JSON.parse(raw); } catch { return say('Vercel', 'error', 'vercel.json is not valid JSON; not changed.', [`set "ignoreCommand": "${cmd}" in vercel.json`]); } }
  if (j.ignoreCommand) return say('Vercel', j.ignoreCommand.includes('design-library') ? 'ok' : 'manual', j.ignoreCommand.includes('design-library') ? 'ignoreCommand already skips kit-only commits.' : `vercel.json already has its own ignoreCommand; left as is.`, j.ignoreCommand.includes('design-library') ? [] : [`make it also skip commits that only change design-library/ and scripts/design-library/`]);
  if (!apply) return say('Vercel', 'todo', `Would add to vercel.json: "ignoreCommand": "${cmd}" (skips builds when a commit only changes the kit's files).`, ['run with --apply']);
  j.ignoreCommand = cmd; fs.writeFileSync(path.join(ROOT, 'vercel.json'), JSON.stringify(j, null, 2) + '\n');
  say('Vercel', 'done', 'Added ignoreCommand to vercel.json: kit-only commits skip the build.', []);
}

// ---------- Netlify ----------
function netlify() {
  const raw = read('netlify.toml'); if (raw == null) return;
  const cmd = `git diff --quiet $CACHED_COMMIT_REF $COMMIT_REF -- . ':(exclude)design-library' ':(exclude)scripts/design-library'`;
  if (/^\s*ignore\s*=/m.test(raw)) return say('Netlify', raw.includes('design-library') ? 'ok' : 'manual', raw.includes('design-library') ? 'build.ignore already skips kit-only commits.' : 'netlify.toml already has its own build.ignore; left as is.', []);
  if (!/^\s*\[build\]\s*$/m.test(raw)) return say('Netlify', 'manual', 'netlify.toml has no [build] section; not changed.', [`add under [build]: ignore = "${cmd}"`]);
  if (!apply) return say('Netlify', 'todo', `Would add under [build] in netlify.toml: ignore = "${cmd}"`, ['run with --apply']);
  fs.writeFileSync(path.join(ROOT, 'netlify.toml'), raw.replace(/^(\s*\[build\]\s*)$/m, `$1\n  # design-library kit: skip builds for commits that only change its files\n  ignore = "${cmd.replace(/"/g, '\\"')}"`));
  say('Netlify', 'done', 'Added build.ignore to netlify.toml: kit-only commits skip the build.', []);
}

// ---------- run ----------
if (wranglerFile && isPages) say('Cloudflare Pages', 'ok', `Pages project (${wranglerFile}). The kit's own commits start with [skip ci], which Pages skips.`, ['optional: Settings → Builds → Branch control → Preview branches: exclude design-library/*']);
else if (wranglerFile) { try { await cloudflareWorkers(); } catch (e) { say('Cloudflare Workers', 'error', `Could not reach Cloudflare's API (${e.message}).`, [`Workers & Pages → ${wName || '(your Worker)'} → Settings → Build → Build watch paths: exclude ${KIT_GLOBS.join(' and ')}`]); } }
vercel(); netlify();
if (!rows.length) say('Hosting', 'ok', 'No Cloudflare, Vercel or Netlify config found. GitHub Actions already skips the kit\'s [skip ci] commits.', []);

if (argv.includes('--json')) { console.log(JSON.stringify(rows)); process.exit(0); }
const mark = { ok: 'ok  ', done: 'done', todo: 'todo', manual: 'todo', skip: 'ok  ', error: 'FAIL' };
console.log(`design-library hosts${apply ? '' : ' (check only: nothing changed)'}: ${ROOT}`);
for (const r of rows) console.log(`  ${mark[r.state]}  ${r.host}: ${r.msg}${r.next.length ? r.next.map((n) => `\n        → ${n}`).join('') : ''}`);
process.exitCode = rows.some((r) => r.state === 'error') ? 1 : 0;
