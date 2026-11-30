/**
 * Console phase 3, Services, cost and keys (planned): every cloud machine, spend by month,
 * the key and tool register (names and dates only), sign-in providers. A phase module (see
 * js/console.js PHASES).
 */
const costs = {
  sections: [{ key: 'costs', label: 'Cost and keys', icon: 'key', after: 'cloud' }],
  subs: { costs: 'Machines, spend, keys and sign-in' },
  views: {
    costs: (ctx) => ctx.kit.planned(3, 'Services, cost and keys', 'The machines, the bills and the keys in one place.', [
      'Every cloud machine on Google and, once it lands, AWS: region, graphics card, player, age, stage; stop one or all.',
      'Spend by month and service: the starter’s ledgers, the cap, and monthly lines for music, voices, mail and hosting.',
      'A register of every key and account the project depends on, with where it lives, who rotates it and when it expires. Names and dates only: no secret ever enters the console.',
      'Sign-in providers, authorized domains and accounts by provider.',
    ]),
  },
};
export default costs;
