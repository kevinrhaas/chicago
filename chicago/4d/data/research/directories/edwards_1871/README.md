# Reading the 1871 business directory

The 24 entries in `readings.tsv` were transcribed from seven classified pages of Edwards’ 1871 Chicago directory. The cohort spans West Lake, West Randolph, West Madison, North Clark and South Water. Every new entry has a business name and a numbered address legible on a classified page. Seven also have alphabetical listings recorded as corroboration, including damaged OCR. A second listing adds evidence to the same firm. It does not create a second business. Number lists record the numbers printed, without filling intervening lots. No new record has a spatial placement.

Open the original images at [p. 977](https://archive.org/details/edwardsannualdir141871chic/page/n972/mode/1up), [p. 978](https://archive.org/details/edwardsannualdir141871chic/page/n973/mode/1up), [p. 979](https://archive.org/details/edwardsannualdir141871chic/page/n974/mode/1up), [p. 980](https://archive.org/details/edwardsannualdir141871chic/page/n975/mode/1up), [p. 981](https://archive.org/details/edwardsannualdir141871chic/page/n976/mode/1up) [p. 982](https://archive.org/details/edwardsannualdir141871chic/page/n977/mode/1up) and [p. 1030](https://archive.org/details/edwardsannualdir141871chic/page/n1027/mode/1up). The image number is the Archive viewer index. The page number is printed on the page. For the classified rows the transcription takes precedence over the OCR, which is retained verbatim apart from leading/trailing whitespace. For example, Bradley & Banks occupy **46 and 48 W. Lake** on p. 977 despite the OCR reading “40and48”. The evidence for Binninger Jacob is discordant: classified line 260846 and printed p. 981 read 241 W. Randolph, while alphabetical OCR line 24958 reads 341. Both remain in the review queue. Streets carrying a West or North prefix are retained separately from unqualified streets.

Clarendon House was a hotel at 152 N. Clark. Its classified entry on printed p. 1030 names “J. R. Long & Co.” as proprietors; the alphabetical entries for the hotel and for James R. Long both identify him as its proprietor. These entries establish his work at the hotel. His home address is unresolved. [Alphabetical hotel entry, p. 200](https://archive.org/details/edwardsannualdir141871chic/page/n193/mode/1up) · [Alphabetical personal entry, p. 559](https://archive.org/details/edwardsannualdir141871chic/page/n552/mode/1up).

To reproduce the catalog and inspect every candidate that the citywide detector finds, run from chicago/4d:

```sh
curl -fL https://archive.org/download/edwardsannualdir141871chic/edwardsannualdir141871chic_djvu.txt -o /tmp/edwards-1871.txt
python3 -I tools/build_1871_business_catalog.py --ocr /tmp/edwards-1871.txt --audit-jsonl /tmp/edwards-candidates.jsonl --check
```

The generator checks the OCR byte digest against the original directory-fronts audit. It preserves all 732 existing IDs, addresses, trades, placements and listing references. Each new ID is anchored to the first line of its classified entry in that edition. The catalog's existing face IDs refer to the separate face geometry and assignment data in directory_fronts.json.

The optional JSONL is a working index for the entire alphabetical/classified OCR range. It includes the original physical line, approximate running page, section, candidate number and spelling, and disposition for the five streets. Counts describe physical lines, not unique firms. Different names at one number remain distinct. An address appearing only after a residence marker is rejected as evidence for a business. Unreviewed candidates, advertisement text, malformed or unresolved street names and addresses are not used for placement. Street aliases comprise the abbreviated and long directional forms recorded in the generator. Wrapped lines, unrecognized street spellings, OCR errors and unnumbered firms can escape this detector. The search index consequently provides neither a city census nor a complete enumeration of all businesses.

| Street | New firms | Accepted OCR lines | Awaiting review | Residence only |
| --- | ---: | ---: | ---: | ---: |
| West Lake | 7 | 8 | 646 | 778 |
| West Randolph | 6 | 6 | 508 | 544 |
| West Madison | 3 | 4 | 667 | 713 |
| North Clark | 6 | 10 | 686 | 582 |
| South Water | 2 | 4 | 758 | 42 |

The numbered-address detector found 37,308 alphabetical lines and 6,886 classified lines citywide. Adding mentions of the five streets without a recognized number yields 46,375 distinct review lines. Catalog coverage rises from 732 firms on eight streets to 756 on thirteen streets. All 74 calibrated faces and historical trade weights are unchanged.

The printed alphabetical entry names **Dewitt C. Foote**, cigars, at 57 Randolph; the classified entry independently prints the same name and address under wholesale cigars. This corrects the catalog display surname. Its historical ID and original alphabetical OCR (“Poole”) remain retrievable, and its placement is unchanged. [Alphabetical p. 325, right column](https://archive.org/details/edwardsannualdir141871chic/page/n318/mode/1up) · [Classified p. 996, left column](https://archive.org/details/edwardsannualdir141871chic/page/n993/mode/1up).

**Farmers Hotel / DuPage House.** The printed 1871 Hotels entry names John Kessel at **192 W. Randolph**. OCR line 272139 reads 102. The preceding directory lists Kessel at DuPage House, 190 and 192 W. Randolph. The shared proprietor, number and street support one catalog entry with a historical alternate name. The 1871 Farmers Hotel on State and the Farmers’ Hotel on West Lake have different addresses and proprietors. [1871, p. 1030, right column](https://archive.org/details/edwardsannualdir141871chic/page/n1027/mode/1up) · [1870–71, p. 239, right column, image 19 of the D section](https://collections.newberry.org/asset-management/2KXJ8Z8MDLXT1)

The 1873 street guide brackets 192 between Union and Halsted, nearer Halsted. The 1885 table independently places Union at 157 and Halsted at 199 and marks even numbers on the south side. Projecting these later tables back to 1871 supports an inferred south-side block face toward Halsted. Neither guide resolves the hotel's lot or entrance. [1873 Extra Edition, p. 100, “Randolph, West”, PDF image 93](https://storage.lib.uchicago.edu/pres/2015/pres2015-1059.pdf#page=93) · [1885 Lakeside guide, “Randolph W.”, left page, rightmost column, PDF image 13](https://collections.newberry.org/asset-management/2KXJ8Z8MD2ZH7)
