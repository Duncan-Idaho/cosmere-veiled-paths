// Fixtures du banc, sur celles du kit : MJ et joueur connectés une fois par worker, monde remis après chaque essai.
import {
  expect,
  type Page,
  type PlaywrightTestArgs,
  type PlaywrightTestOptions,
  type PlaywrightWorkerArgs,
  type PlaywrightWorkerOptions,
  type TestType,
} from '@playwright/test';
import { BYSTANDER, MODULE_ID, moduleErrors, PLAYER, RULES_ID } from './content';
import { creerFixtures, type FixturesEssai, type FixturesWorker } from './kit/fixtures.mjs';
import {
  attendrePret,
  attendreRepos,
  connecter,
  fermerFenetres,
  oublierAttentes,
  quitter,
  remettreModuleEssai,
  viderNotifications,
  type SessionBanc,
} from './kit/foundry.mjs';

/** Des erreurs s'accumulent pendant tout le worker : ce qui a déjà été contrôlé. */
const seenErrors = new WeakMap<SessionBanc, number>();
function newErrors(session: SessionBanc): string[] {
  const found = session.erreurs.slice(seenErrors.get(session) ?? 0);
  seenErrors.set(session, session.erreurs.length);
  return found;
}

/** Attend le repos de chaque page, puis à nouveau : ce que l'une déclenche chez l'autre est arrivé. */
export async function settle(...pages: Page[]): Promise<void> {
  for (const page of [...pages, ...pages]) {
    expect(await attendreRepos(page), 'page au repos').toBe(true);
  }
}

interface Fixtures {
  /** Page connectée en MJ. */
  gm: Page;
  /** Page connectée avec l'utilisateur joueur. */
  player: Page;
  /** Déconnecte les sessions données (et le second joueur) jusqu'à la fin de l'essai. */
  disconnect: (...pages: Page[]) => Promise<void>;
  /** Erreurs de console des sessions, apparues depuis le début de l'essai. */
  consoleErrors: (session: SessionBanc) => string[];
  afterEachTest: void;
}

interface WorkerFixtures {
  /** Les sessions ouvertes dans ce worker. */
  sessions: Set<SessionBanc>;
  /** Second joueur, propriétaire d'aucun personnage : connecté au premier essai qui le demande. */
  bystander: SessionBanc;
}

// Les types du kit oublient les fixtures de Playwright (`browser`…), que ses fixtures gardent.
const kit = creerFixtures({
  joueur: PLAYER,
  moduleEssai: RULES_ID,
  toutSupprimer: ['combats', 'messages'],
}) as unknown as TestType<
  PlaywrightTestArgs & PlaywrightTestOptions & FixturesEssai,
  PlaywrightWorkerArgs & PlaywrightWorkerOptions & FixturesWorker
>;

export const test = kit.extend<Fixtures & { bystanderSession: SessionBanc }, WorkerFixtures>({
  sessions: [async ({ mj, joueur }, use) => use(new Set([mj, joueur])), { scope: 'worker' }],
  bystander: [
    async ({ browser, sessions }, use) => {
      const session = await connecter(browser, process.env.FOUNDRY_BANCS_INSTANCE!, BYSTANDER);
      sessions.add(session);
      await use(session);
      sessions.delete(session);
      await quitter(session);
    },
    { scope: 'worker' },
  ],
  // La remise à zéro du kit ne connaît que ses deux sessions : la même pour le second joueur.
  bystanderSession: async ({ bystander }, use) => {
    await use(bystander);
    await fermerFenetres(bystander.page);
    await remettreModuleEssai(bystander.page, RULES_ID);
    await viderNotifications(bystander.page);
    await oublierAttentes(bystander.page);
  },
  gm: async ({ mj }, use) => use(mj.page),
  player: async ({ joueur }, use) => use(joueur.page),

  disconnect: async ({ sessions }, use) => {
    const gone: SessionBanc[] = [];
    await use(async (...pages) => {
      const all = [...sessions];
      const leaving = all.filter((s) => pages.includes(s.page) || s.utilisateur === BYSTANDER);
      const witness = all.find((s) => !leaving.includes(s))!;
      for (const session of leaving) {
        await session.page.goto('about:blank');
        gone.push(session);
      }
      await witness.page.waitForFunction(
        (names) => names.every((name) => !game.users.getName(name).active),
        leaving.map((s) => s.utilisateur),
      );
    });
    // Le MJ d'abord, avant la remise à zéro : le cookie de session reste celui de l'utilisateur.
    for (const session of gone) {
      await session.page.goto('/game');
      await attendrePret(session.page);
    }
  },

  consoleErrors: async ({ sessions }, use) => {
    for (const session of sessions) newErrors(session);
    const found = new Map<SessionBanc, string[]>();
    await use((session) => {
      const all = [...(found.get(session) ?? []), ...newErrors(session)];
      found.set(session, all);
      return all;
    });
  },

  // Après chaque essai, avant la remise à zéro du kit, dans chaque session ouverte : fenêtres au repos, puis aucune
  // erreur de console venue du module.
  afterEachTest: [
    async ({ sessions, consoleErrors }, use) => {
      await use();
      // Le kit ne ferme que les fenêtres `rendered` : une fiche en train de se rendre lui échapperait, et ne se fermerait
      // qu'à la suppression de son acteur, pendant l'essai suivant.
      for (const { page } of sessions) await attendreRepos(page);
      for (const { page } of sessions) {
        await page.waitForFunction(() => {
          const { RENDERING } = foundry.applications.api.ApplicationV2.RENDER_STATES;
          return [...foundry.applications.instances.values()].every(
            (app: any) => app.state !== RENDERING,
          );
        });
      }
      for (const session of sessions) {
        expect(
          moduleErrors(consoleErrors(session), MODULE_ID),
          `erreurs du module (${session.utilisateur})`,
        ).toEqual([]);
      }
    },
    { auto: true },
  ],
});

export { expect };
