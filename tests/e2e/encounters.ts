// Cosmere Advanced Encounters, pour l'essai du suivi de combat (#44) : sa **dernière** release, pour que l'essai échoue si
// elle change l'endroit où elle écrit les noms d'action. Celle de l'instance peut être plus ancienne. Téléchargée une fois
// par version dans `.cache/`, somme SHA256 donnée par GitHub vérifiée, puis liée dans l'instance, inactive.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const LATEST =
  'https://api.github.com/repos/Duncan-Idaho/cosmere-advanced-encounters/releases/latest';
// Le `tar` de Windows lit les zip ; celui de Git Bash, premier du PATH, non.
const TAR = process.env.SystemRoot
  ? path.join(process.env.SystemRoot, 'System32', 'tar.exe')
  : 'tar';

async function download(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Advanced Encounters : ${url} répond ${response.status}`);
  return response;
}

/** Rend le dossier du module. */
export async function fetchEncounters(): Promise<string> {
  const { tag_name: tag, assets } = (await (await download(LATEST)).json()) as {
    tag_name: string;
    assets: { name: string; digest: string; browser_download_url: string }[];
  };
  const folder = path.resolve('.cache', `encounters-${tag.replace(/[^\w.-]/g, '_')}`);
  if (existsSync(path.join(folder, 'module.json'))) return folder;
  const asset = assets.find(({ name }) => name.endsWith('.zip'));
  if (!asset) throw new Error(`Advanced Encounters ${tag} : pas d'archive`);
  const zip = Buffer.from(await (await download(asset.browser_download_url)).arrayBuffer());
  const digest = `sha256:${createHash('sha256').update(zip).digest('hex')}`;
  if (digest !== asset.digest) {
    throw new Error(`Advanced Encounters ${tag} : somme inattendue (${digest})`);
  }
  const partial = `${folder}.part`;
  rmSync(partial, { recursive: true, force: true });
  mkdirSync(partial, { recursive: true });
  const archive = path.join(partial, 'module.zip');
  writeFileSync(archive, zip);
  execFileSync(TAR, ['-xf', archive, '-C', partial]);
  rmSync(archive);
  if (!existsSync(path.join(partial, 'module.json'))) {
    throw new Error(`Advanced Encounters ${tag} : module.json absent de l'archive`);
  }
  renameSync(partial, folder);
  return folder;
}
