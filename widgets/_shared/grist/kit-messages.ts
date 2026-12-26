/** The words of the kit's own parts, beside the shared ones: apart, because every catalog widget loads those (messages.ts and those beside it). */
import { defineMessages } from "@shared/i18n"

import { chartMessages } from "./chart-messages"
import { filesMessages } from "./files-messages"
import { formMessages } from "./form-messages"

export const kitMessages = defineMessages({
  en: {
    ...formMessages.en,
    ...filesMessages.en,
    ...chartMessages.en,
    notSaved: "Grist did not save it: {error}",
    changedAbove: "Someone else changed it meanwhile. This row now shows their value.",
    files: { one: "{n} file", other: "{n} files" },
    noRows: "No rows.",
    showMore: "Show {n} more ({left} not shown)",
    openRow: "Open {name}",
    chartCount: "Number of rows",
  },
  fr: {
    ...formMessages.fr,
    ...filesMessages.fr,
    ...chartMessages.fr,
    notSaved: "Grist ne l'a pas enregistré : {error}",
    changedAbove: "Quelqu'un d'autre l'a modifié entre-temps. La ligne montre maintenant sa valeur.",
    files: { one: "{n} fichier", other: "{n} fichiers" },
    noRows: "Aucune ligne.",
    showMore: "En montrer {n} de plus ({left} non montrées)",
    openRow: "Ouvrir {name}",
    chartCount: "Nombre de lignes",
  },
})
