import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExtensionContext } from 'vscode';
import fc from 'fast-check';

const state = vi.hoisted(() => ({
  disposed: false,
  manifest: '[]',
  quit: vi.fn().mockResolvedValue(undefined),
  revert: vi.fn(),
  schedule: vi.fn(),
  changed: undefined as undefined | (() => void),
}));
vi.mock('vscode', () => ({
  ExtensionMode: { Development: 1, Production: 2 },
  workspace: { getConfiguration: () => ({ get: () => 'D:\\Cursor' }) },
  commands: { registerCommand: vi.fn(), executeCommand: state.quit },
  window: { showWarningMessage: vi.fn() },
}));
vi.mock('node:fs', () => ({ default: {
  readFileSync: () => state.manifest,
  appendFileSync: vi.fn(),
  watch: (_path: string, _options: unknown, listener: () => void) => {
    state.changed = listener;
    return { close: vi.fn(), on: vi.fn() };
  },
} }));
vi.mock('../outputChannel.js', () => ({
  getOutputChannel: vi.fn(),
  logLine: () => { if (state.disposed) throw new Error('RPC disposed'); },
  logSection: () => { if (state.disposed) throw new Error('RPC disposed'); },
}));
vi.mock('../patchService.js', () => ({
  isBundleReady: () => false,
  isPatchInstalled: async () => true,
  runRevert: state.revert,
}));
vi.mock('../restartCursor.js', () => ({ scheduleRestartOnQuit: state.schedule }));

describe('卸载清理生命周期', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.disposed = false;
    state.manifest = '[]';
    state.schedule.mockResolvedValue(true);
    state.revert.mockResolvedValue({ ok: true, lines: ['restored'] });
    state.quit.mockResolvedValue(undefined);
  });

  async function activate() {
    vi.resetModules();
    const extension = await import('../extension.js');
    extension.activate({ subscriptions: [], extensionMode: 2,
      globalState: { get: () => false, update: async () => undefined },
    } as unknown as ExtensionContext);
    return extension;
  }

  it('输出面板已释放时仍完成还原并尝试退出', async () => {
    const extension = await activate();
    state.disposed = true;
    await expect(extension.deactivate()).resolves.toBeUndefined();
    expect(state.revert).toHaveBeenCalledWith('D:\\Cursor');
    expect(state.quit).toHaveBeenCalledWith('workbench.action.quit');
  });

  it('237051c：卸载通知风暴与 deactivate 交错时只还原并调度一次', async () => {
    await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 32 }), fc.boolean(), async (count, exit) => {
      vi.clearAllMocks();
      const extension = await activate();
      for (let i = 0; i < count; i++) state.changed!();
      if (exit) await extension.deactivate();
      await vi.waitFor(() => expect(state.quit).toHaveBeenCalled(), { interval: 5 });
      expect(state.revert).toHaveBeenCalledTimes(1);
      expect(state.schedule).toHaveBeenCalledTimes(1);
      expect(state.quit).toHaveBeenCalledTimes(1);
    }), { numRuns: 12 });
  });

  it('680f92b：仍安装时任意次数的清单变更和正常退出都不还原或重启', async () => {
    await fc.assert(fc.asyncProperty(fc.nat(8), fc.boolean(), async (count, upper) => {
      const extension = await activate();
      const id = 'ggbdpq.cursor-language-pack-zh-hans';
      state.manifest = JSON.stringify([{ identifier: { id: upper ? id.toUpperCase() : id } }]);
      for (let i = 0; i < count; i++) state.changed!();
      await extension.deactivate();
      expect(state.revert).not.toHaveBeenCalled();
      expect(state.schedule).not.toHaveBeenCalled();
      expect(state.quit).not.toHaveBeenCalled();
    }), { numRuns: 12 });
  });

  it('调度失败仍还原，但不请求退出', async () => {
    const extension = await activate();
    state.schedule.mockResolvedValue(false);
    await extension.deactivate();
    expect(state.revert).toHaveBeenCalled();
    expect(state.quit).not.toHaveBeenCalled();
  });

  it('还原失败不请求退出', async () => {
    const extension = await activate();
    state.revert.mockResolvedValue({ ok: false, lines: ['denied'] });
    await extension.deactivate();
    expect(state.schedule).not.toHaveBeenCalled();
    expect(state.quit).not.toHaveBeenCalled();
  });

  it('写看门狗脚本抛错仍还原补丁', async () => {
    const extension = await activate();
    state.schedule.mockRejectedValue(new Error('EACCES'));
    await extension.deactivate();
    expect(state.revert).toHaveBeenCalled();
    expect(state.quit).not.toHaveBeenCalled();
  });

  it('退出 RPC 拒绝不会产生未处理 rejection', async () => {
    const extension = await activate();
    state.quit.mockRejectedValue(new Error('RPC disposed'));
    await expect(extension.deactivate()).resolves.toBeUndefined();
  });
});
