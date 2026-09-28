# cursor-loc issue 处理台账

> 个人跟踪文档,不入库、不进任何 PR。每单必记:动机 / 改动 / 验证 / 后果 / 经验一条。
> 配套:[ISSUE-WORKFLOW.md](./ISSUE-WORKFLOW.md)(完整工作流)、[ISSUE-CASES.md](./ISSUE-CASES.md)(关键转折复盘)、[常用命令速查.md](./常用命令速查.md)(命令跟练)。

## 结论快照(2026-09-08)

| 事项 | 状态 |
| --- | --- |
| 0.0.9/0.0.10(增量翻译引擎,修卡顿) | **已收归 main**。PR [#6](https://github.com/ggbdpq/cursor-loc/pull/6) 合并(merge commit `ae60b9d`),`Fixes #5` 自动关闭;Open VSX latest = 0.0.10(发布早于收归,分支直接发的) |
| [#5](https://github.com/ggbdpq/cursor-loc/issues/5) 用了汉化编译器很卡 | 已修复并关闭(completed)。根因:0.0.8 及更早引擎每 100ms 全页扫描 + 整页重扫;0.0.9 重写为增量翻译。已回复升级指引 |
| [#2](https://github.com/ggbdpq/cursor-loc/issues/2) 代码与项目文件夹内容被汉化 | 已修复并关闭。PR #3 合并(0.0.7),0.0.8 补齐聊天面板盲区 |
| [#1](https://github.com/ggbdpq/cursor-loc/issues/1) 3.17.19 应用汉化补丁失败 | 已关闭(completed)。0.0.4 已修,真实 3.17.19 文件补验证后回复关闭 |
| main 保护 | 禁 force push/删除 + required checks `quality`/`mac-regression`,管理员后门保留。**⚠️ 0.0.9/0.0.10 分支已删除 mac-regression job,保护规则里这条成了死配置**(每单合并都要走管理员后门)——待决策:恢复 mac job 或把保护规则改为仅 `quality` |
| 本机 Cursor | 3.19.7;单 4 收归时的 regression 结束状态为**未打补丁**(英文基准),日常使用需重新 apply 0.0.10 或等扩展自愈 |
| 环境新坑 | 同前 + curl -d 内联中文 JSON 会坏(走 -d @file);3.19 workbench 启用 Trusted Types(CDP 探针禁 innerHTML);regression 自动检测依赖运行中的 Cursor 实例,实例没开需显式 `--app-root` |

## 逐单记录

### 单 4 ｜ 0.0.9/0.0.10 收归:汉化卡顿(issue #5)(2026-09-08)

- **动机**:报告人(huangqiting)「用了汉化编译器很卡」,扩展 0.0.8。0.0.9/0.0.10 已由用户侧开发并上架 Open VSX(分支 `feature/v0.0.10`),但 main 落后,需要收归 + 回复。
- **根因**:0.0.8 及更早的注入引擎每 100ms 定时全页扫描 + DOM 变化触发整页重扫;Cursor 里 DOM 变化极频繁,低配机器打字/滚动即卡。0.0.9 重写为增量翻译(只处理 mutation 涉及节点、exact 走 Map O(1)、删定时扫描、移除 attachShadow 劫持),0.0.10 完善卸载还原与冷重启。
- **改动**(分支上已有,本单只收归):21 文件 +1233/−495,含 8 个新测试文件;CI 移除 mac-regression job(仅留 quality)。
- **验证**:本地核验不轻信提交信息——build 零错误、vitest 54/54、真实 3.19.7 安装 regression 27/27(自动检测失效,显式 `--app-root`);PR #6 `quality` 绿后管理员后门合并(merge commit `ae60b9d`,`Fixes #5` 自动关闭 issue)。
- **后果**:main = 0.0.10,与市场一致;issue #5 已回复(根因+升级 0.0.10 指引)。
- **经验**:①收归别处写的分支,先本地全量验证再合,提交信息里的"43 绿"要与实测对账(实测已 54 项);②**分支删了 required check 的 job 后,保护规则会永远等不到那条 check**——管理员后门能合并,但规则里的 mac-regression 成了死配置,要么恢复 job 要么改规则;③regression 自动检测依赖运行中的 Cursor 实例,没开就显式 `--app-root`。

### 单 3 ｜ 0.0.8:聊天面板代码被撞翻 + 弹窗漏翻(2026-09-04 晚)

- **动机**:用户实测 0.0.7 两个问题:①聊天面板代码内容被翻(`"on"`→`"开"`、`"onType"`→`"于Type"`,都在 settings.json 修改卡片里);②退出/停止确认弹窗 5 条英文残留。
- **根因**:①聊天代码由 Streamdown/UI code block 自定义渲染,不经过 Monaco `.view-lines`,0.0.7 禁区罩不住;且 diff 卡片高亮把 `onType` 切成 `on`+`Type` 独立文本节点,单词 exact 词条 `on`→`于`/`On`→`开` 正好命中;②弹窗串是 Cursor 新版文案,词典没有。
- **改动**:禁区 +3(`[data-streamdown="code-block"] code`、`.ui-code-block-content`、`[data-ui-code-block-diff]`,header 按钮保持可翻);删 3 个 toggle 词条(`on`/`On`/`Off`);补 5 条弹窗串(dialogs.i18n.json);0.0.8 bump + CHANGELOG。分支 `feature/v0.0.8`,3 个 commit,TDD 红绿循环(4 个新契约测试先红后绿)。
- **验证**:vitest 25/25;build/build:ext 零错误;regression 27/27(真实 3.18.25);VSIX 解包核对(0.0.8/1508 条/禁区在/toggle 已清);CI `quality`+`mac-regression` 双绿;**CDP 实机 A/B 已在 3.19.7 自更新后的安装上补跑,8/8 全过**(控制组翻译、聊天代码三禁区原样、header 按钮可翻、旧禁区回归)。
- **后果**:发布 0.0.8 → 用户更新扩展 → Cursor 升级后自愈/重打补丁。
- **经验**:DOM 类名侦察直接 grep workbench bundle 就够(`data-streamdown`、`ui-code-block` 一抓一个准),不用起实例;**翻译器管不到"内容 vs 界面"的语义,只能靠禁区,而禁区的类名随 Cursor 版本会变**——每次 Cursor 大版本升级后跑一遍 `npm run e2e` 采样,比等用户报告强。

### 单 1 ｜ issue #1:Cursor 3.17.19 应用汉化补丁失败(2026-09-04)

- **动机**:报告人(tz833930)8 天前报「无法识别启动入口」,当时没跟进。先考古再动手。
- **根因(历史)**:≤0.0.3 的补丁用写死字符串匹配 workbench.js 启动入口(含压缩变量名 `t`/`m`);Cursor 3.17.x 改名为 `esModule`/`baseUrl`,匹配落空。**0.0.4(2026-08-29)已改为结构正则修复**,issue 报告(08-25)早于修复发布。
- **改动**:无代码改动。取证:①oslook/cursor-ai-downloads 拿 3.17.19 直链;②用户手动装 3.17.19 后对真实 `workbench.js` 只读静态验证(正则命中 + 替换模拟);③CHANGELOG 考古确认 0.0.4 已修。
- **验证**:静态命中 ✅;完整 apply 未做(EPERM + 唯一版本相关步骤已静态覆盖)。
- **后果**:回复(根因+升级路径)并关闭(completed)。
- **经验**:接 issue 先对发布时间线,报告的可能是已修好的历史 bug。

### 单 2 ｜ issue #2:代码与项目文件夹内容被汉化(2026-09-04)

- **动机**:报告人(luliangithub)三截图:代码里 `text`→`文本`、`<a />`→`<一个 />`、Java 包 `cloud`→`云端`。
- **根因**:词典 751 个单词级 exact 词条 + inject 无禁区扫全 DOM;Monaco 按 token 切文本节点,单词词条与代码 token/文件名撞车。
- **改动**:`NO_TRANSLATE_SELECTOR` 禁区(.view-lines/explorer/search/xterm/breadcrumbs),TreeWalker 过滤器 closest 检查,+18 行;契约测试 2 项;0.0.7 bump。
- **验证**:vitest 15/15;CDP 实机 A/B(3.18.25:控制组翻译 ✅、假禁区原样 ✅、`__cursorZhPatch` active ✅);regression 27/27;CI 双绿后合并 PR #3。
- **后果**:0.0.7 随单 3 迭代为 0.0.8。
- **经验**:删词条治不了「类」问题;必经之路上加一次检查,一整类一起修。

## 待办池

- [ ] **mac-regression 死配置决策**:0.0.10 分支删了该 job,保护规则仍要求它——每单合并都得走管理员后门。二选一:恢复 mac job,或把保护规则 required checks 改为仅 `quality`
- [ ] 本机 3.19.7 收归验证后处于未打补丁状态,日常使用重新 apply(0.0.10)
- [x] 0.0.8 已发布 Open VSX(2026-09-04 晚);issue #2 已追发确认
- [x] 用户 Cursor 自更新完成(3.19.7):已重打 0.0.8 补丁,CDP A/B 8/8 全过,禁区类名在 3.19.7 有效(2026-09-04 晚)
- [ ] Cursor 大版本升级后例行跑 `npm run e2e` 采样,主动发现禁区类名漂移与漏翻
- [ ] 观察后续报告:标签页标题 / Ctrl+P 文件名与词条全等的误翻(禁区已知边界)
- [ ] 顺手把分支命名约定(feature/fix/chore)抄进仓库 CONTRIBUTING 或 README 开发者区
- [ ] 若收到「Cursor++ 扩展 Failed to load @vscode/sqlite3」类报告:扩展 ABI 与 Cursor 版本不匹配,非本补丁问题

