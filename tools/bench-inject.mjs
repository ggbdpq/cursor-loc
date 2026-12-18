import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';

// npm run build:i18n 后执行 node tools/bench-inject.mjs，在 Chromium 打开输出页面。
const { replacements } = JSON.parse(readFileSync('i18n/cursor-language-pack-zh-hans/generated/replacements.bundle.json'));
const script = readFileSync('packages/patch-core/src/assets/cursor.inject.js', 'utf8')
  .replace("'${replacementsArray}'", () => JSON.stringify(replacements));

function benchmark(rules) {
  // 同步消费真实 DOM 记录，排除刷新率与后台节流。
  let drain, frame;
  window.MutationObserver = class extends MutationObserver {
    constructor(callback) {
      super(callback);
      drain = () => callback(this.takeRecords());
    }
  };
  window.requestAnimationFrame = fn => { frame = fn; };
  const flush = () => {
    drain();
    const run = frame;
    frame = null;
    run?.();
  };
  document.body.innerHTML = '<main class="workbench">' + '<span>Settings</span>'.repeat(10000) + '</main>';
  const start = performance.now();
  inject();
  const initial = performance.now() - start;
  const errors = [];
  if (document.querySelector('span').textContent !== '设置') errors.push('initial');
  const samples = [];
  for (let i = 0; i < 8; i++) {
    const t = performance.now();
    for (let j = 0; j < 20; j++) {
      const button = document.createElement('button');
      button.textContent = 'Agent';
      document.body.append(button);
      flush();
      if (button.textContent !== '智能体(Agent)') throw Error('Agent');
      button.remove();
      flush();
    }
    samples.push(performance.now() - t);
  }
  for (const cls of ['view-lines','explorer-folders-view','xterm-rows','monaco-breadcrumbs','ui-code-block-content','', 'cursor-settings-layout','agent-layout']) {
    const root = document.createElement('div');
    root.className = cls;
    root.innerHTML = '<button title="Copy">Copy</button>';
    document.body.append(root);
    flush();
    const b = root.firstChild;
    const expected = cls && !/settings|agent/.test(cls) ? 'Copy' : '复制';
    const check = phase => {
      if (b.title !== expected || b.textContent !== expected) errors.push(cls + phase);
    };
    check('tree');
    b.title = b.firstChild.data = 'Copy';
    flush();
    check('edit');
    b.replaceChildren('Copy');
    flush();
    check('add');
  }
  const cases = rules.filter(rule => rule.searchType === 'exact');
  cases.push({ originalText: 'Search settings / Search models', changeText: '搜索设置 / 搜索模型' },
    { originalText: '5 days left', changeText: '5 天剩余' });
  const panel = document.createElement('section');
  for (const rule of cases) panel.append(document.createTextNode(rule.originalText));
  document.body.append(panel);
  flush();
  cases.forEach(({ originalText, changeText }, i) => {
    if (panel.childNodes[i].data !== changeText) errors.push(originalText);
  });
  document.body.textContent = JSON.stringify({ initial, batch20: samples.sort((a,b)=>a-b)[4], cases: cases.length, errors });
}
mkdirSync('tools/output', { recursive: true });
writeFileSync('tools/output/bench.html', `<!doctype html><meta charset=utf-8><body><script>
function inject(){${script}}
document.addEventListener('DOMContentLoaded', () => (${benchmark})(${JSON.stringify(replacements)}));
</script>`);
