import type { GristWidgetDemo } from "grist-widget-sdk"

/** A team's tasks across four columns, as the spec's Demo data says: the demo page and the real-Grist check open it. */
export const demo: GristWidgetDemo = {
  tables: {
    Tasks: {
      columns: { Title: "Text", Status: "Choice", Notes: "Text", Position: "Numeric", Owner: "Choice", Priority: "Choice", Due: "Date", Days: "Numeric", Link: "Text" },
      hyperlinks: ["Link"],
      choices: { Status: ["To do", "Doing", "Review", "Done"], Owner: ["Léa", "Sam", "Noor"], Priority: ["High", "Normal", "Low"] },
      choiceColors: {
        Status: {
          "To do": { fillColor: "#EDE9FE", textColor: "#4C1D95" },
          Doing: { fillColor: "#DBEAFE", textColor: "#1E3A8A" },
          Review: { fillColor: "#FEF3C7", textColor: "#78350F" },
          Done: { fillColor: "#DCFCE7", textColor: "#14532D" },
        },
        Priority: {
          High: { fillColor: "#DC2626", textColor: "#FFFFFF" },
          Normal: { fillColor: "#F59E0B" },
          Low: { fillColor: "#94A3B8" },
        },
      },
      rows: [
        { Title: "Write the launch brief", Status: "Done", Notes: "Shared with marketing on Monday.", Position: 1, Owner: "Léa", Priority: "High", Due: "2026-10-02", Days: 2 },
        { Title: "Pick the venue", Status: "Done", Notes: "", Position: 2, Owner: "Sam", Priority: "Normal", Due: "2026-10-09", Days: 1, Link: "Venue https://example.com/venue" },
        { Title: "Draft the invitation", Status: "Review", Notes: "Waiting for Léa's comments.", Position: 1, Owner: "Léa", Priority: "High", Due: "2027-01-15", Days: 1 },
        { Title: "Book the caterer", Status: "Review", Notes: "Two quotes to compare.", Position: 2, Owner: "Noor", Priority: "Normal", Due: "2027-01-22", Days: 0.5 },
        { Title: "Order the badges", Status: "Doing", Notes: "", Position: 1, Owner: "Sam", Priority: "Low", Due: "2026-11-20", Days: 0.5 },
        { Title: "Set up registrations", Status: "Doing", Notes: "Form ready, payment page to test.", Position: 2, Owner: "Noor", Priority: "High", Due: "2027-02-01", Days: 3, Link: "Registration form https://example.com/registrations" },
        { Title: "Plan the seating", Status: "To do", Notes: "", Position: 1, Owner: "Sam", Priority: "Normal", Due: "2027-02-12", Days: 1 },
        { Title: "Brief the speakers", Status: "To do", Notes: "Send the timetable first.", Position: 2, Owner: "Léa", Priority: "High", Due: "2026-11-27", Days: 2 },
        { Title: "Print the programme", Status: "To do", Notes: "", Position: 3, Owner: "Noor", Priority: "Low", Due: "2027-03-01", Days: 1, Link: "https://example.com/programme" },
        { Title: "Write the thank-you note", Status: "To do", Notes: "", Position: 4, Owner: "Léa", Priority: "Low", Due: null, Days: 0.5 },
      ],
    },
  },
  mapping: { Fields: ["Owner", "Days", "Link"], Due: "Due", Color: "Priority" },
}
