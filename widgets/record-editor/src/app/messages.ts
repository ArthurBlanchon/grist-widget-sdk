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
    loading: "Reading the table's columns…",
    formTitle: "Form",
    formHint: "The fields of the form, for everyone, while no column is mapped to Fields: a field switched off isn't shown, and the arrows set their order.",
    showField: "Show {name} in the form",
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
    loading: "Lecture des colonnes de la table…",
    formTitle: "Formulaire",
    formHint: "Les champs du formulaire, pour tout le monde, tant qu'aucune colonne n'est associée à Fields : un champ désactivé n'est pas montré, et les flèches fixent leur ordre.",
    showField: "Montrer {name} dans le formulaire",
    formMapped: "Le formulaire montre les colonnes associées à Fields, dans leur ordre, dans le panneau du widget dans Grist. N'en associez aucune pour montrer toutes les colonnes de la table, choisies et ordonnées ici.",
  },
})
