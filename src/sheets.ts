import { plainBlock } from './blocks.ts';
import { knownFragments } from './catalogue.ts';
import { rewriteHtml, rewriteText } from './fragments.ts';
import type { Judge } from './veil.ts';
import { shownVeils, type Flagged } from './veils.ts';
import { vocabularyFragments } from './vocabulary.ts';

const TEXT_ATTRIBUTES = ['data-tooltip', 'title', 'placeholder', 'aria-label'] as const;
const FIELDS = 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea';

/** Réécriture d'une étiquette (texte) ou d'une infobulle (HTML) selon les voiles baissés d'un personnage. */
export interface Relabel {
  /** Valeur neutre d'un champ. */
  label: string;
  text(value: string): string;
  html(value: string): string;
}

export function relabel(actor: Flagged, { words, label, reader }: Judge): Relabel {
  const state = shownVeils(actor, reader);
  const text = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return value;
    return value.replace(trimmed, () =>
      rewriteText(
        trimmed,
        knownFragments(plainBlock(trimmed)) ?? vocabularyFragments(trimmed, words, label),
        state,
      ),
    );
  };
  return {
    label,
    text,
    html: (value) =>
      rewriteHtml(
        value,
        (block) => knownFragments(block) ?? vocabularyFragments(block.text, words, label),
        state,
      ),
  };
}

/** Verrouille nom et description d'une fiche d'item réécrite. L'image est l'originale. */
export function lockItemSheet(element: HTMLElement): void {
  const name = element.querySelector<HTMLInputElement>('.sheet-header input[name="name"]');
  // `disabled` et non `readonly` : Foundry laisse un champ désactivé hors du formulaire envoyé.
  if (name) name.disabled = true;
  for (const edit of element.querySelectorAll('[data-action="edit-description"]')) edit.remove();
}

/** Réécrit les étiquettes sous un élément : textes, infobulles et champs. Jamais appelé sur un texte du MJ. */
export function rewriteLabels(element: Element, { label, text, html }: Relabel): void {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
  for (const node of nodes) {
    if (node.parentElement?.closest('script, style, textarea, prose-mirror')) continue;
    const value = text(node.data);
    if (value !== node.data) node.data = value;
  }
  for (const attribute of TEXT_ATTRIBUTES) {
    for (const target of [element, ...element.querySelectorAll(`[${attribute}]`)]) {
      const value = target.getAttribute(attribute);
      const changed = value && html(value);
      if (changed && changed !== value) target.setAttribute(attribute, changed);
    }
  }
  for (const field of element.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(FIELDS)) {
    // Un identifiant écrit ses mots avec des tirets (`first-ideal-…`).
    const words = field.name.endsWith('.id') ? field.value.replaceAll('-', ' ') : field.value;
    if (text(words) === words) continue;
    field.value = label;
    // Un champ désactivé n'est pas envoyé avec le formulaire : le neutre ne s'enregistre pas.
    field.disabled = true;
  }
}

/** Titres de sections, type du Path et conditions : ce que le système écrit hors des items. */
const ACTOR_LABELS = [
  '[data-section-id] > .header',
  '.path .item-type',
  'app-actor-conditions',
  '.conditions',
].join(', ');

/** `known` : les items du catalogue, dont les effets se réécrivent aussi. Un effet posé par le MJ reste tel quel. */
export function actorSheetLabels(
  element: HTMLElement,
  rewrite: Relabel,
  known: ReadonlySet<string>,
): void {
  for (const target of element.querySelectorAll(ACTOR_LABELS)) rewriteLabels(target, rewrite);
  for (const effect of element.querySelectorAll<HTMLElement>('.effect[data-parent-id]')) {
    if (known.has(effect.dataset.parentId!)) rewriteLabels(effect, rewrite);
  }
}

/**
 * Étiquettes d'une fiche d'item : le type et les listes de choix pour tout item ; pour un item du catalogue, aussi ce
 * qui entoure sa description (identifiant, prérequis, événements, effets).
 */
export function itemSheetLabels(element: HTMLElement, known: boolean, rewrite: Relabel): void {
  const targets = known
    ? '.type-header, .tab[data-tab="details"], .tab[data-tab="events"], .tab[data-tab="effects"], .tab[data-tab="actions"] .content-link'
    : '.type-header, .tab[data-tab="details"] select';
  for (const target of element.querySelectorAll(targets)) rewriteLabels(target, rewrite);
}

/** Le joueur lit autrement le nom ou la description de cet effet. */
export const isEffectRewritten = (
  { name, description }: { name: string; description: string },
  { text, html }: Relabel,
): boolean => text(name) !== name || html(description) !== description;

/**
 * Fiche d'un effet porté par un item du catalogue. Nom et description réécrits sortent du formulaire : l'enregistrer
 * garde l'original.
 */
export function veilEffectSheet(
  element: HTMLElement,
  effect: { name: string; description: string },
  rewrite: Relabel,
): void {
  const name = element.querySelector<HTMLInputElement>('input[name="name"]');
  const shown = rewrite.text(effect.name);
  if (name && shown !== effect.name) {
    name.value = shown;
    name.disabled = true;
  }
  const description = rewrite.html(effect.description);
  if (description !== effect.description) {
    const neutral = document.createElement('div');
    neutral.innerHTML = description;
    element.querySelector('prose-mirror[name="description"]')?.replaceWith(neutral);
  }
  rewriteLabels(element, rewrite);
}

/** Repère du MJ : ce que le joueur voit autrement, ou un texte à relire. */
export interface Mark {
  tooltip: string;
  warning?: boolean;
}

export function markVeiled(target: Element, { tooltip, warning }: Mark): void {
  const name = warning ? 'cvp-review' : 'cvp-veiled';
  if (target.querySelector(`:scope > .${name}`)) return;
  const mark = document.createElement('i');
  mark.className = `${name} fa-solid ${warning ? 'fa-triangle-exclamation' : 'fa-eye-slash'}`;
  mark.dataset.tooltip = tooltip;
  mark.setAttribute('aria-label', tooltip);
  target.append(mark);
}

/** Titres de sections et lignes d'items à repérer pour le MJ. */
export function markSections(
  element: HTMLElement,
  tooltip: string,
  rewrite: Relabel,
  marks: ReadonlyMap<string, readonly Mark[]>,
): void {
  for (const title of element.querySelectorAll(
    '[data-section-id] > .header .title, .path .item-type',
  )) {
    const label = title.textContent ?? '';
    if (rewrite.text(label) !== label) markVeiled(title, { tooltip });
  }
  markRows(element, marks);
}

/** Lignes d'items et d'effets à repérer pour le MJ. */
export function markRows(element: HTMLElement, marks: ReadonlyMap<string, readonly Mark[]>): void {
  for (const row of element.querySelectorAll<HTMLElement>('[data-item-id], [data-id]')) {
    const id = row.dataset.itemId ?? row.dataset.id;
    for (const mark of (id && marks.get(id)) || []) {
      markVeiled(row.querySelector('.name') ?? row, mark);
    }
  }
}

/**
 * Fiche dont l'arbre est fermé : le système ne met dans l'onglet Talents qu'un paragraphe, on y écrit le texte neutre.
 */
export function neutraliseTreeTab(element: HTMLElement, text: string): void {
  const tab = element.querySelector('.tab[data-tab="talents"]');
  if (!tab) return;
  tab.replaceChildren(Object.assign(document.createElement('p'), { textContent: text }));
}

/** L'onglet Détails porte un lien vers la fiche de l'arbre, qui montre l'original. */
export const removeTreeLink = (element: HTMLElement): void =>
  element.querySelector('app-item-details-talents-provider')?.remove();

export const cardTitle = (element: HTMLElement): string =>
  element.querySelector('.chat-card-section.description .name-stacked .title')?.textContent ?? '';

/**
 * Carte de chat d'une action : elle enregistre le texte de son auteur (neutre si c'est un joueur). On reprend nom et
 * description de l'item tel que ce client le prépare, neutre ou original selon les voiles. Rien n'est enregistré.
 * Les nœuds de la section restent en place : le système y a posé ses gestionnaires.
 */
export function refreshCard(element: HTMLElement, html: string): void {
  const section = element.querySelector('.chat-card-section.description');
  if (!section) return;
  const fresh = document.createElement('template');
  fresh.innerHTML = html;
  for (const selector of ['.summary .name-stacked', '.details .wrapper']) {
    const target = section.querySelector(selector);
    const source = fresh.content.querySelector(selector);
    if (target && source) target.innerHTML = source.innerHTML;
  }
}
