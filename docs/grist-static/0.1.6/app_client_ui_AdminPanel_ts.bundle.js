"use strict";
(self["webpackChunkgristy"] = self["webpackChunkgristy"] || []).push([["app_client_ui_AdminPanel_ts"],{

/***/ "./app/client/lib/markdown.ts":
/*!************************************!*\
  !*** ./app/client/lib/markdown.ts ***!
  \************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   markdown: () => (/* binding */ markdown)
/* harmony export */ });
/* harmony import */ var app_client_ui_sanitizeHTML__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/ui/sanitizeHTML */ "./app/client/ui/sanitizeHTML.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var marked__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! marked */ "./node_modules/marked/lib/marked.esm.js");



function markdown(markdownObs) {
  return (elem) => (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.subscribeElem)(elem, markdownObs, (value) => setMarkdownValue(elem, value));
}
function setMarkdownValue(elem, markdownValue) {
  elem.innerHTML = (0,app_client_ui_sanitizeHTML__WEBPACK_IMPORTED_MODULE_0__.sanitizeHTML)((0,marked__WEBPACK_IMPORTED_MODULE_2__.marked)(markdownValue, { async: false }));
}


/***/ }),

/***/ "./app/client/lib/timeUtils.ts":
/*!*************************************!*\
  !*** ./app/client/lib/timeUtils.ts ***!
  \*************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   getTimeFromNow: () => (/* binding */ getTimeFromNow)
/* harmony export */ });
/* harmony import */ var moment__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! moment */ "./node_modules/moment/moment.js");
/* harmony import */ var moment__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(moment__WEBPACK_IMPORTED_MODULE_0__);

function getTimeFromNow(isoOrTimestamp) {
  const time = moment__WEBPACK_IMPORTED_MODULE_0___default().utc(isoOrTimestamp);
  const now = moment__WEBPACK_IMPORTED_MODULE_0___default()();
  const diff = now.diff(time, "s");
  if (diff < 0 && diff > -60) {
    return now.fromNow();
  }
  return time.fromNow();
}


/***/ }),

/***/ "./app/client/models/AdminChecks.ts":
/*!******************************************!*\
  !*** ./app/client/models/AdminChecks.ts ***!
  \******************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AdminCheckRunner: () => (/* binding */ AdminCheckRunner),
/* harmony export */   AdminChecks: () => (/* binding */ AdminChecks),
/* harmony export */   probeDetails: () => (/* binding */ probeDetails)
/* harmony export */ });
/* harmony import */ var app_client_models_errors__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/models/errors */ "./app/client/models/errors.ts");
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");



class AdminChecks {
  constructor(_parent, _installAPI) {
    this._parent = _parent;
    this._installAPI = _installAPI;
    this.probes = grainjs__WEBPACK_IMPORTED_MODULE_2__.Observable.create(_parent, []);
    this._results = /* @__PURE__ */ new Map();
    this._requests = /* @__PURE__ */ new Map();
  }
  async fetchAvailableChecks() {
    const config = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_1__.getGristConfig)();
    const errMessage = config.errMessage;
    if (!errMessage) {
      const _probes = await this._installAPI.getChecks().catch(app_client_models_errors__WEBPACK_IMPORTED_MODULE_0__.reportError);
      if (!this._parent.isDisposed()) {
        this.probes.set(_probes ? _probes.probes : []);
      }
      return _probes;
    }
    return [];
  }
  requestCheck(probe) {
    const { id } = probe;
    let result = this._results.get(id);
    if (!result) {
      result = grainjs__WEBPACK_IMPORTED_MODULE_2__.Observable.create(this._parent, { status: "none" });
      this._results.set(id, result);
    }
    let request = this._requests.get(id);
    if (!request) {
      request = new AdminCheckRunner(this._installAPI, id, this._results, this._parent);
      this._requests.set(id, request);
    }
    request.start();
    return {
      probe,
      result,
      details: probeDetails[id]
    };
  }
  requestCheckById(use, id) {
    const probe = use(this.probes).find((p) => p.id === id);
    if (!probe) {
      return;
    }
    return this.requestCheck(probe);
  }
}
class AdminCheckRunner {
  constructor(_installAPI, id, results, parent) {
    this._installAPI = _installAPI;
    this.id = id;
    this.results = results;
    this.parent = parent;
    this._installAPI.runCheck(id).then((result) => {
      if (parent.isDisposed()) {
        return;
      }
      const ob = results.get(id);
      if (ob) {
        ob.set(result);
      }
    }).catch((e) => console.error(e));
  }
  start() {
    let result = this.results.get(this.id);
    if (!result) {
      result = grainjs__WEBPACK_IMPORTED_MODULE_2__.Observable.create(this.parent, { status: "none" });
      this.results.set(this.id, result);
    }
  }
}
const probeDetails = {
  "boot-page": {
    info: `
This boot page should not be too easy to access. Either turn
it off when configuration is ok (by unsetting GRIST_BOOT_KEY)
or make GRIST_BOOT_KEY long and cryptographically secure.
`
  },
  "health-check": {
    info: `
Grist has a small built-in health check often used when running
it as a container.
`
  },
  "host-header": {
    info: `
Requests arriving to Grist should have an accurate Host
header. This is essential when GRIST_SERVE_SAME_ORIGIN
is set.
`
  },
  "sandboxing": {
    info: `
Grist allows for very powerful formulas, using Python.
We recommend setting the environment variable
GRIST_SANDBOX_FLAVOR to gvisor if your hardware
supports it (most will), to run formulas in each document
within a sandbox isolated from other documents and isolated
from the network.
`
  },
  "system-user": {
    info: `
It is good practice not to run Grist as the root user.
`
  },
  "reachable": {
    info: `
The main page of Grist should be available.
`
  },
  "websockets": {
    info: `
Websocket connections need HTTP 1.1 and the ability to pass a few
extra headers in order to work. Sometimes a reverse proxy can
interfere with these requirements.
`
  }
};


/***/ }),

/***/ "./app/client/models/ToggleEnterpriseModel.ts":
/*!****************************************************!*\
  !*** ./app/client/models/ToggleEnterpriseModel.ts ***!
  \****************************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   ToggleEnterpriseModel: () => (/* binding */ ToggleEnterpriseModel)
/* harmony export */ });
/* harmony import */ var app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/models/AppModel */ "./app/client/models/AppModel.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var app_common_ConfigAPI__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/common/ConfigAPI */ "./app/common/ConfigAPI.ts");
/* harmony import */ var app_common_delay__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/common/delay */ "./app/common/delay.ts");




class ToggleEnterpriseModel extends grainjs__WEBPACK_IMPORTED_MODULE_1__.Disposable {
  constructor() {
    super(...arguments);
    this.edition = grainjs__WEBPACK_IMPORTED_MODULE_1__.Observable.create(this, null);
    this._configAPI = new app_common_ConfigAPI__WEBPACK_IMPORTED_MODULE_2__.ConfigAPI((0,app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_0__.getHomeUrl)());
  }
  async fetchEnterpriseToggle() {
    const edition = await this._configAPI.getValue("edition");
    this.edition.set(edition);
  }
  async updateEnterpriseToggle(edition) {
    await retryOnNetworkError(() => this._configAPI.setValue({ edition }));
    this.edition.set(edition);
    await retryOnNetworkError(() => this._configAPI.restartServer());
  }
}
const reconnectIntervals = [1e3, 1e3, 2e3, 5e3, 1e4];
async function retryOnNetworkError(func) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await func();
    } catch (err) {
      if (err.name !== "TypeError" && err.name !== "NetworkError") {
        throw err;
      }
      if (attempt >= reconnectIntervals.length) {
        throw err;
      }
      const reconnectTimeout = reconnectIntervals[attempt];
      console.warn(`Call to ${func.name} failed, will retry in ${reconnectTimeout} ms`, err);
      await (0,app_common_delay__WEBPACK_IMPORTED_MODULE_3__.delay)(reconnectTimeout);
    }
  }
}


/***/ }),

/***/ "./app/client/ui/AdminPanel.ts":
/*!*************************************!*\
  !*** ./app/client/ui/AdminPanel.ts ***!
  \*************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AdminPanel: () => (/* binding */ AdminPanel),
/* harmony export */   cssDangerText: () => (/* binding */ cssDangerText),
/* harmony export */   cssLabel: () => (/* binding */ cssLabel),
/* harmony export */   cssValueLabel: () => (/* binding */ cssValueLabel)
/* harmony export */ });
/* harmony import */ var app_client_components_Banners__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/components/Banners */ "./stubs/app/client/components/Banners.ts");
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_lib_localStorageObs__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/lib/localStorageObs */ "./app/client/lib/localStorageObs.ts");
/* harmony import */ var app_client_lib_timeUtils__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/lib/timeUtils */ "./app/client/lib/timeUtils.ts");
/* harmony import */ var app_client_models_AdminChecks__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/models/AdminChecks */ "./app/client/models/AdminChecks.ts");
/* harmony import */ var app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/models/AppModel */ "./app/client/models/AppModel.ts");
/* harmony import */ var app_client_models_AuditLogsModel__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/client/models/AuditLogsModel */ "./app/client/models/AuditLogsModel.ts");
/* harmony import */ var app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/client/models/gristUrlState */ "./app/client/models/gristUrlState.ts");
/* harmony import */ var app_client_ui_AppHeader__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! app/client/ui/AppHeader */ "./app/client/ui/AppHeader.ts");
/* harmony import */ var app_client_ui_AuditLogStreamingConfig__WEBPACK_IMPORTED_MODULE_9__ = __webpack_require__(/*! app/client/ui/AuditLogStreamingConfig */ "./app/client/ui/AuditLogStreamingConfig.ts");
/* harmony import */ var app_client_ui_ConfigsAPI__WEBPACK_IMPORTED_MODULE_10__ = __webpack_require__(/*! app/client/ui/ConfigsAPI */ "./app/client/ui/ConfigsAPI.ts");
/* harmony import */ var app_client_ui_LeftPanelCommon__WEBPACK_IMPORTED_MODULE_11__ = __webpack_require__(/*! app/client/ui/LeftPanelCommon */ "./app/client/ui/LeftPanelCommon.ts");
/* harmony import */ var app_client_ui_PagePanels__WEBPACK_IMPORTED_MODULE_12__ = __webpack_require__(/*! app/client/ui/PagePanels */ "./app/client/ui/PagePanels.ts");
/* harmony import */ var app_client_ui_SupportGristPage__WEBPACK_IMPORTED_MODULE_13__ = __webpack_require__(/*! app/client/ui/SupportGristPage */ "./app/client/ui/SupportGristPage.ts");
/* harmony import */ var app_client_ui_ToggleEnterpriseWidget__WEBPACK_IMPORTED_MODULE_14__ = __webpack_require__(/*! app/client/ui/ToggleEnterpriseWidget */ "./app/client/ui/ToggleEnterpriseWidget.ts");
/* harmony import */ var app_client_ui_TopBar__WEBPACK_IMPORTED_MODULE_15__ = __webpack_require__(/*! app/client/ui/TopBar */ "./app/client/ui/TopBar.ts");
/* harmony import */ var app_client_ui2018_breadcrumbs__WEBPACK_IMPORTED_MODULE_16__ = __webpack_require__(/*! app/client/ui2018/breadcrumbs */ "./app/client/ui2018/breadcrumbs.ts");
/* harmony import */ var app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_17__ = __webpack_require__(/*! app/client/ui2018/buttons */ "./app/client/ui2018/buttons.ts");
/* harmony import */ var app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_18__ = __webpack_require__(/*! app/client/ui2018/checkbox */ "./app/client/ui2018/checkbox.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_20__ = __webpack_require__(/*! app/client/ui2018/links */ "./app/client/ui2018/links.ts");
/* harmony import */ var app_common_gristUrls__WEBPACK_IMPORTED_MODULE_21__ = __webpack_require__(/*! app/common/gristUrls */ "./app/common/gristUrls.ts");
/* harmony import */ var app_common_InstallAPI__WEBPACK_IMPORTED_MODULE_22__ = __webpack_require__(/*! app/common/InstallAPI */ "./app/common/InstallAPI.ts");
/* harmony import */ var app_common_SortFunc__WEBPACK_IMPORTED_MODULE_23__ = __webpack_require__(/*! app/common/SortFunc */ "./app/common/SortFunc.ts");
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_24__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");
/* harmony import */ var app_common_version__WEBPACK_IMPORTED_MODULE_25__ = __webpack_require__(/*! app/common/version */ "./stubs/app/common/version.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_26__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__ = __webpack_require__(/*! app/client/ui/AdminPanelCss */ "./app/client/ui/AdminPanelCss.ts");
/* harmony import */ var app_client_ui_AdminPanelName__WEBPACK_IMPORTED_MODULE_28__ = __webpack_require__(/*! app/client/ui/AdminPanelName */ "./app/client/ui/AdminPanelName.ts");
/* harmony import */ var app_client_ui_ActivationPage__WEBPACK_IMPORTED_MODULE_29__ = __webpack_require__(/*! app/client/ui/ActivationPage */ "./stubs/app/client/ui/ActivationPage.ts");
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






























const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_1__.makeT)("AdminPanel");
class AdminPanel extends grainjs__WEBPACK_IMPORTED_MODULE_26__.Disposable {
  constructor(_appModel) {
    super();
    this._appModel = _appModel;
    this._supportGrist = app_client_ui_SupportGristPage__WEBPACK_IMPORTED_MODULE_13__.SupportGristPage.create(this, this._appModel);
    this._toggleEnterprise = app_client_ui_ToggleEnterpriseWidget__WEBPACK_IMPORTED_MODULE_14__.ToggleEnterpriseWidget.create(this);
    this._installAPI = new app_common_InstallAPI__WEBPACK_IMPORTED_MODULE_22__.InstallAPIImpl((0,app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_5__.getHomeUrl)());
    document.title = (0,app_client_ui_AdminPanelName__WEBPACK_IMPORTED_MODULE_28__.getAdminPanelName)() + (0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_21__.getPageTitleSuffix)((0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_24__.getGristConfig)());
    this._checks = new app_client_models_AdminChecks__WEBPACK_IMPORTED_MODULE_4__.AdminChecks(this, this._installAPI);
  }
  buildDom() {
    this._checks.fetchAvailableChecks().catch((err) => {
      (0,app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_5__.reportError)(err);
    });
    const panelOpen = grainjs__WEBPACK_IMPORTED_MODULE_26__.Observable.create(this, false);
    return (0,app_client_ui_PagePanels__WEBPACK_IMPORTED_MODULE_12__.pagePanels)({
      leftPanel: {
        panelWidth: grainjs__WEBPACK_IMPORTED_MODULE_26__.Observable.create(this, 240),
        panelOpen,
        hideOpener: true,
        header: grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AppHeader__WEBPACK_IMPORTED_MODULE_8__.AppHeader, this._appModel),
        content: (0,app_client_ui_LeftPanelCommon__WEBPACK_IMPORTED_MODULE_11__.leftPanelBasic)(this._appModel, panelOpen)
      },
      headerMain: this._buildMainHeader(),
      contentTop: (0,app_client_components_Banners__WEBPACK_IMPORTED_MODULE_0__.buildHomeBanners)(this._appModel),
      contentMain: grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(this._buildMainContent.bind(this))
    });
  }
  _buildMainHeader() {
    return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.frag((0,app_client_ui2018_breadcrumbs__WEBPACK_IMPORTED_MODULE_16__.cssBreadcrumbs)({ style: "margin-left: 16px;" }, (0,app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_20__.cssLink)((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_7__.urlState)().setLinkUrl({}), t("Home")), (0,app_client_ui2018_breadcrumbs__WEBPACK_IMPORTED_MODULE_16__.separator)(" / "), (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("span", (0,app_client_ui_AdminPanelName__WEBPACK_IMPORTED_MODULE_28__.getAdminPanelName)())), (0,app_client_ui_TopBar__WEBPACK_IMPORTED_MODULE_15__.createTopBarHome)(this._appModel));
  }
  _buildMainContent(owner) {
    return cssPageContainer(grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.cls("clipboard"), { tabIndex: "-1" }, grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.maybe(this._checks.probes, (probes) => {
      return probes.length > 0 ? this._buildMainContentForAdmin(owner) : this._buildMainContentForOthers(owner);
    }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.testId)("admin-panel"));
  }
  _buildMainContentForOthers(owner) {
    const exampleKey = _longCodeForExample();
    return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSection, t("Administrator Panel Unavailable"), [
      (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("p", t(`You do not have access to the administrator panel.
Please log in as an administrator.`)),
      (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("p", t(`Or, as a fallback, you can set: {{bootKey}} in the environment and visit: {{url}}`, {
        bootKey: (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("pre", `GRIST_BOOT_KEY=${exampleKey}`),
        url: (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("pre", `/admin?boot-key=${exampleKey}`)
      })),
      (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.testId)("admin-panel-error")
    ]);
  }
  _buildMainContentForAdmin(owner) {
    return [
      grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSection, t("Support Grist"), [
        grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
          id: "telemetry",
          name: t("Telemetry"),
          description: t("Help us make Grist better"),
          value: grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.HidableToggle, this._supportGrist.getTelemetryOptInObservable()),
          expandedContent: this._supportGrist.buildTelemetrySection()
        }),
        grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
          id: "sponsor",
          name: t("Sponsor"),
          description: t("Support Grist Labs on GitHub"),
          value: this._supportGrist.buildSponsorshipSmallButton(),
          expandedContent: this._supportGrist.buildSponsorshipSection()
        })
      ]),
      grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSection, t("Security Settings"), [
        grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
          id: "sandboxing",
          name: t("Sandboxing"),
          description: t("Sandbox settings for data engine"),
          value: this._buildSandboxingDisplay(owner),
          expandedContent: this._buildSandboxingNotice()
        }),
        grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
          id: "authentication",
          name: t("Authentication"),
          description: t("Current authentication method"),
          value: this._buildAuthenticationDisplay(owner),
          expandedContent: this._buildAuthenticationNotice(owner)
        }),
        grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
          id: "session",
          name: t("Session Secret"),
          description: t("Key to sign sessions with"),
          value: this._buildSessionSecretDisplay(owner),
          expandedContent: this._buildSessionSecretNotice(owner)
        })
      ]),
      this._buildAuditLogsSection(),
      grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSection, t("Version"), [
        grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
          id: "version",
          name: t("Current"),
          description: t("Current version of Grist"),
          value: cssValueLabel(`Version ${app_common_version__WEBPACK_IMPORTED_MODULE_25__.version}`)
        }),
        this._maybeAddEnterpriseToggle(),
        this._buildUpdates(owner)
      ]),
      grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSection, t("Self Checks"), [
        this._buildProbeItems(owner, {
          showRedundant: false,
          showNovel: true
        }),
        grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
          id: "probe-other",
          name: "more...",
          description: "",
          value: "",
          expandedContent: this._buildProbeItems(owner, {
            showRedundant: true,
            showNovel: false
          })
        })
      ])
    ];
  }
  _maybeAddEnterpriseToggle() {
    if (!(0,app_client_ui_ActivationPage__WEBPACK_IMPORTED_MODULE_29__.showEnterpriseToggle)()) {
      return null;
    }
    return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
      id: "enterprise",
      name: t("Enterprise"),
      description: t("Enable Grist Enterprise"),
      value: grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.HidableToggle, this._toggleEnterprise.getEnterpriseToggleObservable()),
      expandedContent: this._toggleEnterprise.buildEnterpriseSection()
    });
  }
  _buildSandboxingDisplay(owner) {
    return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.domComputed((use) => {
      const req = this._checks.requestCheckById(use, "sandboxing");
      const result = req ? use(req.result) : void 0;
      const success = (result == null ? void 0 : result.status) === "success";
      const details = result == null ? void 0 : result.details;
      if (!details) {
        return cssValueLabel((result == null ? void 0 : result.status) ? t("unknown") : t("checking"));
      }
      const flavor = details.flavor;
      const configured = details.configured;
      return cssValueLabel(configured ? success ? cssHappyText(t("OK") + `: ${flavor}`) : cssErrorText(t("Error") + `: ${flavor}`) : cssErrorText(t("unconfigured")));
    });
  }
  _buildSandboxingNotice() {
    return [
      app_client_models_AdminChecks__WEBPACK_IMPORTED_MODULE_4__.probeDetails["sandboxing"].info,
      (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("div", { style: "margin-top: 8px" }, (0,app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_20__.cssLink)({ href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_21__.commonUrls.helpSandboxing, target: "_blank" }, t("Learn more.")))
    ];
  }
  _buildAuthenticationDisplay(owner) {
    return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.domComputed((use) => {
      const req = this._checks.requestCheckById(use, "authentication");
      const result = req ? use(req.result) : void 0;
      if (!result) {
        return cssValueLabel(cssErrorText("unavailable"));
      }
      const { status, details } = result;
      const success = status === "success";
      const loginSystemId = details == null ? void 0 : details.loginSystemId;
      if (!success || !loginSystemId) {
        return cssValueLabel(cssErrorText("auth error"));
      }
      if (loginSystemId === "no-logins") {
        return cssValueLabel(cssDangerText("no authentication"));
      }
      return cssValueLabel(cssHappyText(loginSystemId));
    });
  }
  _buildAuthenticationNotice(owner) {
    return t("Grist allows different types of authentication to be configured, including SAML and OIDC. We recommend enabling one of these if Grist is accessible over the network or being made available to multiple people.");
  }
  _buildSessionSecretDisplay(owner) {
    return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.domComputed((use) => {
      const req = this._checks.requestCheckById(use, "session-secret");
      const result = req ? use(req.result) : void 0;
      if ((result == null ? void 0 : result.status) === "warning") {
        return cssValueLabel(cssDangerText("default"));
      }
      return cssValueLabel(cssHappyText("configured"));
    });
  }
  _buildSessionSecretNotice(owner) {
    return t("Grist signs user session cookies with a secret key. Please set this key via the environment variable GRIST_SESSION_SECRET. Grist falls back to a hard-coded default when it is not set. We may remove this notice in the future as session IDs generated since v1.1.16 are inherently cryptographically secure.");
  }
  _buildUpdates(owner) {
    let State;
    ((State2) => {
      State2[State2["NEVER"] = 0] = "NEVER";
      State2[State2["STALE"] = 1] = "STALE";
      State2[State2["CHECKING"] = 2] = "CHECKING";
      State2[State2["CURRENT"] = 3] = "CURRENT";
      State2[State2["AVAILABLE"] = 4] = "AVAILABLE";
      State2[State2["ERROR"] = 5] = "ERROR";
    })(State || (State = {}));
    const defaultValue = {
      onLoad: false,
      lastCheckDate: null,
      lastVersion: null
    };
    const prop = (key) => {
      const computed = grainjs__WEBPACK_IMPORTED_MODULE_26__.Computed.create(owner, (use) => use(settings)[key]);
      computed.onWrite((val) => settings.set(__spreadProps(__spreadValues({}, settings.get()), { [key]: val })));
      return computed;
    };
    const settings = owner.autoDispose((0,app_client_lib_localStorageObs__WEBPACK_IMPORTED_MODULE_2__.localStorageJsonObs)("new-version-check", defaultValue));
    const onLoad = prop("onLoad");
    const latestVersion = prop("lastVersion");
    const lastCheckDate = prop("lastCheckDate");
    const comparison = grainjs__WEBPACK_IMPORTED_MODULE_26__.Computed.create(owner, (use) => {
      const versions = [app_common_version__WEBPACK_IMPORTED_MODULE_25__.version, use(latestVersion)];
      if (!versions[1]) {
        return null;
      }
      versions.sort(app_common_SortFunc__WEBPACK_IMPORTED_MODULE_23__.naturalCompare).reverse();
      if (versions[0] === app_common_version__WEBPACK_IMPORTED_MODULE_25__.version) {
        return "old";
      } else {
        return "new";
      }
    });
    const state = grainjs__WEBPACK_IMPORTED_MODULE_26__.Observable.create(owner, 0 /* NEVER */);
    let backgroundTask = null;
    let releaseURL = "https://github.com/gristlabs/grist-core/releases";
    const actions = {
      checkForUpdates: async () => {
        state.set(2 /* CHECKING */);
        latestVersion.set(null);
        const controller = new AbortController();
        backgroundTask = {
          dispose() {
            if (controller.signal.aborted) {
              return;
            }
            backgroundTask = null;
            controller.abort();
          }
        };
        owner.autoDispose(backgroundTask);
        try {
          const result = await this._installAPI.checkUpdates();
          if (controller.signal.aborted) {
            return;
          }
          actions.gotLatestVersion(result);
        } catch (err) {
          if (controller.signal.aborted) {
            return;
          }
          state.set(5 /* ERROR */);
          (0,app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_5__.reportError)(err);
        }
      },
      disableAutoCheck: () => {
        backgroundTask == null ? void 0 : backgroundTask.dispose();
        backgroundTask = null;
        onLoad.set(false);
      },
      enableAutoCheck: () => {
        onLoad.set(true);
        if (state.get() !== 2 /* CHECKING */ && state.get() !== 4 /* AVAILABLE */) {
          actions.checkForUpdates().catch(app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_5__.reportError);
        }
      },
      gotLatestVersion: (data) => {
        lastCheckDate.set(Date.now());
        latestVersion.set(data.latestVersion);
        releaseURL = data.updateURL || releaseURL;
        const result = comparison.get();
        switch (result) {
          case "old":
            state.set(3 /* CURRENT */);
            break;
          case "new":
            state.set(4 /* AVAILABLE */);
            break;
          default:
            state.set(5 /* ERROR */);
            break;
        }
      }
    };
    const description = grainjs__WEBPACK_IMPORTED_MODULE_26__.Computed.create(owner, (use) => {
      switch (use(state)) {
        case 0 /* NEVER */:
          return t("No information available");
        case 2 /* CHECKING */:
          return "\u231B " + t("Checking for updates...");
        case 3 /* CURRENT */:
          return "\u2705 " + t("Grist is up to date");
        case 4 /* AVAILABLE */:
          return t("Newer version available");
        case 5 /* ERROR */:
          return "\u274C " + t("Error checking for updates");
        case 1 /* STALE */: {
          const lastCheck = use(lastCheckDate);
          return t("Last checked {{time}}", { time: lastCheck ? (0,app_client_lib_timeUtils__WEBPACK_IMPORTED_MODULE_3__.getTimeFromNow)(lastCheck) : "n/a" });
        }
      }
    });
    if (onLoad.get()) {
      actions.checkForUpdates().catch(app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_5__.reportError);
    } else {
      if (comparison.get() === "new") {
        state.set(4 /* AVAILABLE */);
      } else if (comparison.get() === "old") {
        state.set(1 /* STALE */);
      } else {
        state.set(0 /* NEVER */);
      }
    }
    const enabledController = grainjs__WEBPACK_IMPORTED_MODULE_26__.Computed.create(owner, (use) => use(onLoad));
    enabledController.onWrite((val) => {
      if (val) {
        actions.enableAutoCheck();
      } else {
        actions.disableAutoCheck();
      }
    });
    const upperCheckNowVisible = grainjs__WEBPACK_IMPORTED_MODULE_26__.Computed.create(owner, (use) => {
      switch (use(state)) {
        case 2 /* CHECKING */:
        case 3 /* CURRENT */:
        case 4 /* AVAILABLE */:
          return false;
        default:
          return true;
      }
    });
    return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
      id: "updates",
      name: t("Updates"),
      description: (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("span", (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.testId)("admin-panel-updates-message"), grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.text(description)),
      value: cssValueButton(grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.domComputed((use) => {
        if (use(state) === 2 /* CHECKING */) {
          return null;
        }
        if (use(upperCheckNowVisible)) {
          return (0,app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_17__.basicButton)(t("Check now"), grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.on("click", actions.checkForUpdates), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.testId)("admin-panel-updates-upper-check-now"));
        }
        if (use(latestVersion)) {
          return cssValueLabel(`Version ${use(latestVersion)}`, (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.testId)("admin-panel-updates-version"));
        }
        throw new Error("Invalid state");
      })),
      expandedContent: cssColumns(cssColumn(cssColumn.cls("-left"), (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("div", t("Grist releases are at "), (0,app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_20__.makeLinks)(releaseURL)), grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.maybe(lastCheckDate, (ms) => (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("div", (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("span", t("Last checked {{time}}", { time: (0,app_client_lib_timeUtils__WEBPACK_IMPORTED_MODULE_3__.getTimeFromNow)(ms) })), (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("span", " "), cssGrayed(new Date(ms).toLocaleString()))), (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("div", t("Auto-check when this page loads"))), cssColumn(cssColumn.cls("-right"), grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.maybe((use) => !use(upperCheckNowVisible), () => [
        cssCheckNowButton(t("Check now"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.testId)("admin-panel-updates-lower-check-now"), grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.on("click", actions.checkForUpdates), grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.prop("disabled", (use) => use(state) === 2 /* CHECKING */))
      ]), (0,app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_18__.toggle)(enabledController, (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.testId)("admin-panel-updates-auto-check"))))
    });
  }
  _buildProbeItems(owner, options) {
    return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.domComputed((use) => [
      ...use(this._checks.probes).map((probe) => {
        const isRedundant = [
          "sandboxing",
          "authentication",
          "session-secret"
        ].includes(probe.id);
        const show = isRedundant ? options.showRedundant : options.showNovel;
        if (!show) {
          return null;
        }
        const req = this._checks.requestCheck(probe);
        return this._buildProbeItem(owner, req.probe, use(req.result), req.details);
      })
    ]);
  }
  _buildProbeItem(owner, info, result, details) {
    const status = this._encodeSuccess(result);
    return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
      id: `probe-${info.id}`,
      name: info.id,
      description: info.name,
      value: cssStatus(status),
      expandedContent: [
        cssCheckHeader(t("Results"), { style: "margin-top: 0px; padding-top: 0px;" }),
        result.verdict ? (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("pre", result.verdict) : null,
        result.status === "none" ? null : (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("p", result.status === "success" ? t("Check succeeded.") : t("Check failed.")),
        result.status !== "none" ? null : (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("p", t("No fault detected.")),
        (details == null ? void 0 : details.info) === void 0 ? null : [
          cssCheckHeader(t("Notes")),
          details.info
        ],
        result.details === void 0 ? null : [
          cssCheckHeader(t("Details")),
          ...Object.entries(result.details).map(([key, val]) => {
            return (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("div", cssLabel(key), (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.dom)("input", grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.prop("value", typeof val === "string" ? val : JSON.stringify(val))));
          })
        ]
      ]
    });
  }
  _encodeSuccess(result) {
    switch (result.status) {
      case "success":
        return "\u2705";
      case "fault":
        return "\u274C";
      case "warning":
        return "\u2757";
      case "hmm":
        return "?";
      case "none":
        return "\u2015";
      default:
        return "??";
    }
  }
  _buildAuditLogsSection() {
    const { deploymentType } = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_24__.getGristConfig)();
    switch (deploymentType) {
      case "core":
      case "enterprise":
      case "saas": {
        return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSection, [t("Audit Logs"), cssSectionTag(t("New, Enterprise"))], [this._buildLogStreamingSection(deploymentType)]);
      }
      default: {
        return null;
      }
    }
  }
  _buildLogStreamingSection(deploymentType) {
    if (deploymentType === "core") {
      return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
        id: "log-streaming",
        name: t("Log Streaming"),
        expandedContent: t("You can set up streaming of audit events from Grist to an external security information and event management (SIEM) system if you enable Grist Enterprise. {{contactUsLink}} to learn more.", {
          contactUsLink: (0,app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_20__.cssLink)({ href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_21__.commonUrls.contact, target: "_blank" }, t("Contact us"))
        })
      });
    } else {
      const model = new app_client_models_AuditLogsModel__WEBPACK_IMPORTED_MODULE_6__.AuditLogsModel({
        configsAPI: new app_client_ui_ConfigsAPI__WEBPACK_IMPORTED_MODULE_10__.InstallConfigsAPI()
      });
      model.fetchStreamingDestinations().catch(app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_5__.reportError);
      return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AdminPanelCss__WEBPACK_IMPORTED_MODULE_27__.AdminSectionItem, {
        id: "log-streaming",
        name: t("Log Streaming"),
        value: this._buildLogStreamingStatus(model),
        expandedContent: grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.create(app_client_ui_AuditLogStreamingConfig__WEBPACK_IMPORTED_MODULE_9__.AuditLogStreamingConfig, model)
      });
    }
  }
  _buildLogStreamingStatus(model) {
    return grainjs__WEBPACK_IMPORTED_MODULE_26__.dom.domComputed((use) => {
      const destinations = use(model.streamingDestinations);
      if (!destinations) {
        return null;
      } else if (destinations.length === 0) {
        return cssValueLabel(cssDangerText(t("Off")));
      } else {
        const [first, ...rest] = destinations;
        let status;
        if (rest.length > 0) {
          status = t("{{firstDestinationName}} + {{- remainingDestinationsCount}} more", {
            firstDestinationName: (0,app_client_ui_AuditLogStreamingConfig__WEBPACK_IMPORTED_MODULE_9__.getDestinationDisplayName)(first.name),
            remainingDestinationsCount: rest.length
          });
        } else {
          status = (0,app_client_ui_AuditLogStreamingConfig__WEBPACK_IMPORTED_MODULE_9__.getDestinationDisplayName)(first.name);
        }
        return cssValueLabel(cssHappyText(status));
      }
    });
  }
}
const cssCheckHeader = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("h5", `
  margin-bottom: 5px;
  font-variant: small-caps;
`);
const cssStatus = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("div", `
  display: inline-block;
  text-align: center;
  width: 40px;
  padding: 5px;
`);
const cssPageContainer = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("div", `
  overflow: auto;
  padding: 40px;
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.vars.introFontSize};
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.theme.text};

  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.mediaSmall} {
    & {
      padding: 0px;
      font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.vars.mediumFontSize};
    }
  }
`);
const cssValueLabel = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("div", `
  padding: 4px 8px;
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.theme.text};
  border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.theme.inputBorder};
  border-radius: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.vars.controlBorderRadius};
`);
const cssColumns = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("div", `
  display: flex;
  align-items: flex-end;
  & > div:first-child {
    flex-grow: 1;
    flex-shrink: 0;
  }
  & > div:last-child {
    flex-shrink: 1;
  }
`);
const cssColumn = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("div", `
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-grow: 1;
  flex-shrink: 1;
  margin-block: 1px; /* otherwise toggle is squashed: TODO: -1px in toggle looks like a bug */
  &-left {
    align-items: flex-start;
  }
  &-right {
    align-items: flex-end;
    justify-content: flex-end;
  }
`);
const cssValueButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("div", `
  height: 30px;
`);
const cssCheckNowButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)(app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_17__.basicButton, `
  &-hidden {
    visibility: hidden;
  }
`);
const cssGrayed = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("span", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.theme.lightText};
`);
const cssErrorText = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("span", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.theme.errorText};
`);
const cssDangerText = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("div", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.theme.dangerText};
`);
const cssHappyText = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("span", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.theme.controlFg};
`);
const cssLabel = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("div", `
  display: inline-block;
  min-width: 100px;
  text-align: right;
  padding-right: 5px;
`);
const cssSectionTag = (0,grainjs__WEBPACK_IMPORTED_MODULE_26__.styled)("span", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_19__.theme.accentText};
  text-transform: uppercase;
  font-size: 8px;
  vertical-align: super;
  margin-top: -4px;
  margin-left: 4px;
  font-weight: bold;
`);
function _longCodeForExample() {
  if (window.isSecureContext) {
    return "example-a" + window.crypto.randomUUID();
  }
  return "example-b" + "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx".replace(/x/g, () => {
    return Math.floor(Math.random() * 16).toString(16);
  });
}


/***/ }),

/***/ "./app/client/ui/AdminPanelCss.ts":
/*!****************************************!*\
  !*** ./app/client/ui/AdminPanelCss.ts ***!
  \****************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AdminSection: () => (/* binding */ AdminSection),
/* harmony export */   AdminSectionItem: () => (/* binding */ AdminSectionItem),
/* harmony export */   HidableToggle: () => (/* binding */ HidableToggle),
/* harmony export */   cssValueLabel: () => (/* binding */ cssValueLabel)
/* harmony export */ });
/* harmony import */ var app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/ui/tooltips */ "./app/client/ui/tooltips.ts");
/* harmony import */ var app_client_ui_transitions__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/ui/transitions */ "./app/client/ui/transitions.ts");
/* harmony import */ var app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui2018/checkbox */ "./app/client/ui2018/checkbox.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");






function HidableToggle(owner, value) {
  return (0,app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_2__.toggle)(value, grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.hide((use) => use(value) === null));
}
function AdminSection(owner, title, items) {
  return cssSection(cssSectionTitle(title), ...items);
}
function AdminSectionItem(owner, options) {
  const itemContent = (...prefix) => [
    cssItemName(...prefix, options.name, (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.testId)(`admin-panel-item-name-${options.id}`), prefix.length ? cssItemName.cls("-prefixed") : null),
    cssItemDescription(options.description),
    cssItemValue(options.value, (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.testId)(`admin-panel-item-value-${options.id}`), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("click", (ev) => ev.stopPropagation()))
  ];
  if (options.expandedContent && !options.disabled) {
    const isCollapsed = grainjs__WEBPACK_IMPORTED_MODULE_5__.Observable.create(owner, true);
    return cssItem(cssItemShort(itemContent(grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.domComputed(isCollapsed, (c) => cssCollapseIcon(c ? "Expand" : "Collapse"))), cssItemShort.cls("-expandable"), grainjs__WEBPACK_IMPORTED_MODULE_5__.dom.on("click", () => isCollapsed.set(!isCollapsed.get()))), cssExpandedContentWrap((0,app_client_ui_transitions__WEBPACK_IMPORTED_MODULE_1__.transition)(isCollapsed, {
      prepare(elem, close) {
        elem.style.maxHeight = close ? elem.scrollHeight + "px" : "0";
      },
      run(elem, close) {
        elem.style.maxHeight = close ? "0" : elem.scrollHeight + "px";
      },
      finish(elem, close) {
        elem.style.maxHeight = close ? "0" : "unset";
      }
    }), cssExpandedContent(options.expandedContent)), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.testId)(`admin-panel-item-${options.id}`));
  } else {
    return cssItem(cssItemShort(itemContent(), cssItemShort.cls("-disabled", Boolean(options.disabled)), options.disabled ? (0,app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_0__.hoverTooltip)(options.disabled, {
      placement: "bottom-end",
      modifiers: { offset: { offset: "0, -10" } }
    }) : null), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.testId)(`admin-panel-item-${options.id}`));
  }
}
const cssSection = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  padding: 24px;
  max-width: 600px;
  width: 100%;
  margin: 16px auto;
  border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.widgetBorder};
  border-radius: 4px;
  & > div + div {
    margin-top: 8px;
  }

  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.mediaSmall} {
    & {
      width: auto;
      padding: 12px;
      margin: 8px;
    }
  }
`);
const cssSectionTitle = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  height: 32px;
  line-height: 32px;
  margin-bottom: 8px;
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.vars.headerControlFontSize};
  font-weight: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.vars.headerControlTextWeight};
`);
const cssItem = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  margin-top: 8px;
  container-type: inline-size;
  container-name: line;
`);
const cssItemShort = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  padding: 8px;
  margin: 0 -8px;
  border-radius: 4px;
  &-expandable {
    cursor: pointer;
  }
  &-expandable:hover {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.lightHover};
  }
  &-disabled {
    opacity: .5;
  }

  @container line (max-width: 500px) {
    & {
      flex-direction: column;
      align-items: stretch;
      gap: 8px;
    }
  }
`);
const cssItemName = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  width: 150px;
  font-weight: bold;
  display: flex;
  align-items: center;
  margin-right: 14px;
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.vars.largeFontSize};
  padding-left: 24px;
  &-prefixed {
    padding-left: 0;
  }

  @container line (max-width: 500px) {
    & {
      padding-left: 0;
    }
  }
  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.mediaSmall} {
    & {
      width: calc(100% - 28px);
      padding-left: 0;
    }
    &:first-child {
      margin-left: 0;
    }
  }
`);
const cssItemDescription = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  margin-right: auto;
  margin-bottom: -1px; /* aligns with the value */
`);
const cssItemValue = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  flex: none;
  margin: -16px;
  padding: 16px;
  cursor: auto;

  .${cssItemShort.className}-disabled & {
    pointer-events: none;
  }
`);
const cssCollapseIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__.icon, `
  width: 24px;
  height: 24px;
  margin-right: 4px;
  margin-left: -4px;
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.lightText};
`);
const cssExpandedContentWrap = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  transition: max-height 0.3s ease-in-out;
  overflow: hidden;
  max-height: 0;
`);
const cssExpandedContent = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  margin-left: 24px;
  padding: 18px 0;
  border-bottom: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.widgetBorder};
  .${cssItem.className}:last-child & {
    padding-bottom: 0;
    border-bottom: none;
  }
  @container line (max-width: 500px) {
    & {
      margin-left: 0px;
    }
  }
`);
const cssValueLabel = (0,grainjs__WEBPACK_IMPORTED_MODULE_5__.styled)("div", `
  padding: 4px 8px;
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.text};
  border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.inputBorder};
  border-radius: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.vars.controlBorderRadius};
`);


/***/ }),

/***/ "./app/client/ui/AdminTogglesCss.ts":
/*!******************************************!*\
  !*** ./app/client/ui/AdminTogglesCss.ts ***!
  \******************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   cssButtonIconAndText: () => (/* binding */ cssButtonIconAndText),
/* harmony export */   cssButtonText: () => (/* binding */ cssButtonText),
/* harmony export */   cssOptInButton: () => (/* binding */ cssOptInButton),
/* harmony export */   cssOptInOutMessage: () => (/* binding */ cssOptInOutMessage),
/* harmony export */   cssOptOutButton: () => (/* binding */ cssOptOutButton),
/* harmony export */   cssParagraph: () => (/* binding */ cssParagraph),
/* harmony export */   cssSection: () => (/* binding */ cssSection),
/* harmony export */   cssSpinnerBox: () => (/* binding */ cssSpinnerBox),
/* harmony export */   cssSponsorButton: () => (/* binding */ cssSponsorButton)
/* harmony export */ });
/* harmony import */ var app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/ui2018/buttons */ "./app/client/ui2018/buttons.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");



const cssSection = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)("div", ``);
const cssParagraph = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)("div", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__.theme.text};
  font-size: 14px;
  line-height: 20px;
  margin-bottom: 12px;
`);
const cssOptInOutMessage = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)(cssParagraph, `
  line-height: 40px;
  font-weight: 600;
  margin-top: 24px;
  margin-bottom: 0px;
`);
const cssOptInButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)(app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_0__.bigPrimaryButton, `
  margin-top: 24px;
`);
const cssOptOutButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)(app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_0__.bigBasicButton, `
  margin-top: 24px;
`);
const cssSponsorButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)(app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_0__.bigBasicButtonLink, `
  margin-top: 24px;
`);
const cssButtonIconAndText = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)("div", `
  display: flex;
  align-items: center;
`);
const cssButtonText = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)("span", `
  margin-left: 8px;
`);
const cssSpinnerBox = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)("div", `
  margin-top: 24px;
  text-align: center;
`);


/***/ }),

/***/ "./app/client/ui/DefaultActivationPage.ts":
/*!************************************************!*\
  !*** ./app/client/ui/DefaultActivationPage.ts ***!
  \************************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   DefaultActivationPage: () => (/* binding */ DefaultActivationPage)
/* harmony export */ });
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");

class DefaultActivationPage extends grainjs__WEBPACK_IMPORTED_MODULE_0__.Disposable {
  constructor(_appModel) {
    super();
  }
  buildDom() {
    return null;
  }
}


/***/ }),

/***/ "./app/client/ui/SupportGristPage.ts":
/*!*******************************************!*\
  !*** ./app/client/ui/SupportGristPage.ts ***!
  \*******************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   SupportGristPage: () => (/* binding */ SupportGristPage)
/* harmony export */ });
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_models_TelemetryModel__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/models/TelemetryModel */ "./app/client/models/TelemetryModel.ts");
/* harmony import */ var app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui/AdminTogglesCss */ "./app/client/ui/AdminTogglesCss.ts");
/* harmony import */ var app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/ui2018/buttons */ "./app/client/ui2018/buttons.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui2018/links */ "./app/client/ui2018/links.ts");
/* harmony import */ var app_client_ui2018_loaders__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/client/ui2018/loaders */ "./app/client/ui2018/loaders.ts");
/* harmony import */ var app_common_gristUrls__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/common/gristUrls */ "./app/common/gristUrls.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");









const testId = (0,grainjs__WEBPACK_IMPORTED_MODULE_8__.makeTestId)("test-support-grist-page-");
const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__.makeT)("SupportGristPage");
class SupportGristPage extends grainjs__WEBPACK_IMPORTED_MODULE_8__.Disposable {
  constructor(_appModel) {
    super();
    this._appModel = _appModel;
    this._model = new app_client_models_TelemetryModel__WEBPACK_IMPORTED_MODULE_1__.TelemetryModelImpl(this._appModel);
    this._optInToTelemetry = grainjs__WEBPACK_IMPORTED_MODULE_8__.Computed.create(this, this._model.prefs, (_use, prefs) => {
      if (!prefs) {
        return null;
      }
      return prefs.telemetryLevel.value !== "off";
    }).onWrite(async (optIn) => {
      const telemetryLevel = optIn ? "limited" : "off";
      await this._model.updateTelemetryPrefs({ telemetryLevel });
    });
    this._model.fetchTelemetryPrefs().catch(reportError);
  }
  buildTelemetrySection() {
    return (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssSection)(grainjs__WEBPACK_IMPORTED_MODULE_8__.dom.domComputed(this._model.prefs, (prefs) => {
      if (prefs === null) {
        return (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssSpinnerBox)((0,app_client_ui2018_loaders__WEBPACK_IMPORTED_MODULE_6__.loadingSpinner)());
      }
      if (!this._appModel.isInstallAdmin()) {
        if (prefs.telemetryLevel.value === "limited") {
          return [
            (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssParagraph)(t("This instance is opted in to telemetry. Only the site administrator has permission to change this."))
          ];
        } else {
          return [
            (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssParagraph)(t("This instance is opted out of telemetry. Only the site administrator has permission to change this."))
          ];
        }
      } else {
        return [
          (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssParagraph)(t("Support Grist by opting in to telemetry, which helps us understand how the product is used, so that we can prioritize future improvements.")),
          (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssParagraph)(t("We only collect usage statistics, as detailed in our {{link}}, never document contents.", {
            link: telemetryHelpCenterLink()
          })),
          (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssParagraph)(t("You can opt out of telemetry at any time from this page.")),
          this._buildTelemetrySectionButtons(prefs)
        ];
      }
    }), testId("telemetry-section"));
  }
  getTelemetryOptInObservable() {
    return this._optInToTelemetry;
  }
  _buildTelemetrySectionButtons(prefs) {
    const { telemetryLevel: { value, source } } = prefs;
    if (source === "preferences") {
      return grainjs__WEBPACK_IMPORTED_MODULE_8__.dom.domComputed(this._optInToTelemetry, (optedIn) => {
        if (optedIn) {
          return [
            (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssOptInOutMessage)(t("You have opted in to telemetry. Thank you!"), " \u{1F64F}", testId("telemetry-section-message")),
            (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssOptOutButton)(t("Opt out of Telemetry"), grainjs__WEBPACK_IMPORTED_MODULE_8__.dom.on("click", () => this._optInToTelemetry.set(false)))
          ];
        } else {
          return [
            (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssOptInButton)(t("Opt in to Telemetry"), grainjs__WEBPACK_IMPORTED_MODULE_8__.dom.on("click", () => this._optInToTelemetry.set(true)))
          ];
        }
      });
    } else {
      return (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssOptInOutMessage)(value !== "off" ? [t("You have opted in to telemetry. Thank you!"), " \u{1F64F}"] : t("You have opted out of telemetry."), testId("telemetry-section-message"));
    }
  }
  buildSponsorshipSection() {
    return (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssSection)((0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssParagraph)(t("Grist software is developed by Grist Labs, which offers free and paid hosted plans. We also make Grist code available under a standard free and open OSS license (Apache 2.0) on {{link}}.", { link: gristCoreLink() })), (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssParagraph)(t("You can support Grist open-source development by sponsoring us on our {{link}}.", { link: sponsorGristLink() })), (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssParagraph)(t("We are a small and determined team. Your support matters a lot to us. It also shows to others that there is a determined community behind this product.")), (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssSponsorButton)((0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssButtonIconAndText)((0,app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__.icon)("Heart"), (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_2__.cssButtonText)(t("Manage Sponsorship"))), { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_7__.commonUrls.githubSponsorGristLabs, target: "_blank" }), testId("sponsorship-section"));
  }
  buildSponsorshipSmallButton() {
    return (0,app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_3__.basicButtonLink)("\u{1F49B} ", t("Sponsor"), { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_7__.commonUrls.githubSponsorGristLabs, target: "_blank" });
  }
}
function telemetryHelpCenterLink() {
  return (0,app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_5__.cssLink)(t("Help Center"), { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_7__.commonUrls.helpTelemetryLimited, target: "_blank" });
}
function sponsorGristLink() {
  return (0,app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_5__.cssLink)(t("GitHub Sponsors page"), { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_7__.commonUrls.githubSponsorGristLabs, target: "_blank" });
}
function gristCoreLink() {
  return (0,app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_5__.cssLink)(t("GitHub"), { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_7__.commonUrls.githubGristCore, target: "_blank" });
}


/***/ }),

/***/ "./app/client/ui/ToggleEnterpriseWidget.ts":
/*!*************************************************!*\
  !*** ./app/client/ui/ToggleEnterpriseWidget.ts ***!
  \*************************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   ToggleEnterpriseWidget: () => (/* binding */ ToggleEnterpriseWidget)
/* harmony export */ });
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_lib_markdown__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/lib/markdown */ "./app/client/lib/markdown.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var app_common_gristUrls__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/common/gristUrls */ "./app/common/gristUrls.ts");
/* harmony import */ var app_client_models_ToggleEnterpriseModel__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/models/ToggleEnterpriseModel */ "./app/client/models/ToggleEnterpriseModel.ts");
/* harmony import */ var app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui/AdminTogglesCss */ "./app/client/ui/AdminTogglesCss.ts");






const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__.makeT)("ToggleEnterprsiePage");
const testId = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.makeTestId)("test-toggle-enterprise-page-");
class ToggleEnterpriseWidget extends grainjs__WEBPACK_IMPORTED_MODULE_2__.Disposable {
  constructor() {
    super();
    this._model = new app_client_models_ToggleEnterpriseModel__WEBPACK_IMPORTED_MODULE_4__.ToggleEnterpriseModel();
    this._isEnterprise = grainjs__WEBPACK_IMPORTED_MODULE_2__.Computed.create(this, this._model.edition, (_use, edition) => {
      return edition === "enterprise";
    }).onWrite(async (enabled) => {
      await this._model.updateEnterpriseToggle(enabled ? "enterprise" : "core");
    });
    this._model.fetchEnterpriseToggle().catch(reportError);
  }
  getEnterpriseToggleObservable() {
    return this._isEnterprise;
  }
  buildEnterpriseSection() {
    return (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_5__.cssSection)(grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.domComputed(this._isEnterprise, (enterpriseEnabled) => {
      return [
        enterpriseEnabled ? (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_5__.cssParagraph)((0,app_client_lib_markdown__WEBPACK_IMPORTED_MODULE_1__.markdown)(t("Grist Enterprise is **enabled**.")), testId("enterprise-opt-out-message")) : null,
        (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_5__.cssParagraph)((0,app_client_lib_markdown__WEBPACK_IMPORTED_MODULE_1__.markdown)(t(`An activation key is used to run Grist Enterprise after a trial period
of 30 days has expired. Get an activation key by [contacting us]({{contactLink}}) today. You do
not need an activation key to run Grist Core.

Learn more in our [Help Center]({{helpCenter}}).`, {
          contactLink: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_3__.commonUrls.contact,
          helpCenter: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_3__.commonUrls.helpEnterpriseOptIn
        }))),
        this._buildEnterpriseSectionButtons()
      ];
    }), testId("enterprise-opt-in-section"));
  }
  _buildEnterpriseSectionButtons() {
    return grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.domComputed(this._isEnterprise, (enterpriseEnabled) => {
      if (enterpriseEnabled) {
        return [
          (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_5__.cssOptOutButton)(t("Disable Grist Enterprise"), grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.on("click", () => this._isEnterprise.set(false)))
        ];
      } else {
        return [
          (0,app_client_ui_AdminTogglesCss__WEBPACK_IMPORTED_MODULE_5__.cssOptInButton)(t("Enable Grist Enterprise"), grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.on("click", () => this._isEnterprise.set(true)))
        ];
      }
    });
  }
}


/***/ }),

/***/ "./app/common/ConfigAPI.ts":
/*!*********************************!*\
  !*** ./app/common/ConfigAPI.ts ***!
  \*********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   ConfigAPI: () => (/* binding */ ConfigAPI)
/* harmony export */ });
/* harmony import */ var app_common_BaseAPI__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/common/BaseAPI */ "./app/common/BaseAPI.ts");
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");


class ConfigAPI extends app_common_BaseAPI__WEBPACK_IMPORTED_MODULE_0__.BaseAPI {
  constructor(_homeUrl, options = {}) {
    super(options);
    this._homeUrl = _homeUrl;
  }
  async getValue(key) {
    return (await this.requestJson(`${this._url}/api/config/${key}`, { method: "GET" })).value;
  }
  async setValue(value, restart = false) {
    await this.request(`${this._url}/api/config`, {
      method: "PATCH",
      body: JSON.stringify({ config: value, restart })
    });
  }
  async restartServer() {
    await this.request(`${this._url}/api/admin/restart`, { method: "POST" });
  }
  get _url() {
    return (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_1__.addCurrentOrgToPath)(this._homeUrl);
  }
}


/***/ }),

/***/ "./stubs/app/client/ui/ActivationPage.ts":
/*!***********************************************!*\
  !*** ./stubs/app/client/ui/ActivationPage.ts ***!
  \***********************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   getActivationPage: () => (/* binding */ getActivationPage),
/* harmony export */   showEnterpriseToggle: () => (/* binding */ showEnterpriseToggle)
/* harmony export */ });
/* harmony import */ var app_client_ui_DefaultActivationPage__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/ui/DefaultActivationPage */ "./app/client/ui/DefaultActivationPage.ts");

function getActivationPage() {
  return app_client_ui_DefaultActivationPage__WEBPACK_IMPORTED_MODULE_0__.DefaultActivationPage;
}
function showEnterpriseToggle() {
  return false;
}


/***/ })

}]);
//# sourceMappingURL=app_client_ui_AdminPanel_ts.bundle.js.map