// Plain-language questions the Ask EMI chat can answer from simulated EMI journey and booking data.
// The floating button falls back to this list when the page has no questions of its own; the chat's starter pills can reuse it.

export const ASK_SUGGESTIONS = [
  'Where do users leave the journey?',
  'Once payments show, how many book?',
  'Is conversion improving day by day?',
  'Do Android and iOS convert differently?',
  'Why don’t checks end in eligible?',
  'Why don’t eligible users see payments?',
  'Why do users pick no payment?',
  'Why don’t users confirm on Review?',
  'Why do confirmed loans fail?',
  'Why are users not eligible?',
  'Which errors break the eligibility check?',
  'Which tenures do users pick?',
  'How do booking attempts end?',
  'Why are bookings declined after the swipe?',
  'Which booking errors hit users?',
  'Do users come from campaigns or in-app?',
  'How many users start each day?',
  'Do non-bookers come back later?',
  'How do errors vary by app version?',
  'Do campaign users convert better?',
  'How much is booked each day?',
  'What loan sizes get booked?',
  'Which tenures do booked loans use?',
  'How many bookings are repeat borrowers?',
];

// The chat's "Browse analyses" library: one entry per kind of answer the dashboard can compute, with the visual it draws.
// Questions use relative periods so they stay valid; `preset` entries run without an AI call (preset keys).
export const ASK_LIBRARY = [
  { group: 'Bookings over time', items: [
    { q: 'Show daily bookings for the last 30 days', view: 'Line trend' },
    { q: 'Compare this month to date with the same days in each of the last 3 months', view: 'Overlaid lines' },
    { q: 'Compare last week with the week before', view: 'Overlay + change' },
    { q: 'Which days had booking spikes this month, and how did the funnel do on the other days?', view: 'Spike markers' },
    { q: 'Show bookings week by week for the last 8 weeks', view: 'Weekly table' },
    { q: 'Which weekday gets the most bookings?', view: 'Weekday bars' },
    { q: 'Show daily bookings on a calendar since EMI started', view: 'Calendar heatmap' },
    { q: 'What surprising patterns are hidden in the bookings?', view: 'Pattern findings' },
    { q: 'Show cumulative bookings this month', view: 'Running total' },
    { q: 'When do people book? Show a weekday by hour heatmap', view: 'Heatmap' },
  ] },
  { group: 'Journey and conversion', items: [
    { q: 'Show the EMI journey funnel', view: 'Funnel', preset: 'funnel' },
    { q: 'Show the journey as a path: where do users flow and leave?', view: 'Path diagram' },
    { q: 'How long do users take between journey steps?', view: 'Time to convert' },
    { q: 'How did each funnel step convert day by day over the last 14 days?', view: 'Step lines' },
    { q: 'Which weekday converts best in the journey?', view: 'Weekday bars' },
    { q: 'Compare journey conversion this week with last week', view: 'Paired bars' },
    { q: 'Compare journey conversion this month to date with the same days in the last 2 months', view: 'Grouped bars' },
    { q: 'Do Android and iOS convert differently?', view: 'Grouped bars' },
    { q: 'Which app versions convert worst?', view: 'Ranked bars' },
    { q: 'Do campaign users convert better than in-app users?', view: 'Grouped bars' },
  ] },
  { group: 'Errors and recovery', items: [
    { q: 'What are the top error codes this month?', view: 'Ranked bars' },
    { q: 'How often do users recover after a failure or retry?', view: 'Recovery rates' },
  ] },
  { group: 'Loan economics', items: [
    { q: 'Show booking amount statistics', view: 'Histogram + stats', preset: 'statistics' },
    { q: 'Show a box plot of booked loan amounts', view: 'Box plot' },
    { q: 'What share of booked amount comes from the top 20% of loans?', view: 'Pareto curve' },
    { q: 'How does the cost burden change by ticket size?', view: 'Band bars' },
    { q: 'What processing fee percentage do small tickets pay?', view: 'Band bars' },
    { q: 'How much contractual income comes from each interest-rate band?', view: 'Band bars' },
    { q: 'Which tenures do booked loans use?', view: 'Donut' },
    { q: 'Plot loan amount against EMI', view: 'Scatter' },
    { q: 'How are loan amount, EMI, tenure and interest rate correlated?', view: 'Correlation matrix' },
  ] },
  { group: 'Borrowers and platforms', items: [
    { q: 'Compare bookings by platform', view: 'Platform split', preset: 'platforms' },
    { q: 'How many borrowers come back for a second loan?', view: 'Repeat stats' },
    { q: 'Is the second loan bigger or smaller than the first?', view: 'Direction bars' },
  ] },
];
