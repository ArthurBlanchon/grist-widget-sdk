import { defineMessages } from "@shared/i18n"

/** What the Grist components say themselves, in the catalog's languages: a widget passes them no text. */
export const messages = defineMessages({
  en: {
    loading: "Loading…",
    fileFailed: "{name} could not be fetched from Grist.",
    fileFailedShort: "Not fetched",
    fileNoPreview: "{name} can't be shown here.",
    fileDownload: "Download {name}",
    fileShort: "File",
  },
  fr: {
    loading: "Chargement…",
    fileFailed: "{name} n'a pas pu être récupéré depuis Grist.",
    fileFailedShort: "Non récupéré",
    fileNoPreview: "{name} ne peut pas être affiché ici.",
    fileDownload: "Télécharger {name}",
    fileShort: "Fichier",
  },
})
