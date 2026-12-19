# T-4195: notable houses of the 1871 scene

`build.py` writes the two structure records (`python3 build.py`, `--only <id>`, `--probe`) and
merges three massings into `data/landmarks/research.json` in place. `shots.mjs` takes the
before and after pictures (a copy of `tools/landmark_detail_shots_1871.mjs` with this ticket's
stands). Liberty: `L-1871-houses-4195`.

## Built

| id | what | grade | built from |
|---|---|---|---|
| `clarke_house_1871` | The Clarke house, Michigan Avenue near Sixteenth Street | form attested, place inferred | HABS IL-135 measured drawings (sheets 0-3) and data pages; HABS photograph 1, the house at its first site |
| `bellinger_cottage_1871` | Policeman Bellinger's cottage, Lincoln Place (fire survivor) | form reconstructed, place inferred | Andreas vol. 2 p. 759; Colbert and Chamberlin p. 349; Edwards 1871; greatchicagofire.org (address, date) |
| `mccagg_house_1871` (research massing) | E. B. McCagg's house in its grounds, North Clark Street (burned) | place inferred, form reconstructed | Colbert and Chamberlin p. 349; Andreas p. 752 engraving of the ruins; Edwards ('r. 299 N. Clark') |
| `mccagg_conservatory_1871` (research massing) | McCagg's west conservatory by LaSalle Street (survived) | place inferred, form reconstructed | the same |
| `wb_ogden_house_1871` (research massing) | William B. Ogden's house and grounds, Erie/Ontario/Rush/Cass block (burned) | place inferred, form reconstructed | Andreas vol. 2 pp. 743-744 (Arnold's narrative: 'the Ogden Block, with only one house'); Van Osdel's life ('the residence on Ontario Street'); HABS IL-135 data pages |

## Noted only

- **Cyrus H. McCormick's house.** Andreas engraves its ruins (vol. 2, p. 747) but no source read
  gives its street: Edwards has 'McCormick C. H. ... r. N. Y.'; Colbert, Andreas's text, Casson
  (1909) and the Near North survey were read without finding it. Recorded in
  `data/exclusions.json` (`mccormick_house_1871`, scene 1871). Leander McCormick, 'r. 78 Rush', is
  a different house.

## McCormick's residence: searched again (round 4, 2026-12-19)

Not built; the exclusion stands. What was settled and what was searched:

- **Which McCormick.** Cyrus H. Andreas's caption is "RUINS, C. H. McCORMICK'S RESIDENCE" (vol. 2, p. 747,
  in the North Division narrative; the index has "McCormick's residence, ruins . 747"). Edwards 1871 has
  "McCormick C. H. (C. H. McCormick & Co.), r. N. Y."; Leander J. and R. H. McCormick are both "r. 78 Rush".
- **The North Side.** Colbert and Chamberlin (1871): "Mr. McCormick, the millionaire of the reaper trade, and
  other north-side nabobs" among the fugitives on the prairie; and "each of the McCormicks owned many stores
  and houses". So the ruin was on the North Side, but it may have been a house Cyrus owned rather than one he
  lived in (he gave New York as his residence in 1871).
- **Searched, no street found:** Andreas's whole fire chapter (no other mention); Sheahan and Upton (1871);
  Colbert and Chamberlin's list of losses (McCormick's blocks at Lake Street and Michigan Avenue and at Randolph
  and Dearborn, the reaper works near the Rush Street bridge, no house); the Internet Archive's full-text search
  for "McCormick's residence" and "residence of C. H. / Cyrus H. McCormick"; the Wisconsin Historical Society's
  McCormick pages (only the house at 675 Rush Street, built 1874-79); the Edwards census report (covers only A to
  F). A life of Nettie Fowler McCormick (1962) and other lending-library books on the Internet Archive are
  restricted and were not read.
- **What would build it.** A period notice, deed or directory line giving the street; then it is built from the
  p. 747 engraving the way the McCagg house was, burnt with the North Division.

## The places, and where sources disagree

- **Clarke.** HABS: 'originally located on Michigan Avenue, near Sixteenth Street'; the data pages
  put the lot in block 2 (State Street to the lake, Sixteenth to Eighteenth) and say the house kept
  its orientation when moved in 1872, front to the west. It is set on the avenue's east building
  line about 45 m south of Sixteenth, replacing two generated rows. Outside the burnt district.
  HABS drew the house after the move, without its porticoes; both are put back (front from the
  photograph, rear from sheet 1's note).
- **Bellinger.** Edwards: '17 Lincoln pl.'; Andreas: 'about midway between Sophia Street and
  Webster Avenue'. The surviving house is 2121 North Hudson Street (east side, about a fifth of
  the way from Dickens to Webster). The modern lot is followed; Andreas's 'about midway' would
  put it about 55 m north. Andreas's 'vacant spaces contiguous' is drawn by clearing the
  generated rows either side. Spared in `data/fire/1871.json` (`survivors`, `spared`), so it
  stands in the after-fire roam.
- **McCagg.** Colbert: the conservatory 'directly west of Mr. Ogden's house, and close upon
  Lasalle Street'; the mansion 'in the center of the spacious grounds'; the other greenhouse 'to
  the leeward' burned. The grounds are drawn from the line of Whiting Street to Oak Street between
  Clark and LaSalle, opposite M. D. Ogden's block. Edwards's '299 N. Clark' read on the plan's
  reconstructed North Clark numbering lands about 240 m further south; that numbering has no
  anchor on North Clark and Colbert's description is followed. The conservatory is its own
  massing so that it can be spared while the house burns.
- **W. B. Ogden.** No source read prints the block's four streets. Andreas has the house on Ontario
  Street (Van Osdel, 1837) and its block 'with only one house' beside Arnold's (Erie, Huron, Pine,
  Rush). The Erie/Ontario/Rush/Cass block answers both and is used, inferred. Edwards lists E. H.
  Sheldon of Ogden, Sheldon & Co. at 321 Ontario, which the reconstructed Ontario numbering puts
  on this block; nothing read says he lived in Ogden's house, and it is not used as evidence.

## Pictures

No rights-cleared picture of the Bellinger cottage was found (the greatchicagofire.org photograph
is (c) CHS/NU, 2011, text-only here). No picture of W. B. Ogden's house was found. Before and
after shots: `/mnt/project-files/1871-missing-places-build/T-4195/`.
