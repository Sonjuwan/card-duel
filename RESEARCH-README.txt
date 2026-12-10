WAYRUNE AI Approved Pool Research 1.0.1
Windows with Node.js 24.x. No npm install or API key is needed.

Extract the whole ZIP. Run START-APPROVED-RESEARCH.cmd.
Choose 1 to start or resume, 2 for a saved stop, 3 for current state,
4 for the latest program, or 5 to recover a stale lock. Open a second
window to request a saved stop and wait for the running window to exit.
Progress is in wayrune-research-session beside the launcher. Keep this
directory separate from the program installation and legacy T032 saves.

A program update is an explicit choice. Download and extract the new
ZIP and obtain the manifest SHA-256 from the published channel record.
Inspect and then apply:
  RESEARCH-UPDATE.cmd inspect "NEW_FOLDER" MANIFEST_SHA256
  RESEARCH-UPDATE.cmd apply "NEW_FOLDER" MANIFEST_SHA256 research-install wayrune-research-session
Start again from the original launcher. A failed check leaves the previous
selection in place. The program directories and environment folders stay
available for recovery and replay. Explicit rollback:
  RESEARCH-UPDATE.cmd rollback research-install wayrune-research-session

A card patch is a separate operation. Supply both the approved card
catalog and its roster with the same version:
  START-APPROVED-RESEARCH.cmd select wayrune-research-session "cards.json" "roster.json"
With no two files, select the bundled approved v0.36.0 pool. To restore
a prior patch, select that environment's saved catalog.json and roster.json.
A retired or missing card places the affected inherited deck in rebuild
status. Previous scores remain in the original environment. Archived raw
games and historical T032 data are not included in this package.
