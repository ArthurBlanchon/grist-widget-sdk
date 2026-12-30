import { defineMessages } from "@shared/i18n"

export const findMessages = defineMessages({
  en: {
    search: "Search",
    searchPlaceholder: "Search…",
    filterBy: "Filter by",
    addFilter: "Add a filter",
    removeFilter: "Remove the filter on {name}",
    chosen: { one: "{n} value", other: "{n} values" },
    searchValues: "Search the values of {name}",
    moreValues: { one: "{n} more: search to find it.", other: "{n} more: search to find them." },
    noValue: "No value matches.",
    allValues: "All values",
    showAll: "Show all",
    shownOf: "{shown} of {n}",
    noMatch: "Nothing matches.",
  },
  fr: {
    search: "Chercher",
    searchPlaceholder: "Chercher…",
    filterBy: "Filtrer par",
    addFilter: "Ajouter un filtre",
    removeFilter: "Retirer le filtre sur {name}",
    chosen: { one: "{n} valeur", other: "{n} valeurs" },
    searchValues: "Chercher dans les valeurs de {name}",
    moreValues: { one: "{n} de plus : cherchez pour la trouver.", other: "{n} de plus : cherchez pour les trouver." },
    noValue: "Aucune valeur ne correspond.",
    allValues: "Toutes les valeurs",
    showAll: "Tout montrer",
    shownOf: "{shown} sur {n}",
    noMatch: "Rien ne correspond.",
  },
})
