# WP-11.2 design review 1: Arabic interface copy

Range: `f89bcb63..1fa9ce5a`. Reviewer: `design-reviewer`. The reviewer is read-only; this file records its report as returned.

**Verdict: CHANGES REQUIRED.**

Every key of `src/messages/ar.json` compared with `en.json` and the old Arabic; the Arabic block of `supabase/templates/sign-in-code.html` and `src/messages/arabic-style.test.ts` read; all 66 screenshots opened. The rewrite is mostly good: plain, close to speech, on the glossary (الكود, الناتج, تحقّق, اختبار). No cut-list or "Never" word is left (scanned with diacritics removed). Only shadda and the final-alif tanween remain. The ICU plural branches are correct.

## MAJOR

- **M1. The no-break space before "XP" was lost.** `lesson-checked-ar-375.png` breaks "حصلت على 10" from "XP.". Keys `catalog.coursePage.lessonXp`, `catalog.coursePage.xpEarned`, `profile.xpValue`, `workspace.completeFirst`. Commit 001e70da put U+00A0 there; the rewrite replaced it with a plain space. `en.json` still has it. Proposed: `{xp, number, latn}` + U+00A0 + `XP` in all four, and a test that a number placeholder before XP uses U+00A0 in both catalogs.
- **M2. `signIn.showGoogle` wraps with one word alone, and "على أي حال" is a calque** (a discourse marker, "anyway"). `sign-in-in-app-browser-ar-375.png`. Proposed: "اعرض الدخول بحساب Google مع ذلك".
- **M3. The email address is scrambled inside the Arabic sentence (existed before this WP).** All `sign-in-code-*` and `sign-in-code-rejected-*` screenshots: "إلى -screens-code-ar" then "0e1f5c1a6e82@example.test.". `src/features/auth/components/sign-in-view.tsx:273` interpolates `{email}` unisolated. DESIGN.md section 3: email fields are always left to right. Fix: `t.rich` with a tag drawn as `<bdi dir="ltr">`, in both catalogs.

## MINOR

| Key | Current | Proposed | Why |
|---|---|---|---|
| `workspace.notRun` | لم يشغّل بعد | لم تشغّله بعد | Unvowelled, reads as active with no object. Matches `lessonState.open`. |
| `workspace.pythonErrors.TypeError` | هذا الأمر لا يقبل هذا النوع من القيم، مثل جمع عدد مع نص. | نوع القيمة هنا لا يصلح لهذا الحساب، مثل جمع عدد مع نص. | "الأمر" is vague; الحساب as in `OverflowError`. |
| `workspace.errorHeading.input_ended` | …أكثر مما أعطيته | …أكثر مما وصله | English "than it got"; current text blames the learner. |
| `workspace.errorSuggestion.inputEndedInteractive` | …بعد أن أنهيت الإدخال. | …بعد انتهاء المدخلات. | Same drift; the English has no actor. |
| `workspace.completeAgain` | اكتمل الدرس. حصلت على نقاطه من XP أول مرة نجحت فيه. | اكتمل الدرس. حسبنا نقاط XP لهذا الدرس أول مرة نجحت فيه. | "نقاطه من XP" is awkward. |
| `workspace.noTests` | …فلا يجد «تحقّق» ما يشغّله. | …فلن يشغّل زر «تحقّق» شيئًا. | Inanimate subject, human verb. |
| `workspace.resetBody` | …زر «تراجع» يعيده. | …زر «تراجع» يعيد كودك. | Ambiguous pronoun. |
| `signIn.codeRejected` | هذا الرمز لم ينجح. … | لم يعمل هذا الرمز. … | لم ينجح is the failed-test label; a calque for a code. |
| `profile.currentStreak` | سلسلتك الحالية | السلسلة الحالية | Matches أطول سلسلة beside it. |
| `workspace.starting` | جاري تجهيز Python | جاري تشغيل Python | One verb for Python's start, as `failed` and `restarting`. |
| `system.errorPage.retry` | حاول مرة أخرى | إعادة المحاولة | Buttons use the verbal noun elsewhere. |
| `catalog.home.free` | مجاني. تبدأ بدون حساب. | مجاني، ولا تحتاج حسابًا لتبدأ. | Current reads as a rule; the English says none is needed. |
| `signIn.intro` | …على كل أجهزتك. ويمكنك أن تتعلم بدون حساب. | …على كل أجهزتك. يمكنك أن تتعلم بدون حساب. | و after a full stop reads as a run-on. |

## Judgement calls weighed (no change requested)

- **الكونسول for Console: accept.** الطرفية means terminal and is academy Arabic; الكونسول is what Saudi developers say. Recommend a `spec-change` adding Console = الكونسول to section 2.1 for WP-11.3.
- **جاري for progress states: accept.** جارٍ needs a tanween kasra, which section 2.2 bans; جاري is what Gulf readers see in most interfaces. Strict MSA wants جارٍ; that is the only cost.
- **تعذّر in 4 places: accept.** Only where no one is the actor; where "we" act, the copy uses لم نستطع.
- **علامة الشباك for #: accept.** The Gulf name; only an accessible name.

## Checked and correct

- Plural branches: few ثوان without tanween; many ثانية; حرفان after أقصى طول; حرفين, سطرين, ثانيتين after بعد, حتى, أكثر من; في فصلين.
- No em dash, no exclamation mark; Western digits.
- The email's Arabic block reads well and keeps the English meaning.
- Other line breaks are natural, nothing truncated: home lede at 375, sign-in intro, notices, dialog, Python-failed notice, untranslated notice; legal pages show the Arabic note above the English text.

## Not verified

- No description on the branch yet (Delivery Gate, 2.3 grep, changed-string table, axe results).
- The unit test was not run by the reviewer.
- `supabase/seed.sql:148` still has "الشيفرة" (WP-11.3).

## Screenshots reviewed

All 66 in `docs/reports/screens/WP-11.2/`: home, courses, courses-progress, course, course-progress, lesson, lesson-checked, lesson-failed, lesson-python-failed, lesson-untranslated, profile, profile-empty, profile-delete-question, sign-in, sign-in-code, sign-in-code-rejected, sign-in-google-failed, sign-in-in-app-browser, error, not-found, privacy, terms; each `-ar-` at 375, 768 and 1280.
