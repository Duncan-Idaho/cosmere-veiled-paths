import type { SheetActor } from './documents';
import { saveVeils, VeilPanel } from './panel';
import { nextStage, readVeils, stageVeils, VEILS } from './veils';

export interface Goal {
  type: string;
  actor: SheetActor | null;
  readonly _source: { system: { events?: Record<string, Rule> } };
}
interface Rule {
  event?: string;
  handler?: { type?: string };
}

/** Un objectif personnel ne donne rien : seul un goal qui donne des items en s'achevant ouvre une étape. */
export const grantsItems = ({ _source }: Goal): boolean =>
  Object.values(_source.system.events ?? {}).some(
    ({ event, handler }) => event === 'goal-complete' && handler?.type === 'grant-items',
  );

/** Propose l'étape suivante à un seul MJ, sans bloquer l'attribution des surges ni rien changer d'office. */
export async function proposeNextStage(goal: Goal): Promise<void> {
  const { actor } = goal;
  // Le système appelle ce hook chez chaque client connecté.
  if (!game.users?.activeGM?.isSelf || actor?.type !== 'character' || !grantsItems(goal)) return;
  const state = readVeils(actor);
  if (!VEILS.some((veil) => state[veil])) return;

  const id = `cvp-proposal-${actor.uuid.replaceAll('.', '-')}`;
  // Coche retirée puis remise : la proposition ouverte suffit.
  if (foundry.applications.instances.has(id)) return;

  const localize = (key: string) => game.i18n!.localize(`CVP.${key}`);
  const next = nextStage(state);
  const content = document.createElement('div');
  const text = document.createElement('p');
  if (next) {
    const revealed = VEILS.filter((veil) => state[veil] && !stageVeils(next)[veil]);
    text.textContent = game.i18n!.format('CVP.Proposal.Text', {
      name: actor.name,
      stage: localize(`Stages.${next}`),
      topics: revealed.map((veil) => localize(`Veils.${veil}.Name`)).join(', '),
    });
  } else {
    text.textContent = game.i18n!.format('CVP.Proposal.TextCustom', { name: actor.name });
  }
  content.append(text);

  const answer = (await foundry.applications.api.DialogV2.wait({
    id,
    classes: ['cvp-proposal'],
    window: { title: localize('Proposal.Title'), icon: 'fa-solid fa-eye' },
    content,
    buttons: [
      ...(next
        ? [{ action: 'move', label: localize('Proposal.Move'), icon: 'fa-solid fa-eye' }]
        : []),
      { action: 'panel', label: localize('Proposal.OpenPanel'), icon: 'fa-solid fa-sliders' },
      {
        action: 'later',
        label: localize('Proposal.Later'),
        icon: 'fa-solid fa-xmark',
        default: true,
      },
    ],
  } as never)) as unknown as string | null;

  if (answer === 'panel') VeilPanel.open(actor);
  if (answer !== 'move' || !next) return;
  // L'état a pu changer pendant que la proposition restait ouverte : ne rien recouvrir sans le dire.
  if (nextStage(readVeils(actor)) === next) await saveVeils(actor, stageVeils(next));
  else VeilPanel.open(actor);
}
