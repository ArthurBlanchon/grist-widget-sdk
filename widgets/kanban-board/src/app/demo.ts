import type { GristWidgetDemo } from "grist-widget-sdk"

/** A team's tasks across four columns, as the spec's Demo data says: the demo page and the real-Grist check open it. */
export const demo: GristWidgetDemo = {
  tables: {
    Tasks: {
      columns: { Title: "Text", Status: "Choice", Notes: "Text", Position: "Numeric" },
      choices: { Status: ["To do", "Doing", "Review", "Done"] },
      choiceColors: {
        Status: {
          Doing: { fillColor: "#DBEAFE", textColor: "#1E3A8A" },
          Review: { fillColor: "#FEF3C7", textColor: "#78350F" },
          Done: { fillColor: "#DCFCE7", textColor: "#14532D" },
        },
      },
      rows: [
        { Title: "Write the launch brief", Status: "Done", Notes: "Shared with marketing on Monday.", Position: 1 },
        { Title: "Pick the venue", Status: "Done", Notes: "", Position: 2 },
        { Title: "Draft the invitation", Status: "Review", Notes: "Waiting for Léa's comments.", Position: 1 },
        { Title: "Book the caterer", Status: "Review", Notes: "Two quotes to compare.", Position: 2 },
        { Title: "Order the badges", Status: "Doing", Notes: "", Position: 1 },
        { Title: "Set up registrations", Status: "Doing", Notes: "Form ready, payment page to test.", Position: 2 },
        { Title: "Plan the seating", Status: "To do", Notes: "", Position: 1 },
        { Title: "Brief the speakers", Status: "To do", Notes: "Send the timetable first.", Position: 2 },
        { Title: "Print the programme", Status: "To do", Notes: "", Position: 3 },
        { Title: "Write the thank-you note", Status: "To do", Notes: "", Position: 4 },
      ],
    },
  },
}
