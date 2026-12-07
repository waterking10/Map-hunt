# Map Hunt

Map Hunt is a secondary-school geography game covering grid references, compass directions, bearings, scaled distance, gradient, and interpretation of original topographic sheets.

## Admin-readiness changes awaiting review

The changes described below are implemented on the readiness pull-request branches and await merge and publication. They must not be assumed to be available on the public website until deployment is verified.

- Completed-map progress is kept separately for each player and learning level. Switching levels or updating an account's displayed name or class no longer discards completed maps. Damaged saved entries are skipped while valid completed maps remain available.
- All three levels stop after three different completed maps and offer **Start new practice**. Returning home or reloading restores the completed set instead of opening an unrecordable fourth map.
- Four original topographic images are separate assets, loaded only when needed. The initial HTML is under 150 KB instead of approximately 26 MB; the image bytes, resolution and calibration are unchanged. This is a file-size reduction, not a measured school-network speed claim.
- Level selection and **Play as guest** appear before the school-account fields. On phones, sticky **View map** and **Answer question** buttons move between the map and answer area without shrinking the Level 3 map.
- Student-facing privacy information explains local guest progress and signed-in submissions. Result-saving errors distinguish a school-service setup problem from a temporary failure.
- Retrying the same result after a lost save response recognises an already-recorded attempt only when the service reports error `23505` for the exact quoted `game_sessions_user_attempt_idx` constraint. Other conflicts remain failures. This branch behaviour still requires a live rehearsal after approved database setup.

Live configuration checks found that the results database lacks four fields and an authenticated submission policy required by the current application. The existing SQL in `supabase/harden_game_sessions.sql` is a proposed production change requiring the owner's approval. Real school-account sign-in, result submission and retrieval remain unverified until that setup is approved and tested. See the [admin verification checklist](docs/admin-verification.md).

## Using hints

Each question offers up to four progressive hints. Select **Show hint 1** for a reminder of the method, then request further hints only when needed. Each new hint is more specific, and earlier hints stay visible while you work. Hints reset when a new island expedition begins.

Hints do not cost XP or gold. Rewards still depend on submitted attempts: a correct first, second, or later attempt earns 100, 80, or 60 points respectively. After three unsuccessful submissions, the clue is completed for 40 points and the reference answer is shown.

## Level 3: Topographic Practice

Choose **Level 3 — topographic maps only**, then start as a guest or use your school account. This separate mode uses the original Marigot, Savanna-la-Mar and Speightstown sheets, with 12 authored CSEC-style questions per sheet. It covers key and legend reading, four- and six-figure grid references, straight-line distance, grid bearings, gradient, and interpretation of relief, drainage, settlement and land use. These are practice questions, not official CSEC past-paper questions.

The selected topics follow the map-reading objectives in [CXC's Geography syllabus, Section I](https://www.cxc.org/wp-content/uploads/2018/11/CSEC-Geography-Syllabus.pdf#page=13).

The map toolbar has **Ruler**, **Protractor**, **Six-figure grid**, **Key / legend**, zoom and reset controls, and **Tutorials**. Tools start off. Select a tool button to turn it on, and select it again to turn it off. Tools are not automatically opened by a question. Their positions and visibility persist while you move between questions; starting another sheet resets them.

- **Ruler:** drag the body to move it and the rotation handle to align it. Printed-scale sheets have a virtual map ruler and a ground-distance conversion: 30 cm for Marigot, extended to 40 cm for Speightstown so its measured pair fits. Savanna-la-Mar uses a kilometre ruler calibrated from its numbered 1 km grid because the supplied scan omits the printed scale ratio. Screen zoom does not change the measurement.
- **Protractor:** move its centre to the starting point and drag the red line to the destination. Read clockwise from **grid north**, not the magnetic-north arrow. Focus the body or red line for keyboard movement or one-degree rotation; Shift speeds up movement, and Home/End select 000°/359°.
- **Six-figure grid:** turn it on and select any mapped square. The enlargement shows the original image divided into tenths, without choosing the correct square for you. Read across, then up. Grid cells also support arrow keys and Enter; Escape closes the enlargement.
- **Key / legend:** inspect the original sheet's key, panning or zooming as needed. Select the button again to return to the map view.
- **Tutorials:** open the worked examples when needed. Videos start muted, with pause, replay, fullscreen and a manual Play fallback. Closing the tutorials or leaving the game stops playback.

Marigot is printed at 1:25,000 and uses feet for heights; its gradient questions convert feet to metres. Speightstown is printed at 1:10,000 and uses metres. Savanna-la-Mar uses metres and a varying contour interval described in its key. Each sheet has its own grid calibration. The cropped Basseterre image remains in Level 2; it is excluded from Level 3 because its supplied crop lacks the complete key and unit margins.

Complete three different sheets to review your practice results. Returning after a reload restores your completed-sheet totals; **Start new practice** starts another three-sheet set. The same completed-set and restart controls apply to Levels 1 and 2. Guest results remain local. Signed-in results retain the existing CSEC curriculum value in the results service, with **Level 3** in the map name to identify this mode. Scores remain unverified for formal grading, and live submissions require the database setup described above.

Regenerate and verify the separate topographic tutorial recordings with:

```powershell
npm run tutorials:real-csec
npm run tutorials:real-csec:verify
```

The source-image anchors, height units, question provenance and dedicated teaching examples are maintained in `scripts/real-csec-content.js`. Changing a source image requires checking its calibration and independently verifying the affected answers and recordings.

## Gameplay tutorials

For bearing questions, drag the protractor's clear body to centre it on the starting symbol. Drag the red line or its round endpoint handle to aim at the destination, then read the bearing clockwise from north. Move slowly for precise, one-degree adjustments with a mouse, touch or pen. For keyboard use, focus the red line with Tab and use the arrow keys to rotate it by one degree; Home points north and End selects 359°.

The educational notes for four-figure grids, six-figure grids, distance, bearings, and gradient include worked-example recordings made in the real Map Hunt interface. Opening a matching lesson starts its video automatically, muted and inline. Native controls let students pause, seek or enter fullscreen, and **Replay tutorial** starts the example again. If the browser blocks automatic playback, select **Play tutorial** to start it. Leaving the lesson pauses and unloads its video. The player reserves space below the picture so paused browser controls do not cover the instruction captions.

The recordings use dedicated, unscored training markers and point pairs. Their examples are checked against the scored questions across all six islands, both learning levels and relevant topographic answers. Slower tool movements, close map views, short high-contrast captions and pauses of at least six seconds at key instructions give students time to follow each step. The four-figure lesson explicitly marks the square's bottom-left corner before reading the easting and northing.

Regenerate all five WebM recordings with:

```powershell
npm run tutorials:generate
```

The generator uses Playwright, dedicated training examples, and recording-only captions, cursor feedback and focus highlights. It checks example separation before recording and uses the game's actual calibrated ruler, protractor and grid controls.

Decode each generated asset, check its dimensions and duration, and refresh the preview frames with:

```powershell
npm run tutorials:verify
```

## Development

Run the Playwright suite with:

```powershell
npm test
```
# Map Hunt: The Lost Treasure

Map Hunt is a browser-based educational geography game for secondary-school students. Players join Captain Redbeard as navigators, study island and topographic maps, answer mapwork questions, and earn XP and gold while working toward treasure.

## Educational Purpose

The game provides practice with:

- four-figure and six-figure grid references;
- compass directions and three-figure bearings;
- straight-line distance and scale at 1:50,000;
- gradient calculations;
- map symbols and legends; and
- topographic evidence about relief, drainage, settlement, and land use.

## Current Gameplay

Map Hunt currently includes:

- **Level 1:** 12 questions per island covering grid references, directions, bearings, and measured distances, suitable for Third Form practice.
- **Level 2:** mapwork questions for Fourth and Fifth Form students, including grid references, directions, bearings, distance, gradient, and original topographic-map questions.
- **Level 3:** a separate topographic-only mode with 36 CSEC-style questions across three complete original sheets and student-controlled geography tools.
- **Six adventure maps:** Isla del Tesoro, Volcanic Island, Twin Bay Island, Crescent Island, Highland Island, and Mangrove Island.
- **Four survey sheets:** Basseterre, Dominica—Marigot, Savanna-la-Mar, and Speightstown.
- **Three-island challenge:** signed-in students can complete three different islands for participation bonus marks; guests can practise across three islands.
- **Progressive feedback:** the first incorrect attempt prompts another try, the next supplies a hint, and a later attempt reveals guidance so the expedition can continue.
- **Scoring:** correct responses award XP and gold, with lower awards after additional attempts. Results include score and accuracy.
- **Skill lessons:** in-game notes introduce map keys, four- and six-figure references, bearings, distance, gradient, and topographic interpretation.
- **Guest play:** start any learning level without Google sign-in, a name, or a class.
- **Saved progress:** completed-map progress is stored separately for each learning level, guests and each school account in the browser. Only signed-in school-account results are submitted to the configured results service, once its required database setup is complete.
- **Problem reporting:** the results screen provides an email-based problem-report link.

## How Students Play

1. Open `index.html` in a modern browser.
2. Choose Level 1, Level 2, or Level 3.
3. Select **Play as guest** to begin without an account. To record school results, use **Sign in with Google**, enter your class, and select **Start Adventure**; your name comes from your school account.
4. Read the introduction and select **Begin Expedition**.
5. Study the map, question, lesson notes, and available tools.
6. Enter or select an answer, then select **Submit Answer**.
7. Use **Hint** when needed. The game also provides progressively more specific feedback after repeated incorrect attempts.
8. Use the numbered question navigation to revisit unfinished questions.
9. Complete every question to view the island result and choose another map until three different maps are complete. Then review the completed set or select **Start new practice** to reset that level's local set.

## Guest Play and Saved Progress

**Play as guest** starts the selected learning level immediately, including Level 3. Guests have the same questions, geography tools, tutorials, scoring, XP, and gold. No account, name, or class is required, and guest play remains available when the sign-in service cannot load. Existing saved level selections still restore correctly after the display-name change.

Guest results stay in the current browser and are never submitted to a school account or recorded for school participation marks. A signed-in student can also choose guest play without signing out. After returning home, select **Use school account** to resume the signed-in route. Guest results remain separate when an account signs in or changes during an expedition.

Completed-map progress is stored separately for each learning level, guests and each school account. Changing levels, the displayed account name or the class preserves completed maps. Starting a new practice set resets only the current player's current level; it does not delete previously submitted school results. Unfinished question answers are not restored after leaving a map.

Guest progress is shared by people using the same browser profile; it does not follow a guest to another device. Clearing this site's browser data removes local progress. On shared devices, other people using the same browser profile may see local progress or an account that has not been signed out.

The new local format uses `map-hunt-three-island-v3:<owner>:<level>` with a separate last-level preference. A matching player's matching-level `v2` record can be imported when no new-format record exists. The old record is left untouched; an explicitly restarted new-format set takes precedence. Older records without an account owner are not imported into guest or account progress.

Signed-in result submissions contain the account ID, school email, displayed name, class, map, curriculum level, score, question total, accuracy, XP, gold and attempt ID. The service also records the completion time. The public game has no teacher-results dashboard. Confirm authorised access and the school's retention/deletion policy with the teacher or project owner before a student pilot; these policies must not be inferred from the application code.

## Using Progressive Hints

Each question offers up to four progressive hints. Select **Show hint 1** for a reminder of the method, then request further hints only when needed. Each new hint is more specific, and earlier hints stay visible while the student works. Hint progress resets when a new island expedition begins.

Requesting hints does not cost XP or gold. Rewards still depend on submitted attempts: a correct first, second, or later attempt earns 100, 80, or 60 points respectively. After three unsuccessful submissions, the clue is completed for 40 points and the reference answer is shown.

## Geography Tools and Controls

### Grid references

For six-figure questions, select the grid square containing the named symbol. The game opens a magnified square divided into tenths so the position can be estimated more precisely.

### Virtual ruler

Distance and gradient questions display a calibrated ruler. Drag the ruler to move it, drag its handle or use the rotation control to align it, then apply the displayed 1:50,000 scale.

### Digital protractor

Bearing questions display a 360° protractor. Drag its clear body or centre onto the starting symbol, then drag the red sighting line or its round endpoint toward the destination. Move slowly for one-degree adjustments and read the bearing clockwise from north. There is no separate angle slider. For keyboard use, press Tab to focus the red line, use the arrow keys for one-degree adjustments, Home for north, or End for 359°.

### Topographic sheets

Topographic questions provide zoom-in, zoom-out, and reset controls. The sheet can also be dragged to pan around the image.

## Mobile and Desktop Compatibility

The interface includes responsive layouts for narrower screens and uses pointer-based dragging for map tools. On phones, **View map** and **Answer question** provide direct movement between those areas while retaining the full map and its tools. The protractor tests cover phone and desktop widths, one-degree mouse and emulated-touch adjustments, keyboard control, and independent movement of the tool's body. Responsive visual checks and physical-device checks remain part of interface verification.

## Run Locally

No build step is required for the game itself.

1. Clone or download the repository.
2. Open the repository folder.
3. Open `index.html` in a modern browser.

Guest play needs no sign-in or build step. The game references external services and study materials, so Google sign-in, school result submission, and linked resources require an internet connection.

Keep the repository's folders beside `index.html`: original topographic maps now load from `assets/maps/` when selected. Their source-image byte counts and SHA-256 hashes are recorded in `assets/maps/manifest.json`. Serve the repository root over HTTP when checking network requests, loading performance or school-account redirects; opening a local file does not verify those hosted-site behaviours.

## Automated Tests

The browser tests use Playwright and Node.js.

```powershell
npm install
npx playwright install chromium
npm test
```

Individual playthroughs can be selected with Playwright's `--grep` option. For example:

```powershell
npx playwright test --grep "Third Form completes every question on Volcanic Island"
```

Run the complete suite before preparing a pull request that changes shared gameplay, scoring, navigation, or map logic.

## GitHub Pages

Map Hunt is a static site with `index.html` at the repository root, so it can be hosted with GitHub Pages without a build step. If Pages is enabled for the repository:

1. Open the repository's **Settings** on GitHub.
2. Open **Pages**.
3. Choose deployment from a branch.
4. Select the approved production branch and the repository root (`/`).
5. Save the setting and wait for GitHub to publish the site.

Only deploy reviewed and approved changes. This repository does not currently contain a GitHub Pages workflow file, so confirm the repository's Pages settings before relying on deployment.

## Project Documentation

- [Development rules](AGENTS.md)
- [Development history](CHANGELOG.md)
- [Development roadmap](ROADMAP.md)
- [Admin verification and pending results-service setup](docs/admin-verification.md)

The legacy `README.txt` is retained as historical prototype notes. This README is the current project guide.
