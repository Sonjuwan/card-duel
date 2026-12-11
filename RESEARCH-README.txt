WAYRUNE AI Research 1.1.1
Windows with Node.js 24.x. Research runs locally without npm install or API keys.

Extract the whole ZIP. Run START-APPROVED-RESEARCH.cmd. In the local
browser page, set the time, CPU and experiment limits and select
[연구 시작] once. Keep the launcher process running. The browser page
shows the current experiment, its results, the next choice and saved position.
Use [저장 후 중지] to save the current game and stop. Start again from the
same folder to resume. Closing the browser tab does not stop the worker.

The default research pool is approved v0.38.0 (403 collectible cards).
Keep wayrune-research-session beside the launcher and copy the full
session directory to back it up. The session contains private raw games.
Older research environments are retained under environments. A change
to the engine or approved card pool creates a distinct comparison.
Historical Codex experimental journals stay in their original environment.

Updates remain explicit. Verify the package and manifest checksums.
Stop research and wait for the research lock to clear, then inspect and apply:
  RESEARCH-UPDATE.cmd latest "" research-install
  RESEARCH-UPDATE.cmd inspect "NEW_FOLDER" MANIFEST_SHA256
  RESEARCH-UPDATE.cmd apply "NEW_FOLDER" MANIFEST_SHA256 research-install wayrune-research-session
The new launcher can also start a copied session with:
  START-APPROVED-RESEARCH.cmd ui "SESSION_FOLDER"
For a 1.0.1 installation, run the 1.1.1 launcher against the saved session
to open the dashboard. Keep 1.0.1 and its old catalog for legacy replays.
Same-runner updates resume committed game keys. Incompatible research
code requires the original package to finish that experiment.
  RESEARCH-UPDATE.cmd rollback research-install wayrune-research-session

Advanced commands:
  START-APPROVED-RESEARCH.cmd status wayrune-research-session
  START-APPROVED-RESEARCH.cmd recover wayrune-research-session
  START-APPROVED-RESEARCH.cmd select wayrune-research-session "cards.json" "roster.json"
Supply both approved catalog and roster for an explicit card patch.
The dashboard and runner do not publish a candidate to the game.
