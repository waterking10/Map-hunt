# Admin verification before a student pilot

This checklist separates changes on the readiness pull-request branches from production setup and tests that still need to happen. Do not describe the branch as published until its approved merge and deployment have been checked.

## What is implemented on the review branches

- Local completed-map progress is separated by player and learning level. A matching-owner, matching-level `v2` record is retained and imported when no `v3` record exists. Name or class updates preserve progress. Damaged saved-run entries are filtered out without discarding valid completed maps.
- Every level ends a set after three different completed maps. **Start new practice** resets only that player's current level. A reload restores the completed set.
- Four original topographic images load from `assets/maps/` only when needed. Their bytes and calibration are unchanged; initial HTML is under 150 KB instead of approximately 26 MB.
- Guest entry and level selection precede account fields. Phone **View map** and **Answer question** buttons move between areas without shrinking the 490-pixel Level 3 map.
- The game explains local guest progress and signed-in submissions and gives clearer guidance when the school results service needs configuration.

The final integrated browser suite passed **116 tests, with 0 failures and 0 skipped tests**, on the review branch. It covers the existing gameplay and tutorials plus the new progress, loading, phone navigation, privacy and retry regressions. Fresh phone and desktop screenshots were inspected. Phone/touch coverage uses Chromium emulation.

Run the same suite with `npx playwright test --workers=2`. The pull request records the verification result. This does not establish that real Google OAuth, live result storage, physical phones or school-network loading have passed.

## Configuration already checked without reading student results

The configured Supabase project is `ngpptclhvqwomrsukqjf` (Map Hunt). Read-only checks found:

- Project status is `ACTIVE_HEALTHY`.
- Public auth settings return HTTP 200 and Google sign-in is enabled.
- `public.game_sessions` has RLS enabled.
- The live table lacks `attempt_id`, `user_id`, `student_email` and `score_verification`, all required by the current application payload.
- Its only RLS policy permits anonymous INSERT with `WITH CHECK true`; no authenticated INSERT policy exists.
- Both `anon` and `authenticated` have broad table grants. No SELECT policy was found; a SELECT grant alone does not establish public access to rows.

These checks explain why the current signed-in payload cannot be saved to the live table. They do not prove successful Google consent, redirect configuration or result retrieval. No production database changes or student-row reads were made for these checks.

## Production setup requiring owner approval

Review [supabase/harden_game_sessions.sql](../supabase/harden_game_sessions.sql) before applying it. It proposes to:

1. Keep RLS enabled and add the four missing fields. `user_id` references the Supabase account with delete cascading to its linked results; existing legacy rows are not assigned an owner automatically.
2. Add bounds for score, question count, accuracy, XP and gold. The constraint uses `NOT VALID`, so historical rows are not claimed to have been validated.
3. Add a unique index for non-null `(user_id, attempt_id)` pairs.
4. Remove the anonymous submission policy and revoke `anon`/`authenticated` table grants, then grant authenticated INSERT only.
5. Restrict new inserts to the signed-in user's ID, matching JWT email, `queenscollege.edu.bb` domain, a non-null attempt ID and `unverified_client` score status.

This does not add a teacher dashboard or student SELECT access. Authorised project administrators can inspect test results through Supabase; any future teacher-facing access needs a separately reviewed design.

The owner must approve this production schema/policy change. It removes anonymous inserts, so check any other results integrations before applying it. Apply the reviewed SQL only after approval, then rerun its configuration-only verification queries and inspect the columns and RLS status. Do not infer that a committed SQL file was deployed.

Relevant official guidance: [Supabase Data API grants and RLS](https://supabase.com/docs/guides/api/securing-your-api), [Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google), and [OAuth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

## Real school-account rehearsal after approved setup

Use an authorised school test account. Do not paste passwords, access tokens, browser storage exports or real student records into a pull request or chat.

1. Open the intended HTTPS site URL in a clean browser profile. Confirm that exact return URL is allowed in Supabase Auth configuration and that Google has the correct Supabase OAuth callback.
2. Select a level and **Sign in with Google**. The account owner completes consent and any required security checks. Verify return to Map Hunt, the correct school account status and populated name. Enter a clearly identified test class.
3. Select **Start Adventure**, then **Begin Expedition**. Complete every question normally; do not mark questions complete through the browser console. Record the level, map, score and question total shown by the game.
4. On results, confirm the service reports the result recorded. A browser-local restored result or a mocked test response is not evidence of backend storage.
5. In browser developer tools, inspect only this test player's `map-hunt-three-island-v3:<owner>:<level>` local record. Copy the completed run's `attemptId` and its owner UUID for the administrator's filtered check. Do not copy authentication storage or other players' records.
6. An authorised project administrator runs the following SELECT with those two test UUIDs. Keep the response private and compare map, curriculum level, test class, score, total and accuracy with the displayed result. Level 3 currently uses `learning_level = 'csec'` and identifies Level 3 in `map_name`.

```sql
select attempt_id, user_id, student_class, learning_level, map_name,
       score, total_questions, accuracy, xp, gold, score_verification,
       completed_at
from public.game_sessions
where attempt_id = '<TEST_ATTEMPT_UUID>'::uuid
  and user_id = '<TEST_ACCOUNT_UUID>'::uuid;
```

7. Expect exactly one matching row with `score_verification = 'unverified_client'`. This confirms retrieval by that administrator, not access by every teacher and not formal score validation.
8. Exercise a retry using the same attempt after a simulated lost response or transient failure in a controlled test. The branch recognises an already-recorded attempt only when the service returns code `23505` with the exact quoted `"game_sessions_user_attempt_idx"` constraint name. Expect the UI to recover and report the result recorded without creating another row; other conflicts must still show failure. Run this filtered count again; expect one, not two. This recovery needs a real-service test after the approved SQL is applied; mocked regression coverage does not establish that it works against production.

```sql
select count(*) as matching_test_attempts
from public.game_sessions
where attempt_id = '<TEST_ATTEMPT_UUID>'::uuid
  and user_id = '<TEST_ACCOUNT_UUID>'::uuid;
```

9. Refresh, return home, switch levels and switch back. Confirm the appropriate local totals remain. After three completed maps, confirm a completed set is restored and a fourth map cannot begin until **Start new practice** is selected.

## Guest and denied-submission checks

- Complete a guest map with and without a signed-in school session. Observe browser network requests: neither guest run should POST a result to `game_sessions`. Its notice must say the result stays in this browser.
- Use a non-school Google account and confirm the school-account route cannot start. Guest play must remain available.
- After applying the approved policy, run controlled backend checks for anonymous inserts, a school user submitting another user's ID, a mismatched email and a non-school identity. Each must be rejected. Use synthetic values and transaction rollback in an authorised test environment so failed checks cannot leave fabricated school results. A frontend restriction alone does not prove RLS enforcement.
- Test a normal valid school insert through the actual client as described above. Reading rows through the privileged SQL editor does not prove that the client's insert policy worked.
- Sign out or change accounts during an expedition and confirm the previous player's result is not uploaded under another account. Existing mocked automated coverage is useful regression evidence; repeat important boundaries during the live rehearsal.

## Privacy decisions the school must confirm

The application can substantiate these facts: guest progress remains local; people using the same browser profile share guest progress; signed-in submissions contain account ID, school email, displayed name, class, map, curriculum level, score, question total, accuracy, XP, gold and attempt ID, with a service completion timestamp. Starting new local practice does not delete submitted school records.

Before a student pilot, the owner or school must state:

- Which people have results-service access and who may review or export results.
- How long records are retained, how deletion/correction requests are handled and whom students should contact.
- How shared school devices are signed out or cleared between students.

Do not invent an access or retention policy, promise that only teachers can see data, or treat the absence of a documented retention period as proof that records are automatically deleted.

## School Wi-Fi and physical phones

1. On school Wi-Fi, use a fresh browser cache and measure the landing page before selecting any map. Confirm that no original topographic image is downloaded merely by entering the site.
2. Select a topographic map and confirm only the needed image loads. Record first-load time, transferred bytes, browser and device. Repeat with cache enabled. The HTML-size reduction is not a measured speed result.
3. On a physical phone, check portrait and landscape entry, **View map** and **Answer question**, the on-screen keyboard, answer submission, zoom/pan, ruler, protractor fine adjustments, grid enlargement and tutorial controls. The Level 3 map should retain its readable area; controls should not overlap or cause page-wide horizontal scrolling.
4. Check a desktop with mouse and keyboard. Confirm focus stays understandable after navigation and that map/answer shortcuts do not interfere with tools or tutorials.
5. Record passed, failed and untested items separately in the pull request. Merge and publication remain subject to owner approval, followed by a check of the public URL.
