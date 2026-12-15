# 1808 and 1812 South Prairie Avenue in July 1933

## Keith House

The 1933 scene already places the full 1886 Keith model at 1808. Its 34.699 × 10.4 m brick range, two-storey bay, carved stone, metal roof and chimneys stay intact. The pitched roof rises from 13.603 to 14.789 m with chimney trim at 17.639 m. No verified roof alteration was found. The February 1888 Inland Architect plate and the 1933 sidecar remain the controls for the facade.

The existing street wall, gate, front flags and the 1.056 m passage south of the house determine the property line. The 1933 terrain samples at 2.411 m across the entrance. The new walking surfaces meet the existing stone at 60 mm over grade, then rise by 1/6 m per tread from local east 38.979 m with a 280 mm going. At the twelfth rise the visitor turns north on a 2 m landing between the stone cheek and first pier to reach the loggia. Collision uses the cheek and pier cores to allow a 680 mm capsule to turn. Lawn, edge wear and the low wall along the passage are estimates. The service walk continues behind the house.

## The alley and Wheeler House

The [1911 Sanborn sheet 28](../../../../data/sources/sanborn_1911_chicago_v3_sheet_28.json) labels two two-storey brick garages at the alley behind these lots. On the original sheet 1808 occupies approximately pixels 584–872 by 1642–1860 and 1812 immediately below. See also the registered traces in [sheet 28](../../../../data/traces/prairie_1904_footprints_s28.json). The garage at 1808 stops short of the master’s projecting rear bay and the existing alley return. The garage roofs, door style, yard setbacks and continued use of both buildings in 1933 are reconstructed. These are estimates from the earlier map. No July 1933 alley photograph has been identified.

The 1884 George H. Wheeler House survives in a [c. 1955 photograph](../../../../data/sources/chicagology_1812_wheeler_c1955_photo.json). Its [earlier Levy view](../../../../data/sources/levy_1812_prairie_photo.json) and the earlier model's 15.1 × 8.5 m front range, bay, 1.65 m entry level, stepped gable and 18.04 m finial inform a simplified exterior. The back wing, windows, colours and arched surrounds are approximations. The Wheeler steps are walkable. There is no new interior. The simplified neighboring geometry uses one shared draw with the yards and garages.

## Verification

Run `node tools/test_keith_1933.mjs`. The test reads the 1886 stone triangle heights and stair nosings, checks the 1933 heightfield, then walks up and down both houses and through the service passage in Full and Light with the actual walker. It checks the Keith turn in both directions. The new geometry adds 3,854 triangles in Full and 2,498 in Light.
