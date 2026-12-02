# Changelog

## Unreleased

- Named the three learning modes Level 1, Level 2 and Level 3 across selection, question badges, results and tutorials, while retaining saved-progress identifiers.
- Added Level 3, a separate topographic-only mode with 36 CSEC-style questions across Marigot, Savanna-la-Mar and Speightstown.
- Added optional calibrated rulers, directly draggable protractors, original-image six-figure grid enlargements and key navigation, with student-controlled tool buttons.
- Kept tools aligned with the topographic map during pan, zoom and resizing, used each sheet's verified units, and converted Marigot heights from feet for gradient work.
- Added separate on-demand topographic tutorials and retained guest/account result separation for the new mode.
- Added **Play as guest** for both learning levels without Google sign-in, a name, or a class, while retaining the existing school sign-in route.
- Kept guest scores and completed-island progress in the browser, separate from each school account, and prevented guest expeditions from submitting school results.
- Added guest result notices and a **Use school account** action for signed-in students returning from guest play.
- Started lesson videos automatically with muted inline playback, native controls, replay and a manual Play fallback when the browser blocks autoplay.
- Stopped and unloaded tutorial playback when students change or leave a lesson, widened the responsive player, and kept paused browser controls clear of instruction captions.
- Reworked tutorial pacing and framing with slower movements, longer key-instruction pauses, larger captions and closer map views.
- Checked dedicated training examples against scored questions across every island and both learning levels, including relevant topographic answers.
- Replaced the protractor's separate angle slider with direct dragging of the red sighting line or endpoint, including one-degree mouse and touch adjustments.
- Preserved independent protractor-body movement and added keyboard control and accessible angle values directly on the red line.
- Kept the full protractor and its endpoint handle reachable inside the compact phone map.
- Refreshed the bearings tutorial recording, preview, and capture script to demonstrate direct line dragging.
- Added phone and desktop regression coverage for protractor dragging, fine adjustments, cancellation, and keyboard access.
- Updated browser-test fixtures to keep sign-in mocked and follow the game's automatic question advancement without competing manual Next clicks.
- Added five instructional gameplay videos to the existing notes for four-figure grids, six-figure grids, distance, bearings, and gradient.
- Added responsive native video controls, a replay action, and text alternatives without changing the existing lesson text.
- Added a reproducible Playwright capture workflow using the real Map Hunt map, expanded grid, ruler, and protractor controls.
- Refined all tutorial recordings with close map framing, larger contextual captions, focused highlights and instructional reading pauses.
- Added dedicated unscored training examples so tutorial answers do not expose scored question answers.
- Expanded the four-figure tutorial to mark the bottom-left corner, left easting line, and bottom northing line in sequence.
- Added four-stage, question-specific hints for every supported geography question type.
- Kept earlier hints visible and reset hint progress for each new island expedition.
- Added accessible hint status text and touch-friendly controls for phone and desktop layouts.
- Documented hint use and confirmed that requesting hints does not change scoring.
This file records verified repository changes. The project currently has no Git tags or documented published release dates, so version numbers and release dates are intentionally omitted.

## Unreleased

### Added

- Repository-wide development, testing, documentation, security, accessibility, and pull-request rules.
- A current project guide and development roadmap.
- Four-stage, question-specific hints for every supported geography question type.
- Accessible hint status text and touch-friendly controls for phone and desktop layouts.

### Changed

- Expanded project documentation to reflect the verified game, controls, browser tests, and local setup.
- Kept earlier hints visible while students work and reset hint progress for each new island expedition.
- Documented that requesting hints does not change scoring.

### Fixed

- No verified fixes in this documentation-only change.

### Security

- Added permanent instructions requiring secure development, privacy review, vulnerability reporting, and verification of security fixes.

## Previous Releases

No tagged or dated releases are recorded in the repository. The following unversioned history is supported by Git commits:

- Added the initial Map Hunt browser prototype and later expanded its gameplay and instructional content.
- Added original topographic-map PDF and image assets for Dominica—Marigot, Savanna-la-Mar, and Speightstown.
- Added repository-level Codex development rules.
- Added Playwright browser tests covering Third Form, CSEC, map-specific questions, scoring, maps, survey sheets, and the three-island challenge.
- Improved completed-island result saving and replaced the earlier Google Forms result-reporting flow with direct result submission and email-based problem reporting.
