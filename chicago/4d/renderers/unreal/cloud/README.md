# Linux build on a rented machine (T-3911)

`build_native.py` does on Linux and Windows what `../build_mac.py` does on a Mac. The workflow
`chicago-4d-unreal-build.yml` runs it for Linux on a Google machine that exists only for the build.
No Linux build has run yet.

1. The owner starts Epic's ready-made Linux engine 5.8.2 download at unrealengine.com/linux with his
   own Epic sign-in, copies the download's link, and gives it to `copy_from_link.sh` in Google Cloud
   Shell. The zip goes straight to `gs://chicago-stream-unreal/engine/`, a private bucket. Never
   publish it: Epic's licence does not allow that.
2. On a branch, commit `request.json` here with `{"action": "linux"}` and push. `{"action": "check"}`
   costs nothing and prints the project's processor limits and any machine still running.
3. The package, its checksum, `build-receipt.json` and the logs land in
   `gs://chicago-stream-unreal/builds/`. Delete `request.json` before the branch merges.

**Spending.** The owner approved up to $10 for Linux and $25 for Windows (2026-12-27).
`spend.py` holds those limits: a machine is entered at the most it can cost before it is made, and
is refused when that could pass the limit. Google deletes each machine after 5.5 hours whatever else
happens. The project's $100 budget stop does not cover these machines.

**What the build proves.** The machine has no graphics card, so the walk test shows that the
packaged app loads the town and walks. It does not check drawing.

The Windows machine script is not written: it needs the engine source (EpicGames on GitHub) and
follows the first Linux build.
