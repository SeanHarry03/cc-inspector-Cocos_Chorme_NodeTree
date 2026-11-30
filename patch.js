const fs = require('fs');
const path = require('path');
const vm = require('vm');

const EXT_DIR = path.join(__dirname, 'cc-inspector');

function replaceExact(src, target, replacement, label) {
  const first = src.indexOf(target);
  if (first === -1) {
    throw new Error(`Target not found for [${label}]`);
  }
  const second = src.indexOf(target, first + target.length);
  if (second !== -1) {
    throw new Error(`Target matched multiple times for [${label}]`);
  }
  return src.slice(0, first) + replacement + src.slice(first + target.length);
}

function patchTreeBundle(filePath) {
  let src = fs.readFileSync(filePath, 'utf8');
  const fileName = path.basename(filePath);

  // 1. Extract bundle-specific minified identifiers
  const enumRe = /([$\w]+)=\{Emitter:"emitter",NodeClick:"node-click"[^}]+\},([$\w]+)=\{SelectReset:"select-reset",UpdateSelect:"update-select"[^}]+\};class ([$\w]+)\{constructor\(e\)\{this\.id="",this\.hint=\[\],this\.id=e\}\}/;
  const mEnum = src.match(enumRe);
  if (!mEnum) throw new Error(`[${fileName}] Could not locate tree enums`);
  const NR = mEnum[1];
  const FR = mEnum[2];
  const LR = mEnum[3];

  const itemIdx = src.indexOf('name:"cc-tree-item"');
  if (itemIdx === -1) throw new Error(`[${fileName}] Could not locate cc-tree-item`);
  const mVue = src.slice(itemIdx - 80, itemIdx).match(/Object\(([$\w]+)\.defineComponent\)/);
  const mGen = src.slice(itemIdx, itemIdx + 400).match(/Object\(([$\w]+)\.generate\)\(\)/);
  const mColor = src.slice(itemIdx, itemIdx + 1500).match(/=([$\w]+)\(\)\([$\w]+\)\.lighten\(\.2\)\.hex\(\)/);
  const treeIdx = src.indexOf('name:"cc-tree"');
  if (treeIdx === -1) throw new Error(`[${fileName}] Could not locate cc-tree`);
  const mTiny = src.slice(treeIdx, treeIdx + 5500).match(/new ([$\w]+)\.TinyEmitter/);

  if (!mVue || !mGen || !mColor || !mTiny) {
    throw new Error(`[${fileName}] Missing identifiers: vue=${!!mVue} gen=${!!mGen} color=${!!mColor} tiny=${!!mTiny}`);
  }
  const VUE = mVue[1];
  const GEN = mGen[1];
  const COLOR = mColor[1];
  const TINY = mTiny[1];

  // 2. Patch NR / FR enums to add IsFiltering, FilterMap, PendingExpand, RestoreFold (idempotent)
  if (!src.includes('PendingExpand:"pending-expand"')) {
    const oldEnum = mEnum[0];
    let newEnum = oldEnum;
    if (!newEnum.includes('IsFiltering:"is-filtering"')) {
      newEnum = newEnum.replace('ClickSubfix:"click-subfix"}', 'ClickSubfix:"click-subfix",IsFiltering:"is-filtering",FilterMap:"filter-map",PendingExpand:"pending-expand"}');
    } else {
      newEnum = newEnum.replace('FilterMap:"filter-map"}', 'FilterMap:"filter-map",PendingExpand:"pending-expand"}');
    }
    if (!newEnum.includes('RestoreFold:"restore-fold"')) {
      newEnum = newEnum.replace('ResetFilter:"reset-filter"}', 'ResetFilter:"reset-filter",RestoreFold:"restore-fold"}');
    }
    if (newEnum === oldEnum) throw new Error(`[${fileName}] Failed to update enums`);
    src = replaceExact(src, oldEnum, newEnum, `${fileName}:enums`);
  }

  // 3. Locate and replace cc-tree-item setup(...)
  // Perf: removes per-item IntersectionObserver leak (uses on-demand getBoundingClientRect in R()),
  // supports lazy v-if children via PendingExpand + FilterMap, silent unfold during search.
  const itemSetupStart = src.indexOf('setup(e,{emit:t}){', src.indexOf('name:"cc-tree-item"'));
  const itemSetupEndMarker = 'n.join(";")}}}});';
  const itemSetupEnd = src.indexOf(itemSetupEndMarker, itemSetupStart);
  if (itemSetupStart === -1 || itemSetupEnd === -1 || itemSetupEnd - itemSetupStart > 10000) {
    throw new Error(`[${fileName}] Could not locate cc-tree-item setup bounds`);
  }
  const oldItemSetup = src.slice(itemSetupStart, itemSetupEnd + itemSetupEndMarker.length);

  const newItemSetup = `setup(e,{emit:t}){var n;const r=null===(n=e.value)||void 0===n?void 0:n.id;e.value.id=void 0===r?Object(${GEN}.generate)():r;` +
    `const o=Object(${VUE}.inject)(${NR}.Emitter),i=Object(${VUE}.inject)(${NR}.ClickSubfix,(e,t)=>{}),a=Object(${VUE}.inject)(${NR}.NodeClick,(e,t)=>{}),` +
    `s=Object(${VUE}.inject)(${NR}.ShowIcon,()=>!1),c=Object(${VUE}.inject)(${NR}.ShowHead,()=>!1),l=Object(${VUE}.inject)(${NR}.NodeUnclick,e=>{}),` +
    `u=Object(${VUE}.inject)(${NR}.NodeEnter,e=>{}),f=Object(${VUE}.inject)(${NR}.NodeMenu,(e,t)=>{}),d=Object(${VUE}.inject)(${NR}.HeadMenu,(e,t)=>{}),` +
    `p=Object(${VUE}.inject)(${NR}.NodeLeave,e=>{}),h=Object(${VUE}.inject)(${NR}.CurrentSelect,()=>null),v=Object(${VUE}.inject)(${NR}.NodeCollapse,e=>{}),` +
    `g=Object(${VUE}.inject)(${NR}.NodeExpand,e=>{}),_isFlt=Object(${VUE}.inject)(${NR}.IsFiltering,()=>!1),_getFlt=Object(${VUE}.inject)(${NR}.FilterMap,()=>null),_pExp=Object(${VUE}.inject)(${NR}.PendingExpand,null);` +
    `let m=Object(${VUE}.inject)(${NR}.DefaultExpandAll,!0);const y=Object(${VUE}.inject)(${NR}.CheckExpand,e=>m);y(e.value.id)&&(m=!0);` +
    `const w=Object(${VUE}.ref)(!m),W=Object(${VUE}.ref)(),K=Object(${VUE}.ref)(!1),q=Object(${VUE}.ref)(!0),X=Object(${VUE}.ref)([]);` +
    `const C=Object(${VUE}.ref)(e.color),E=Object(${VUE}.toRaw)(e.color),O=${COLOR}()(E).lighten(.2).hex(),k=${COLOR}()(E).lighten(.4).hex(),x="#ccc",A=${COLOR}()(x).darken(0).hex();` +
    `let S=!1,_=!1;function U(){C.value=_?k:S?O:e.color}` +
    `const P=h();P&&P.id===e.value.id&&(_=!0,U());` +
    `if(_isFlt()){const _fm=_getFlt();if(_fm){const _h=_fm[Object(${VUE}.toRaw)(e.value.id||"")];_h?(q.value=!0,X.value=_h,w.value=!1):(q.value=!1,X.value=[])}}` +
    `const _pe0=_pExp&&_pExp.get();if(_pe0&&_pe0.path.includes(e.value.id)){const _isT0=e.value.id===_pe0.path[_pe0.path.length-1];(!_isT0||!1!==_pe0.opts.expandSelf)&&!0===w.value&&(w.value=!1,g(Object(${VUE}.toRaw)(e.value)))}` +
    `Object(${VUE}.watch)(()=>e.value,val=>{if(!val)return;void 0===val.id&&(val.id=Object(${GEN}.generate)());const _cur=h(),_sel=!!(_cur&&val.id&&_cur.id===val.id);_!==_sel&&(_=_sel,U());` +
    `if(_isFlt()){const _fm=_getFlt();if(_fm){const _h=_fm[Object(${VUE}.toRaw)(val.id||"")];_h?(q.value=!0,X.value=_h,w.value=!1):(q.value=!1,X.value=[])}}else val.id&&H(!y(val.id))});` +
    `function M(t=!1,n=null,_force=!1){let r=!!e.alwayResponseClick||!!_force||!_;r&&(o.emit(${FR}.SelectReset,!0),_=!0,U(),a(Object(${VUE}.toRaw)(e.value),n),t&&R())}` +
    `function R(_force=!1){Object(${VUE}.nextTick)(()=>{requestAnimationFrame(()=>{const el=W.value;if(!el)return;if(!_force){const rt=F();if(rt&&el.getBoundingClientRect&&rt.getBoundingClientRect){const er=el.getBoundingClientRect(),rr=rt.getBoundingClientRect();if(er.top>=rr.top&&er.bottom<=rr.bottom)return}}el.scrollIntoView({behavior:"smooth",block:"center"})})})}` +
    `function T(_silent=!1){_&&!_silent&&l(Object(${VUE}.toRaw)(e.value)),_=!1,U()}` +
    `function I(t){t===e.value.id?M(!0):T(!!t)}` +
    `function B(t){const n=t[Object(${VUE}.toRaw)(e.value.id||"")];n?(q.value=!0,X.value=n,w.value=!1):(q.value=!1,X.value=[])}` +
    `function D(t,n={}){const r=Object(${VUE}.toRaw)(e.value.id||"");if(t.includes(r)){const _isT=r===t[t.length-1];(!_isT||!1!==n.expandSelf)&&!0===w.value&&H(!1),_isT&&(_pExp&&_pExp.clear(),n.select&&M(!1,null,!0),n.scroll&&R(!!n.forceScroll),n.highlight&&(K.value=!0,setTimeout(()=>{K.value=!1},600)))}}` +
    `function N(){q.value=!0,X.value=[]}` +
    `function _rf(_saved){const _id=Object(${VUE}.toRaw)(e.value.id||"");w.value=!(_saved&&_saved.has(_id))}` +
    `const F=Object(${VUE}.inject)(${NR}.RootElement,()=>null);` +
    `Object(${VUE}.onMounted)(()=>{` +
    `o.on(${FR}.HoverReset,G),o.on(${FR}.SelectReset,T),o.on(${FR}.UpdateSelect,I),o.on(${FR}.HandExpand,D),o.on(${FR}.DoFilter,B),o.on(${FR}.ResetFilter,N),o.on(${FR}.RestoreFold,_rf);` +
    `const _pe=_pExp&&_pExp.get();if(_pe&&e.value.id===_pe.path[_pe.path.length-1]){const _o=_pe.opts||{};_pExp.clear(),_o.select&&M(!1,null,!0),_o.scroll&&R(!!_o.forceScroll),_o.highlight&&(K.value=!0,setTimeout(()=>{K.value=!1},600))}}),` +
    `Object(${VUE}.onUnmounted)(()=>{o.off(${FR}.HoverReset,G),o.off(${FR}.SelectReset,T),o.off(${FR}.UpdateSelect,I),o.off(${FR}.HandExpand,D),o.off(${FR}.DoFilter,B),o.off(${FR}.ResetFilter,N),o.off(${FR}.RestoreFold,_rf)});` +
    `const V=Object(${VUE}.ref)([]);function H(t){if(w.value===t)return;w.value=t;const n=Object(${VUE}.toRaw)(e.value);w.value?v(n):g(n)}` +
    `function Q(){S=!0,U(),u(Object(${VUE}.toRaw)(e.value))}function G(){S=!1,U(),p(Object(${VUE}.toRaw)(e.value))}` +
    `return{getClass(e,t){const n=Object(${VUE}.toRaw)(X.value),r=[];return n.length&&void 0!==n.find(e=>e===t)&&r.push("text-hint"),r.join(" ")},` +
    `highlightCharIndex:X,show:q,isFlash:K,rootEl:W,childrenElements:V,fold:w,backgroundColor:C,selected:_,doFold:function(e){e!==w.value&&H(e)},doSelect:M,` +
    `doHover(){o.emit(${FR}.HoverReset),Q(),R()},mouseEnter:Q,mouseLeave:G,ShowHead:c,ShowIcon:s,onFold(){H(!w.value)},` +
    `headMenu(t){const n=Object(${VUE}.toRaw)(e.value);n.head&&(t.stopPropagation(),t.preventDefault(),t.stopImmediatePropagation(),d(t,n))},` +
    `mouseMenu(t){f(t,Object(${VUE}.toRaw)(e.value))},onClick(e){M(!1,e,!0)},getIconClass:()=>s()?e.value.icon||e.value.iconDefault:"",getSubfixIconClass:()=>e.value.subfixIcon||"",` +
    `getSubfixStyle(){const t=[];return _&&t.push("color:black !important"),t.push(\`max-width:\${e.value.subfixMaxWidth||200}px !important\`),t.join(";")},` +
    `getPrefixStyle(){const e=[];return _&&e.push("color:black !important"),e.join(";")},onClickSubfix(t){i(t,Object(${VUE}.toRaw)(e.value))},` +
    `getIconStyle(){const t=[];let n=Object(${VUE}.toRaw)(e.value.active);return void 0===n&&(n=!0),n||t.push("opacity:0.4"),e.value.color&&t.push(\`color:\${e.value.color} !important\`),t.join(";")},` +
    `getSubfixIconStyle(){const t=[];let n=Object(${VUE}.toRaw)(e.value.active);return void 0===n&&(n=!0),n||t.push("opacity:0.4"),e.value.color,t.join(";")},` +
    `getArrowClass:()=>w.value?"ccpfont icon_arrow_right":"ccpfont icon_arrow_down",` +
    `getArrowStyle(){var t;const n=["visibility: "+((null===(t=e.value.children)||void 0===t?void 0:t.length)||e.value.childrenCount?"visible":"hidden")];let r=Object(${VUE}.toRaw)(e.value.active);return void 0===r&&(r=!0),r||n.push("opacity:0.4"),e.value.color&&n.push(\`color:\${e.value.color} !important\`),n.join(";")},` +
    `getNameStyle(){let t=Object(${VUE}.toRaw)(e.value.active);void 0===t&&(t=!0);const n=[];return n.push(\`color:\${t?x:A}\`),t||n.push("opacity:0.4"),e.value.color&&n.push(\`color:\${e.value.color} !important\`),n.join(";")}}}});`;

  src = replaceExact(src, oldItemSetup, newItemSetup, `${fileName}:cc-tree-item.setup`);

  // 3b. Optimize cc-tree-item render:
  // (a) Single <span> for node name when highlightCharIndex is empty (cuts DOM nodes by ~10x!)
  // (b) Lazy v-if mount for children (collapsed subtrees aren't mounted at all — cuts component count by 90%+!)
  const oldNameRender = `Object(${VUE}.createElementVNode)("div",{class:"name",style:Object(${VUE}.normalizeStyle)(e.getNameStyle())},[(Object(${VUE}.openBlock)(!0),Object(${VUE}.createElementBlock)(${VUE}.Fragment,null,Object(${VUE}.renderList)(e.value.text,(t,n)=>(Object(${VUE}.openBlock)(),Object(${VUE}.createElementBlock)("span",{key:n,class:Object(${VUE}.normalizeClass)(e.getClass(t,Number(n)))},Object(${VUE}.toDisplayString)(t),3))),128))],4)`;
  const newNameRender = `Object(${VUE}.createElementVNode)("div",{class:"name",style:Object(${VUE}.normalizeStyle)(e.getNameStyle())},[e.highlightCharIndex&&e.highlightCharIndex.length?(Object(${VUE}.openBlock)(),Object(${VUE}.createElementBlock)(${VUE}.Fragment,{key:1},Object(${VUE}.renderList)(e.value.text,(t,n)=>(Object(${VUE}.openBlock)(),Object(${VUE}.createElementBlock)("span",{key:n,class:Object(${VUE}.normalizeClass)(e.getClass(t,Number(n)))},Object(${VUE}.toDisplayString)(t),3))),128)):(Object(${VUE}.openBlock)(),Object(${VUE}.createElementBlock)("span",{key:0},Object(${VUE}.toDisplayString)(e.value.text),1))],4)`;
  if (src.includes(oldNameRender)) {
    src = replaceExact(src, oldNameRender, newNameRender, `${fileName}:cc-tree-item.fastNameRender`);
  }

  const mCompVar = src.slice(src.indexOf('name:"cc-tree-item"'), src.indexOf('name:"cc-tree"')).match(new RegExp(`const ([$\\w]+)=Object\\(${VUE}\\.resolveComponent\\)\\("cc-tree-item"\\)`));
  const COMP = mCompVar ? mCompVar[1] : 'a';
  const oldChildrenShow = `Object(${VUE}.withDirectives)(Object(${VUE}.createElementVNode)("div",null,[(Object(${VUE}.openBlock)(!0),Object(${VUE}.createElementBlock)(${VUE}.Fragment,null,Object(${VUE}.renderList)(e.value.children,(t,n)=>(Object(${VUE}.openBlock)(),Object(${VUE}.createBlock)(${COMP},{ref_for:!0,ref:"childrenElements",color:e.color,"alway-response-click":e.alwayResponseClick,key:n,value:t,indent:e.indent+1},null,8,["color","alway-response-click","value","indent"]))),128))],512),[[${VUE}.vShow,!e.fold&&e.value.children]])`;
  const newChildrenLazy = `!e.fold&&e.value.children&&e.value.children.length?(Object(${VUE}.openBlock)(),Object(${VUE}.createElementBlock)("div",{key:0},[(Object(${VUE}.openBlock)(!0),Object(${VUE}.createElementBlock)(${VUE}.Fragment,null,Object(${VUE}.renderList)(e.value.children,(t,n)=>(Object(${VUE}.openBlock)(),Object(${VUE}.createBlock)(${COMP},{ref_for:!0,ref:"childrenElements",color:e.color,"alway-response-click":e.alwayResponseClick,key:n,value:t,indent:e.indent+1},null,8,["color","alway-response-click","value","indent"]))),128))])):Object(${VUE}.createCommentVNode)("",!0)`;
  if (src.includes(oldChildrenShow)) {
    src = replaceExact(src, oldChildrenShow, newChildrenLazy, `${fileName}:cc-tree-item.lazyChildren`);
  }

  // 4. Locate and replace cc-tree setup(...) — includes search match counter + PendingExpand for lazy children
  const treeSetupStart = src.indexOf('setup(e,{emit:t}){', src.indexOf('name:"cc-tree"'));
  const treeFocusIdx = src.indexOf('doSearchFocus(){', treeSetupStart);
  const treeSetupEndMarker = '}}});';
  const treeSetupEnd = src.indexOf(treeSetupEndMarker, treeFocusIdx);
  if (treeSetupStart === -1 || treeFocusIdx === -1 || treeSetupEnd === -1 || treeSetupEnd - treeSetupStart > 12000) {
    throw new Error(`[${fileName}] Could not locate cc-tree setup bounds`);
  }
  const oldTreeSetup = src.slice(treeSetupStart, treeSetupEnd + treeSetupEndMarker.length);

  const newTreeSetup = `setup(e,{emit:t}){` +
    `Object(${VUE}.provide)(${NR}.DefaultExpandAll,Object(${VUE}.toRaw)(e.defaultExpandAll)),` +
    `Object(${VUE}.provide)(${NR}.CheckExpand,t=>Object(${VUE}.toRaw)(e.expandKeys).includes(t));` +
    `let _isFlt=!1,_preExp=null,_fltMap=null,_hits=[],_selId=null,_lastQ="",_timer=null,_pendExp=null;` +
    `const _sc=Object(${VUE}.ref)(!1),_mt=Object(${VUE}.ref)(0),_mi=Object(${VUE}.ref)(0);` +
    `function _syncIdx(){if(!_isFlt||!_hits.length){_mi.value=0;return}const _aid=_selId||(r&&r.key)||(n&&n.id)||"",_pos=_aid?_hits.indexOf(_aid):-1;_mi.value=_pos>=0?_pos+1:0}` +
    `Object(${VUE}.provide)(${NR}.IsFiltering,()=>_isFlt),Object(${VUE}.provide)(${NR}.FilterMap,()=>_fltMap),Object(${VUE}.provide)(${NR}.PendingExpand,{get:()=>_pendExp,clear:()=>{_pendExp=null}}),` +
    `Object(${VUE}.watch)(()=>e.value,()=>{Object(${VUE}.nextTick)(()=>{h.value&&_run(h.value,!0)})});` +
    `let n=null,r=null;` +
    `function _collectExp(){const _s=new Set,_ek=Object(${VUE}.toRaw)(e.expandKeys);if(Array.isArray(_ek))for(let _i=0;_i<_ek.length;_i++)_ek[_i]&&_s.add(_ek[_i]);` +
    `(function _wk(_ls){if(!_ls)return;for(let _i=0;_i<_ls.length;_i++){const _c=_ls[_i];if(!_c)continue;const _v=Object(${VUE}.toRaw)(_c.value);_v&&_v.id&&!_c.fold&&_s.add(_v.id),_c.childrenElements&&_c.childrenElements.length&&_wk(_c.childrenElements)}})(d.value);return _s}` +
    `function _findPath(_tid){const _p=[];return function _wk(_ns,_acc){for(let _i=0;_i<_ns.length;_i++){const _nd=_ns[_i];if(_acc.push(_nd.id),_nd.id===_tid)return!0;if(_nd.children&&_wk(_nd.children,_acc))return!0;_acc.pop()}return!1}(Object(${VUE}.toRaw)(e.value),_p),_p}` +
    `function o(e){switch(e.preventDefault(),e.stopPropagation(),e.key){case"ArrowUp":{const e=u(!1,c());e&&e.comp.doSelect(!0)}break;case"ArrowDown":{const e=u(!0,c());e&&e.comp.doSelect(!0)}break;case"ArrowLeft":{const e=i();e&&e.doFold(!0)}break;case"ArrowRight":{const e=i();e&&e.doFold(!1)}}}` +
    `function i(){const e=s();if(!e.length)return null;if(null===n)return null;const t=e.find(e=>e.key===n.id);return t?t.comp:null}` +
    `function a(e,t=[]){if(!e.fold&&e.childrenElements)for(let n=0;n<e.childrenElements.length;n++){const r=e.childrenElements[n];if(r&&r.show){const e=Object(${VUE}.toRaw)(r.value);t.push({key:e.id,text:e.text,comp:r}),a(r,t)}}}` +
    `function s(){const e=[];for(let t=0;t<d.value.length;t++){const n=d.value[t];if(n&&n.show){const t=Object(${VUE}.toRaw)(n.value);e.push({key:t.id,text:t.text,comp:n}),a(n,e)}}return e}` +
    `function _navList(){const _all=s();if(_isFlt&&_hits.length){const _ms=new Set(_hits),_f=_all.filter(x=>_ms.has(x.key));if(_f.length)return _f}return _all}` +
    `function c(){return n&&n.id?n.id:""}function l(){return r&&r.key?r.key:""}` +
    `function u(e,t,_ls=null){const n=_ls||s();if(!n.length)return null;if(!t)return e?n[0]:n[n.length-1];const r=n.findIndex(e=>e.key===t);if(-1===r)return e?n[0]:n[n.length-1];return e?n[r+1]||n[0]:n[r-1]||n[n.length-1]}` +
    `function _onEsc(ev){"Escape"===ev.key&&h.value&&(ev.preventDefault(),ev.stopPropagation(),h.value="",_timer&&(clearTimeout(_timer),_timer=null),_run(""))}` +
    `Object(${VUE}.onMounted)(()=>{const el=f.value;el&&el.addEventListener("keydown",o);const _inp=w.value&&w.value.elInput;_inp&&_inp.addEventListener("keydown",_onEsc)}),` +
    `Object(${VUE}.onUnmounted)(()=>{_timer&&(clearTimeout(_timer),_timer=null);const el=f.value;el&&el.removeEventListener("keydown",o);const _inp=w.value&&w.value.elInput;_inp&&_inp.removeEventListener("keydown",_onEsc)});` +
    `const f=Object(${VUE}.ref)(),d=Object(${VUE}.ref)([]),p=new ${TINY}.TinyEmitter;` +
    `Object(${VUE}.provide)(${NR}.ShowIcon,()=>e.showIcon),Object(${VUE}.provide)(${NR}.ShowHead,()=>e.showHead),Object(${VUE}.provide)(${NR}.Emitter,p),` +
    `Object(${VUE}.provide)(${NR}.RootElement,()=>Object(${VUE}.toRaw)(f.value)),` +
    `Object(${VUE}.provide)(${NR}.NodeUnclick,e=>{t("node-unclick",e)}),` +
    `Object(${VUE}.provide)(${NR}.NodeClick,(e,ev)=>{n=e,_isFlt&&e&&e.id&&(_selId=e.id,_syncIdx()),t("node-click",e,ev)}),` +
    `Object(${VUE}.provide)(${NR}.ClickSubfix,(e,n)=>{t("click-subfix",e,n)}),` +
    `Object(${VUE}.provide)(${NR}.NodeEnter,e=>{t("node-enter",e)}),Object(${VUE}.provide)(${NR}.NodeLeave,e=>{t("node-leave",e)}),` +
    `Object(${VUE}.provide)(${NR}.NodeExpand,e=>{_isFlt||t("node-expand",e)}),Object(${VUE}.provide)(${NR}.NodeCollapse,e=>{_isFlt||t("node-collapse",e)}),` +
    `Object(${VUE}.provide)(${NR}.NodeMenu,(e,n)=>{t("node-menu",e,n)}),Object(${VUE}.provide)(${NR}.HeadMenu,(e,n)=>{t("head-menu",e,n)}),` +
    `Object(${VUE}.provide)(${NR}.CurrentSelect,()=>n);` +
    `const h=Object(${VUE}.ref)(""),g=Object(${VUE}.ref)(!1),y=Object(${VUE}.ref)(!1),w=Object(${VUE}.ref)(null),C=Object(${VUE}.ref)(!1);` +
    `function _run(_raw,_fromRef=!1){const o=e.searchKeyProcessFunction(_raw);if(!o){_lastQ="",_sc.value=!1,_mt.value=0,_mi.value=0;if(_isFlt){const _tid=_selId||(n&&n.id&&_hits.includes(n.id)?n.id:_hits.length?_hits[0]:null),_saved=_preExp||new Set;` +
    `_isFlt=!1,_fltMap=null,_hits=[],_selId=null,_preExp=null,r=null;` +
    `const _p=_tid?_findPath(_tid):[],_rSet=new Set(_saved);` +
    `for(let _pi=0;_pi<_p.length-1;_pi++)_rSet.add(_p[_pi]),t("node-expand",{id:_p[_pi]});` +
    `p.emit(${FR}.ResetFilter),p.emit(${FR}.RestoreFold,_rSet);` +
    `if(_p.length){const _opts={select:!0,scroll:!0,highlight:!0,forceScroll:!0,expandSelf:!1};_pendExp={path:_p,opts:_opts},p.emit(${FR}.HandExpand,_p,_opts)}}else _fromRef||p.emit(${FR}.ResetFilter);return void(_fromRef||t("do-search",""))}` +
    `_isFlt||(_isFlt=!0,_preExp=_collectExp(),_selId=null);const i=Object(${VUE}.toRaw)(e.value);` +
    `function _m(txt,pat){if(!pat||!txt||txt.length<pat.length)return[];let ni=0,ri=[];for(let oi=0;oi<txt.length;oi++){let ic=txt[oi].toString(),ac=pat[ni].toString();if(g.value||(ic=ic.toLowerCase(),ac=ac.toLowerCase()),ic===ac&&(ni++,ri.push(oi),ni===pat.length))return ri}return[]}` +
    `let ci=0,ls=o.split("/");function _cur(){return y.value?ls[ci]:o}` +
    `const _mp={},_ht=[];(function _wk(_ns,_om,_st){for(let oi=0;oi<_ns.length;oi++){const{text:ii,id:si,children:pi}=_ns[oi],hi=new ${LR}(si);_st.push(hi);const vi=_m(ii,_cur());` +
    `if(vi.length){hi.hint=vi;let _ok=y.value?ci===ls.length-1:!0;_ok&&(_st.map(x=>{_om[x.id]||(_om[x.id]=[]),_om[x.id]=_om[x.id].concat(x.hint)}),_om[si]=vi,_ht.push(si)),ci++}` +
    `pi&&pi.length&&_wk(pi,_om,_st),vi.length&&ci--,_st.pop()}})(i,_mp,[]);` +
    `_fltMap=_mp,_hits=_ht,_lastQ=_raw,_sc.value=!0,_mt.value=_ht.length,p.emit(${FR}.DoFilter,_mp),r&&!_hits.includes(r.key)&&(r=null),_syncIdx(),_fromRef||t("do-search",Object(${VUE}.toRaw)(h.value))}` +
    `function v(_raw){_timer&&(clearTimeout(_timer),_timer=null),e.searchKeyProcessFunction(_raw)?_timer=setTimeout(()=>{_timer=null,_run(_raw)},120):_run(_raw)}` +
    `function E(){d.value.forEach(e=>{e.show&&e.doFold(C.value)})}` +
    `return{isSearching:_sc,matchTotal:_mt,matchIndex:_mi,expandAll:C,searchInput:w,onRootExpandAll(){C.value=!C.value,E()},onRootCollapseAll(){C.value=!C.value,E()},` +
    `onChangeMatchCase(){g.value=!g.value,_run(h.value)},onChangePathSplit(){y.value=!y.value,_run(h.value)},` +
    `matchCase:g,pathSplit:y,searchValue:h,treeElement:f,childrenElements:d,` +
    `handExpand(t,n={}){const _p=_findPath(t);_p.length&&(_pendExp={path:_p,opts:n},p.emit(${FR}.HandExpand,_p,n))},` +
    `handChoose(e){p.emit(${FR}.UpdateSelect,e)},` +
    `handSelect(e=0){if(e>=d.value.length)return;const t=d.value[e];t.doSelect&&t.doSelect()},` +
    `onKeyUp(){_timer&&(clearTimeout(_timer),_timer=null,_run(Object(${VUE}.toRaw)(h.value)));const _ls=_navList(),e=u(!1,l()||c(),_ls);e&&(r=e,e.comp.doSelect(!0,null,!0),_syncIdx())},` +
    `onKeyDown(){_timer&&(clearTimeout(_timer),_timer=null,_run(Object(${VUE}.toRaw)(h.value)));const _ls=_navList(),e=u(!0,l()||c(),_ls);e&&(r=e,e.comp.doSelect(!0,null,!0),_syncIdx())},` +
    `onKeyEnter(){_timer&&(clearTimeout(_timer),_timer=null,_run(Object(${VUE}.toRaw)(h.value)));if(r)r.comp.doSelect(!0,null,!0);else{const _ls=_navList();_ls.length&&(r=_ls[0],_ls[0].comp.doSelect(!0,null,!0))}_syncIdx()},` +
    `onInput(){const t=Object(${VUE}.toRaw)(h.value);v(t)},` +
    `onInputChange(){const t=Object(${VUE}.toRaw)(h.value);if(t===_lastQ)return;_timer&&(clearTimeout(_timer),_timer=null),_run(t)},` +
    `doSearchFocus(){if(w.value){let e=-1,t=-1;const n=Object(${VUE}.toRaw)(h.value),r=n.split(":");2===r.length&&(e=r[0].length+1,t=n.length),w.value.doFocus(e,t)}}}}});`;

  src = replaceExact(src, oldTreeSetup, newTreeSetup, `${fileName}:cc-tree.setup`);

  // 4b. Add search match count badge into cc-tree render slot (idempotent)
  const slotAnchor = `placeholder:"search"},{default:Object(${VUE}.withCtx)(()=>[Object(${VUE}.createElementVNode)("i",{class:Object(${VUE}.normalizeClass)(["ccpfont icon_font_size case"`;
  if (src.includes(slotAnchor)) {
    const badgeNode = `e.isSearching?(Object(${VUE}.openBlock)(),Object(${VUE}.createElementBlock)("span",{key:9,title:e.matchTotal?\`\u5339\u914d \${e.matchTotal} \u4e2a\u8282\u70b9\uff08\u70b9\u51fb\u8df3\u5230\u4e0b\u4e00\u4e2a\uff09\`:"\u65e0\u5339\u914d\u8282\u70b9",onClick:t[9]||(t[9]=(...a)=>e.onKeyDown&&e.onKeyDown(...a)),style:Object(${VUE}.normalizeStyle)({fontSize:"11px",padding:"0 5px",marginLeft:"2px",height:"19px",lineHeight:"19px",borderRadius:"3px",whiteSpace:"nowrap",userSelect:"none",cursor:e.matchTotal?"pointer":"default",backgroundColor:e.matchTotal?"#2a5e88":"#5a2a2a",color:e.matchTotal?"#fff":"#ffb3b3"})},Object(${VUE}.toDisplayString)(e.matchTotal?(e.matchIndex?\`\${e.matchIndex}/\${e.matchTotal}\`:\`\${e.matchTotal}\`):"0"),13,["title"])):Object(${VUE}.createCommentVNode)("",!0),`;
    const slotReplacement = `placeholder:"search"},{default:Object(${VUE}.withCtx)(()=>[${badgeNode}Object(${VUE}.createElementVNode)("i",{class:Object(${VUE}.normalizeClass)(["ccpfont icon_font_size case"`;
    src = replaceExact(src, slotAnchor, slotReplacement, `${fileName}:cc-tree.searchCountBadge`);
  }

  // 5. In inject.js / inject_view.js:
  // (a) Truncate codeHint fn.toString() desc to 160 chars (slashes tree JSON payload by 50%-90%!)
  // (b) Throttle cleanInvalidNodes & add payload signature diffing on updateTreeInfo & getNodeInfo (zero IPC when unchanged!)
  // (c) Enhance RequestLogData (window.$n + tempN) & add request-profiler-stats
  if (fileName === 'inject.js' || fileName === 'inject_view.js') {
    const oldCodeHintFn = 'function s(e,t){let n=e.toString();n.length;return{name:e.name||a,desc:n,fn:t?e:null}}';
    const newCodeHintFn = 'function s(e,t){let n=e.toString();n.length>160&&(n=n.slice(0,160)+"...");return{name:e.name||a,desc:n,fn:t?e:null}}';
    if (src.includes(oldCodeHintFn)) {
      src = replaceExact(src, oldCodeHintFn, newCodeHintFn, `${fileName}:codeHint.truncateDesc`);
    }

    const oldUpdateTree = 'updateTreeInfo(e=!0){if(this.findGame()){let t=this.getEngineScene();if(t){let n=new i.fN;const r={index:0,treeIndex:0};this.getNodeChildren(t,n,r),this.cleanInvalidNodes(),e&&this.sendMsgToContent(o.cE.ResponseTreeInfo,{tree:n,cacheNum:Object.keys(this.inspectorGameMemoryStorage).length})}else{let t=new i.fN;t.id="",t.text="empty scene",t.icon=s.Ui.icon,e&&this.sendMsgToContent(o.cE.ResponseTreeInfo,{tree:t,cacheNum:0})}}else e&&this.notifySupportGame(!1)}';
    const newUpdateTree = 'updateTreeInfo(e=!0,force=!1){if(this.findGame()){let t=this.getEngineScene();if(t){let n=new i.fN;const r={index:0,treeIndex:0};this.getNodeChildren(t,n,r);const _now=Date.now();if(!this._lastClean||_now-this._lastClean>5e3){this._lastClean=_now,this.cleanInvalidNodes()}if(e){const _sig=JSON.stringify(n);if(!force&&_sig===this._lastTreeSig)return;this._lastTreeSig=_sig,this.sendMsgToContent(o.cE.ResponseTreeInfo,{tree:n,cacheNum:Object.keys(this.inspectorGameMemoryStorage).length})}}else{let t=new i.fN;t.id="",t.text="empty scene",t.icon=s.Ui.icon;if(e){const _sig="empty";if(!force&&_sig===this._lastTreeSig)return;this._lastTreeSig=_sig,this.sendMsgToContent(o.cE.ResponseTreeInfo,{tree:t,cacheNum:0})}}}else e&&(this._lastTreeSig="",this.notifySupportGame(!1))}';
    if (src.includes(oldUpdateTree)) {
      src = replaceExact(src, oldUpdateTree, newUpdateTree, `${fileName}:updateTreeInfo.diffSkip`);
    }

    const oldReqSwitch = 'case o.cE.RequestSupport:{const e=this.findGame();this.notifySupportGame(e);break}case o.cE.RequstTreeInfo:this.updateTreeInfo();break;case o.cE.RequestNodeInfo:{const t=e.data;this.getNodeInfo(t.uuid);break}';
    const newReqSwitch = 'case o.cE.RequestSupport:{this._lastTreeSig="",this._lastNodeSig="";const e=this.findGame();this.notifySupportGame(e);break}case o.cE.RequstTreeInfo:{const d=e.data;this.updateTreeInfo(!0,!!(d&&d.force));break}case o.cE.RequestNodeInfo:{const t=e.data;this.getNodeInfo(t.uuid,!!(t&&t.force));break}';
    if (src.includes(oldReqSwitch)) {
      src = replaceExact(src, oldReqSwitch, newReqSwitch, `${fileName}:reqSwitch.forceFlag`);
    }

    const oldGetNodeHead = 'getNodeInfo(e){';
    const newGetNodeHead = 'getNodeInfo(e,_force=!1){';
    if (src.includes(oldGetNodeHead) && !src.includes(newGetNodeHead)) {
      src = replaceExact(src, oldGetNodeHead, newGetNodeHead, `${fileName}:getNodeInfo.sigParam`);
    }

    const oldGetNodeTail = 'const r=new i.nF(e,n);this.sendMsgToContent(o.cE.ResponseNodeInfo,r)}else{const t=new i.nF(e,[]);this.sendMsgToContent(o.cE.ResponseNodeInfo,t)}}';
    const newGetNodeTail = 'const r=new i.nF(e,n),_ns=JSON.stringify(r);if(!_force&&_ns===this._lastNodeSig)return;this._lastNodeSig=_ns,this.sendMsgToContent(o.cE.ResponseNodeInfo,r)}else{const t=new i.nF(e,[]),_ns=JSON.stringify(t);if(!_force&&_ns===this._lastNodeSig)return;this._lastNodeSig=_ns,this.sendMsgToContent(o.cE.ResponseNodeInfo,t)}}';
    if (src.includes(oldGetNodeTail)) {
      src = replaceExact(src, oldGetNodeTail, newGetNodeTail, `${fileName}:getNodeInfo.diffSkip`);
    }

    // Invalidate cached signatures on mutations (setProperty / visible / destroy)
    const oldSetPropSend = 'sendMsgToContent(o.cE.ResponseSetProperty,t);break}';
    const newSetPropSend = 'sendMsgToContent(o.cE.ResponseSetProperty,t),this._lastTreeSig="",this._lastNodeSig="";break}';
    if (src.includes(oldSetPropSend) && !src.includes(newSetPropSend)) {
      src = replaceExact(src, oldSetPropSend, newSetPropSend, `${fileName}:setProp.invalidateCache`);
    }
    const oldVisCase = 'case o.cE.RequestVisible:{const t=e.data,n=this.inspectorGameMemoryStorage[t];n&&this.onVisibleNode(n);break}case o.cE.RequestDestroy:{const t=e.data,n=this.inspectorGameMemoryStorage[t];this.doNodeDestroy(n);break}';
    const newVisCase = 'case o.cE.RequestVisible:{this._lastTreeSig="",this._lastNodeSig="";const t=e.data,n=this.inspectorGameMemoryStorage[t];n&&this.onVisibleNode(n);break}case o.cE.RequestDestroy:{this._lastTreeSig="",this._lastNodeSig="";const t=e.data,n=this.inspectorGameMemoryStorage[t];this.doNodeDestroy(n);break}';
    if (src.includes(oldVisCase)) {
      src = replaceExact(src, oldVisCase, newVisCase, `${fileName}:visDestroy.invalidateCache`);
    }

    const oldLogCase = 'case o.cE.RequestLogData:{const t=e.data,n=(0,w._)(this.inspectorGameMemoryStorage,t),r=console.log;for(let e=0;;e++){const t=`temp${e}`;if(void 0===window[t]){window[t]=n,r(t,window[t]);break}}break}';
    const newLogCase = `case o.cE.RequestLogData:{const t=e.data,n=(0,w._)(this.inspectorGameMemoryStorage,t),r=console.log;window.$n=n;for(let e=0;;e++){const k=\`temp\${e}\`;if(void 0===window[k]){window[k]=n,r(\`[cc-inspector] window.$n / window.\${k} =\`,n);break}}break}` +
      `case"request-profiler-stats":{try{const c=window.cc,stats=[];if(c){const ps=c.profiler&&(c.profiler.stats||c.profiler._stats),dev=c.director&&c.director.root&&c.director.root.device,` +
      `fmt=(v,isInt)=>"number"==typeof v&&isFinite(v)?isInt?String(Math.round(v)):v.toFixed(2):"—",` +
      `readPs=(k,isInt)=>{const d=ps&&ps[k];if(!d)return null;const cnt=d.counter,v=cnt&&"number"==typeof cnt._value?cnt._value:cnt&&"number"==typeof cnt.value?cnt.value:null;return"number"==typeof v&&isFinite(v)?fmt(v,void 0!==isInt?isInt:!!d.isInteger):null};` +
      `const dt=c.director&&c.director.getDeltaTime?c.director.getDeltaTime():0,` +
      `fpsVal=readPs("fps",!0)||(dt>0?String(Math.min(240,Math.round(1/dt))):"—"),` +
      `frameVal=readPs("frame",!1)||(dt>0?(1e3*dt).toFixed(2):"—");` +
      `stats.push({key:"fps",label:"FPS",value:fpsVal}),stats.push({key:"frame",label:"Frame (ms)",value:frameVal});` +
      `const drawsVal=readPs("draws",!0)||(dev&&"number"==typeof dev.numDrawCalls?String(dev.numDrawCalls):c.renderer&&"number"==typeof c.renderer.drawCalls?String(c.renderer.drawCalls):"—"),` +
      `instVal=readPs("instances",!0)||(dev&&"number"==typeof dev.numInstances?String(dev.numInstances):"—"),` +
      `triVal=readPs("tricount",!0)||(dev&&"number"==typeof dev.numTris?String(dev.numTris):"—");` +
      `stats.push({key:"draws",label:"Draw Calls",value:drawsVal}),stats.push({key:"instances",label:"Instances",value:instVal}),stats.push({key:"tricount",label:"Triangles",value:triVal});` +
      `const logicVal=readPs("logic",!1),physVal=readPs("physics",!1),rendVal=readPs("render",!1);` +
      `null!==logicVal&&stats.push({key:"logic",label:"Logic (ms)",value:logicVal}),null!==physVal&&stats.push({key:"physics",label:"Physics (ms)",value:physVal}),null!==rendVal&&stats.push({key:"render",label:"Render (ms)",value:rendVal});` +
      `const mem=dev&&dev.memoryStatus,texVal=readPs("textureMemory",!1)||(mem&&"number"==typeof mem.textureSize?(mem.textureSize/1048576).toFixed(2):"—"),` +
      `bufVal=readPs("bufferMemory",!1)||(mem&&"number"==typeof mem.bufferSize?(mem.bufferSize/1048576).toFixed(2):"—");` +
      `stats.push({key:"textureMemory",label:"Texture (MB)",value:texVal}),stats.push({key:"bufferMemory",label:"Buffer (MB)",value:bufVal});` +
      `const am=c.assetManager&&c.assetManager.assets;am&&"number"==typeof am.count&&stats.push({key:"assets",label:"Cached Assets",value:String(am.count)})}` +
      `this.sendMsgToContent("response-profiler-stats",{stats})}catch(err){this.sendMsgToContent("response-profiler-stats",{stats:[]})}break}`;
    if (src.includes(oldLogCase)) {
      src = replaceExact(src, oldLogCase, newLogCase, `${fileName}:logAndProfiler`);
    }
  }

  // 6. In devtools.js:
  // (a) Upgrade Timer ($t): configurable default 800ms interval, skips ticks when document.hidden, supports setDuration
  // (b) Eliminate Jt().save() disk-write spam on every auto-refresh tick (only save when toggle state actually changes!)
  // (c) Slow down devtools root RequestSupport heartbeat from 300ms to 3000ms once connected
  // (d) Pass force=true on manual refresh / node select so auto-refresh uses diff-skip while manual always refreshes
  // (e) Hierarchy expandKeys dedup, menu items ($n + profiler + refresh interval + bilingual), Inspector $n + live Profiler, remove bottom ad/footbar
  if (fileName === 'devtools.js') {
    const oldTimerClass = 'class $t{constructor(){this.timer=null,this.onWork=null,this.onClean=null,this.duration=300,this.name=""}create(e=!1){this.clean(),this.timer=setInterval(this.onWork,this.duration),e&&this.onWork&&this.onWork()}destroy(){return null!==this.timer&&(clearInterval(this.timer),this.timer=null,!0)}clean(){this.destroy()&&this.onClean&&this.onClean()}}';
    const newTimerClass = 'function __ccGetRefreshMs(){try{const v=Number(localStorage.getItem("cc_inspector_refresh_ms"));if(v>=150&&v<=1e4)return v}catch(e){}return 800}class $t{constructor(){this.timer=null,this.onWork=null,this.onClean=null,this.duration=__ccGetRefreshMs(),this.name=""}setDuration(ms){if(!ms||ms===this.duration)return;this.duration=ms,null!==this.timer&&(clearInterval(this.timer),this.timer=setInterval(()=>{document.hidden||this.onWork&&this.onWork()},this.duration))}create(e=!1){this.clean(),this.timer=setInterval(()=>{document.hidden||this.onWork&&this.onWork()},this.duration),e&&this.onWork&&this.onWork()}destroy(){return null!==this.timer&&(clearInterval(this.timer),this.timer=null,!0)}clean(){this.destroy()&&this.onClean&&this.onClean()}}';
    if (src.includes(oldTimerClass)) {
      src = replaceExact(src, oldTimerClass, newTimerClass, `${fileName}:timer.optimize`);
    }

    // Stop hierarchy timer from calling Jt().save() on every single tick + support UpdateRefreshRate + force on manual click
    const oldHierTimer = 'r.onWork=()=>{C.value=At.Loop,d.value.refreshHirarchy=!0,Jt().save(),l()},r.onClean=()=>{C.value=At.None,d.value.refreshHirarchy=!1,Jt().save()},r.name="hierarchy";';
    const newHierTimer = 'r.onWork=()=>{C.value=At.Loop,d.value.refreshHirarchy||(d.value.refreshHirarchy=!0,Jt().save()),l(!1)},r.onClean=()=>{C.value=At.None,d.value.refreshHirarchy&&(d.value.refreshHirarchy=!1,Jt().save())},r.name="hierarchy";const _onRateH=ms=>{r.setDuration(ms)};ct.on("UpdateRefreshRate",_onRateH),(0,x.hi)(()=>{ct.off("UpdateRefreshRate",_onRateH)});';
    if (src.includes(oldHierTimer)) {
      src = replaceExact(src, oldHierTimer, newHierTimer, `${fileName}:hierarchy.timerOptimize`);
    }

    const oldHierL = 'function l(){const e=(0,k.ux)(p.value);at.send(ae.RequstTreeInfo,{frameID:e})}';
    const newHierL = 'function l(_force=!1){const e=(0,k.ux)(p.value);at.send(ae.RequstTreeInfo,{frameID:e,force:!!_force})}';
    if (src.includes(oldHierL)) {
      src = replaceExact(src, oldHierL, newHierL, `${fileName}:hierarchy.forceParam`);
    }
    const oldHierManual = 'onClickRefresh(){l()}';
    const newHierManual = 'onClickRefresh(){l(!0)}';
    if (src.includes(oldHierManual)) {
      src = replaceExact(src, oldHierManual, newHierManual, `${fileName}:hierarchy.manualForce`);
    }
    const oldHierInit = 'd.value.refreshHirarchy?r.create(!0):l()';
    const newHierInit = 'd.value.refreshHirarchy?(l(!0),r.create(!1)):l(!0)';
    if (src.includes(oldHierInit)) {
      src = replaceExact(src, oldHierInit, newHierInit, `${fileName}:hierarchy.initForce`);
    }

    // Stop inspector timer from calling Jt().save() on every single tick + pass force=true on node select / manual click
    const oldInspFn = 'function e(){a?at.send(ae.RequestNodeInfo,{uuid:a}):o.value=null}const{config:t}=G(Jt()),r=new $t;r.onWork=()=>{u.value=At.Loop,t.value.refreshInspector=!0,Jt().save(),e()},r.onClean=()=>{u.value=At.None,t.value.refreshInspector=!1,Jt().save()},r.name="inspector";const o=(0,k.KR)(null),i=e=>{e?r.create():r.clean()};let a=null;const s=t=>{a=t,e()};';
    const newInspFn = 'function e(_force=!1){a?at.send(ae.RequestNodeInfo,{uuid:a,force:!!_force}):o.value=null}const{config:t}=G(Jt()),r=new $t;r.onWork=()=>{u.value=At.Loop,t.value.refreshInspector||(t.value.refreshInspector=!0,Jt().save()),e(!1)},r.onClean=()=>{u.value=At.None,t.value.refreshInspector&&(t.value.refreshInspector=!1,Jt().save())},r.name="inspector";const _onRateI=ms=>{r.setDuration(ms)};ct.on("UpdateRefreshRate",_onRateI),(0,x.hi)(()=>{ct.off("UpdateRefreshRate",_onRateI)});const o=(0,k.KR)(null),i=e=>{e?r.create():r.clean()};let a=null;const s=t=>{a=t,e(!0)};';
    if (src.includes(oldInspFn)) {
      src = replaceExact(src, oldInspFn, newInspFn, `${fileName}:inspector.timerOptimize`);
    }
    const oldInspManual = 'onClickRefresh(){e()},onMenu(t){const o=[];o.push({name:"update node info",icon:"node",callback:t=>{e(),';
    const newInspManual = 'onClickRefresh(){e(!0)},onMenu(t){const o=[];o.push({name:"update node info",icon:"node",callback:t=>{e(!0),';
    if (src.includes(oldInspManual)) {
      src = replaceExact(src, oldInspManual, newInspManual, `${fileName}:inspector.manualForce`);
    }

    // Slow down devtools root RequestSupport heartbeat (1500ms while waiting, 5000ms once game detected!)
    const oldDevTimer = 's=new $t;s.onWork=()=>{Pt()},s.name="devtools"';
    const newDevTimer = 's=new $t;s.duration=1500,s.onWork=()=>{r.value&&s.setDuration(5e3),Pt()},s.name="devtools"';
    if (src.includes(oldDevTimer)) {
      src = replaceExact(src, oldDevTimer, newDevTimer, `${fileName}:devtools.supportHeartbeat`);
    }

    const oldHierExpand = 'onNodeExpand(e){e.id&&(y.value.push(e.id),be.fireEventWithParam(fe.Hierarchy,"node expand"))},onNodeCollapse(e){if(e.id){be.fireEventWithParam(fe.Hierarchy,"node collapse");const t=(0,k.ux)(y.value),n=t.findIndex(t=>t===e.id);-1!==n&&t.splice(n,1),y.value=t}}';
    const newHierExpand = 'onNodeExpand(e){e.id&&(!y.value.includes(e.id)&&y.value.push(e.id),be.fireEventWithParam(fe.Hierarchy,"node expand"))},onNodeCollapse(e){if(e.id){be.fireEventWithParam(fe.Hierarchy,"node collapse");const t=(0,k.ux)(y.value).filter(t=>t!==e.id);y.value=t}}';
    if (src.includes(oldHierExpand)) {
      src = replaceExact(src, oldHierExpand, newHierExpand, `${fileName}:hierarchy.expandKeys`);
    }

    // Add "refresh interval" submenu right after "fresh manual" in Hierarchy context menu (idempotent)
    const oldFreshManual = 'name:"fresh manual",icon:"refresh_one",callback:e=>{be.fireEventWithParam(fe.MouseMenu,e.name),r.clean()}}),';
    const newFreshManual = 'name:"fresh manual",icon:"refresh_one",callback:e=>{be.fireEventWithParam(fe.MouseMenu,e.name),r.clean()}}),o.push({name:"refresh interval",icon:"refresh_one",enabled:!0,items:[300,600,800,1500,3000].map(ms=>({name:`${ms}ms`,selected:__ccGetRefreshMs()===ms,enabled:!0,callback:()=>{try{localStorage.setItem("cc_inspector_refresh_ms",String(ms))}catch(e){}ct.emit("UpdateRefreshRate",ms)}}))}),';
    if (src.includes(oldFreshManual) && !src.includes('name:"refresh interval"')) {
      src = replaceExact(src, oldFreshManual, newFreshManual, `${fileName}:hierarchy.refreshRateMenu`);
    }

    // Add "profiler panel" right after "fps hide" in Hierarchy context menu (idempotent)
    const oldFpsHide = 'name:"fps hide",icon:"fps",callback:e=>{be.fireEventWithParam(fe.MouseMenu,e.name),at.send(ae.VisibleFPS,!1)}}),';
    const newFpsHide = 'name:"fps hide",icon:"fps",callback:e=>{be.fireEventWithParam(fe.MouseMenu,e.name),at.send(ae.VisibleFPS,!1)}}),o.push({name:"profiler panel",icon:"fps",callback:()=>{ct.emit("ToggleProfiler")}}),';
    if (src.includes(oldFpsHide) && !src.includes('name:"profiler panel"')) {
      src = replaceExact(src, oldFpsHide, newFpsHide, `${fileName}:hierarchy.profilerMenu`);
    }

    // Add "log to console ($n)" right before "copy name" in Hierarchy node context menu (idempotent)
    const oldCopyName = 'name:"copy name",icon:"print",enabled:!0,callback(e){';
    const newCopyName = 'name:"log to console ($n)",icon:"print",enabled:!0,callback(){t&&t.id&&at.send(ae.RequestLogData,[t.id])}}),o.push({name:"copy name",icon:"print",enabled:!0,callback(e){';
    if (src.includes(oldCopyName) && !src.includes('name:"log to console ($n)"')) {
      src = replaceExact(src, oldCopyName, newCopyName, `${fileName}:hierarchy.logConsoleMenu`);
    }

    // Upgrade Inspector (ur) with one-click >$n export + draggable live Profiler floating panel (idempotent)
    const oldInspSetup = 'const u=(0,k.KR)(At.None);return t.value.refreshInspector&&(u.value=At.Loop),{rotateType:u,treeItemData:o,onClickRefresh(){e()},onMenu(t){';
    const newInspSetup = `const u=(0,k.KR)(At.None),_expOk=(0,k.KR)(!1),_profOpen=(0,k.KR)(!1),_profStats=(0,k.KR)([]),_profX=(0,k.KR)(Math.max(16,window.innerWidth-255)),_profY=(0,k.KR)(34);` +
      `let _profTimer=null,_expTimer=null;` +
      `function _reqProf(){at.send("request-profiler-stats")}` +
      `function _onProfResp(ev){_profStats.value=ev&&ev.data&&Array.isArray(ev.data.stats)?ev.data.stats:[]}` +
      `function _toggleProf(){_profOpen.value=!_profOpen.value,_profOpen.value?(_reqProf(),_profTimer&&clearInterval(_profTimer),_profTimer=setInterval(_reqProf,1e3)):(_profTimer&&(clearInterval(_profTimer),_profTimer=null))}` +
      `function _onProfDrag(ev){ev.preventDefault();const sx=ev.clientX,sy=ev.clientY,bx=_profX.value,by=_profY.value;` +
      `function mv(m){_profX.value=Math.max(4,Math.min(window.innerWidth-120,bx+(m.clientX-sx))),_profY.value=Math.max(4,Math.min(window.innerHeight-40,by+(m.clientY-sy)))}` +
      `function up(){document.removeEventListener("mousemove",mv),document.removeEventListener("mouseup",up)}` +
      `document.addEventListener("mousemove",mv),document.addEventListener("mouseup",up)}` +
      `function _exportNode(){if(!a)return;at.send(ae.RequestLogData,[a]),_expOk.value=!0,_expTimer&&clearTimeout(_expTimer),_expTimer=setTimeout(()=>{_expOk.value=!1,_expTimer=null},900)}` +
      `at.on("response-profiler-stats",_onProfResp),ct.on("ToggleProfiler",_toggleProf),(0,x.hi)(()=>{_profTimer&&(clearInterval(_profTimer),_profTimer=null),_expTimer&&(clearTimeout(_expTimer),_expTimer=null),at.off("response-profiler-stats",_onProfResp),ct.off("ToggleProfiler",_toggleProf)});` +
      `return t.value.refreshInspector&&(u.value=At.Loop),{exportOk:_expOk,showProfiler:_profOpen,profilerStats:_profStats,profilerX:_profX,profilerY:_profY,onExportConsole:_exportNode,onToggleProfiler:_toggleProf,onProfilerDrag:_onProfDrag,rotateType:u,treeItemData:o,onClickRefresh(){e(!0)},onMenu(t){`;
    if (src.includes(oldInspSetup) && !src.includes('onToggleProfiler')) {
      src = replaceExact(src, oldInspSetup, newInspSetup, `${fileName}:inspector.setup`);
    }

    const oldInspRender = 'fr=(0,wt.A)(ur,[["render",function(e,t,n,r,o,i){const a=(0,x.g2)("Refresh"),s=(0,x.g2)("Properties"),c=(0,x.g2)("CCDock");return(0,x.uX)(),(0,x.CE)("div",vn,[(0,x.bF)(c,{name:"Inspector"},{title:(0,x.k6)(()=>[(0,x.bF)(a,{type:e.rotateType,onClick:e.onClickRefresh},null,8,["type","onClick"])]),default:(0,x.k6)(()=>[(0,x.Lk)("div",{class:"inspector",onContextmenu:t[0]||(t[0]=(0,Z.withModifiers)((...t)=>e.onMenu&&e.onMenu(...t),["prevent","stop"]))},[e.treeItemData?((0,x.uX)(),(0,x.Wv)(s,{key:0,data:e.treeItemData},null,8,["data"])):(0,x.Q3)("v-if",!0)],32)]),_:1})])}],["__scopeId","data-v-40460c94"]])';
    const newInspRender = `fr=(0,wt.A)(ur,[["render",function(e,t,n,r,o,i){const a=(0,x.g2)("Refresh"),s=(0,x.g2)("Properties"),c=(0,x.g2)("CCDock");` +
      `return(0,x.uX)(),(0,x.CE)("div",vn,[(0,x.bF)(c,{name:"Inspector"},{title:(0,x.k6)(()=>[` +
      `(0,x.bF)(a,{type:e.rotateType,onClick:e.onClickRefresh},null,8,["type","onClick"]),` +
      `(0,x.Lk)("div",{style:{flex:"1"}}),` +
      `(0,x.Lk)("button",{title:e.treeItemData?"\u5bfc\u51fa\u5f53\u524d\u8282\u70b9\u5230\u63a7\u5236\u53f0 window.$n / tempN":"\u8bf7\u5148\u9009\u4e2d\u8282\u70b9",disabled:!e.treeItemData,onClick:e.onExportConsole,style:{marginRight:"4px",padding:"1px 6px",fontSize:"11px",height:"19px",lineHeight:"15px",border:"1px solid #666",borderRadius:"3px",cursor:e.treeItemData?"pointer":"not-allowed",opacity:e.treeItemData?1:.45,background:e.exportOk?"#2d6a3e":"#3a3a3a",color:e.exportOk?"#c8ffd4":"#fd942b"}},e.exportOk?"\u2713 $n":">$n"),` +
      `(0,x.Lk)("button",{title:"\u5f00\u5173\u5b9e\u65f6 Profiler \u6027\u80fd\u6307\u6807\u6d6e\u7a97",onClick:e.onToggleProfiler,style:{marginRight:"6px",padding:"1px 6px",fontSize:"11px",height:"19px",lineHeight:"15px",border:e.showProfiler?"1px solid #3c82c4":"1px solid #666",borderRadius:"3px",cursor:"pointer",background:e.showProfiler?"#2a5e88":"#3a3a3a",color:"#fff"}},"Profiler")` +
      `]),default:(0,x.k6)(()=>[(0,x.Lk)("div",{class:"inspector",onContextmenu:t[0]||(t[0]=(0,Z.withModifiers)((...t)=>e.onMenu&&e.onMenu(...t),["prevent","stop"]))},[e.treeItemData?((0,x.uX)(),(0,x.Wv)(s,{key:0,data:e.treeItemData},null,8,["data"])):(0,x.Q3)("v-if",!0)],32)]),_:1}),` +
      `e.showProfiler?(0,x.Lk)("div",{style:{position:"fixed",left:e.profilerX+"px",top:e.profilerY+"px",width:"235px",zIndex:9999,background:"#262626",border:"1px solid #555",borderRadius:"5px",boxShadow:"0 6px 20px rgba(0,0,0,0.5)",fontSize:"12px",color:"#ddd",userSelect:"none",overflow:"hidden"}},[` +
      `(0,x.Lk)("div",{onMousedown:e.onProfilerDrag,style:{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"5px 8px",background:"#363636",borderBottom:"1px solid #4a4a4a",cursor:"move",fontWeight:"600",color:"#fff"}},[` +
      `(0,x.Lk)("span",null,"\u25cf Profiler"),` +
      `(0,x.Lk)("span",{onClick:e.onToggleProfiler,title:"\u5173\u95ed",style:{cursor:"pointer",padding:"0 4px",color:"#bbb"}},"\u2715")` +
      `]),` +
      `(0,x.Lk)("div",{style:{padding:"6px 10px"}},e.profilerStats.length?e.profilerStats.map(it=>(0,x.Lk)("div",{key:it.key,style:{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"2px 0",borderBottom:"1px solid rgba(255,255,255,0.05)"}},[(0,x.Lk)("span",{style:{color:"#aaa"}},it.label),(0,x.Lk)("span",{style:{fontFamily:"Consolas,monospace",color:"#fd942b",fontWeight:"600"}},it.value)])):[(0,x.Lk)("div",{style:{color:"#888",textAlign:"center",padding:"8px 0"}},"\u7b49\u5f85\u6e38\u620f\u6027\u80fd\u6570\u636e...")])` +
      `]):(0,x.Q3)("v-if",!0)])}],["__scopeId","data-v-40460c94"]])`;
    if (src.includes(oldInspRender)) {
      src = replaceExact(src, oldInspRender, newInspRender, `${fileName}:inspector.render`);
    }

    // Add / update bilingual context menu dictionary (includes "refresh interval")
    const i18nHelper = `function __ccMenuLoc(items,addLang){` +
      `const K="cc_inspector_menu_lang",M={"open prefab in creator":"\u5728 Creator \u4e2d\u6253\u5f00\u9884\u5236\u4f53","paths":"\u6253\u5370\u8282\u70b9\u8def\u5f84","update hierarchy":"\u5237\u65b0\u8282\u70b9\u6811","fresh auto":"\u81ea\u52a8\u5237\u65b0","fresh manual":"\u624b\u52a8\u5237\u65b0","refresh interval":"\u5237\u65b0\u95f4\u9694","fps show":"\u663e\u793a FPS","fps hide":"\u9690\u85cf FPS","profiler panel":"\u6027\u80fd\u6d6e\u7a97","game info":"\u6e38\u620f\u4fe1\u606f","tree icon":"\u8282\u70b9\u56fe\u6807","draw call":"\u663e\u793a DrawCall","hover inspect":"\u60ac\u505c\u9ad8\u4eae","click inspect":"\u70b9\u51fb\u9ad8\u4eae","log to console ($n)":"\u8f93\u51fa\u5230\u63a7\u5236\u53f0 ($n)","copy name":"\u590d\u5236\u8282\u70b9\u540d","visible":"\u663e\u9690\u8282\u70b9","destroy":"\u9500\u6bc1\u8282\u70b9","break on":"\u5c5e\u6027\u65ad\u70b9","break clean":"\u6e05\u9664\u6240\u6709\u65ad\u70b9","hint dc nodes":"\u9ad8\u4eae\u6240\u6709 DC \u8282\u70b9","update node info":"\u5237\u65b0\u8282\u70b9\u5c5e\u6027","show more properties":"\u663e\u793a\u5b8c\u6574\u5c5e\u6027","show simple properties":"\u663e\u793a\u7cbe\u7b80\u5c5e\u6027","size changed":"\u5c3a\u5bf8\u53d8\u66f4","transform changed":"\u53d8\u6362\u53d8\u66f4","color changed":"\u989c\u8272\u53d8\u66f4","layer changed":"\u5c42\u7ea7\u53d8\u66f4","group changed":"\u5206\u7ec4\u53d8\u66f4","position changed":"\u4f4d\u7f6e\u53d8\u66f4","rotation changed":"\u65cb\u8f6c\u53d8\u66f4","scale changed":"\u7f29\u653e\u53d8\u66f4","sibling order changed":"\u540c\u7ea7\u987a\u5e8f\u53d8\u66f4","child reorder":"\u5b50\u8282\u70b9\u91cd\u6392","active changed":"\u6fc0\u6d3b\u72b6\u6001\u53d8\u66f4","destroyed":"\u8282\u70b9\u9500\u6bc1","parent changed":"\u7236\u8282\u70b9\u53d8\u66f4","child added":"\u65b0\u589e\u5b50\u8282\u70b9","child removed":"\u79fb\u9664\u5b50\u8282\u70b9","component added":"\u65b0\u589e\u7ec4\u4ef6","component removed":"\u79fb\u9664\u7ec4\u4ef6"};` +
      `let lang="bi";try{const sv=localStorage.getItem(K);(sv==="bi"||sv==="zh"||sv==="en")&&(lang=sv)}catch(e){}` +
      `function tr(s){if(!s||"en"===lang)return s;let zh=M[s];if(!zh){let m=s.match(/^hint dc(\\d+) nodes$/);if(m)zh=\`\u9ad8\u4eae DC\${m[1]} \u8282\u70b9\`;else if((m=s.match(/^code (.+) \\[(\\d+)\\]$/)))zh=\`\u5b9a\u4f4d\u4ee3\u7801 \${m[1]} [\${m[2]}]\`}return zh?"zh"===lang?zh:\`\${s} / \${zh}\`:s}` +
      `function walk(arr){if(!Array.isArray(arr))return;for(let i=0;i<arr.length;i++){const it=arr[i];it&&(it.name&&(it.name=tr(it.name)),Array.isArray(it.items)&&walk(it.items))}}` +
      `walk(items);` +
      `if(addLang){const setL=v=>{try{localStorage.setItem(K,v)}catch(e){}};items.push({type:n().menu.MenuType.Separator});items.push({name:"zh"===lang?"\u83dc\u5355\u8bed\u8a00":"en"===lang?"Language":"Language / \u8bed\u8a00",enabled:!0,items:[{name:"\u4e2d\u82f1\u53cc\u8bed (Bilingual)",selected:"bi"===lang,enabled:!0,callback:()=>setL("bi")},{name:"\u4e2d\u6587 (Chinese)",selected:"zh"===lang,enabled:!0,callback:()=>setL("zh")},{name:"English",selected:"en"===lang,enabled:!0,callback:()=>setL("en")}]})}` +
      `return items}`;
    const existingLocStart = src.indexOf('function __ccMenuLoc(');
    const hierAnchor = 'const{CCTree:en,CCFootBar:tn,CCDock:nn';
    if (existingLocStart !== -1) {
      const existingLocEnd = src.indexOf(';' + hierAnchor, existingLocStart);
      if (existingLocEnd !== -1) {
        src = src.slice(0, existingLocStart) + i18nHelper + src.slice(existingLocEnd);
      }
    } else {
      src = replaceExact(src, hierAnchor, i18nHelper + ';' + hierAnchor, `${fileName}:menuI18n.helper`);
      src = replaceExact(src, 'at.send(ae.HintAllDcNode)}}),n().menu.showMenuByMouseEvent(e,r)}', 'at.send(ae.HintAllDcNode)}}),n().menu.showMenuByMouseEvent(e,__ccMenuLoc(r,!1))}', `${fileName}:menuI18n.headMenu`);
      src = replaceExact(src, 'at.send(ae.RequestBreakClean)}})}n().menu.showMenuByMouseEvent(e,o)}', 'at.send(ae.RequestBreakClean)}})}n().menu.showMenuByMouseEvent(e,__ccMenuLoc(o,!0))}', `${fileName}:menuI18n.nodeMenu`);
      src = replaceExact(src, 'show simple properties",icon:l?"many":"one",callback:e=>{l=!l,be.fireEventWithParam(fe.MouseMenu,e.name)}}),n().menu.showMenuByMouseEvent(t,o)}', 'show simple properties",icon:l?"many":"one",callback:e=>{l=!l,be.fireEventWithParam(fe.MouseMenu,e.name)}}),n().menu.showMenuByMouseEvent(t,__ccMenuLoc(o,!0))}', `${fileName}:menuI18n.inspectorMenu`);
    }

    // Remove bottom ad rotation, QQ/book/donate buttons, donate auto-popup, and CCFootBar row
    const oldMountedAdStart = '(0,x.sV)(()=>{navigator.language.startsWith("zh");const e="https://mp.weixin.qq.com/mp/appmsgalbum';
    const oldMountedAdEnd = 'ct.on(st.EnableSchedule,c),s.create(!0)})';
    const adS = src.indexOf(oldMountedAdStart);
    if (adS !== -1) {
      const adE = src.indexOf(oldMountedAdEnd, adS);
      if (adE === -1 || adE - adS > 3000) {
        throw new Error(`[${fileName}] Could not locate devtools ad onMounted bounds`);
      }
      const oldMountedAd = src.slice(adS, adE + oldMountedAdEnd.length);
      const newMountedAd = '(0,x.sV)(()=>{ct.on(st.EnableSchedule,c),s.create(!0)})';
      src = replaceExact(src, oldMountedAd, newMountedAd, `${fileName}:devtools.removeAds`);
    }

    const oldFootBarRender = ',(0,x.bF)(p,{version:e.version,"hint-key":e.hint},null,8,["version","hint-key"])';
    if (src.includes(oldFootBarRender)) {
      src = replaceExact(src, oldFootBarRender, '', `${fileName}:devtools.removeFootBar`);
    }
  }

  // 7. Validate JavaScript syntax with vm.Script!
  new vm.Script(src, { filename: fileName });

  fs.writeFileSync(filePath, src, 'utf8');
  console.log(`Patched & syntax-verified: ${fileName} (${src.length} bytes)`);
}

function patchManifest() {
  const mfPath = path.join(EXT_DIR, 'manifest.json');
  const mf = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
  mf.name = 'cc-inspector (Extended)';
  delete mf.update_url;
  delete mf.key;
  fs.writeFileSync(mfPath, JSON.stringify(mf, null, 3) + '\n', 'utf8');
  console.log('Updated manifest.json (name="cc-inspector (Extended)", removed update_url & key)');
}

function removeMetadata() {
  const metaDir = path.join(EXT_DIR, '_metadata');
  if (fs.existsSync(metaDir)) {
    fs.rmSync(metaDir, { recursive: true, force: true });
    console.log('Removed _metadata directory for Chrome unpacked loading');
  }
}

for (const f of ['devtools.js', 'inject.js', 'inject_view.js', 'popup.js']) {
  patchTreeBundle(path.join(EXT_DIR, f));
}
patchManifest();
removeMetadata();
console.log('All patches applied successfully!');
