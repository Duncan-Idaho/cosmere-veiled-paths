/** Verrouille nom, image et description d'une fiche d'item neutre. */
export function lockItemSheet(element: HTMLElement): void {
  const name = element.querySelector<HTMLInputElement>('.sheet-header input[name="name"]');
  // `disabled` et non `readonly` : Foundry laisse un champ désactivé hors du formulaire envoyé.
  if (name) name.disabled = true;
  const image = element.querySelector<HTMLImageElement>('.sheet-header img[data-edit="img"]');
  image?.removeAttribute('data-edit');
  image?.removeAttribute('data-action');
  for (const edit of element.querySelectorAll('[data-action="edit-description"]')) edit.remove();
}

/** Étiquettes enregistrées par les modules de règles : aucune donnée d'item à préparer, on change le rendu. */
export function neutraliseLabels(
  element: HTMLElement,
  label: string,
  isSensitive: (text: string | null | undefined) => boolean,
): void {
  const titles = '[data-section-id] > .header .title, .path .item-type';
  for (const title of element.querySelectorAll(titles)) {
    if (isSensitive(title.textContent)) title.textContent = label;
  }
  for (const control of element.querySelectorAll<HTMLElement>('[data-section-id] [data-tooltip]')) {
    if (isSensitive(control.dataset.tooltip)) control.dataset.tooltip = label;
  }
}

/** Onglet Talents d'un Path dont l'arbre est fermé : le système n'y met qu'un paragraphe, on y écrit le texte neutre. */
export function neutraliseTreeTab(element: HTMLElement, text: string): void {
  const tab = element.querySelector('.tab[data-tab="talents"]');
  if (!tab) return;
  tab.replaceChildren(Object.assign(document.createElement('p'), { textContent: text }));
}
