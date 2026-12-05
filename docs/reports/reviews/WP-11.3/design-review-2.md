# WP-11.3 design review 2

Reviewer: `design-reviewer`, on `84b74504` and the screens on disk at the time (taken at 21:04, before that commit). Verdict: CHANGES REQUIRED. antislop active: during (global preference).

Ten of the eleven fixes from review 1 are in. Finding 10, the course outcomes, was not made, even though the response at the end of `design-review-1.md` said "1 to 11: applied as proposed". All eight screenshots on disk were taken before the fix commit and still show the old Arabic. Read again from the top, the rest of the course is plain, short and close to the English. Only small wording points remain.

## What I checked

- Fixes 1 to 9 and 11 are in the lesson files, the migration and the seed with the proposed wording. Old phrases such as يوضع النص، تنجح، لأقل من، كرّر على، يحيّي and فيها المعاملان appear nowhere in `content/`, `supabase/`, `e2e/` or `src/messages/`. One exception, outside this package: `src/messages/gallery.ts` `previewHeadingAr` still reads "اسأل ثم أجب".
- Migration: every Arabic string in the 21 lesson files and `course.json` is also in the migration (0 missing). The seed's three content lessons and its `say-hello-by-name` lesson match the content wording.
- Code: every code block and inline code span in `instructions_md_ar`, the hints and the test names matches the English (0 differences).
- Hints: every test with an English hint has an Arabic one, and none has an Arabic hint alone.
- Banned characters: no em dashes, exclamation marks, question marks or Eastern digits in the prose. The only marks are shadda and tanween on a final alif.
- Words to cut (2.1, 2.2): none. A plain grep for قم ب matches inside الرقم بين, which is a false hit; check which pattern the description's grep used.

## MAJOR

1. Fix 10 was not made, and the response says it was. `content/python-basics/course.json` `outcomes_ar[1]` (`قراءة ما يكتبه الشخص والحساب به` to `قراءة ما يكتبه الشخص واستخدامه في الحساب`) and `outcomes_ar[2]` (`الاختيار بين أكثر من تصرّف بالشروط` to `جعل البرنامج يختار ما يفعله بالشروط`), and the same array in the migration. Correct the line in `design-review-1.md`.
2. The screenshots do not show the fixed content, and the Tests tab screenshots are missing. Recapture, look at them, and point the description at the new files.

## MINOR

3. `04-decide/02-if-and-else.json`, test `low-score`: `الدرجة 31 تطبع `Try again`` to `الدرجة 31 تعطي `Try again``.
4. `06-collect/03-loop-over-a-list.json`: `اطبع كل رقم في القائمة في سطر.` to `اطبع كل رقم من القائمة في سطر.`; test `steps-and-total`: `يطبع كل عدد ثم `Total: 1000`` to `يطبع كل رقم ثم `Total: 1000``.
5. `07-reuse/03-return-a-value.json`: `أما `print()` فتعرض النص فقط. ولا ترجع شيئًا.` to `أما `print()` فتعرض النص فقط، ولا ترجع شيئًا.`
6. `course.json`, chapter 6 `title_ar`: `اجمع` reads as "add up"; to `اجمع القيم في قائمة`.
7. `05-repeat/01-for-loops.json`: "It stops before the last number" is unclear in both languages (the last number of 1, 2, 3 is 3; `range(1, 4)` stops before 4). Change both or leave both.

## Not in this package (carried from review 1)

- The output panel tab says الكونسول at 1280 and الناتج at 375.
- The space after an inline code span that ends in a space disappears.
- `src/messages/gallery.ts` `previewHeadingAr` still says "اسأل ثم أجب".

Inline code in right-to-left text renders correctly: `src/ui/base.css` lines 125 and 126 isolate it as left-to-right.

## What the implementer did (`a3d17523`)

- 1: applied; the cause was the course-file script, now fixed. The note in `design-review-1.md` is corrected.
- 3 to 6: applied as proposed, in the files and the migration.
- 7: left as it is in both languages. The English is the owner's text and this package translates it; the Arabic keeps its meaning (section 2.2). Listed for the owner.
- 2: screens recaptured after `a3d17523` by `e2e/python-basics-arabic-journey.spec.ts`; see the description.
- Out of scope items: listed for the owner in the description.
