import { useId } from "react"

import { useGristRuntime, useGristState } from "../../sdk/use-grist"
import { chromeAccessLabel, formatChrome, useChromeMessages, type GristChromeLocale } from "../../sdk/chrome-messages"
import { UPDATES_KEY } from "../../sdk/runtime/options-version"
import { leave, newerVersions, PAGE, save, SavedError, VERSION } from "../saved"
import { COLUMN, NOTE, tokens } from "./tokens"
import { reason, useWork } from "./use-work"

const en = {
  atAddress: "Version {version}. Grist loads it from {site} at each opening.",
  inDocument: "Version {version}, saved in this document.",
  save: "Save in the document",
  saveWhy: "Saved in the document, it works without {site}, and keeps its version until someone installs a newer one.",
  saveReloads: "This applies to all its copies at this address, wherever they are in the document, and reloads them for everyone.",
  look: "Look for an update",
  newest: "{version} is the newest version.",
  update: "Version {version} is out.",
  major: "Version {version} is out. It is a new major version: its columns, its settings or the access it needs may change.",
  install: "Install {version}",
  installer: "Someone who can edit the document can install it.",
  see: "See the update",
  tell: "Say when a newer version is out",
  tellHow: "To do so, the widget asks {site} for its newest version at each opening, and sends it nothing from the document.",
  leave: "Return to its address",
  changeReloads: "Installing or returning applies to all the copies saved with this one, wherever they are in the document, and reloads them for everyone.",
  saveAccess: 'To save it, set the Access level to "{level}" in Grist, then come back here.',
  changeAccess: 'To install a version or return, set the Access level to "{level}" in Grist, then come back here.',
  accessBack: "It is lowered again right after.",
  accessStill: 'The Access level is still "{full}": if you stop here, set it back to "{level}" in Grist.',
  now: "This widget is now saved in the document, in version {version}.",
  failed: "Nothing has changed: {why}",
  oldGrist: "this needs Grist 1.7.22 or later.",
  noAnswer: "{site} doesn't answer.",
  damaged: "the file received from {site} is damaged.",
  notFound: "the widget isn't found in this document at the address {address}.",
}
const fr: typeof en = {
  atAddress: "Version {version}. Grist la charge depuis {site} à chaque ouverture.",
  inDocument: "Version {version}, enregistrée dans ce document.",
  save: "Enregistrer dans le document",
  saveWhy: "Enregistré dans le document, il fonctionne sans {site}, et garde sa version jusqu'à ce que quelqu'un en installe une plus récente.",
  saveReloads: "Cela vaut pour toutes ses copies à cette adresse, où qu'elles soient dans le document, et les recharge pour tout le monde.",
  look: "Chercher une mise à jour",
  newest: "{version} est la version la plus récente.",
  update: "La version {version} est sortie.",
  major: "La version {version} est sortie. C'est une nouvelle version majeure : ses colonnes, ses paramètres ou l'accès demandé peuvent changer.",
  install: "Installer {version}",
  installer: "Une personne qui peut modifier le document peut l'installer.",
  see: "Voir la mise à jour",
  tell: "Signaler une version plus récente",
  tellHow: "Pour cela, le widget demande à {site} sa version la plus récente à chaque ouverture, et ne lui envoie rien du document.",
  leave: "Revenir à son adresse",
  changeReloads: "Installer ou revenir vaut pour toutes les copies enregistrées avec celle-ci, où qu'elles soient dans le document, et les recharge pour tout le monde.",
  saveAccess: "Pour l'enregistrer, choisissez « {level} » comme niveau d'accès dans Grist, puis revenez ici.",
  changeAccess: "Pour installer une version ou revenir, choisissez « {level} » comme niveau d'accès dans Grist, puis revenez ici.",
  accessBack: "Il est abaissé de nouveau juste après.",
  accessStill: "Le niveau d'accès est encore « {full} » : si vous vous arrêtez là, remettez « {level} » dans Grist.",
  now: "Ce widget est maintenant enregistré dans le document, en version {version}.",
  failed: "Rien n'a changé : {why}",
  oldGrist: "il faut Grist 1.7.22 ou plus récent.",
  noAnswer: "{site} ne répond pas.",
  damaged: "le fichier reçu de {site} est abîmé.",
  notFound: "le widget est introuvable dans ce document à l'adresse {address}.",
}
const WORDS: Record<GristChromeLocale, typeof en> = { en, fr }

const say = (locale: GristChromeLocale, key: keyof typeof en, vars: Record<string, string> = {}) => {
  return formatChrome(WORDS[locale][key], { version: VERSION, address: PAGE.address, site: new URL(PAGE.address).host, ...vars })
}

/** What the widget says once, right after it was saved. */
export const savedNow = (locale: GristChromeLocale) => say(locale, "now")

/** What a newer version is said in: the line at the top of the settings leads there. A widget that crashed under them has another. */
const OFFERS = "gws-settings-offers"

/** At the top of the settings, whose button bears the mark: what it is about is at their end. */
export function UpdateLine() {
  const { offers } = useGristState(useGristRuntime()!)
  const { locale } = useChromeMessages()
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem" }}>
      {say(locale, "update", { version: offers![0]!.version })}
      <button type="button" className="gws-settings-button" onClick={(e) => e.currentTarget.closest("[role=dialog]")!.querySelector<HTMLElement>(`.${OFFERS}`)!.focus()}>
        {say(locale, "see")}
      </button>
    </div>
  )
}

/** In "About this widget": its version, and where it lives, the address or the document, with the way from one to the other. */
export function SavedInDocument() {
  const connection = useGristRuntime()!
  const { grantedAccess, readOnly, offers, updatesOff } = useGristState(connection)
  const { locale } = useChromeMessages()
  const tellId = useId()
  const { button, failure } = useWork()
  const access = connection.runtime.options.requiredAccess ?? "read table"
  const saved = PAGE.at !== null
  const t = (key: keyof typeof en, vars?: Record<string, string>) => say(locale, key, vars)

  const full = grantedAccess === "full"

  return (
    <div style={COLUMN}>
      <p style={{ margin: 0 }}>{t(saved ? "inDocument" : "atAddress")}</p>
      {readOnly ? null : (
        <>
          {saved ? null : <p style={NOTE}>{t("saveWhy")}</p>}
          {full ? null : (
            <p style={NOTE}>
              {t(saved ? "changeAccess" : "saveAccess", { level: chromeAccessLabel("full", locale) })} {access === "full" ? null : t("accessBack")}
            </p>
          )}
          <p style={NOTE}>{t(saved ? "changeReloads" : "saveReloads")}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            {saved ? button(t("look"), async () => connection.runtime.update({ offers: await newerVersions(true) })) : button(t("save"), () => save(connection), full)}
            {saved ? button(t("leave"), () => leave(connection), full) : null}
          </div>
          <div className={OFFERS} role="status" tabIndex={-1} style={COLUMN}>
            {offers?.length === 0 ? t("newest") : null}
            {offers?.map((offer) => (
              <div key={offer.version}>
                <p style={{ margin: "0 0 0.25rem" }}>{t(offer.major ? "major" : "update", { version: offer.version })}</p>
                {button(t("install", { version: offer.version }), () => save(connection, offer), full)}
              </div>
            ))}
            {offers?.length && !full ? t("installer") : null}
          </div>
          {failure ? (
            <p role="alert" style={{ margin: 0, color: tokens.destructive }}>
              {t("failed", { why: failure instanceof SavedError ? t(failure.why) : reason(failure) })}
            </p>
          ) : null}
          {saved ? (
            <div>
              <label className="gws-settings-switch">
                <input
                  type="checkbox"
                  role="switch"
                  aria-describedby={tellId}
                  checked={!updatesOff}
                  // Refused only where no setting can be written, and the panel says why.
                  onChange={(e) => void connection.api.patchWidgetOptions({ [UPDATES_KEY]: e.target.checked }).catch(() => {})}
                />
                {t("tell")}
              </label>
              <p id={tellId} style={NOTE}>
                {t("tellHow")}
              </p>
            </div>
          ) : null}
          {full && access !== "full" ? <p style={NOTE}>{t("accessStill", { full: chromeAccessLabel("full", locale), level: chromeAccessLabel(access, locale) })}</p> : null}
        </>
      )}
    </div>
  )
}
