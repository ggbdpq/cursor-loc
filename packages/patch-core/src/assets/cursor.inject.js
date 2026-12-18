// TextTranslator 标记供补丁自检使用。只扫描初始界面与此后新增的子树。
(function TextTranslator() {
  'use strict';

  var ROOT_SELECTORS = [
    '.monaco-dialog-box',
    '.monaco-dialog',
    '.monaco-modal-dialog',
    '[role="dialog"]',
    '.dialog-message',
    '.cursor-settings-layout-main',
    '.cursor-settings-layout-nav',
    '.cursor-settings-sidebar',
    '[class*="cursor-settings"]',
    '.settings-editor',
    '[data-component="agent-panel"]',
    '[data-component="composer"]',
    '.composer-bar',
    '.composer-input-blur-wrapper',
    '.agent-layout',
    '[class*="agents-window"]',
    '[class*="agent-window"]',
    '[data-component="agents-window"]',
    '[data-component="agent-window"]',
    '[data-component="glass-in-app-menubar"]',
    '[role="menu"]',
    '[role="menuitem"]',
    '.menubar-menu-button',
    '.menubar-menu-title',
    '.review-panel',
    '.inline-diff-review',
    '.cursor-settings-layout',
    '.full-settings-editor',
    '.workbench',
  ].join(", ");

  /**
   * 工作区内容禁区：命中这些选择器的文本节点一律不翻译。
   *
   * 编辑器代码（.view-lines 覆盖主编辑器、diff、Notebook）、文件树、搜索结果、
   * 终端输出、面包屑，以及聊天面板里的代码内容——这些是用户代码与文件名，
   * 词典里的单词级 exact 词条（cloud/text/on 等）会与代码 token 撞车。
   * 聊天代码块只排除 code 内容与 diff 卡片，header 上的 Apply/Copy 按钮保持可翻。
   */
  var NO_TRANSLATE_SELECTOR = [
    '.view-lines',
    '.explorer-folders-view',
    '.search-view .results',
    '.xterm-rows',
    '.monaco-breadcrumbs',
    '[data-streamdown="code-block"] code',
    '.ui-code-block-content',
    '[data-ui-code-block-diff]',
  ].join(', ');


  const attributes = ['placeholder', 'title', 'aria-label'];
  const exactMap = new Map();
  const partial = [];
  const regex = [];
  const cache = new WeakMap();

  function normalize(text) {
    return text.replace(/ /g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim();
  }

  function translateTextNode(textNode) {
    const text = textNode.data;
    if (!text || cache.get(textNode) === text) return;
    const key = normalize(text);
    if (!key) return;
    let result = exactMap.get(key);
    if (result === undefined && text.length <= 200) {
      result = text;
      for (const rule of partial) {
        if (result.includes(rule.originalText)) result = result.split(rule.originalText).join(rule.changeText);
      }
      for (const [pattern, replacement] of regex) {
        pattern.lastIndex = 0;
        result = result.replace(pattern, replacement);
      }
    }
    if (result !== undefined && result !== text) textNode.data = result;
    cache.set(textNode, textNode.data);
  }

  function translateAttributes(el) {
    for (const attr of attributes) {
      const value = el.getAttribute(attr);
      if (!value) continue;
      const result = exactMap.get(normalize(value));
      if (result !== undefined && result !== value) el.setAttribute(attr, result);
    }
  }

  function acceptNode(node) {
    const parent = node.parentElement;
    return !parent || parent.isContentEditable ||
      parent.closest('script, style, textarea, input') || parent.closest(NO_TRANSLATE_SELECTOR)
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
  }

  function scan(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      if (acceptNode(root) === NodeFilter.FILTER_ACCEPT) translateTextNode(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(NO_TRANSLATE_SELECTOR)) return;
    translateAttributes(root);
    for (const el of root.querySelectorAll('[placeholder], [title], [aria-label]')) {
      if (!el.closest(NO_TRANSLATE_SELECTOR)) translateAttributes(el);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode });
    let node;
    while ((node = walker.nextNode())) translateTextNode(node);
  }

  function scanRoots(roots) {
    for (const root of roots) {
      if (!root.isConnected) continue;
      let ancestor = root.parentElement;
      while (ancestor && !roots.has(ancestor)) ancestor = ancestor.parentElement;
      if (!ancestor) scan(root);
    }
  }

  function runInitialPass() {
    scanRoots(new Set(document.querySelectorAll(ROOT_SELECTORS)));
  }

  function processMutations(records) {
    const roots = new Set();
    const changed = new Set();
    for (const record of records) {
      if (record.type === 'attributes') changed.add(record.target);
      else if (record.type === 'characterData') roots.add(record.target);
      else for (const node of record.addedNodes) roots.add(node);
    }
    scanRoots(roots);
    for (const el of changed) {
      if (el.isConnected && !el.closest(NO_TRANSLATE_SELECTOR)) translateAttributes(el);
    }
  }

  function task() {
    const mappings = '${replacementsArray}';
    for (const rule of mappings) {
      if (rule.searchType === 'exact') exactMap.set(normalize(rule.originalText), rule.changeText);
      if (rule.searchType === 'partial') partial.push(rule);
      if (rule.searchType === 'regex') {
        try {
          regex.push([new RegExp(rule.originalText, rule.flags || 'g'), rule.changeText]);
        } catch { /* 单条无效正则不影响其他词条 */ }
      }
    }
    partial.sort((a, b) => b.originalText.length - a.originalText.length);
    runInitialPass();
    window.__cursorZhPatch = { active: true, count: mappings.length, mode: 'incremental' };
    let pending = [];
    new MutationObserver(records => {
      if (!records.length) return;
      if (!pending.length) requestAnimationFrame(() => {
        const batch = pending;
        pending = [];
        processMutations(batch);
      });
      for (const record of records) pending.push(record);
    }).observe(document.body, {
      childList: true, subtree: true, characterData: true, attributeFilter: attributes,
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', task);
  else task();
})();
