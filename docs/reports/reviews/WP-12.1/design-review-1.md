# Design review 1: WP-12.1 profile picture and name

**CHANGES REQUIRED**

Branch `wp/12.1-profile-picture`, commits `6685c947..bff88991`. I compared the screenshots with `DESIGN.md` revision 3, plan 12 section 4, `03-experience.md` sections 5.5, 8, 9 and 10.9, plan 11 section 2, and the antislop checklist.

The visual work fits `DESIGN.md`:
- **Avatar sizes and tokens match the new section 4.5 row.** The circles are 28 px in the header, 96 px on the profile and 192 px while placing (`tokens.css` `--spacing-avatar`, `-lg`, `-crop`). The initial is 600, `--text` on `--surface-3`. The placing circle has a 1 px `--border-field` border.
- **One accent.** Amber appears only on Save picture, the current-page bar, the progress bar and links.
- **No generated imagery.** The initial is the default picture by the owner's decision. There is no illustration, shadow or gradient. The test images are flat geometric patterns, not people.
- **RTL mirrors correctly.** The avatar sits at the inline start on the profile and in the header, and the Arabic initial "ن" renders whole.
- **Header behaves as planned.** The name is cut with an ellipsis at 160 px and hidden under 640 px. At 375 px the avatar-only link is about 44 px wide. The two-row header at 375 px is older than this change (`WP-11.2/profile-ar-375.png` has it too), so it is not a regression.
- **Privacy line matches plan section 5** (`src/messages/legal.ts:82`).

Three problems stop approval: focus is lost when the placing step opens, the plan's "failed, old picture kept" state has no screenshot, and the pull request has no Delivery Gate report yet.

## Findings

### MAJOR 1: Focus is lost when the placing step opens
- **Where:** `picture-placing-{375,768,1280}.png`; `src/features/profile/components/profile-picture.tsx:174`, `:282-310`, `:320-331`.
- **What is wrong:** Picking a file sets `placing`. That removes the whole picture group, including Change picture, the button that had focus. Nothing moves focus into the new step: the circle region has `tabIndex={0}` but nothing focuses it. Keyboard and screen reader users land on `<body>`. Nothing tells them the step opened, or that the circle takes arrow keys.
- **Why the tests pass:** they focus the region by hand (`e2e/profile-picture-journey.spec.ts:221`, `profile-picture.test.tsx:153`).
- **Fix:** When `placing` becomes non-null, move focus to the circle region. Its label "Place your picture" and its description (the help text) are then read out, and arrows work at once. Add an assertion in the unit test and in the e2e test that the region has focus after a file is picked, with no manual `.focus()`. Optional: give the region `aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"`.

### MAJOR 2: The plan's "failed, old picture kept" state has no screenshot
- **Where:** `picture-failed-{375,768,1280}.png`; `e2e/profile-gallery.spec.ts:271`; `profile-picture.tsx:83`.
- **What is wrong:** Plan section 4 lists the state as "failed (old picture kept)". The gallery's sample learner has no picture, so the failed screenshots show the initial "S" and the shorter `pictureFailed` text. The message for this state, "We could not save your picture. Your old picture is still there. Try again." (`pictureFailedKept`), appears in no screenshot. Neither does the layout of an existing picture beside a placing circle with an error under it. Only the unit test covers it (`profile-picture.test.tsx:234`).
- **Fix:** Photograph the state at 375, 768 and 1280 with a picture in place. One way is a gallery outcome where the first save succeeds and later saves fail, using the geometric `QUARTERS` file, which is not a person. The other is a journey step on the local stack that saves a picture and then makes the second `updateAvatar` fail. The notice must read `pictureFailedKept`.

### MAJOR 3: The Delivery Gate report is missing from the pull request
- **Where:** `docs/reports/pull-requests/wp/12.1-profile-picture.md`.
- **What is wrong:** The description still has `__WHAT__`, `__EVIDENCE__` and `__END__` placeholders and no antislop Delivery Gate report. `CLAUDE.md` rule 5 requires one in every interface pull request. I could not check it line by line against the screenshots, which is part of this review.
- **Fix:** Write the four-block gate with evidence for each line. Then ask for a second design review so each line can be checked against the screenshots. Some lines must reflect MAJOR 1 until it is fixed: R-32 (keyboard and focus), R-39 (accessibility semantics) and C-4 (works without a mouse).

### MINOR 1: The name editor and the picture controls run together, and two primary buttons can show
- **Where:** `WP-8.2/profile-name-error-{375,1280}.png`; `profile-picture.tsx:280-310`; `display-name.tsx:103-110`.
- **What is wrong:**
  - While the name is being edited, Change picture sits 12 px under Save name and Cancel, the same gap as inside the form. It reads as a third button of the name form.
  - A learner can open both editors at once: Change name, then Change picture. Save name and Save picture then both show amber, against "Primary button: one per screen" (`DESIGN.md` 4.5).
- **Fix:** Hide the picture controls while the name form is open, and Change name while placing. Or give the name form and the picture group clearly separate rows with `--spacing-5` between them.

### MINOR 2: At 375 px the controls stack three rows deep next to the circle
- **Where:** `profile-picture-en-375.png`, `picture-saved-375.png`.
- **What is wrong:** With a picture, the column beside the 96 px circle holds Change name, then Change picture, then a borderless Remove picture alone on a third row. Remove picture then looks loose rather than paired with Change picture. At 1280 px the two button rows also start at different points, so the edges are uneven.
- **Fix:** Under 640 px, put the picture group on its own full-width row below the avatar and name, so Change picture and Remove picture sit side by side. This is a layout change only.

### MINOR 3: "Try again in an hour" is not accurate
- **Where:** `picture-rate-limited-*.png`; `src/messages/en.json:173`, `ar.json:173`; `supabase/migrations/20261206090000_avatars.sql:100`.
- **What is wrong:** The counter window is `date_trunc('hour', now())`, a clock hour. The limit resets at the top of the next hour, which may be one minute away. Section 9 says numbers shown to learners are real. "Many times" also hides the real limit, which is 10.
- **Fix:** For example: "You can change your picture 10 times an hour. Try again when the next hour starts." Arabic, for example: "يمكنك تغيير صورتك 10 مرات في الساعة. حاول مع بداية الساعة القادمة."

### MINOR 4: The English remove dialog reads as if the picture is already gone
- **Where:** `picture-remove-dialog-*.png`; `en.json:176`.
- **What is wrong:** "Your picture is deleted, and the first letter of your name shows in its place." is present-tense passive. Asked before the action, it sounds already done, and no one does the deleting (antislop-copywriting, actorless passive). The Arabic uses the future with "we" ("سنحذف صورتك"), so the two languages also differ.
- **Fix:** "We will delete your picture, and the first letter of your name will show in its place."

### MINOR 5: One Arabic phrase reads as translated
- **Where:** `ar.json:170`, "لا نستطيع استخدام هذا الملف كصورة".
- **What is wrong:** "كصورة" copies the English "as a picture" (plan 11 section 2.2: write it, do not translate it).
- **Fix:** For example, "هذا الملف ليس صورة نستطيع استخدامها. اختر صورة PNG أو JPEG أو WebP."

### MINOR 6: No Arabic screenshot of any picture state
- **Where:** gallery screens (English only).
- **What is wrong:** The profile and header are shown in Arabic, but the placing step, a notice and the remove dialog are not. That means no screenshot shows these strings wrapping right to left: `placeHelp`, `pictureRateLimited`, `removeBody`, and "10 MB." at the end of an Arabic sentence.
- **Fix:** Add `/ar` captures of placing, one error notice and the remove dialog, at 375 and 1280.

### MINOR 7: Some states the code renders have no screenshot
- **Where:** `profile-picture.tsx:75`, `:81`, `:265`, `:298`.
- **What is wrong:** Four states are rendered but not shown: removing (the pending "Removing" button), removal failed (`removeFailed`), the server's too-large refusal (`pictureTooDetailed`) and signed out (`pictureSignedOut`). Unit tests cover them, and they use the same Notice, so the risk is low.
- **Fix:** Capture at least removing and removal failed, the two that belong to the remove flow.

## Checked with no finding
- **Contrast:**
  - Help text: `--text-dim` on `--bg`, 7.27.
  - Remove picture: `--text-muted`, 10.22.
  - "Error:" and "Done:" labels: `--danger` 6.15 and `--success` 9.18 on `--surface`.
  - Disabled Saving and Cancel: exempt, and they keep the `--border` outline.
- **Focus ring:** comes from the global `:focus-visible` in `src/ui/base.css:115`, so the circle region and the new buttons get the 2 px amber ring. No screenshot shows keyboard focus. The saved and removed screens follow a mouse click, so no ring shows there, which is expected.
- **Notice:** the kind is a word in `--danger` or `--success` with no icon, as section 4.5 says. "Done" matches the existing `successLabel`.
- **Copy:** no em dashes, buzzwords or exclamation marks. Buttons name their action: Change picture, Remove picture, Save picture. Plan 11 glossary and cut list respected; "حذف" and "تغيير" are used consistently.
- **Header link name:** read from its content as "{name}, Profile", so the shown name comes first (WCAG 2.5.3). The `<bdi>` keeps a right-to-left name in order on an English page.
- **Section 10.9 Never list:** no item present.
- **Outside this package:** `DESIGN.md` revision 3 is still marked "Signed: awaiting the owner" (since WP-10.1). It is not a finding against WP-12.1, but rule 5 still depends on it.

## Screenshots looked at
`docs/reports/screens/WP-12.1/`:
- profile-initial-en-1280, profile-initial-en-375, profile-picture-en-1280, profile-picture-en-375
- profile-initial-ar-1280, profile-initial-ar-375, profile-picture-ar-1280, profile-picture-ar-375
- header-initial-en-1280, header-initial-en-375, header-picture-en-1280, header-picture-en-375
- header-initial-ar-1280, header-initial-ar-375, header-picture-ar-1280, header-picture-ar-375
- picture-placing-375, -768, -1280
- picture-saving-375, -768, -1280
- picture-saved-375, -768, -1280
- picture-remove-dialog-375, -768, -1280
- picture-removed-375, -768, -1280
- picture-failed-375, -768, -1280
- picture-rate-limited-375, -1280
- picture-not-an-image-375, -1280
- picture-too-large-375, -1280

`docs/reports/screens/WP-8.2/`:
- profile-filled-375, profile-filled-1280
- profile-name-error-375, profile-name-error-1280
- profile-empty-375, profile-could-not-load-375

For comparison:
- `docs/reports/screens/WP-11.2/profile-ar-375.png`
- `WP-8.2/profile-filled-375.png` at base `1f04c157`, extracted to `/tmp/wp121-old/`

Not opened: picture-rate-limited-768, picture-not-an-image-768, picture-too-large-768, and the other WP-8.2 delete-flow screens, which changed only by a few bytes.
