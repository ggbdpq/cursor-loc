import { it, expect } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import path from 'node:path';
import { EventEmitter } from 'node:events';

const script = readFileSync('../../packages/patch-core/src/assets/cursorTranslatorMain.js', 'utf8')
  .replace(/^import .*;$/gm, '').replace("await import('./main.js')", 'main()');

it('b92a952：ready 前后加载，协议注册前就位，desktop/glass 只重定向存在的副本', () => {
  fc.assert(fc.property(fc.boolean(), fc.boolean(), fc.constantFrom('desktop', 'glass', 'other'),
    fc.constantFrom('win32', 'darwin'), (ready, exists, kind, platform) => {
      const app = Object.assign(new EventEmitter(), { isReady: () => ready });
      const protocol = { registerFileProtocol: (_scheme: string, handler: Function) => handler };
      const session = { get defaultSession() {
        if (!ready) throw Error('session before ready');
        return { protocol };
      } };
      const base = 'vscode-file://vscode-app/' + (platform === 'win32' ? 'C:/' : '') + 'A%20B/';
      const url = base + 'workbench.' + kind + '.main.js?q=a#b';
      let actual = '';
      function main() {
        const register = () => {
          const handler = protocol.registerFileProtocol('vscode-file', (r: { url: string }) => r.url);
          actual = handler({ url });
        };
        if (ready) register();
        else { app.once('ready', register); ready = true; app.emit('ready'); }
      }
      runInNewContext(script, { app, session, main, URL, process: { platform }, ...path.posix,
        existsSync: (name: string) => exists && name.includes('A B/') });
      expect(actual).toBe(exists && kind !== 'other' ? url.replace('.js?', '_translated.js?') : url);
    }));
});
