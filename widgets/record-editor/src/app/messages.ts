import { defineMessages } from "@shared/i18n"

export const messages = defineMessages({
  en: {
    title: "Row {id}",
    newTitle: "New row",
    cancel: "Cancel",
    new: "New",
    unsaved: "Not saved",
    saved: "Saved",
    readFailed: "The table could not be read: {error}",
    noRow: "No row is selected. Select one in the table, or add a new one.",
    addedApart: "The row is added, but it isn't among the rows of this page. If they are a client's, for example, choose that client here, or in the table.",
    loading: "Reading the table's columns…",
    formTitle: "Form",
    formHint: "Every column of the table, while none is mapped to Fields.",
    formMapped: "The form shows the columns mapped to Fields, in their order, in the widget's panel in Grist. Map none to show every column of the table, chosen and ordered here.",
  },
  fr: {
    title: "Ligne {id}",
    newTitle: "Nouvelle ligne",
    cancel: "Annuler",
    new: "Nouvelle",
    unsaved: "Non enregistré",
    saved: "Enregistré",
    readFailed: "La table n'a pas pu être lue : {error}",
    noRow: "Aucune ligne n'est sélectionnée. Choisissez-en une dans la table, ou ajoutez-en une.",
    addedApart: "La ligne est ajoutée, mais elle n'est pas parmi les lignes de cette page. Si ce sont celles d'un client, par exemple, choisissez ce client ici, ou dans la table.",
    loading: "Lecture des colonnes de la table…",
    formTitle: "Formulaire",
    formHint: "Toutes les colonnes de la table, tant qu'aucune n'est associée à Fields.",
    formMapped: "Le formulaire montre les colonnes associées à Fields, dans leur ordre, dans le panneau du widget dans Grist. N'en associez aucune pour montrer toutes les colonnes de la table, choisies et ordonnées ici.",
  },
})
