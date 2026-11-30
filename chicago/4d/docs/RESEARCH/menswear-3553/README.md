# Menswear: the men's suits, shirts and ties of every year (T-3553)

The owner, 2026-11-29, on a close look at the coat collars: *"everyone looks so the same, you
should for the men vary the tie patterns, the shirt color or pattern if you can and the same with
the jackets i know there is not a lot of variation and mens clothing would be not so different but
you should do what you can to make the mens clothing vary some with maybe even some cut
differences etc"*.

## What was there

- 1904: every gentleman of the Prairie Avenue houses wore the one frock coat of the reference
  body (`glessner_john_j_1904`) in one of four dark colours, a white shirt and one plain dark tie.
  The record's words said only "a black coat and trousers" (or navy, grey, brown).
- 1871 and 1835: the town's men already carry worded dress (a grey sack coat, a blue frock coat,
  a checked waistcoat), drawn as flat colours; every tie and neckcloth was one black.
- Working men (drivers, labourers): the record's words, flat.

## What the references show (each is a `data/sources/` record, viewed 2026-11-29)

The Met's Costume Institute, open-access photographs of dated garments (none of Chicago, none of
anyone drawn here):

| source | what it shows | drawn as |
|---|---|---|
| `met_ci_1901_navy_sack_suit` | a navy three-piece sack suit of one cloth | the sack coat to below the seat, a matching waistcoat |
| `met_ci_1894_glen_check_suit` | grey Glen check with a windowpane overcheck, a cutaway coat and trousers of the one cloth | check and windowpane suitings |
| `met_ci_1890_1900_tweed_check_suit` | brown tweed check country suit, belted jacket and breeches | brown check and herringbone cloths |
| `met_ci_1890_1895_black_frock_coat_suit` | black double-breasted frock coat to the knee, a black bow tie, a silk hat | the frock coat and the silk hat |
| `met_ci_1890s_plaid_silk_necktie` | a blue tartan silk four-in-hand | the plaid tie |
| `met_ci_1890s_black_silk_necktie` | a plain black silk tie | the plain tie |
| `met_ci_late_19c_striped_linen_shirt` | a cream shirt with fine dark stripes, a band for a separate collar | the striped shirt under a white collar and cuffs |
| `met_ci_1885_1890_windowpane_vest` | tan cotton waistcoat in a blue-grey windowpane | the fancy windowpane waistcoat |
| `met_ci_1895_striped_silk_vest` | tan silk waistcoat with a fine stripe | the striped waistcoat |
| `met_ci_1901_cream_cotton_vest` | cream cotton summer waistcoat | the summer cream waistcoat |
| `met_ci_1870_black_silk_vest` | black figured silk double-breasted waistcoat | the black silk waistcoat |

And the street photographs already in the sources, for what men wore together:
`loc_underwood_1903_state_street_noonday_stereograph` (State Street at noon, 1903: black derbies,
mostly sack coats, a frock coat with a pale tie), `loc_clinedinst_1904_taft_root_frock_coats`
(frock coats and silk hats of 1904), `met_ci_1875_top_hat`, `met_ci_1890_straw_boater`, and
`loc_leslies_1871_wells_street_briggs_house` (1871 street dress).

## What is drawn (renderers/web/js/human-menswear.js)

Every man is dealt, by his own id, at load, from the deck below; nothing is a new GLB and no new
texture or shader program is compiled.

- **1904 gentlemen** whose record names only a coat colour: a frock coat or (about 58 in 100) a
  sack coat, the frock's skirts cut at the hip (0.44 m below the waist seam); a suiting of twelve
  families (black, navy, charcoal, oxford, mid grey, brown, olive, fawn...), plain,
  pinstripe, chalk stripe, herringbone, check or windowpane; black silk lapel facings on a frock
  coat; his own waistcoat about half the time (dove grey, buff, black silk, tan windowpane,
  striped, cream in summer); striped, grey or matching trousers; a white, cream, pale blue, pale
  pink or striped shirt, white at the collar and cuffs; a tie of ten silk colours, plain, spotted,
  figured, plaid or checked; and, where the record names no hat, a black or brown derby, a silk
  hat, or a straw boater in summer.
- **Servants** (butler, footman): black coat, white shirt, plain black tie, as before.
- **1871 and 1835 townsmen** keep their recorded colours and words: the coat's shade moves a
  little, the cloth may take a woven figure, the tie or stock its own colour, and an 1835
  waistcoat is figured unless the words say otherwise.
- **Working men**: a hickory stripe, check or blue chambray shirt only where the words give the
  shirt no colour or pattern of its own; a neckerchief's colour and spots; sometimes a small
  figure on the waistcoat.
- A man whose dress was chosen from a portrait, or set by the visitor (You tab), is drawn as
  recorded.

Every choice for any named man is reconstructed (liberty `L-menswear-3553`); no garment of any
resident is claimed.

## Not done

- 1812 men: the garrison's dress is the regulars' issued uniform; the townsmen's dress files
  already name their cloth.
- Bow ties, ascots, wing collars and turned-down collars need new pieces; a tie's diagonal
  stripe needs a shader direction the cloth does not carry.
