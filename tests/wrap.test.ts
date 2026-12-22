import { afterEach, describe, expect, it, vi } from 'vitest';
import { wrapMethod } from '../src/wrap.ts';

const TARGET = 'CONFIG.ChatMessage.documentClass.prototype';

class Message {
  text = 'carte';
  render(suffix: string): string {
    return this.text + suffix;
  }
}

function prototypeToWrap(): Message {
  return Object.create(Message.prototype) as Message;
}

function wrapIt(prototype: Message): void {
  wrapMethod<Message, [string], string>(prototype, TARGET, 'render', function (wrapped, suffix) {
    return `[${wrapped(suffix)}]`;
  });
}

function libWrapper(active: boolean, register = vi.fn()) {
  vi.stubGlobal('libWrapper', { register });
  vi.stubGlobal('game', { modules: new Map([['lib-wrapper', { active }]]) });
  return register;
}

afterEach(() => vi.unstubAllGlobals());

describe('wrapMethod', () => {
  it('sans libWrapper, remplace la méthode et garde `this` et les arguments', () => {
    const prototype = prototypeToWrap();
    wrapIt(prototype);
    const message = Object.assign(Object.create(prototype) as Message, { text: 'jet' });
    expect(message.render('!')).toBe('[jet!]');
  });

  it('avec libWrapper, lui confie l’enveloppe sans toucher à la méthode', () => {
    const register = libWrapper(true);
    const prototype = prototypeToWrap();
    wrapIt(prototype);
    expect(prototype.render).toBe(Message.prototype.render);
    expect(register).toHaveBeenCalledWith(
      'cosmere-veiled-paths',
      `${TARGET}.render`,
      expect.any(Function),
      'WRAPPER',
    );
  });

  it('avec libWrapper inactif, remplace la méthode', () => {
    const register = libWrapper(false);
    const prototype = prototypeToWrap();
    wrapIt(prototype);
    expect(register).not.toHaveBeenCalled();
    expect(prototype.render).not.toBe(Message.prototype.render);
  });

  it('si libWrapper refuse, remplace la méthode : la carte reste voilée', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    libWrapper(
      true,
      vi.fn(() => {
        throw new Error('refusé');
      }),
    );
    const prototype = prototypeToWrap();
    wrapIt(prototype);
    expect(prototype.render.call(Object.assign(new Message()), '!')).toBe('[carte!]');
  });
});
