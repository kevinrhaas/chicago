# Inside the Midway games lanes

T-4665 · B19–B21 · July 1, 1933 · `midway_games`

## What a visitor can see

The [southward Midway photograph](https://chicagology.com/wp-content/themes/revolution-20/century/midwaysouth.jpg) shows alternating strips of canvas over a shaded counter. Look at the lower left, pixels 0–150 by 314–480 on the 902 × 596 photograph. The edge dips between the stripes and a smaller canopy behind it has a scalloped edge. These details informed the new valances at full detail. The lighter setting keeps a straight hem. The photograph is undated. It provides a comparison for nearby stalls, but does not show a readable games address or an identifiable prize. See [the earlier stall study](STALLS.md) for the identification of the neighboring food counters.

The previous 48 cm recess ended at the backs of the game boards. There was nowhere for a seller to stand. The new recess extends 1.68 m into the building. Between the rear stock shelf and the hanging display shelf there is a 94.5 cm working aisle. A seller could reach either shelf from its center. A visitor can approach each board, move to a change tray at the right and leave along either lane. A package 29 cm wide and 20 cm deep fits the clear sill at the left. These dimensions, hardware, cartons and plain coin illustrate the service sequence. Nothing establishes the fee, how a win was scored or what a visitor could take home. The [playable reconstruction](#playing-at-a-counter) charges no fee.

## Which games belonged here?

The [Official Guide, Holders of Concessions](https://archive.org/details/officialguideboo00centu/page/n195/mode/1up) names operators. Printed page numbers are in the first column.

| Page | Operator | Listed games |
| --- | --- | --- |
| 184 | Jack Benjamin | Indian Arrow, Aeroplane Ball, American Tally Ball |
| 185 | Century Pastimes and Games, Inc. | Shufflette |
| 185 | C. R. Fisher | Japanese Tally Ball, American Baseball Dart, Aeroplane Ball |
| 186 | Edward A. Hock | Walking Charley Ball Throwing, Kentucky Derby, Fish Pond, Hoop-la, Rollaball Alley, Skill Toss, Target Skillo |
| 186 | Klauber Novelty Company | Bridge Keno |
| 188 | John A. Sbarbaro | Hollywood Dart |
| 188 | Showmen’s League of America | Air Gun Novelty |

Even a game name may have more than one operator. Both Benjamin and Fisher list Aeroplane Ball. Fisher's entry puts the restaurant on the Midway without independently locating each attraction. A concession listing does not establish which games were running on July 1 or which stalls they used. The model retains three examples from Hock’s list in rotation. Neither the list nor the photograph specifies the equipment dimensions. Pegs, floats and slope remain estimates.

## What remains to trace

[Sanborn, April 1933, sheet 3](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3) labels the two 11-foot games buildings and draws a dashed booth row between them. On the 6342 × 7605 scan the north building steps back beside the Scenic Railway near x 3624–3656, y 6510–6549. The middle row rounds off by the bus station near x 3737–3779, y 6629–6648. Both remain rectangular in this pass. Revise the walking boundaries and roof outlines together when tracing these corners. Check the turn from the station toward the toilets and the north end against the Scenic Railway.

Run `node tools/test_midway_counters_1933.mjs` for both detail levels. It checks the 24 display shelves, their supports and stock, the play surfaces, the clear handoff spaces and the change trays. The walker approaches each bay, steps across to the tray, retreats and traverses both lanes. No street furniture or game equipment projects into the lane beyond the original sill and shade.

## Playing at a counter

T-4667 · In the 1933 walk, use Go to for the Midway games. Face a counter from the lane and select **Play** followed by the game name. The same offer appears under Nearby and on the matching operator’s menu. Use the slider or arrow keys to align the blue bead with the gold target. The action button or Space takes one shot. **Play again** sets up another target. **Leave** or Escape restores the original walking position.

- At Hoop-la, the ring must clear the selected peg and settle around it.
- At Rollaball, the ball must drop into the selected pocket. A ball that misses can roll back.
- At Fish Pond, lower the hook over the selected float.

The guide identifies these games and the plan locates the buildings. Neither assigns tenants to individual bays, gives the mechanics of a round or describes the prize. The reconstruction uses the existing equipment in each bay. It adds an attendant in the aisle behind the counter with a gap in the display for a clear view. The operator greets the player, reports the outcome and presents a wrapped box on a win. The text, scoring, target sequence, gestures and appearance of the prize are illustrative. The counter charges nothing. The prize stays on the sill until replay or departure.

The 8:45 a.m. to midnight shift follows the existing vendor call and fair closing convention. There is no verified roster for this particular job on July 1. The [1893 evidence](../1893/BOOTH-GAMES.md) does not establish an equivalent counter.

Run `node tools/test_game_operators_1933.mjs` for operator clearance, hours and cues. Run `node tools/test_midway_games_1933.mjs` for approach direction, targeting, misses, repeat play and cleanup.
