"use strict";
(self["webpackChunkgristy"] = self["webpackChunkgristy"] || []).push([["app_client_lib_TokenField_ts-app_client_models_features_ts-app_client_ui_UserImage_ts-app_cli-361276"],{

/***/ "./app/client/lib/TokenField.ts":
/*!**************************************!*\
  !*** ./app/client/lib/TokenField.ts ***!
  \**************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   TokenField: () => (/* binding */ TokenField),
/* harmony export */   tokenFieldStyles: () => (/* binding */ tokenFieldStyles)
/* harmony export */ });
/* harmony import */ var app_client_lib_browserInfo__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/browserInfo */ "./app/client/lib/browserInfo.ts");
/* harmony import */ var app_client_lib_autocomplete__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/lib/autocomplete */ "./app/client/lib/autocomplete.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var app_common_csvFormat__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/common/csvFormat */ "./app/common/csvFormat.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var _a;







const defaultKeyBindings = {
  previous: "ArrowLeft",
  next: "ArrowRight"
};
class TokenWrap {
  constructor(token) {
    this.token = token;
  }
}
class UndoItem {
  constructor(redo, undo) {
    this.redo = redo;
    this.undo = undo;
  }
}
class TokenField extends grainjs__WEBPACK_IMPORTED_MODULE_5__.Disposable {
  constructor(_options) {
    var _a2;
    super();
    this._options = _options;
    this._acHolder = grainjs__WEBPACK_IMPORTED_MODULE_5__.Holder.create(this);
    this._tokens = this.autoDispose((0,grainjs__WEBPACK_IMPORTED_MODULE_5__.obsArray)());
    this._selection = grainjs__WEBPACK_IMPORTED_MODULE_5__.Observable.create(this, /* @__PURE__ */ new Set());
    this._selectionAnchor = null;
    this._undoStack = [];
    this._undoIndex = 0;
    this._inUndoRedo = false;
    this._variant = (_a = this._options.variant) != null ? _a : "horizontal";
    const addSelectedItem = this._addSelectedItem.bind(this);
    const openAutocomplete = this._openAutocomplete.bind(this);
    this._acOptions = _options.acOptions && __spreadProps(__spreadValues({}, _options.acOptions), { onClick: addSelectedItem });
    this.setTokens(_options.initialValue);
    this.tokensObs = this.autoDispose((0,grainjs__WEBPACK_IMPORTED_MODULE_5__.computedArray)(this._tokens, (t) => t.token));
    this._keyBindings = __spreadValues(__spreadValues({}, defaultKeyBindings), _options.keyBindings);
    this.autoDispose(this._tokens.addListener(this._recordUndo.bind(this)));
    this._styles = __spreadValues(__spreadValues({}, tokenFieldStyles), _options.styles);
    const { cssTokenField: cssTokenField2, cssToken: cssToken2, cssInputWrapper: cssInputWrapper2, cssTokenInput: cssTokenInput2, cssDeleteButton: cssDeleteButton2, cssDeleteIcon: cssDeleteIcon2 } = this._styles;
    function stop(ev) {
      ev.stopPropagation();
      ev.preventDefault();
    }
    this._rootElem = cssTokenField2({ tabIndex: "-1" }, grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.forEach(this._tokens, (t) => cssToken2(this._options.renderToken(t.token), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.cls("selected", (use) => use(this._selection).has(t)), _options.readonly ? null : [
      cssDeleteButton2(grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("mousedown", (ev) => ev.stopPropagation()), cssDeleteIcon2("CrossSmall"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("tokenfield-delete")),
      grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("click", (ev) => this._onTokenClick(ev, t)),
      grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("mousedown", (ev) => this._onMouseDown(ev, t))
    ], (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("tokenfield-token"))), cssInputWrapper2(this._textInput = cssTokenInput2(grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.boolAttr("readonly", (_a2 = this._options.readonly) != null ? _a2 : false), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("focus", this._onInputFocus.bind(this)), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("blur", () => {
      this._acHolder.clear();
    }), this._acOptions ? grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("click", () => this._acHolder.isEmpty() ? openAutocomplete() : this._acHolder.clear()) : null, grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.onKeyDown({
      Escape$: (ev) => {
        this._acHolder.clear();
      },
      Enter$: (ev) => addSelectedItem() && stop(ev),
      ArrowDown$: openAutocomplete,
      Tab$: (ev) => addSelectedItem() && stop(ev)
    }), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("input", openAutocomplete), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("tokenfield-input"))), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.onKeyDown({
      a$: this._maybeSelectAllTokens.bind(this),
      Backspace$: this._maybeBackspace.bind(this),
      Delete$: this._maybeDelete.bind(this),
      [this._keyBindings.previous + "$"]: (ev) => this._maybeAdvance(ev, -1),
      [this._keyBindings.next + "$"]: (ev) => this._maybeAdvance(ev, 1),
      z$: (ev) => {
        if (ev[(0,app_client_lib_browserInfo__WEBPACK_IMPORTED_MODULE_0__.modKeyProp)()]) {
          ev.shiftKey ? this._redo(ev) : this._undo(ev);
        }
      },
      y$: (ev) => {
        if (ev.ctrlKey && !ev.shiftKey) {
          this._redo(ev);
        }
      }
    }), this._hiddenInput = cssHiddenInput({ type: "text", tabIndex: "-1" }, grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("blur", (ev) => {
      if (ev.relatedTarget && ev.relatedTarget !== this._rootElem) {
        this._selectionAnchor = null;
        this._selection.set(/* @__PURE__ */ new Set());
      }
    })), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("focus", () => this._hiddenInput.focus({ preventScroll: true })), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("copy", this._onCopyEvent.bind(this)), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("cut", this._onCutEvent.bind(this)), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("paste", this._onPasteEvent.bind(this)), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("tokenfield"));
  }
  static ctor() {
    return this;
  }
  attach(elem) {
    elem.appendChild(this._rootElem);
  }
  getRootElem() {
    return this._rootElem;
  }
  getTextInput() {
    return this._textInput;
  }
  getTextInputValue() {
    return this._options.trimLabels ? this._textInput.value.trim() : this._textInput.value;
  }
  getHiddenInput() {
    return this._hiddenInput;
  }
  getAutocomplete() {
    return this._acHolder.get();
  }
  setTokens(tokens) {
    const formattedTokens = this._maybeTrimTokens(tokens);
    this._tokens.set(formattedTokens.map((t) => new TokenWrap(t)));
  }
  replaceToken(label, newToken) {
    const tokenIdx = this._tokens.get().findIndex((t) => t.token.label === label);
    if (tokenIdx === -1) {
      return;
    }
    this._tokens.splice(tokenIdx, 1, new TokenWrap(newToken));
  }
  _openAutocomplete() {
    if (this._options.readonly) {
      return;
    }
    if (this._acOptions && this._acHolder.isEmpty()) {
      app_client_lib_autocomplete__WEBPACK_IMPORTED_MODULE_1__.Autocomplete.create(this._acHolder, this._textInput, this._acOptions);
    }
  }
  _addSelectedItem() {
    var _a2;
    let item = (_a2 = this._acHolder.get()) == null ? void 0 : _a2.getSelectedItem();
    const textInput = this.getTextInputValue();
    if (!item && this._options.createToken && textInput) {
      item = this._options.createToken(textInput);
    }
    if (item) {
      this._tokens.push(new TokenWrap(item));
      this._textInput.value = "";
      this._acHolder.clear();
      return true;
    }
    return false;
  }
  _onInputFocus() {
    this._selectionAnchor = null;
    this._selection.set(/* @__PURE__ */ new Set());
    if (this._options.openAutocompleteOnFocus) {
      this._openAutocomplete();
    }
  }
  _onTokenClick(ev, t) {
    const idx = this._tokens.get().indexOf(t);
    if (idx < 0) {
      return;
    }
    if (ev.target && ev.target.matches("." + this._styles.cssDeleteIcon.className)) {
      this._tokens.splice(idx, 1);
    } else {
      const fromIdx = this._selectionAnchor ? this._tokens.get().indexOf(this._selectionAnchor) : -1;
      if (ev.shiftKey && fromIdx >= 0) {
        const [first, last] = fromIdx <= idx ? [fromIdx, idx] : [idx, fromIdx];
        this._selection.set(new Set(this._tokens.get().slice(first, last + 1)));
      } else if (ev[(0,app_client_lib_browserInfo__WEBPACK_IMPORTED_MODULE_0__.modKeyProp)()] && fromIdx >= 0) {
        this._toggleTokenSelection(t);
      } else {
        this._resetTokenSelection(t);
      }
    }
    this._setFocus();
  }
  _maybeSelectAllTokens(ev) {
    if (ev[(0,app_client_lib_browserInfo__WEBPACK_IMPORTED_MODULE_0__.modKeyProp)()] && this._textInput.value === "") {
      ev.stopPropagation();
      ev.preventDefault();
      const tokens = this._tokens.get();
      this._selection.set(new Set(tokens));
      this._selectionAnchor = tokens ? tokens[0] : null;
      this._setFocus();
    }
  }
  _setFocus() {
    if (this._selection.get().size === 0) {
      this._textInput.focus();
    } else {
      this._hiddenInput.focus();
    }
  }
  _maybeBackspace(ev) {
    if (this._textInput.value === "") {
      ev.stopPropagation();
      ev.preventDefault();
      if (ev.repeat) {
        return;
      }
      if (this._selection.get().size === 0) {
        this._tokens.pop();
      } else {
        this._deleteTokens(this._selection.get(), -1);
      }
    }
  }
  _maybeDelete(ev) {
    if (this._textInput.value === "" && this._selection.get().size > 0) {
      ev.stopPropagation();
      ev.preventDefault();
      this._deleteTokens(this._selection.get(), 1);
    }
  }
  _maybeAdvance(ev, advance) {
    if (this._textInput.value !== "") {
      return;
    }
    const tokens = this._tokens.get();
    const anchorIdx = this._selectionAnchor ? tokens.indexOf(this._selectionAnchor) : -1;
    if (ev.shiftKey && this._selection.get().size > 0 && anchorIdx >= 0) {
      const [first, last] = this._getSelectedIndexRange(this._selection.get());
      if (last < 0) {
        return;
      }
      const toggleIdx = advance > 0 ? last === anchorIdx && first < anchorIdx ? first : last + 1 : first === anchorIdx && last > anchorIdx ? last : first - 1;
      const t = tokens[toggleIdx];
      if (t) {
        ev.stopPropagation();
        ev.preventDefault();
        this._toggleTokenSelection(t);
        this._setFocus();
      }
    } else {
      let next = null;
      if (this._selection.get().size > 0) {
        next = this._getNextToken(this._selection.get(), advance);
      } else if (advance < 0 && tokens.length > 0) {
        next = tokens[tokens.length - 1];
      }
      if (next || advance > 0) {
        ev.stopPropagation();
        ev.preventDefault();
        this._resetTokenSelection(next);
        this._setFocus();
      }
    }
  }
  _toggleTokenSelection(token) {
    const selection = this._selection.get();
    if (selection.has(token)) {
      selection.delete(token);
    } else {
      selection.add(token);
    }
    this._selection.setAndTrigger(selection);
  }
  _resetTokenSelection(token) {
    this._selectionAnchor = token;
    this._selection.set(token ? /* @__PURE__ */ new Set([token]) : /* @__PURE__ */ new Set());
  }
  _deleteTokens(toDelete, advance) {
    if (this._selection.get().size === 0) {
      return;
    }
    const selectAfter = advance ? this._getNextToken(toDelete, advance) : null;
    this._tokens.set(this._tokens.get().filter((t) => !toDelete.has(t)));
    this._resetTokenSelection(selectAfter);
    this._setFocus();
  }
  _getNextToken(selection, advance) {
    const [first, last] = this._getSelectedIndexRange(selection);
    if (last < 0) {
      return null;
    }
    return this._tokens.get()[advance > 0 ? last + 1 : first - 1] || null;
  }
  _getSelectedIndexRange(selection) {
    const tokens = this._tokens.get();
    let first = -1, last = -1;
    for (let i = 0; i < tokens.length; i++) {
      if (selection.has(tokens[i])) {
        if (first === -1) {
          first = i;
        }
        last = i;
      }
    }
    return [first, last];
  }
  _onCopyEvent(ev) {
    if (!ev.clipboardData || !this._selection.get().size) {
      return false;
    }
    ev.preventDefault();
    const selected = this._selection.get();
    const tokens = this._tokens.get().filter((t) => selected.has(t));
    if (this._options.tokensToClipboard) {
      this._options.tokensToClipboard(tokens.map((t) => t.token), ev.clipboardData);
    } else {
      const values = tokens.map((t) => t.token.label);
      ev.clipboardData.setData("text/plain", (0,app_common_csvFormat__WEBPACK_IMPORTED_MODULE_4__.csvEncodeRow)(values, { prettier: true }));
    }
    return true;
  }
  _onCutEvent(ev) {
    if (this._onCopyEvent(ev)) {
      this._deleteTokens(this._selection.get(), 0);
    }
  }
  _onPasteEvent(ev) {
    if (!ev.clipboardData) {
      return;
    }
    ev.preventDefault();
    let tokens;
    if (this._options.clipboardToTokens) {
      tokens = this._options.clipboardToTokens(ev.clipboardData);
    } else {
      const text = ev.clipboardData.getData("text/plain");
      const values = (0,app_common_csvFormat__WEBPACK_IMPORTED_MODULE_4__.csvDecodeRow)(text);
      tokens = values.map((v) => this._options.createToken(v)).filter((t) => Boolean(t));
    }
    if (!tokens.length) {
      return;
    }
    tokens = this._maybeTrimTokens(tokens);
    tokens = this._getNonEmptyTokens(tokens);
    const wrappedTokens = tokens.map((t) => new TokenWrap(t));
    this._combineUndo(() => {
      this._deleteTokens(this._selection.get(), 1);
      const anchorIdx = this._selectionAnchor ? this._tokens.get().indexOf(this._selectionAnchor) : -1;
      if (anchorIdx >= 0) {
        this._tokens.splice(anchorIdx, 0, ...wrappedTokens);
        this._selectionAnchor = wrappedTokens[0];
        this._selection.set(new Set(wrappedTokens));
      } else {
        this._tokens.push(...wrappedTokens);
        this._resetTokenSelection(null);
      }
    });
    this._setFocus();
  }
  _onMouseDown(startEvent, t) {
    const xInitial = startEvent.clientX;
    const yInitial = startEvent.clientY;
    const dragTargetSelector = `.${this._styles.cssToken.className}, .${this._styles.cssInputWrapper.className}`;
    const dragTargetStyle = this._variant === "horizontal" ? cssDragTarget : cssVerticalDragTarget;
    let started = false;
    let allTargets;
    let tokenList;
    let nextUnselectedToken;
    const onMove = (ev) => {
      if (!started) {
        started = true;
        if (!this._selection.get().has(t)) {
          this._resetTokenSelection(t);
        }
        this._rootElem.classList.add("token-dragactive");
        allTargets = Array.prototype.filter.call(this._rootElem.children, (el) => el.matches(dragTargetSelector));
        allTargets.forEach((el) => el.classList.add(dragTargetStyle.className));
        tokenList = allTargets.filter((el) => el.matches(".selected"));
        tokenList.forEach((el) => el.classList.add("token-dragging"));
        nextUnselectedToken = allTargets.find((el) => el.previousElementSibling === tokenList[tokenList.length - 1]);
        nextUnselectedToken == null ? void 0 : nextUnselectedToken.classList.add(dragTargetStyle.className + "-next");
        nextUnselectedToken == null ? void 0 : nextUnselectedToken.style.setProperty("--count", String(tokenList.length));
      }
      const xOffset = ev.clientX - xInitial;
      const yOffset = ev.clientY - yInitial;
      const transform = `translate(${xOffset}px, ${yOffset}px)`;
      tokenList.forEach((el) => {
        el.style.transform = transform;
      });
    };
    const onStop = (ev) => {
      moveLis.dispose();
      stopLis.dispose();
      if (!started) {
        return;
      }
      this._rootElem.classList.remove("token-dragactive");
      allTargets.forEach((el) => el.classList.remove(dragTargetStyle.className));
      tokenList.forEach((el) => el.classList.remove("token-dragging"));
      tokenList.forEach((el) => {
        el.style.transform = "";
      });
      nextUnselectedToken == null ? void 0 : nextUnselectedToken.classList.remove(dragTargetStyle.className + "-next");
      const index = allTargets.findIndex((target) => target.contains(ev.target));
      if (index < 0) {
        return;
      }
      const destToken = this._tokens.get()[index];
      const selection = this._selection.get();
      if (selection.has(destToken)) {
        return;
      }
      const movedTokens = this._tokens.get().filter((tok) => selection.has(tok));
      if (!movedTokens.length) {
        return;
      }
      this._combineUndo(() => {
        this._deleteTokens(selection, 0);
        const destIndex = destToken ? this._tokens.get().indexOf(destToken) : this._tokens.get().length;
        this._tokens.splice(destIndex, 0, ...movedTokens);
        this._selectionAnchor = movedTokens[0];
        this._selection.set(new Set(movedTokens));
      });
    };
    const moveLis = grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.onElem(document, "mousemove", onMove, { useCapture: true });
    const stopLis = grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.onElem(document, "mouseup", onStop, { useCapture: true });
  }
  _recordUndo(val, prev, change) {
    if (this._inUndoRedo) {
      return;
    }
    const splice = change || { start: 0, numAdded: val.length, deleted: [...prev] };
    const newTokens = val.slice(splice.start, splice.start + splice.numAdded);
    const redo = () => this._tokens.splice(splice.start, splice.deleted.length, ...newTokens);
    const undo = () => this._tokens.splice(splice.start, splice.numAdded, ...splice.deleted);
    this._undoIndex = Math.min(this._undoIndex + 1, this._undoStack.length);
    this._undoStack.splice(this._undoIndex, this._undoStack.length, new UndoItem(redo, undo));
  }
  _combineUndo(callback) {
    const nextAction = this._undoIndex + 1;
    try {
      callback();
    } finally {
      if (this._undoStack.length > nextAction + 1) {
        const actions = this._undoStack.slice(nextAction);
        const redo = () => actions.forEach((a) => a.redo());
        const undo = () => actions.slice().reverse().forEach((a) => a.undo());
        this._undoIndex = nextAction;
        this._undoStack.splice(this._undoIndex, actions.length, new UndoItem(redo, undo));
      }
    }
  }
  _undo(ev) {
    if (this._textInput.value === "" && this._undoIndex >= 0 && this._undoIndex < this._undoStack.length) {
      ev.stopPropagation();
      ev.preventDefault();
      this._inUndoRedo = true;
      try {
        this._undoStack[this._undoIndex].undo();
        this._undoIndex--;
      } finally {
        this._inUndoRedo = false;
      }
    }
  }
  _redo(ev) {
    if (this._undoIndex + 1 < this._undoStack.length) {
      ev.stopPropagation();
      ev.preventDefault();
      this._inUndoRedo = true;
      try {
        this._undoIndex += 1;
        this._undoStack[this._undoIndex].redo();
      } finally {
        this._inUndoRedo = false;
      }
    }
  }
  _maybeTrimTokens(tokens) {
    if (!this._options.trimLabels) {
      return tokens;
    }
    return tokens.map((t) => __spreadProps(__spreadValues({}, t), { label: t.label.trim() }));
  }
  _getNonEmptyTokens(tokens) {
    return tokens.filter((t) => t.label !== "");
  }
}
const cssTokenField = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  display: flex;
  border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.colors.darkGrey};
  border-radius: 3px;
  padding: 0 4px;
  line-height: 16px;

  &.token-dragactive {
    cursor: grabbing;
  }
`);
const cssToken = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  position: relative;
  flex: none;
  border-radius: 3px;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.choiceTokenBg};
  padding: 4px;
  margin: 3px 2px;
  user-select: none;
  cursor: grab;

  &.selected {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.choiceTokenSelectedBg};
  }
  &.token-dragging {
    pointer-events: none;
    z-index: 1;
    opacity: 0.7;
  }
  .${cssTokenField.className}.token-dragactive & {
    cursor: unset;
  }
`);
const cssInputWrapper = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  position: relative;
  flex: auto;
  margin: 3px 2px;
  display: flex;
`);
const cssTokenInput = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("input", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.cellEditorFg};
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.cellEditorBg};
  flex: auto;
  -webkit-appearance: none;
  -moz-appearance: none;
  padding: 0;
  border: none;
  outline: none;
  line-height: inherit;
`);
const cssDragTarget = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  &::before {
    content: "";
    position: absolute;
    left: -8px;
    right: 50%;
    top: 0px;
    bottom: 0px;
  }
  &:hover {
    transform: translateX(2px);
  }
  &:hover::after {
    content: "";
    position: absolute;
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.controlFg};
    width: 2px;
    top: 0px;
    bottom: 0px;
    left: -4px;
  }
`);
const cssVerticalDragTarget = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  /* This pseudo-element prevents small, flickering height changes when
   * dragging the selection over targets. */
  &::before {
    content: "";
    position: absolute;
    top: -8px;
    bottom: 0px;
    left: 0px;
    right: 0px;
  }
  &-next::before {
    /* 27.75px is the height of a token. */
    top: calc(-27.75px * var(--count, 1) - 8px);
  }
  &:hover {
    transform: translateY(4px);
    margin-bottom: 8px;
  }
  &:hover::after {
    content: "";
    position: absolute;
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.controlFg};
    height: 2px;
    top: -5px;
    bottom: 0px;
    left: 0px;
    right: 0px;
  }
`);
const cssHiddenInput = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("input", `
  left: -10000px;
  width: 1px;
  position: absolute;
`);
const cssDeleteButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  display: inline;
  margin-left: 4px;
  vertical-align: bottom;
  line-height: 1;
  cursor: pointer;
  .${cssTokenField.className}.token-dragactive & {
    cursor: unset;
  }
`);
const cssDeleteIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_3__.icon, `
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.colors.slate};
  &:hover {
    --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.colors.dark};
  }
`);
const tokenFieldStyles = {
  cssTokenField,
  cssToken,
  cssInputWrapper,
  cssTokenInput,
  cssDeleteButton,
  cssDeleteIcon
};


/***/ }),

/***/ "./app/client/lib/autocomplete.ts":
/*!****************************************!*\
  !*** ./app/client/lib/autocomplete.ts ***!
  \****************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   Autocomplete: () => (/* binding */ Autocomplete),
/* harmony export */   attachMouseOverOnMove: () => (/* binding */ attachMouseOverOnMove),
/* harmony export */   defaultPopperOptions: () => (/* binding */ defaultPopperOptions),
/* harmony export */   findAncestorChild: () => (/* binding */ findAncestorChild)
/* harmony export */ });
/* harmony import */ var _popperjs_core__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! @popperjs/core */ "./node_modules/@popperjs/core/lib/popper.js");
/* harmony import */ var app_client_models_errors__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/models/errors */ "./app/client/models/errors.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var popper_max_size_modifier__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! popper-max-size-modifier */ "./node_modules/popper-max-size-modifier/dist/popper-max-size-modifier.esm.js");
/* harmony import */ var popweasel__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! popweasel */ "./node_modules/popweasel/dist/index.js");
/* harmony import */ var popweasel__WEBPACK_IMPORTED_MODULE_4___default = /*#__PURE__*/__webpack_require__.n(popweasel__WEBPACK_IMPORTED_MODULE_4__);
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));





const merge = __webpack_require__(/*! lodash/merge */ "./node_modules/lodash/merge.js");


class Autocomplete extends grainjs__WEBPACK_IMPORTED_MODULE_2__.Disposable {
  constructor(_triggerElem, _options) {
    var _a;
    super();
    this._triggerElem = _triggerElem;
    this._options = _options;
    this._selectedIndex = -1;
    this._selected = null;
    this._items = this.autoDispose((0,grainjs__WEBPACK_IMPORTED_MODULE_2__.obsArray)([]));
    this._extraItems = this.autoDispose((0,grainjs__WEBPACK_IMPORTED_MODULE_2__.obsArray)([]));
    const content = cssMenuWrap((0,popweasel__WEBPACK_IMPORTED_MODULE_4__.cssMenu)({ class: _options.menuCssClass || "" }, grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.style("min-width", _triggerElem.getBoundingClientRect().width + "px"), this._maybeShowNoItemsMessage(), this._menuContent = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.dom)("div", grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.forEach(this._items, (item) => _options.renderItem(item, this._highlightFunc)), grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.forEach(this._extraItems, (item) => _options.renderItem(item, this._highlightFunc)), grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.on("mouseleave", (ev) => this._setSelected(-1, true)), grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.on("click", (ev) => {
      this._setSelected(this._findTargetItem(ev.target), true);
      if (_options.onClick) {
        _options.onClick();
      }
    }))), grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.on("mousedown", (ev) => ev.preventDefault()));
    this._mouseOver = attachMouseOverOnMove(this._menuContent, (ev) => this._setSelected(this._findTargetItem(ev.target), true));
    this.autoDispose((0,grainjs__WEBPACK_IMPORTED_MODULE_2__.onKeyElem)(_triggerElem, "keydown", {
      ArrowDown: () => this._setSelected(this._getNext(1), true),
      ArrowUp: () => this._setSelected(this._getNext(-1), true)
    }));
    this.search();
    this.autoDispose(grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.onElem(_triggerElem, "input", () => this.search()));
    const attachElem = _options.attach === void 0 ? document.body : _options.attach;
    const containerElem = (_a = getContainer(_triggerElem, attachElem)) != null ? _a : document.body;
    containerElem.appendChild(content);
    this.onDispose(() => {
      grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.domDispose(content);
      content.remove();
    });
    const popperOptions = merge({}, defaultPopperOptions, _options.popperOptions);
    this._popper = (0,_popperjs_core__WEBPACK_IMPORTED_MODULE_5__.createPopper)(_triggerElem, content, popperOptions);
    this.onDispose(() => this._popper.destroy());
  }
  getSelectedItem() {
    return this._allItems[this._selectedIndex];
  }
  search(findMatch) {
    this._updateChoices(this._triggerElem.value, findMatch).catch(app_client_models_errors__WEBPACK_IMPORTED_MODULE_0__.reportError);
  }
  _setSelected(index, updateValue) {
    const elem = this._menuContent.children[index] || null;
    const prev = this._selected;
    if (elem !== prev) {
      const clsName = this._options.selectedCssClass || "selected";
      if (prev) {
        prev.classList.remove(clsName);
      }
      if (elem) {
        elem.classList.add(clsName);
        elem.scrollIntoView({ block: "nearest" });
      }
    }
    this._selected = elem;
    this._selectedIndex = elem ? index : -1;
    if (updateValue) {
      if (elem) {
        this._triggerElem.value = this._options.getItemText(this.getSelectedItem());
      } else {
        this._triggerElem.value = this._lastAsTyped;
      }
    }
  }
  _findTargetItem(target) {
    const elem = findAncestorChild(this._menuContent, target);
    return Array.prototype.indexOf.call(this._menuContent.children, elem);
  }
  _getNext(step) {
    const xsize = this._allItems.length + 1;
    const next = (this._selectedIndex + step + xsize) % xsize;
    return next === xsize - 1 ? -1 : next;
  }
  async _updateChoices(inputVal, findMatch) {
    this._lastAsTyped = inputVal;
    const acResults = await this._options.search(inputVal);
    this._highlightFunc = acResults.highlightFunc;
    this._items.set(acResults.items);
    this._extraItems.set(acResults.extraItems);
    this._popper.forceUpdate();
    this._mouseOver.reset();
    let index;
    if (findMatch) {
      index = findMatch(this._allItems);
    } else {
      index = inputVal ? acResults.selectIndex : -1;
    }
    this._setSelected(index, false);
  }
  get _allItems() {
    return [...this._items.get(), ...this._extraItems.get()];
  }
  _maybeShowNoItemsMessage() {
    const { buildNoItemsMessage } = this._options;
    if (!buildNoItemsMessage) {
      return null;
    }
    return grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.maybe((use) => use(this._items).length === 0, () => cssNoItemsMessage(buildNoItemsMessage(), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__.testId)("autocomplete-no-items-message")));
  }
}
const calcMaxSize = __spreadProps(__spreadValues({}, popper_max_size_modifier__WEBPACK_IMPORTED_MODULE_3__["default"]), {
  options: { padding: 4 }
});
const applyMaxSize = {
  name: "applyMaxSize",
  enabled: true,
  phase: "beforeWrite",
  requires: ["maxSize"],
  fn({ state }) {
    const { height } = state.modifiersData.maxSize;
    Object.assign(state.styles.popper, {
      maxHeight: `${Math.max(160, height)}px`
    });
  }
};
const defaultPopperOptions = {
  placement: "bottom-start",
  modifiers: [
    calcMaxSize,
    applyMaxSize,
    { name: "computeStyles", options: { gpuAcceleration: false } }
  ]
};
function getContainer(elem, attachElem) {
  return typeof attachElem === "string" ? elem.closest(attachElem) : attachElem || elem.parentNode;
}
function findAncestorChild(ancestor, elem) {
  while (elem && elem.parentElement !== ancestor) {
    elem = elem.parentElement;
  }
  return elem;
}
function attachMouseOverOnMove(elem, callback) {
  let lis;
  function setListener(eventType, cb) {
    if (lis) {
      lis.dispose();
    }
    lis = grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.onElem(elem, eventType, cb);
  }
  function reset() {
    setListener("mousemove", (ev, _elem) => {
      setListener("mouseover", callback);
      callback(ev, _elem);
    });
  }
  reset();
  return { reset };
}
const cssMenuWrap = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)("div", `
  position: absolute;
  display: flex;
  flex-direction: column;
  outline: none;
`);
const cssNoItemsMessage = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)("div", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__.theme.lightText};
  padding: var(--weaseljs-menu-item-padding, 8px 24px);
  text-align: center;
  user-select: none;
`);


/***/ }),

/***/ "./app/client/models/features.ts":
/*!***************************************!*\
  !*** ./app/client/models/features.ts ***!
  \***************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   COMMENTS: () => (/* binding */ COMMENTS),
/* harmony export */   HAS_FORMULA_ASSISTANT: () => (/* binding */ HAS_FORMULA_ASSISTANT),
/* harmony export */   PERMITTED_CUSTOM_WIDGETS: () => (/* binding */ PERMITTED_CUSTOM_WIDGETS),
/* harmony export */   WHICH_FORMULA_ASSISTANT: () => (/* binding */ WHICH_FORMULA_ASSISTANT)
/* harmony export */ });
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");
/* harmony import */ var app_client_lib_browserGlobals__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/lib/browserGlobals */ "./app/client/lib/browserGlobals.js");
/* harmony import */ var app_client_lib_localStorageObs__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/lib/localStorageObs */ "./app/client/lib/localStorageObs.ts");



function COMMENTS() {
  const G = (0,app_client_lib_browserGlobals__WEBPACK_IMPORTED_MODULE_1__.get)("document", "window");
  if (!G.window.COMMENTS) {
    G.window.COMMENTS = (0,app_client_lib_localStorageObs__WEBPACK_IMPORTED_MODULE_2__.localStorageBoolObs)("feature-comments", Boolean((0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_0__.getGristConfig)().featureComments));
  }
  return G.window.COMMENTS;
}
function HAS_FORMULA_ASSISTANT() {
  return Boolean((0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_0__.getGristConfig)().featureFormulaAssistant);
}
function WHICH_FORMULA_ASSISTANT() {
  return (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_0__.getGristConfig)().assistantService;
}
function PERMITTED_CUSTOM_WIDGETS() {
  const G = (0,app_client_lib_browserGlobals__WEBPACK_IMPORTED_MODULE_1__.get)("document", "window");
  if (!G.window.PERMITTED_CUSTOM_WIDGETS) {
    G.window.PERMITTED_CUSTOM_WIDGETS = (0,app_client_lib_localStorageObs__WEBPACK_IMPORTED_MODULE_2__.localStorageJsonObs)("PERMITTED_CUSTOM_WIDGETS", (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_0__.getGristConfig)().permittedCustomWidgets || []);
  }
  return G.window.PERMITTED_CUSTOM_WIDGETS;
}


/***/ }),

/***/ "./app/client/ui/UserImage.ts":
/*!************************************!*\
  !*** ./app/client/ui/UserImage.ts ***!
  \************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   createUserImage: () => (/* binding */ createUserImage),
/* harmony export */   cssUserImage: () => (/* binding */ cssUserImage),
/* harmony export */   getInitials: () => (/* binding */ getInitials)
/* harmony export */ });
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");



function createUserImage(user, size, ...args) {
  return cssUserImage(cssUserImage.cls("-" + size), ...function* () {
    if (user === "exampleUser") {
      yield [cssUserImage.cls("-example"), cssExampleUserIcon("EyeShow")];
    } else if (!user || user.anonymous) {
      yield cssUserImage.cls("-anon");
    } else {
      if (user.picture) {
        yield cssUserPicture({ src: user.picture }, grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.on("error", (ev, el) => grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.hideElem(el, true)));
      }
      yield grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.style("background-color", pickColor(user));
      const initials = getInitials(user);
      if (initials.length > 1) {
        yield cssUserImage.cls("-reduced");
      }
      yield initials;
    }
  }(), ...args);
}
function getInitials(user) {
  const source = user.name && user.name.trim() || user.email && user.email.trim() || "";
  return source.split(/\s+/, 2).map((p) => p.slice(0, 1)).join("");
}
function pickColor(user) {
  let c = hashCode(user.name + ":" + user.email) % someColors.length;
  if (c < 0) {
    c += someColors.length;
  }
  return someColors[c];
}
function hashCode(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i) | 0;
  }
  return hash;
}
const someColors = [
  "#0B437D",
  "#0074D9",
  "#7FDBFF",
  "#39CCCC",
  "#16DD6D",
  "#2ECC40",
  "#16B378",
  "#EFCC00",
  "#FF851B",
  "#FF4136",
  "#85144b",
  "#F012BE",
  "#B10DC9"
];
const cssUserImage = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("div", `
  position: relative;
  text-align: center;
  text-transform: uppercase;
  user-select: none;
  -moz-user-select: none;
  color: white;
  border-radius: 100px;
  display: flex;
  align-items: center;
  justify-content: center;
  --border-size: 0px;
  width: calc(var(--icon-size, 24px) - var(--border-size));
  height: calc(var(--icon-size, 24px) - var(--border-size));
  line-height: 1em;

  &-small {
    --icon-size: 24px;
    font-size: 13.5px;
    --reduced-font-size: 12px;
  }
  &-medium {
    --icon-size: 32px;
    font-size: 18px;
    --reduced-font-size: 16px;
  }
  &-border {
    --border-size: 2px;
  }
  &-large {
    --icon-size: 40px;
    font-size: 22.5px;
    --reduced-font-size: 20px;
  }

  &-anon {
    border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_0__.colors.slate};
    color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_0__.colors.slate};
  }
  &-anon::before {
    content: "?"
  }
  &-reduced {
    font-size: var(--reduced-font-size);
  }
  &-square {
    border-radius: 0px;
  }
  &-example {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_0__.colors.slate};
    border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_0__.colors.slate};
  }
`);
const cssUserPicture = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("img", `
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: cover;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_0__.theme.menuBg};
  border-radius: inherit;
  box-sizing: content-box;    /* keep the border outside of the size of the image */
`);
const cssExampleUserIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_2__.icon, `
  background-color: white;
  width: 45px;
  height: 45px;
  transform: scaleY(0.75);
`);


/***/ }),

/***/ "./app/client/ui2018/editableLabel.ts":
/*!********************************************!*\
  !*** ./app/client/ui2018/editableLabel.ts ***!
  \********************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   cssLabelText: () => (/* binding */ cssLabelText),
/* harmony export */   cssTextInput: () => (/* binding */ cssTextInput),
/* harmony export */   editableLabel: () => (/* binding */ editableLabel),
/* harmony export */   rawTextInput: () => (/* binding */ rawTextInput),
/* harmony export */   textInput: () => (/* binding */ textInput)
/* harmony export */ });
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");


const noop = __webpack_require__(/*! lodash/noop */ "./node_modules/lodash/noop.js");
const cssWrapper = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("div", `
  position: relative;
  display: inline-block;
`);
const cssLabelText = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)(rawTextInput, `
  /* Reset appearance */
  -webkit-appearance: none;
  -moz-appearance: none;
  padding: 0;
  margin: 0;
  border: none;
  outline: none;

  /* Size is determined by the hidden sizer, so take up 100% of width */
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;

  line-height: inherit;
  font-size: inherit;
  font-family: inherit;
  font-weight: inherit;
  background-color: inherit;
  color: inherit;
`);
const cssTextInput = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("input", `
  outline: none;
  height: 28px;
  border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_0__.theme.inputBorder};
  border-radius: 3px;
  padding: 0 6px;
`);
const cssSizer = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("div", `
  visibility: hidden;
  overflow: visible;
  white-space: pre;

  &:empty:before {
    content: ' ';  /* Don't collapse */
  }
`);
var Status = /* @__PURE__ */ ((Status2) => {
  Status2[Status2["NORMAL"] = 0] = "NORMAL";
  Status2[Status2["EDITING"] = 1] = "EDITING";
  Status2[Status2["SAVING"] = 2] = "SAVING";
  return Status2;
})(Status || {});
function editableLabel(label, options) {
  const { save, args, inputArgs } = options;
  let input;
  let sizer;
  function updateSizer() {
    sizer.textContent = input.value;
  }
  return cssWrapper(sizer = cssSizer(label.get()), input = rawTextInput(label, save, updateSizer, grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.cls(cssLabelText.className), grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.on("focus", () => input.select()), ...inputArgs != null ? inputArgs : []), ...args != null ? args : []);
}
function textInput(label, save, ...args) {
  return rawTextInput(label, save, noop, grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.cls(cssTextInput.className), ...args);
}
function rawTextInput(value, save, onChange, ...args) {
  let status = 0 /* NORMAL */;
  let inputEl;
  const lis = value.addListener((val) => {
    if (status !== 1 /* EDITING */) {
      setValue(val);
    }
  });
  function setValue(val) {
    inputEl.value = val;
    onChange();
  }
  function revertToSaved() {
    setValue(value.get());
    status = 0 /* NORMAL */;
    inputEl.blur();
  }
  async function saveEdit() {
    if (status === 1 /* EDITING */) {
      status = 2 /* SAVING */;
      inputEl.disabled = true;
      try {
        await save(inputEl.value);
      } catch (e) {
      }
      inputEl.disabled = false;
      revertToSaved();
    } else if (status === 0 /* NORMAL */) {
      inputEl.blur();
    }
  }
  return inputEl = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.dom)("input", grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.autoDispose(lis), { type: "text" }, grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.on("input", () => {
    status = 1 /* EDITING */;
    onChange();
  }), grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.on("blur", saveEdit), grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.attr("value", value), grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.onKeyDown({
    Escape: revertToSaved,
    Enter: saveEdit
  }), ...args);
}


/***/ }),

/***/ "./app/common/LocaleCodes.ts":
/*!***********************************!*\
  !*** ./app/common/LocaleCodes.ts ***!
  \***********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   localeCodes: () => (/* binding */ localeCodes)
/* harmony export */ });
const localeCodes = [
  "af-ZA",
  "ak-GH",
  "am-ET",
  "ar-AE",
  "ar-BH",
  "ar-DZ",
  "ar-EG",
  "ar-IN",
  "ar-IQ",
  "ar-JO",
  "ar-KW",
  "ar-LB",
  "ar-LY",
  "ar-MA",
  "ar-OM",
  "ar-QA",
  "ar-SA",
  "ar-SD",
  "ar-SS",
  "ar-SY",
  "ar-TN",
  "ar-YE",
  "as-IN",
  "ast-ES",
  "az-AZ",
  "az-IR",
  "be-BY",
  "bem-ZM",
  "bg-BG",
  "bn-BD",
  "bn-IN",
  "bo-CN",
  "bo-IN",
  "br-FR",
  "brx-IN",
  "bs-BA",
  "ca-AD",
  "ca-ES",
  "ca-FR",
  "ca-IT",
  "ce-RU",
  "chr-US",
  "ckb-IQ",
  "cs-CZ",
  "cy-GB",
  "da-DK",
  "de-AT",
  "de-BE",
  "de-CH",
  "de-DE",
  "de-IT",
  "de-LI",
  "de-LU",
  "doi-IN",
  "dz-BT",
  "el-CY",
  "el-GR",
  "en-AG",
  "en-AU",
  "en-BW",
  "en-CA",
  "en-DK",
  "en-GB",
  "en-HK",
  "en-IE",
  "en-IL",
  "en-IN",
  "en-NG",
  "en-NZ",
  "en-PH",
  "en-SC",
  "en-SG",
  "en-US",
  "en-ZA",
  "en-ZM",
  "en-ZW",
  "es-AR",
  "es-BO",
  "es-CL",
  "es-CO",
  "es-CR",
  "es-CU",
  "es-DO",
  "es-EC",
  "es-ES",
  "es-GT",
  "es-HN",
  "es-MX",
  "es-NI",
  "es-PA",
  "es-PE",
  "es-PR",
  "es-PY",
  "es-SV",
  "es-US",
  "es-UY",
  "es-VE",
  "et-EE",
  "eu-ES",
  "fa-IR",
  "ff-SN",
  "fi-FI",
  "fil-PH",
  "fo-FO",
  "fr-BE",
  "fr-CA",
  "fr-CH",
  "fr-FR",
  "fr-LU",
  "fur-IT",
  "fy-DE",
  "fy-NL",
  "ga-IE",
  "gd-GB",
  "gl-ES",
  "gu-IN",
  "gv-GB",
  "ha-NG",
  "he-IL",
  "hi-IN",
  "hr-HR",
  "hsb-DE",
  "hu-HU",
  "hy-AM",
  "ia-FR",
  "id-ID",
  "ig-NG",
  "is-IS",
  "it-CH",
  "it-IT",
  "ja-JP",
  "kab-DZ",
  "ka-GE",
  "kk-KZ",
  "kl-GL",
  "km-KH",
  "kn-IN",
  "kok-IN",
  "ko-KR",
  "ks-IN",
  "ku-TR",
  "kw-GB",
  "ky-KG",
  "lb-LU",
  "lg-UG",
  "ln-CD",
  "lo-LA",
  "lt-LT",
  "lv-LV",
  "mai-IN",
  "mai-NP",
  "mfe-MU",
  "mg-MG",
  "mi-NZ",
  "mk-MK",
  "ml-IN",
  "mni-IN",
  "mn-MN",
  "mr-IN",
  "ms-MY",
  "mt-MT",
  "my-MM",
  "ne-NP",
  "nl-AW",
  "nl-BE",
  "nl-NL",
  "nn-NO",
  "om-ET",
  "om-KE",
  "or-IN",
  "os-RU",
  "pa-IN",
  "pa-PK",
  "pl-PL",
  "ps-AF",
  "pt-BR",
  "pt-PT",
  "ro-RO",
  "ru-RU",
  "ru-UA",
  "rw-RW",
  "sa-IN",
  "sat-IN",
  "sd-IN",
  "se-NO",
  "si-LK",
  "sk-SK",
  "sl-SI",
  "so-DJ",
  "so-ET",
  "so-KE",
  "so-SO",
  "sq-AL",
  "sq-MK",
  "sr-ME",
  "sr-RS",
  "sv-FI",
  "sv-SE",
  "sw-KE",
  "sw-TZ",
  "ta-IN",
  "ta-LK",
  "te-IN",
  "tg-TJ",
  "th-TH",
  "ti-ER",
  "ti-ET",
  "tk-TM",
  "to-TO",
  "tr-CY",
  "tr-TR",
  "tt-RU",
  "ug-CN",
  "uk-UA",
  "ur-IN",
  "ur-PK",
  "uz-UZ",
  "vi-VN",
  "wae-CH",
  "wo-SN",
  "xh-ZA",
  "yi-US",
  "yo-NG",
  "yue-HK",
  "zh-CN",
  "zh-HK",
  "zh-SG",
  "zh-TW",
  "zu-ZA"
];


/***/ }),

/***/ "./app/common/Locales.ts":
/*!*******************************!*\
  !*** ./app/common/Locales.ts ***!
  \*******************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   currencies: () => (/* binding */ currencies),
/* harmony export */   getCountryCode: () => (/* binding */ getCountryCode),
/* harmony export */   getCurrency: () => (/* binding */ getCurrency),
/* harmony export */   locales: () => (/* binding */ locales)
/* harmony export */ });
/* harmony import */ var locale_currency_map__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! locale-currency/map */ "./node_modules/locale-currency/map.js");
/* harmony import */ var locale_currency_map__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(locale_currency_map__WEBPACK_IMPORTED_MODULE_0__);
/* harmony import */ var locale_currency__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! locale-currency */ "./node_modules/locale-currency/index.js");
/* harmony import */ var app_common_gutil__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/common/gutil */ "./app/common/gutil.ts");
/* harmony import */ var app_common_LocaleCodes__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/common/LocaleCodes */ "./app/common/LocaleCodes.ts");




const DEFAULT_CURRENCY = "USD";
let locales;
try {
  const regionDisplay = new Intl.DisplayNames("en", { type: "region" });
  const languageDisplay = new Intl.DisplayNames("en", { type: "language" });
  const display = (code) => {
    try {
      const locale = new Intl.Locale(code);
      const regionName = regionDisplay.of(locale.region);
      const languageName = languageDisplay.of(locale.language);
      return `${regionName} (${languageName})`;
    } catch (ex) {
      return code;
    }
  };
  locales = Intl.DisplayNames.supportedLocalesOf(app_common_LocaleCodes__WEBPACK_IMPORTED_MODULE_3__.localeCodes).map((code) => {
    return { name: display(code), code };
  });
} catch (e) {
  locales = app_common_LocaleCodes__WEBPACK_IMPORTED_MODULE_3__.localeCodes.map((code) => ({ name: code, code }));
}
let currencies;
locale_currency_map__WEBPACK_IMPORTED_MODULE_0__.SS = "SSP";
locale_currency_map__WEBPACK_IMPORTED_MODULE_0__.XK = "EUR";
const currenciesCodes = Object.values(locale_currency_map__WEBPACK_IMPORTED_MODULE_0__);
function getCurrency(code) {
  const currency = locale_currency__WEBPACK_IMPORTED_MODULE_1__.getCurrency(code != null ? code : "en-US");
  return currency != null ? currency : DEFAULT_CURRENCY;
}
try {
  const currencyDisplay = new Intl.DisplayNames("en", { type: "currency" });
  currencies = [...new Set(currenciesCodes)].map((code) => {
    return { name: currencyDisplay.of(code), code };
  });
} catch (e) {
  currencies = [...new Set(currenciesCodes)].map((code) => {
    return { name: code, code };
  });
}
currencies = [...currencies].sort((a, b) => (0,app_common_gutil__WEBPACK_IMPORTED_MODULE_2__.nativeCompare)(a.code, b.code));
function getCountryCode(locale) {
  var _a;
  if (locale === "en") {
    return "US";
  }
  let countryCode = locale.split(/[-_]/)[1];
  if (countryCode) {
    return countryCode.toUpperCase();
  }
  countryCode = (_a = {
    "uk": "UA"
  }[locale]) != null ? _a : locale.toUpperCase();
  if (app_common_LocaleCodes__WEBPACK_IMPORTED_MODULE_3__.localeCodes.map((code) => code.split(/[-_]/)[1]).includes(countryCode)) {
    return countryCode;
  }
  return null;
}


/***/ }),

/***/ "./app/common/csvFormat.ts":
/*!*********************************!*\
  !*** ./app/common/csvFormat.ts ***!
  \*********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   csvDecodeCell: () => (/* binding */ csvDecodeCell),
/* harmony export */   csvDecodeRow: () => (/* binding */ csvDecodeRow),
/* harmony export */   csvEncodeCell: () => (/* binding */ csvEncodeCell),
/* harmony export */   csvEncodeRow: () => (/* binding */ csvEncodeRow)
/* harmony export */ });
function csvEncodeRow(values, options = {}) {
  return values.map(csvEncodeCell).join(options.prettier ? ", " : ",");
}
function csvDecodeRow(text) {
  const parts = text.split(/((?:(?:"[^"]*")|[^,])*)/);
  const main = parts.filter((v, idx) => idx % 2).map(csvDecodeCell);
  if (parts[0]) {
    main.unshift("");
  }
  if (parts[parts.length - 1]) {
    main.push("");
  }
  return main;
}
function csvEncodeCell(value) {
  return /[,\r\n"]|^\s|\s$/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}
function csvDecodeCell(value) {
  return value.trim().replace(/^"|"$/g, "").replace(/""/g, '"');
}


/***/ })

}]);
//# sourceMappingURL=app_client_lib_TokenField_ts-app_client_models_features_ts-app_client_ui_UserImage_ts-app_cli-361276.bundle.js.map