(self["webpackChunkgristy"] = self["webpackChunkgristy"] || []).push([["app_client_ui_AppHeader_ts-app_client_ui_TopBar_ts"],{

/***/ "./app/client/models/TelemetryModel.ts":
/*!*********************************************!*\
  !*** ./app/client/models/TelemetryModel.ts ***!
  \*********************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   TelemetryModelImpl: () => (/* binding */ TelemetryModelImpl)
/* harmony export */ });
/* harmony import */ var app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/models/AppModel */ "./app/client/models/AppModel.ts");
/* harmony import */ var app_common_InstallAPI__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/common/InstallAPI */ "./app/common/InstallAPI.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");



class TelemetryModelImpl extends grainjs__WEBPACK_IMPORTED_MODULE_2__.Disposable {
  constructor(_appModel) {
    super();
    this.prefs = grainjs__WEBPACK_IMPORTED_MODULE_2__.Observable.create(this, null);
    this._installAPI = new app_common_InstallAPI__WEBPACK_IMPORTED_MODULE_1__.InstallAPIImpl((0,app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_0__.getHomeUrl)());
  }
  async fetchTelemetryPrefs() {
    const prefs = await this._installAPI.getInstallPrefs();
    (0,grainjs__WEBPACK_IMPORTED_MODULE_2__.bundleChanges)(() => {
      this.prefs.set(prefs.telemetry);
    });
  }
  async updateTelemetryPrefs(prefs) {
    await this._installAPI.updateInstallPrefs({ telemetry: prefs });
    await this.fetchTelemetryPrefs();
  }
}


/***/ }),

/***/ "./app/client/ui/AccountWidget.ts":
/*!****************************************!*\
  !*** ./app/client/ui/AccountWidget.ts ***!
  \****************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AccountWidget: () => (/* binding */ AccountWidget),
/* harmony export */   cssUserIcon: () => (/* binding */ cssUserIcon)
/* harmony export */ });
/* harmony import */ var app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/models/gristUrlState */ "./app/client/models/gristUrlState.ts");
/* harmony import */ var app_client_ui_AdminPanelName__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/ui/AdminPanelName */ "./app/client/ui/AdminPanelName.ts");
/* harmony import */ var app_client_ui_OpenUserManager__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui/OpenUserManager */ "./app/client/ui/OpenUserManager.ts");
/* harmony import */ var app_client_ui_UserImage__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/ui/UserImage */ "./app/client/ui/UserImage.ts");
/* harmony import */ var app_client_ui_viewport__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/ui/viewport */ "./app/client/ui/viewport.ts");
/* harmony import */ var app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui2018/buttons */ "./app/client/ui2018/buttons.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! app/client/ui2018/menus */ "./app/client/ui2018/menus.ts");
/* harmony import */ var app_common_gristUrls__WEBPACK_IMPORTED_MODULE_9__ = __webpack_require__(/*! app/common/gristUrls */ "./app/common/gristUrls.ts");
/* harmony import */ var app_common_roles__WEBPACK_IMPORTED_MODULE_10__ = __webpack_require__(/*! app/common/roles */ "./app/common/roles.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_11__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var popweasel__WEBPACK_IMPORTED_MODULE_12__ = __webpack_require__(/*! popweasel */ "./node_modules/popweasel/dist/index.js");
/* harmony import */ var popweasel__WEBPACK_IMPORTED_MODULE_12___default = /*#__PURE__*/__webpack_require__.n(popweasel__WEBPACK_IMPORTED_MODULE_12__);
/* harmony import */ var app_client_ui_SiteSwitcher__WEBPACK_IMPORTED_MODULE_13__ = __webpack_require__(/*! app/client/ui/SiteSwitcher */ "./app/client/ui/SiteSwitcher.ts");
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_14__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_15__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");
















const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_14__.makeT)("AccountWidget");
class AccountWidget extends grainjs__WEBPACK_IMPORTED_MODULE_11__.Disposable {
  constructor(_appModel, _docPageModel) {
    super();
    this._appModel = _appModel;
    this._docPageModel = _docPageModel;
  }
  buildDom() {
    return cssAccountWidget(grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.domComputed((use) => {
      const isTemplate = Boolean(this._docPageModel && use(this._docPageModel.isTemplate));
      const user = this._appModel.currentValidUser;
      if (!user && isTemplate) {
        return this._buildUseThisTemplateButton();
      } else if (!user) {
        return this._buildSignInAndSignUpButtons();
      } else {
        return this._buildAccountMenuButton(user);
      }
    }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("dm-account"));
  }
  _buildAccountMenuButton(user) {
    return cssUserIcon((0,app_client_ui_UserImage__WEBPACK_IMPORTED_MODULE_3__.createUserImage)(user, "medium", (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("user-icon")), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menu)(() => this._makeAccountMenu(user), { placement: "bottom-end" }));
  }
  _buildSignInAndSignUpButtons() {
    return [
      cssSigninButton(t("Sign In"), cssSigninButton.cls("-secondary"), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.on("click", () => {
        var _a;
        (_a = this._docPageModel) == null ? void 0 : _a.clearUnsavedChanges();
      }), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.attr("href", (use) => {
        use((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().state);
        return (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.getLoginUrl)();
      }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("user-sign-in")),
      cssSigninButton(t("Sign Up"), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.on("click", () => {
        var _a;
        (_a = this._docPageModel) == null ? void 0 : _a.clearUnsavedChanges();
      }), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.attr("href", (use) => {
        use((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().state);
        return (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.getSignupUrl)();
      }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("user-sign-up"))
    ];
  }
  _buildUseThisTemplateButton() {
    return cssUseThisTemplateButton(t("Use This Template"), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.attr("href", (use) => {
      const { doc: srcDocId } = use((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().state);
      return (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.getLoginOrSignupUrl)({ srcDocId });
    }), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.on("click", () => {
      var _a;
      (_a = this._docPageModel) == null ? void 0 : _a.clearUnsavedChanges();
    }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("dm-account-use-this-template"));
  }
  _makeAccountMenu(user) {
    const currentOrg = this._appModel.currentOrg;
    const documentSettingsItem = this._docPageModel ? (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItemLink)((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().setLinkUrl({ docPage: "settings" }), t("Document Settings"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("dm-doc-settings")) : null;
    const mobileModeToggle = (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItem)(app_client_ui_viewport__WEBPACK_IMPORTED_MODULE_4__.toggleViewport, cssSmallDeviceOnly.cls(""), t("Toggle Mobile Mode"), cssCheckmark("Tick", grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.show(app_client_ui_viewport__WEBPACK_IMPORTED_MODULE_4__.viewportEnabled)), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("usermenu-toggle-mobile"));
    if (!user) {
      return [
        (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItemLink)({ href: (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.getLoginOrSignupUrl)() }, t("Sign in")),
        (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuDivider)(),
        documentSettingsItem,
        (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItemLink)({ href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_9__.commonUrls.plans }, t("Pricing")),
        mobileModeToggle
      ];
    }
    const users = this._appModel.topAppModel.users;
    const isExternal = (user == null ? void 0 : user.loginMethod) === "External";
    return [
      cssUserInfo((0,app_client_ui_UserImage__WEBPACK_IMPORTED_MODULE_3__.createUserImage)(user, "large"), cssUserName((0,grainjs__WEBPACK_IMPORTED_MODULE_11__.dom)("span", user.name, (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("usermenu-name")), cssEmail(user.email, (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("usermenu-email")))),
      (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItemLink)((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().setLinkUrl({ account: "account" }), t("Profile Settings"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("dm-account-settings")),
      documentSettingsItem,
      !this._docPageModel && currentOrg && this._appModel.isTeamSite ? (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItem)(() => (0,app_client_ui_OpenUserManager__WEBPACK_IMPORTED_MODULE_2__.manageTeamUsers)({ org: currentOrg, user, api: this._appModel.api }), app_common_roles__WEBPACK_IMPORTED_MODULE_10__.canEditAccess(currentOrg.access) ? t("Manage Team") : t("Access Details"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("dm-org-access")) : null,
      this._maybeBuildBillingPageMenuItem(),
      this._maybeBuildActivationPageMenuItem(),
      this._maybeBuildAdminPanelMenuItem(),
      this._maybeBuildSupportGristButton(),
      mobileModeToggle,
      this._appModel.topAppModel.isSingleOrg || !(0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_9__.isFeatureEnabled)("multiAccounts") ? [] : [
        (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuDivider)(),
        (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuSubHeader)(grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.text((use) => use(users).length > 1 ? t("Switch Accounts") : t("Accounts"))),
        grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.forEach(users, (_user) => {
          if (_user.id === user.id) {
            return null;
          }
          return (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItem)(() => this._switchAccount(_user), cssSmallIconWrap((0,app_client_ui_UserImage__WEBPACK_IMPORTED_MODULE_3__.createUserImage)(_user, "small")), cssOtherEmail(_user.email, (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("usermenu-other-email")));
        }),
        isExternal ? null : (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItemLink)({ href: (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.getLoginUrl)() }, t("Add Account"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("dm-add-account"))
      ],
      (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItemLink)({ href: (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.getLogoutUrl)() }, t("Sign Out"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("dm-log-out")),
      (0,app_client_ui_SiteSwitcher__WEBPACK_IMPORTED_MODULE_13__.maybeAddSiteSwitcherSection)(this._appModel)
    ];
  }
  async _switchAccount(user) {
    await this._appModel.switchUser(user);
    if ((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().state.get().doc) {
      window.location.reload(true);
      return;
    }
    this._appModel.topAppModel.initialize();
  }
  _maybeBuildBillingPageMenuItem() {
    const { deploymentType } = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_15__.getGristConfig)();
    if (deploymentType !== "saas") {
      return null;
    }
    const { currentValidUser, currentOrg, isTeamSite } = this._appModel;
    const canViewBillingPage = Boolean(currentOrg && currentOrg.billingAccount && (currentOrg.billingAccount.isManager || (currentValidUser == null ? void 0 : currentValidUser.isSupport) || this._appModel.isInstallAdmin()));
    return isTeamSite ? canViewBillingPage ? (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItemLink)((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().setLinkUrl({ billing: "billing" }), t("Billing Account")) : (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItem)(() => null, t("Billing Account"), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.cls("disabled", true)) : (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItem)(() => this._appModel.showUpgradeModal(), t("Upgrade Plan"));
  }
  _maybeBuildActivationPageMenuItem() {
    const { deploymentType } = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_15__.getGristConfig)();
    if (deploymentType !== "enterprise" || !this._appModel.isInstallAdmin()) {
      return null;
    }
    return (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItemLink)(t("Activation"), (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().setLinkUrl({ activation: "activation" }));
  }
  _maybeBuildAdminPanelMenuItem() {
    var _a;
    if ((_a = this._appModel.currentUser) == null ? void 0 : _a.isInstallAdmin) {
      return (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItemLink)((0,app_client_ui_AdminPanelName__WEBPACK_IMPORTED_MODULE_1__.getAdminPanelName)(), (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().setLinkUrl({ adminPanel: "admin" }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("usermenu-admin-panel"));
    }
  }
  _maybeBuildSupportGristButton() {
    const { deploymentType } = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_15__.getGristConfig)();
    const isEnabled = deploymentType === "core" && (0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_9__.isFeatureEnabled)("supportGrist");
    if (isEnabled) {
      return (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItemLink)(t("Support Grist"), " \u{1F49B}", { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_9__.commonUrls.githubSponsorGristLabs, target: "_blank" }, (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.testId)("usermenu-support-grist"));
    }
  }
}
const cssAccountWidget = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  display: flex;
  margin-right: 16px;
  white-space: nowrap;
`);
const cssUserIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  height: 48px;
  width: 48px;
  padding: 8px;
  cursor: pointer;
`);
const cssUserInfo = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  padding: 12px 24px 12px 16px;
  min-width: 200px;
  display: flex;
  align-items: center;
`);
const cssUserName = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  margin-left: 8px;
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.vars.mediumFontSize};
  font-weight: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.vars.headerControlTextWeight};
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.theme.text};
`);
const cssEmail = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  margin-top: 4px;
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.vars.smallFontSize};
  font-weight: initial;
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.theme.lightText};
`);
const cssSmallIconWrap = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  flex: none;
  margin: -4px 8px -4px 0px;
`);
const cssOtherEmail = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.theme.lightText};
  .${popweasel__WEBPACK_IMPORTED_MODULE_12__.cssMenuItem.className}-sel & {
    color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.theme.menuItemSelectedFg};
  }
`);
const cssCheckmark = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_7__.icon, `
  flex: none;
  margin-left: 16px;
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.theme.accentIcon};
`);
const cssSmallDeviceOnly = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)(app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_8__.menuItem, `
  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.mediaDeviceNotSmall} {
    & {
      display: none;
    }
  }
`);
const cssSigninButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)(app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_5__.bigPrimaryButtonLink, `
  display: flex;
  align-items: center;
  font-weight: 700;
  min-height: unset;
  height: 36px;
  padding: 8px 16px 8px 16px;
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.vars.mediumFontSize};

  &-secondary, &-secondary:hover {
    background-color: transparent;
    border-color: transparent;
    color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_6__.theme.text};
  }
`);
const cssUseThisTemplateButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)(app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_5__.primaryButtonLink, `
  margin: 8px;
`);


/***/ }),

/***/ "./app/client/ui/AdminPanelName.ts":
/*!*****************************************!*\
  !*** ./app/client/ui/AdminPanelName.ts ***!
  \*****************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   getAdminPanelName: () => (/* binding */ getAdminPanelName)
/* harmony export */ });
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");

const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__.makeT)("AdminPanel");
function getAdminPanelName() {
  return t("Admin Panel");
}


/***/ }),

/***/ "./app/client/ui/AppHeader.ts":
/*!************************************!*\
  !*** ./app/client/ui/AppHeader.ts ***!
  \************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AppHeader: () => (/* binding */ AppHeader),
/* harmony export */   productPill: () => (/* binding */ productPill)
/* harmony export */ });
/* harmony import */ var app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/models/gristUrlState */ "./app/client/models/gristUrlState.ts");
/* harmony import */ var app_client_ui_CustomThemes__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/ui/CustomThemes */ "./app/client/ui/CustomThemes.ts");
/* harmony import */ var app_client_ui_PagePanels__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui/PagePanels */ "./app/client/ui/PagePanels.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_common_version__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/common/version */ "./stubs/app/common/version.ts");
/* harmony import */ var app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui2018/menus */ "./app/client/ui2018/menus.ts");
/* harmony import */ var app_common_gristUrls__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/common/gristUrls */ "./app/common/gristUrls.ts");
/* harmony import */ var app_common_UserAPI__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/common/UserAPI */ "./app/common/UserAPI.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var app_common_roles__WEBPACK_IMPORTED_MODULE_9__ = __webpack_require__(/*! app/common/roles */ "./app/common/roles.ts");
/* harmony import */ var app_client_ui_OpenUserManager__WEBPACK_IMPORTED_MODULE_10__ = __webpack_require__(/*! app/client/ui/OpenUserManager */ "./app/client/ui/OpenUserManager.ts");
/* harmony import */ var app_client_ui_SiteSwitcher__WEBPACK_IMPORTED_MODULE_11__ = __webpack_require__(/*! app/client/ui/SiteSwitcher */ "./app/client/ui/SiteSwitcher.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_12__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_13__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_14__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");
/* harmony import */ var app_client_lib_domUtils__WEBPACK_IMPORTED_MODULE_15__ = __webpack_require__(/*! app/client/lib/domUtils */ "./app/client/lib/domUtils.ts");
/* harmony import */ var app_client_ui_UserImage__WEBPACK_IMPORTED_MODULE_16__ = __webpack_require__(/*! app/client/ui/UserImage */ "./app/client/ui/UserImage.ts");

















const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_13__.makeT)("AppHeader");
const testId = (0,app_client_lib_domUtils__WEBPACK_IMPORTED_MODULE_15__.makeTestId)("test-dm-");
const productPills = {
  "professional": null,
  "team": null,
  "teamFree": "Free"
};
class AppHeader extends grainjs__WEBPACK_IMPORTED_MODULE_12__.Disposable {
  constructor(_appModel, _docPageModel) {
    super();
    this._appModel = _appModel;
    this._docPageModel = _docPageModel;
    this._currentOrg = this._appModel.currentOrg;
    this._appLogoOrg = grainjs__WEBPACK_IMPORTED_MODULE_12__.Computed.create(this, (use) => {
      var _a;
      const availableOrgs = use(this._appModel.topAppModel.orgs);
      const currentOrgName = (_a = this._appModel.currentOrgName || this._docPageModel && use(this._docPageModel.currentOrgName)) != null ? _a : "";
      const lastVisitedOrgDomain = use(this._appModel.lastVisitedOrgDomain);
      return this._getAppLogoOrgNameAndLink({ availableOrgs, currentOrgName, lastVisitedOrgDomain });
    });
    this._appLogoOrgName = grainjs__WEBPACK_IMPORTED_MODULE_12__.Computed.create(this, this._appLogoOrg, (_use, { name }) => name);
    this._appLogoOrgLink = grainjs__WEBPACK_IMPORTED_MODULE_12__.Computed.create(this, this._appLogoOrg, (_use, { link }) => link);
  }
  buildDom() {
    var _a, _b;
    const customImage = (_b = (_a = this._appModel.currentOrg) == null ? void 0 : _a.orgPrefs) == null ? void 0 : _b.customLogoUrl;
    const variant = () => [app_client_ui_UserImage__WEBPACK_IMPORTED_MODULE_16__.cssUserImage.cls("-border"), app_client_ui_UserImage__WEBPACK_IMPORTED_MODULE_16__.cssUserImage.cls("-square")];
    const personalAvatar = () => !this._appModel.currentValidUser ? cssAppLogo.cls("-grist-logo") : (0,app_client_ui_UserImage__WEBPACK_IMPORTED_MODULE_16__.createUserImage)(this._appModel.currentValidUser, "medium", variant());
    const teamAvatar = () => cssAppLogo.cls("-grist-logo");
    const avatar = () => this._appModel.isPersonal ? personalAvatar() : teamAvatar();
    const image = () => customImage ? grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.style("background-image", customImage ? `url(${customImage})` : "") : avatar();
    const productFlavor = (0,app_client_ui_CustomThemes__WEBPACK_IMPORTED_MODULE_1__.getTheme)(this._appModel.topAppModel.productFlavor);
    const content = () => productFlavor.wideLogo ? null : image();
    const title = `Version ${app_common_version__WEBPACK_IMPORTED_MODULE_4__.version}` + (app_common_version__WEBPACK_IMPORTED_MODULE_4__.gitcommit !== "unknown" ? ` (${app_common_version__WEBPACK_IMPORTED_MODULE_4__.gitcommit})` : "");
    return cssAppHeader(cssAppHeader.cls("-widelogo", productFlavor.wideLogo || false), cssAppHeaderBox(grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.domComputed(this._appLogoOrgLink, (orgLink) => cssAppLogo({ title }, this._setHomePageUrl(orgLink), content(), testId("logo"))), this._buildOrgLinkOrMenu()));
  }
  _buildOrgLinkOrMenu() {
    const { currentValidUser, isTemplatesSite } = this._appModel;
    const { deploymentType } = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_14__.getGristConfig)();
    if (deploymentType === "saas" && !currentValidUser && isTemplatesSite) {
      return cssOrgLink(cssOrgName(grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.text(this._appLogoOrgName), testId("orgname")), { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_6__.commonUrls.templates }, testId("org"));
    } else {
      return cssOrg(cssOrgName(grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.text(this._appLogoOrgName), testId("orgname")), productPill(this._currentOrg), grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.maybe(this._appLogoOrgName, () => [
        cssSpacer(),
        cssDropdownIcon("Dropdown")
      ]), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__.menu)(() => [
        (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__.menuSubHeader)(this._appModel.isPersonal ? t("Personal Site") + (this._appModel.isLegacySite ? ` (${t("Legacy")})` : "") : t("Team Site"), testId("orgmenu-title")),
        (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__.menuItemLink)((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().setLinkUrl({}), t("Home Page"), testId("orgmenu-home-page")),
        !this._docPageModel && this._currentOrg && !this._currentOrg.owner ? (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__.menuItem)(() => (0,app_client_ui_OpenUserManager__WEBPACK_IMPORTED_MODULE_10__.manageTeamUsersApp)({ app: this._appModel }), t("Manage Team"), testId("orgmenu-manage-team"), grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.cls("disabled", !app_common_roles__WEBPACK_IMPORTED_MODULE_9__.canEditAccess(this._currentOrg.access))) : null,
        this._maybeBuildBillingPageMenuItem(),
        this._maybeBuildActivationPageMenuItem(),
        (0,app_client_ui_SiteSwitcher__WEBPACK_IMPORTED_MODULE_11__.maybeAddSiteSwitcherSection)(this._appModel)
      ], { placement: "bottom-start" }), testId("org"));
    }
  }
  _setHomePageUrl(link) {
    if (link.type === "href") {
      return { href: link.href };
    } else {
      return (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().setLinkUrl({ org: link.domain });
    }
  }
  _maybeBuildBillingPageMenuItem() {
    const { deploymentType } = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_14__.getGristConfig)();
    if (deploymentType !== "saas") {
      return null;
    }
    const { currentOrg } = this._appModel;
    const isBillingManager = this._appModel.isBillingManager() || this._appModel.isSupport();
    return currentOrg && !currentOrg.owner ? isBillingManager ? (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__.menuItemLink)((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().setLinkUrl({ billing: "billing" }), t("Billing Account"), testId("orgmenu-billing")) : (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__.menuItem)(() => null, t("Billing Account"), grainjs__WEBPACK_IMPORTED_MODULE_12__.dom.cls("disabled", true), testId("orgmenu-billing")) : null;
  }
  _maybeBuildActivationPageMenuItem() {
    const { deploymentType } = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_14__.getGristConfig)();
    if (deploymentType !== "enterprise" || !this._appModel.isInstallAdmin()) {
      return null;
    }
    return (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__.menuItemLink)("Activation", (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.urlState)().setLinkUrl({ activation: "activation" }));
  }
  _getAppLogoOrgNameAndLink(params) {
    const {
      currentValidUser,
      isTemplatesSite
    } = this._appModel;
    const { deploymentType } = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_14__.getGristConfig)();
    if (deploymentType === "saas" && !currentValidUser && isTemplatesSite) {
      return {
        name: t("Grist Templates"),
        link: {
          type: "href",
          href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_6__.commonUrls.templates
        }
      };
    }
    const { availableOrgs, currentOrgName, lastVisitedOrgDomain } = params;
    if (lastVisitedOrgDomain) {
      const lastVisitedOrg = availableOrgs.find(({ domain }) => domain === lastVisitedOrgDomain);
      if (lastVisitedOrg) {
        return {
          name: (0,app_common_UserAPI__WEBPACK_IMPORTED_MODULE_7__.getOrgName)(lastVisitedOrg),
          link: {
            type: "domain",
            domain: lastVisitedOrgDomain
          }
        };
      }
    }
    return {
      name: currentOrgName != null ? currentOrgName : "",
      link: {
        type: "href",
        href: (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_0__.getWelcomeHomeUrl)()
      }
    };
  }
}
function productPill(org, options = {}) {
  var _a;
  if (!org || (0,app_common_UserAPI__WEBPACK_IMPORTED_MODULE_7__.isTemplatesOrg)(org)) {
    return null;
  }
  const product = (_a = org == null ? void 0 : org.billingAccount) == null ? void 0 : _a.product.name;
  const pillTag = product && productPills[product];
  if (!pillTag) {
    return null;
  }
  return cssProductPill(cssProductPill.cls("-" + pillTag), options.large ? cssProductPill.cls("-large") : null, pillTag, testId("product-pill"));
}
const cssAppHeader = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div._cssAppHeader", `
  width: 100%;
  height: 100%;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.leftPanelBg};
  padding: 0px;
  padding: 8px;

  .${app_client_ui_PagePanels__WEBPACK_IMPORTED_MODULE_2__.cssLeftPane.className}-open & {
    padding: 8px 16px;
  }
  &-widelogo {
    padding: 0px !important;
  }
  &, &:hover, &:focus {
    text-decoration: none;
    outline: none;
    color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.text};
  }
`);
const cssAppHeaderBox = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div._cssAppHeaderBox", `
  display: flex;
  align-items: center;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.appHeaderBg};
  border-radius: 4px;
  overflow: hidden;
  &:hover{
    --middle-border-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.appHeaderBorderHover};
  }
  .${cssAppHeader.className}-widelogo & {
    border: none !important;
    overflow: visible;
  }
`);
const cssAppLogo = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("a._cssAppLogo", `
  flex: none;
  height: 100%;
  aspect-ratio: 1 / 1;
  text-decoration: none;
  background-repeat: no-repeat;
  background-position: center;
  background-color: inherit;
  background-size: cover;

  border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.appHeaderBorder};
  border-radius: 4px;
  overflow: hidden;
  border-right-color: var(--middle-border-color, ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.appHeaderBorder});

  &-grist-logo {
    background-image: var(--icon-GristLogo);
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.vars.logoBg};
    background-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.vars.logoSize};
  }

  .${cssAppHeader.className}-widelogo & {
    width: 100%;
    background-size: contain;
    background-origin: content-box;
    padding: 8px;
    border-right: none !important;
    background-size: contain;
    border: 0px !important;
  }
  .${app_client_ui_PagePanels__WEBPACK_IMPORTED_MODULE_2__.cssLeftPane.className}-open .${cssAppHeader.className}-widelogo & {
    background-image: var(--icon-GristWideLogo, var(--icon-GristLogo));
    background-size: contain;
  }
  &:hover {
    border-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.appHeaderBorderHover};
    text-decoration: none;
  }
  .${app_client_ui_PagePanels__WEBPACK_IMPORTED_MODULE_2__.cssLeftPane.className}-open & {
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }
`);
const cssOrg = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div._cssOrg", `
  display: none;
  flex-grow: 1;
  flex-basis: 0px;
  overflow: hidden;
  align-items: center;
  cursor: pointer;
  height: 100%;
  font-weight: 500;

  border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.appHeaderBorder};
  border-radius: 4px;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
  border-left: 0px;

  &:hover {
    border-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.appHeaderBorderHover};
  }
  .${app_client_ui_PagePanels__WEBPACK_IMPORTED_MODULE_2__.cssLeftPane.className}-open & {
    display: flex;
  }
`);
const cssDropdownIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_8__.icon, `
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.text};
  flex-shrink: 0;
  margin-right: 8px;
`);
const cssSpacer = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  display: none;
  flex: 1;
  display: block;
`);
const cssOrgLink = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("a.cssOrgLink", `
  display: none;
  flex-grow: 1;
  align-items: center;
  max-width: calc(100% - 32px);
  cursor: pointer;
  height: 100%;
  font-weight: 500;
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.text};
  user-select: none;


  border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.appHeaderBorder};
  border-radius: 4px;
  border-left-width: 0;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;

  &, &:hover, &:focus {
    text-decoration: none;
  }

  .${app_client_ui_PagePanels__WEBPACK_IMPORTED_MODULE_2__.cssLeftPane.className}-open & {
    border-left: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.appHeaderBorder};
  }

  &:hover {
    color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.text};
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.hover};
  }

  .${app_client_ui_PagePanels__WEBPACK_IMPORTED_MODULE_2__.cssLeftPane.className}-open & {
    display: flex;
  }
`);
const cssOrgName = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  padding-left: 16px;
  padding-right: 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  .${cssAppHeader.className}-widelogo & {
    display: none;
  }
`);
const cssProductPill = (0,grainjs__WEBPACK_IMPORTED_MODULE_12__.styled)("div", `
  border-radius: 4px;
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.vars.smallFontSize};
  padding: 2px 4px;
  display: inline;
  vertical-align: middle;

  &-Free {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.colors.orange};
    color: white;
  }
  &-Pro {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.colors.lightGreen};
    color: white;
  }
  &-large {
    padding: 4px 8px;
    margin-left: 16px;
    font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.vars.mediumFontSize};
  }
`);


/***/ }),

/***/ "./app/client/ui/LanguageMenu.ts":
/*!***************************************!*\
  !*** ./app/client/ui/LanguageMenu.ts ***!
  \***************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   buildLanguageMenu: () => (/* binding */ buildLanguageMenu),
/* harmony export */   translateLocale: () => (/* binding */ translateLocale)
/* harmony export */ });
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/ui/tooltips */ "./app/client/ui/tooltips.ts");
/* harmony import */ var app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui/TopBarCss */ "./app/client/ui/TopBarCss.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui2018/menus */ "./app/client/ui2018/menus.ts");
/* harmony import */ var app_common_Locales__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/common/Locales */ "./app/common/Locales.ts");
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");









const testId = (0,grainjs__WEBPACK_IMPORTED_MODULE_8__.makeTestId)("test-language-");
const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__.makeT)("LanguageMenu");
function buildLanguageMenu(appModel) {
  var _a;
  const languages = (_a = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_7__.getGristConfig)().supportedLngs) != null ? _a : ["en"];
  const userLanguage = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__.detectCurrentLang)();
  if (appModel.currentValidUser) {
    return (0,grainjs__WEBPACK_IMPORTED_MODULE_8__.dom)("input", { type: "hidden" }, testId(`current-` + userLanguage));
  }
  const changeLanguage = (lng) => {
    (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__.setAnonymousLocale)(lng);
    window.location.reload();
  };
  const flagIcon = buildFlagIcon(userLanguage);
  return cssFlagButton(cssFlagIconWrapper(flagIcon), testId(`current-` + userLanguage), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__.menu)(() => languages.map((lng) => {
    var _a2;
    return (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_5__.menuItem)(() => changeLanguage(lng), [
      cssFirstUpper((_a2 = translateLocale(lng)) != null ? _a2 : lng),
      userLanguage === lng ? cssWrapper((0,app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__.icon)("Tick"), testId("selected")) : null,
      testId(`lang-` + lng)
    ]);
  }), {
    placement: "bottom-end"
  }), (0,app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_1__.hoverTooltip)(t("Language"), { key: "topBarBtnTooltip" }), testId("button"));
}
function buildFlagIcon(locale) {
  const countryCode = (0,app_common_Locales__WEBPACK_IMPORTED_MODULE_6__.getCountryCode)(locale);
  return [
    !countryCode ? null : cssFlagIcon({
      style: `background-image: url("icons/locales/${countryCode}.svg");`
    }, testId("button-icon")),
    cssPlaceholderFlagIcon("Flag")
  ];
}
function translateLocale(locale) {
  try {
    locale = locale.replace("_", "-");
    const languageNames = new Intl.DisplayNames([locale], { type: "language" });
    return languageNames.of(locale) || null;
  } catch (err) {
    return null;
  }
}
const cssWrapper = (0,grainjs__WEBPACK_IMPORTED_MODULE_8__.styled)("div", `
  margin-left: auto;
  display: inline-block;
`);
const cssFirstUpper = (0,grainjs__WEBPACK_IMPORTED_MODULE_8__.styled)("span", `
  &::first-letter {
    text-transform: capitalize;
  }
`);
const cssFlagButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_8__.styled)(app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_2__.cssHoverCircle, `
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 5px;
  cursor: pointer;
`);
const cssFlagIconWrapper = (0,grainjs__WEBPACK_IMPORTED_MODULE_8__.styled)("div", `
  position: relative;
  width: 16px;
  height: 16px;
`);
const cssFlagIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_8__.styled)("div", `
  position: absolute;
  width: 16px;
  height: 16px;
  background-repeat: no-repeat;
  background-position: center;
  background-color: transparent;
  background-size: contain;
  z-index: 1;
`);
const cssPlaceholderFlagIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_8__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__.icon, `
  position: absolute;
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_3__.theme.topBarButtonPrimaryFg};
`);


/***/ }),

/***/ "./app/client/ui/OpenUserManager.ts":
/*!******************************************!*\
  !*** ./app/client/ui/OpenUserManager.ts ***!
  \******************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   manageTeamUsers: () => (/* binding */ manageTeamUsers),
/* harmony export */   manageTeamUsersApp: () => (/* binding */ manageTeamUsersApp)
/* harmony export */ });
/* harmony import */ var app_client_lib_imports__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/imports */ "./app/client/lib/imports.js");

async function manageTeamUsers({ org, user, api, onSave }) {
  (await (0,app_client_lib_imports__WEBPACK_IMPORTED_MODULE_0__.loadUserManager)()).showUserManagerModal(api, {
    permissionData: api.getOrgAccess(org.id),
    activeUser: user,
    resourceType: "organization",
    resourceId: org.id,
    resource: org,
    onSave
  });
}
async function manageTeamUsersApp({ app, onSave }) {
  if (app.currentOrg) {
    return manageTeamUsers({ org: app.currentOrg, user: app.currentValidUser, api: app.api, onSave });
  }
}


/***/ }),

/***/ "./app/client/ui/PagePanels.ts":
/*!*************************************!*\
  !*** ./app/client/ui/PagePanels.ts ***!
  \*************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   cssLeftPane: () => (/* binding */ cssLeftPane),
/* harmony export */   pagePanels: () => (/* binding */ pagePanels)
/* harmony export */ });
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_components_commands__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/components/commands */ "./app/client/components/commands.ts");
/* harmony import */ var app_client_lib_FocusLayer__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/lib/FocusLayer */ "./app/client/lib/FocusLayer.ts");
/* harmony import */ var app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/models/gristUrlState */ "./app/client/models/gristUrlState.ts");
/* harmony import */ var app_client_ui_resizeHandle__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/ui/resizeHandle */ "./app/client/ui/resizeHandle.ts");
/* harmony import */ var app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui/tooltips */ "./app/client/ui/tooltips.ts");
/* harmony import */ var app_client_ui_transitions__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/client/ui/transitions */ "./app/client/ui/transitions.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_9__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var lodash_noop__WEBPACK_IMPORTED_MODULE_10__ = __webpack_require__(/*! lodash/noop */ "./node_modules/lodash/noop.js");
/* harmony import */ var lodash_noop__WEBPACK_IMPORTED_MODULE_10___default = /*#__PURE__*/__webpack_require__.n(lodash_noop__WEBPACK_IMPORTED_MODULE_10__);
/* harmony import */ var lodash_once__WEBPACK_IMPORTED_MODULE_11__ = __webpack_require__(/*! lodash/once */ "./node_modules/lodash/once.js");
/* harmony import */ var lodash_once__WEBPACK_IMPORTED_MODULE_11___default = /*#__PURE__*/__webpack_require__.n(lodash_once__WEBPACK_IMPORTED_MODULE_11__);
/* harmony import */ var lodash_debounce__WEBPACK_IMPORTED_MODULE_12__ = __webpack_require__(/*! lodash/debounce */ "./node_modules/lodash/debounce.js");
/* harmony import */ var lodash_debounce__WEBPACK_IMPORTED_MODULE_12___default = /*#__PURE__*/__webpack_require__.n(lodash_debounce__WEBPACK_IMPORTED_MODULE_12__);














const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__.makeT)("PagePanels");
const AUTO_EXPAND_TIMEOUT_MS = 400;
const DELAY_BEFORE_TESTING_FOCUS_CHANGE_MS = 12;
function pagePanels(page) {
  const testId = page.testId || grainjs__WEBPACK_IMPORTED_MODULE_9__.noTestId;
  const left = page.leftPanel;
  const right = page.rightPanel;
  const onResize = page.onResize || (() => null);
  const leftOverlap = grainjs__WEBPACK_IMPORTED_MODULE_9__.Observable.create(null, false);
  const dragResizer = grainjs__WEBPACK_IMPORTED_MODULE_9__.Observable.create(null, false);
  const bannerHeight = grainjs__WEBPACK_IMPORTED_MODULE_9__.Observable.create(null, 0);
  const isScreenResizingObs = (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.isScreenResizing)();
  let lastLeftOpen = left.panelOpen.get();
  let lastRightOpen = (right == null ? void 0 : right.panelOpen.get()) || false;
  let leftPaneDom;
  let rightPaneDom;
  let mainHeaderDom;
  let contentTopDom;
  let onLeftTransitionFinish = (lodash_noop__WEBPACK_IMPORTED_MODULE_10___default());
  const sub1 = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.subscribe)((0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.isNarrowScreenObs)(), (use, narrow) => {
    if (narrow) {
      lastLeftOpen = leftOverlap.get() ? false : left.panelOpen.get();
      lastRightOpen = (right == null ? void 0 : right.panelOpen.get()) || false;
    }
    left.panelOpen.set(narrow ? false : lastLeftOpen);
    right == null ? void 0 : right.panelOpen.set(narrow ? false : lastRightOpen);
    leftOverlap.set(false);
  });
  const sub2 = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.subscribe)((0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.isNarrowScreenObs)(), (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().state, (use, narrow, state) => {
    if (narrow) {
      left.panelOpen.set(false);
    }
  });
  const pauseSavingLeft = (yesNo) => {
    var _a, _b;
    (_b = (_a = left.panelOpen) == null ? void 0 : _a.pauseSaving) == null ? void 0 : _b.call(_a, yesNo);
  };
  const commandsGroup = app_client_components_commands__WEBPACK_IMPORTED_MODULE_1__.createGroup({
    leftPanelOpen: () => new Promise((resolve) => {
      const watcher = new app_client_ui_transitions__WEBPACK_IMPORTED_MODULE_6__.TransitionWatcher(leftPaneDom);
      watcher.onDispose(() => resolve(void 0));
      left.panelOpen.set(true);
    }),
    rightPanelOpen: () => new Promise((resolve, reject) => {
      if (!right) {
        reject(new Error("PagePanels rightPanelOpen called while right panel is undefined"));
        return;
      }
      const watcher = new app_client_ui_transitions__WEBPACK_IMPORTED_MODULE_6__.TransitionWatcher(rightPaneDom);
      watcher.onDispose(() => resolve(void 0));
      right.panelOpen.set(true);
    })
  }, null, true);
  let contentWrapper;
  return cssPageContainer(grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.autoDispose(sub1), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.autoDispose(sub2), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.autoDispose(commandsGroup), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.autoDispose(leftOverlap), (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.dom)("div", page.contentTop, (elem) => {
    contentTopDom = elem;
  }), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.maybe(page.banner, () => {
    let elem;
    const updateTop = () => {
      const height = mainHeaderDom.getBoundingClientRect().bottom;
      elem.style.top = height + "px";
    };
    setTimeout(() => watchHeightElem(contentTopDom, updateTop));
    const lis = isScreenResizingObs.addListener((val) => val || updateTop());
    return elem = cssBannerContainer(page.banner, watchHeight((h) => bannerHeight.set(h)), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.autoDispose(lis));
  }), cssContentMain(leftPaneDom = cssLeftPane(testId("left-panel"), cssOverflowContainer(contentWrapper = cssLeftPanelContainer(cssLeftPaneHeader(left.header, grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.style("margin-bottom", (use) => use(bannerHeight) + "px")), left.content)), cssResizeDisabledBorder(grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.hide((use) => use(left.panelOpen) && !use(leftOverlap)), app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.cssHideForNarrowScreen.cls(""), testId("left-disabled-resizer")), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.style("width", (use) => use(left.panelOpen) ? use(left.panelWidth) + "px" : ""), cssLeftPane.cls("-open", left.panelOpen), (0,app_client_ui_transitions__WEBPACK_IMPORTED_MODULE_6__.transition)((use) => use((0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.isNarrowScreenObs)()) ? false : use(left.panelOpen), {
    prepare(elem, open) {
      elem.style.width = (open ? 48 : left.panelWidth.get()) + "px";
    },
    run(elem, open) {
      elem.style.width = contentWrapper.style.width = (open ? left.panelWidth.get() : 48) + "px";
    },
    finish() {
      onResize();
      contentWrapper.style.width = "";
      onLeftTransitionFinish();
    }
  }), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.on("mouseenter", (evt1, elem) => {
    if (left.panelOpen.get() || left.hideOpener || isScreenResizingObs.get()) {
      return;
    }
    let isMouseInsideLeftPane = true;
    let isFocusInsideLeftPane = false;
    let isMouseDragging = false;
    const owner = new grainjs__WEBPACK_IMPORTED_MODULE_9__.MultiHolder();
    const startExpansion = () => {
      leftOverlap.set(true);
      pauseSavingLeft(true);
      left.panelOpen.set(true);
      onLeftTransitionFinish = (lodash_noop__WEBPACK_IMPORTED_MODULE_10___default());
      watchBlur();
    };
    const startCollapse = () => {
      left.panelOpen.set(false);
      pauseSavingLeft(false);
      onLeftTransitionFinish = lodash_once__WEBPACK_IMPORTED_MODULE_11___default()(() => leftOverlap.set(false));
      clear();
    };
    const clear = () => {
      if (owner.isDisposed()) {
        return;
      }
      clearTimeout(timeoutId);
      owner.dispose();
    };
    grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.onDisposeElem(elem, clear);
    const watchBlur = lodash_debounce__WEBPACK_IMPORTED_MODULE_12___default()(() => {
      var _a;
      if (owner.isDisposed()) {
        return;
      }
      isFocusInsideLeftPane = Boolean(leftPaneDom.contains(document.activeElement) || ((_a = document.activeElement) == null ? void 0 : _a.closest(".grist-floating-menu")));
      maybeStartCollapse();
      if (document.activeElement) {
        maybePatchDomAndChangeFocus();
        (0,app_client_lib_FocusLayer__WEBPACK_IMPORTED_MODULE_2__.watchElementForBlur)(document.activeElement, watchBlur);
      }
    }, DELAY_BEFORE_TESTING_FOCUS_CHANGE_MS);
    const maybeStartCollapse = () => {
      if (!isMouseInsideLeftPane && !isFocusInsideLeftPane && !isMouseDragging) {
        startCollapse();
      }
    };
    const onMouseEvt = (evt) => {
      const rect = leftPaneDom.getBoundingClientRect();
      isMouseInsideLeftPane = evt.clientX <= rect.right;
      isMouseDragging = evt.buttons !== 0;
      maybeStartCollapse();
    };
    owner.autoDispose(grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.onElem(document, "mousemove", onMouseEvt));
    owner.autoDispose(grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.onElem(document, "mouseup", onMouseEvt));
    const onMouseLeave = () => {
      isMouseInsideLeftPane = false;
      maybeStartCollapse();
    };
    owner.autoDispose(grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.onElem(document.body, "mouseleave", onMouseLeave));
    const timeoutId = setTimeout(startExpansion, AUTO_EXPAND_TIMEOUT_MS);
  }), cssLeftPane.cls("-overlap", leftOverlap), cssLeftPane.cls("-dragging", dragResizer)), cssResizeFlexVHandle({
    target: "left",
    onSave: (val) => {
      left.panelWidth.set(val);
      onResize();
      leftPaneDom.style["width"] = val + "px";
      setTimeout(() => dragResizer.set(false), 0);
    },
    onDrag: (val) => {
      dragResizer.set(true);
    }
  }, testId("left-resizer"), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.show((use) => use(left.panelOpen) && !use(leftOverlap)), app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.cssHideForNarrowScreen.cls("")), cssMainPane(mainHeaderDom = cssTopHeader(testId("top-header"), left.hideOpener ? null : cssPanelOpener("PanelRight", cssPanelOpener.cls("-open", left.panelOpen), testId("left-opener"), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.on("click", () => toggleObs(left.panelOpen)), app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.cssHideForNarrowScreen.cls("")), page.headerMain, !right || right.hideOpener ? null : cssPanelOpener("PanelLeft", cssPanelOpener.cls("-open", right.panelOpen), testId("right-opener"), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.cls("tour-creator-panel"), (0,app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_5__.hoverTooltip)(() => right.panelOpen.get() ? t("Close Creator Panel") : t("Open Creator Panel"), { key: "topBarBtnTooltip" }), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.on("click", () => toggleObs(right.panelOpen)), app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.cssHideForNarrowScreen.cls("")), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.style("margin-bottom", (use) => use(bannerHeight) + "px")), page.contentMain, cssMainPane.cls("-left-overlap", leftOverlap), testId("main-pane")), right ? [
    cssResizeFlexVHandle({ target: "right", onSave: (val) => {
      right.panelWidth.set(val);
      onResize();
    } }, testId("right-resizer"), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.show(right.panelOpen), app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.cssHideForNarrowScreen.cls("")),
    rightPaneDom = cssRightPane(testId("right-panel"), cssRightPaneHeader(right.header, grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.style("margin-bottom", (use) => use(bannerHeight) + "px")), right.content, grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.style("width", (use) => use(right.panelOpen) ? use(right.panelWidth) + "px" : ""), cssRightPane.cls("-open", right.panelOpen), (0,app_client_ui_transitions__WEBPACK_IMPORTED_MODULE_6__.transition)((use) => use((0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.isNarrowScreenObs)()) ? false : use(right.panelOpen), {
      prepare(elem, open) {
        elem.style.marginLeft = (open ? -1 : 1) * right.panelWidth.get() + "px";
      },
      run(elem, open) {
        elem.style.marginLeft = "";
      },
      finish: onResize
    }))
  ] : null, cssContentOverlay(grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.show((use) => use(left.panelOpen) || Boolean(right && use(right.panelOpen))), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.on("click", () => {
    left.panelOpen.set(false);
    if (right) {
      right.panelOpen.set(false);
    }
  }), testId("overlay")), grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.maybe((0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.isNarrowScreenObs)(), () => cssBottomFooter(testId("bottom-footer"), cssPanelOpenerNarrowScreenBtn(cssPanelOpenerNarrowScreen("FieldTextbox", grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.on("click", () => {
    right == null ? void 0 : right.panelOpen.set(false);
    toggleObs(left.panelOpen);
  }), testId("left-opener-ns")), cssPanelOpenerNarrowScreenBtn.cls("-open", left.panelOpen)), page.contentBottom, !right ? null : cssPanelOpenerNarrowScreenBtn(cssPanelOpenerNarrowScreen("Settings", grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.on("click", () => {
    left.panelOpen.set(false);
    toggleObs(right.panelOpen);
  }), testId("right-opener-ns")), cssPanelOpenerNarrowScreenBtn.cls("-open", right.panelOpen))))));
}
function toggleObs(boolObs) {
  boolObs.set(!boolObs.get());
}
const bottomFooterHeightPx = 48;
const cssVBox = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)("div", `
  display: flex;
  flex-direction: column;
`);
const cssHBox = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)("div", `
  display: flex;
`);
const cssPageContainer = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(cssVBox, `
  position: absolute;
  isolation: isolate; /* Create a new stacking context */
  z-index: 0; /* As of March 2019, isolation does not have Edge support, so force one with z-index */
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  min-width: 600px;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.pageBg};

  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.mediaSmall} {
    & {
      padding-bottom: ${bottomFooterHeightPx}px;
      min-width: 240px;
    }
    .interface-singlePage & {
      padding-bottom: 0;
    }
  }
`);
const cssContentMain = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(cssHBox, `
  flex: 1 1 0px;
  overflow: hidden;
`);
const cssLeftPane = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(cssVBox, `
  position: relative;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.leftPanelBg};
  width: 48px;
  margin-right: 0px;
  transition: width 0.4s;
  will-change: width;
  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.mediaSmall} {
    & {
      width: 240px;
      position: fixed;
      z-index: 10;
      top: 0;
      bottom: ${bottomFooterHeightPx}px;
      left: -${240 + 15}px; /* adds an extra 15 pixels to also hide the box shadow */
      visibility: hidden;
      box-shadow: 10px 0 5px rgba(0, 0, 0, 0.2);
      transition: left 0.4s, visibility 0.4s;
      will-change: left;
    }
    &-open {
      left: 0;
      visibility: visible;
    }
  }
  &-open {
    width: 240px;
  }
  @media print {
    & {
      display: none;
    }
  }
  .interface-singlePage & {
    display: none;
  }
  &-overlap {
    position: fixed;
    z-index: 10;
    top: 0;
    bottom: 0;
    left: 0;
    min-width: unset;
  }
  &-dragging {
    transition: unset;
    min-width: 160px;
    max-width: 320px;
  }
`);
const cssOverflowContainer = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(cssVBox, `
  overflow: hidden;
  flex: 1 1 0px;
`);
const cssMainPane = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(cssVBox, `
  position: relative;
  flex: 1 1 0px;
  min-width: 0px;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.mainPanelBg};
  z-index: 1;
  &-left-overlap {
    margin-left: 48px;
  }
`);
const cssRightPane = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(cssVBox, `
  position: relative;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.rightPanelBg};
  width: 0px;
  margin-left: 0px;
  overflow: hidden;
  transition: margin-left 0.4s;
  z-index: 0;
  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.mediaSmall} {
    & {
      width: 240px;
      position: fixed;
      z-index: 10;
      top: 0;
      bottom: ${bottomFooterHeightPx}px;
      right: -${240 + 15}px; /* adds an extra 15 pixels to also hide the box shadow */
      box-shadow: -10px 0 5px rgba(0, 0, 0, 0.2);
      visibility: hidden;
      transition: right 0.4s, visibility 0.4s;
      will-change: right;
    }
    &-open {
      right: 0;
      visibility: visible;
    }
  }
  &-open {
    width: 240px;
    min-width: 240px;
    max-width: 320px;
  }
  @media print {
    & {
      display: none;
    }
  }
  .interface-singlePage & {
    display: none;
  }
`);
const cssHeader = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)("div", `
  height: 49px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.pagePanelsBorder};

  @media print {
    & {
      display: none;
    }
  }

  .interface-singlePage & {
    display: none;
  }
`);
const cssTopHeader = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(cssHeader, `
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.topHeaderBg};
`);
const cssLeftPaneHeader = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(cssHeader, `
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.leftPanelBg};
`);
const cssRightPaneHeader = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(cssHeader, `
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.rightPanelBg};
  border-bottom: 0;
`);
const cssBottomFooter = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)("div", `
  height: ${bottomFooterHeightPx}px;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.bottomFooterBg};
  z-index: 20;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  border-top: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.pagePanelsBorder};
  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.mediaNotSmall} {
    & {
      display: none;
    }
  }
  @media print {
    & {
      display: none;
    }
  }
  .interface-singlePage & {
    display: none;
  }
`);
const cssResizeFlexVHandle = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(app_client_ui_resizeHandle__WEBPACK_IMPORTED_MODULE_4__.resizeFlexVHandle, `
  --resize-handle-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.pagePanelsBorder};
  --resize-handle-highlight: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.pagePanelsBorderResizing};

  @media print {
    & {
      display: none;
    }
  }
`);
const cssResizeDisabledBorder = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)("div", `
  flex: none;
  width: 1px;
  height: 100%;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.pagePanelsBorder};
  position: absolute;
  top: 0;
  bottom: 0;
  right: -1px;
  z-index: 2;
`);
const cssPanelOpener = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_8__.icon, `
  flex: none;
  width: 32px;
  height: 32px;
  padding: 8px 8px;
  cursor: pointer;
  -webkit-mask-size: 16px 16px;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.controlFg};
  transition: transform 0.4s;
  &:hover { background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.controlHoverFg}; }
  &-open { transform: rotateY(180deg); }
`);
const cssPanelOpenerNarrowScreenBtn = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)("div", `
  width: 32px;
  height: 32px;
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.sidePanelOpenerFg};
  cursor: pointer;
  border-radius: 4px;
  &-open {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.sidePanelOpenerActiveBg};
    --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.sidePanelOpenerActiveFg};
  }
`);
const cssPanelOpenerNarrowScreen = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_8__.icon, `
  width: 24px;
  height: 24px;
  margin: 4px;
`);
const cssContentOverlay = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)("div", `
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  right: 0;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.theme.pageBackdrop};
  opacity: 0.5;
  display: none;
  z-index: 9;
  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_7__.mediaSmall} {
    & {
      display: unset;
    }
  }
`);
const cssLeftPanelContainer = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)("div", `
  flex: 1 1 0px;
  display: flex;
  flex-direction: column;
`);
const cssHiddenInput = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)("input", `
  position: absolute;
  top: -100px;
  left: 0;
  width: 10px;
  height: 10px;
  font-size: 1;
  z-index: -1;
`);
const cssBannerContainer = (0,grainjs__WEBPACK_IMPORTED_MODULE_9__.styled)("div", `
  position: absolute;
  z-index: 11;
  width: 100%;
`);
function maybePatchDomAndChangeFocus() {
  var _a;
  if ((_a = document.activeElement) == null ? void 0 : _a.matches("body")) {
    const hiddenInput = cssHiddenInput();
    document.body.appendChild(hiddenInput);
    hiddenInput.focus();
  }
}
function watchHeight(callback) {
  return (elem) => watchHeightElem(elem, callback);
}
function watchHeightElem(elem, callback) {
  const onChange = () => callback(elem.getBoundingClientRect().height);
  const observer = new MutationObserver(onChange);
  observer.observe(elem, { childList: true, subtree: true, attributes: true });
  grainjs__WEBPACK_IMPORTED_MODULE_9__.dom.onDisposeElem(elem, () => observer.disconnect());
  onChange();
}


/***/ }),

/***/ "./app/client/ui/ShareMenu.ts":
/*!************************************!*\
  !*** ./app/client/ui/ShareMenu.ts ***!
  \************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   buildShareMenuButton: () => (/* binding */ buildShareMenuButton),
/* harmony export */   makeShareDocUrl: () => (/* binding */ makeShareDocUrl)
/* harmony export */ });
/* harmony import */ var app_client_Hooks__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/Hooks */ "../ext/app/client/HookStub.ts");
/* harmony import */ var app_client_lib_imports__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/lib/imports */ "./app/client/lib/imports.js");
/* harmony import */ var app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/models/AppModel */ "./app/client/models/AppModel.ts");
/* harmony import */ var app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/models/gristUrlState */ "./app/client/models/gristUrlState.ts");
/* harmony import */ var app_client_ui_MakeCopyMenu__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/ui/MakeCopyMenu */ "./app/client/ui/MakeCopyMenu.ts");
/* harmony import */ var app_client_ui_sendToDrive__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui/sendToDrive */ "./app/client/ui/sendToDrive.ts");
/* harmony import */ var app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/client/ui/tooltips */ "./app/client/ui/tooltips.ts");
/* harmony import */ var app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/client/ui/TopBarCss */ "./app/client/ui/TopBarCss.ts");
/* harmony import */ var app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! app/client/ui2018/buttons */ "./app/client/ui2018/buttons.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_10__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__ = __webpack_require__(/*! app/client/ui2018/menus */ "./app/client/ui2018/menus.ts");
/* harmony import */ var app_common_gristUrls__WEBPACK_IMPORTED_MODULE_12__ = __webpack_require__(/*! app/common/gristUrls */ "./app/common/gristUrls.ts");
/* harmony import */ var app_common_roles__WEBPACK_IMPORTED_MODULE_13__ = __webpack_require__(/*! app/common/roles */ "./app/common/roles.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_14__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var popweasel__WEBPACK_IMPORTED_MODULE_15__ = __webpack_require__(/*! popweasel */ "./node_modules/popweasel/dist/index.js");
/* harmony import */ var popweasel__WEBPACK_IMPORTED_MODULE_15___default = /*#__PURE__*/__webpack_require__.n(popweasel__WEBPACK_IMPORTED_MODULE_15__);
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_16__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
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

















const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_16__.makeT)("ShareMenu");
function buildOriginalUrlId(urlId, isSnapshot) {
  const parts = (0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_12__.parseUrlId)(urlId);
  return isSnapshot ? (0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_12__.buildUrlId)(__spreadProps(__spreadValues({}, parts), { snapshotId: void 0 })) : parts.trunkId;
}
function buildShareMenuButton(pageModel) {
  return grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.maybe(pageModel.currentDoc, (doc) => {
    const saveCopy = () => handleSaveCopy({ pageModel, doc, modalTitle: t("Save Document") });
    if (doc.isSnapshot) {
      const backToCurrent = () => (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().pushUrl({ doc: buildOriginalUrlId(doc.id, true) });
      return shareButton(t("Back to Current"), () => [
        menuManageUsers(doc, pageModel),
        menuSaveCopy({ pageModel, doc, saveActionTitle: t("Save Copy") }),
        menuOriginal(doc, pageModel, { isSnapshot: true }),
        menuExports(doc, pageModel)
      ], { buttonAction: backToCurrent });
    } else if (doc.isTutorialFork) {
      return shareButton(t("Save Copy"), () => [
        menuSaveCopy({ pageModel, doc, saveActionTitle: t("Save Copy") }),
        menuOriginal(doc, pageModel, { isTutorialFork: true }),
        menuExports(doc, pageModel)
      ], { buttonAction: saveCopy });
    } else if (doc.isPreFork || doc.isBareFork) {
      const saveActionTitle = doc.isBareFork ? t("Save Document") : t("Save Copy");
      return shareButton(saveActionTitle, () => [
        menuManageUsers(doc, pageModel),
        menuSaveCopy({ pageModel, doc, saveActionTitle }),
        menuExports(doc, pageModel)
      ], { buttonAction: saveCopy });
    } else if (doc.isFork) {
      if (!app_common_roles__WEBPACK_IMPORTED_MODULE_13__.canEdit(doc.trunkAccess || null)) {
        return shareButton(t("Save Copy"), () => [
          menuManageUsers(doc, pageModel),
          menuSaveCopy({ pageModel, doc, saveActionTitle: t("Save Copy") }),
          menuOriginal(doc, pageModel),
          menuExports(doc, pageModel)
        ], { buttonAction: saveCopy });
      } else {
        return shareButton(t("Unsaved"), () => [
          menuManageUsers(doc, pageModel),
          menuSaveCopy({ pageModel, doc, saveActionTitle: t("Save Copy") }),
          menuOriginal(doc, pageModel),
          menuExports(doc, pageModel)
        ]);
      }
    } else {
      return shareButton(null, () => [
        menuManageUsers(doc, pageModel),
        menuSaveCopy({ pageModel, doc, saveActionTitle: t("Duplicate Document") }),
        menuWorkOnCopy(pageModel),
        menuExports(doc, pageModel)
      ]);
    }
  });
}
function shareButton(buttonText, menuCreateFunc, options = {}) {
  if (!buttonText) {
    return (0,app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_7__.cssHoverCircle)({ style: `margin: 5px;` }, (0,app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_7__.cssTopBarBtn)("Share", grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.cls("tour-share-icon")), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menu)(menuCreateFunc, { placement: "bottom-end" }), (0,app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_6__.hoverTooltip)(t("Share"), { key: "topBarBtnTooltip" }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share"));
  } else if (options.buttonAction) {
    return cssShareButton(cssShareAction(buttonText, grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.on("click", options.buttonAction), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share-action")), cssShareCircle(cssShareIcon("Share"), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menu)(menuCreateFunc, { placement: "bottom-end" }), (0,app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_6__.hoverTooltip)(t("Share"), { key: "topBarBtnTooltip" }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share")));
  } else {
    return cssShareButton(cssShareButton.cls("-combined"), cssShareAction(buttonText), cssShareCircle(cssShareIcon("Share")), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menu)(menuCreateFunc, { placement: "bottom-end" }), (0,app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_6__.hoverTooltip)(t("Share"), { key: "topBarBtnTooltip" }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share"));
  }
}
async function handleSaveCopy(options) {
  const { pageModel } = options;
  const { appModel } = pageModel;
  if (!appModel.currentValidUser) {
    pageModel.clearUnsavedChanges();
    window.location.href = (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.getLoginOrSignupUrl)({ srcDocId: (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().state.get().doc });
    return;
  }
  return (0,app_client_ui_MakeCopyMenu__WEBPACK_IMPORTED_MODULE_4__.makeCopy)(options);
}
function menuManageUsers(doc, pageModel) {
  return [
    (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItem)(() => manageUsers(doc, pageModel), app_common_roles__WEBPACK_IMPORTED_MODULE_13__.canEditAccess(doc.access) ? t("Manage Users") : t("Access Details"), grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.cls("disabled", doc.isFork), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share-option")),
    (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuDivider)()
  ];
}
function menuOriginal(doc, pageModel, options = {}) {
  var _a;
  const { isSnapshot = false, isTutorialFork = false } = options;
  const termToUse = isSnapshot ? t("Current Version") : t("Original");
  const origUrlId = buildOriginalUrlId(doc.id, isSnapshot);
  const originalUrl = (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().makeUrl({ doc: origUrlId });
  const [leftDocId, rightDocId] = isSnapshot ? [doc.id, origUrlId] : [origUrlId, doc.id];
  const compareHref = grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.attr("href", (use) => (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().makeUrl(__spreadProps(__spreadValues({}, use((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().state)), {
    doc: leftDocId,
    params: { compare: rightDocId }
  })));
  const compareUrlId = (_a = (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().state.get().params) == null ? void 0 : _a.compare;
  const comparingSnapshots = isSnapshot && Boolean(compareUrlId && (0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_12__.parseUrlId)(compareUrlId).snapshotId);
  function replaceOriginal() {
    (0,app_client_ui_MakeCopyMenu__WEBPACK_IMPORTED_MODULE_4__.replaceTrunkWithFork)(doc, pageModel, origUrlId).catch(app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_2__.reportError);
  }
  return [
    isTutorialFork ? null : cssMenuSplitLink({ href: originalUrl }, cssMenuSplitLinkText(t("Return to {{termToUse}}", { termToUse })), cssMenuIconLink({ href: originalUrl, target: "_blank" }, cssMenuIcon("FieldLink"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("open-original")), grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.on("click", () => {
      pageModel.clearUnsavedChanges();
    }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("return-to-original")),
    (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItem)(replaceOriginal, t("Replace {{termToUse}}...", { termToUse }), grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.cls("disabled", !app_common_roles__WEBPACK_IMPORTED_MODULE_13__.canEdit(doc.trunkAccess || null) || comparingSnapshots), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("replace-original")),
    isTutorialFork ? null : (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItemLink)(compareHref, { target: "_blank" }, t("Compare to {{termToUse}}", { termToUse }), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuAnnotate)("Beta"), grainjs__WEBPACK_IMPORTED_MODULE_14__.dom.on("click", () => {
      pageModel.clearUnsavedChanges();
    }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("compare-original"))
  ];
}
function menuSaveCopy(options) {
  const { pageModel, doc, saveActionTitle } = options;
  const saveCopy = () => handleSaveCopy({ pageModel, doc, modalTitle: saveActionTitle });
  return [
    (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItem)(saveCopy, `${saveActionTitle}...`, (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("save-copy"))
  ];
}
function menuWorkOnCopy(pageModel) {
  const gristDoc = pageModel.gristDoc.get();
  if (!gristDoc) {
    return null;
  }
  const makeUnsavedCopy = async function() {
    const { urlId } = await gristDoc.docComm.fork();
    await (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().pushUrl({ doc: urlId });
  };
  return [
    (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItem)(makeUnsavedCopy, t("Work on a Copy"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("work-on-copy")),
    (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuText)((0,app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_6__.withInfoTooltip)(t("Edit without affecting the original"), "workOnACopy", { popupOptions: { attach: null } }))
  ];
}
function menuExports(doc, pageModel) {
  const isElectron = window.isRunningUnderElectron;
  const gristDoc = pageModel.gristDoc.get();
  if (!gristDoc) {
    return null;
  }
  return [
    (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuDivider)(),
    isElectron ? (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItem)(() => gristDoc.app.comm.showItemInFolder(doc.name), t("Show in folder"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share-option")) : (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItem)(() => (0,app_client_ui_MakeCopyMenu__WEBPACK_IMPORTED_MODULE_4__.downloadDocModal)(doc, pageModel), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuIcon)("Download"), t("Download..."), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share-option")),
    (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItemSubmenu)(() => [
      (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItemLink)(app_client_Hooks__WEBPACK_IMPORTED_MODULE_0__.hooks.maybeModifyLinkAttrs({ href: gristDoc.getCsvLink(), target: "_blank", download: "" }), t("Comma Separated Values (.csv)"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share-option")),
      (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItemLink)(app_client_Hooks__WEBPACK_IMPORTED_MODULE_0__.hooks.maybeModifyLinkAttrs({ href: gristDoc.getTsvLink(), target: "_blank", download: "" }), t("Tab Separated Values (.tsv)"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share-option")),
      (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItemLink)(app_client_Hooks__WEBPACK_IMPORTED_MODULE_0__.hooks.maybeModifyLinkAttrs({ href: gristDoc.getDsvLink(), target: "_blank", download: "" }), t("DOO Separated Values (.dsv)"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share-option")),
      (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItemLink)(app_client_Hooks__WEBPACK_IMPORTED_MODULE_0__.hooks.maybeModifyLinkAttrs({
        href: pageModel.appModel.api.getDocAPI(doc.id).getDownloadXlsxUrl(),
        target: "_blank",
        download: ""
      }), t("Microsoft Excel (.xlsx)"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share-option"))
    ], {}, (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuIcon)("Download"), t("Export as..."), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share-option")),
    !(0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_12__.isFeatureEnabled)("sendToDrive") ? null : (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItem)(() => (0,app_client_ui_sendToDrive__WEBPACK_IMPORTED_MODULE_5__.sendToDrive)(doc, pageModel), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuIcon)("Download"), t("Send to Google Drive"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.testId)("tb-share-option"))
  ];
}
async function manageUsers(doc, docPageModel) {
  const appModel = docPageModel.appModel;
  const api = appModel.api;
  const user = appModel.currentValidUser;
  (await (0,app_client_lib_imports__WEBPACK_IMPORTED_MODULE_1__.loadUserManager)()).showUserManagerModal(api, {
    permissionData: api.getDocAccess(doc.id),
    activeUser: user,
    resourceType: "document",
    resourceId: doc.id,
    resource: doc,
    docPageModel,
    appModel: docPageModel.appModel,
    linkToCopy: makeShareDocUrl(doc),
    onSave: async (personal) => !personal && docPageModel.refreshCurrentDoc(doc),
    reload: () => api.getDocAccess(doc.id)
  });
}
function makeShareDocUrl(doc) {
  const url = new URL((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.urlState)().makeUrl((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_3__.docUrl)(doc)));
  url.searchParams.set("utm_id", "share-doc");
  return url.href;
}
const cssShareButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)("div", `
  display: flex;
  align-items: center;
  position: relative;
  z-index: 0;
  margin: 5px;
  white-space: nowrap;

  --share-btn-bg: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.theme.controlPrimaryBg};
  &-combined:hover, &-combined.weasel-popup-open {
    --share-btn-bg: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.theme.controlPrimaryHoverBg};
  }
`);
const cssShareAction = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)(app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_8__.primaryButton, `
  margin-right: -16px;
  padding-right: 24px;
  background-color: var(--share-btn-bg);
  border-color:     var(--share-btn-bg);

  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.mediaXSmall} {
    & {
      display: none !important;
    }
  }
`);
const cssShareCircle = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)(app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_7__.cssHoverCircle, `
  z-index: 1;
  background-color: var(--share-btn-bg);
  border: 1px solid ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.theme.topHeaderBg};
  &:hover, &.weasel-popup-open {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.theme.controlPrimaryHoverBg};
  }
`);
const cssShareIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)(app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_7__.cssTopBarBtn, `
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.theme.controlPrimaryFg};
  height: 30px;
  width: 30px;
`);
const cssMenuSplitLink = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)(app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_11__.menuItemLink, `
  padding: 0;
  align-items: stretch;
`);
const cssMenuSplitLinkText = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)("div", `
  flex: auto;
  padding: var(--weaseljs-menu-item-padding, 8px 24px);
  &:not(:hover) {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.theme.menuBg};
    color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.theme.menuItemFg};
  }
`);
const cssMenuIconLink = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)("a", `
  display: block;
  flex: none;
  padding: 8px 24px;
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.theme.controlFg};

  .${popweasel__WEBPACK_IMPORTED_MODULE_15__.cssMenuItem.className}-sel > & {
    --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.theme.menuItemIconSelectedFg};
  }

  .${popweasel__WEBPACK_IMPORTED_MODULE_15__.cssMenuItem.className}.disabled & {
    --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_9__.theme.menuItemDisabledFg};
  }
`);
const cssMenuIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_14__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_10__.icon, `
  display: block;
`);


/***/ }),

/***/ "./app/client/ui/SiteSwitcher.ts":
/*!***************************************!*\
  !*** ./app/client/ui/SiteSwitcher.ts ***!
  \***************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   buildSiteSwitcher: () => (/* binding */ buildSiteSwitcher),
/* harmony export */   maybeAddSiteSwitcherSection: () => (/* binding */ maybeAddSiteSwitcherSection)
/* harmony export */ });
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var app_common_gristUrls__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/common/gristUrls */ "./app/common/gristUrls.ts");
/* harmony import */ var app_common_UserAPI__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/common/UserAPI */ "./app/common/UserAPI.ts");
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/models/gristUrlState */ "./app/client/models/gristUrlState.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/client/ui2018/menus */ "./app/client/ui2018/menus.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");








const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_3__.makeT)("SiteSwitcher");
const testId = (0,grainjs__WEBPACK_IMPORTED_MODULE_0__.makeTestId)("test-site-switcher-");
function maybeAddSiteSwitcherSection(appModel) {
  const orgs = appModel.topAppModel.orgs;
  return grainjs__WEBPACK_IMPORTED_MODULE_0__.dom.maybe((use) => use(orgs).length > 0 && !(0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_1__.getSingleOrg)() && (0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_1__.isFeatureEnabled)("multiSite"), () => [
    (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_6__.menuDivider)(),
    buildSiteSwitcher(appModel)
  ]);
}
function buildSiteSwitcher(appModel) {
  const orgs = appModel.topAppModel.orgs;
  return [
    (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_6__.menuSubHeader)(t("Switch Sites")),
    grainjs__WEBPACK_IMPORTED_MODULE_0__.dom.forEach(orgs, (org) => (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_6__.menuItemLink)((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_4__.urlState)().setLinkUrl({ org: org.domain || void 0 }), cssOrgSelected.cls("", appModel.currentOrg ? org.id === appModel.currentOrg.id : false), (0,app_common_UserAPI__WEBPACK_IMPORTED_MODULE_2__.getOrgName)(org), cssOrgCheckmark("Tick", testId("org-tick")), testId("org"))),
    grainjs__WEBPACK_IMPORTED_MODULE_0__.dom.maybe(() => (0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_1__.isFeatureEnabled)("createSite"), () => [
      (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_6__.menuItem)(() => appModel.showNewSiteModal(), (0,app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_6__.menuIcon)("Plus"), t("Create new team site"), testId("create-new-site"))
    ])
  ];
}
const cssOrgSelected = (0,grainjs__WEBPACK_IMPORTED_MODULE_0__.styled)("div", `
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.theme.siteSwitcherActiveBg};
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.theme.siteSwitcherActiveFg};
`);
const cssOrgCheckmark = (0,grainjs__WEBPACK_IMPORTED_MODULE_0__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_7__.icon, `
  flex: none;
  margin-left: 16px;
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.theme.siteSwitcherActiveFg};
  display: none;
  .${cssOrgSelected.className} > & {
    display: block;
  }
`);


/***/ }),

/***/ "./app/client/ui/SupportGristButton.ts":
/*!*********************************************!*\
  !*** ./app/client/ui/SupportGristButton.ts ***!
  \*********************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   SupportGristButton: () => (/* binding */ SupportGristButton)
/* harmony export */ });
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_lib_TokenField__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/lib/TokenField */ "./app/client/lib/TokenField.ts");
/* harmony import */ var app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/models/gristUrlState */ "./app/client/models/gristUrlState.ts");
/* harmony import */ var app_client_models_TelemetryModel__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/models/TelemetryModel */ "./app/client/models/TelemetryModel.ts");
/* harmony import */ var app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/ui2018/buttons */ "./app/client/ui2018/buttons.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/client/ui2018/links */ "./app/client/ui2018/links.ts");
/* harmony import */ var app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! app/client/ui2018/modals */ "./app/client/ui2018/modals.ts");
/* harmony import */ var app_common_gristUrls__WEBPACK_IMPORTED_MODULE_9__ = __webpack_require__(/*! app/common/gristUrls */ "./app/common/gristUrls.ts");
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_10__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_11__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");












const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__.makeT)("SupportGristNudge");
class SupportGristButton extends grainjs__WEBPACK_IMPORTED_MODULE_11__.Disposable {
  constructor(_appModel) {
    super();
    this._appModel = _appModel;
    this._telemetryModel = app_client_models_TelemetryModel__WEBPACK_IMPORTED_MODULE_3__.TelemetryModelImpl.create(this, this._appModel);
    const { deploymentType, telemetry } = (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_10__.getGristConfig)();
    const isEnabled = deploymentType === "core" && (0,app_common_gristUrls__WEBPACK_IMPORTED_MODULE_9__.isFeatureEnabled)("supportGrist");
    const isAdmin = _appModel.isInstallAdmin();
    const isTelemetryOn = telemetry && telemetry.telemetryLevel !== "off";
    const isAdminNudgeApplicable = isAdmin && !isTelemetryOn;
    this._showButton = grainjs__WEBPACK_IMPORTED_MODULE_11__.Computed.create(this, (use) => {
      if (!isEnabled || use(_appModel.dismissedPopups).includes("supportGrist")) {
        return null;
      }
      return isAdminNudgeApplicable ? "expand" : "link";
    });
  }
  buildDom() {
    return grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.domComputed(this._showButton, (which) => {
      if (!which) {
        return null;
      }
      const elemType = which === "link" ? app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_4__.basicButtonLink : app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_4__.basicButton;
      return cssContributeButton(elemType(cssHeartIcon("\u{1F49B} "), t("Support Grist"), which === "link" ? { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_9__.commonUrls.githubSponsorGristLabs, target: "_blank" } : grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.on("click", () => this._buildNudgeModal()), cssContributeButtonCloseButton((0,app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_6__.icon)("CrossSmall"), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.on("click", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        this._markDismissed();
      }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.testId)("support-grist-button-dismiss")), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.testId)("support-grist-button")));
    });
  }
  _buildNudgeModal() {
    return (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_8__.modal)((ctl, owner) => {
      const currentStep = grainjs__WEBPACK_IMPORTED_MODULE_11__.Observable.create(owner, "opt-in");
      return [
        cssModal.cls(""),
        cssCloseButton((0,app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_6__.icon)("CrossBig"), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.on("click", () => ctl.close()), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.testId)("support-nudge-close")),
        grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.domComputed(currentStep, (step) => {
          return step === "opt-in" ? this._buildOptInScreen(async () => {
            await this._optInToTelemetry();
            currentStep.set("opted-in");
          }) : this._buildOptedInScreen(() => ctl.close());
        })
      ];
    }, {});
  }
  _buildOptInScreen(onOptIn) {
    return [
      cssLeftAlignedHeader(t("Support Grist")),
      cssParagraph(t("Opt in to telemetry to help us understand how the product is used, so that we can prioritize future improvements.")),
      cssParagraph(t("We only collect usage statistics, as detailed in our {{helpCenterLink}}, never document contents. Opt out any time from the {{supportGristLink}} in the user menu.", {
        helpCenterLink: helpCenterLink(),
        supportGristLink: adminPanelLink()
      })),
      cssFullWidthButton(t("Opt in to Telemetry"), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.on("click", () => onOptIn()), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.testId)("support-nudge-opt-in"))
    ];
  }
  _buildOptedInScreen(onClose) {
    return [
      cssCenteredFlex(cssSparks()),
      cssCenterAlignedHeader(t("Opted In")),
      cssParagraph(t("Thank you! Your trust and support is greatly appreciated. Opt out any time from the {{link}} in the user menu.", { link: adminPanelLink() })),
      cssCenteredFlex(cssPrimaryButton(t("Close"), grainjs__WEBPACK_IMPORTED_MODULE_11__.dom.on("click", () => onClose()), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.testId)("support-nudge-close-button")))
    ];
  }
  _markDismissed() {
    this._appModel.dismissPopup("supportGrist", true);
  }
  async _optInToTelemetry() {
    await this._telemetryModel.updateTelemetryPrefs({ telemetryLevel: "limited" });
    this._markDismissed();
  }
}
function helpCenterLink() {
  return (0,app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_7__.cssLink)(t("Help Center"), { href: app_common_gristUrls__WEBPACK_IMPORTED_MODULE_9__.commonUrls.helpTelemetryLimited, target: "_blank" });
}
function adminPanelLink() {
  return (0,app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_7__.cssLink)(t("Admin Panel"), { href: (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_2__.urlState)().makeUrl({ adminPanel: "admin" }), target: "_blank" });
}
const cssCenteredFlex = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  display: flex;
  justify-content: center;
  align-items: center;
`);
const cssContributeButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", ``);
const cssContributeButtonCloseButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)(app_client_lib_TokenField__WEBPACK_IMPORTED_MODULE_1__.tokenFieldStyles.cssDeleteButton, `
  margin-left: 4px;
  vertical-align: bottom;
  line-height: 1;
  position: absolute;
  top: -4px;
  right: -8px;
  border-radius: 16px;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.colors.dark};
  width: 18px;
  height: 18px;
  cursor: pointer;
  z-index: 1;
  display: none;
  align-items: center;
  justify-content: center;
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.colors.light};

  .${cssContributeButton.className}:hover & {
    display: flex;
  }
  &:hover {
    --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.colors.lightGreen};
  }
`);
const cssHeader = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  font-size: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.vars.xxxlargeFontSize};
  font-weight: 600;
  margin-bottom: 16px;
`);
const cssLeftAlignedHeader = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)(cssHeader, `
  text-align: left;
`);
const cssCenterAlignedHeader = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)(cssHeader, `
  text-align: center;
`);
const cssParagraph = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  font-size: 13px;
  line-height: 18px;
  margin-bottom: 12px;
`);
const cssPrimaryButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)(app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_4__.bigPrimaryButton, `
  display: flex;
  justify-content: center;
  align-items: center;
  margin-top: 32px;
  text-align: center;
`);
const cssFullWidthButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)(cssPrimaryButton, `
  width: 100%;
`);
const cssCloseButton = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  position: absolute;
  top: 8px;
  right: 8px;
  padding: 4px;
  border-radius: 4px;
  cursor: pointer;
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.theme.popupCloseButtonFg};

  &:hover {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_5__.theme.hover};
  }
`);
const cssSparks = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  height: 48px;
  width: 48px;
  background-image: var(--icon-Sparks);
  display: inline-block;
  background-repeat: no-repeat;
`);
const cssHeartIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("span", `
  line-height: 1;
`);
const cssModal = (0,grainjs__WEBPACK_IMPORTED_MODULE_11__.styled)("div", `
  position: relative;
  width: 100%;
  max-width: 400px;
  min-width: 0px;
`);


/***/ }),

/***/ "./app/client/ui/TopBar.ts":
/*!*********************************!*\
  !*** ./app/client/ui/TopBar.ts ***!
  \*********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   createTopBarDoc: () => (/* binding */ createTopBarDoc),
/* harmony export */   createTopBarHome: () => (/* binding */ createTopBarHome)
/* harmony export */ });
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_lib_imports__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/lib/imports */ "./app/client/lib/imports.js");
/* harmony import */ var app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/models/AppModel */ "./app/client/models/AppModel.ts");
/* harmony import */ var app_client_models_WorkspaceInfo__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/models/WorkspaceInfo */ "./app/client/models/WorkspaceInfo.ts");
/* harmony import */ var app_client_ui_AccountWidget__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/ui/AccountWidget */ "./app/client/ui/AccountWidget.ts");
/* harmony import */ var app_client_ui_NotifyUI__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui/NotifyUI */ "./app/client/ui/NotifyUI.ts");
/* harmony import */ var app_client_ui_OpenUserManager__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! app/client/ui/OpenUserManager */ "./app/client/ui/OpenUserManager.ts");
/* harmony import */ var app_client_ui_ProductUpgrades__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! app/client/ui/ProductUpgrades */ "./stubs/app/client/ui/ProductUpgrades.ts");
/* harmony import */ var app_client_ui_ShareMenu__WEBPACK_IMPORTED_MODULE_8__ = __webpack_require__(/*! app/client/ui/ShareMenu */ "./app/client/ui/ShareMenu.ts");
/* harmony import */ var app_client_ui_SupportGristButton__WEBPACK_IMPORTED_MODULE_9__ = __webpack_require__(/*! app/client/ui/SupportGristButton */ "./app/client/ui/SupportGristButton.ts");
/* harmony import */ var app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_10__ = __webpack_require__(/*! app/client/ui/tooltips */ "./app/client/ui/tooltips.ts");
/* harmony import */ var app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_11__ = __webpack_require__(/*! app/client/ui/TopBarCss */ "./app/client/ui/TopBarCss.ts");
/* harmony import */ var app_client_ui_LanguageMenu__WEBPACK_IMPORTED_MODULE_12__ = __webpack_require__(/*! app/client/ui/LanguageMenu */ "./app/client/ui/LanguageMenu.ts");
/* harmony import */ var app_client_ui2018_breadcrumbs__WEBPACK_IMPORTED_MODULE_13__ = __webpack_require__(/*! app/client/ui2018/breadcrumbs */ "./app/client/ui2018/breadcrumbs.ts");
/* harmony import */ var app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_14__ = __webpack_require__(/*! app/client/ui2018/buttons */ "./app/client/ui2018/buttons.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_15__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_16__ = __webpack_require__(/*! app/client/ui2018/menus */ "./app/client/ui2018/menus.ts");
/* harmony import */ var app_client_models_features__WEBPACK_IMPORTED_MODULE_17__ = __webpack_require__(/*! app/client/models/features */ "./app/client/models/features.ts");
/* harmony import */ var app_common_roles__WEBPACK_IMPORTED_MODULE_18__ = __webpack_require__(/*! app/common/roles */ "./app/common/roles.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_19__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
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




















const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__.makeT)("TopBar");
function createTopBarHome(appModel, onSave) {
  var _a;
  const isAnonymous = !appModel.currentValidUser;
  return [
    cssFlexSpace(),
    cssButtons(grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.create(app_client_ui_ProductUpgrades__WEBPACK_IMPORTED_MODULE_7__.UpgradeButton, appModel), grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.create(app_client_ui_SupportGristButton__WEBPACK_IMPORTED_MODULE_9__.SupportGristButton, appModel), appModel.isTeamSite && app_common_roles__WEBPACK_IMPORTED_MODULE_18__.canEditAccess(((_a = appModel.currentOrg) == null ? void 0 : _a.access) || null) ? [
      (0,app_client_ui2018_buttons__WEBPACK_IMPORTED_MODULE_14__.basicButton)(t("Manage team"), grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.on("click", () => (0,app_client_ui_OpenUserManager__WEBPACK_IMPORTED_MODULE_6__.manageTeamUsersApp)({ app: appModel, onSave })), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_15__.testId)("topbar-manage-team"))
    ] : null),
    (0,app_client_ui_LanguageMenu__WEBPACK_IMPORTED_MODULE_12__.buildLanguageMenu)(appModel),
    isAnonymous ? null : (0,app_client_ui_NotifyUI__WEBPACK_IMPORTED_MODULE_5__.buildNotifyMenuButton)(appModel.notifier, appModel),
    (0,grainjs__WEBPACK_IMPORTED_MODULE_19__.dom)("div", grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.create(app_client_ui_AccountWidget__WEBPACK_IMPORTED_MODULE_4__.AccountWidget, appModel))
  ];
}
function createTopBarDoc(owner, appModel, pageModel, allCommands) {
  const doc = pageModel.currentDoc;
  const renameDoc = (val) => pageModel.renameDoc(val);
  const displayNameWs = grainjs__WEBPACK_IMPORTED_MODULE_19__.Computed.create(owner, pageModel.currentWorkspace, (use, ws) => ws ? __spreadProps(__spreadValues({}, ws), { name: (0,app_client_models_WorkspaceInfo__WEBPACK_IMPORTED_MODULE_3__.workspaceName)(appModel, ws) }) : ws);
  const moduleObs = grainjs__WEBPACK_IMPORTED_MODULE_19__.Observable.create(owner, null);
  (0,app_client_lib_imports__WEBPACK_IMPORTED_MODULE_1__.loadSearch)().then((module) => moduleObs.set(module)).catch(app_client_models_AppModel__WEBPACK_IMPORTED_MODULE_2__.reportError);
  const enabledObs = grainjs__WEBPACK_IMPORTED_MODULE_19__.Computed.create(owner, pageModel.gristDoc, (use, gristDoc) => {
    const viewId = gristDoc ? use(gristDoc.activeViewId) : null;
    return viewId !== null && viewId !== "code" && viewId !== "acl";
  });
  const searchModelObs = grainjs__WEBPACK_IMPORTED_MODULE_19__.Computed.create(owner, moduleObs, pageModel.gristDoc, enabledObs, (use, module, gristDoc, enabled) => {
    if (!module || !gristDoc || !enabled) {
      return null;
    }
    return module.SearchModelImpl.create(use.owner, gristDoc);
  });
  const isSearchOpen = grainjs__WEBPACK_IMPORTED_MODULE_19__.Computed.create(owner, searchModelObs, (use, searchModel) => {
    return Boolean(searchModel && use(searchModel.isOpen));
  });
  const isUndoRedoAvailable = grainjs__WEBPACK_IMPORTED_MODULE_19__.Computed.create(owner, (use) => {
    const gristDoc = use(pageModel.gristDoc);
    if (!gristDoc) {
      return false;
    }
    const undoStack = gristDoc.getUndoStack();
    return !use(undoStack.isDisabled);
  });
  const isAnonymous = !pageModel.appModel.currentValidUser;
  return [
    grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.maybe(pageModel.gristDoc, (gristDoc) => cssBreadcrumbContainer((0,app_client_ui2018_breadcrumbs__WEBPACK_IMPORTED_MODULE_13__.docBreadcrumbs)(displayNameWs, pageModel.currentDocTitle, gristDoc.currentPageName, {
      docNameSave: renameDoc,
      pageNameSave: getRenamePageFn(gristDoc),
      cancelRecoveryMode: getCancelRecoveryModeFn(gristDoc),
      isPageNameReadOnly: (use) => use(gristDoc.isReadonly) || typeof use(gristDoc.activeViewId) !== "number",
      isDocNameReadOnly: (use) => use(gristDoc.isReadonly) || use(pageModel.isFork),
      isFork: pageModel.isFork,
      isBareFork: pageModel.isBareFork,
      isRecoveryMode: pageModel.isRecoveryMode,
      isTutorialFork: pageModel.isTutorialFork,
      isFiddle: grainjs__WEBPACK_IMPORTED_MODULE_19__.Computed.create(owner, (use) => use(pageModel.isPrefork)),
      isSnapshot: pageModel.isSnapshot,
      isPublic: grainjs__WEBPACK_IMPORTED_MODULE_19__.Computed.create(owner, doc, (use, _doc) => Boolean(_doc && _doc.public)),
      isTemplate: pageModel.isTemplate,
      isAnonymous
    }), grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.hide((use) => use(isSearchOpen) && use((0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_15__.isNarrowScreenObs)())))),
    cssFlexSpace(),
    grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.maybe(pageModel.undoState, (state) => [
      topBarUndoBtn("Undo", grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.on("click", () => state.isUndoDisabled.get() || allCommands.undo.run()), grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.hide((use) => use(isSearchOpen)), (0,app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_10__.hoverTooltip)("Undo", { key: "topBarBtnTooltip" }), app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_11__.cssHoverCircle.cls("-disabled", (use) => use(state.isUndoDisabled) || !use(isUndoRedoAvailable)), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_15__.testId)("undo")),
      topBarUndoBtn("Redo", grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.on("click", () => state.isRedoDisabled.get() || allCommands.redo.run()), grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.hide((use) => use(isSearchOpen)), (0,app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_10__.hoverTooltip)("Redo", { key: "topBarBtnTooltip" }), app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_11__.cssHoverCircle.cls("-disabled", (use) => use(state.isRedoDisabled) || !use(isUndoRedoAvailable)), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_15__.testId)("redo")),
      cssSpacer()
    ]),
    grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.domComputed((use) => {
      var _a;
      const model = use(searchModelObs);
      return model && ((_a = use(moduleObs)) == null ? void 0 : _a.searchBar(model, (0,grainjs__WEBPACK_IMPORTED_MODULE_19__.makeTestId)("test-tb-search-")));
    }),
    grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.maybe((use) => !(use(pageModel.isTemplate) && isAnonymous), () => [
      (0,app_client_ui_ShareMenu__WEBPACK_IMPORTED_MODULE_8__.buildShareMenuButton)(pageModel),
      grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.maybe((use) => use(pageModel.gristDoc) && !use(use(pageModel.gristDoc).isReadonly) && use((0,app_client_models_features__WEBPACK_IMPORTED_MODULE_17__.COMMENTS)()), () => buildShowDiscussionButton(pageModel)),
      grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.update((0,app_client_ui_NotifyUI__WEBPACK_IMPORTED_MODULE_5__.buildNotifyMenuButton)(appModel.notifier, appModel), app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_15__.cssHideForNarrowScreen.cls(""))
    ]),
    (0,grainjs__WEBPACK_IMPORTED_MODULE_19__.dom)("div", grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.create(app_client_ui_AccountWidget__WEBPACK_IMPORTED_MODULE_4__.AccountWidget, appModel, pageModel))
  ];
}
function buildShowDiscussionButton(pageModel) {
  return (0,app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_11__.cssHoverCircle)({ style: `margin: 5px; position: relative;` }, (0,app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_11__.cssTopBarBtn)("Chat", grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.cls("tour-share-icon")), cssBeta("Beta"), (0,app_client_ui_tooltips__WEBPACK_IMPORTED_MODULE_10__.hoverTooltip)("Comments", { key: "topBarBtnTooltip" }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_15__.testId)("open-discussion"), grainjs__WEBPACK_IMPORTED_MODULE_19__.dom.on("click", () => pageModel.gristDoc.get().showTool("discussion")));
}
const cssBeta = (0,grainjs__WEBPACK_IMPORTED_MODULE_19__.styled)(app_client_ui2018_menus__WEBPACK_IMPORTED_MODULE_16__.menuAnnotate, `
  position: absolute;
  top: 4px;
  right: -9px;
  font-weight: bold;
`);
function getRenamePageFn(gristDoc) {
  return async (val) => {
    const views = gristDoc.docModel.views;
    const viewId = gristDoc.activeViewId.get();
    if (typeof viewId === "number" && val.length > 0) {
      const name = views.rowModels[viewId].name;
      await name.saveOnly(val);
    }
  };
}
function getCancelRecoveryModeFn(gristDoc) {
  return async () => {
    await gristDoc.app.topAppModel.api.getDocAPI(gristDoc.docPageModel.currentDocId.get()).recover(false);
  };
}
function topBarUndoBtn(iconName, ...domArgs) {
  return (0,app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_11__.cssHoverCircle)(cssTopBarUndoBtn(iconName), ...domArgs);
}
const cssButtons = (0,grainjs__WEBPACK_IMPORTED_MODULE_19__.styled)("div", `
  display: flex;
  gap: 8px;
  margin-right: 8px;
`);
const cssTopBarUndoBtn = (0,grainjs__WEBPACK_IMPORTED_MODULE_19__.styled)(app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_11__.cssTopBarBtn, `
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_15__.theme.topBarButtonSecondaryFg};

  .${app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_11__.cssHoverCircle.className}:hover & {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_15__.theme.topBarButtonPrimaryFg};
  }

  .${app_client_ui_TopBarCss__WEBPACK_IMPORTED_MODULE_11__.cssHoverCircle.className}-disabled:hover & {
    background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_15__.theme.topBarButtonDisabledFg};
    cursor: default;
  }
`);
const cssBreadcrumbContainer = (0,grainjs__WEBPACK_IMPORTED_MODULE_19__.styled)("div", `
  padding: 7px;
  flex: 1 1 auto;
  min-width: 24px;
  overflow: hidden;
`);
const cssFlexSpace = (0,grainjs__WEBPACK_IMPORTED_MODULE_19__.styled)("div", `
  flex: 1 1 0px;
`);
const cssSpacer = (0,grainjs__WEBPACK_IMPORTED_MODULE_19__.styled)("div", `
  max-width: 10px;
  flex: auto;
`);


/***/ }),

/***/ "./app/client/ui/resizeHandle.ts":
/*!***************************************!*\
  !*** ./app/client/ui/resizeHandle.ts ***!
  \***************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   resizeFlexVHandle: () => (/* binding */ resizeFlexVHandle)
/* harmony export */ });
/* harmony import */ var app_client_ui_mouseDrag__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/ui/mouseDrag */ "./app/client/ui/mouseDrag.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");


function resizeFlexVHandle(options, ...args) {
  const resizeOptions = {
    prop: "width",
    sign: options.target === "left" ? 1 : -1,
    getTarget(handle) {
      return options.target === "left" ? handle.previousElementSibling : handle.nextElementSibling;
    },
    onDrag: options.onDrag,
    onSave: options.onSave
  };
  return cssResizeFlexVHandle((0,app_client_ui_mouseDrag__WEBPACK_IMPORTED_MODULE_0__.mouseDrag)((ev, handle) => onResizeStart(ev, handle, resizeOptions)), ...args);
}
function onResizeStart(startEv, handle, options) {
  const target = options.getTarget(handle);
  if (!target) {
    return null;
  }
  const { sign, prop, onDrag, onSave } = options;
  const startSize = getComputedSize(target, prop);
  const startBodyCursor = document.body.style.cursor;
  document.body.style.cursor = window.getComputedStyle(handle).cursor;
  handle.classList.add(cssResizeDragging.className);
  return {
    onMove(ev) {
      target.style[prop] = startSize + sign * (ev.pageX - startEv.pageX) + "px";
      if (onDrag) {
        onDrag(getComputedSize(target, prop));
      }
    },
    onStop(ev) {
      handle.classList.remove(cssResizeDragging.className);
      document.body.style.cursor = startBodyCursor;
      target.style[prop] = startSize + sign * (ev.pageX - startEv.pageX) + "px";
      onSave(getComputedSize(target, prop));
    }
  };
}
function getComputedSize(elem, prop) {
  const sizePx = window.getComputedStyle(elem)[prop];
  const sizeNum = sizePx && parseFloat(sizePx);
  return Number.isFinite(sizeNum) ? sizeNum : elem.getBoundingClientRect()[prop];
}
const cssResizeFlexVHandle = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("div", `
  position: relative;
  flex: none;
  top: 0;
  height: 100%;
  cursor: ew-resize;
  z-index: 10;

  /* width with negative margins leaves exactly 1px line in the middle */
  width: 7px;
  margin: auto -3px;

  /* two highlighted 1px lines are placed in the middle, normal and highlighted one */
  &::before, &::after {
    content: "";
    position: absolute;
    height: 100%;
    width: 1px;
    left: 3px;
  }
  &::before {
    background-color: var(--resize-handle-color, lightgrey);
  }
  /* the highlighted line is shown on hover with opacity transition */
  &::after {
    background-color: var(--resize-handle-highlight, black);
    opacity: 0;
    transition: opacity linear 0.2s;
  }
  &:hover::after {
    opacity: 1;
    transition: opacity linear 0.2s 0.2s;
  }
  /* the highlighted line is also always shown while dragging */
  &-dragging::after {
    opacity: 1;
    transition: none !important;
  }
`);
const cssResizeDragging = (0,grainjs__WEBPACK_IMPORTED_MODULE_1__.styled)("div", `
  &::after {
    opacity: 1;
    transition: none !important;
  }
`);


/***/ }),

/***/ "./app/client/ui/sendToDrive.ts":
/*!**************************************!*\
  !*** ./app/client/ui/sendToDrive.ts ***!
  \**************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   sendToDrive: () => (/* binding */ sendToDrive)
/* harmony export */ });
/* harmony import */ var app_client_lib_browserGlobals__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/browserGlobals */ "./app/client/lib/browserGlobals.js");
/* harmony import */ var app_client_models_errors__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/models/errors */ "./app/client/models/errors.ts");
/* harmony import */ var app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui2018/modals */ "./app/client/ui2018/modals.ts");
/* harmony import */ var app_client_ui_googleAuth__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/ui/googleAuth */ "./app/client/ui/googleAuth.ts");
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");




const G = (0,app_client_lib_browserGlobals__WEBPACK_IMPORTED_MODULE_0__.get)("window");

const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_4__.makeT)("sendToDrive");
async function sendToDrive(doc, pageModel) {
  const gristDoc = pageModel.gristDoc.get();
  if (!gristDoc) {
    throw new Error("Grist document is not present in Page Model");
  }
  const send = (code) => (0,app_client_ui2018_modals__WEBPACK_IMPORTED_MODULE_2__.spinnerModal)(t("Sending file to Google Drive"), pageModel.appModel.api.getDocAPI(doc.id).sendToDrive(code, pageModel.currentDocTitle.get()));
  try {
    const token = await (0,app_client_ui_googleAuth__WEBPACK_IMPORTED_MODULE_3__.getGoogleCodeForSending)(gristDoc);
    const { url } = await send(token);
    G.window.location.assign(url);
  } catch (err) {
    (0,app_client_models_errors__WEBPACK_IMPORTED_MODULE_1__.reportError)(err);
  }
}


/***/ }),

/***/ "./app/client/ui2018/breadcrumbs.ts":
/*!******************************************!*\
  !*** ./app/client/ui2018/breadcrumbs.ts ***!
  \******************************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   cssBreadcrumbs: () => (/* binding */ cssBreadcrumbs),
/* harmony export */   docBreadcrumbs: () => (/* binding */ docBreadcrumbs),
/* harmony export */   separator: () => (/* binding */ separator)
/* harmony export */ });
/* harmony import */ var app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/client/lib/localization */ "./app/client/lib/localization.ts");
/* harmony import */ var app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/client/models/gristUrlState */ "./app/client/models/gristUrlState.ts");
/* harmony import */ var app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! app/client/ui2018/cssVars */ "./app/client/ui2018/cssVars.ts");
/* harmony import */ var app_client_ui2018_editableLabel__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! app/client/ui2018/editableLabel */ "./app/client/ui2018/editableLabel.ts");
/* harmony import */ var app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! app/client/ui2018/icons */ "./app/client/ui2018/icons.ts");
/* harmony import */ var app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(/*! app/client/ui2018/links */ "./app/client/ui2018/links.ts");
/* harmony import */ var grainjs__WEBPACK_IMPORTED_MODULE_6__ = __webpack_require__(/*! grainjs */ "./node_modules/grainjs/dist/esm/index.js");
/* harmony import */ var popweasel__WEBPACK_IMPORTED_MODULE_7__ = __webpack_require__(/*! popweasel */ "./node_modules/popweasel/dist/index.js");
/* harmony import */ var popweasel__WEBPACK_IMPORTED_MODULE_7___default = /*#__PURE__*/__webpack_require__.n(popweasel__WEBPACK_IMPORTED_MODULE_7__);








const t = (0,app_client_lib_localization__WEBPACK_IMPORTED_MODULE_0__.makeT)("breadcrumbs");
const cssBreadcrumbs = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("div", `
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.lightText};
  white-space: nowrap;
  cursor: default;
`);
const separator = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("span", `
  padding: 0 2px;
`);
const cssIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__.icon, `
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.accentIcon};
  margin-top: -2px;
`);
const cssPublicIcon = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)(cssIcon, `
  margin-left: 8px;
  margin-top: -4px;
`);
const cssWorkspaceName = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)(app_client_ui2018_links__WEBPACK_IMPORTED_MODULE_5__.cssLink, `
  margin-left: 8px;
`);
const cssWorkspaceNarrowScreen = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)(app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__.icon, `
  transform: rotateY(180deg);
  width: 32px;
  height: 32px;
  margin-bottom: 4px;
  margin-left: -7px;
  margin-right: 8px;
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.lightText};
  cursor: pointer;
  @media ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.mediaNotSmall} {
    & {
      display: none;
    }
  }
`);
const cssEditableName = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("input", `
  &:hover, &:focus {
    color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.text};
  }
`);
const cssTag = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)("span", `
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.breadcrumbsTagBg};
  color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.breadcrumbsTagFg};
  border-radius: 3px;
  padding: 0 4px;
  margin-left: 4px;
`);
const cssAlertTag = (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.styled)(cssTag, `
  background-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.breadcrumbsTagAlertBg};
  --icon-color: ${app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.theme.breadcrumbsTagFg};
  a {
    cursor: pointer;
  }
`);
function docBreadcrumbs(workspace, docName, pageName, options) {
  const shouldShowWorkspace = !(options.isTemplate && options.isAnonymous);
  return cssBreadcrumbs(!shouldShowWorkspace ? null : grainjs__WEBPACK_IMPORTED_MODULE_6__.dom.domComputed((use) => [use(options.isBareFork), use(workspace)], ([isBareFork, ws]) => {
    if (isBareFork || !ws) {
      return null;
    }
    return [
      cssIcon("Home", (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("bc-home"), app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.cssHideForNarrowScreen.cls("")),
      cssWorkspaceName((0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_1__.urlState)().setLinkUrl({ ws: ws.id }), grainjs__WEBPACK_IMPORTED_MODULE_6__.dom.text(ws.name), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("bc-workspace"), app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.cssHideForNarrowScreen.cls("")),
      cssWorkspaceNarrowScreen("Expand", (0,app_client_models_gristUrlState__WEBPACK_IMPORTED_MODULE_1__.urlState)().setLinkUrl({ ws: ws.id }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("bc-workspace-ns")),
      separator(" / ", (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("bc-separator"), app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.cssHideForNarrowScreen.cls(""))
    ];
  }), (0,app_client_ui2018_editableLabel__WEBPACK_IMPORTED_MODULE_3__.editableLabel)(docName, {
    save: options.docNameSave,
    inputArgs: [
      (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("bc-doc"),
      cssEditableName.cls(""),
      grainjs__WEBPACK_IMPORTED_MODULE_6__.dom.boolAttr("disabled", options.isDocNameReadOnly || false)
    ]
  }), grainjs__WEBPACK_IMPORTED_MODULE_6__.dom.maybe(options.isPublic, () => cssPublicIcon("PublicFilled", (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("bc-is-public"))), grainjs__WEBPACK_IMPORTED_MODULE_6__.dom.domComputed((use) => {
    if (options.isSnapshot && use(options.isSnapshot)) {
      return cssTag(t("snapshot"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("snapshot-tag"));
    }
    if (use(options.isFork) && !use(options.isTutorialFork)) {
      return cssTag(t("unsaved"), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("unsaved-tag"));
    }
    if (use(options.isRecoveryMode)) {
      return cssAlertTag(t("recovery mode"), (0,grainjs__WEBPACK_IMPORTED_MODULE_6__.dom)("a", grainjs__WEBPACK_IMPORTED_MODULE_6__.dom.on("click", () => options.cancelRecoveryMode()), (0,app_client_ui2018_icons__WEBPACK_IMPORTED_MODULE_4__.icon)("CrossSmall")), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("recovery-mode-tag"));
    }
    if (use(options.isFiddle)) {
      return cssTag(t("fiddle"), (0,popweasel__WEBPACK_IMPORTED_MODULE_7__.tooltip)({ title: t(`You may make edits, but they will create a new copy and will
not affect the original document.`) }), (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("fiddle-tag"));
    }
  }), separator(" / ", (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("bc-separator"), app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.cssHideForNarrowScreen.cls("")), (0,app_client_ui2018_editableLabel__WEBPACK_IMPORTED_MODULE_3__.editableLabel)(pageName, {
    save: options.pageNameSave,
    inputArgs: [
      (0,app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.testId)("bc-page"),
      cssEditableName.cls(""),
      grainjs__WEBPACK_IMPORTED_MODULE_6__.dom.boolAttr("disabled", options.isPageNameReadOnly || false),
      grainjs__WEBPACK_IMPORTED_MODULE_6__.dom.cls(app_client_ui2018_cssVars__WEBPACK_IMPORTED_MODULE_2__.cssHideForNarrowScreen.className)
    ]
  }));
}


/***/ }),

/***/ "./app/common/InstallAPI.ts":
/*!**********************************!*\
  !*** ./app/common/InstallAPI.ts ***!
  \**********************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   InstallAPIImpl: () => (/* binding */ InstallAPIImpl),
/* harmony export */   installPropertyKeys: () => (/* binding */ installPropertyKeys)
/* harmony export */ });
/* harmony import */ var app_common_BaseAPI__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! app/common/BaseAPI */ "./app/common/BaseAPI.ts");
/* harmony import */ var app_common_urlUtils__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! app/common/urlUtils */ "./app/common/urlUtils.ts");
var __defProp = Object.defineProperty;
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


const installPropertyKeys = ["prefs"];
class InstallAPIImpl extends app_common_BaseAPI__WEBPACK_IMPORTED_MODULE_0__.BaseAPI {
  constructor(_homeUrl, options = {}) {
    super(options);
    this._homeUrl = _homeUrl;
  }
  async getInstallPrefs() {
    return this.requestJson(`${this._url}/api/install/prefs`, { method: "GET" });
  }
  async updateInstallPrefs(prefs) {
    await this.request(`${this._url}/api/install/prefs`, {
      method: "PATCH",
      body: JSON.stringify(__spreadValues({}, prefs))
    });
  }
  checkUpdates() {
    return this.requestJson(`${this._url}/api/install/updates`, { method: "GET" });
  }
  getChecks() {
    return this.requestJson(`${this._url}/api/probes`, { method: "GET" });
  }
  runCheck(id) {
    return this.requestJson(`${this._url}/api/probes/${id}`, { method: "GET" });
  }
  get _url() {
    return (0,app_common_urlUtils__WEBPACK_IMPORTED_MODULE_1__.addCurrentOrgToPath)(this._homeUrl);
  }
}


/***/ }),

/***/ "./node_modules/lodash/before.js":
/*!***************************************!*\
  !*** ./node_modules/lodash/before.js ***!
  \***************************************/
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

var toInteger = __webpack_require__(/*! ./toInteger */ "./node_modules/lodash/toInteger.js");

/** Error message constants. */
var FUNC_ERROR_TEXT = 'Expected a function';

/**
 * Creates a function that invokes `func`, with the `this` binding and arguments
 * of the created function, while it's called less than `n` times. Subsequent
 * calls to the created function return the result of the last `func` invocation.
 *
 * @static
 * @memberOf _
 * @since 3.0.0
 * @category Function
 * @param {number} n The number of calls at which `func` is no longer invoked.
 * @param {Function} func The function to restrict.
 * @returns {Function} Returns the new restricted function.
 * @example
 *
 * jQuery(element).on('click', _.before(5, addContactToList));
 * // => Allows adding up to 4 contacts to the list.
 */
function before(n, func) {
  var result;
  if (typeof func != 'function') {
    throw new TypeError(FUNC_ERROR_TEXT);
  }
  n = toInteger(n);
  return function() {
    if (--n > 0) {
      result = func.apply(this, arguments);
    }
    if (n <= 1) {
      func = undefined;
    }
    return result;
  };
}

module.exports = before;


/***/ }),

/***/ "./node_modules/lodash/once.js":
/*!*************************************!*\
  !*** ./node_modules/lodash/once.js ***!
  \*************************************/
/***/ ((module, __unused_webpack_exports, __webpack_require__) => {

var before = __webpack_require__(/*! ./before */ "./node_modules/lodash/before.js");

/**
 * Creates a function that is restricted to invoking `func` once. Repeat calls
 * to the function return the value of the first invocation. The `func` is
 * invoked with the `this` binding and arguments of the created function.
 *
 * @static
 * @memberOf _
 * @since 0.1.0
 * @category Function
 * @param {Function} func The function to restrict.
 * @returns {Function} Returns the new restricted function.
 * @example
 *
 * var initialize = _.once(createApplication);
 * initialize();
 * initialize();
 * // => `createApplication` is invoked once
 */
function once(func) {
  return before(2, func);
}

module.exports = once;


/***/ })

}]);
//# sourceMappingURL=app_client_ui_AppHeader_ts-app_client_ui_TopBar_ts.bundle.js.map