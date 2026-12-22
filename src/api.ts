// API publique, sur `game.modules.get('cosmere-veiled-paths').api` : décrite dans le README, à garder stable.
import { judge } from './judge';
import { isVeiledReader, type Reader } from './reader';
import { relabel } from './sheets';

export const api = {
  /** Cet utilisateur (par défaut, celui du client) est-il un lecteur voilé ? */
  isVeiledReader(user?: Reader | null): boolean {
    return isVeiledReader(user ?? undefined);
  },
  /** Ce texte sans balise, tel que cet utilisateur doit le lire ; inchangé s'il n'est pas un lecteur voilé. */
  readerText(text: string, user?: Reader | null): string {
    if (!isVeiledReader(user ?? undefined)) return text;
    return relabel({ flags: {} }, { ...judge(null), reader: true }).text(text);
  },
};
