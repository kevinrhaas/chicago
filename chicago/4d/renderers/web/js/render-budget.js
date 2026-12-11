/** T-2981 — a measured envelope for Full's active Ghost research views.
 * Draws: retained CI maximum8469 ×1.05, rounded up to100 =>8900.
 * PR1910 independently qualified the stricter3750000 allowance from this same
 * reading plus5034 reserve. Concurrent T-3535 retains the defended18059 margin:
 * T-3535 triangles: published desktop X-RAY 3737315 + the existing defended
 * 18059 margin, rounded up to5000 =>3760000 (was3675000 from T-2981).
 * Receipt: docs/RESEARCH/balanced-shadow-budget-3535/README.md.
 * Retain that already-adopted3760000 allowance during integration. Both pricing
 * receipts remain valid; this is not a new frame-time guarantee. The allowance
 * changes no geometry or submitted work.
 * T-3556 (2026-11-15), a conscious re-budget: the 1835 townspeople now come out of their
 * doors about the visitor, and the desktop smoke's Full X-RAY stand read 3764962 with two of
 * them out at their far rung (Peck's and Mahoney's bodies, 13836 + 13811 = 27647 triangles,
 * exactly the rise over 3737315). That reading + the same defended 18059 margin, rounded up
 * to 5000 => 3785000. People are core on every device (owner, 2026-11-10), so the
 * allowance moves rather than the town. Receipt: PR #2088.
 * T-3655 (2026-11-18), a conscious re-budget: the gate's own stand (desktop smoke part 13,
 * after the people card's ride to Hogan's) read 3842482 on dev aadceb658 — identically on
 * PRs #2111 and #2192 — and 3847921 on PR #2150's head; desktop 13 was last green on
 * 0f819ff86. The rise over 3764962 arrived with the range's people work (1835 clothes,
 * riders and tack, the visitor's own ridden person), owner-asked and core on every device.
 * Highest reading 3847921 + the same defended 18059 margin, rounded up to 5000 => 3870000.
 * Draws unchanged (8188 read <= 8900). Receipt: docs/measurements/T-3655-xray-budget.json.
 * Normal/Tint, Balanced and Light retain their own existing ceilings; a higher
 * inspection allowance is never reduced. confidence.ghosting supplies the
 * active-view/visible-ghost condition, including hidden-grade restoration.
 */
export function renderBudget(base, detail, ghosting) {
  if (detail !== 'full' || ghosting !== true) return base;
  return { ...base,
    drawCalls: Math.max(base.drawCalls, 8900),
    triangles: Math.max(base.triangles, 3870000),
  };
}

/** T-3971 (owner decision 2026-12-03, "Raise Full/Balanced, keep Light"): a year whose
 * town is denser than the 1835 stands every ceiling was priced at gets its own Full and
 * Balanced ceilings. The visitor's Full/Balanced/Light choice is one setting shared by
 * every year and means the same work everywhere; only the number the tests hold a year
 * to moves. Light is never raised here: it is the floor phones and weak computers run,
 * and a year over it is brought under by simplifying distant detail.
 * 1871 readings, T-3968 business-inspect evidence across nine heads (2026-12-02/03,
 * desktop 1280x800 and mobile 390x780; draws at most 1,301 of 7,800):
 *   full      4,996,189 (desktop, generic storefront) + 18,059 = 5,014,248 -> 5,015,000
 *   balanced  4,242,454 (desktop, generic storefront) + 16,806 = 4,259,260 -> 4,260,000
 * The margins are the standing ones each tier was priced with (main.js DETAIL_DECLARED). */
export const YEAR_DETAIL_CEILINGS = Object.freeze({
  // T-3971, raised again under T-4010 (Kevin, 2026-12-11): the Northwestern Publishing sign stand.
  1871: Object.freeze({ full: 5615000, balanced: 4590000 }),
});

/** The detail table for one year: the shared table, with that year's own Full and Balanced
 * ceilings where it has them. Only raises; never touches Light, draw calls or any other
 * field; returns the table itself for a year with none. */
export function yearDetailLevels(levels, year) {
  const own = YEAR_DETAIL_CEILINGS[String(year)];
  if (!own) return levels;
  const out = { ...levels };
  for (const level of ['full', 'balanced']) {
    const rung = levels[level];
    if (!rung || !(own[level] > rung.triangles)) continue;
    out[level] = { ...rung, triangles: own[level], declared: own[level],
      measured: `T-3971: ${year}'s own ceiling, priced from its own stands (render-budget.js).` };
  }
  return out;
}
