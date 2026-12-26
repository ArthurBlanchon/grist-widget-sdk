/** The words of a chart: apart from the kit's, which Chart builder has no use for (kit-messages.ts). */
import { defineMessages } from "@shared/i18n"

export const chartMessages = defineMessages({
  en: {
    blank: "(blank)",
    other: "Other",
    negative: "Negative totals, not drawn",
    chartCategory: "Category",
    chartChoose: "Show one category's rows in the linked views",
    chartData: "The chart's data",
  },
  fr: {
    blank: "(vide)",
    other: "Autres",
    negative: "Totaux négatifs, non dessinés",
    chartCategory: "Catégorie",
    chartChoose: "Afficher les lignes d'une seule catégorie dans les vues liées",
    chartData: "Les données du graphique",
  },
})
