# Illinois Central Station on July 1, 1893

The **Central Station** waypoint looks south across Lake Park Place, formerly Park Row. Walk under the west carriage arch to the closed doors. To visit the trainshed, go around the west side of the offices to the Twelfth Street baggage court. Three iron stairs lead up from the platforms to the south balcony.

## What was in use

The [Chicago Daily Tribune of April 18, 1893](https://chicagology.com/goldenage/goldenage021/) reports the first departure of the Chicago and New Orleans limited from the new shed the day before, at 2:05 pm. The same account locates the offices northwest of the shed and describes the illuminated clock in the future tense. Completion of this part of the building was expected around midsummer. The model shows the tower silhouette from the 1893 guide with a blank roundel. The state of the upper floors and clock on July 1 remains uncertain. No departure time, moving trains or illuminated dial is depicted.

## Geometry and evidence

[Rand McNally's guide, description opposite printed view 89 and building 1 on the plate](https://archive.org/details/randmcnallycosbi00lawr/page/89/mode/1up), supplies the 212 ft frontage on Lake Park Place, 178 ft depth toward Twelfth Street, 157 ft main roof, 225 ft tower and 25 by 50 ft bay overlooking the lake. The guide names Milford granite, Pompeian brick and matching terra cotta. The view places the tower over the easternmost of the three tall arches. A lower range spans the trains. Three detached buildings for baggage and express stand south of Twelfth. Individual bays, colours, sign, roof pitches and service building dimensions are estimates.

The [1894 view above the Tribune account](https://chicagology.com/goldenage/goldenage021/) helps interpret the east gable, tower openings, shed monitor and upper side windows. A [later Detroit Publishing view](https://commons.wikimedia.org/wiki/File:Detroit_Publishing_-_Illinois_Central_depot,_Chicago.jpg) confirms the asymmetrical north elevation. Neither photograph establishes the clock's completion date.

Rand McNally gives eight tracks and a shed over 600 ft long. The Tribune gives 660 ft and describes a south balcony with three iron stairways, outbound trains to the west and incoming trains to the east. The model uses the newspaper's length and an approximate 140 ft width from the host's modern introduction, which gives a shorter 610 ft length. Platform pairing, stair positions, stair count per flight, ironwork and the fraction of glazing are inferred. The guide and newspaper disagree on the size of the main waiting room. The room interior, subways and switches beyond the shed are unresolved. The platforms can be explored freely, without simulating passenger routing.

## Registration and checks

The 1904 mass `central_station_twelfth_1904` is centered south of the reconstructed Twelfth Street approach. The guide places the office front on the north side of the complex. Carrying that mass over unchanged would put the baggage court on the wrong side of the street. The model sets the middle of the north facade at E 1248, N −2063, about 15 m south of Lake Park Place. This leaves about 29 m from the back of the offices to Twelfth. These are reconstructed offsets within the street grid.

The representative pair of lakefront tracks continues from the [Lake Park corridor](TRANSIT.md) to the east of the shed. Its centreline meets the previous section at E 1301.67, N −1317.94. The shed tracks terminate separately under the hall. The northern street grid and [southern approaches](SOUTH-STREETS.md) establish the setting. The 1892 map predates the building.

From `chicago/4d`, run `python3 tools/build_fair_context_1893_downtown.py --check` for land, water and street clearances. Run `node tools/test_south_station_1893.mjs` to check the tower, arch, rail geometry, physical treads, both walking approaches and all three balcony stairs at both detail levels.
