# 从接单到发布：处理 cursor-loc issue 的完整工作流

> 配套文档:[ISSUE-JOURNAL.md](./ISSUE-JOURNAL.md)(每单必记的台账)、[ISSUE-CASES.md](./ISSUE-CASES.md)(关键转折的深度复盘)。
> 本文是**仓库所有者视角**(ggbdpq/cursor-loc 是自己的项目),与 maka 那套「外人提 PR」流程不同:这里没有 take/untake,核心是「修得快、验证得实、回复得认真、发布得干净」。
> 案例取自 2026-09-04 一天连修的两单:issue #2(代码被汉化)与 issue #1(3.17.19 应用失败)。
> 每完成一单,把可复用要点追加到文末「单课沉淀」区;值得展开的决策转折写进 ISSUE-CASES.md。

## 全景:一张图记住整件事

```
L0 环境 → L1 接单复现 → L2 根因定性 → L3 修复 → L4 验证 → L5 提交与 PR → L6 发布与回复
 一次性      读模板+词典     三层消费链    一单一分支   四道门      -F + 四段正文      Open VSX + issue 回复
```

自己当维护者和给别人提 PR 最大的区别:**没有人替你兜底**。CI 是自己配的,发布是自己点的,issue 回复代表项目门面。所以验证四道门一道都不能省,回复必须让报告人看懂「为什么坏、怎么修的、什么时候能用上」。

---

## L0 环境(一次性,已就绪)

| 事项 | 位置/命令 | 说明 |
| --- | --- | --- |
| 本地仓库 | `E:\guahub\vibe\cursor-loc` | remote origin → github.com/ggbdpq/cursor-loc |
| 依赖 | 根目录 `npm install --ignore-scripts --no-audit --no-fund` | workspaces:`packages/*` + `i18n/*`;半截安装时 vitest 会去 npx 拉远程包,装完即好 |
| Node | fnm 管理 | 见下方陷阱 |
| GitHub API | `gh` 未装,用 `api.github.com` + `git credential fill` 取令牌 | 令牌只在单命令变量里流转,永不 echo/落盘 |
| 真机 | 本机装有 Cursor | 验证补丁用;需要特定老版本时**让用户自己手动安装**(已约定) |

### 本机陷阱(每一条都真实踩过)

1. **`cd` 进仓库触发 fnm 钩子报错**,退出码 1 会把 `&&` 链拦腰截断。命令开头一律先 `eval "$(fnm env)" 2>/dev/null;`。
2. **PowerShell 的 `$_` 会被 Git Bash 展开**(变成启动脚本路径)。PS 单行命令外层用单引号包,或写成 `\$_`。
3. **raw.githubusercontent.com 可能连不上**,仓库原始文件走 `cdn.jsdelivr.net/gh/<owner>/<repo>@<branch>/<path>` 镜像。
4. **github user-attachments 截图可能下载超时**——不要卡在截图上,issue 正文 + 词典反查通常足够定性。

---

## L1 接单复现:issue 模板就是线索清单

bug-report 模板自带四样东西:**症状描述 + 截图、Cursor 版本、扩展版本、「查看汉化状态」输出**。处理顺序:

1. 先看扩展版本 → 对照 [Open VSX](https://open-vsx.org/api/ggbdpq/cursor-language-pack-zh-hans) 的发布时间线,判断报告时最新版是什么。**很多 bug 报告时是真的, 最新版里已经修了**(issue #1 就是这样,见 CASES 案例 2)。
2. 症状按「三层消费链」归类(见 L2),先猜层再动手。
3. 复现优先用**词典反查**:把症状里的英文原文(`text`/`cloud`)丢进 `generated/replacements.bundle.json` 里搜,能直接找到肇事词条和 searchType。

## L2 根因定性:三层消费链

这个项目的 bug 只会落在这三层,从上往下查:

| 层 | 位置 | 症状特征 | 典型问题 |
| --- | --- | --- | --- |
| 词典层 | `i18n/cursor-language-pack-zh-hans/translations/**/*.i18n.json` | 翻错词、翻过头 | 词条太宽(单词 exact/partial 撞车) |
| 渲染层 | `packages/patch-core/src/assets/cursor.inject.js` | 该翻的没翻 / 不该翻的翻了 | 扫描范围(ROOT_SELECTORS/禁区)、匹配逻辑(exact/partial/regex) |
| 补丁引擎层 | `packages/patch-core/src/services/DesktopTranslator.ts` | apply 失败、补丁失效、corrupt 误报 | 版本破版(入口正则、校验和、路径) |

三层都过一遍消费链再动手:**词典 → 被 build-i18n 合并 → 内联进 inject 脚本 → apply 时写进 `*_translated.js` 头部 → 运行时 TreeWalker 全量扫描**。issue #2 的根因就是链条两端联合造成:词典端有单词 exact 词条,渲染端无禁区全文扫描,单独看哪层都「没错」。

## L3 修复纪律

1. **一个 issue 一个分支**,命名 `fix/issue#N-解决方案英文摘要`(如 `fix/issue#2-no-translate-workspace-content`)。这样日后别人问"修了没",分支列表一眼定位。
2. 修 **root cause,不修症状**:issue #2 如果靠删 `cloud`/`text` 词条,`New`/`Open`/`Project` 等 751 个单词级词条迟早再撞。在所有文本翻译的必经之路(TreeWalker 过滤器)加禁区,一次修掉一整类。懒阶梯:复用现有机制 > 加新机制。
3. **改动面最小化**:只改源文件(`src/assets/`、`translations/`),构建产物(`dist/`、`bundled/`、`generated/`)全部 gitignore,由构建链重建,绝不手改。
4. 非平凡逻辑留一个可跑的检查(契约测试),真实渲染行为交给 CDP 实机验证,不重复建设。

## L4 验证四道门(发布前必过,顺序执行)

| 道门 | 命令 | 通过标准 |
| --- | --- | --- |
| 单测 | `npm test` | vitest 全绿(当前 15 项) |
| 构建 | `npm run build && npm run build:ext` | tsc 零错误;词典条目数打印出来核对 |
| 回归 | `npm run regression` | 27 项断言全过(真实安装上 apply/revert,结束保持未打补丁) |
| 实机 | CDP A/B 探针(临时脚本)或 `npm run e2e` | 控制组翻译、禁区不翻、`window.__cursorZhPatch.active === true` |

实机验证的几个要点:

- **安装目录写权限**:老版本若装在管理员目录,apply 会 EPERM。绕法:把「该版本特有的一步」(如入口正则)降级为对真实文件的**只读静态验证**,完整流程在可写的安装上验。
- **验证完必须清理**:杀掉隔离实例(按 profile 名过滤 CommandLine,别误杀用户窗口)、删临时 profile、`npm run regression` 结束时安装自动还原。
- **诚实记录未验证项**:CDP 没能自动打开文件编辑器,就写「真实编辑器窗口内截图级验证未做,禁区 DOM 结构与真实编辑器一致」,不谎报全绿。

## L5 提交与 PR

1. commit 用 `-F` 文件,格式:`type(scope): 中文摘要` + 空行 + 根因/修法正文 + `Fixes #N` + `Generated-by: GLM-5.3-Flash (ZCode)` 尾注。杂项(lockfile 同步)拆独立 chore,保持修复 commit 纯净。
2. **分支约定(2026-09-04 定)**:开发 `feature/xxx`,修 bug `fix/issue#N-英文摘要`,杂务 `chore/xxx`——与 commit type 对齐,分支名带 issue 号便于日后定位。main 已设分支保护(禁 force push/删除 + required checks `quality`/`mac-regression`),管理员直推留作应急后门。
3. PR 正文四段(沿用 maka 模板习惯):**Summary / Verification 表(声明→验证→结果) / AI use / Checklist**,中文,大白话,带「未验证项」说明。
4. PR 合并前 issue 保持 open,`Fixes #N` 会在合并时自动关闭对应 issue。

## L6 发布与回复

发布(0.0.x 递增,Open VSX 版本号不可覆盖):

```bash
# 1. bump package.json version + CHANGELOG 当日一条
# 2. 打包
npm run package:ext        # 产出 i18n/.../cursor-language-pack-zh-hans-0.0.7.vsix
# 3. 验证包内容(unzip 后核对 version/词典条数/关键修复特征/CHANGELOG)
# 4. 发布门(见 L4)
npm run test:all && npm run regression
# 5. 发布(需要 open-vsx.org 的 ggbdpq 命名空间令牌)
npx ovsx publish --pat <token>
```

回复报告人(模板五段):**感谢 → 根因(说人话) → 修复(哪个版本/PR) → 验证(证据) → 操作指引(升级路径)**;结尾注明「由 ggbdpq 确认,AI 起草」。已经修好的 issue 关闭时务必给升级路径,别让人白等。

---

## 单课沉淀(每单完成后追加)

- (2026-09-04)分支名带 `fix/issue#N-摘要`,是为了「别人问修了没」时 10 秒定位;台账和 CASES 是为了「别人问怎么修的」时 1 分钟讲清。
- (2026-09-04)接 issue 先做发布时间线考古——报告的可能是「历史 bug」,当前最新版可能已经修好,回复价值 > 代码价值。
- (2026-09-04)构建产物一律 gitignore 由构建链重建后,「仓库里的词典 bundle 过期」这类幻影问题就不存在了;发布包验证(unzip 核对)永远值得做。
