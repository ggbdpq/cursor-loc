// 必须先订阅 ready 再动态加载主入口。提前读取 defaultSession 会抛错。
import { app, session } from 'electron';
import { existsSync } from 'node:fs';

function redirect(request) {
  try {
    const url = new URL(request.url);
    if (url.protocol !== 'vscode-file:' || !/\/workbench\.(desktop|glass)\.main\.js$/.test(url.pathname)) {
      return request;
    }
    url.pathname = url.pathname.slice(0, -3) + '_translated.js';
    const file = decodeURIComponent(url.pathname);
    const local = process.platform === 'win32' ? file.replace(/^\/(?=[a-z]:)/i, '') : file;
    if (existsSync(local)) return { ...request, url: url.href };
  } catch { /* 非标准 URL 交由原处理器处理 */ }
  return request;
}

function applyProtocolPatch() {
  try {
    const protocol = session.defaultSession.protocol;
    const register = protocol.registerFileProtocol;
    if (typeof register !== 'function') return;
    protocol.registerFileProtocol = function (scheme, handler, ...args) {
      const wrapped = scheme === 'vscode-file'
        ? (request, callback) => handler(redirect(request), callback)
        : handler;
      return register.call(this, scheme, wrapped, ...args);
    };
  } catch (error) {
    console.error('[cursor-zh] Failed to install protocol interceptor:', error?.message);
  }
}

if (app.isReady()) applyProtocolPatch();
else app.once('ready', applyProtocolPatch);

await import('./main.js');
