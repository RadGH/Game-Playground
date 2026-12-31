// Have Codex paint <job>/painted.png from the prompt; true when the picture is there. Log: <job>/codex.log.
import { writeFileSync, existsSync, rmSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

export function runCodex(job, prompt) {
  rmSync(join(job, 'painted.png'), { force: true });
  const r = spawnSync('codex', ['exec', '-s', 'danger-full-access', '--skip-git-repo-check', '-'],
    { cwd: job, input: prompt, encoding: 'utf8', timeout: 20 * 60e3, maxBuffer: 256 * 1024 * 1024 });
  const strip = t => (t || '').replace(/[A-Za-z0-9+/=]{200,}/g, '<picture data>');
  writeFileSync(join(job, 'codex.log'), strip(r.stdout).slice(-20000) + '\n--- stderr ---\n' + strip(r.stderr).slice(-20000));
  if (existsSync(join(job, 'painted.png'))) return true;
  // Codex sometimes draws but does not save where asked; it keeps its own copy per session
  const sid = ((r.stderr || '') + (r.stdout || '')).match(/session id: ([0-9a-f-]+)/)?.[1];
  const gdir = sid && join(homedir(), '.codex', 'generated_images', sid);
  if (gdir && existsSync(gdir)) {
    const pics = readdirSync(gdir).filter(f => f.endsWith('.png')).map(f => join(gdir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    if (pics.length) { copyFileSync(pics[0], join(job, 'painted.png')); return true; }
  }
  return false;
}
