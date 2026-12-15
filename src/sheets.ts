const TEXT_ATTRIBUTES = ['data-tooltip', 'title', 'placeholder', 'aria-label'] as const;
const FIELDS = 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea';

type IsSensitive = (text: string | null | undefined) => boolean;

/** Verrouille nom, image, description et identifiant d'une fiche d'item neutre. */
export function lockItemSheet(element: HTMLElement): void {
  const name = element.querySelector<HTMLInputElement>('.sheet-header input[name="name"]');
  // `disabled` et non `readonly` : Foundry laisse un champ désactivé hors du formulaire envoyé.
  if (name) name.disabled = true;
  const image = element.querySelector<HTMLImageElement>('.sheet-header img[data-edit="img"]');
  image?.removeAttribute('data-edit');
  image?.removeAttribute('data-action');
  for (const edit of element.querySelectorAll('[data-action="edit-description"]')) edit.remove();
}

/**
 * Dernier filet, au rendu : ce que le système écrit hors des données de l'item (étiquettes enregistrées par les
 * modules de règles, infobulles des conditions, identifiant, règles d'événements, effets). Texte, infobulles et
 * champs qui contiennent un mot d'un voile baissé sont remplacés par l'étiquette neutre.
 */
export function neutraliseLabels(
  element: HTMLElement,
  label: string,
  isSensitive: IsSensitive,
): void {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
    acceptNode: ({ parentElement, nodeValue }) =>
      parentElement?.closest('script, style, textarea, prose-mirror') || !isSensitive(nodeValue)
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text);
  for (const text of texts) text.nodeValue = label;

  for (const attribute of TEXT_ATTRIBUTES) {
    for (const target of element.querySelectorAll(`[${attribute}]`)) {
      if (isSensitive(target.getAttribute(attribute))) target.setAttribute(attribute, label);
    }
  }
  for (const field of element.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(FIELDS)) {
    if (!isSensitive(field.value)) continue;
    field.value = label;
    // Un champ désactivé n'est pas envoyé avec le formulaire : le neutre ne s'enregistre pas.
    field.disabled = true;
  }
}

/** Repère du MJ : ce que le joueur voit autrement. */
export function markVeiled(target: Element, tooltip: string): void {
  if (target.querySelector(':scope > .cvp-veiled')) return;
  const mark = document.createElement('i');
  mark.className = 'cvp-veiled fa-solid fa-eye-slash';
  mark.dataset.tooltip = tooltip;
  mark.setAttribute('aria-label', tooltip);
  target.append(mark);
}

/** Titres de sections et lignes d'items à repérer pour le MJ. */
export function markSections(
  element: HTMLElement,
  tooltip: string,
  isSensitive: IsSensitive,
  veiledItems: ReadonlySet<string>,
): void {
  for (const title of element.querySelectorAll(
    '[data-section-id] > .header .title, .path .item-type',
  )) {
    if (isSensitive(title.textContent)) markVeiled(title, tooltip);
  }
  for (const row of element.querySelectorAll<HTMLElement>('[data-item-id], [data-id]')) {
    const id = row.dataset.itemId ?? row.dataset.id;
    if (id && veiledItems.has(id)) markVeiled(row.querySelector('.name') ?? row, tooltip);
  }
}

/**
 * Fiche dont l'arbre est fermé : le système ne met dans l'onglet Talents qu'un paragraphe, on y écrit le texte neutre.
 * L'onglet Détails porte un lien vers la fiche de l'arbre, qui montre l'original : on le retire.
 */
export function neutraliseTreeTab(element: HTMLElement, text: string): void {
  element.querySelector('app-item-details-talents-provider')?.remove();
  const tab = element.querySelector('.tab[data-tab="talents"]');
  if (!tab) return;
  tab.replaceChildren(Object.assign(document.createElement('p'), { textContent: text }));
}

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
