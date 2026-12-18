// SPDX-License-Identifier: GPL-3.0-or-later
// T-4359. Parse both published and source tables. Returning one large object
// would put another long deserialization task on the page.
self.onmessage = ({ data }) => {
  try {
    const { persons, ...header } = JSON.parse(new TextDecoder().decode(data));
    const entries = Object.entries(persons);
    for (let i = 0; i < entries.length; i += 32) self.postMessage({ rows: entries.slice(i, i + 32) });
    self.postMessage({ header });
  } catch {
    self.postMessage({ error: true });
  }
};
