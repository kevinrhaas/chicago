# A telephone in the Terminal waiting room

T-4716 · A63 · July 1, 1893 · `fair_railway_terminal`

From Administration approach the [PUBLIC and COMFORT doors](TERMINAL-ROOM.md) in the left wing of Terminal Station. Walk through COMFORT. Straight ahead, between the wicker chairs, the small black earpiece hangs to the left of the speaking cup. Two green leads turn across the ledge. A pencil and blank pad lie to the right. The chairs on either side leave space for a visitor to stand facing the telephone.

## Access to the exchange

[Flinn, *Official Guide*, printed p. 163](https://archive.org/details/officialguidetow00flin/page/n168/mode/1up) describes the Bureau of Public Comfort’s provisions for visitors who wanted to use telephones, stenographers and typewriters. [Handy, *Official Directory*, p. 183](https://archive.org/details/officialdirector00worl/page/n286/mode/1up) lists a telephone office among the bureau’s services. [Page 204](https://archive.org/details/officialdirector00worl/page/n315/mode/1up) names the New York, Boston and Philadelphia lines connected to the fair exchange.

[Higinbotham, *Report of the President*, p. 97](https://archive.org/details/reportofpresiden00worluoft/page/97/mode/1up) puts the bureau headquarters at the Terminal. This makes the reception suite a plausible place to show the service. [Official Views, plate 36](https://www.gutenberg.org/files/22847/22847-h/images/036.jpg) locates the entrance signs. [Plate 32](https://www.gutenberg.org/files/22847/22847-h/images/032.jpg) shows the separate Bell exhibit in Electricity, with a columned pavilion behind the machinery. Neither view identifies the equipment used by waiting visitors.

## Instrument comparison

The [Telephone Archive’s two photographs of the Bell No. 1, dated 1892](https://www.telephonearchive.com/phones/bell-no-1-1892) show the broad round foot, the turned stem with a swollen lower section, the square black upper housing and a projecting dark cup in a metal disc. The left hook supports a small, separate receiver. The longer view shows the pair of leads continuing away to the left. These are collection photographs of a period design. They establish a comparison for the form only.

The foot spans about 38% of the visible height in that view. The model has a 14 cm foot and a 35.2 cm stand. A 1.135 m ledge puts the cup 1.416 m above the floor. The specific instrument, materials, dimensions, position between the chairs, writing tools and passage of the leads through the desk are estimates. An equipment inventory or an interior view could settle these points. There is no evidence here for an enclosed booth, an assigned operator, a charge or a working connection in this particular bay on July 1. Calls and payments are not simulated.

## Verification

For the approach view, stand at E 4609.67, N −12139.61 with an eye height of 1.68 m above the boards. Look toward E 4608.51, N −12140.32 at the cup. Run `node tools/test_comfort_phone_1893.mjs` for both detail settings. It checks the sightline from outside COMFORT, the receiver, stand, cup, writing surface, a walk from the forecourt and the ledge collision. `node tools/test_terminal_room_1893.mjs` checks the through route, register, piano and six waiting chairs.
