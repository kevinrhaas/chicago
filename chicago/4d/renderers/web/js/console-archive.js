/**
 * Console phase 4, Archive and Reports (planned): nightly backups, import with a dry run,
 * the weekly report, analysis. A phase module (see js/console.js PHASES).
 */
const archive = {
  sections: [
    { key: 'archive', label: 'Archive', icon: 'archive', after: 'export' },
    { key: 'reports', label: 'Reports', icon: 'chart', after: 'archive' },
  ],
  subs: { archive: 'Backups and imports', reports: 'Trends and the weekly report' },
  views: {
    archive: (ctx) => ctx.kit.planned(4, 'Archive', 'Nothing lost, and lists brought in safely.', [
      'A nightly backup of every collection, 30 nightly and 12 monthly copies kept, listed here with their sizes.',
      'Restore or import from a backup, JSON or CSV, with a dry run first. Imports never delete.',
    ]),
    reports: (ctx) => ctx.kit.planned(4, 'Reports', 'The rows turned into answers.', [
      'A weekly email: new people, entries by year, cloud hours and spend, reports opened.',
      'Returning visitors by week, the path from sign-in to a year to cloud play, busy hours and days, and devices by system check.',
    ]),
  },
};
export default archive;
