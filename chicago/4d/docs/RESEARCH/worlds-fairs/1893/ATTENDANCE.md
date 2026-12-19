# How many were at the fair: the day, the hour, the Guard (T-4415)

Kevin, 2026-12-18: "Almost nobody is there. About 275 people are spread over the whole fairground.
My shots at the Grand Basin and the Midway show no one. The fair drew more than 100,000 visits a
day, and 330,542 on July 4." The fair's crowd is now sized from the fair's own counts for the day
the visitor picks (`fair-attendance-1893.js`) and dealt onto its paving (`fair-throng-1893.js`).

## What the sources print

Higinbotham, *Report of the President to the Board of Directors of the World's Columbian
Exposition* (1898), [archive.org](https://archive.org/details/reportofpresiden00worluoft):

- **Gate receipts by month**, the auditor's report (Appendix C,
  [printed p. 341](https://archive.org/details/reportofpresiden00worluoft/page/341/mode/1up)):
  May $583,031.25; June $1,256,180.00; July $1,325,376.75; August $1,694,518.00; September
  $2,263,038.25; October $3,213,921.50. A paid admission was 50 cents (25 for a child), so the
  receipts over 50 cents count a little short of the season's **21,477,212 paid admissions**; one
  factor (1.039) scales every month to that total.
- **Free admissions**: 4,355,932 actual
  ([printed p. 388](https://archive.org/details/reportofpresiden00worluoft/page/388/mode/1up)),
  about one for every five paid. They are added to each day in that share.
- **Named days** (paid): 1 July 106,032 and 3 July 105,977
  ([p. 226](https://archive.org/details/reportofpresiden00worluoft/page/226/mode/1up)); the Fourth of
  July 283,273 ([p. 384](https://archive.org/details/reportofpresiden00worluoft/page/384/mode/1up);
  p. 226 prints 383,273); the first open Sunday, 28 May, 77,212
  ([p. 240](https://archive.org/details/reportofpresiden00worluoft/page/240/mode/1up)); Monday 31
  July 71,138 and the Monday after, 90,354 (p. 244); Chicago Day, 9 October, 716,881, and 309,294,
  309,277, 275,217, 215,343 and 200,891 on the five days after
  ([p. 269](https://archive.org/details/reportofpresiden00worluoft/page/269/mode/1up)).
  Sundays: about 48,000 in July, as low as 18,000 in August, over 40,000 in September, 82,000 to
  150,000 on the last four of October (pp. 240-243). The averages of May (37,510 a day) and June
  (89,170) are on p. 218.
- **Closed**: the Sundays before 28 May, and Sunday 23 July, when the gates were shut.
- **Hours**: gates at 8; from 21 June the grounds stayed open to 11 at night (p. 384); the
  2 o'clock return was about 85 per cent of the day's admissions (p. 387).
- **The Columbian Guard**: a line of about 1,700 men in twenty companies by district, at most
  2,064 ([pp. 264-265](https://archive.org/details/reportofpresiden00worluoft/page/264/mode/1up)).
  The Official Directory gives their light blue (p. 196); the
  [Dream City plate](https://columbus.iit.edu/dreamcity/00024044.html) shows five of them in the
  braided tunic, kepi and white gloves.
- **Rolling chairs** (drawn round the Court of Honor, rolling-chairs-1893.js): the Columbian Roller
  Chair Company had 2,200 chairs and up to 1,400 attendants, mostly college students, "a light-blue
  uniform and cap"; 794,100 people hired them; 22 stations joined by telephone
  ([pp. 312-313](https://archive.org/details/reportofpresiden00worluoft/page/312/mode/1up)); "wicker
  rolling chairs, each pushed by an uniformed attendant" (p. 93). Flinn's Official Guide
  ([p. 21](https://archive.org/details/officialguidetow00flin)): stations "inside all the main gates;
  at the entrances of the great buildings and at various points throughout the grounds", 75 cents
  an hour with a guide to push and 40 cents without, $6.00 and $3.50 a day, the chairs "easily
  pushed and may be handled by a companion" (so the visitor may push one). **Disagreement:** a
  Chicago Record piece of May 1893, reprinted by
  [worldsfairchicago1893.com](https://worldsfairchicago1893.com/2018/09/04/rolling-chair-romances/),
  gives each pusher "a braided uniform and cap" and calls one "one of the boys in gray", and puts
  the chairs at 2,500. The Report, written after the season from the company's own return, is kept:
  light blue, 2,200. The chair's own form is not described in either; a photograph (Chicago History
  Museum ICHi-061768, "Wheelchair stand") was not reachable to read, so the form is reconstructed
  (L-1893-rolling-chairs).

Bancroft, *The Book of the Fair*, ch. 27
([columbus.iit.edu](https://columbus.iit.edu/bookfair/ch27.html)): opening day 137,557; the
Infanta's day, 8 June, 169,000; "330,000 visitors" on the Fourth. 283,273 paid with the free
admissions added in the season's share is about 341,000 on the grounds, which fits Bancroft and the
330,542 often quoted; 383,273 paid would not.

## What is ours (L-1893-fair-crowd)

- Every day not named is its month's remainder shared out by weekday (the report: Monday "a fair
  index", rising to Thursday, Friday lower, the Saturday half holiday higher). The season sums to
  the printed total within 0.001; each month to its receipts within 1%.
- The share of the day's visitors on the grounds at each hour (none before 7.30 or after 11, most
  between 1 and 3), and the share of those out of doors (two in five by day, more in the evening).
- On 8 July at 11 that is about 99,800 paid, 120,000 visitors, some 24,000 out of doors at once.
- Where they stand: on the fair's own paving, more at the Court of Honor and Grand Basin, the
  Midway, the Terminal plaza and the Wooded Island, fewer on the north lawns' walks and the stock
  grounds. Each walks a straight stretch of paving to and fro, or stands; a third come in a party
  of two, some with a child.
- What a device draws: everyone near the visitor, then fewer with distance, so the crowd keeps to
  each detail's limit (about 1,560 on Full, 1,010 Balanced, 560 Light) with no one dropped near.
- 170 Guards out of doors (a tenth of the line), two in five at posts, the rest on rounds.
- Dress: men in the sack suits and hats of the 1890s already dealt (`human-menswear.js`); women
  dealt a skirt and jacket or shirtwaist, a straw sailor, toque or small hat in place of the 1904
  plumed picture hat (`human-wear-1893.js`, L-1893-fair-dress). The bodies are still 1904's: no
  leg-of-mutton sleeves.
