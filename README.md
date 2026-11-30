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

### 4. 移除 DevTools 底部广告栏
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
