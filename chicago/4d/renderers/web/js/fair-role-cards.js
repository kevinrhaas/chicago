// SPDX-License-Identifier: GPL-3.0-or-later
import { fairCard as dayCard } from './fair-cards-1893.js';
import { roles, words, roleNote } from './fair-roles.js';

// Match the crowd's own anonymous keys only. A borrowed outfit never supplies an identity.
export function createFairRoleCards(scene, people = []) {
  const byRole = new Map(roles[scene]?.map(r => [r.key, r]));
  const byPerson = new Map(people.map(p => [p.person, byRole.get(p.role)]));
  return {
    fairCard(personId, options) {
      if (scene === '1893') {
        const timed = dayCard(personId, options);
        if (timed) return timed;
      }
      const key = /^extra:[mf]c?:(.+)$/.exec(personId)?.[1];
      if (!key?.startsWith('fair' + scene + '-')) return null;
      const row = byPerson.get(key);
      if (!row) return null;
      return {
        title: row.title,
        description: row.question + ' ' + row.answer,
        basis: row.cite,
        fallbackBasis: roleNote,
        wardrobeBasis: words('The clothing is an interpretation of period dress.', 'La ropa es una interpretación de la moda de la época.'),
        scene: scene === '1933' ? 'A Century of Progress, 1933' : 'World’s Columbian Exposition, 1893',
      };
    },
  };
}
