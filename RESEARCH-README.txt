WAYRUNE AI Research 1.2.0
Windows with Node.js 24.x. The local research run needs no npm install or API key.

Existing 1.1.1: place the one-time WAYRUNE-RESEARCH-TRANSITION.cmd in the
same directory as START-APPROVED-RESEARCH.cmd, then run the transition file.
The official channel is checked, the package is verified and installed, and
the new UI opens on the same research session. Keep the existing install
directory. No ZIP extraction or session-file copying is needed for migration.

New Windows installation: extract this complete ZIP and open
START-APPROVED-RESEARCH.cmd. In the UI choose [시간 지정] or [무제한].
Unlimited removes the elapsed-time limit only. CPU, experiment count and
a saved stop still apply. The standard matrix has four deck types.
Miracle Rogue and Priest health conversion are separate result groups.

After the one-time transition, the dashboard shows the current version
and the official latest version and changes. Click [업데이트] once.
A running experiment saves before installation and continues when its
campaign and engine are compatible. A stopped session remains stopped.
Versioned programs and prior campaign records remain available. 1.1.1-era
standard results are kept under the previous campaign and are not included
in the corrected four-by-four results.

For recovery, keep both the original program directory and research-install.
Restart START-APPROVED-RESEARCH.cmd to open the currently selected program.
A stale research lock can be recovered with:
  START-APPROVED-RESEARCH.cmd recover wayrune-research-session
Explicit rollback:
  RESEARCH-UPDATE.cmd rollback research-install wayrune-research-session
For a specific prior ledger, use the program version that created it.
The manual checksum inspector and apply commands remain available.

This research program uses the approved 403-card roster; research results
do not change the public game AI.
