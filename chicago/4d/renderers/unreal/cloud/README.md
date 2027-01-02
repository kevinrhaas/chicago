# Linux and Windows builds on a rented machine (T-3911, T-3958)

`build_native.py` does on Linux and Windows what `../build_mac.py` does on a Mac. The workflow
`chicago-4d-unreal-build.yml` runs it on a Google machine that exists only for the build.
The Linux build first passed on 2026-12-28 (`../receipts/linux-cf9adb319.json`): about 40 minutes and
15 cents, with Pixel Streaming in the package.
The Windows build first passed on 2027-01-02 (`../receipts/windows-04f707745.json`): about two hours and
a half in all, most of it compiling Unreal from source, and $3.15 with the tries that found what was missing.

1. The owner starts Epic's ready-made Linux engine 5.8.2 download at unrealengine.com/linux with his
   own Epic sign-in, copies the download's link, and gives it to `copy_from_link.sh` in Google Cloud
   Shell. The zip goes straight to `gs://chicago-stream-unreal/engine/`, a private bucket. Never
   publish it: Epic's licence does not allow that.
   For Windows, the same script copies the 5.8.2 source zip from EpicGames on GitHub to `source/`;
   the machine compiles the engine from it, so that build is the longer one.
2. On a branch, commit `request.json` here with `{"action": "linux"}` or
   `{"action": "windows"}` and push. `{"action": "check"}`
   costs nothing and prints the project's processor limits and any machine still running.
   If a Windows build fails after the engine started compiling, the workflow keeps one copy of the
   machine's disk, and `{"action": "windows", "resume": true}` starts from it. The next Windows build
   that passes deletes the copy.
   `{"action": "windows", "world": "1835"}` packages a whole year as the Mac imported it, the app
   `../web_slice/build_year_app.py` makes for the Mac. First copy that tiles project's four year folders
   (`run_tiles.year_dirs`) and its `ChicagoTiles/1835.json` to `gs://chicago-stream-unreal/worlds/1835/`.
3. The package, its checksum, `build-receipt.json` and the logs land in
   `gs://chicago-stream-unreal/builds/`. Delete `request.json` before the branch merges.

**Spending.** The owner approved up to $10 for Linux and $25 for Windows (2026-12-27).
`spend.py` holds those limits: a machine is entered at the most it can cost before it is made, and
is refused when that could pass the limit. Google deletes each machine after 5.5 hours (Linux) or 8
(Windows) whatever else happens. The project's $100 budget stop does not cover these machines.

**What the build proves.** The machine has no graphics card, so the walk test shows that the
packaged app loads the town and walks. It does not check drawing.
