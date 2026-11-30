# cc-inspector (Extended) — `perf/auto-refresh-optimization` 分支

> 本分支基于 [`main`](https://github.com/SeanHarry03/cc-inspector-Cocos_Chorme_NodeTree/tree/main) 分支切出，**专门针对自动刷新模式下的卡顿问题做全链路性能优化**。基础扩展功能（搜索选中、清空定位、`$n` 控制台导出、Profiler 浮窗、双语右键菜单、去广告等）与 `main` 一致，请参考 [`main` 分支文档](https://github.com/SeanHarry03/cc-inspector-Cocos_Chorme_NodeTree/tree/main#readme)。

---

## 🚀 本分支与 `main` 分支的差异（8 项卡顿根因与性能优化）

| # | 原插件性能瓶颈 | 本分支优化方案 | 实际效果 |
|---|---|---|---|
| **1** | **折叠子树全量挂载（`v-show`）**：即使只展开 20 个节点，2000 节点场景仍会挂载 2000 个 `cc-tree-item` Vue 组件、注册 14,000 个事件监听并参与每轮 diff | 子节点容器改为**条件懒挂载（`v-if`）**，仅挂载已展开分支；新增 `PendingExpand` 机制保证搜索展开、画布拾取与清空自动定位 100% 正常 | 挂载组件数减少 **90%~95%+** |
| **2** | **节点名逐字符拆分 `<span>`**：1000 节点 × 12 字符 = 12,000 个 `<span>`，每轮刷新全量 diff 并调用 12,000 次 `getClass()` | 未处于搜索高亮态时直接渲染**单个 `<span>`**，仅搜索命中的节点才按字符高亮 | DOM 节点数减少 **85%~90%** |
| **3** | **每节点 1 个 `IntersectionObserver` 且永不销毁**：1000 节点 = 1000 个 Observer 持续触发布局计算并泄漏内存 | 彻底移除每节点 `IntersectionObserver`，改为仅在真正滚动定位时用 `getBoundingClientRect()` 按需检测 | 消除 100% Observer 开销与内存泄漏 |
| **4** | **`codeHint` 把整段 JS 源码塞进节点树 JSON**：原代码对每个节点的事件回调调用 `fn.toString()` 未截断，每轮序列化数 MB 源码跨进程传输 | 截断 `desc` 至 160 字符（仅用于右键菜单 tooltip） | IPC 传输体积降低 **50%~90%** |
| **5** | **画面静止时仍全量跨进程传输 + Vue 全量重建**：场景没变时每轮仍全量发 `ResponseTreeInfo` 与 `ResponseNodeInfo` | 在 `inject.js` / `inject_view.js` 对树与节点属性做**指纹比对**，自动刷新无变化时直接跳过发送（手动刷新、切节点、改属性时 `force=true` 立即生效）；`cleanInvalidNodes` 节流为每 5 秒清理一次 | 静止/低变更场景下 IPC 与渲染开销降至接近 **0%** |
| **6** | **每 300ms 疯狂写 `chrome.storage.local`**：`hierarchy` 和 `inspector` 的每次定时 tick 都调用 `Jt().save()`，每秒写磁盘 6.6 次 | 改为仅在自动刷新开关状态实际变化时才调用 `Jt().save()` | 消除 100% 无意义磁盘 I/O |
| **7** | **后台空转 & 300ms 心跳风暴**：DevTools 切到 Console/Elements 时仍在后台轮询；`devtools` 根组件每 300ms 持续发 `RequestSupport` | `document.hidden` 时自动暂停轮询；检测到游戏后 `RequestSupport` 心跳自动降频至 **5000ms** | 切换 DevTools 标签零后台消耗 |
| **8** | **固定 300ms 刷新不可调**：大场景下高频率轮询容易导致请求堆积 | 默认间隔优化为 **800ms**，并在节点右键菜单新增 **`refresh interval / 刷新间隔 >`**（支持 `300ms / 600ms / 800ms / 1500ms / 3000ms` 实时切换并持久化到 `localStorage`） | 兼顾流畅度与按需高频调试 |

---

## 📦 切换与使用

```bash
git checkout perf/auto-refresh-optimization
```

在 Chrome 打开 `chrome://extensions/`，点击 **`cc-inspector (Extended)`** 卡片右下角的 **刷新** 按钮，重新打开 DevTools 即可生效。如需切换刷新频率，在节点树右键选择 **`refresh interval / 刷新间隔`**。

---

## 🙏 致谢

本项目基于原作者的 **cc-inspector** 进行二次扩展与性能优化：

- 原作者：@junlas
- 原仓库：[https://github.com/junlas/cc-inspector-chrome](https://github.com/junlas/cc-inspector-chrome)
- Chrome 应用商店：[cc-inspector](https://chromewebstore.google.com/detail/cc-inspector/hejbkamkfnkifppoaljcidepkhgaahcj)
