(self["webpackChunkgristy"] = self["webpackChunkgristy"] || []).push([["app_client_models_AuditLogsModel_ts-app_client_ui_AuditLogStreamingConfig_ts-app_client_ui_Co-2e617b"],{

/***/ "./app/client/components/CoreBanners.ts":
/*!**********************************************!*\
  !*** ./app/client/components/CoreBanners.ts ***!
  \**********************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   buildDocumentBanners: () => (/* binding */ buildDocumentBanners),
/* harmony export */   buildHomeBanners: () => (/* binding */ buildHomeBanners)
/* harmony export */ });
function buildHomeBanners(_app) {
  return null;
}
function buildDocumentBanners(_docPageModel) {
  return null;
}


/***/ }),

/***/ "./app/client/lib/formUtils.ts":
/*!*************************************!*\
  !*** ./app/client/lib/formUtils.ts ***!
  \*************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   TypedFormData: () => (/* binding */ TypedFormData),
/* harmony export */   formDataToObj: () => (/* binding */ formDataToObj),
/* harmony export */   handleFormError: () => (/* binding */ handleFormError),
/* harmony export */   handleSubmit: () => (/* binding */ handleSubmit),
/* harmony export */   typedFormDataToJson: () => (/* binding */ typedFormDataToJson)
/* harmony export */ });
/* harmony import */ var app_client_models_errors__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/models/errors */ "./app/client/models/errors.ts");
/* harmony import */ var app_common_ApiError__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/common/ApiError */ "./app/common/ApiError.ts");
/* harmony import */ var app_common_BaseAPI__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/common/BaseAPI */ "./app/common/BaseAPI.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");




function handleSubmit(options) {
  const {
    pending,
    disabled,
    onSubmit = submitForm,
    onSuccess = () => {
    },
    onError = (e) => (0,app_client_models_errors__WEBPACK_IMPORTED_MODULE_0__.reportError)(e)
  } = options;
  return grainjs__WEBPACK_IMPORTED_MODULE_3__.dom.on("submit", async (e, form) => {
    e.preventDefault();
    try {
      if (pending.get() || (disabled == null ? void 0 : disabled.get())) {
        return;
      }
      pending.set(true);
      const result = await onSubmit(formDataToObj(form), form).finally(() => pending.set(false));
      onSuccess(result);
    } catch (err) {
      onError(err);
    }
  });
}
function formDataToObj(formElem) {
  const formData = new FormData(formElem);
  const data = {};
  for (const [name, value] of formData.entries()) {
    if (typeof value === "string") {
      data[name] = value;
    }
  }
  return data;
}
async function submitForm(fields, form) {
  return app_common_BaseAPI__WEBPACK_IMPORTED_MODULE_2__.BaseAPI.requestJson(form.action, { method: "POST", body: JSON.stringify(fields) });
}
function handleFormError(err, errObs) {
  var _a, _b;
  if (err instanceof app_common_ApiError__WEBPACK_IMPORTED_MODULE_1__.ApiError && err.status !== 401 && err.status >= 400 && err.status < 500) {
    errObs.set((_b = (_a = err.details) == null ? void 0 : _a.userError) != null ? _b : err.message);
  } else {
    (0,app_client_models_errors__WEBPACK_IMPORTED_MODULE_0__.reportError)(err);
  }
}
class TypedFormData {
  constructor(_formElement) {
    this._formElement = _formElement;
    this._formData = new FormData(this._formElement);
  }
  keys() {
    const keys = Array.from(this._formData.keys());
    return keys.filter((key) => {
      if (this._formData.getAll(key).length !== 1) {
        return true;
      }
      const value = this._formData.get(key);
      return value !== "" && value !== null;
    });
  }
  type(key) {
    var _a;
    return (_a = this._formElement.querySelector(`[name="${key}"]`)) == null ? void 0 : _a.getAttribute("data-grist-type");
  }
  get(key) {
    const value = this._formData.get(key);
    if (value === null) {
      return null;
    }
    const type = this.type(key);
    return type === "Ref" || type === "RefList" ? Number(value) : value;
  }
  getAll(key) {
    const values = Array.from(this._formData.getAll(key));
    if (["Ref", "RefList"].includes(String(this.type(key)))) {
      return values.map((v) => Number(v));
    } else {
      return values;
    }
  }
}
function typedFormDataToJson(formData) {
  return Object.fromEntries(Array.from(formData.keys()).map((k) => k.endsWith("[]") ? [k.slice(0, -2), ["L", ...formData.getAll(k)]] : [k, formData.get(k)]));
}


/***/ }),

/***/ "./app/client/models/AuditLogsModel.ts":
/*!*********************************************!*\
  !*** ./app/client/models/AuditLogsModel.ts ***!
  \*********************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AuditLogsModel: () => (/* binding */ AuditLogsModel)
/* harmony export */ });
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var lodash_omit__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! lodash/omit */ "./node_modules/lodash/omit.js");
/* harmony import */ var lodash_omit__WEBPACK_IMPORTED_MODULE_1___default = /*#__PURE__*/__webpack_require__.n(lodash_omit__WEBPACK_IMPORTED_MODULE_1__);
/* harmony import */ var uuid__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! uuid */ "./node_modules/uuid/dist/esm-browser/v4.js");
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



class AuditLogsModel extends grainjs__WEBPACK_IMPORTED_MODULE_0__.Disposable {
  constructor(_options) {
    super();
    this._options = _options;
    this.streamingDestinations = grainjs__WEBPACK_IMPORTED_MODULE_0__.Observable.create(this, null);
    this._configsAPI = this._options.configsAPI;
  }
  async fetchStreamingDestinations() {
    this.streamingDestinations.set(null);
    try {
      const { value } = await this._configsAPI.getConfig("audit_log_streaming_destinations");
      if (this.isDisposed()) {
        return;
      }
      this.streamingDestinations.set(value);
    } catch (e) {
      if (e.status === 404) {
        this.streamingDestinations.set([]);
      } else {
        throw e;
      }
    }
  }
  async createStreamingDestination(properties) {
    var _a;
    const destinations = (_a = this.streamingDestinations.get()) != null ? _a : [];
    const newDestinations = [
      ...destinations,
      __spreadProps(__spreadValues({}, properties), {
        id: (0,uuid__WEBPACK_IMPORTED_MODULE_2__["default"])()
      })
    ];
    await this._updateStreamingDestinations(newDestinations);
  }
  async updateStreamingDestination(id, properties) {
    var _a;
    const destinations = (_a = this.streamingDestinations.get()) != null ? _a : [];
    const index = destinations.findIndex((d) => d.id === id);
    if (index === -1) {
      throw new Error("streaming destination not found");
    }
    const newDestinations = [
      ...destinations.slice(0, index),
      __spreadValues(__spreadValues({}, destinations[index]), lodash_omit__WEBPACK_IMPORTED_MODULE_1___default()(properties, "id")),
      ...destinations.slice(index + 1)
    ];
    await this._updateStreamingDestinations(newDestinations);
  }
  async deleteStreamingDestination(id) {
    var _a;
    const destinations = (_a = this.streamingDestinations.get()) != null ? _a : [];
    const newDestinations = destinations.filter((d) => d.id !== id);
    await this._updateStreamingDestinations(newDestinations);
  }
  async _updateStreamingDestinations(destinations) {
    const { value } = await this._configsAPI.updateConfig("audit_log_streaming_destinations", destinations);
    if (this.isDisposed()) {
      return;
    }
    this.streamingDestinations.set(value);
  }
}


/***/ }),

/***/ "./app/client/ui/AuditLogStreamingConfig.ts":
/*!**************************************************!*\
  !*** ./app/client/ui/AuditLogStreamingConfig.ts ***!
  \**************************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AuditLogStreamingConfig: () => (/* binding */ AuditLogStreamingConfig),
/* harmony export */   getDestinationDisplayName: () => (/* binding */ getDestinationDisplayName)
/* harmony export */ });
/* harmony import */ var app_client_lib_formUtils__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/formUtils */ "./app/client/lib/formUtils.ts");
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_ui_inputs__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui/inputs */ "./app/client/ui/inputs.ts");
/* harmony import */ var app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/ui2018/buttons */ "./app/client/ui2018/buttons.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/client/ui2018/links */ "./app/client/ui2018/links.ts");
/* harmony import */ var app_client_ui2018_loaders__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/client/ui2018/loaders */ "./app/client/ui2018/loaders.ts");
/* harmony import */ var app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! app/client/ui2018/menus */ "./app/client/ui2018/menus.ts");
/* harmony import */ var app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_9__ = __webpack_require__(/*! app/client/ui2018/modals */ "./app/client/ui2018/modals.ts");
/* harmony import */ var app_common_Config__WEBPACK_IMPORTED_MODULE_10__ = __webpack_require__(/*! app/common/Config */ "./app/common/Config.ts");
/* harmony import */ var app_common_gristUrls__WEBPACK_IMPORTED_MODULE_11__ = __webpack_require__(/*! app/common/gristUrls */ "./app/common/gristUrls.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_12__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");













const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_1__.makeT)("AuditLogStreamingConfig");
const testId = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.makeTestId)("test-audit-logs-");
class AuditLogStreamingConfig extends grainjs__WEBPACK_IMPORTED_MODULE_12__.Disposable {
  constructor(_model) {
    super();
    this._model = _model;
  }
  buildDom() {
    return grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.domComputed(this._model.streamingDestinations, (destinations) => {
      if (destinations === null) {
        return cssLoadingSpinner((0,app_client_ui2018_loaders__WEBPACK_IMPORTED_MODULE_7__.loadingSpinner)());
      }
      return (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.dom)("div", cssParagraph(t("Set up streaming of audit events from Grist to an external security information and event management (SIEM) system like Splunk. {{learnMoreLink}}.", {
        learnMoreLink: (0,app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_6__.cssLink)({ href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_11__.commonUrls.helpInstallAuditLogs, target: "_blank" }, t("Learn more"))
      })), (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.dom)("div", grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.hide(destinations.length === 0), (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.dom)("div", cssSectionHeading(t("Destinations")), cssDestinations(grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.forEach(destinations, (destination) => cssDestination(cssDestinationName(getDestinationDisplayName(destination.name), testId("streaming-destination-name")), cssDestinationUrl(destination.url, testId("streaming-destination-url")), cssDestinationOptions((0,app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_5__.icon)("Dots"), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menu)(() => [
        (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItem)(() => this._handleEditDestinationClick(destination), t("Edit")),
        (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItem)(() => this._handleDeleteDestinationClick(destination), t("Delete"))
      ], { placement: "bottom-start" }), grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.on("click", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      }), testId("streaming-destination-options")), testId("streaming-destination")))))), (0,app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_3__.bigPrimaryButton)(destinations.length === 0 ? t("Start streaming") : t("Add destination"), grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.on("click", () => this._handleAddDestinationClick()), testId("add-streaming-destination")));
    });
  }
  _handleAddDestinationClick() {
    showDestinationForm({
      title: t("Add streaming destination"),
      submitButtonLabel: t("Add destination"),
      onSubmit: (destination) => this._model.createStreamingDestination(destination)
    });
  }
  _handleDeleteDestinationClick({ id }) {
    (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_9__.confirmModal)(t("Delete streaming destination?"), t("Delete"), () => this._model.deleteStreamingDestination(id), {
      explanation: t("Are you sure you want to delete this streaming destination? This action cannot be undone.")
    });
  }
  _handleEditDestinationClick(destination) {
    showDestinationForm({
      title: t("Edit streaming destination"),
      submitButtonLabel: t("Save"),
      destination,
      onSubmit: (properties) => this._model.updateStreamingDestination(destination.id, properties)
    });
  }
}
function getDestinationDisplayName(name) {
  switch (name) {
    case "splunk": {
      return t("Splunk");
    }
    case "other": {
      return t("Other");
    }
  }
}
function showDestinationForm(options) {
  const { title, submitButtonLabel, onSubmit, destination } = options;
  return (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_9__.modal)((ctl, owner) => {
    var _a, _b, _c;
    const name = grainjs__WEBPACK_IMPORTED_MODULE_12__.Observable.create(owner, (_a = destination == null ? void 0 : destination.name) != null ? _a : null);
    const url = grainjs__WEBPACK_IMPORTED_MODULE_12__.Observable.create(owner, (_b = destination == null ? void 0 : destination.url) != null ? _b : "");
    const token = grainjs__WEBPACK_IMPORTED_MODULE_12__.Observable.create(owner, (_c = destination == null ? void 0 : destination.token) != null ? _c : "");
    const pending = grainjs__WEBPACK_IMPORTED_MODULE_12__.Observable.create(owner, false);
    const disabled = grainjs__WEBPACK_IMPORTED_MODULE_12__.Computed.create(owner, (use) => !use(name) || !use(url));
    const error = grainjs__WEBPACK_IMPORTED_MODULE_12__.Observable.create(owner, "");
    const handleDestinationChange = (event) => {
      var _a2;
      const value = (_a2 = event.target) == null ? void 0 : _a2.value;
      assertStreamingDestinationName(value);
      name.set(value);
    };
    return [
      cssModal.cls(""),
      cssModalTitle(title),
      (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.dom)("form", (0,app_client_lib_formUtils__WEBPACK_IMPORTED_MODULE_0__.handleSubmit)({
        pending,
        disabled,
        onSubmit: (fields) => onSubmit(toStreamingDestination(fields)),
        onSuccess: () => ctl.close(),
        onError: (e) => (0,app_client_lib_formUtils__WEBPACK_IMPORTED_MODULE_0__.handleFormError)(e, error)
      }), cssLabelAndInput(cssLabel(t("Destination")), cssCards(cssCard(cssCard.cls("-selected", (use) => use(name) === "splunk"), { for: "splunk" }, cssCardInput({
        id: "splunk",
        name: "name",
        type: "radio",
        value: "splunk"
      }, grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.prop("checked", (use) => use(name) === "splunk"), grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.on("change", handleDestinationChange)), cssCardContent(cssCardImage({ src: "img/audit-logs-splunk.svg" }))), cssCard(cssCard.cls("-selected", (use) => use(name) === "other"), { for: "other" }, cssCardInput({
        id: "other",
        name: "name",
        type: "radio",
        value: "other"
      }, grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.prop("checked", (use) => use(name) === "other"), grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.on("change", handleDestinationChange)), cssCardContent(cssCardImage({ src: "img/audit-logs-other.svg" }))))), cssLabelAndInput(cssLabel(t("URL"), { for: "url" }), cssTextInput(url, {
        id: "url",
        name: "url",
        type: "url",
        placeholder: t("Enter URL")
      })), cssLabelAndInput(cssLabel(t("Token"), { for: "token" }), cssTextInput(token, {
        id: "token",
        name: "token",
        type: "text",
        placeholder: t("Enter token")
      })), cssMessages(grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.maybe(error, (e) => cssError(e))), cssModalButtons((0,app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_3__.bigBasicButton)(t("Cancel"), { type: "button" }, grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.on("click", () => ctl.close()), testId("streaming-destination-form-cancel")), (0,app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_3__.bigPrimaryButton)(t(submitButtonLabel), { type: "submit" }, grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.boolAttr("disabled", (use) => use(pending) || use(disabled)), testId("streaming-destination-form-apply"))))
    ];
  });
}
function toStreamingDestination(formData) {
  const { name, url, token } = formData;
  assertStreamingDestinationName(name);
  const destination = {
    name,
    url,
    token
  };
  return destination;
}
function assertStreamingDestinationName(name) {
  app_common_Config__WEBPACK_IMPORTED_MODULE_10__.AuditLogStreamingDestinationNameChecker.check(name);
}
const cssLoadingSpinner = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  display: flex;
  justify-content: center;
  align-items: center;
`);
const cssParagraph = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  margin-bottom: 16px;
`);
const cssSectionHeading = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.vars.introFontSize};
  font-weight: 600;
  margin-bottom: 16px;
`);
const cssDestinations = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  display: flex;
  flex-direction: column;
  row-gap: 16px;
  margin-bottom: 16px;
`);
const cssDestination = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  display: flex;
  column-gap: 8px;
  align-items: center;
  height: 32px;
  line-height: 32px;
  border-radius: 3px;
`);
const cssDestinationName = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  font-weight: 600;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  height: 100%;
  padding: 4px;
`);
const cssDestinationUrl = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  flex-grow: 1;
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.theme.lightText};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: normal;
`);
const cssDestinationOptions = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  flex-shrink: 0;
  margin: 0 4px 0 auto;
  height: 24px;
  width: 24px;
  padding: 4px;
  line-height: 0px;
  border-radius: 3px;
  cursor: pointer;
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.theme.lightText};

  &:hover, &.weasel-popup-open {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.theme.hover};
  }
`);
const cssModal = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  padding: 32px;
  width: min(100%, 480px);
`);
const cssModalTitle = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  font-size: 24px;
  font-weight: 600;
  line-height: 32px;
  margin-bottom: 16px;
`);
const cssLabelAndInput = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  margin-bottom: 16px;
`);
const cssLabel = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("label", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.theme.text};
  display: inline-block;
  line-height: 20px;
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
`);
const cssCards = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("grid", `
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
`);
const cssCard = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("label", `
  display: inline-flex;
  background: #FFF;
  border: 2px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.theme.cardButtonBorder};
  box-shadow: 1px 1px 4px 1px ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.theme.cardButtonShadow};
  padding: 8px;
  border-radius: 4px;
  position: relative;
  cursor: pointer;

  &:hover {
    background-color: #E8E8E8;
  }
  &-selected {
    outline: 2px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.theme.cardButtonBorderSelected};
    outline-offset: -2px;
  }
`);
const cssCardInput = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("input", `
  flex-shrink: 0;
  background-color: #FFF;
  appearance: none;
  width: 16px;
  height: 16px;
  margin: 0px;
  border-radius: 50%;
  background-clip: content-box;
  border: 1px solid #D9D9D9;
  outline-color: #009058;
  cursor: pointer;

  &:hover {
    border: 1px solid #BFBFBF;
  }
  &:focus {
    outline: unset !important;
    outline-offset: unset !important;
  }
  &:focus-visible {
    outline: 2px solid #009058 !important;
    outline-offset: 0px !important;
  }
  &:checked {
    padding: 2px;
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.vars.primaryBg};
    border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.vars.primaryBg};
  }
`);
const cssCardContent = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("span", `
  padding: 8px;
  flex-grow: 1;
`);
const cssCardImage = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("img", `
  height: 100%;
  width: 100%;
  object-fit: contain;
  aspect-ratio: 3;
`);
const cssTextInput = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)(app_client_ui_inputs__WEBPACK_IMPORTED_MODULE_2__.textInput, `
  height: unset;
  padding: 8px;
`);
const cssMessages = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  text-align: center;
  min-height: 15px;
`);
const cssError = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("span", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_4__.theme.errorText};
`);
const cssModalButtons = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  display: flex;
  justify-content: flex-end;
  column-gap: 8px;
  margin-top: 16px;
`);


/***/ }),

/***/ "./app/client/ui/ConfigsAPI.ts":
/*!*************************************!*\
  !*** ./app/client/ui/ConfigsAPI.ts ***!
  \*************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   InstallConfigsAPI: () => (/* binding */ InstallConfigsAPI),
/* harmony export */   OrgConfigsAPI: () => (/* binding */ OrgConfigsAPI)
/* harmony export */ });
/* harmony import */ var app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/models/AppModel */ "./app/client/models/AppModel.ts");
/* harmony import */ var app_common_BaseAPI__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/common/BaseAPI */ "./app/common/BaseAPI.ts");
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");



class InstallConfigsAPI extends app_common_BaseAPI__WEBPACK_IMPORTED_MODULE_1__.BaseAPI {
  constructor(_homeUrl = (0,app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_0__.getHomeUrl)(), options = {}) {
    super(options);
    this._homeUrl = _homeUrl;
  }
  getConfig(key) {
    return this.requestJson(`${this._url}/api/install/configs/${key}`, {
      method: "GET"
    });
  }
  updateConfig(key, value) {
    return this.requestJson(`${this._url}/api/install/configs/${key}`, {
      method: "PUT",
      body: JSON.stringify(value)
    });
  }
  async deleteConfig(key) {
    await this.request(`${this._url}/api/install/configs/${key}`, {
      method: "DELETE"
    });
  }
  get _url() {
    return (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_2__.addCurrentOrgToPath)(this._homeUrl);
  }
}
class OrgConfigsAPI extends app_common_BaseAPI__WEBPACK_IMPORTED_MODULE_1__.BaseAPI {
  constructor(_org, _homeUrl = (0,app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_0__.getHomeUrl)(), options = {}) {
    super(options);
    this._org = _org;
    this._homeUrl = _homeUrl;
  }
  getConfig(key) {
    return this.requestJson(`${this._url}/api/orgs/${this._org}/configs/${key}`, {
      method: "GET"
    });
  }
  updateConfig(key, value) {
    return this.requestJson(`${this._url}/api/orgs/${this._org}/configs/${key}`, {
      method: "PUT",
      body: JSON.stringify(value)
    });
  }
  async deleteConfig(key) {
    await this.request(`${this._url}/api/orgs/${this._org}/configs/${key}`, {
      method: "DELETE"
    });
  }
  get _url() {
    return (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_2__.addCurrentOrgToPath)(this._homeUrl);
  }
}


/***/ }),

/***/ "./app/client/ui/forms.ts":
/*!********************************!*\
  !*** ./app/client/ui/forms.ts ***!
  \********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   autoGrow: () => (/* binding */ autoGrow),
/* harmony export */   checkboxItem: () => (/* binding */ checkboxItem),
/* harmony export */   checkboxOther: () => (/* binding */ checkboxOther),
/* harmony export */   form: () => (/* binding */ form),
/* harmony export */   hasValue: () => (/* binding */ hasValue),
/* harmony export */   isFormFilled: () => (/* binding */ isFormFilled),
/* harmony export */   question: () => (/* binding */ cssQuestion),
/* harmony export */   text: () => (/* binding */ cssText),
/* harmony export */   textBox: () => (/* binding */ textBox)
/* harmony export */ });
/* harmony import */ var app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/ui2018/checkbox */ "./app/client/ui2018/checkbox.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");



function checkboxItem(checkboxArgs, ...labelArgs) {
  return cssCheckboxLabel(cssCheckbox({ type: "checkbox" }, ...checkboxArgs), ...labelArgs);
}
function checkboxOther(checkboxArgs, ...textboxArgs) {
  let checkbox;
  return cssCheckboxLabel(checkbox = cssCheckbox({ type: "checkbox" }, ...checkboxArgs), cssTextBox(...textboxArgs, grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.on("input", (e, elem) => {
    checkbox.checked = Boolean(elem.value);
  })));
}
function isFormFilled(formElem, names) {
  const formData = new FormData(formElem);
  return names.every((name) => hasValue(formData, name));
}
function hasValue(formData, nameOrPrefix) {
  if (nameOrPrefix.endsWith("*")) {
    const prefix = nameOrPrefix.slice(0, -1);
    return [...formData.keys()].filter((k) => k.startsWith(prefix)).some((k) => formData.get(k));
  } else {
    return Boolean(formData.get(nameOrPrefix));
  }
}
function resize(el) {
  el.style.height = "5px";
  const border = getComputedStyle(el, null).borderTopWidth || "0";
  el.style.height = `calc(${el.scrollHeight}px + 2 * ${border})`;
}
function autoGrow(text) {
  return (el) => {
    let width = 0;
    const resizeObserver = new ResizeObserver((entries) => {
      const elem = entries[0].target;
      if (elem.offsetWidth !== width && width) {
        resize(elem);
      }
      width = elem.offsetWidth;
    });
    resizeObserver.observe(el);
    grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.onDisposeElem(el, () => resizeObserver.disconnect());
    el.addEventListener("input", () => resize(el));
    grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.autoDisposeElem(el, text.addListener(() => setImmediate(() => resize(el))));
    setTimeout(() => resize(el), 10);
    grainjs__WEBPACK_IMPORTED_MODULE_1__.dom.autoDisposeElem(el, text.addListener((val) => {
      if (!val) {
        el.style.height = "5px";
      }
    }));
  };
}
const cssForm = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("form", `
  margin-bottom: 32px;
  font-size: 14px;
  &:focus {
    outline: none;
  }
  & input:focus, & button:focus {
    outline: none;
    box-shadow: 0 0 1px 2px lightblue;
  }
`);
const cssQuestion = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("div", `
  margin: 32px 0;
  padding-left: 24px;
  & > :first-child {
    margin-left: -24px;
  }
`);
const cssText = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("div", `
  margin: 16px 0;
  font-size: 15px;
`);
const cssCheckboxLabel = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)(app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_0__.cssLabel, `
  font-size: 14px;
  font-weight: normal;
  display: flex;
  align-items: center;
  margin: 12px 0;
  user-select: unset;
`);
const cssCheckbox = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)(app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_0__.cssCheckboxSquare, `
  position: relative;
  margin-right: 12px !important;
  border-radius: var(--radius);
`);
const cssTextBox = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("input", `
  flex: auto;
  width: 100%;
  font-size: inherit;
  padding: 4px 8px;
  border: 1px solid #D9D9D9;
  border-radius: 3px;

  &-invalid {
    color: red;
  }
`);
const form = cssForm.bind(null, { tabIndex: "-1" });
const textBox = cssTextBox.bind(null, { type: "text" });


/***/ }),

/***/ "./app/client/ui/inputs.ts":
/*!*********************************!*\
  !*** ./app/client/ui/inputs.ts ***!
  \*********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   cssInput: () => (/* binding */ cssInput),
/* harmony export */   textInput: () => (/* binding */ textInput),
/* harmony export */   textarea: () => (/* binding */ textarea)
/* harmony export */ });
/* harmony import */ var app_client_ui_forms__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/ui/forms */ "./app/client/ui/forms.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");



const cssInput = (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.styled)("input", `
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__.vars.mediumFontSize};
  height: 48px;
  line-height: 20px;
  width: 100%;
  padding: 14px;
  border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__.theme.inputBorder};
  border-radius: 4px;
  outline: none;
  display: block;
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__.theme.inputFg};
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__.theme.inputBg};

  &::placeholder {
    color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__.theme.inputPlaceholderFg};
  }

  &[type=number] {
    -moz-appearance: textfield;
  }
  &[type=number]::-webkit-inner-spin-button,
  &[type=number]::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }

  &-invalid {
    border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__.theme.inputInvalid};
  }

  &-valid {
    border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_1__.theme.inputValid};
  }
`);
function textInput(obs, ...args) {
  return cssInput(grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.prop("value", (u) => u(obs) || ""), grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.on("input", (_e, elem) => obs.set(elem.value)), ...args);
}
function textarea(obs, options, ...args) {
  const isValid = options == null ? void 0 : options.isValid;
  function setValue(elem) {
    if (options == null ? void 0 : options.save) {
      options.save(elem.value);
    } else {
      obs.set(elem.value);
    }
    if (isValid) {
      isValid.set(elem.validity.valid);
    }
  }
  const value = (options == null ? void 0 : options.autoGrow) ? grainjs__WEBPACK_IMPORTED_MODULE_2__.Observable.create(null, obs.get()) : null;
  const trackInput = Boolean((options == null ? void 0 : options.onInput) || (options == null ? void 0 : options.autoGrow));
  const onInput = trackInput ? grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.on("input", (e, elem) => {
    if (options == null ? void 0 : options.onInput) {
      setValue(elem);
    }
    if (options == null ? void 0 : options.autoGrow) {
      value == null ? void 0 : value.set(elem.value);
    }
  }) : null;
  return (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.dom)("textarea", ...args, value ? [
    grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.autoDispose(value),
    grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.autoDispose(obs.addListener((v) => value.set(v)))
  ] : null, grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.prop("value", (use) => {
    var _a;
    return (_a = use(obs)) != null ? _a : "";
  }), isValid ? (elem) => grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.autoDisposeElem(elem, (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.subscribe)(obs, (use) => isValid.set(elem.checkValidity()))) : null, onInput, (options == null ? void 0 : options.autoGrow) ? [
    (0,app_client_ui_forms__WEBPACK_IMPORTED_MODULE_0__.autoGrow)(value),
    grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.style("resize", "none")
  ] : null, grainjs__WEBPACK_IMPORTED_MODULE_2__.dom.on("change", (e, elem) => setValue(elem)));
}


/***/ }),

/***/ "./app/common/Config-ti.ts":
/*!*********************************!*\
  !*** ./app/common/Config-ti.ts ***!
  \*********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AuditLogStreamingDestination: () => (/* binding */ AuditLogStreamingDestination),
/* harmony export */   AuditLogStreamingDestinationName: () => (/* binding */ AuditLogStreamingDestinationName),
/* harmony export */   AuditLogStreamingDestinations: () => (/* binding */ AuditLogStreamingDestinations),
/* harmony export */   Config: () => (/* binding */ Config),
/* harmony export */   ConfigKey: () => (/* binding */ ConfigKey),
/* harmony export */   ConfigOrg: () => (/* binding */ ConfigOrg),
/* harmony export */   ConfigValue: () => (/* binding */ ConfigValue),
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__)
/* harmony export */ });
/* harmony import */ var ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ts-interface-checker */ "./node_modules/ts-interface-checker/dist/index.js");
/* harmony import */ var ts_interface_checker__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__);

const Config = ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.iface([], {
  "id": "string",
  "key": "ConfigKey",
  "value": "ConfigValue",
  "createdAt": "string",
  "updatedAt": "string",
  "org": ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.opt("ConfigOrg")
});
const ConfigOrg = ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.iface([], {
  "id": "number",
  "name": "string",
  "domain": ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.union("string", "null")
});
const ConfigKey = ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.lit("audit_log_streaming_destinations");
const ConfigValue = ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.name("AuditLogStreamingDestinations");
const AuditLogStreamingDestinations = ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.array("AuditLogStreamingDestination");
const AuditLogStreamingDestination = ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.iface([], {
  "id": "string",
  "name": "AuditLogStreamingDestinationName",
  "url": "string",
  "token": ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.opt("string")
});
const AuditLogStreamingDestinationName = ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.union(ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.lit("splunk"), ts_interface_checker__WEBPACK_IMPORTED_MODULE_0__.lit("other"));
const exportedTypeSuite = {
  Config,
  ConfigOrg,
  ConfigKey,
  ConfigValue,
  AuditLogStreamingDestinations,
  AuditLogStreamingDestination,
  AuditLogStreamingDestinationName
};
/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = (exportedTypeSuite);


/***/ }),

/***/ "./app/common/Config.ts":
/*!******************************!*\
  !*** ./app/common/Config.ts ***!
  \******************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AuditLogStreamingDestinationNameChecker: () => (/* binding */ AuditLogStreamingDestinationNameChecker),
/* harmony export */   ConfigKeyChecker: () => (/* binding */ ConfigKeyChecker),
/* harmony export */   ConfigValueCheckers: () => (/* binding */ ConfigValueCheckers)
/* harmony export */ });
/* harmony import */ var app_common_Config_ti__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/common/Config-ti */ "./app/common/Config-ti.ts");
/* harmony import */ var ts_interface_checker__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ts-interface-checker */ "./node_modules/ts-interface-checker/dist/index.js");
/* harmony import */ var ts_interface_checker__WEBPACK_IMPORTED_MODULE_1___default = /*#__PURE__*/__webpack_require__.n(ts_interface_checker__WEBPACK_IMPORTED_MODULE_1__);


const {
  AuditLogStreamingDestinations,
  AuditLogStreamingDestinationName,
  ConfigKey
} = (0,ts_interface_checker__WEBPACK_IMPORTED_MODULE_1__.createCheckers)(app_common_Config_ti__WEBPACK_IMPORTED_MODULE_0__["default"]);
const AuditLogStreamingDestinationNameChecker = AuditLogStreamingDestinationName;
const ConfigKeyChecker = ConfigKey;
const ConfigValueCheckers = {
  audit_log_streaming_destinations: AuditLogStreamingDestinations
};


/***/ }),

/***/ "./stubs/app/client/components/Banners.ts":
/*!************************************************!*\
  !*** ./stubs/app/client/components/Banners.ts ***!
  \************************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   buildDocumentBanners: () => (/* reexport safe */ app_client_components_CoreBanners__WEBPACK_IMPORTED_MODULE_0__.buildDocumentBanners),
/* harmony export */   buildHomeBanners: () => (/* reexport safe */ app_client_components_CoreBanners__WEBPACK_IMPORTED_MODULE_0__.buildHomeBanners)
/* harmony export */ });
/* harmony import */ var app_client_components_CoreBanners__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/components/CoreBanners */ "./app/client/components/CoreBanners.ts");



/***/ }),

/***/ "./node_modules/lodash/_baseUnset.js":
/*!*******************************************!*\
  !*** ./node_modules/lodash/_baseUnset.js ***!
  \*******************************************/
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

var castPath = __webpack_require__(/*! ./_castPath */ "./node_modules/lodash/_castPath.js"),
    last = __webpack_require__(/*! ./last */ "./node_modules/lodash/last.js"),
    parent = __webpack_require__(/*! ./_parent */ "./node_modules/lodash/_parent.js"),
    toKey = __webpack_require__(/*! ./_toKey */ "./node_modules/lodash/_toKey.js");

/**
 * The base implementation of `_.unset`.
 *
 * @private
 * @param {Object} object The object to modify.
 * @param {Array|string} path The property path to unset.
 * @returns {boolean} Returns `true` if the property is deleted, else `false`.
 */
function baseUnset(object, path) {
  path = castPath(path, object);
  object = parent(object, path);
  return object == null || delete object[toKey(last(path))];
}

module.exports = baseUnset;


/***/ }),

/***/ "./node_modules/lodash/_customOmitClone.js":
/*!*************************************************!*\
  !*** ./node_modules/lodash/_customOmitClone.js ***!
  \*************************************************/
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

var isPlainObject = __webpack_require__(/*! ./isPlainObject */ "./node_modules/lodash/isPlainObject.js");

/**
 * Used by `_.omit` to customize its `_.cloneDeep` use to only clone plain
 * objects.
 *
 * @private
 * @param {*} value The value to inspect.
 * @param {string} key The key of the property to inspect.
 * @returns {*} Returns the uncloned value or `undefined` to defer cloning to `_.cloneDeep`.
 */
function customOmitClone(value) {
  return isPlainObject(value) ? undefined : value;
}

module.exports = customOmitClone;


/***/ }),

/***/ "./node_modules/lodash/_parent.js":
/*!****************************************!*\
  !*** ./node_modules/lodash/_parent.js ***!
  \****************************************/
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

var baseGet = __webpack_require__(/*! ./_baseGet */ "./node_modules/lodash/_baseGet.js"),
    baseSlice = __webpack_require__(/*! ./_baseSlice */ "./node_modules/lodash/_baseSlice.js");

/**
 * Gets the parent value at `path` of `object`.
 *
 * @private
 * @param {Object} object The object to query.
 * @param {Array} path The path to get the parent value of.
 * @returns {*} Returns the parent value.
 */
function parent(object, path) {
  return path.length < 2 ? object : baseGet(object, baseSlice(path, 0, -1));
}

module.exports = parent;


/***/ }),

/***/ "./node_modules/lodash/omit.js":
/*!*************************************!*\
  !*** ./node_modules/lodash/omit.js ***!
  \*************************************/
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

var arrayMap = __webpack_require__(/*! ./_arrayMap */ "./node_modules/lodash/_arrayMap.js"),
    baseClone = __webpack_require__(/*! ./_baseClone */ "./node_modules/lodash/_baseClone.js"),
    baseUnset = __webpack_require__(/*! ./_baseUnset */ "./node_modules/lodash/_baseUnset.js"),
    castPath = __webpack_require__(/*! ./_castPath */ "./node_modules/lodash/_castPath.js"),
    copyObject = __webpack_require__(/*! ./_copyObject */ "./node_modules/lodash/_copyObject.js"),
    customOmitClone = __webpack_require__(/*! ./_customOmitClone */ "./node_modules/lodash/_customOmitClone.js"),
    flatRest = __webpack_require__(/*! ./_flatRest */ "./node_modules/lodash/_flatRest.js"),
    getAllKeysIn = __webpack_require__(/*! ./_getAllKeysIn */ "./node_modules/lodash/_getAllKeysIn.js");

/** Used to compose bitmasks for cloning. */
var CLONE_DEEP_FLAG = 1,
    CLONE_FLAT_FLAG = 2,
    CLONE_SYMBOLS_FLAG = 4;

/**
 * The opposite of `_.pick`; this method creates an object composed of the
 * own and inherited enumerable property paths of `object` that are not omitted.
 *
 * **Note:** This method is considerably slower than `_.pick`.
 *
 * @static
 * @since 0.1.0
 * @memberOf _
 * @category Object
 * @param {Object} object The source object.
 * @param {...(string|string[])} [paths] The property paths to omit.
 * @returns {Object} Returns the new object.
 * @example
 *
 * var object = { 'a': 1, 'b': '2', 'c': 3 };
 *
 * _.omit(object, ['a', 'c']);
 * // => { 'b': '2' }
 */
var omit = flatRest(function(object, paths) {
  var result = {};
  if (object == null) {
    return result;
  }
  var isDeep = false;
  paths = arrayMap(paths, function(path) {
    path = castPath(path, object);
    isDeep || (isDeep = path.length > 1);
    return path;
  });
  copyObject(object, getAllKeysIn(object), result);
  if (isDeep) {
    result = baseClone(result, CLONE_DEEP_FLAG | CLONE_FLAT_FLAG | CLONE_SYMBOLS_FLAG, customOmitClone);
  }
  var length = paths.length;
  while (length--) {
    baseUnset(result, paths[length]);
  }
  return result;
});

module.exports = omit;


/***/ })

}]);
//# sourceMappingURL=app_client_models_AuditLogsModel_ts-app_client_ui_AuditLogStreamingConfig_ts-app_client_ui_Co-2e617b.bundle.js.map