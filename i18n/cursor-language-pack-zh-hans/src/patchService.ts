/**
 * 补丁服务层：动态加载 @cursor-loc/patch-core，读取 generated/replacements.bundle.json。
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

type Core = typeof import('@cursor-loc/patch-core', { with: { 'resolution-mode': 'import' } });
type ReplacementsBundle = Parameters<Core['applyPatch']>[0];
let corePromise: Promise<Core> | undefined;

const generatedDir = path.join(__dirname, '..', 'generated');
const bundlePath = path.join(generatedDir, 'replacements.bundle.json');

/**
 * 动态加载 patch-core：打包 VSIX 时读 bundled/，开发时读 workspace 包。
 *
 * 使用 Promise 缓存，避免重复 import。
 *
 * @returns patch-core 导出的 applyPatch / revertPatch 等 API。
 */
async function loadCore() {
  if (!corePromise) {
    const bundled = path.join(__dirname, '..', 'bundled', 'patch-core', 'dist', 'index.js');
    if (fs.existsSync(bundled)) {
      corePromise = import(pathToFileURL(bundled).href);
    } else {
      corePromise = import('@cursor-loc/patch-core');
    }
  }
  return corePromise;
}

/**
 * 读取 `generated/replacements.bundle.json`。
 *
 * @throws {Error} bundle 不存在时提示先执行 build:i18n。
 */
function loadBundle(): ReplacementsBundle {
  if (!fs.existsSync(bundlePath)) {
    throw new Error(
      '词典 bundle 未就绪。请在扩展目录执行 npm run build:i18n，或在仓库根目录 npm run build。',
    );
  }
  return JSON.parse(fs.readFileSync(bundlePath, 'utf-8')) as ReplacementsBundle;
}

/**
 * 检查 generated/replacements.bundle.json 是否已构建。
 */
export function isBundleReady(): boolean {
  return fs.existsSync(bundlePath);
}

export async function isPatchInstalled(installRoot?: string): Promise<boolean> {
  const result = await runStatus(installRoot);
  return !!(result.patchInstalled || result.patchPartial);
}

export async function runDoctor(installRoot?: string) {
  const core = await loadCore();
  return core.runDoctor(installRoot);
}

export async function runApply(installRoot?: string) {
  const core = await loadCore();
  const bundle = loadBundle();
  return core.applyPatch({
    installRoot: installRoot,
    replacements: bundle.replacements,
    meta: bundle.meta,
  });
}

export async function runRevert(installRoot?: string) {
  const core = await loadCore();
  return core.revertPatch(installRoot);
}

export async function runStatus(installRoot?: string) {
  const core = await loadCore();
  const bundle = loadBundle();
  return core.getPatchStatus(
    installRoot,
    bundle.replacements,
    bundle.meta?.testedCursorVersion,
  );
}
