# Woodlawn and Hyde Park rear lots

Start at **Woodlawn alley** and walk south from 64th. On the east, look for the paired stables behind Oglesby and then a brick stable among the frame buildings. Compare the opposite row of smaller buildings behind Sheridan. The open spaces reflect selected readings and omissions. They do not establish vacancy.

The [rear survey](rear_lots.csv) records 93 detached buildings from the [1895 Sanborn volume](https://www.loc.gov/resource/g4104cm.g01790189516/). An X across the footprint supports a stable. Yellow and pink distinguish frame and masonry. Smaller unmarked buildings use the generic outbuilding model. A half-storey is rendered as a loft. The door arrangement, roof pitch, materials of trim and location of entrances are estimates. No address or occupant transfers from a dwelling to its rear building. Neither the atlas nor a [directory match](WOODLAWN-ADDRESSES.md) at the front of the lot establishes the survival of a particular rear building on July 1, 1893.

## Repeating the readings

Reduce each north-up sheet to 710 pixels wide by about 1,071 high. Read x from the left and y from the top. The rectangular extents are approximate. The side of the avenue refers to the lot, with the model facing away from the street. The [grid fit](../../../../tools/woodlawn_yards_1893.py) uses the avenue axis to measure lateral offset to the rectangle center. Width follows the avenue. Allow 0.16 m for model separation on each dimension.

| Sheet | Avenue centers in pixels | Cross street and row |
| --- | --- | --- |
| 8 | Kimbark 35, Monroe 363, Madison 694 | 57th at 35, 59th at 1046 |
| 9 | Madison 82, Washington 361 | 57th at 24, 53 m north of 59th at 933 |
| 30 | Sheridan 356, Oglesby 684 | 62nd at 537 |
| 31 | Oglesby 30, Madison 374 | 62nd at 534 |
| 44 | Sheridan 40, Oglesby 363 | 64th at 531 |
| 58 | Sheridan 66, Oglesby 395 | 66th at 542 |

Use the respective [north](NORTH-LOTS.md) and [south](SOUTH-LOTS.md) scale bars and the adjusted frontage scale on sheet 9. Sheet 44 uses the same 64th Street control throughout. Switching to the 63rd Street knot partway through the block put a stable across its neighbor.

Three service lanes follow the gaps on sheets 30 and 44 between Sheridan and Oglesby. Their 4.4 m clear width, surface and alignment midway between the 1893 street axes are reconstructed. Stop at 62nd and leave the route through the hotel and coal parcels unresolved. The [lot checks](../../../../tools/test_woodlawn_lots_1893.py) test wall separation, the rendered pavement at the doors, and clearance along each of the three lanes.
