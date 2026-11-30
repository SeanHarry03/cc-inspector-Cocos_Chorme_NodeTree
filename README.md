# cc-inspector (Extended)

基于 Chrome 扩展 **cc-inspector v2.5.4** 进行的功能扩展与体验优化版（适用于 Cocos Creator v2 / v3 浏览器调试）。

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

### 8. 自动刷新模式深度性能优化
- **折叠子树懒挂载（`v-if`）**：节点树未展开的子树不再提前挂载 Vue 组件与事件监听，大场景下（如 2000 节点仅展开 30 个）挂载组件数减少 **95%+**，配合 `PendingExpand` 保持搜索、拾取与定位功能 100% 正常。
- **节点名 DOM 减负**：未命中搜索高亮的节点名由"逐字符拆分 `<span>`"改为单 `<span>` 渲染，DOM 节点数量减少 **85%~90%**。
- **移除 `IntersectionObserver` 泄漏**：彻底移除原版每节点 1 个且永不 `disconnect()` 的 `IntersectionObserver`，改为仅在需要滚动定位时按需用 `getBoundingClientRect()` 判断。
- **IPC 增量指纹跳过 + 载荷瘦身**：
  - `codeHint` 回调源码预览截断至 160 字符（消除每轮把完整 JS 函数源码塞进树 JSON 导致的数 MB 级序列化膨胀）。
  - `updateTreeInfo` / `getNodeInfo` 在自动刷新且数据未变化时直接跳过跨进程 IPC 传输与 Vue 重渲染（手动刷新、切换节点或修改属性仍即时强制刷新）；`cleanInvalidNodes` 节流为每 5 秒清理一次。
- **消除高频磁盘写入 & 后台空转 + 可调刷新间隔**：
  - 修复原版每 300ms 自动刷新就写一次 `chrome.storage.local` 的问题，改为仅在开关状态变更时写入；检测到游戏后 `RequestSupport` 心跳降频至 5000ms；DevTools 标签隐藏（`document.hidden`）时自动暂停轮询。
  - 默认刷新间隔优化为 **800ms**，并在右键菜单新增 **`refresh interval / 刷新间隔`** 子菜单（支持 `300ms / 600ms / 800ms / 1500ms / 3000ms` 实时切换并持久化）。

### 9. 移除 DevTools 底部广告栏
- 移除 DevTools 面板底部的访客统计徽章、轮播广告文案、打赏/外链按钮及自动弹窗，将底部区域释放给节点树与属性面板。

---

## 📦 安装使用（Chrome 加载已解压扩展）

1. 克隆或下载本仓库到本地。
2. 在 Chrome 地址栏打开 `chrome://extensions/`。
3. 建议先关闭原商店版 `cc-inspector`（避免 DevTools 中出现两个同名面板）。
4. 开启右上角 **开发者模式（Developer mode）**。
5. 点击 **加载已解压的扩展程序（Load unpacked）**，选择本仓库中的 `cc-inspector` 目录。
6. 重新打开 Chrome DevTools，切换到 `cc-inspector` 面板即可使用。

---

## 📁 目录说明

- `cc-inspector/`：已完成扩展与清理（去除 `_metadata` 及商店签名字段）的可直接加载 Chrome 扩展目录。
- `patch.js`：自动化补丁脚本（含语法校验，可重复执行）。

---

## 🙏 致谢

本项目基于原作者的 **cc-inspector** 进行二次扩展优化，感谢原作者的优秀工具与开源贡献：

- 原作者：@junlas
- 原仓库：[https://github.com/junlas/cc-inspector-chrome](https://github.com/junlas/cc-inspector-chrome)
- Chrome 应用商店：[cc-inspector](https://chromewebstore.google.com/detail/cc-inspector/hejbkamkfnkifppoaljcidepkhgaahcj)
