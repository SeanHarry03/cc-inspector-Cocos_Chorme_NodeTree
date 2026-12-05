# cc-inspector (Extended)

[简体中文](README.md) · English

An extended version of the **cc-inspector v2.5.4** Chrome extension for debugging Cocos Creator 2.x and 3.x web previews. Inspect the live node tree and node properties, find nodes by name, and monitor rendering performance from Chrome DevTools.

## Branches

| Branch | What it contains |
| --- | --- |
| `main` | The extension features and auto-refresh optimizations described below. |
| [`perf/auto-refresh-optimization`](https://github.com/SeanHarry03/cc-inspector-Cocos_Chorme_NodeTree/tree/perf/auto-refresh-optimization) | Development branch for the [auto-refresh optimizations](#auto-refresh-performance). |

## Install in Chrome

1. Clone or download this repository.
2. Open `chrome://extensions/` and enable **Developer mode**.
3. If the original store version is installed, disable it to avoid duplicate DevTools panels.
4. Select **Load unpacked** and choose the repository's [`cc-inspector/`](cc-inspector/) directory.
5. Open or reload a Cocos preview on `localhost` or `127.0.0.1`, reopen Chrome DevTools, and select **cc-inspector**.

## Inspect nodes and performance

- Search the hierarchy to see the match count and your current position. Use **↑** or **↓** to move among matches, **Enter** to select, or click the match counter to jump to the next result.
- Clear the search with **Esc** or **X** to restore the tree's previous expansion state and scroll to the selected match. When nothing was selected, the panel uses the first match if one exists.
- Use **>$n** in the Inspector toolbar or **log to console ($n)** in a node's context menu to make the selected node available as `window.$n` and `window.tempN` in the preview's console.
- Open the draggable **Profiler** from the Inspector toolbar or the hierarchy context menu. It shows metrics such as FPS, frame time, draw calls, triangles, and texture and buffer memory. Closing the panel stops its polling.
- Use **Language / 语言** in a context menu to select bilingual labels, Chinese, or English. The extension remembers the setting.

## Auto-refresh performance

| Improvement | How it works |
| --- | --- |
| Lazy subtree mounting | Mounts only expanded branches, reducing the number of components and event listeners. Deferred expansion keeps search, canvas picking, and navigation after clearing a search working. |
| Simpler node labels | Renders each ordinary name in a single `<span>`. Character-level markup is used for search highlights. |
| On-demand position checks | Calls `getBoundingClientRect()` when scrolling to a node, replacing the per-node `IntersectionObserver`. |
| Shorter tooltip data | Caps the callback source in each `codeHint` description at 160 characters before appending an ellipsis. |
| Fewer refresh messages | Compares tree and property data before sending automatic updates. Manual refreshes, node changes, and property edits still force an update. Invalid nodes are cleaned up at most once every five seconds. |
| Fewer storage writes | Writes to `chrome.storage.local` when the Hierarchy or Inspector auto-refresh toggle changes. |
| Background polling and detection | Pauses timers while the DevTools panel is hidden. Game detection runs every 1500 ms until connected, then every 5000 ms. |
| Adjustable refresh interval | The default is 800 ms. Choose **Refresh interval / 刷新间隔** from the node context menu to select 300, 600, 800, 1500, or 3000 ms. The setting is saved in `localStorage`. |

## Preview addresses and site compatibility

The extension loads its content script automatically on HTTP and HTTPS pages served from `localhost` or `127.0.0.1`, on any port. Chrome evaluates the rule separately for each iframe. Reports of Cloudflare verification problems with the original extension prompted this narrower default. Chrome may still show broad site access permissions because the change limits automatic script loading.

To debug a preview on a different host, add its specific match pattern to the `content_scripts` entry for `content.js` in [`cc-inspector/manifest.json`](cc-inspector/manifest.json). Reload the extension from `chrome://extensions/`, refresh the preview, and reopen DevTools. [Chrome match patterns](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns)

## Repository layout

- [`cc-inspector/`](cc-inspector/) contains the packaged Chrome extension.
- [`patch.js`](patch.js) applies the extension's patches and checks JavaScript syntax.

## License

The original modifications and documentation in this repository are licensed under the [Apache License 2.0](LICENSE). Upstream **cc-inspector** and bundled third-party material are subject to their respective rights holders' terms.

## Credits

Thanks to the upstream cc-inspector authors. [Upstream repository](https://github.com/junlas/cc-inspector-chrome) · [Chrome Web Store listing](https://chromewebstore.google.com/detail/cc-inspector/hejbkamkfnkifppoaljcidepkhgaahcj)
