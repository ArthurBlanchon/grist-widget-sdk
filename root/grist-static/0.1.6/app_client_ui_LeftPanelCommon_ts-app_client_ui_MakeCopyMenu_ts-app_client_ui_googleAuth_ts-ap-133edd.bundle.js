"use strict";
(self["webpackChunkgristy"] = self["webpackChunkgristy"] || []).push([["app_client_ui_LeftPanelCommon_ts-app_client_ui_MakeCopyMenu_ts-app_client_ui_googleAuth_ts-ap-133edd"],{

/***/ "./app/client/models/WorkspaceInfo.ts":
/*!********************************************!*\
  !*** ./app/client/models/WorkspaceInfo.ts ***!
  \********************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   getWorkspaceInfo: () => (/* binding */ getWorkspaceInfo),
/* harmony export */   ownerName: () => (/* binding */ ownerName),
/* harmony export */   workspaceName: () => (/* binding */ workspaceName)
/* harmony export */ });
function workspaceName(app, ws) {
  const { owner, name } = getWorkspaceInfo(app, ws);
  return [name, owner ? `@${owner.name}` : ""].join(" ").trim();
}
function ownerName(app, ws) {
  const { owner, self } = getWorkspaceInfo(app, ws);
  return self ? "" : owner ? owner.name : "";
}
function getWorkspaceInfo(app, ws) {
  const user = app.currentUser;
  const { name, owner } = ws;
  const isHome = name === "Home";
  if (!user || !owner) {
    return { owner, name };
  }
  const self = user.id === owner.id;
  const isDefault = self && isHome;
  if (ws.isSupportWorkspace) {
    return { name, self, isDefault };
  }
  if (isHome && !isDefault) {
    return { name: "", owner, self, isDefault };
  }
  if (self) {
    return { name, self, isDefault };
  }
  return { name, owner, self, isDefault };
}


/***/ }),

/***/ "./app/client/ui/LeftPanelCommon.ts":
/*!******************************************!*\
  !*** ./app/client/ui/LeftPanelCommon.ts ***!
  \******************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   createHelpTools: () => (/* binding */ createHelpTools),
/* harmony export */   cssHomeTools: () => (/* binding */ cssHomeTools),
/* harmony export */   cssLeftPanel: () => (/* binding */ cssLeftPanel),
/* harmony export */   cssLinkText: () => (/* binding */ cssLinkText),
/* harmony export */   cssMenuTrigger: () => (/* binding */ cssMenuTrigger),
/* harmony export */   cssPageColorIcon: () => (/* binding */ cssPageColorIcon),
/* harmony export */   cssPageEntry: () => (/* binding */ cssPageEntry),
/* harmony export */   cssPageEntryMain: () => (/* binding */ cssPageEntryMain),
/* harmony export */   cssPageEntrySmall: () => (/* binding */ cssPageEntrySmall),
/* harmony export */   cssPageIcon: () => (/* binding */ cssPageIcon),
/* harmony export */   cssPageLink: () => (/* binding */ cssPageLink),
/* harmony export */   cssScrollPane: () => (/* binding */ cssScrollPane),
/* harmony export */   cssSectionHeader: () => (/* binding */ cssSectionHeader),
/* harmony export */   cssSectionHeaderText: () => (/* binding */ cssSectionHeaderText),
/* harmony export */   cssSpacer: () => (/* binding */ cssSpacer),
/* harmony export */   cssSplitPageEntry: () => (/* binding */ cssSplitPageEntry),
/* harmony export */   cssTools: () => (/* binding */ cssTools),
/* harmony export */   leftPanelBasic: () => (/* binding */ leftPanelBasic)
/* harmony export */ });
/* harmony import */ var app_client_lib_helpScout__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/helpScout */ "./app/client/lib/helpScout.ts");
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var app_common_gristUrls__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/common/gristUrls */ "./app/common/gristUrls.ts");
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");







const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_1__.makeT)("LeftPanelCommon");
function createHelpTools(appModel) {
  if (!(0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_4__.isFeatureEnabled)("helpCenter")) {
    return [];
  }
  const { deploymentType } = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_5__.getGristConfig)();
  return cssSplitPageEntry(cssPageEntryMain(cssPageLink(cssPageIcon("Help"), cssLinkText(t("Help Center")), grainjs__WEBPACK_IMPORTED_MODULE_6__.dom.cls("tour-help-center"), deploymentType === "saas" ? grainjs__WEBPACK_IMPORTED_MODULE_6__.dom.on("click", () => (0,app_client_lib_helpScout__WEBPACK_IMPORTED_MODULE_0__.beaconOpenMessage)({ appModel })) : { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_4__.commonUrls.help, target: "_blank" }, (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("left-feedback"))), cssPageEntrySmall(cssPageLink(cssPageIcon("FieldLink"), { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_4__.commonUrls.help, target: "_blank" })));
}
function leftPanelBasic(appModel, panelOpen) {
  return cssLeftPanel(cssScrollPane(cssTools(cssTools.cls("-collapsed", (use) => !use(panelOpen)), cssSpacer(), createHelpTools(appModel))));
}
const cssLeftPanel = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("div", `
  flex: 1 1 0px;
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.vars.mediumFontSize};
  display: flex;
  flex-direction: column;
`);
const cssScrollPane = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("div", `
  flex: 1 1 0px;
  overflow: hidden auto;
  display: flex;
  flex-direction: column;
`);
const cssTools = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("div", `
  flex: none;
  margin-top: auto;
  padding: 16px 0 16px 0;
  cursor: default;
`);
const cssHomeTools = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)(cssTools, `
  padding-top: 0px;
  border-top: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.pagePanelsBorder};
`);
const cssSectionHeader = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("div", `
  margin: 24px 0 8px 24px;
  display: flex;
  align-items: center;
  .${cssTools.className}-collapsed > & {
    visibility: hidden;
  }
`);
const cssSectionHeaderText = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("span", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.lightText};
  text-transform: uppercase;
  font-weight: 500;
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.vars.xsmallFontSize};
  letter-spacing: 1px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`);
const cssPageEntry = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("div", `
  margin: 0px 16px 0px 0px;
  border-radius: 0 3px 3px 0;
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.text};
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.lightText};
  cursor: default;

  &:hover, &.weasel-popup-open, &-renaming {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.pageHoverBg};
  }
  &-selected, &-selected:hover, &-selected.weasel-popup-open {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.activePageBg};
    color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.activePageFg};
    --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.activePageFg};
  }
  &-disabled, &-disabled:hover, &-disabled.weasel-popup-open {
    background-color: initial;
    color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.disabledPageFg};
    --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.disabledPageFg};
  }
  .${cssTools.className}-collapsed > & {
    margin-right: 0;
  }
`);
const cssPageLink = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("a", `
  display: flex;
  align-items: center;
  height: 32px;
  line-height: 32px;
  padding-left: 24px;
  outline: none;
  cursor: pointer;
  &, &:hover, &:focus {
    text-decoration: none;
    outline: none;
    color: inherit;
  }
  .${cssTools.className}-collapsed & {
    padding-left: 16px;
  }
`);
const cssLinkText = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("span", `
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  .${cssTools.className}-collapsed & {
    display: none;
  }
`);
const cssPageIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_3__.icon, `
  flex: none;
  margin-right: var(--page-icon-margin, 8px);
  .${cssTools.className}-collapsed & {
    margin-right: 0;
  }
`);
const cssPageColorIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_3__.colorIcon, `
  flex: none;
  margin-right: var(--page-icon-margin, 8px);
  .${cssTools.className}-collapsed & {
    margin-right: 0;
  }
`);
const cssSpacer = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("div", `
  height: 18px;
`);
const cssSplitPageEntry = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("div", `
  display: flex;
  align-items: center;
`);
const cssPageEntryMain = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)(cssPageEntry, `
  flex: auto;
  margin: 0;
  min-width: 0px;
`);
const cssPageEntrySmall = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)(cssPageEntry, `
  flex: none;
  border-radius: 3px;
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.controlFg};
  & > .${cssPageLink.className} {
    padding: 0 8px 0 16px;
  }
  &:hover {
    --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.controlHoverFg};
  }
  .${cssTools.className}-collapsed & {
    display: none;
  }
`);
const cssMenuTrigger = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("div", `
  margin: 0 4px 0 auto;
  height: 24px;
  width: 24px;
  padding: 4px;
  line-height: 0px;
  border-radius: 3px;
  cursor: default;
  display: none;
  .${cssPageLink.className}:hover > &, &.weasel-popup-open {
    display: block;
  }
  &:hover, &.weasel-popup-open {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.pageOptionsHoverBg};
  }
  .${cssPageEntry.className}-selected &:hover, .${cssPageEntry.className}-selected &.weasel-popup-open {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.pageOptionsSelectedHoverBg};
  }
`);


/***/ }),

/***/ "./app/client/ui/MakeCopyMenu.ts":
/*!***************************************!*\
  !*** ./app/client/ui/MakeCopyMenu.ts ***!
  \***************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   cssField: () => (/* binding */ cssField),
/* harmony export */   cssLabel: () => (/* binding */ cssLabel),
/* harmony export */   downloadDocModal: () => (/* binding */ downloadDocModal),
/* harmony export */   makeCopy: () => (/* binding */ makeCopy),
/* harmony export */   replaceTrunkWithFork: () => (/* binding */ replaceTrunkWithFork)
/* harmony export */ });
/* harmony import */ var app_client_Hooks__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/Hooks */ "../ext/app/client/HookStub.ts");
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/models/AppModel */ "./app/client/models/AppModel.ts");
/* harmony import */ var app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/models/gristUrlState */ "./app/client/models/gristUrlState.ts");
/* harmony import */ var app_client_models_WorkspaceInfo__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/models/WorkspaceInfo */ "./app/client/models/WorkspaceInfo.ts");
/* harmony import */ var app_client_ui_cssInput__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui/cssInput */ "./app/client/ui/cssInput.ts");
/* harmony import */ var app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/client/ui2018/buttons */ "./app/client/ui2018/buttons.ts");
/* harmony import */ var app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/client/ui2018/checkbox */ "./app/client/ui2018/checkbox.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_loaders__WEBPACK_IMPORTED_MODULE_9__ = __webpack_require__(/*! app/client/ui2018/loaders */ "./app/client/ui2018/loaders.ts");
/* harmony import */ var app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_10__ = __webpack_require__(/*! app/client/ui2018/menus */ "./app/client/ui2018/menus.ts");
/* harmony import */ var app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_11__ = __webpack_require__(/*! app/client/ui2018/modals */ "./app/client/ui2018/modals.ts");
/* harmony import */ var app_common_roles__WEBPACK_IMPORTED_MODULE_12__ = __webpack_require__(/*! app/common/roles */ "./app/common/roles.ts");
/* harmony import */ var app_common_UserAPI__WEBPACK_IMPORTED_MODULE_13__ = __webpack_require__(/*! app/common/UserAPI */ "./app/common/UserAPI.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_14__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");















const sortBy = __webpack_require__(/*! lodash/sortBy */ "./node_modules/lodash/sortBy.js");
const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_1__.makeT)("MakeCopyMenu");
async function replaceTrunkWithFork(doc, pageModel, origUrlId) {
  const { appModel } = pageModel;
  const trunkAccess = (await appModel.api.getDoc(origUrlId)).access;
  if (!app_common_roles__WEBPACK_IMPORTED_MODULE_12__.canEdit(trunkAccess)) {
    (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_11__.modal)((ctl) => [
      (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_11__.cssModalBody)(t("Replacing the original requires editing rights on the original document.")),
      (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_11__.cssModalButtons)((0,app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_6__.bigBasicButton)(t("Cancel"), grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.on("click", () => ctl.close())))
    ]);
    return;
  }
  const docApi = appModel.api.getDocAPI(origUrlId);
  const cmp = await docApi.compareDoc(doc.id);
  let titleText = t("Update Original");
  let buttonText = t("Update");
  let warningText = t("The original version of this document will be updated.");
  if (cmp.summary === "left" || cmp.summary === "both") {
    titleText = t("Original Has Modifications");
    buttonText = t("Overwrite");
    warningText = `${warningText} ${t("Be careful, the original has changes not in this document. Those changes will be overwritten.")}`;
  } else if (cmp.summary === "unrelated") {
    titleText = t("Original Looks Unrelated");
    buttonText = t("Overwrite");
    warningText = `${warningText} ${t("It will be overwritten, losing any content not in this document.")}`;
  } else if (cmp.summary === "same") {
    titleText = t("Original Looks Identical");
    warningText = `${warningText} ${t("However, it appears to be already identical.")}`;
  }
  (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_11__.confirmModal)(titleText, buttonText, async () => {
    try {
      await docApi.replace({ sourceDocId: doc.id });
      pageModel.clearUnsavedChanges();
      await (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().pushUrl({ doc: origUrlId });
    } catch (e) {
      (0,app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_2__.reportError)(e);
    }
  }, { explanation: warningText });
}
function allowOtherOrgs(doc, app) {
  const org = app.currentOrg;
  const isPersonalOrg = Boolean(org && org.owner);
  if (isPersonalOrg) {
    return true;
  }
  if (doc.public || app_common_roles__WEBPACK_IMPORTED_MODULE_12__.canEditAccess(doc.trunkAccess || doc.access)) {
    return true;
  }
  return false;
}
async function makeCopy(options) {
  const { pageModel, doc, modalTitle } = options;
  const { appModel } = pageModel;
  let orgs = allowOtherOrgs(doc, appModel) ? await appModel.api.getOrgs(true) : null;
  if (orgs) {
    orgs = orgs.filter((o) => !(0,app_common_UserAPI__WEBPACK_IMPORTED_MODULE_13__.isTemplatesOrg)(o));
  }
  (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_11__.saveModal)((ctl, owner) => {
    const saveCopyModal = SaveCopyModal.create(owner, { pageModel, doc, orgs });
    return {
      title: modalTitle,
      body: saveCopyModal.buildDom(),
      saveFunc: () => saveCopyModal.save(),
      saveDisabled: saveCopyModal.saveDisabled,
      width: "normal"
    };
  });
}
class SaveCopyModal extends grainjs__WEBPACK_IMPORTED_MODULE_14__.Disposable {
  constructor(_params) {
    super();
    this._params = _params;
    this._pageModel = this._params.pageModel;
    this._app = this._pageModel.appModel;
    this._doc = this._params.doc;
    this._orgs = this._params.orgs;
    this._workspaces = grainjs__WEBPACK_IMPORTED_MODULE_14__.Observable.create(this, null);
    this._destName = grainjs__WEBPACK_IMPORTED_MODULE_14__.Observable.create(this, "");
    this._destOrg = grainjs__WEBPACK_IMPORTED_MODULE_14__.Observable.create(this, this._app.currentOrg);
    this._destWS = grainjs__WEBPACK_IMPORTED_MODULE_14__.Observable.create(this, this._doc.workspace);
    this._asTemplate = grainjs__WEBPACK_IMPORTED_MODULE_14__.Observable.create(this, false);
    this._saveDisabled = grainjs__WEBPACK_IMPORTED_MODULE_14__.Computed.create(this, this._destWS, this._destName, (use, ws, name) => !name.trim() || !ws || !app_common_roles__WEBPACK_IMPORTED_MODULE_12__.canEdit(ws.access));
    this._showWorkspaces = grainjs__WEBPACK_IMPORTED_MODULE_14__.Computed.create(this, this._destOrg, (use, org) => {
      var _a, _b, _c, _d, _e;
      if (!org) {
        return false;
      }
      if (org.id === ((_a = this._app.currentOrg) == null ? void 0 : _a.id)) {
        const workspaces = (_c = (_b = this._app.currentFeatures) == null ? void 0 : _b.workspaces) != null ? _c : true;
        const numberAllowed = (_e = (_d = this._app.currentFeatures) == null ? void 0 : _d.maxWorkspacesPerOrg) != null ? _e : 2;
        return workspaces && numberAllowed > 1;
      }
      return true;
    });
    if (this._doc.name !== "Untitled") {
      this._destName.set(this._doc.name + " (copy)");
    }
    if (this._orgs && this._app.currentOrg) {
      const orgId = this._app.currentOrg.id;
      const newOrg = this._orgs.find((org) => org.id === orgId) || this._orgs[0];
      this._destOrg.set(newOrg);
    }
    this.autoDispose((0,grainjs__WEBPACK_IMPORTED_MODULE_14__.subscribe)(this._destOrg, (use, org) => this._updateWorkspaces(org).catch(app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_2__.reportError)));
  }
  get saveDisabled() {
    return this._saveDisabled;
  }
  async save() {
    const ws = this._destWS.get();
    if (!ws) {
      throw new Error(t("No destination workspace"));
    }
    const api = this._app.api;
    const org = this._destOrg.get();
    const destName = this._destName.get();
    try {
      const doc = await api.copyDoc(this._doc.id, ws.id, {
        documentName: destName,
        asTemplate: this._asTemplate.get()
      });
      this._pageModel.clearUnsavedChanges();
      await (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().pushUrl({ org: (org == null ? void 0 : org.domain) || void 0, doc, docPage: (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().state.get().docPage });
    } catch (err) {
      if (err.status === 403) {
        throw new Error(err.details.userError || err.message);
      }
      throw err;
    }
  }
  buildDom() {
    return [
      cssField(cssLabel(t("Name")), (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.input)(this._destName, { onInput: true }, { placeholder: t("Enter document name") }, grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.cls(app_client_ui_cssInput__WEBPACK_IMPORTED_MODULE_5__.cssInput.className), (elem) => {
        setTimeout(() => {
          elem.focus();
        }, 20);
      }, grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.on("focus", (ev, elem) => {
        elem.select();
      }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__.testId)("copy-dest-name"))),
      cssField(cssLabel(t("As Template")), cssCheckbox(this._asTemplate, t("Include the structure without any of the data."), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__.testId)("save-as-template"))),
      this._orgs ? cssField(cssLabel(t("Organization")), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_10__.select)(this._destOrg, this._orgs.map((value) => ({ value, label: value.name }))), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__.testId)("copy-dest-org")) : null,
      grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.domComputed((use) => use(this._showWorkspaces) && use(this._workspaces), (wss) => wss === false ? null : wss && wss.length === 0 ? cssWarningText(t("You do not have write access to this site"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__.testId)("copy-warning")) : [
        cssField(cssLabel(t("Workspace")), wss === null ? cssSpinner((0,app_client_ui2018_loaders__WEBPACK_IMPORTED_MODULE_9__.loadingSpinner)()) : (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_10__.select)(this._destWS, wss.map((value) => ({
          value,
          label: (0,app_client_models_WorkspaceInfo__WEBPACK_IMPORTED_MODULE_4__.workspaceName)(this._app, value),
          disabled: !app_common_roles__WEBPACK_IMPORTED_MODULE_12__.canEdit(value.access)
        }))), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__.testId)("copy-dest-workspace")),
        wss ? grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.domComputed(this._destWS, (destWs) => destWs && !app_common_roles__WEBPACK_IMPORTED_MODULE_12__.canEdit(destWs.access) ? cssWarningText(t("You do not have write access to the selected workspace"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__.testId)("copy-warning")) : null) : null
      ])
    ];
  }
  async _updateWorkspaces(org) {
    this._workspaces.set(null);
    this._destWS.set(null);
    try {
      let wss = org ? await this._app.api.getOrgWorkspaces(org.id) : [];
      if (this._destOrg.get() !== org) {
        return;
      }
      wss = sortBy(wss, (ws) => [ws.isSupportWorkspace, (0,app_client_models_WorkspaceInfo__WEBPACK_IMPORTED_MODULE_4__.ownerName)(this._app, ws).toLowerCase(), ws.name.toLowerCase()]);
      wss = wss.filter((ws) => !ws.isSupportWorkspace);
      let defaultWS;
      const showWorkspaces = org && !org.owner;
      if (showWorkspaces) {
        defaultWS = wss.find((ws) => ws.id === this._doc.workspace.id);
      } else {
        defaultWS = wss.find((ws) => (0,app_client_models_WorkspaceInfo__WEBPACK_IMPORTED_MODULE_4__.getWorkspaceInfo)(this._app, ws).isDefault && app_common_roles__WEBPACK_IMPORTED_MODULE_12__.canEdit(ws.access));
      }
      const firstWritable = wss.find((ws) => app_common_roles__WEBPACK_IMPORTED_MODULE_12__.canEdit(ws.access));
      if (firstWritable) {
        this._workspaces.set(wss);
        this._destWS.set(defaultWS || firstWritable);
      } else {
        this._workspaces.set([]);
        this._destWS.set(null);
      }
    } catch (e) {
      this._workspaces.set([]);
      this._destWS.set(null);
      throw e;
    }
  }
}
function downloadDocModal(doc, pageModel) {
  return (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_11__.modal)((ctl, owner) => {
    const selected = grainjs__WEBPACK_IMPORTED_MODULE_14__.Observable.create(owner, "full");
    return [
      (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_11__.cssModalTitle)(t(`Download document`)),
      (0,app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_7__.cssRadioCheckboxOptions)((0,app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_7__.radioCheckboxOption)(selected, "full", t("Download full document and history")), (0,app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_7__.radioCheckboxOption)(selected, "nohistory", t("Remove document history (can significantly reduce file size)")), (0,app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_7__.radioCheckboxOption)(selected, "template", t("Remove all data but keep the structure to use as a template"))),
      (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_11__.cssModalButtons)(grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.domComputed((use) => (0,app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_6__.bigPrimaryButtonLink)(t(`Download`), app_client_Hooks__WEBPACK_IMPORTED_MODULE_0__.hooks.maybeModifyLinkAttrs({
        href: pageModel.appModel.api.getDocAPI(doc.id).getDownloadUrl({
          template: use(selected) === "template",
          removeHistory: use(selected) === "nohistory" || use(selected) === "template"
        }),
        target: "_blank",
        download: ""
      }), grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.on("click", () => {
        ctl.close();
      }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__.testId)("download-button-link"))), (0,app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_6__.bigBasicButton)(t("Cancel"), grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.on("click", () => {
        ctl.close();
      })))
    ];
  });
}
const cssField = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)("div", `
  margin: 16px 0;
  display: flex;
`);
const cssLabel = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)("label", `
  font-weight: normal;
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__.vars.mediumFontSize};
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__.theme.text};
  margin: 8px 16px 0 0;
  white-space: nowrap;
  width: 80px;
  flex: none;
`);
const cssWarningText = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)("div", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_8__.theme.errorText};
  margin-top: 8px;
`);
const cssSpinner = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)("div", `
  text-align: center;
  flex: 1;
  height: 30px;
`);
const cssCheckbox = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)(app_client_ui2018_checkbox__WEBPACK_IMPORTED_MODULE_7__.labeledSquareCheckbox, `
  margin-top: 8px;
`);


/***/ }),

/***/ "./app/client/ui/googleAuth.ts":
/*!*************************************!*\
  !*** ./app/client/ui/googleAuth.ts ***!
  \*************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   ACCESS_DENIED: () => (/* binding */ ACCESS_DENIED),
/* harmony export */   AUTH_INTERRUPTED: () => (/* binding */ AUTH_INTERRUPTED),
/* harmony export */   canReadPrivateFiles: () => (/* binding */ canReadPrivateFiles),
/* harmony export */   getGoogleCodeForReading: () => (/* binding */ getGoogleCodeForReading),
/* harmony export */   getGoogleCodeForSending: () => (/* binding */ getGoogleCodeForSending)
/* harmony export */ });
/* harmony import */ var app_client_lib_browserGlobals__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/browserGlobals */ "./app/client/lib/browserGlobals.js");

const G = (0,app_client_lib_browserGlobals__WEBPACK_IMPORTED_MODULE_0__.get)("window");
const ACCESS_DENIED = "access_denied";
const AUTH_INTERRUPTED = "auth_interrupted";
const APP_SCOPE = "https://www.googleapis.com/auth/drive.file";
const READ_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
function getGoogleCodeForSending(owner) {
  return getGoogleAuthCode(owner, APP_SCOPE);
}
function getGoogleCodeForReading(owner) {
  const gristConfig = window.gristConfig || {};
  return getGoogleAuthCode(owner, gristConfig.googleDriveScope || APP_SCOPE);
}
function canReadPrivateFiles() {
  const gristConfig = window.gristConfig || {};
  return gristConfig.googleDriveScope === READ_SCOPE;
}
function getGoogleAuthCode(owner, scope) {
  const authLink = getGoogleAuthEndpoint(scope);
  const authWindow = openPopup(authLink);
  return new Promise((resolve, reject) => {
    attachListener(owner, authWindow, async (event) => {
      if (!event || authWindow.closed) {
        reject(new Error(AUTH_INTERRUPTED));
        return;
      }
      authWindow.close();
      if (owner.isDisposed()) {
        reject(new Error(AUTH_INTERRUPTED));
        return;
      }
      const response = event.data || {};
      if (response.error === "access_denied") {
        reject(new Error(ACCESS_DENIED));
        return;
      }
      if (!response.code) {
        reject(new Error(response.error || "Missing authorization code"));
        return;
      }
      resolve(response.code);
    });
  });
}
function attachListener(owner, popup, listener) {
  const wrapped = (e) => {
    if (e.source !== popup) {
      return;
    }
    if (owner.isDisposed()) {
      return;
    }
    listener(e);
    listener = () => {
    };
  };
  const closeHandler = onClose(popup, () => {
    listener(null);
    listener = () => {
    };
  });
  owner.onDispose(closeHandler);
  G.window.addEventListener("message", wrapped);
  owner.onDispose(() => {
    G.window.removeEventListener("message", wrapped);
  });
}
function onClose(window2, clb) {
  const interval = setInterval(() => {
    if (window2.closed) {
      clearInterval(interval);
      clb();
    }
  }, 1e3);
  return () => clearInterval(interval);
}
function openPopup(url) {
  const width = 600;
  const height = 650;
  const left = window.screenX + (screen.width - width) / 2;
  const top = (screen.height - height) / 4;
  let windowFeatures = `top=${top},left=${left},menubar=no,location=no,resizable=yes,scrollbars=yes,status=yes,height=${height},width=${width}`;
  if (screen.width <= width || screen.height <= height) {
    windowFeatures = "";
  }
  const authWindow = G.window.open(url, "GoogleAuthPopup", windowFeatures);
  if (!authWindow) {
    throw new Error("This method should be invoked synchronously");
  }
  return authWindow;
}
function getGoogleAuthEndpoint(scope) {
  return new URL(`auth/google?scope=${scope}`, window.location.origin).href;
}


/***/ }),

/***/ "./app/client/ui/mouseDrag.ts":
/*!************************************!*\
  !*** ./app/client/ui/mouseDrag.ts ***!
  \************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   mouseDrag: () => (/* binding */ mouseDrag),
/* harmony export */   mouseDragElem: () => (/* binding */ mouseDragElem),
/* harmony export */   mouseDragMatchElem: () => (/* binding */ mouseDragMatchElem)
/* harmony export */ });
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");

function mouseDragElem(elem, onStart) {
  elem.style.userSelect = "none";
  return grainjs__WEBPACK_IMPORTED_MODULE_0__.dom.onElem(elem, "mousedown", (ev, el) => _startDragging(ev, el, onStart));
}
function mouseDrag(onStart) {
  return (elem) => {
    mouseDragElem(elem, onStart);
  };
}
function mouseDragMatchElem(elem, selector, onStart) {
  return grainjs__WEBPACK_IMPORTED_MODULE_0__.dom.onMatchElem(elem, selector, "mousedown", (ev, el) => _startDragging(ev, el, onStart));
}
function _startDragging(startEv, elem, onStart) {
  const dragHandler = onStart(startEv, elem);
  if (dragHandler) {
    let stop = function(stopEv) {
      moveLis.dispose();
      upLis.dispose();
      onStop(stopEv);
    };
    const { onMove, onStop } = dragHandler;
    const upLis = grainjs__WEBPACK_IMPORTED_MODULE_0__.dom.onElem(document, "mouseup", stop, { useCapture: true });
    const moveLis = grainjs__WEBPACK_IMPORTED_MODULE_0__.dom.onElem(document, "mousemove", onMove, { useCapture: true });
  }
}


/***/ })

}]);
//# sourceMappingURL=app_client_ui_LeftPanelCommon_ts-app_client_ui_MakeCopyMenu_ts-app_client_ui_googleAuth_ts-ap-133edd.bundle.js.map