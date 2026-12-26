/** What several of the Grist components say, in the catalog's languages: a widget passes them no text. The others have their own words, each beside its part. */
import { defineMessages } from "@shared/i18n"

export const messages = defineMessages({
  en: {
    loading: "Loading…",
    none: "—",
    hiddenField: "Hidden from you by the document's access rules.",
    yes: "Yes",
    no: "No",
    notNumber: "Enter a number.",
    notInteger: "Enter a whole number.",
    close: "Close",
  },
  fr: {
    loading: "Chargement…",
    none: "—",
    hiddenField: "Masqué pour vous par les règles d'accès du document.",
    yes: "Oui",
    no: "Non",
    notNumber: "Saisissez un nombre.",
    notInteger: "Saisissez un nombre entier.",
    close: "Fermer",
  },
})
