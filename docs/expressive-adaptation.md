# M3 Expressive 适配清单

面向 `komari-theme-material` 的 Material Design 3 Expressive 迁移清单，由 6 个并行调查域（主题 token、组件、布局、动效、构建、图表）汇总而成。

## 摘要

- **可行性**：可以适配，无架构级硬阻塞。
- **硬阻塞 1 条**：`@material/web@2.5.0` 的 `labs/gb` 组件用 `import ... with { type: 'css' }` 引样式，Vite 对 CSS 模块不提供默认导出。需要一个小型 Vite 插件改写导入路径。
- **架构决策 3 条**：token 层落在内联还是样式表、是否引入 `m3.css` 的 color 层、是否采用 `md-gb-*` 组件。三条互相牵制，见第二节。
- **核心结论**：Expressive 的价值有 80% 在 token 层（shape / space / motion / typescale），而 token 层可以完全不依赖 `md-gb-*` 组件独立落地。组件层只是可选项。

---

## 一、事实基线（已核验）

### 1.1 上游能力边界

`@material/web` 最新稳定版 **2.5.0**（2026-07-15）。仓库装在 `pnpm-workspace.yaml:15` 的 `^2.4.1`。

Expressive 实现位于 `labs/gb/`：

| 层     | 状态           | 路径                                           |
| ------ | -------------- | ---------------------------------------------- |
| token  | 完整发布       | `labs/gb/styles/m3.css`（13,458 B）、`m3.scss` |
| 组件   | 发布 15 个元素 | `labs/gb/components/<dir>/md-gb-*.js`          |
| 图标   | 已发布         | `labs/gb/styles/icon/md-gb-icon.js`            |
| spring | **不存在**     | `labs/gb/styles/motion/` 只有 easing 一个文件  |

已发布元素（16）：`md-gb-badge`、`md-gb-button`、`md-gb-card`、`md-gb-checkbox`、`md-gb-divider`、`md-gb-fab`、`md-gb-icon`、`md-gb-icon-button`、`md-gb-list`、`md-gb-list-item`、`md-gb-menu`、`md-gb-menu-group`、`md-gb-menu-item`、`md-gb-radio`、`md-gb-split-button`、`md-gb-switch`。

目录名与元素名不一致，写错即 404：

| 元素                                  | 实际目录                             |
| ------------------------------------- | ------------------------------------ |
| `md-gb-icon-button`                   | `components/iconbutton/`             |
| `md-gb-split-button`                  | `components/splitbutton/`            |
| `md-gb-list-item`                     | `components/list/`                   |
| `md-gb-menu-item`、`md-gb-menu-group` | `components/menu/`                   |
| `md-gb-icon`                          | `styles/icon/`（不在 `components/`） |

**未发布**（仅在 GitHub `main`，npm 包里不存在）：`md-gb-app-bar`、`md-gb-button-group`、`md-gb-chip`、`md-gb-nav-bar`、`md-gb-nav-rail`、`md-gb-snackbar`、`md-gb-slider`、`md-gb-tabs`、`md-gb-toolbar`。

这决定了 Expressive 的招牌组件（toolbar、tabs、nav rail、button group、chip、snackbar）**只能手写**。expressive loading indicator 的 PR #6085 被关闭未合并，`md-gb-*` 里没有任何 progress 组件。

### 1.2 与本仓库冲突的关键事实

| #   | 事实                                                                                                                                          | 影响                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| F1  | 仓库定义的是 M3 **旧长名** shape token（`extra-small`…`extra-large`），上游用**短名**（`xs`…`xxl`），两套零重合零回退                         | 直接用 `var(--md-sys-shape-corner-md)` 会解析为空 → 圆角 0                                                    |
| F2  | `materialTheme.ts:389` 已内联 `--md-sys-shape-corner-full: 9999px`                                                                            | 中和了 `50cqmin` 的容器查询依赖，是保护伞不是冗余，勿删                                                       |
| F3  | `--md-sys-motion-easing-emphasized` 与 `-standard` 在仓库（`materialTheme.ts:397-398`）**和上游**都是同一个值 `cubic-bezier(0.2, 0, 0, 1)`    | 现有 4 处「强调」缓动是空转                                                                                   |
| F4  | `m3.css` 的 color 层用 `light-dark()`，依赖 `color-scheme`；仓库深色靠 `Provider.vue:204` 的 `.dark` 类                                       | 引入 color 层会在「系统亮色 + 应用强制暗色」时整站错色                                                        |
| F5  | `@material/material-color-utilities@0.4.0` 的 `Scheme` 已废弃，仅 29 个角色；上游 color 层是 45 个                                            | 缺 12 个 `*-fixed` 角色，由 `m3.css` 以固定紫种子供给，会无视用户 Monet 色                                    |
| F6  | 同上，但 0.4.0 **已自带** `scheme/scheme_expressive.js` 与 `dynamiccolor/`                                                                    | 补齐 12 角色**不需要升级依赖**                                                                                |
| F7  | `md-gb-*` 组件**零处**消费 `--md-sys-space-*`                                                                                                 | space 收敛没有互操作收益，只是内部一致性                                                                      |
| F8  | `md-gb-*` 内部动效硬编码在 shadow DOM（button 350ms 过冲、switch 75ms、ripple 15/375/100ms）                                                  | 换组件会丢失自建弹簧手感且无法回改                                                                            |
| F9  | 图标字体 `material-symbols-rounded.woff2` 是静态实例（19,840 B，无 `fvar`/`gvar`）                                                            | `main.scss:96-100` 的 `font-variation-settings` 全是空操作；Expressive 可变轴需换字体（可能回到 500 KB 量级） |
| F10 | `vite.config.ts` 没有 `build.target`，默认 `chrome107/edge107/firefox104/safari16`；esbuild 不降级 `@layer`/容器查询/`color-mix()`/`linear()` | 22 个文件已在用 `color-mix()`，老浏览器已在静默降级                                                           |
| F11 | 2.5.0 新增运行时依赖 `@lit/context@1.1.6`，当前 lockfile 里没有                                                                               | 升级时 lockfile 必然新增条目                                                                                  |
| F12 | `tests/` 目录存在（`init.test.mjs`、`rpc.test.mjs`），`package.json:38` 有 `test` 脚本，CI 会跑                                               | `AGENTS.md` 的「没有测试套件」已过期；但它只覆盖 init/rpc，不覆盖样式                                         |

### 1.3 现有实现的具体缺陷（迁移中顺手修）

| 位置                                       | 问题                                                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `Header.vue:245`、`Header.vue:254`         | `color-mix()` 百分比槽位写成 `var(--md-app-state-hover)`（值 `0.08`，无 `%`），整条 `background` 声明非法 → 落到 `transparent` |
| `WorldMapChart.vue:223`                    | `fontFamily: 'var(--md-app-number-font-family)'` 写进 canvas，zrender 直接赋给 `ctx.font`，非法字体串被整条丢弃                |
| `main.scss:630`                            | `.md-text-field::part(field)` 是死规则，textfield 未暴露该 part                                                                |
| `HomeSkeleton.vue:291`、`WorldMap.vue:141` | `var(--md-app-card-radius, 24px)` 兜底值 24px，真实值 12px                                                                     |
| `materialTheme.ts:374/380/394/396`         | 4 个零引用死变量                                                                                                               |
| `InstanceDetail.vue:175-192`               | 图表切换按钮无 `aria-pressed`，视觉状态与可访问状态脱节                                                                        |
| `WorldMapDialog.vue:484-488`               | `:focus-visible` 显式 `outline: none`，卸掉全局焦点环只剩 8% 背景差                                                            |
| `HomeView.vue:199-217`                     | `<label>` 包住 `<input>` 和 `<button>`，label 内含可交互元素，且 `<label>` 上的 `aria-label` 不会命名内部 input                |

---

## 二、三个必须定的架构决策

### D1 · token 层落在内联还是样式表

**定论：分层落，不统一。**

- **静态 token**（color、shape、space、typescale、elevation、icon）→ 继续内联写在 `materialTheme.ts`，由 `applyMaterialThemeTokens()` 下发。理由：内联优先级最高，天然压过任何 `@layer`，不依赖 `container-type`，与现有架构一致。
- **motion token** → 必须移到 `src/styles/motion.scss`。理由：内联声明无法被 `@media (prefers-reduced-motion)` 的样式表规则覆盖。这是唯一「改了但没生效」的高危点。

### D2 · 是否引入 `m3.css`

**定论：不引入整包，也不要引入 color 层。**

理由三条：

1. color 层被内联压住，纯冗余，且带 F4 的 `light-dark()` 陷阱（唯一会「整站配色错乱」级别的事故点）。
2. typescale 层 5,978 B 是旧名 vs 新名的并行命名，与仓库 75 个旧名变量不同构，属死重量。
3. 剩下 shape/space/motion/elevation 四层合计约 4.2 KB 未压缩，等价于在 `materialTheme.ts` 里多写约 50 行常量。内联写法可控性更强，省一个运行时依赖。

唯一例外：若最终决定采用 `md-gb-*` 组件，则必须补齐它们实际读取的 token（见 P-06），仍用内联方式，不引 CSS 文件。

### D3 · 是否采用 `md-gb-*` 组件

**定论：分两段。阶段 A 不依赖任何 `md-gb-*`；阶段 B 只挑选真实收益点。**

|      | 阶段 A（token 层）                            | 阶段 B（组件层，可选）                              |
| ---- | --------------------------------------------- | --------------------------------------------------- |
| 范围 | shape / space / motion / typescale + 弹簧曲线 | button、icon-button、fab、menu、card                |
| 收益 | Expressive 的形状、间距、动效语言             | 少写模板代码                                        |
| 成本 | 变量定义 + 机械替换                           | Vite 插件 + shadow DOM 动效不可控 + API 断点        |
| 风险 | 低                                            | 中（唯一 high 风险项是 `WorldMapNodeMenu` 换 menu） |

阻断阶段 B 的两个事实：

- **F8**：`md-gb-*` 内部动效不可覆盖。要求按钮/开关具备自建弹簧手感，就只能继续手写。而现有 `AppearancePanel.vue:825-857` 与 `PingChart.vue:900-929` 两处开关正是手写的。
- **`md-gb-button` 是 API 断点**：2.4.1 的「一变体一元素」（`md-filled-button`/`md-outlined-button`/`md-text-button`）在 2.5.0 变成单一元素 + `color` 属性；CSS 变量从 `--md-filled-button-container-shape` 改为无前缀的 `--container-shape`；shadow part 从 `focus-ring`/`ripple` 变成 `btn`。

评估后**不建议做**的三项（避免后续重复讨论）：

- `split-button`：本项目没有「主操作 + 同族下拉」的交互模式，最接近的 `InstanceDetail.vue:175-191` 是互斥切换，语义上是 segmented control。
- `badge`：`badge-element.d.ts` 不暴露任何 cssprop/part，装不下 `InstanceDetail.vue:105` 的配色分支。
- `list` / `list-item`：`NodeList.vue:215-255` 是定制指标网格，不是标准 list 语义；`md-gb-list` 只提供 shape/gap 两个变量。

---

## 三、清单

编号规则：**P** 公共前置（多域依赖）、**T** 主题与色板、**C** 组件、**L** 布局与可访问性、**M** 动效、**B** 构建与发布、**V** 图表。

工作量：S < 1 小时，M 半天，L ≥ 1 天。

### P · 公共前置

| 编号 | 条目                      | 现状                                                                                                                            | 目标                                                                                                                                                                                                                                            | 风险                                      | 量  | 依赖 |
| ---- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --- | ---- |
| P-01 | 锁定精确版本              | `pnpm-workspace.yaml:15` 为 `^2.4.1`；`package.json:32` 为 `catalog:`                                                           | 改为 `'@material/web': 2.5.0`，**同一提交内**重新生成 `pnpm-lock.yaml`（新增 `@lit/context@1.1.6`）                                                                                                                                             | low                                       | S   | 无   |
| P-02 | 补 shape 短名             | 仓库只有旧长名 8 个（`materialTheme.ts:382-389`）；短名全仓库 0 引用                                                            | 内联追加 `-xs:4px`、`-sm:8px`、`-md:12px`、`-lg:16px`、`-lg-increased:20px`、`-xl:28px`、`-xl-increased:32px`、`-xxl:48px`；`-full` 保持 `9999px`                                                                                               | medium（漏一项即静默圆角失效）            | S   | P-01 |
| P-03 | motion token 移出内联     | `materialTheme.ts:397-400` 的 4 个 `--md-app-motion-*` 经 `applyMaterialThemeTokens()`（`:513-532`）写成 `documentElement` 内联 | 移入新建 `src/styles/motion.scss` 的 `:root`；`main.scss:1` 前插 `@use './motion';`                                                                                                                                                             | medium                                    | S   | 无   |
| P-04 | motion 映射 sys           | `easing-standard` 与 `easing-emphasized` 同值（F3）                                                                             | `duration-short` → `var(--md-sys-motion-duration-short3)`（150ms 相等）、`duration-medium` → `-medium1`（250ms 相等）、`easing-standard` → `-standard`、`easing-emphasized` **改指 `-emphasized-decelerate`**（`cubic-bezier(0.05,0.7,0.1,1)`） | low（62 处调用点零改动）                  | S   | P-03 |
| P-05 | 弹簧曲线                  | 全仓库无 `linear()`                                                                                                             | 新增 4 条复合 token：`--md-app-spring-spatial-fast`(400ms)、`-spatial-default`(550ms)、`-spatial-expressive`(600ms)、`-effects`(300ms)                                                                                                          | low（纯增量）                             | S   | P-04 |
| P-06 | 补 `md-gb-*` 消费的 token | 全仓库 0 处 `--md-sys-elevation-shadow-*`、`--md-sys-typescale-<role>-{sm,md,lg}` 复合名、`--md-icon-*`                         | 内联补齐（仅阶段 B 需要）                                                                                                                                                                                                                       | medium                                    | M   | P-02 |
| P-07 | 修 `color-mix` 单位       | `Header.vue:245`、`:254` 百分比槽位缺 `%`，整条 `background` 非法                                                               | 改用 `color-mix(... var(--md-app-state-hover) 0.08, ...)` 写法或直接内联百分比                                                                                                                                                                  | low（当前 hover/active 背景很可能已失效） | S   | 无   |
| P-08 | 修 canvas 字体            | `WorldMapChart.vue:223` 把 `var()` 写进 `ctx.font`                                                                              | 改 `appStore.numberFontFamily`（同文件 `:78` 已有 store，`DashboardTrendChart.vue:124/138` 是正确写法）                                                                                                                                         | low                                       | S   | 无   |
| P-09 | 删死规则                  | `main.scss:630` `::part(field)` 指向不存在的 part                                                                               | 删除，或改用 `--md-outlined-text-field-container-shape-start-start` 四角 token                                                                                                                                                                  | low                                       | S   | 无   |
| P-10 | 清死变量                  | `materialTheme.ts:374`(`density-scale`)、`:380`(`card-radius-large`)、`:394`(`state-focus`)、`:396`(`state-dragged`) 零引用     | 删除或接入使用；同步修 `HomeSkeleton.vue:291`、`WorldMap.vue:141` 的错误兜底值                                                                                                                                                                  | low                                       | S   | 无   |

### T · 主题与色板

| 编号 | 条目                   | 现状                                                                                                        | 目标                                                                                                                                                    | 风险                       | 量  | 依赖 |
| ---- | ---------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --- | ---- |
| T-01 | color 层归属           | 29 角色由 MCU 内联生成                                                                                      | 保持 MCU 内联为唯一来源，**不引入 `m3.css` color 层**（F4）                                                                                             | low                        | S   | 无   |
| T-02 | 补 12 个 fixed 角色    | `primary-fixed` 等 12 个全部缺失，只有 `m3.css` 有（固定紫种子）                                            | 用已安装的 `MaterialDynamicColors.<role>.getArgb(scheme)` 补进 `COLOR_MAPPINGS`（`materialTheme.ts:117-154`）                                           | medium                     | M   | T-01 |
| T-03 | surface container 7 档 | `materialTheme.ts:234-268` 硬编码 M3 的 tone 表（light 87/98/100/96/94/92/90）                              | 改由 `MaterialDynamicColors.surfaceContainer*` 提供；注意 2025 spec 的 tone 与 2021 不同                                                                | medium（暗色层级对比会变） | M   | T-02 |
| T-04 | 字重人格映射           | 仓库 15 档用字面量 600/700；上游用 `--md-ref-typeface-weight-{regular,medium,bold}`=400/500/700             | `materialTheme.ts:405-407` 整体上抬一档（500/600/700）。因仓库自己的档位用字面量，此举**不影响现有手写样式**，只影响 `md-gb-*`                          | low                        | S   | P-02 |
| T-05 | emphasized 排版档      | 上游有 15 条 `--md-sys-typescale-emphasized-*`，仓库无                                                      | 只采用其**字重**语义，**不采用** `-axes: "ROND" 100`——`@fontsource-variable/roboto` 只有 `ital/wdth/wght` 三轴，ROND 会被静默忽略                       | medium                     | M   | T-04 |
| T-06 | shape 硬编码收敛       | 27 处字面量 radius（`main.scss` 14、`AppearancePanel.vue` 11、`overview-layout.scss` 2）                    | 可映射项改短名；标尺外项取整（18→20、14→16、10→12、11→12）；`3px 3px 0 0` 两处保留字面量                                                                | medium                     | M   | P-02 |
| T-07 | space 收敛（有选择地） | `--md-sys-space-*` 零引用                                                                                   | **只换**跨文件重复 ≥5 次且承担密度职责的 `8/12/16px` 三档，共约 27 处。**不换**推导值（chip 的 `5px 12px`、`inset: 4px`、scrollbar 的 `margin: 8px 0`） | low                        | M   | P-02 |
| T-08 | 密度系统补洞           | 密度只有 4 个输出且 1 个死变量；`overview-layout.scss:38/39/55/56` 三档硬编码，**<1024px 下切密度几乎无效** | `--md-app-density-scale` 改成真正被消费的系数；窄视口 gap/padding 改为由同一系数推导                                                                    | medium                     | M   | T-07 |

### C · 组件

| 编号 | 条目                            | 现状                                                                                                                                                     | 目标                                                                                                                                                                                                                                                                                                      | 风险                                              | 量  | 依赖       |
| ---- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | --- | ---------- |
| C-01 | **Vite CSS 模块插件（硬阻塞）** | 13 个 `*-element.js` 用 `import X from './a.css' with { type: 'css' }`（`button-element.js:14/16/19` 等），Vite 的 `vite:css-post` 不给 CSS 模块任何导出 | 加 `enforce:'pre'` 插件，把 `from 'X.css' with { type: 'css' }` 重写为 `from 'X.cssresult.js'`。包内每个 `.css` 都有对应 `.cssresult.js`，同时导出 `styles` 与 `export default styles.styleSheet`（正是 `with{type:'css'}` 的等价值）。`button-element.js:15` 被注释掉的 `// google3-only` 行就是官方写法 | **high**                                          | M   | P-01       |
| C-02 | gb button 替换                  | 9 处 import，5 个变体标签（`LoginDialog.vue:154/161/190/193`、`InstanceDetail.vue:89`）                                                                  | 合并为 `<md-gb-button color="filled\|outlined\|text">`；图标仍在默认 slot，尺寸改 `--icon-size`；`width:100%` 靠外部 class 保留                                                                                                                                                                           | low（现用法只碰默认 slot 与 `disabled`/`@click`） | M   | C-01、P-06 |
| C-03 | 时间范围改 toggle               | `LoadChart.vue:868-879`、`PingChart.vue:687-698` 裸 `<button>` + `.md-control-button`，`PingChart.vue:694` 已有 `:aria-pressed`                          | `<md-gb-button type="toggle" :selected>`——`md-gb-button` 新增的 toggle 能力正好对位，是**代价最低的 Expressive 收益点**                                                                                                                                                                                   | medium                                            | M   | C-01、P-06 |
| C-04 | 手写图标按钮                    | 6 处 `.material-icon-button`（`Provider.vue:293`、`Header.vue:71/81/91/102`、`NodeCard.vue:182`）                                                        | `<md-gb-icon-button>`（目录 `iconbutton`）。注意 `main.scss:213` 有父级覆盖规则需逐个核对                                                                                                                                                                                                                 | medium                                            | M   | C-01、P-06 |
| C-05 | 返回顶部 FAB                    | `Provider.vue:254-265` 手写 `.material-back-top`                                                                                                         | `<md-gb-fab>`                                                                                                                                                                                                                                                                                             | low-medium                                        | S   | C-01、P-06 |
| C-06 | 地图节点菜单                    | `WorldMapNodeMenu.vue:52-98`，`role="menu"` + 手工像素定位 + `@pointerdown.stop`                                                                         | `<md-gb-menu>`/`<md-gb-menu-item>`。**唯一 high 风险项**：`md-gb-menu` 是自管焦点 + `popovertarget` 锚定模型，与画布上手工定位冲突，易回归                                                                                                                                                                | **high**                                          | L   | C-01、P-06 |
| C-07 | 保留项确认                      | `md-circular-progress`（3 处）、`md-linear-progress`（1 处）、`md-outlined-text-field`（2 处）均无 gb 对应件                                             | 保持原样。`main.scss:352-359` 已把 linear 覆盖成 6px 药丸，形状上甚至比 M3 原版更接近 Expressive。代价：其内部曲线（`cubic-bezier(0.4,0,0.2,1)` / `(0.4,0,0.6,1)`）不可 token 化                                                                                                                          | low                                               | S   | 无         |
| C-08 | 全局 API 契约                   | `window.$message/$dialog/$notification/$loadingBar/$modal` 在 `Provider.vue:124-178` 是纯 Vue 实现，`global.d.ts:5-51` 零 MWC 依赖                       | 无需改动。换组件不会断契约                                                                                                                                                                                                                                                                                | low                                               | S   | 无         |

### L · 布局与可访问性

| 编号 | 条目               | 现状                                                                                                                                                                                                                         | 目标                                                                                                                                                                                                                                                                     | 风险                                                      | 量  | 依赖       |
| ---- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | --- | ---------- |
| L-01 | 断点对齐 M3 窗口类 | 34 条 `@media` 全是视口宽度；`640` vs M3 `600`、`1024` 落在 expanded(840) 与 large(1200) 之间；存在 `639/640` 与 `1024/1024` 两组自相矛盾边界                                                                                | `640→600`、`1024→840`、新增 `1200`；删掉 `420/360/520/700` 四处窄屏微调，其中 `DashboardOverview.vue:722` 是内容宽度问题应改容器查询（仓库已有 `overview-layout.scss:9` 等容器基建）                                                                                     | medium                                                    | M   | 无         |
| L-02 | 顶栏对齐 app-bar   | `Header.vue:53-59` 手写 sticky，`min-height:64px`，`padding: 8px clamp(16px,2.4vw,32px)`                                                                                                                                     | 采用上游类名 `.app-bar app-bar-sm` / `.app-bar-scrolled`（**照抄类名而非另起**，将来换标签只需改一行）；高度 64px 保留（与 Expressive sm 一致）                                                                                                                          | high（组件未发布、scss 未随包分发，等于自行维护上游实现） | L   | L-01       |
| L-03 | 合并第二套顶栏     | `InstanceDetail.vue:96-108` + `206-237` 第二份手写顶栏，非 sticky、无滚动态、`font-weight:800` 硬编码                                                                                                                        | 复用 L-02 几何 + `withSubtitle`；字重改 `--md-sys-typescale-title-large-weight`                                                                                                                                                                                          | medium                                                    | M   | L-02       |
| L-04 | 工具栏对齐 toolbar | `HomeView.vue:182-258`，控件高 40px，`<label>` 包 input+button（见 1.3）                                                                                                                                                     | 上游 `.toolbar` / `.toolbar-docked`；拆成 `div role="search"` + `<label for>` + 独立清除按钮。**必须同步 `HomeSkeleton.vue:44-50` + `305-338`**，它逐像素镜像了此工具栏                                                                                                  | high                                                      | L   | L-01       |
| L-05 | 分组 tab 修 ARIA   | `HomeView.vue:183-196` 用 `role="radiogroup"`+`role="radio"` 建模内容筛选，无方向键、无 roving tabindex                                                                                                                      | `role="tablist"` + `role="tabpanel"`（当前节点网格 `260-273` 缺该角色）；或至少补方向键与 roving tabindex。`focusgroup` 属性支持未确认，应保留 JS 兜底                                                                                                                   | medium                                                    | M   | L-01       |
| L-06 | 触摸目标 48dp      | 不达标：`Header.vue:61`(36px)、`Header.vue:218`(40px)、`main.scss:418/429-430`(40px)、`HomeView.vue:349`(40px)、`AppearancePanel.vue:706/1020`(40px)、`WorldMapDialog.vue:477-478`(≈27-32px)、`Footer.vue:184-207`(≈20-22px) | 视觉高度可保持，用 `min-height:48px` 或 `::before` 扩展热区。`--node-toolbar-control-height` 被骨架屏共用，抬高需同步                                                                                                                                                    | medium                                                    | S   | L-04       |
| L-07 | 修焦点与语义缺陷   | `WorldMapDialog.vue:484-488` 卸掉焦点环；`InstanceDetail.vue:175-192` 无 `aria-pressed`；`Header.vue:70` `<nav>` 装的是动作不是导航地标；`Header.vue:61` `aria-label` 覆盖可见站名（违反 Label in Name）                     | 逐处修（见 1.3）                                                                                                                                                                                                                                                         | low                                                       | S   | 无         |
| L-08 | 松弛化取舍         | `DashboardOverview.vue:434-439/692-695` 五列横条在 1120px 下每卡约 210px；`DashboardOverviewDialog.vue:1047-1062` 行高 56px 已对齐 Expressive 标准                                                                           | **可松弛**：`Dialog` 的 hero（`:841-852`，圆角 12→28、padding 20→24）与 metric-card（`:924-934`，18→24、8→16）；**必须紧凑**：五卡横条（放大会让 title-large 数字被省略号截断）、`min-height:56` 行列表、`stat-grid` 三列。顺带修 `stat-grid` 在 ≤640 未降列数的现存缺陷 | medium                                                    | M   | P-02       |
| L-09 | 骨架屏策略         | `HomeSkeleton.vue` 逐像素复刻真实布局，`InstanceDetail.vue:340-396` 是 shimmer 的第二份拷贝                                                                                                                                  | **不做 expressive loading indicator**（PR 未合并、无 progress 组件、会破坏骨架屏同位同尺寸的唯一价值）。只做 token 化 + 抽掉重复 shimmer                                                                                                                                 | low                                                       | S   | L-04、L-06 |

### M · 动效

| 编号 | 条目                | 现状                                                                                                                                                                                                                        | 目标                                                                                                                                                                                                     | 风险                                                                       | 量  | 依赖             |
| ---- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --- | ---------------- |
| M-01 | 装饰位接弹簧        | 12 处装饰位全走 `short`+`standard`（无回弹）                                                                                                                                                                                | 按优先级：tab 下划线 `scaleX`（`main.scss:516-518`、`AppearancePanel.vue:591-593`）、色板 hover `scale(1.04)`（`:911-914`）先换 `-spatial-fast`/`-spatial-expressive`                                    | medium（装饰位与功能位在同一批选择器共存，易改错行；过冲在窄视口可能溢出） | M   | P-05             |
| M-02 | 功能性动效锁死      | 27 处功能性位统一 `short`+`standard`                                                                                                                                                                                        | 显式改为 effects 曲线 + 短时长，并加注释禁止改成 spatial                                                                                                                                                 | low                                                                        | M   | P-04             |
| M-03 | **数据几何禁过冲**  | `TrafficProgress.vue:188`、`:194-197` 对 `width`/`max-width` 做过渡                                                                                                                                                         | 只换 effects token。**这是全仓库唯一会把过冲变成错误数据展示的点**——进度条过冲会短暂显示超过真实值的用量                                                                                                 | medium（若后续有人「统一改成弹簧」会直接造成数据误读）                     | S   | P-04             |
| M-04 | 清硬编码时长        | `TrafficProgress.vue:188/194-197`（250ms + M2 曲线）、`PingChart.vue:906/917-919`（160ms + `ease`）、`WorldMapNodeMenu.vue:189`（120ms + `ease`）、`App.vue:44/47`（UnoCSS `duration-250`/`duration-150` 完全不经过 token） | 全部换 token；`App.vue` 改语义类名                                                                                                                                                                       | low                                                                        | S   | P-04             |
| M-05 | reduced-motion 收口 | 仅 3 处，且 `InstanceDetail.vue:363` 与 `HomeSkeleton.vue:111` 是同一动效却有守卫/无守卫两种处理                                                                                                                            | 在 `motion.scss` 单点收口，四级降级：spatial→1ms、effects→100ms、循环动画静态化、位移入场去位移；删除现有 3 个块。**不要**全局 `transition-duration: 1ms !important`——对 shadow DOM 无效且会杀掉有用反馈 | medium（token 级降级依赖 P-03 已落地，否则被内联样式压过而完全无效）       | M   | P-03、M-01、M-02 |

### B · 构建与发布

| 编号 | 条目                | 现状                                                                                                                                              | 目标                                                                                                                                                                                                                                                                                     | 风险   | 量  | 依赖 |
| ---- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --- | ---- |
| B-01 | 显式 `build.target` | `vite.config.ts:207-221` 无 `target`，默认 `chrome107/edge107/firefox104/safari16`；`@layer` 覆盖、`color-mix()`（22 文件）与 `linear()` 均不覆盖 | 上弹簧就走 `['chrome113','edge113','firefox115','safari17.2']`（`linear()` 起点）；仅用 `color-mix` 则 `chrome111/edge111/firefox113/safari16.4`；显式写 `cssTarget` 同值避免漂移。**esbuild 不降级这三类**，只能靠 `@supports` 回退                                                     | medium | S   | P-05 |
| B-02 | 体积核算            | zip 6.93 MB 中 92% 是字体（98 个 Noto Sans SC 子集共 4.51 MB）                                                                                    | 核心 7 个 `md-gb-*` + `m3.css` ≈ **+15.6 KB（+0.23%）**；全 12 个 ≈ +23.8 KB（+0.34%）。**JS/CSS 增量是噪声级，真正开关是字体**                                                                                                                                                          | low    | S   | C-01 |
| B-03 | 分包策略            | `vite.config.ts:212-215` 只有 `vue-vendor` + `vueuse`，**没有** material-web/echarts（`dist/` 是旧配置产物，不能作为体积证据）                    | 建议**不**恢复对象式 manualChunks（会把列表入口与依赖强制塞进一个 chunk，与 `defineAsyncComponent` 懒加载契约冲突）。要分组就用函数式只匹配 `labs/gb`                                                                                                                                    | low    | S   | C-01 |
| B-04 | 图标字体决策        | `material-symbols-rounded.woff2` 19,840 B，静态实例无 `fvar`/`gvar`（F9）                                                                         | 不做可变轴：保持现状并承认「不能用同图标变实心/变粗」。要做则改 `scripts/material-symbols.mjs:40` 的 axis 参数 + `fonts.css:4` 的 `font-weight` 范围，**体积可能回到 500 KB 量级**                                                                                                       | medium | M   | 无   |
| B-05 | 发布配置项          | `komari-theme.json:12-67` 只有 `materialDensity`、`cardSurfaceStyle` 等，无动效/圆角/Expressive 开关                                              | 加法且每项必须带 `default`：`expressiveEnabled`(switch, false)、`motionLevel`(select, full\|reduced\|off)、`shapeStyle`(select, round\|rounded\|square)、`componentSize`(select, md)。**暂不加 `iconFill`**（受 B-04 阻塞，加了是空开关）。同步 `README.md:65-77` 分类表与两处 `version` | low    | M   | 无   |
| B-06 | CI 与版本纪律       | 两个 workflow 均无 lint、无体积门禁；`build-ci.yml:31-32` 是 frozen-lockfile 安装；`build-ci.yml:37-38` 会跑 `pnpm test`                          | 升级本身不需改 CI。**必须记住**：改 catalog 必须同一提交重生成 lockfile，否则 CI 在 install 阶段就挂（`ERR_PNPM_OUTDATED_LOCKFILE`）。若要守住体积上限需自行加断言（当前无任何门禁）                                                                                                     | low    | S   | P-01 |

### V · 图表

| 编号 | 条目            | 现状                                                                                                                                                                                                   | 目标                                                                                                                                                                                                                                        | 风险   | 量  | 依赖 |
| ---- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --- | ---- |
| V-01 | 建图表 token 桥 | 四个文件四种取色写法：`DashboardTrendChart.vue:62-73`、`LoadChart.vue:35-41/44-55`、`PingChart.vue:45-51`（Proxy 包 palette）、`WorldMapChart.vue:80-91`；每个 option 重复写十几处 `color`             | 新增 `src/utils/chartTokens.ts`，从 `MaterialThemeTokens` 派生**纯 JS 值**（canvas 只能吃字符串/数字，永远不能吃 token 引用——`zrender/canvas/graphic.js:17,319` 直接赋给 `ctx.fillStyle`）                                                  | low    | M   | 无   |
| V-02 | 清硬编码图表色  | `materialTheme.ts:361-363`（success/warning 写死 hex）、`:508`（`'#C36C9A'`）；`LoadChart.vue:430-431/516-517/591-592/797-798` 四组渐变；`DashboardTrendChart.vue:71` 等 5 处 `isDark` 三元            | 由 tonal palette 派生 / `withAlpha()` 派生。注意 `--md-chart-success/warning` 被 `NodeList.vue`、`NodeCompactList.vue`、`Provider.vue`、`main.scss` 共用                                                                                    | medium | M   | V-01 |
| V-03 | 修渐变错配      | `LoadChart.vue:430-431`（线是 primary，阴影是旧红 `rgba(255,107,107)`）、`:516-517`（同）、`:591-592`（线是 tertiary，阴影是青）、`:797-798`（紫）                                                     | 与 `lineStyle` 同源派生。**这些现在就已经错配，不是迁移才有的问题**                                                                                                                                                                         | low    | S   | V-01 |
| V-04 | 动画对齐        | 只有 `DashboardTrendChart.vue:76`(260) 与 `WorldMapChart.vue:147-148`(420/260) 有动画；`LoadChart.vue` 6 处、`PingChart.vue:554` 是 `animation:false`；全仓库无 `animationEasing`                      | zrender 6 实测支持 `cubic-bezier(...)` 字符串 easing（`Animator.js:222-226` + `cubicEasing.js:3`），但**类型定义不含字符串**需 cast，且**不支持 `linear()`**。必须先解决 V-05 的轮询冲突再加动画                                            | medium | M   | V-01 |
| V-05 | 轮询与动画互斥  | `LoadChart.vue:809-813` 按 `dataUpdateInterval` 轮询重建 option——这正是 7 处 `animation:false` 的成因                                                                                                  | 首次 `animationDuration` + 更新 `animationDurationUpdate: 0`，避免定时刷新重放整条线                                                                                                                                                        | medium | M   | V-04 |
| V-06 | 形状与字号收口  | tooltip 圆角四档混用（4/8/8/12）；`--md-app-card-radius` 与 `24px` 混用（`WorldMap.vue:141/200`）；`WorldMapNodeMenu.vue:110/123/183` 三档；`RateSparkline.vue:157-159` 线宽 1.8 vs ECharts 的 2.2/2.5 | 统一到 shape token 与一致的线宽。注意 tooltip 的 `borderRadius` 会被拼成 `…px`，传 `var()` 无效——要真用 token 就写进 `extraCssText`（`WorldMapChart.vue:162` 有先例）。地图陆地多边形**无法圆角**，内置 `roundRect` 半径被写死 `min(w,h)/4` | low    | M   | P-02 |

---

## 四、关键路径与分期

### 依赖图

```
P-01 锁版本
  ├─> P-02 shape 短名 ─> T-06 / T-07 / L-08 / V-06
  ├─> P-06 gb token（仅阶段 B）
  └─> C-01 Vite 插件 ─> C-02 … C-06

P-03 motion 移出内联 ─> P-04 映射 ─> P-05 弹簧
                                  ├─> M-01 / M-02 / M-03 / M-04
                                  ├─> M-05 reduced-motion（依赖 P-03）
                                  └─> B-01 build.target

T-01 color 归属 ─> T-02 12 角色 ─> T-03 surface containers
T-04 字重 ─> T-05 emphasized

V-01 图表桥 ─> V-02 / V-03 / V-04 ─> V-05
```

### 四期计划

**第一期 · 地基（无 UI 变化，可独立验收）**

`P-01`、`P-02`、`P-03`、`P-04`、`P-07`、`P-08`、`P-09`、`P-10`、`T-01`、`T-04`

判据：`pnpm lint` + `pnpm build` + `pnpm test` 通过，视觉零变化（P-07/P-08 会修掉两个既存 bug）。这一期结束时，Expressive 的 token 已经就位但还没被使用。

**第二期 · Expressive 语言生效（可见变化，风险集中处）**

`P-05`、`B-01`、`T-06`、`T-07`、`M-01`、`M-02`、`M-03`、`M-04`、`M-05`

判据：装饰位有回弹、功能性位不变、reduced-motion 生效。**这是整个迁移里唯一会让用户感知到「变了」的一期**，也是需要逐档目视的一期。

**第三期 · 结构修正（与 Expressive 无关但被一起翻出来的债）**

`L-01`、`L-05`、`L-06`、`L-07`、`L-09`、`M-05` 复核

判据：断点与 M3 窗口类对齐、触摸目标 ≥48dp、四处 a11y 缺陷修完。

**第四期 · 可选（按下述决策分支）**

- 分支 A（不引组件）：`L-02`、`L-03`、`L-04`、`L-08`、`T-02`、`T-03`、`T-05`、`V-01`～`V-06`、`B-04`、`B-05`
- 分支 B（引组件）：`C-01`～`C-06`、`P-06` 加进第四期，`L-02`/`L-04` 仍需手写（组件未发布）

---

## 五、风险登记

| 级别     | 条目       | 说明                                                                                                                                                                                        |
| -------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **high** | C-01       | Vite 拿不到 CSS 模块默认导出。不处理则 `pnpm build` 报缺失导出或产出运行即崩的 chunk，且 `pnpm dev` 同样受影响。**CI 抓不到运行期失败**（只跑 type-check + 图标 sha 校验 + 2 个 node 单测） |
| **high** | C-06       | `md-gb-menu` 的焦点/`popovertarget` 模型与画布上手工定位冲突                                                                                                                                |
| **high** | L-02、L-04 | appbar / toolbar 组件未发布且 scss 未随包分发，等于长期维护两份上游实现                                                                                                                     |
| medium   | T-03       | 2025 spec 的 surface container tone 与 2021 不同，暗色层级对比会变                                                                                                                          |
| medium   | T-06       | 27 处 radius，取整会产生 1-2px 可感知位移                                                                                                                                                   |
| medium   | M-05       | token 级 reduced-motion 降级依赖 P-03，否则被内联样式压过而完全无效                                                                                                                         |
| medium   | B-04       | 可变图标字体可能把 zip 从 19.8 KB 拉到 500 KB 量级                                                                                                                                          |
| low      | 其余       |                                                                                                                                                                                             |

**上游不稳定声明**：`labs/` 的 README 明确写「跨 minor 与 patch 都可能 breaking」，`labs/gb` 同样在 labs 下。这是 P-01 必须锁精确版本的唯一理由。

---

## 六、待确认

| #   | 问题                                                                                               | 影响                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | Komari 主题 schema 除 `title/number/select/switch/string/richtext` 外是否支持滑块类 `type`         | B-05 的 `motionLevel` 能否做成滑块                                                                              |
| 2   | 是否存在 zip 体积上限                                                                              | 当前仓库无任何门禁，B-04 的字体决策缺一个边界                                                                   |
| 3   | pnpm 11.x 的 `lockfileVersion` 是否仍为 `9.0`                                                      | 本机 pnpm 11.3.0、`package.json:5` 声明 10.24.0、CI 用 `version: 10`，三处不一致，生成 lockfile 前需统一        |
| 4   | Google 官方 M3 Expressive 的 spring 参数表（stiffness / damping 具体数值）                         | P-05 的 4 条曲线是按公开设计原则（spatial 欠阻尼、effects 临界阻尼）数值推导，**不是官方数值**                  |
| 5   | `App.vue:44` 的 UnoCSS `transition-[opacity,transform]` 在新构建里是否真产出 `transition-property` | 本地 `dist/` 是 2026-10-05 的过期产物，早于引入该类的提交 `6e55f14`，不能作为证据；需 `pnpm build` 后查产出 CSS |
| 6   | `material-symbols-rounded.woff2` 是否真为可变字体                                                  | 已解析确认无 `fvar`/`gvar`（静态实例），但需浏览器实测 `FILL=1` 是否变实心以完成闭环                            |

---

## 七、实施状态

截至 `1.5.3` 之后的第一轮实施，已完成与剩余如下。判定标准是「能否在不做浏览器视觉回归的前提下确认正确」——
本仓库是数据驱动的监控主题，脱离 Komari 后端无法渲染真实页面，所以纯 CSS 外观级的改动一律留待人工目检。

### 已完成

| 编号       | 条目            | 说明                                                                                                            |
| ---------- | --------------- | --------------------------------------------------------------------------------------------------------------- |
| P-01       | 锁精确版本      | `@material/web` 2.5.0，lockfile 变更 14+/6-，新增 `@lit/context@1.1.6`                                          |
| P-02       | shape 短名      | 8 个 Expressive 短名指向经典长名；`full` 保持 9999px                                                            |
| P-03       | motion 移出内联 | 新建 `src/styles/motion.scss`，`main.scss` 以 `@use` 引入                                                       |
| P-04       | motion 映射     | `short→short3`、`medium→medium1`、`emphasized→emphasized-decelerate`                                            |
| P-05       | 弹簧曲线        | 4 条复合 token，`@supports` 回退 + 分级降级                                                                     |
| P-07       | color-mix 单位  | `calc(var(--md-app-state-hover) * 100%)`                                                                        |
| P-08       | canvas 字体     | 改读 `appStore.numberFontFamily`                                                                                |
| P-09       | 死规则          | 删除不存在的 `::part(field)`                                                                                    |
| P-10       | 死变量          | 删 3 个零引用变量，保留 `density-scale`                                                                         |
| T-04       | 字重人格        | ref 字重整体上抬一档并补 semibold                                                                               |
| T-06       | shape 收敛      | 41 处 `border-radius` 等值替换                                                                                  |
| T-07       | space 收敛      | 177 处 `gap` 收敛 + 19 个 space token                                                                           |
| M-01       | 装饰位弹簧      | 标签下划线、色板 hover、面板入场                                                                                |
| M-02/M-03  | 功能性锁定      | 进度条长度固定 effects 曲线并注明禁改                                                                           |
| M-04       | 硬编码时长      | 5 处全部换 token                                                                                                |
| M-05       | reduced-motion  | 单点收口 + 补 InstanceDetail 的缺口 + 合并重复 shimmer                                                          |
| B-01       | build.target    | 显式 chrome113/edge113/firefox115/safari17.2                                                                    |
| B-05       | 动效档位配置    | `motionLevel`（full/reduced/off）已接入 store 与 `html[data-motion]`                                            |
| C-01       | Vite 插件       | 已实现，并以临时引入 `md-gb-divider` 构建验证：无 MISSING_EXPORT，组件 CSS 与元素注册均进入产物                 |
| L-01       | 断点（部分）    | 640/639 统一到 599.98；`1024→840` 未做，见下方                                                                  |
| L-05       | 单选组键盘      | 分组 tab 与视图切换补 roving tabindex + 方向键                                                                  |
| L-07       | 焦点与语义      | `aria-pressed`、`nav→role=group`、Label in Name、搜索框语义、去掉 `outline:none`                                |
| V-01～V-06 | 图表            | 新建 `chartTokens.ts`；4 组错配渐变修正；分线/准星改语义派生；强调色改 HCT 生成；tooltip 圆角统一；动画时长收口 |

顺带修的既存缺陷：`Header` 的 `color-mix` 百分比槽位缺单位（整条 `background` 非法）、`WorldMapChart` 把 CSS 变量写进 canvas 字体、`WorldMapNodeMenu` 卸掉焦点环、搜索框 `<label>` 包可交互元素。

`scripts/material-symbols.mjs` 的扫描器同时修了误报：注释与模块说明符里的单词不再被当成图标用法。
`@material/web/labs/gb/` 这个路径里的 `labs` 恰好是一个图标名，不修的话任何 gb 组件导入都会阻断构建。
改动后图标集合仍是 179 个 / 19840 字节，与改动前完全一致（证明只去掉了误报，没丢真图标）；
注入一个真实新图标时 `icons:check` 仍会正确报错。

### 未完成，及原因

| 编号           | 条目                                         | 未做原因                                                                                                                                                                                         |
| -------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| L-01（余下）   | `1024→840`、移除 420/360/520/700             | 概览五列横条在 840px 下每卡约 168px，`title-large` 数字会被省略号截断。这一档的正确值要靠目检定，不能靠推算                                                                                      |
| L-02/L-03/L-04 | appbar / toolbar / 合并第二套顶栏            | 组件未发布、scss 未随包分发，等于长期维护两份上游实现；且属结构性重写，必须目检                                                                                                                  |
| L-06           | 触摸目标 48dp                                | 抬高 40→48 会改变工具栏与分段控件高度，骨架屏需同步，属外观级改动                                                                                                                                |
| L-08           | 概览松弛化                                   | 是设计取舍（哪些区域放圆角、哪些必须保持紧凑），需要看图判断                                                                                                                                     |
| T-02/T-03      | 12 个 fixed 角色、surface container 交由 MCU | 只在采用 `md-gb-*` 组件时才被消费（实测 25 个组件都读 `primary-fixed` 等）。当前未接入组件，加了就是无人使用的 token                                                                             |
| T-05           | emphasized 排版档                            | `-axes: "ROND"` 在当前字体下会被静默忽略（`@fontsource-variable/roboto` 只有 ital/wdth/wght 三轴）                                                                                               |
| T-08           | 密度系统补洞                                 | 依赖 L-01 定稿的断点值                                                                                                                                                                           |
| B-04           | 可变图标字体                                 | 会把 zip 从 19.8 KB 拉到 500 KB 量级，属产品体积决策                                                                                                                                             |
| C-02～C-06     | `md-gb-*` 组件替换                           | 插件已验证可用，但替换会改动活跃 UI 且在 shadow DOM 内锁死动效（`md-gb-button` 350ms 过冲、switch 75ms），无法在本环境目检。建议按 C-04 → C-05 → C-03 → C-02 → C-06 的顺序逐项推进，每项单独目检 |

### 验证记录

每一步都以 `pnpm lint`（0 warnings / 0 errors）+ `pnpm build` + `pnpm test`（9 pass）作为门禁。
产物侧额外确认：`--md-sys-motion-*` 与 `@supports` 弹簧块、`prefers-reduced-motion` 覆盖块、
`[data-motion=reduced|off]` 两档均进入 `dist/assets/index-*.css`。
