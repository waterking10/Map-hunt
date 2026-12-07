# Roadmap

## Admin readiness — awaiting review and publication

The readiness changes below are implemented on review branches. They are not marked completed on main or released. Automated test totals belong in the pull request after the integrated checks finish.

- Preserve completed maps by player and level, with matching-owner/level legacy migration and progress retained after name or class updates.
- Stop all levels after three completed maps, restore completed sets and offer an explicit **Start new practice** action.
- Load four unchanged topographic image assets on demand; reduce initial HTML from approximately 26 MB to under 150 KB. Measure real loading separately.
- Place levels and guest entry before account fields and provide sticky phone navigation between the full-size map and answer controls.
- Explain local guest progress, signed-in data submission and shared-browser considerations; distinguish a results-service setup failure from other save errors.

Still required before a student pilot:

- Obtain owner approval for the reviewed results-service SQL. Live metadata checks confirmed the required four columns and authenticated insert policy are absent; no production change has been applied in this work.
- Verify real school Google sign-in, a normally completed map, recorded result retrieval, duplicate retry behaviour and denied unauthorised submissions.
- Confirm who may access school results and the retention/deletion policy.
- Check physical phones and school Wi-Fi. Follow [the admin verification checklist](docs/admin-verification.md).

## Completed

- Embedded lightweight, reproducible gameplay tutorials for the five main calculation and grid-reference skills.
- Refined tutorial pacing, close-up map framing, instruction pauses, and mobile-readable captions for all five gameplay tutorials.
- Progressive, data-derived hints for grid references, directions, bearings, distance, gradient, and topographic-map questions.

## Future considerations

- Gather classroom feedback on which fourth-level clues best support independent work.
- Consider teacher-configurable hint wording and optional analytics without changing student scores.
- Gather classroom feedback on tutorial pacing, captions, and preferred mobile playback size.
# Map Hunt Development Roadmap

The completed sections below reflect features verified on the repository's main branch. The readiness work listed above remains separate until approved, merged and published.

## Completed

### Gameplay and learning

- Guest play for all three learning levels without sign-in, with separate local guest/account progress and guest results excluded from school submissions.
- Level 1 island practice, Level 2 mixed island/topographic practice, and Level 3 topographic-only practice.
- Level 3 includes 36 source-checked CSEC-style questions across the original Marigot, Savanna-la-Mar and Speightstown sheets, with completed-set restoration and repeat practice.
- Six adventure maps and four original survey sheets.
- Four-figure and six-figure grid-reference questions.
- Compass-direction, bearing, scaled-distance, gradient, and topographic-evidence questions.
- Progressive three-attempt feedback: retry guidance, a question-specific hint, and later answer guidance.
- Four-stage, data-derived hints for grid references, directions, bearings, distance, gradient, and topographic-map questions.
- A three-island challenge with score, accuracy, XP, gold, and participation progress.

### Tools and tutorials

- Clickable grid-square selection and a magnified tenths grid for six-figure references.
- In-game skill lessons for map keys, grid references, bearings, distance, gradient, and topographic interpretation.
- A draggable and rotatable virtual ruler.
- A movable 360° protractor with a directly draggable red line and endpoint, one-degree mouse/touch adjustments, keyboard access, and no separate angle slider.
- A refreshed bearings tutorial demonstrating direct dragging and fully reachable controls in the compact phone map.
- Automatic muted tutorial playback, replay and pause controls, larger captions, closer map views and 6.5-second instruction holds across all five lessons.
- Dedicated practice examples checked against all 134 scored questions, with independent example tests and decoded media verification.
- Zoom, pan, and reset controls for original topographic sheets.
- Optional Level 3 ruler, protractor, six-figure map-cell enlargement and key controls calibrated to each sheet's kilometre grid and verified height units, with mouse, touch and keyboard support.
- Six on-demand Level 3 tutorials with distinct examples checked against all 170 scored questions, readable captions, instruction holds and original-height close-ups.
- Numbered question navigation for revisiting unfinished work.

### Interface, reliability, and workflow

- Responsive breakpoints for phone-sized and desktop layouts.
- Pointer-based dragging for interactive geography tools.
- Browser storage for three-island challenge progress.
- Completed-island result submission with visible save status and retry guidance.
- Email-based problem reporting.
- Automated Playwright coverage for all adventure maps, all three learning modes, survey sheets, question outcomes, scoring, and the three-map challenges.
- Repository-wide development documentation and review rules.

## In Progress

Admin-readiness integration, pull-request review and the remaining live account checks are in progress; see the readiness section above. Production results-service changes require owner approval.

## Planned

### Mobile gameplay

- Audit and improve phone layouts, touch target sizes, and tool positioning while preserving desktop behavior.
- Check for overlapping controls and horizontal scrolling across representative mobile widths.
- Expand automated or repeatable responsive-layout checks where practical.

### Hints and learning

- Gather classroom feedback on which fourth-level clues best support independent work.
- Consider teacher-configurable hint wording and optional analytics without changing student scores.
- Simplify lengthy geography notes without removing essential concepts.
- Improve student-facing feedback and error messages where usability testing identifies confusion.
- Evaluate whether the existing six-figure grid-selection banner and lesson need additional persistent instructions.

### Geography tools

- Improve ruler, protractor, and map-tool integration and positioning on small screens.
- Preserve calibrated measurements, bearing conventions, and accepted tolerances during tool changes.

### Tutorials

- Gather classroom feedback on tutorial pace, caption size and close-up views.
- Consider additional tutorials for skills beyond the existing five worked examples.
- Make instructional resources easy to reopen during gameplay.

### Interface and communication

- Review the current email-based developer contact and problem-reporting experience.
- Continue improving accessibility, keyboard use, touch interactions, and readable instructions.

### Security and performance

- Review client-side data handling and the result-submission service, including authorization and database policies.
- Address only verified vulnerabilities and add regression checks for each fix.
- Measure loading and runtime performance on school Wi-Fi and physical phones. The readiness branch reduces the initial HTML by loading unchanged map assets on demand; file-size reduction alone does not establish real loading speed.
- Expand automated coverage for responsive layout, accessibility, failure handling, and external-service boundaries.

## Future Ideas

- Additional curriculum-aligned geography exercises and map sources.
- Teacher-facing progress summaries that minimize student-data collection.
- Optional practice modes focused on one geography skill at a time.
- Further proposals should include educational value, privacy impact, maintenance cost, and a verification plan.
