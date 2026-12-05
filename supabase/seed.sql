-- Seed data for the local and staging databases only, never production
-- (.claude/rules/database.md). One sample course: the example lesson of
-- docs/spec/04-content-system.md section 7, then the first three lessons of
-- content/python-basics in a second chapter, each saved through save_lesson
-- as a validated lesson so the publish rule holds.
--
-- Arabic (docs/spec/10-redesign-plan.md section 4.2,
-- docs/spec/11-arabic-and-catalog-plan.md section 4): the course, both
-- chapters and every lesson have their Arabic texts, so every Arabic page
-- has real content. The three content lessons carry the Arabic of their
-- content files, test case names and hints included; their code is not
-- translated. A lesson with no Arabic, or a hint with none, is made by the
-- journey that needs it (e2e/stack-course.ts). The English of the three
-- content lessons is the content files' own. The example lesson's code
-- block is fenced, as docs/spec/04-content-system.md section 7 has it
-- (indented blocks are not in the renderer's allowlist, so they showed as a
-- paragraph).
--
-- The deploy workflow runs it on staging with the migrations
-- (scripts/apply-migrations.sh --include-seed). The CLI records the file's
-- hash and runs it once; when the file changes it only records the new hash.
-- So a change reaches staging only after the sample rows and the file's row
-- in supabase_migrations.seed_files are removed by hand. It also does nothing
-- when the sample course already exists.

do $seed$
begin
  if exists (select 1 from public.courses where id = '5eed0000-0000-4000-8000-000000000001') then
    return;
  end if;

insert into public.courses (id, slug, title, summary, title_ar, summary_ar) values (
  '5eed0000-0000-4000-8000-000000000001',
  'sample-course',
  'Sample course',
  'A sample course for the local and staging databases.',
  'دورة نموذجية',
  'دورة نموذجية لقاعدة البيانات المحلية ولبيئة التجربة قبل النشر.'
);

-- The announced courses Machine Learning and Java come from migration
-- 20261205100000_announced_courses.sql, which runs before this file and
-- puts them after every course that existed then: on an empty database, at
-- the first places. They move after the sample course
-- (docs/spec/11-arabic-and-catalog-plan.md section 5.2).
update public.courses set position = position + 1 where announced;

insert into public.chapters (id, course_id, title, position, title_ar) values (
  '5eed0000-0000-4000-8000-000000000002',
  '5eed0000-0000-4000-8000-000000000001',
  'Input and output',
  0,
  'المدخلات والناتج'
), (
  '5eed0000-0000-4000-8000-000000000004',
  '5eed0000-0000-4000-8000-000000000001',
  'Print text',
  1,
  'اطبع نصًا'
);

insert into public.lessons (id, course_id, chapter_id, slug, title, title_ar, instructions_md_ar)
values (
  '5eed0000-0000-4000-8000-000000000003',
  '5eed0000-0000-4000-8000-000000000001',
  '5eed0000-0000-4000-8000-000000000002',
  'say-hello-by-name',
  'Say hello by name',
  'سلّم على الشخص باسمه',
  $md$## اسأل ثم ردّ

تنتظر `input()` حتى يكتب الشخص شيئًا، ثم تعطيك ما كتبه.

```python
name = input("What is your name? ")
print("Hello, " + name + "!")
```

## مهمتك

اسأل عن الاسم، ثم اطبع تحية تستخدمه.
$md$
);

perform public.save_lesson(
  '5eed0000-0000-4000-8000-000000000003',
  (select updated_at from public.lessons where id = '5eed0000-0000-4000-8000-000000000003'),
  '5eed0000-0000-4000-8000-000000000002',
  'say-hello-by-name',
  'Say hello by name',
  0,
  10,
  $md$## Ask, then answer

`input()` waits for the person to type something, and gives you what they typed.

```python
name = input("What is your name? ")
print("Hello, " + name + "!")
```

## Your task

Ask for a name. Then print a greeting that uses it.
$md$,
  '[]',
  $py$# Ask for a name, then greet that person.
$py$,
  $json$[
    {"id": "greets-sara", "name": "Greets Sara by name", "stdin": "Sara",
     "expected": "What is your name? Hello, Sara!", "name_ar": "يسلّم على سارة باسمها"},
    {"id": "works-for-omar", "name": "Works for a different name", "stdin": "Omar",
     "expected": "What is your name? Hello, Omar!", "name_ar": "يعمل مع اسم آخر"}
  ]$json$,
  $py$name = input("What is your name? ")
print("Hello, " + name + "!")
$py$,
  $json$[
    {"label": "Prints a fixed name",
     "code": "input(\"What is your name? \")\nprint(\"Hello, Sara!\")\n"}
  ]$json$,
  true
);

update public.lessons set status = 'published'
where id = '5eed0000-0000-4000-8000-000000000003';

insert into public.lessons (id, course_id, chapter_id, slug, title, position,
  title_ar, instructions_md_ar, hints_ar) values (
  '5eed0000-0000-4000-8000-000000000005',
  '5eed0000-0000-4000-8000-000000000001',
  '5eed0000-0000-4000-8000-000000000004',
  'print-a-message',
  'Print a message',
  0,
  'اطبع رسالة',
  $md$## اعرض نصًا على الشاشة

تعرض `print()` سطرًا من الكلام. ضع الكلام بين علامتي تنصيص. والكلام بين علامتي التنصيص تسمّيه Python **نصًا** (string).

```python
print("Good morning!")
```

```text
Good morning!
```

## مهمتك

اطبع هذا السطر:

`I am learning Python.`
$md$,
  $json$[
  "تحتاج سطرًا واحدًا من الكود.",
  "استخدم `print()` وضع الجملة بين علامتي تنصيص.",
  "اكتب `print(\"...\")` وضع الجملة مكان النقاط الثلاث."
]$json$
);

perform public.save_lesson(
  '5eed0000-0000-4000-8000-000000000005',
  (select updated_at from public.lessons where id = '5eed0000-0000-4000-8000-000000000005'),
  '5eed0000-0000-4000-8000-000000000004',
  'print-a-message',
  'Print a message',
  0,
  10,
  $md$## Show text on the screen

`print()` shows a line of text. The text goes inside quotes. Python calls text in quotes a **string**.

```python
print("Good morning!")
```

```text
Good morning!
```

## Your task

Print this line:

`I am learning Python.`
$md$,
  $json$[
  "You need one line of code.",
  "Use `print()` and put the sentence inside quotes.",
  "Write `print(\"...\")` and replace the three dots with the sentence."
]$json$,
  $py$# Write your code below this line.
$py$,
  $json$[
  {
    "id": "prints-sentence",
    "name": "Prints `I am learning Python.`",
    "stdin": "",
    "afterCode": "",
    "expected": "I am learning Python.",
    "match": "normalized",
    "hint": "Check capital letters and the full stop.",
    "name_ar": "يطبع `I am learning Python.`",
    "hint_ar": "تأكّد من الأحرف الكبيرة ومن النقطة في آخر الجملة."
  }
]$json$,
  $py$print("I am learning Python.")
$py$,
  $json$[
  {
    "label": "leaves out the full stop",
    "code": "print(\"I am learning Python\")\n"
  },
  {
    "label": "prints the example text",
    "code": "print(\"Good morning!\")\n"
  }
]$json$,
  true
);

update public.lessons set status = 'published' where id = '5eed0000-0000-4000-8000-000000000005';

insert into public.lessons (id, course_id, chapter_id, slug, title, position,
  title_ar, instructions_md_ar, hints_ar) values (
  '5eed0000-0000-4000-8000-000000000006',
  '5eed0000-0000-4000-8000-000000000001',
  '5eed0000-0000-4000-8000-000000000004',
  'print-several-lines',
  'Print several lines',
  1,
  'اطبع أكثر من سطر',
  $md$## كل استدعاء بسطر

تشغّل Python برنامجك من الأعلى إلى الأسفل. وكل `print()` تبدأ سطرًا جديدًا.

```python
print("Breakfast")
print("Lunch")
```

```text
Breakfast
Lunch
```

## مهمتك

اطبع عدًّا تنازليًا: `3` ثم `2` ثم `1` ثم `Go!`، كل واحد في سطر.
$md$,
  $json$[
  "احسب كم سطرًا يجب أن يظهر على الشاشة.",
  "استخدم `print()` واحدة لكل سطر.",
  "اكتب `print()` أربع مرات، من `3` نزولًا إلى `Go!`."
]$json$
);

perform public.save_lesson(
  '5eed0000-0000-4000-8000-000000000006',
  (select updated_at from public.lessons where id = '5eed0000-0000-4000-8000-000000000006'),
  '5eed0000-0000-4000-8000-000000000004',
  'print-several-lines',
  'Print several lines',
  1,
  10,
  $md$## One call, one line

Python runs your program from top to bottom. Each `print()` starts a new line.

```python
print("Breakfast")
print("Lunch")
```

```text
Breakfast
Lunch
```

## Your task

Print a countdown. Show `3`, `2`, `1` and then `Go!`, each on its own line.
$md$,
  $json$[
  "Count how many lines the screen must show.",
  "Use one `print()` for each line.",
  "Write four calls to `print()`, from `3` down to `Go!`."
]$json$,
  $py$# Write your countdown below this line.
$py$,
  $json$[
  {
    "id": "countdown",
    "name": "Prints `3`, `2`, `1`, `Go!` on four lines",
    "stdin": "",
    "afterCode": "",
    "expected": "3\n2\n1\nGo!",
    "match": "normalized",
    "hint": "Each item needs its own line, in this order.",
    "name_ar": "يطبع `3` و`2` و`1` و`Go!` في أربعة أسطر",
    "hint_ar": "كل واحد في سطر خاص به، وبهذا الترتيب."
  }
]$json$,
  $py$print("3")
print("2")
print("1")
print("Go!")
$py$,
  $json$[
  {
    "label": "puts everything on one line",
    "code": "print(\"3 2 1 Go!\")\n"
  },
  {
    "label": "counts up",
    "code": "print(\"1\")\nprint(\"2\")\nprint(\"3\")\nprint(\"Go!\")\n"
  }
]$json$,
  true
);

update public.lessons set status = 'published' where id = '5eed0000-0000-4000-8000-000000000006';

insert into public.lessons (id, course_id, chapter_id, slug, title, position,
  title_ar, instructions_md_ar, hints_ar) values (
  '5eed0000-0000-4000-8000-000000000007',
  '5eed0000-0000-4000-8000-000000000001',
  '5eed0000-0000-4000-8000-000000000004',
  'write-comments',
  'Leave a comment',
  2,
  'اكتب تعليقًا',
  $md$## ملاحظات لمن يقرأ الكود

السطر الذي يبدأ بـ `#` اسمه **تعليق**. تتجاهله Python. ويكتب الناس التعليقات ليشرحوا الكود.

```python
# Greet the reader.
print("Welcome!")
# print("This line does not run.")
```

```text
Welcome!
```

حتى لا يعمل سطر من الكود، ضع `#` في أوله.

## مهمتك

البرنامج يطبع ثلاثة أسطر. غيّره ليطبع `Open the book.` و`Close the book.` فقط. لا تحذف السطر الأوسط. حوّله إلى تعليق.
$md$,
  $json$[
  "ابحث عن السطر الذي يجب ألا يعمل.",
  "التعليق يبدأ برمز خاص واحد.",
  "ضع `#` في بداية سطر `print()` الثاني."
]$json$
);

perform public.save_lesson(
  '5eed0000-0000-4000-8000-000000000007',
  (select updated_at from public.lessons where id = '5eed0000-0000-4000-8000-000000000007'),
  '5eed0000-0000-4000-8000-000000000004',
  'write-comments',
  'Leave a comment',
  2,
  10,
  $md$## Notes for people

A line that starts with `#` is a **comment**. Python skips it. People use comments to explain code.

```python
# Greet the reader.
print("Welcome!")
# print("This line does not run.")
```

```text
Welcome!
```

To stop a line of code from running, put `#` in front of it.

## Your task

The program prints three lines. Change it so that it prints only `Open the book.` and `Close the book.`. Do not delete the middle line. Turn it into a comment.
$md$,
  $json$[
  "Find the line that must not run.",
  "A comment starts with one special character.",
  "Put `#` at the start of the second `print()` line."
]$json$,
  $py$print("Open the book.")
print("Draw on the page.")
print("Close the book.")
$py$,
  $json$[
  {
    "id": "two-lines",
    "name": "Prints only the opening and closing lines",
    "stdin": "",
    "afterCode": "",
    "expected": "Open the book.\nClose the book.",
    "match": "normalized",
    "hint": "Only the middle line should be a comment.",
    "name_ar": "يطبع سطر البداية وسطر النهاية فقط",
    "hint_ar": "السطر الأوسط وحده يجب أن يكون تعليقًا."
  }
]$json$,
  $py$print("Open the book.")
# print("Draw on the page.")
print("Close the book.")
$py$,
  $json$[
  {
    "label": "comments out the wrong line",
    "code": "# print(\"Open the book.\")\nprint(\"Draw on the page.\")\nprint(\"Close the book.\")\n"
  }
]$json$,
  true
);

update public.lessons set status = 'published' where id = '5eed0000-0000-4000-8000-000000000007';


update public.courses set status = 'published'
where id = '5eed0000-0000-4000-8000-000000000001';
end;
$seed$;
