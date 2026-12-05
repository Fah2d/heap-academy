# WP-11.3 design review 1

Reviewer: `design-reviewer`, on `596ae0d5..9e90c2b0` and the screens in `docs/reports/screens/WP-11.3/`. Verdict: CHANGES REQUIRED. antislop active: during (global preference).

The Arabic passes every mechanical rule. The migration, the seed and the lesson files carry the same Arabic. Every code span, code block and output sample matches the English byte for byte, as do the hint counts. The prose has no em dashes, no exclamation marks, no Eastern digits, and no diacritics other than shadda and tanween on a final alif. Number agreement is correct throughout (12 رفًا، 30 كتابًا، 24 تمرة، الفواكه الثلاث، ثلاث كتل). The terms match `src/messages/ar.json`: كود البداية، علامة تنصيص، الناتج، تلميح، اختبار. The screenshots show no right-to-left problem with inline code or Latin words. One sentence in the first lesson loses its meaning. The rest are small wording fixes.

## MAJOR

**1. The first lesson calls text "text", so it never introduces the term.** `01-say-something/01-print-a-message.json`, `instructions_md_ar` (also in the migration and the seed). The English introduces a term: "Python calls text in quotes a **string**". In the Arabic, both "text" and "string" are نص, so the sentence goes in a circle. The first sentence also uses a passive (يوضع) where the rules ask for an imperative.
- Current: `تعرض `print()` سطرًا من النص. يوضع النص بين علامتي تنصيص. والنص بين علامتي التنصيص تسمّيه Python **نصًا** (string).`
- Proposed: `تعرض `print()` سطرًا من الكلام. ضع الكلام بين علامتي تنصيص. والكلام بين علامتي التنصيص تسمّيه Python **نصًا** (string).`

## MINOR

2. The task sentence can be read as "you print" or "you return". `07-reuse/02-function-parameters.json`: `تطبع سطرًا واحدًا مثل هذا:` to `الدالة تطبع سطرًا واحدًا مثل هذا:`. `07-reuse/03-return-a-value.json`: `ترجع مساحة المستطيل` to `الدالة ترجع مساحة المستطيل`.
3. A variable is feminine here and masculine elsewhere. `04-decide/01-compare-values.json`: `عندما تكون `temperature` تساوي `35` أو أكثر` to `عندما تكون قيمة `temperature` هي `35` أو أكثر`.
4. f-string is masculine in one hint and feminine in another. `07-reuse/02-function-parameters.json`, `hints_ar[1]`: `فيها المعاملان` to `فيه المعاملان`.
5. "A score passes" is word for word, and درجة 35 for a temperature reads like an exam score. `04-decide/02-if-and-else.json`: `درجة 72 تنجح` to `الدرجة 72 ناجحة`, the same for 50, `درجة 31 تطبع `Try again`` to `الدرجة 31 تطبع `Try again``. `04-decide/01-compare-values.json`: `درجة 35 تعتبر حارة` to `35 درجة تعتبر حارة`.
6. The elif list uses different patterns: `- `Cool` لأقل من 20` to `- `Cool` أقل من 20`.
7. Phrasing that reads as translated: `هناك ثلاث نتائج، فأنت تحتاج ثلاث كتل.` to `النتائج ثلاث، فتحتاج ثلاث كتل.`; `ويمكنك أن تبني مجموعًا وأنت تمرّ عليها.` to `ويمكنك أن تحسب المجموع وأنت تمرّ عليها.`; `اطبع كل عدد خطوات في سطر.` to `اطبع كل رقم في القائمة في سطر.`; `## ملاحظات للناس` to `## ملاحظات لمن يقرأ الكود`; `كل سطر يكون مثل `5 x 1 = 5`.` to `كل سطر بهذا الشكل: `5 x 1 = 5`.`
8. Small changes in meaning: `الحلقة تكتب لك الأسطر العشرة كلها.` to `تستطيع الحلقة أن تكتب لك الأسطر العشرة كلها.`; `السطر الأوسط وحده يصير تعليقًا.` to `السطر الأوسط وحده يجب أن يكون تعليقًا.`; `اقرأ البداية بـ `int()`` to `اقرأ رقم البداية بـ `int()``.
9. "Loop over" has two translations: `كرّر على `range(1, 11)`` to `مرّ على `range(1, 11)` بحلقة`; `كرّر على `steps`` to `مرّ على `steps` بحلقة`.
10. The course outcomes use stiff wording: `قراءة ما يكتبه الشخص والحساب به` to `قراءة ما يكتبه الشخص واستخدامه في الحساب`; `الاختيار بين أكثر من تصرّف بالشروط` to `جعل البرنامج يختار ما يفعله بالشروط`.
11. The seed's sample lesson `say-hello-by-name` words the same English differently from `03-ask-and-calculate/01-ask-a-question.json`: title `سلّم على شخص باسمه`, heading `## اسأل ثم أجب`, test name `يحيّي سارة باسمها`. Use the content lesson's wording in all three.
12. Rendering: the space after an inline code span that ends in a space disappears (`Temperature: ` touches واطبع in `lesson-more-choices-with-elif-ar-1280.png`). English has the same problem. Not in this package's files; one fix would be `white-space: break-spaces` on inline `code`.

## Not covered, and out of scope

- No screenshot shows the Tests tab or an opened hint, so Arabic test names that start with code or digits are not verified on screen. Add a screenshot of the Tests tab on `return-a-value`.
- Interface strings (WP-11.2): the output panel is الكونسول at 1280 and الناتج at 375, and the glossary says الناتج. نسخ الكود sits under the expected-output sample.

## What the implementer did (`84b74504`)

- 1 to 9 and 11: applied as proposed in `84b74504`, in the files, the migration and the seed; the e2e expectations follow the seed's new wording.
- 10 (outcomes): not applied in `84b74504`, though this note first said it was. The script that writes the course file let the old `outcomes_ar` overwrite the new one. Design review 2 caught it; applied in the next commit.
- 12 and the WP-11.2 interface strings: outside this package's files; listed in the description for the owner.
- Tests tab: `e2e/python-basics-arabic-journey.spec.ts` checks `return-a-value` with its solution and captures `lesson-return-a-value-checked-ar` at 375 and 1280 px.
