WAYRUNE AI Research 1.4.2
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

GitHub sync: in the dashboard click [GitHub 연결]. Open the GitHub
approval link and create a fine-grained token for the one selected private
repository, with Contents read/write. Enter the repository and token once.
The token is stored with Windows CurrentUser DPAPI. Completed experiments
are stored locally first and sync in the background while the dashboard is
running. A pending result is resumed automatically after restart. Grant
read access to this private repository separately in ChatGPT or Codex.
The dashboard shows its repository and links to the hash-verified commits.

With the v0.39.0 card pool the 1.2.0 journal stays in its original directory.
[연구 시작] starts or resumes the compatible campaign. Verified old
development results can seed a new judgment candidate. Independent results
and seeds are excluded from candidate tuning, and promotion remains separate.


Official card pool: use [최신 정식 카드 동기화] to check the live official
game against the approved published card manifest. Matching pools keep
running. For a new compatible pool the dashboard saves the active match
journal and selects a separate environment. Press [연구 시작] to measure
the new A/B/C/D baseline. The previous environment and its GitHub results
stay available. Use [업데이트] when the new card pool needs a newer rules engine.

Research continuation: when a combo candidate changes play without an
observed loss to its parent and has too few unfavorable starts, the dashboard
can schedule a targeted development study automatically. It uses fresh
seeds with the same decks and measures the candidate, parent, and A.
The controls show the stop reason and remaining experiment allowance.
