# Who lived in the Calumet Avenue background houses in 1904 (T-3842)

T-3842 refines the district draft's Calumet Avenue background houses in place — T-3008's
west frontage from 18th to 20th Street and T-3018's from 20th to 22nd — "from their sheets
and the directories". This is the directories half for those nineteen houses: the name on
each draft's card. The buildings standing there are still the draft's; their sheet-read
architecture and the end-street lots are the ticket's other pieces.

## What was read

`read_blue_books_calumet.py` reads the Chicago Blue Book's 1903, 1904 and 1905 editions
from each Internet Archive item's OCR text, the same two ways T-3266 read Prairie Avenue
(`docs/RESEARCH/prairie-former-residents-3266/`): the street-and-number list on the
CALUMET AVENUE pages, and every line of the alphabetical list that gives an even Calumet
Avenue number from 1800 to 2140. `blue_book_calumet_readings.tsv` is every candidate.

## The rule

`calumet_households.py` keeps a household at a number on T-3266's witness rule: its
surname is in the 1904 alphabetical list at that number, and either the 1904 street list
prints it there too or the alphabetical list does in the 1903 or 1905 edition. A kept
household is attested (owner ruling 2026-10-30). It writes each house's `household` row
into `data/components/prairie_1904/draft_prairie_1904.json`, and `--check` refuses rules
that disagree with it; `tools/draft_prairie_1904.py` puts the name on the card and cites
the Blue Book on the record's function attribute.

## What it found

Seventeen of the nineteen houses are seated, every one of them by both 1904 lists except
Alexander H. Seelye at 1830 (the 1904 and 1905 alphabetical lists). Two stay unnamed:

- **1840**: the street list prints "Mr. & Mrs. William Randall" in 1903 and 1904 (and
  "Mr. & Mrs. W. R. Crawford" in 1905), but no edition's alphabetical list puts a Randall
  at 1840 Calumet, so one reading stands alone.
- **1928**: no edition lists anyone there. That is silence, not vacancy: the Blue Book is a
  society register.

Refused at a seated house: "Henoch Louis M" at 2124, in the 1904 alphabetical list only
(the 1903 edition has John A. Davidson there, who is at 2128 by 1904).

Worth knowing for the building work to come: 2016 is Thomas E. Donnelley's (the Lakeside
Press), 1910 Arthur J. Caton's, 2032 Otto Young's, and 2106 and 2114 are the two Drake
houses — John B. Drake Jr.'s, and his widowed mother's with Miss Helen V. Drake.
