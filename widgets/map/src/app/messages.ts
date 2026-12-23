import { defineMessages } from "@shared/i18n"

export const messages = defineMessages({
  en: {
    title: "Map",
    points: { one: "{n} point", other: "{n} points" },
    skipped: { one: "{n} row without valid coordinates not shown", other: "{n} rows without valid coordinates not shown" },
    countries: { one: "{n} country · {total} in all", other: "{n} countries · {total} in all" },
    value: "Value: {value}",
    count: "Rows: {value}",
    legend: "Legend",
    noCategory: "(no category)",
    other: { one: "Others ({n} point)", other: "Others ({n} points)" },
    howTo: "Map a Latitude and a Longitude column to place points, or a Country column (ISO codes) to colour countries.",
    noBasemap: "The base map can't be reached from this network: the data is shown without it.",
    low: "Low",
    high: "High",
  },
  fr: {
    title: "Carte",
    points: { one: "{n} point", other: "{n} points" },
    skipped: { one: "{n} ligne sans coordonnées valides non affichée", other: "{n} lignes sans coordonnées valides non affichées" },
    countries: "{n} pays · {total} au total",
    value: "Valeur : {value}",
    count: "Lignes : {value}",
    legend: "Légende",
    noCategory: "(sans catégorie)",
    other: { one: "Autres ({n} point)", other: "Autres ({n} points)" },
    howTo: "Associez une colonne Latitude et une colonne Longitude pour placer des points, ou une colonne Pays (codes ISO) pour colorer les pays.",
    noBasemap: "Le fond de carte n'est pas joignable depuis ce réseau : les données s'affichent sans lui.",
    low: "Faible",
    high: "Élevé",
  },
})
