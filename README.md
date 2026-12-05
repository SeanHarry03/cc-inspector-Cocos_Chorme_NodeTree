# cc-inspector (Extended)

简体中文 · [English](README.en.md)

基于 Chrome 扩展 **cc-inspector v2.5.4** 进行的功能扩展与体验优化版（适用于 Cocos Creator v2 / v3 浏览器调试）。

## 🔀 分支导航

| 分支 | 说明 | 快捷入口 |
|---|---|---|
| `main` | 功能扩展与自动刷新优化主线 | 当前分支 |
| [`perf/auto-refresh-optimization`](https://github.com/SeanHarry03/cc-inspector-Cocos_Chorme_NodeTree/tree/perf/auto-refresh-optimization) | 自动刷新优化的开发分支 | [查看优化详情](#自动刷新性能优化) |

## 本地调试范围与 Cloudflare 校验

有用户反馈，启用原版插件后，部分网站的 Cloudflare（CF）校验无法通过，停用插件后恢复正常。旧配置使用 `<all_urls>`，会在与 Cocos 无关的网页和匹配的 iframe 中自动运行 `content.js`，再由它加载 `inject.js`。本次更新将自动注入限制在本机，避免调试脚本进入这些外部页面。尚未确认具体是哪一步影响了校验。

- **默认支持** `localhost` 和 `127.0.0.1` 上的 HTTP、HTTPS 页面，端口不限，例如 `http://localhost:7456/`。这两个地址上的非游戏页面也会匹配。
- **默认不再注入** 局域网 IP、线上域名和其他主机名对应的页面。保留了 `all_frames: true`，Chrome 会按每个 iframe 自己的网址独立判断。即使外层页面在本机，外部 iframe 也不会注入。
- **权限范围** 本次只改了内容脚本的自动注入条件。`host_permissions` 和 `web_accessible_resources` 保持原样，Chrome 仍可能显示广泛的网站访问权限。

### 如何修改调试地址

本仓库已包含以下修改。手动更新旧版时，打开 [`cc-inspector/manifest.json`](./cc-inspector/manifest.json)，找到 `content_scripts` 中加载 `content.js` 的条目，只替换该条目的 `matches` 数组。

```diff
 "matches": [
-   "<all_urls>"
+   "*://localhost/*",
+   "*://127.0.0.1/*"
 ],
```

如需调试局域网设备或测试站点，在数组末项后加逗号，再追加一条明确的规则，例如 `"http://192.168.1.20/*"` 或 `"https://preview.example.com/*"`。请换成自己的调试地址。新增规则会让扩展在对应页面和匹配的 iframe 中自动运行，建议只添加需要调试的主机。详见 [Chrome 网址匹配规则](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns)。

保存后打开 `chrome://extensions/`，点击 **cc-inspector (Extended)** 卡片上的 **重新加载**，再刷新已打开的游戏页和受影响的网站，重新打开 DevTools。若同时安装了旧版，请停用旧版，避免它继续注入。

## ✨ 扩展与优化内容

### 1. 节点树搜索后支持稳定选中
- **点击选中不再丢失**：修复搜索框失焦触发重筛导致点击错位、组件复用时选中态不同步，以及 300ms 自动刷新 `ResponseTreeInfo` 时误触发取消选中的问题。
- **输入响应优化**：输入筛选改为 120ms 防抖，搜索词未变化时不重复筛选，清空搜索立即生效；同时修复了 `cc-tree-item` 卸载时 `DoFilter` 事件监听泄漏的 Bug。
- **键盘快捷操作**：
  - `↑` / `↓`：仅在**实际匹配的节点**之间切换并直接选中（不再遍历根节点和祖先容器）。
  - `Enter`：直接选中当前或首个匹配的搜索结果。
  - `Esc`：快捷清空搜索并自动定位到目标节点。

### 2. 清空搜索（点击 `X`）不再炸开整棵节点树
- 进入搜索状态时自动记录搜索前的节点展开快照；搜索过程中的临时展开不会污染 `expandedKeys`（并对 `expandedKeys` 做去重处理）。
- 点击输入框右侧 `X`（或手动清空搜索词 / 按 `Esc`）退出搜索时，自动还原到搜索前的折叠状态，仅保留目标节点所需的祖先路径展开。

### 3. 清空搜索后自动定位并滚动到目标节点
- 退出搜索时自动定位目标节点：
  1. 优先定位搜索期间手动点击或键盘选中的节点；
  2. 若搜索后未手动点击，则自动定位并选中首个匹配的搜索结果；
  3. 若无匹配结果，则仅还原搜索前的展开状态。
- 自动展开该目标节点的祖先路径（不强行展开目标节点自身的子节点），保持选中高亮、闪烁提示（600ms），并平滑滚动至视野居中位置（`scrollIntoView({ behavior: "smooth", block: "center" })`）。

### 4. 搜索结果实时计数与快捷跳转
- 搜索时在搜索栏右侧实时显示命中数量徽章（如 `2/5` 或 `5`，无匹配时红色显示 `0`），随鼠标点击或键盘 `↑`/`↓`/`Enter` 动态更新当前序号；点击徽章本身可直接跳转到下一个匹配节点。

### 5. 控制台一键导出 `window.$n` / `tempN`
- **Inspector 顶栏快捷按钮**：选中节点后点击右侧 `>$n` 按钮，一键将节点挂载到 `window.$n`（始终指向最新导出对象）和 `window.tempN` 并打印到控制台，附带 `✓ $n` 成功反馈。
- **Hierarchy 右键菜单**：节点右键新增 `log to console ($n)`；同时组件面板原有的控制台输出按钮也同步升级写入 `window.$n`。

### 6. 独立可拖拽实时 Profiler 性能浮窗
- 点击 Inspector 顶栏 **`Profiler`** 按钮（或 Hierarchy 右键菜单 `profiler panel`）即可打开/关闭独立可拖拽性能浮窗（关闭即停轮询，零后台开销）。
- 实时展示 **FPS、Frame (ms)、Draw Calls、Instances、Triangles、Logic/Physics/Render (ms)、Texture (MB)、Buffer (MB)、Cached Assets** 等指标；兼容 **Cocos Creator 3.x / 2.x**，即使游戏内未开启 FPS 统计浮层也能自动回退读取底层 `device` / `renderer` 性能数据。

### 7. 右键菜单中英双语切换
- 覆盖节点树右键菜单（含 `break on` 子菜单与脚本定位项）、DrawCall 表头右键菜单及 Inspector 右键菜单全部词条。
- 默认开启 **中英双语（`English / 中文`）**，并在右键菜单底部提供 **`Language / 语言`** 子菜单，支持一键切换 **中英双语 / 纯中文 / 纯英文**，自动持久化到 `localStorage`。

### 8. 移除 DevTools 底部广告栏
- 移除 DevTools 面板底部的访客统计徽章、轮播广告文案、打赏/外链按钮及自动弹窗，将底部区域释放给节点树与属性面板。

## 自动刷新性能优化

| 优化项 | 实现 |
| --- | --- |
| 折叠子树懒挂载 | 只挂载已展开的分支，减少树节点组件和事件监听。延迟展开机制让搜索、画布拾取和清空搜索后的定位仍可到达目标节点。 |
| 精简节点名 DOM | 普通节点名用单个 `<span>` 渲染，只有搜索命中时才按字符渲染高亮。 |
| 按需检查节点位置 | 移除每个树节点上的 `IntersectionObserver`，滚动定位时才用 `getBoundingClientRect()` 检查位置。 |
| 缩减提示文本 | 将节点树消息中 `codeHint` 的回调源码描述截断到 160 个字符后加省略号，供右键菜单提示使用。 |
| 跳过重复刷新消息 | 比对节点树和属性数据的指纹，自动刷新时跳过未变化的数据。手动刷新、切换节点和修改属性仍强制更新。失效节点每 5 秒清理一次。 |
| 减少存储写入 | 只在 Hierarchy 或 Inspector 的自动刷新开关状态改变时写入 `chrome.storage.local`。 |
| 后台暂停与检测降频 | DevTools 面板隐藏时暂停定时轮询。扩展每 1500 ms 检测一次游戏，连接后改为每 5000 ms 一次。 |
| 可调刷新间隔 | 默认 800 ms。在节点树右键菜单选择 **Refresh interval / 刷新间隔**，可切换为 300、600、800、1500 或 3000 ms。选择会保存到 `localStorage`。 |

---

## 📦 安装使用（Chrome 加载已解压扩展）

1. 克隆或下载本仓库到本地。
2. 在 Chrome 地址栏打开 `chrome://extensions/`。
3. 建议先关闭原商店版 `cc-inspector`（避免 DevTools 中出现两个同名面板）。
4. 开启右上角 **开发者模式（Developer mode）**。
5. 点击 **加载已解压的扩展程序（Load unpacked）**，选择本仓库中的 `cc-inspector` 目录。
6. 打开或刷新 `localhost` 或 `127.0.0.1` 上的游戏预览页，重新打开 Chrome DevTools，切换到 `cc-inspector` 面板。使用其他地址时，请先按上文的“如何修改调试地址”添加对应规则。

---

## 📁 目录说明

- `cc-inspector/`：已完成扩展与清理（去除 `_metadata` 及商店签名字段）的可直接加载 Chrome 扩展目录。
- `patch.js`：自动化补丁脚本（含语法校验，可重复执行）。

---

## 许可证

本仓库的原创修改和文档采用 [Apache License 2.0](LICENSE)。上游 **cc-inspector** 和随扩展分发的第三方内容适用各自权利方的授权条款。

## 🙏 致谢

本项目基于 **cc-inspector** 进行二次扩展，感谢上游作者提供的调试工具。

- 原作者：@junlas
- 原仓库：[https://github.com/junlas/cc-inspector-chrome](https://github.com/junlas/cc-inspector-chrome)
- Chrome 应用商店：[cc-inspector](https://chromewebstore.google.com/detail/cc-inspector/hejbkamkfnkifppoaljcidepkhgaahcj)
