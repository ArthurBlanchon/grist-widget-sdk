(self["webpackChunkgristy"] = self["webpackChunkgristy"] || []).push([["app_client_exposeModulesForTests_js"],{

/***/ "./app/client/lib/loadScript.ts":
/*!**************************************!*\
  !*** ./app/client/lib/loadScript.ts ***!
  \**************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   loadCssFile: () => (/* binding */ loadCssFile),
/* harmony export */   loadScript: () => (/* binding */ loadScript)
/* harmony export */ });
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");

function loadScript(url) {
  return new Promise((resolve, reject) => {
    const script = (0,grainjs__WEBPACK_IMPORTED_MODULE_0__.dom)("script", { type: "text/javascript", src: url, crossorigin: "anonymous" });
    document.head.appendChild(Object.assign(script, { onload: resolve, onerror: reject }));
  });
}
function loadCssFile(url) {
  return new Promise((resolve, reject) => {
    const link = (0,grainjs__WEBPACK_IMPORTED_MODULE_0__.dom)("link", { rel: "stylesheet", href: url });
    document.head.appendChild(Object.assign(link, { onload: resolve, onerror: reject }));
  });
}


/***/ }),

/***/ "./app/client/exposeModulesForTests.js":
/*!*********************************************!*\
  !*** ./app/client/exposeModulesForTests.js ***!
  \*********************************************/
/***/ ((__unused_webpack_module, __unused_webpack_exports, __webpack_require__) => {

Object.assign(window.exposedModules, {
  dom: __webpack_require__(/*! ./lib/dom */ "./app/client/lib/dom.js"),
  grainjs: __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js"),
  ko: __webpack_require__(/*! knockout */ "./node_modules/knockout/build/output/knockout-latest.js"),
  moment: __webpack_require__(/*! moment-timezone */ "./node_modules/moment-timezone/index.js"),
  Comm: __webpack_require__(/*! app/client/components/Comm */ "../ext/app/server/lib/CommStub.ts"),
  loadScript: __webpack_require__(/*! ./lib/loadScript */ "./app/client/lib/loadScript.ts"),
  ConnectState: __webpack_require__(/*! ./models/ConnectState */ "./app/client/models/ConnectState.ts")
});


/***/ })

}]);
//# sourceMappingURL=app_client_exposeModulesForTests_js.bundle.js.map