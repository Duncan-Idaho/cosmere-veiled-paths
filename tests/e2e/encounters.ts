// Cosmere Advanced Encounters, pour l'essai du suivi de combat (#44), et le module qu'il exige : leur **dernière**
// release, pour que l'essai échoue si elle change l'endroit où elle écrit les noms d'action. Celles de l'instance peuvent
// être plus anciennes, ou manquer. Téléchargées une fois par version dans `.cache/`, somme SHA256 donnée par GitHub
// vérifiée, puis liées dans l'instance, inactives.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Dans l'ordre d'activation. */
export const ENCOUNTERS = ['cosmere-enhanced-system', 'cosmere-advanced-encounters'];

interface Release {
  tag_name: string;
  assets: { name: string; digest: string; browser_download_url: string }[];
}

/** Sans compte, l'API de GitHub n'accepte que 60 demandes par heure : au-delà, on passe par `gh`, s'il est là. */
async function latestRelease(id: string): Promise<Release> {
  const route = `repos/Duncan-Idaho/${id}/releases/latest`;
  const response = await fetch(`https://api.github.com/${route}`);
  if (response.ok) return (await response.json()) as Release;
  try {
    return JSON.parse(execFileSync('gh', ['api', route], { encoding: 'utf8' })) as Release;
  } catch (cause) {
    throw new Error(`${id} : GitHub répond ${response.status}, et \`gh\` échoue`, { cause });
  }
}
// Le `tar` de Windows lit les zip ; celui de Git Bash, premier du PATH, non.
const TAR = process.env.SystemRoot
  ? path.join(process.env.SystemRoot, 'System32', 'tar.exe')
  : 'tar';

async function download(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} répond ${response.status}`);
  return response;
}

async function fetchModule(id: string): Promise<string> {
  const { tag_name: tag, assets } = await latestRelease(id);
  const folder = path.resolve('.cache', `${id}-${tag.replace(/[^\w.-]/g, '_')}`);
  if (existsSync(path.join(folder, 'module.json'))) return folder;
  const asset = assets.find(({ name }) => name.endsWith('.zip'));
  if (!asset) throw new Error(`${id} ${tag} : pas d'archive`);
  const zip = Buffer.from(await (await download(asset.browser_download_url)).arrayBuffer());
  const digest = `sha256:${createHash('sha256').update(zip).digest('hex')}`;
  if (digest !== asset.digest) {
    throw new Error(`${id} ${tag} : somme inattendue (${digest})`);
  }
  const partial = `${folder}.part`;
  rmSync(partial, { recursive: true, force: true });
  mkdirSync(partial, { recursive: true });
  const archive = path.join(partial, 'module.zip');
  writeFileSync(archive, zip);
  execFileSync(TAR, ['-xf', archive, '-C', partial]);
  rmSync(archive);
  if (!existsSync(path.join(partial, 'module.json'))) {
    throw new Error(`${id} ${tag} : module.json absent de l'archive`);
  }
  renameSync(partial, folder);
  return folder;
}

/** Rend les dossiers des modules. */
export const fetchEncounters = (): Promise<string[]> => Promise.all(ENCOUNTERS.map(fetchModule));
