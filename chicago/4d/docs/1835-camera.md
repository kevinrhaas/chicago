# Walk cameras and character setup on dev

Open [Chicago 4D dev](https://dev.chicago.polecat.live/4d/dev/). The walk cameras are available in 1812, 1835, 1871, both 1893 scenes, 1904 and 1933. The original module and test names still refer to 1835.

## Set up your character

On the launch page open **Settings → Your character**, choose a **Wardrobe year** and select **Edit your character**. Turn the preview to check your face and clothes. **Save** keeps the character for town. Closing without saving discards the draft. Changing the wardrobe year leaves your travel destination alone. Your appearance carries across years and each year keeps its own outfit and haircut. In town, **Settings → You** opens the same editor.

## Switch views

Start walking in first person. Press the camera icon on the circle around the map, **J** or **D-pad right** for Shoulder. Repeat for Close, Follow, High, Orbit and back to first person. On a controller, use **D-pad left** to recenter, the bumpers to adjust distance and the left trigger to focus. These are the default bindings. Menus and guided walks retain their own controls.

**Settings → Display → Camera modes** opens the camera controls with your saved preferences. Choose **Disable camera** to go back to the ordinary walk. A fresh visit starts in first person. Free flight, window mode and headset sessions keep their own cameras.

## Review the character

Open **Settings → You** in town and choose a body and outfit. Turn on the camera. While the selected character loads, you can still walk and look from the normal eye. Follow pulls back once the visitor is ready. Check **Front** and **Side**, then change clothes and confirm the new outfit appears on a single visitor. First person should hide the body.

If the character cannot load, use **Retry** or stay in first person. If people are hidden, restore the People layer. To check a slow start, disable the camera while the character is loading. No figure or camera menu should appear afterward.

## Try a walk

1. Start on open ground. Select **Follow** and hold forward. Look back while walking. Your character should stay on course.
2. Release forward. Start walking again to adopt the new direction. Press **U** to put the camera behind you.
3. Press **J** to cycle through First person, Shoulder, Close, Follow, High and Orbit. Use the scroll wheel or brackets to change distance. Drag or move the mouse to look, or use **I** and **B** to tilt.
4. Press **O** to start or stop a sweep. Moving the camera by hand takes over. **Side** and **Front** give fixed angles. Reduced motion disables automatic sweeps.
5. Put a person or building under the crosshair and hold **L** or **Focus**. Release it to return. A selected person takes priority.
6. Try a gate at Fort Dearborn. The camera should pull forward as the wall gets between you and the lens. Check that the walk and inspection still work at the threshold.

7. Walk into a building in 1871, 1904 or 1835 and turn right round in each view. The camera should stay in the rooms, and your character should be lit as the room is.

On a touch screen use the view menu, the walking stick and the ordinary drag gesture. On a standard controller, the right stick looks around and the left trigger holds focus. Outside jaunts, use right on the D-pad to change views, left to recenter and the bumpers to change distance.

## Rides and tours

Mount a horse, board an available team or take a boat's helm. The first-person view uses the occupied seat. Change camera view to frame the ride from outside. The existing **V** key and the ride bar take over for the native ride views. Select a different camera view to return. Check both boarding and dismounting. Try switching to a native ride view, opening a menu, then closing it. The ride should keep your choice. Get off and check that only the walking visitor appears. On a second ride, check that a previous override does not take control.

The 1835 checks cover a saddle horse, a Kinzie wagon seat and the helm of the Hiram. A seat depends on the vehicle and route available in town. The camera adds no new driver or passenger roles.

Turn on **Cinematic tours** and start a walking Jaunt or use Go to. The controls tutorial keeps its normal view. A wide view gives way to a tracking view and a closer view on approach. Manual look cancels the automatic framing for the current journey. The guide keeps its route and timing.

## Verification

Run from `chicago/4d` with Node and Playwright available.

```sh
node tools/test_camera1835.mjs
node tools/test_camera1835_rig.mjs
node --test tools/test_camera1835_rooms.mjs
node tools/test_camera1835_avatar.mjs
node tools/test_camera1835_controls.mjs
node tools/test_instrument_ring.mjs
node tools/check_gamepad.mjs
node tools/test_waistcoat_shoulders.mjs
PW_EXECUTABLE=/usr/bin/chromium node tools/test_launch_character.mjs
PW_EXECUTABLE=/usr/bin/chromium node tools/smoke_camera1835.mjs --published --logic-only --weak --light --year 1904 --ring --out /path/to/1904
PW_EXECUTABLE=/usr/bin/chromium node tools/smoke_camera1835.mjs --fixture --out /path/to/framing
PW_EXECUTABLE=/usr/bin/chromium node tools/smoke_camera1835.mjs --logic-only --weak --out /path/to/logic
PW_EXECUTABLE=/usr/bin/chromium node tools/smoke_camera1835.mjs --out /path/to/results
```

With `--fixture`, the browser draws the 1835 visitor and the Western Hotel on level ground. It checks all six camera distances, visitor visibility, Front and teardown. The screenshots show framing at desktop and phone sizes. This small scene omits the rest of the town, its traffic and its menus.

With `--logic-only`, the test boots the full town with browser drawing suppressed. It operates the camera switch and menu, checks the visitor and the six camera positions, and compares the eye position and field of view after disabling. This mode cannot measure graphics performance or verify pixels.

With neither option, the smoke script starts a loopback server, opens the full 1835 scene and compares the same viewpoint before activation, in Follow and after disabling. It uses desktop and touch viewports. Pass `desktop` or `mobile` to run one size. Add `--weak` to request the weak device profile. Use `--light` to select Light detail during the test. Check the reported detail level. Measure frame pacing on physical devices separately before drawing conclusions about performance.

For the published mirror, run `./tools/publish.sh` first. Repeat the ring check with each scene ID, including `1893_downtown`. Check the launch editor and town with the same saved profile. The two 1893 scenes share a wardrobe.

## Review a scene

Record the dev build, browser, device, input, detail and motion settings. Include the starting place, the view and what you did just before a problem. Compare the same walk with the camera disabled, enabled and disabled again. Record time to first visible character, frame intervals, draw calls and memory. Keep physical devices and emulated viewports separate.

| Check | What to look for in each scene |
| --- | --- |
| Cold entry and return | A usable eye during loading, the correct visitor, no duplicated figure and first person after reload |
| Movement and focus | A steady course under orbit, predictable turns on a new press, and free look after releasing focus or opening a menu |
| Tight spaces | Walls, the fort gate, a riverbank and passing people do not trap the lens |
| Rides | The occupied seat, native views, interruptions and the walk after dismount keep their own controls |
| Comfort and access | Keyboard, touch and controller can select and exit views. Reduced motion prevents automatic sweeps |
| Guided travel | Tutorial prompts remain usable. A Jaunt can change framing, accept manual control and end normally |
