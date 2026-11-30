/**
 * Console phase 2, Control (planned): blocking, roles, deleting a person's data, the audit
 * log. A phase module (see js/console.js PHASES): sections, views and hooks on `ctx`.
 */
const control = {
  sections: [{ key: 'control', label: 'Control', icon: 'shield', after: 'inbox' }],
  subs: { control: 'Blocks, roles, data and the audit log' },
  views: {
    control: (ctx) => ctx.kit.planned(2, 'Control', 'Stop someone and take their data out, with every action written down.', [
      'Block an address: the sign-in gate, the rules and the cloud starter all refuse it; a stronger block disables the account itself.',
      'More roles: viewer (reads the console) and support (reads people and reports, can block), beside cloud play and admin.',
      'Delete one person’s data everywhere, with their address typed again to confirm.',
      'Keep bug reports and entries for a set time, for example 180 days.',
      'An audit log of every grant, block, delete, stop and resume: who, what and when.',
    ]),
  },
  personExtras: (ctx, p) => ctx.kit.h('p', 'note', 'Blocking and deleting a person’s data come in phase 2 (Control).'),
};
export default control;
