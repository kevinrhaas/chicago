# Woodlawn and Hyde Park address review

The 1892 *Lakeside annual directory of the city of Chicago* lists **42 of the 194 frontages** that lacked an accepted period number in the first survey. The [readings](woodlawn_address_checks.csv) supplement the original [northern survey](NORTH-LOTS.md), [southern survey](SOUTH-LOTS.md) and [six sites on Oglesby](NEIGHBORHOOD.md). Their original blank locators still record the result of the 1893 *Blue Book* street-list check.

| Area | Checked | Found in Lakeside | Still open |
| --- | ---: | ---: | ---: |
| North of the Midway | 66 | 19 | 47 |
| South of the Midway, excluding the first Oglesby survey | 125 | 22 | 103 |
| Oglesby 6405, 6407 and 6409 | 3 | 1 | 2 |
| First survey subtotal | 194 | 42 | 152 |
| Cottage Grove, east side | 12 | 2 | 10 |
| Ellis, west side north of the Midway | 2 | 2 | 0 |
| Ellis south of the Midway | 61 | 2 | 59 |
| Woodlawn Avenue south of the Midway | 42 | 5 | 37 |
| Total | 311 | 53 | 258 |

The [Ellis and Cottage Grove](HYDE-LOTS.md) and [Woodlawn Avenue](WOODLAWN-LOTS.md) surveys added 142 frontages. After 25 new Blue Book matches, the directory confirmed eleven more. The 1892 line for 6410 Woodlawn breaks before “av.”, which continues on the next line of the same column on leaf 659. Several apparent matches at 5801 Cottage Grove actually read 801. The numbers from these lines stay out of the 1893 labels.

A listing supports the existence of an address before the fair. It cannot establish the occupants, business use or even the survival of the building on July 1, 1893. The shapes and materials still come from the later 1895 Sanborn survey. Omitted addresses might have been occupied. The six buildings with multiple numbers retain their common envelopes and no single door label.

## Repeat the readings

Use the Newberry Library's [1892 directory](https://collections.newberry.org/asset-management/2KXJ8ZSLUHGRD) as a single PDF. [Source record](../../../../data/sources/lakeside_1892_woodlawn.json) gives the checksum. Count from the first PDF page as leaf 1, including covers. Each leaf usually shows two printed pages. The CSV gives the Sanborn sheet and the position of the OCR word at or near the printed street number in PDF points from the upper left. Each confirmed number has one locator even if several entries give that address. A blank leaf records no accepted match.

With PyMuPDF installed, run this optional search from the project root.

```sh
python3 tools/woodlawn_addresses_1893.py /path/to/1892.pdf > /tmp/leads.csv
```

The script searches the alphabetical listings on leaves 48–844. It joins broken words and tests common OCR substitutions to find possible matches. Running it on the cited PDF with PyMuPDF 2.2 produced 262 candidates, including all 53 accepted positions. Examine the scan at each candidate. Read across line breaks within the same column. Confirm both the entire number and the avenue. In particular, distinguish Sheridan Avenue from Sherman and South Halsted. Use the contemporary names Sheridan and Oglesby south of the Midway where the atlas also gives Kimbark and Monroe. The build reads the reviewed CSV and needs neither PyMuPDF nor the PDF.

## Checks against other evidence

- **6407 Oglesby** occurs on leaf 521. Only the middle door of the three attached fronts gets this evidence.
- **6230 Madison** appears as the Madison Avenue Hotel on leaf 648. The later sheet shows flats. Retain the address and leave any hotel sign, change of use or replacement date unresolved.
- The [1893 Chicago Blue Book](https://archive.org/download/chicagobluebooko1893chic/chicagobluebooko1893chic_djvu.txt) gives 5756 Monroe and 5732 Washington at alphabetical OCR lines 118625 and 97242. Both disagree with its street list. Independent readings of 5756 Monroe on *Lakeside* leaves 338 and 642 support the number. Keep 5732 Washington unconfirmed.
- A search for four digits followed by the avenue name on the same OCR line of the [1892 Blue Book](https://archive.org/download/chicagobluebooko1892chic/chicagobluebooko1892chic_djvu.txt) also finds 6231 Sheridan, 5831 Madison and 6431 Sheridan at lines 106881, 108419 and 127216. Count lines from 1, including blanks. These repeat *Lakeside* numbers. The same search of the [February 1892 telephone directory](https://archive.org/details/chicagotelephone1892chic) supplied no further confirmation. OCR errors and incomplete coverage limit both searches.
