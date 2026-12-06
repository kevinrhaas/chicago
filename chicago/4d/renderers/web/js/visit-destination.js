// Only catalogued public destinations can enter shared visitor analytics.
// Keep the public IDs in sync with the visits rule in docs/SIGN-IN.md.
export const PUBLIC_PLACES = Object.freeze(['aon-lobby', 'wine-store']);
export function destinationOf(row) {
  if (row.surface === 'places' && PUBLIC_PLACES.includes(row.destination) && !row.year)
    return { surface: 'places', destination: row.destination };
  if ((!row.surface || row.surface === 'years') && /^[0-9]{4}$/.test(row.year || '') &&
      (!row.destination || row.destination === String(row.year)))
    return { surface: 'years', destination: String(row.year) };
  return { surface: 'unknown', destination: '' };
}
