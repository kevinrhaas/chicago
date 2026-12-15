# The 57 remaining approach lines in Jackson Park and the Midway

The [waterfront survey](WATERFRONT-WALKS.md) at commit `6b51c2c1a9` recorded 410 passes and 57 shorter approaches. In each of those 57 cases one endpoint was on, inside or too close to a wall. Standing there displaced the walker. Each corrected line now ends or starts on the public side of the same building.

## Where the visitor stands

The map line represents the path of the visitor’s body. Paving has its own width and continues beyond the centerline to the steps or wall. The reconstructed standing position is generally 55 cm from the nearest wall, giving the 34 cm walking radius another 21 cm of space. At the lighthouse, paving ends at the rectangular site outline outside the tower itself. Follow the path to a paved spot 98 cm from the modeled wall there.

The largest adjustment was 1.15 m. The previous retry sometimes passed despite an endpoint inside a building because it left space at the ends and accepted arrival within 19 cm. The current test uses the same 19 cm arrival radius on the complete line. It also places the walker at each exact endpoint before departing and checks for displacement. No wall, rail, stair or water boundary was moved to make a walk pass.

Thirteen approaches reach the specified top tread or landing. The rest reach the paving at grade. For example, the old “Brazil steps” line ends at the south façade. The flight of steps is on the west walk. At Guatemala, take the north approach by the pond to reach the stair. A path to a wall does not establish a public door there. See [the three national pavilions](POND-ENTRANCES.md) and [the two state entrances](STATE-ENTRANCES.md) for photographic details.

## Repeat the checks

Run from `chicago/4d`.

```sh
python3 tools/build_fair_context_1893.py --check
node tools/test_fair_routes_1893.mjs --json
node tools/test_pond_entrances_1893.mjs
node tools/test_state_entrances_1893.mjs
```

The route test exercises all 467 lines both ways in Full and Light. Each line must pass without a retry. At each of the 57 sites it also checks the distance to the registered wall and confirms support by the named stair or the rendered paving. The `start_at` and `end_at` fields identify the corresponding footprint or stair in the scene. For the views at eye level see [the entrance checks](../ENTRANCE-VIEWS.md).

## Endpoint register

One-based feature rows in the district walk files identify the lines. The coordinates below are local metres east and north. They document the numerical correction to the model. Historical plans do not locate the entrances to this precision.

| District and row | Walk | Previous point | Standing point | Surface |
| --- | --- | --- | --- | --- |
| Court 31 | Administration to Machinery Hall | 4757.45, -12141.77 | 4757.28, -12141.39 | Paving |
| North 3 | Fifty-sixth Street approach | 4307.47, -10419.75 | 4307.48, -10420.89 | Paving |
| North 10 | North state walk | 4446.31, -10434.16 | 4445.76, -10434.16 | Paving |
| North 27 | South Dakota and Washington | 4258.88, -10615.05 | 4258.88, -10614.50 | Paving |
| North 29 | Dakota crossing | 4247.67, -10639.94 | 4247.67, -10640.49 | Paving |
| North 30 | Fine Arts west arcade approach | 4413.56, -10712.65 | 4413.01, -10712.65 | Paving |
| North 32 | Center walk to Fine Arts | 4498.48, -10654.76 | 4498.48, -10654.21 | Paving |
| North 34 | Western gallery garden | 4397.11, -10627.10 | 4398.26, -10627.09 | Paving |
| North 35 | Eastern gallery garden | 4600.80, -10625.70 | 4599.65, -10625.70 | Paving |
| North 36 | West wing forecourt | 4363.27, -10652.73 | 4363.27, -10653.28 | Paving |
| North 53 | California entrance | 4254.59, -10862.32 | 4255.14, -10862.32 | Landing |
| North 75 | Inlet restaurant row | 4972.02, -10939.82 | 4971.37, -10939.82 | Paving |
| North 89 | Brazil steps | 4574.16, -10937.82 | 4574.17, -10938.96 | Paving |
| North 90 | Turkey steps | 4610.47, -10932.84 | 4610.48, -10933.99 | Landing |
| North 91 | Venezuela steps | 4644.44, -10937.34 | 4644.44, -10937.89 | Landing |
| North 94 | Illinois entrance | 4388.43, -10960.95 | 4388.43, -10961.50 | Paving |
| North 96 | Merchant Tailors approach | 4464.14, -10976.38 | 4463.59, -10976.38 | Paving |
| North 107 | Woman’s north entrance | 4288.72, -11041.39 | 4288.71, -11040.25 | Paving |
| North 110 | Children’s and Puck | 4289.37, -11192.04 | 4289.37, -11191.49 | Paving |
| North 118 | North greenhouse crosswalk | 4292.71, -11274.72 | 4292.16, -11274.72 | Paving |
| North 119 | North greenhouse east passage | 4355.84, -11274.29 | 4356.39, -11274.29 | Paving |
| North 120 | South greenhouse crosswalk | 4293.45, -11446.05 | 4292.90, -11446.05 | Paving |
| North 121 | South greenhouse east passage | 4356.58, -11445.62 | 4357.13, -11445.62 | Paving |
| North 122 | West greenhouse crosswalk | 4225.09, -11340.17 | 4225.64, -11340.17 | Paving |
| North 123 | Admissions approach | 4256.73, -11493.56 | 4256.18, -11493.56 | Paving |
| North 135 | Choral Hall steps | 4307.65, -11561.75 | 4307.65, -11561.19 | Paving |
| North 141 | Banquet Hall entrance | 4795.71, -10935.12 | 4795.71, -10934.57 | Paving |
| North 142 | Izaak Walton approach | 4777.94, -10957.69 | 4777.39, -10957.69 | Paving |
| North 156 | Observatory path | 4916.96, -11016.41 | 4916.41, -11016.41 | Paving |
| North 162 | Government Building south terrace | 4662.11, -11167.62 | 4662.02, -11167.40 | Paving |
| North 180 | Ho-o-den galleries | 4480.49, -11177.14 | 4479.94, -11177.14 | Paving |
| North 204 | Missouri steps | 4406.75, -10583.90 | 4407.13, -10584.31 | Landing |
| North 205 | Minnesota approach | 4334.88, -10560.17 | 4334.88, -10559.62 | Paving |
| North 217 | Guatemala approach | 4657.28, -10876.99 | 4657.28, -10877.54 | Paving |
| North 218 | Nicaragua site approach | 4604.35, -10894.49 | 4604.35, -10893.93 | Paving |
| North 219 | Service Building gate | 4240.72, -11648.46 | 4240.73, -11649.60 | Paving |
| North 220 | Japanese tea entrance | 4559.38, -10964.51 | 4559.38, -10963.96 | Paving |
| North 221 | Swedish dining entrance | 4605.85, -10967.14 | 4605.85, -10966.59 | Paving |
| North 222 | Weather Bureau steps | 4859.39, -11062.89 | 4859.59, -11063.44 | Paving |
| North 224 | Hospital entrance | 4765.15, -11305.75 | 4766.09, -11305.40 | Paving |
| North 225 | West walk to Merck | 4228.04, -11057.76 | 4228.59, -11057.76 | Paving |
| North 226 | Homeopathic headquarters approach | 4233.15, -11138.07 | 4233.70, -11138.07 | Paving |
| North 227 | Puck entrance | 4337.71, -11214.75 | 4337.71, -11215.30 | Paving |
| North 228 | Photographer’s entrance | 4228.18, -11502.62 | 4228.73, -11502.62 | Paving |
| North 235 | Texas and the small pavilion | 4420.72, -10438.47 | 4420.72, -10439.02 | Paving |
| North 238 | Lighthouse walk | 4900.25, -11007.66 | 4900.94, -11007.49 | Paving |
| North 251 | Florida entrance | 4399.09, -10534.03 | 4399.64, -10534.03 | Landing |
| North 272 | Brazil, west steps toward Fine Arts | 4555.00, -10921.12 | 4554.48, -10921.12 | Landing |
| North 273 | Guatemala, pond steps | 4657.13, -10842.72 | 4657.13, -10842.18 | Landing |
| North 276 | Colombia, south steps around the corner | 4708.59, -10879.40 | 4708.37, -10879.91 | Landing |
| North 282 | Norway, return at the stair | 4725.30, -10734.96 | 4724.93, -10735.36 | Landing |
| North 291 | California north entrance | 4228.68, -10793.67 | 4228.68, -10793.12 | Landing |
| North 292 | California west entrance | 4208.12, -10857.62 | 4207.57, -10857.62 | Landing |
| North 294 | Indiana west portal | 4300.54, -10847.37 | 4300.02, -10847.18 | Landing |
| North 295 | Indiana east portal | 4314.55, -10852.32 | 4315.07, -10852.51 | Landing |
| Midway 21 | Street in Cairo exhibit walk | 3271.45, -11041.27 | 3271.45, -11041.82 | Paving |
| Midway 145 | Railway workshops and power house approach | 5657.62, -12470.58 | 5657.36, -12470.27 | Paving |
