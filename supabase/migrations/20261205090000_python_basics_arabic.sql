-- The Python basics course in Arabic (docs/spec/11-arabic-and-catalog-plan.md
-- section 4, WP-11.3). Data only: it writes the Arabic of content/python-basics
-- into the course with the slug python-basics, where that course exists.
--
-- - Rows are matched by the course slug, a chapter's place in the course
--   (its position order, 0 first), a lesson's slug, and a test case's id.
--   A row or test case that does not match is skipped. Chapters are written
--   only when the course has as many as the files, so a chapter added or
--   removed shows as 0 chapters in the notice, not as titles one place off.
-- - Outcomes and hints are matched by place, so their Arabic is written
--   only where the English list has as many items as the files; otherwise
--   it stays as it is, and no Arabic line stands without its English one.
-- - Only Arabic is written: the course's title_ar, summary_ar and
--   outcomes_ar; each chapter's title_ar and summary_ar; each lesson's
--   title_ar, instructions_md_ar and hints_ar; and the name_ar and hint_ar
--   keys inside a test case. Every other column and key stays as it is.
-- - None of it is graded (20261204010000_arabic_content.sql), so
--   gradable_changed_at and validated_at do not move, and a published
--   lesson stays published. The triggers move updated_at, so an editor open
--   on an older copy is told to reload rather than overwrite this.
-- - It raises a notice with the rows it updated per table, so a mismatch
--   with the database it runs on shows in the deploy log.
--
-- The work is a function so that supabase/tests/database/17_python_basics_arabic.test.sql
-- can run it on rows it seeds. It is idempotent: a second run writes the same
-- text again. Only the migration role may call it.

create function private.python_basics_arabic()
returns void
language plpgsql
set search_path = ''
as $function$
declare
  course uuid;
  courses_updated integer := 0;
  chapters_updated integer := 0;
  lessons_updated integer := 0;
  test_cases_updated integer := 0;
begin
  select id into course from public.courses where slug = 'python-basics';

  if course is not null then
    update public.courses set
      title_ar = $ar$أساسيات Python$ar$,
      summary_ar = $ar$اكتب أول برامجك في Python: نصوص، وأرقام، وقرارات، وحلقات، وقوائم، ودوال.$ar$,
      outcomes_ar = case when jsonb_array_length(outcomes) = 5
        then $json$["طباعة النصوص والأرقام", "قراءة ما يكتبه الشخص واستخدامه في الحساب", "جعل البرنامج يختار ما يفعله بالشروط", "تكرار العمل بالحلقات والقوائم", "كتابة دوال ترجع قيمًا"]$json$::jsonb
        else outcomes_ar end
    where id = course;
    get diagnostics courses_updated = row_count;

    update public.chapters set
      title_ar = arabic.title_ar,
      summary_ar = arabic.summary_ar
    from (values
      (0, $ar$قل شيئًا$ar$, $ar$اطبع نصًا على الشاشة، واترك ملاحظات في الكود.$ar$),
      (1, $ar$احفظ القيم$ar$, $ar$خزّن النصوص والأرقام في متغيّرات.$ar$),
      (2, $ar$اسأل واحسب$ar$, $ar$اقرأ ما يكتبه الشخص، وردّ عليه بنتيجة.$ar$),
      (3, $ar$قرّر$ar$, $ar$اجعل برنامجك يختار ما يفعله.$ar$),
      (4, $ar$كرّر$ar$, $ar$شغّل الأسطر نفسها مرات كثيرة بالحلقات.$ar$),
      (5, $ar$اجمع القيم في قائمة$ar$, $ar$احفظ قيمًا كثيرة معًا في قائمة.$ar$),
      (6, $ar$أعد استخدام الكود$ar$, $ar$اكتب دوالك بنفسك، واستخدمها مرة بعد مرة.$ar$)
    ) as arabic (place, title_ar, summary_ar),
    (
      select id, (row_number() over (order by position, id) - 1)::integer as place
      from public.chapters
      where course_id = course
    ) as placed
    where chapters.id = placed.id and placed.place = arabic.place
      and (select count(*) from public.chapters where course_id = course) = 7;
    get diagnostics chapters_updated = row_count;

    update public.lessons set
      title_ar = arabic.title_ar,
      instructions_md_ar = arabic.instructions_md_ar,
      hints_ar = case
        when jsonb_typeof(lessons.hints) = 'array'
          and jsonb_array_length(lessons.hints) = jsonb_array_length(arabic.hints_ar)
        then arabic.hints_ar
        else lessons.hints_ar end
    from (values
      ('print-a-message', $ar$اطبع رسالة$ar$,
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
        $json$["تحتاج سطرًا واحدًا من الكود.", "استخدم `print()` وضع الجملة بين علامتي تنصيص.", "اكتب `print(\"...\")` وضع الجملة مكان النقاط الثلاث."]$json$::jsonb),
      ('print-several-lines', $ar$اطبع أكثر من سطر$ar$,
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
        $json$["احسب كم سطرًا يجب أن يظهر على الشاشة.", "استخدم `print()` واحدة لكل سطر.", "اكتب `print()` أربع مرات، من `3` نزولًا إلى `Go!`."]$json$::jsonb),
      ('write-comments', $ar$اكتب تعليقًا$ar$,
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
        $json$["ابحث عن السطر الذي يجب ألا يعمل.", "التعليق يبدأ برمز خاص واحد.", "ضع `#` في بداية سطر `print()` الثاني."]$json$::jsonb),
      ('make-a-variable', $ar$أنشئ متغيّرًا$ar$,
        $md$## سمّ القيمة

**المتغيّر** اسم لقيمة. استخدم `=` لتخزّن فيه قيمة. بعدها استخدم الاسم لتسترجع القيمة.

```python
city = "Muscat"
print(city)
```

```text
Muscat
```

الاسم `city` بدون علامتي تنصيص. لو كتبته بينهما، لطبعت Python كلمة `city` نفسها.

## مهمتك

أنشئ متغيّرًا اسمه `animal` فيه `falcon`. ثم اطبع المتغيّر.
$md$,
        $json$["خزّن القيمة أولًا، ثم اطبعها.", "استخدم `=`، واكتب الاسم قبلها والنص بعدها.", "السطر الأول يخزّن النص في `animal`. والسطر الثاني يطبع `animal` بدون علامتي تنصيص."]$json$::jsonb),
      ('work-with-numbers', $ar$احسب بالأرقام$ar$,
        $md$## الأرقام بدون علامات تنصيص

تستطيع Python أن تحسب. استخدم `+` للجمع، و`-` للطرح، و`*` للضرب.

```python
boxes = 4
pens_in_box = 6
pens = boxes * pens_in_box
print(pens)
```

```text
24
```

## مهمتك

في مكتبة `12` رفًا. كل رف يحمل `30` كتابًا. خزّن العددين في `shelves` و`books_per_shelf`. خزّن العدد الكلي في `books`، ثم اطبع `books`.
$md$,
        $json$["تحتاج ثلاثة متغيّرات.", "العدد الكلي هو حاصل ضرب العددين.", "حدّد قيمة `shelves` و`books_per_shelf`، وخزّن حاصل ضربهما في `books`، ثم اطبع `books`."]$json$::jsonb),
      ('know-your-types', $ar$اعرف أنواع القيم$ar$,
        $md$## أنواع القيم

لكل قيمة **نوع**. هذه ثلاثة أنواع شائعة:

- `str` نص، مثل `"7"`
- `int` عدد صحيح، مثل `7`
- `float` عدد بفاصلة عشرية، مثل `7.5`

تخبرك `type()` بنوع القيمة.

```python
print(type("7"))
print(type(7))
print(type(7.5))
```

```text
<class 'str'>
<class 'int'>
<class 'float'>
```

## مهمتك

أنشئ ثلاثة متغيّرات:

- `title` فيه النص `Desert Nights`
- `pages` فيه العدد الصحيح `96`
- `price` فيه العدد `2.5`
$md$,
        $json$["قيمة واحدة فقط من الثلاث تحتاج علامتي تنصيص.", "العدد الصحيح بدون علامتي تنصيص وبدون فاصلة عشرية.", "اكتب ثلاثة أسطر، في كل سطر اسم و`=` وقيمة."]$json$::jsonb),
      ('ask-a-question', $ar$سلّم على الشخص باسمه$ar$,
        $md$## اسأل ثم ردّ

تنتظر `input()` حتى يكتب الشخص شيئًا، ثم تعطيك ما كتبه. والنص داخل القوسين هو السؤال.

تستطيع أن تربط النصوص بـ `+`.

```python
color = input("Favorite color? ")
print("You chose " + color + ".")
```

إذا كتب الشخص `green`، تعرض الشاشة هذا. ولا يتكرر الجواب المكتوب بعد السؤال.

```text
Favorite color? You chose green.
```

## مهمتك

اسأل `What is your name? ` ثم سلّم على الشخص. إذا كان الاسم `Sara`، اطبع `Hello, Sara!`.
$md$,
        $json$["خزّن الجواب قبل أن تسلّم.", "اربط ثلاثة نصوص: التحية، والاسم، و`!`.", "خزّن `input(...)` في `name`، ثم اطبع `\"Hello, \" + name + \"!\"`."]$json$::jsonb),
      ('calculate-with-input', $ar$احسب بما يكتبه الشخص$ar$,
        $md$## النص المكتوب ليس رقمًا

تعطيك `input()` نصًا دائمًا. لتحسب به، حوّله إلى عدد صحيح بـ `int()`.

```python
age = int(input("Age: "))
print(age + 1)
```

إذا كتب الشخص `11`، تعرض الشاشة:

```text
Age: 12
```

## مهمتك

في العلبة الواحدة 8 تمرات. اسأل `Boxes: ` واطبع عدد التمر كله. اطبع الرقم فقط.
$md$,
        $json$["يجب أن يصير الجواب رقمًا قبل الضرب.", "ضع `input()` داخل `int()`.", "خزّن عدد العلب، ثم اطبعه مضروبًا في 8."]$json$::jsonb),
      ('use-f-strings', $ar$كوّن جملة بـ f-string$ar$,
        $md$## قيم داخل النص

الـ **f-string** نص يبدأ بالحرف `f` قبل علامة التنصيص الأولى. وتضع Python قيمة مكان كل `{...}`.

```python
fruit = "mangoes"
count = 5
print(f"We have {count} {fruit}.")
```

```text
We have 5 mangoes.
```

## مهمتك

اسأل `Item: ` ثم `How many: `. اطبع جملة واحدة. إذا كان الجوابان `pens` و`4`، اطبع:

`You packed 4 pens.`
$md$,
        $json$["اسأل السؤالين بالترتيب المذكور.", "ابدأ النص بـ `f` وضع كل متغيّر داخل `{}`.", "خزّن الجوابين، ثم اطبع العدد أولًا والشيء ثانيًا."]$json$::jsonb),
      ('compare-values', $ar$قارن القيم$ar$,
        $md$## True أو False

المقارنة تعطي `True` أو `False`. ونوع هاتين القيمتين `bool`.

- `==` يساوي
- `!=` لا يساوي
- `>` و`<` أكبر من وأصغر من
- `>=` و`<=` تقبلان المساواة أيضًا

```python
speed = 40
print(speed > 30)
print(speed == 30)
```

```text
True
False
```

علامة `=` واحدة تخزّن قيمة. وعلامتان، `==`، تقارنان القيم.

## مهمتك

كود البداية يسأل `Temperature: ` ويخزّن الرقم في `temperature`. تعمل `int()` و`input()` كما في الفصل السابق. أنشئ متغيّرًا `is_hot` قيمته `True` عندما تكون قيمة `temperature` هي `35` أو أكثر. ثم اطبع `is_hot`.
$md$,
        $json$["يمكنك أن تخزّن المقارنة في متغيّر.", "تحتاج العلامة التي تعني أكبر من أو يساوي.", "خزّن مقارنة `temperature` بالعدد 35 في `is_hot`، ثم اطبعه."]$json$::jsonb),
      ('if-and-else', $ar$اختر بـ if وelse$ar$,
        $md$## طريقان

تشغّل `if` كتلتها فقط عندما يكون الشرط `True`. وتعمل `else` عندما لا يكون كذلك. **الكتلة** هي الأسطر المزاحة إلى الداخل بأربع مسافات. اختم سطري `if` و`else` بـ `:`.

```python
battery = 15
if battery < 20:
    print("Charge now.")
else:
    print("Battery is fine.")
```

```text
Charge now.
```

## مهمتك

اسأل `Score: `. إذا كانت الدرجة `50` أو أكثر، اطبع `Pass`. وإلا، اطبع `Try again`.
$md$,
        $json$["حوّل الجواب إلى رقم أولًا.", "استخدم `if` مع `>=`، ثم `else`.", "اقرأ الدرجة بـ `int(input(...))`، ثم اطبع داخل كل كتلة من الكتلتين."]$json$::jsonb),
      ('more-choices-with-elif', $ar$أضف اختيارات أكثر بـ elif$ar$,
        $md$## أكثر من طريق

`elif` تعني «else if»، أي: وإلا إذا. تتحقّق Python من الشروط من الأعلى إلى الأسفل، وتشغّل أول كتلة شرطها `True`.

```python
hour = 14
if hour < 12:
    print("Morning")
elif hour < 18:
    print("Afternoon")
else:
    print("Evening")
```

```text
Afternoon
```

## مهمتك

اسأل `Temperature: ` واطبع كلمة واحدة:

- `Hot` من 35 فما فوق
- `Warm` من 20 إلى 34
- `Cool` أقل من 20
$md$,
        $json$["النتائج ثلاث، فتحتاج ثلاث كتل.", "تحقّق من المدى الأعلى أولًا.", "استخدم `if` من 35 فما فوق، و`elif` من 20 فما فوق، و`else` للباقي."]$json$::jsonb),
      ('for-loops', $ar$كرّر بـ for وrange$ar$,
        $md$## مرة بعد مرة

حلقة `for` تكرّر كتلة. و`range(1, 4)` تعطي الأرقام 1 و2 و3. وتتوقف قبل الرقم الأخير.

```python
for number in range(1, 4):
    print(f"Lap {number}")
```

```text
Lap 1
Lap 2
Lap 3
```

## مهمتك

اطبع جدول ضرب 5 من 1 إلى 10. كل سطر بهذا الشكل: `5 x 1 = 5`. والسطر الأخير هو `5 x 10 = 50`.
$md$,
        $json$["تستطيع الحلقة أن تكتب لك الأسطر العشرة كلها.", "يجب أن يصل المدى إلى 10، ففكّر أين يتوقف.", "مرّ على `range(1, 11)` بحلقة، واطبع f-string يضرب في 5."]$json$::jsonb),
      ('while-loops', $ar$كرّر بـ while$ar$,
        $md$## ما دام الشرط صحيحًا

حلقة `while` تكرّر ما دام شرطها `True`. غيّر شيئًا داخل الحلقة، وإلا فلن تنتهي أبدًا.

```python
water = 3
while water > 0:
    print(f"Cups left: {water}")
    water = water - 1
print("Empty")
```

```text
Cups left: 3
Cups left: 2
Cups left: 1
Empty
```

## مهمتك

اسأل `Start: `. عدّ تنازليًا من هذا الرقم إلى 1، كل رقم في سطر. ثم اطبع `Lift off!`.
$md$,
        $json$["احتفظ برقم يصغر في كل مرة.", "كرّر ما دام الرقم أكبر من 0، واطرح 1 داخل الحلقة.", "اقرأ رقم البداية بـ `int()`، وكرّر واطبع، ثم اطبع السطر الأخير بعد الحلقة."]$json$::jsonb),
      ('stop-with-break', $ar$أوقف الحلقة بـ break$ar$,
        $md$## توقّف مبكرًا

`break` تنهي الحلقة فورًا. و`while True:` تكرّر حتى تعمل `break`.

```python
total = 0
while True:
    total = total + 4
    if total >= 10:
        break
print(total)
```

```text
12
```

## مهمتك

اسأل `Number: ` مرة بعد مرة، وأضف كل جواب إلى المجموع. عندما يكتب الشخص `0`، توقّف واطبع `Total: ` وبعده المجموع.
$md$,
        $json$["ابدأ المجموع من 0 قبل الحلقة.", "داخل `while True:`، اقرأ رقمًا وتحقّق هل هو 0.", "إذا كان الرقم 0، استخدم `break`. وإلا، أضفه. اطبع المجموع بعد الحلقة."]$json$::jsonb),
      ('make-a-list', $ar$أنشئ قائمة$ar$,
        $md$## قيم كثيرة باسم واحد

**القائمة** تحفظ القيم بالترتيب. اكتبها داخل `[]` وافصل بينها بفواصل. لكل مكان فيها رقم اسمه **الفهرس** (index). وأول فهرس هو `0`.

```python
colors = ["red", "green", "blue"]
print(colors[0])
print(colors[2])
```

```text
red
blue
```

## مهمتك

أنشئ قائمة اسمها `fruits` فيها `apple` و`banana` و`date`، بهذا الترتيب. اطبع أول فاكهة، ثم آخر فاكهة.
$md$,
        $json$["خزّن النصوص الثلاثة في قائمة واحدة.", "الفهارس تبدأ من 0، لا من 1.", "اطبع `fruits` عند الفهرس 0، ثم عند الفهرس 2."]$json$::jsonb),
      ('add-to-a-list', $ar$أضف إلى القائمة$ar$,
        $md$## القائمة تكبر

تضيف `append()` قيمة إلى آخر القائمة. وتعدّ `len()` القيم.

```python
guests = ["Huda"]
guests.append("Yusuf")
print(guests)
print(len(guests))
```

```text
['Huda', 'Yusuf']
2
```

## مهمتك

في كود البداية قائمة اسمها `bag`. اسأل `Add: ` وأضف الجواب إلى آخر القائمة. ثم اطبع القائمة، وفي السطر التالي اطبع كم شيئًا فيها.
$md$,
        $json$["اقرأ الجواب قبل أن تضيفه.", "استخدم `bag.append()` و`len(bag)`.", "خزّن الجواب، وأضفه، واطبع `bag`، ثم اطبع طولها."]$json$::jsonb),
      ('loop-over-a-list', $ar$مرّ على القائمة بحلقة$ar$,
        $md$## كل قيمة بدورها

تأخذ حلقة `for` قيم القائمة واحدة بعد واحدة. ويمكنك أن تحسب المجموع وأنت تمرّ عليها.

```python
prices = [3, 5, 2]
total = 0
for price in prices:
    total = total + price
print(total)
```

```text
10
```

## مهمتك

في كود البداية قائمة اسمها `steps`. اطبع كل رقم من القائمة في سطر. ثم اطبع `Total: ` وبعده المجموع.
$md$,
        $json$["ابدأ المجموع من 0 قبل الحلقة.", "داخل الحلقة، اطبع القيمة وأضفها إلى المجموع.", "مرّ على `steps` بحلقة، ثم اطبع المجموع مرة واحدة بعد الحلقة."]$json$::jsonb),
      ('define-a-function', $ar$عرّف دالة$ar$,
        $md$## سمّ كتلة من الكود

**الدالة** كتلة من الكود لها اسم. تنشئها بـ `def`. ولا تعمل الكتلة إلا عندما **تستدعي** الدالة باسمها مع `()`.

```python
def cheer():
    print("Well done!")

cheer()
cheer()
```

```text
Well done!
Well done!
```

## مهمتك

عرّف دالة اسمها `welcome` تطبع `Welcome to class.`. ثم استدعها مرتين.
$md$,
        $json$["اكتب الدالة أولًا، ثم استدعها تحتها.", "ابدأ بـ `def welcome():` وأزح السطر التالي إلى الداخل بأربع مسافات.", "بعد الدالة، اكتب `welcome()` في سطرين بدون مسافات قبلهما."]$json$::jsonb),
      ('function-parameters', $ar$أعط الدالة معلومات$ar$,
        $md$## المعاملات

**المعامل** (parameter) اسم داخل قوسي الدالة. وكل استدعاء يعطيه قيمة.

```python
def label(owner):
    print(f"This book belongs to {owner}.")

label("Mariam")
label("Ali")
```

```text
This book belongs to Mariam.
This book belongs to Ali.
```

## مهمتك

عرّف `invite(name, day)`. الدالة تطبع سطرًا واحدًا مثل هذا:

`Lina, come on Sunday.`
$md$,
        $json$["الدالة تأخذ قيمتين بينهما فاصلة.", "استخدم f-string فيه المعاملان.", "اكتب `def invite(name, day):` واطبع الجملة داخلها."]$json$::jsonb),
      ('return-a-value', $ar$أرجع قيمة$ar$,
        $md$## الدالة ترجع جوابًا

ترسل `return` قيمة إلى السطر الذي استدعى الدالة. يمكنك أن تخزّنها أو تطبعها. أما `print()` فتعرض النص فقط، ولا ترجع شيئًا.

```python
def double(number):
    return number * 2

result = double(6)
print(result + 1)
```

```text
13
```

## مهمتك

عرّف `area(width, height)`. الدالة ترجع مساحة المستطيل: العرض مضروبًا في الطول. لا تطبع داخل الدالة.
$md$,
        $json$["الدالة تحتاج معاملين.", "استخدم `return`، لا `print()`.", "اكتب `def area(width, height):` وأرجع حاصل ضرب القيمتين."]$json$::jsonb)
    ) as arabic (slug, title_ar, instructions_md_ar, hints_ar)
    where lessons.course_id = course and lessons.slug = arabic.slug;
    get diagnostics lessons_updated = row_count;

    -- Each test case gets its Arabic keys, matched by id; the others, and
    -- every other key, are kept in their order. A test case with no English
    -- hint gets no Arabic one.
    create temporary table pg_temp.python_basics_test_arabic (slug text, id text, texts jsonb)
      on commit drop;
    insert into pg_temp.python_basics_test_arabic (slug, id, texts) values
      ('print-a-message', 'prints-sentence', $json${"name_ar": "يطبع `I am learning Python.`", "hint_ar": "تأكّد من الأحرف الكبيرة ومن النقطة في آخر الجملة."}$json$::jsonb),
      ('print-several-lines', 'countdown', $json${"name_ar": "يطبع `3` و`2` و`1` و`Go!` في أربعة أسطر", "hint_ar": "كل واحد في سطر خاص به، وبهذا الترتيب."}$json$::jsonb),
      ('write-comments', 'two-lines', $json${"name_ar": "يطبع سطر البداية وسطر النهاية فقط", "hint_ar": "السطر الأوسط وحده يجب أن يكون تعليقًا."}$json$::jsonb),
      ('make-a-variable', 'prints-falcon', $json${"name_ar": "يطبع `falcon`"}$json$::jsonb),
      ('make-a-variable', 'animal-holds-falcon', $json${"name_ar": "`animal` فيه `falcon`", "hint_ar": "يجب أن يكون اسم المتغيّر `animal`، بأحرف صغيرة."}$json$::jsonb),
      ('work-with-numbers', 'prints-total', $json${"name_ar": "يطبع عدد الكتب"}$json$::jsonb),
      ('work-with-numbers', 'uses-variables', $json${"name_ar": "`shelves` و`books_per_shelf` و`books` فيها الأرقام", "hint_ar": "تأكّد من تهجئة أسماء المتغيّرات الثلاثة."}$json$::jsonb),
      ('know-your-types', 'title-text', $json${"name_ar": "`title` هو النص `Desert Nights`"}$json$::jsonb),
      ('know-your-types', 'pages-int', $json${"name_ar": "`pages` هو العدد الصحيح `96`", "hint_ar": "الرقم بين علامتي تنصيص يصير نصًا."}$json$::jsonb),
      ('know-your-types', 'price-float', $json${"name_ar": "`price` هو العدد `2.5`", "hint_ar": "الرقم بين علامتي تنصيص يصير نصًا."}$json$::jsonb),
      ('ask-a-question', 'greets-sara', $json${"name_ar": "يسلّم على سارة باسمها", "hint_ar": "تأكّد من المسافات وعلامات الترقيم في النصين."}$json$::jsonb),
      ('ask-a-question', 'greets-omar', $json${"name_ar": "يعمل مع اسم آخر", "hint_ar": "استخدم الاسم المكتوب، لا اسمًا ثابتًا."}$json$::jsonb),
      ('calculate-with-input', 'three-boxes', $json${"name_ar": "3 علب فيها 24 تمرة"}$json$::jsonb),
      ('calculate-with-input', 'ten-boxes', $json${"name_ar": "10 علب فيها 80 تمرة", "hint_ar": "إذا رأيت أرقامًا كثيرة متلاصقة، حوّل النص إلى رقم."}$json$::jsonb),
      ('use-f-strings', 'four-pens', $json${"name_ar": "يطبع `You packed 4 pens.`"}$json$::jsonb),
      ('use-f-strings', 'two-books', $json${"name_ar": "يعمل مع كتابين", "hint_ar": "إذا رأيت أقواسًا معقوفة، تأكّد من وجود `f` قبل علامة التنصيص."}$json$::jsonb),
      ('compare-values', 'hot-day', $json${"name_ar": "يطبع `True` عند 38 درجة"}$json$::jsonb),
      ('compare-values', 'border-day', $json${"name_ar": "35 درجة تعتبر حارة", "hint_ar": "تأكّد مما يحدث عندما تكون الحرارة 35 بالضبط."}$json$::jsonb),
      ('compare-values', 'mild-day', $json${"name_ar": "يطبع `False` عند 22 درجة"}$json$::jsonb),
      ('compare-values', 'stored', $json${"name_ar": "`is_hot` فيه الجواب", "hint_ar": "خزّن المقارنة في متغيّر اسمه `is_hot`."}$json$::jsonb),
      ('if-and-else', 'high-score', $json${"name_ar": "الدرجة 72 ناجحة"}$json$::jsonb),
      ('if-and-else', 'border-score', $json${"name_ar": "الدرجة 50 ناجحة", "hint_ar": "تأكّد مما يحدث عندما تكون الدرجة 50 بالضبط."}$json$::jsonb),
      ('if-and-else', 'low-score', $json${"name_ar": "الدرجة 31 تعطي `Try again`"}$json$::jsonb),
      ('more-choices-with-elif', 'hot', $json${"name_ar": "41 تعطي `Hot`", "hint_ar": "اطبع كلمة واحدة فقط."}$json$::jsonb),
      ('more-choices-with-elif', 'hot-border', $json${"name_ar": "35 تعطي `Hot`"}$json$::jsonb),
      ('more-choices-with-elif', 'warm-border', $json${"name_ar": "20 تعطي `Warm`"}$json$::jsonb),
      ('more-choices-with-elif', 'cool', $json${"name_ar": "12 تعطي `Cool`"}$json$::jsonb),
      ('for-loops', 'table', $json${"name_ar": "يطبع عشرة أسطر من `5 x 1 = 5` إلى `5 x 10 = 50`", "hint_ar": "تأكّد من السطر الأول والسطر الأخير."}$json$::jsonb),
      ('while-loops', 'from-three', $json${"name_ar": "يعدّ تنازليًا من 3"}$json$::jsonb),
      ('while-loops', 'from-five', $json${"name_ar": "يعدّ تنازليًا من 5", "hint_ar": "آخر رقم قبل `Lift off!` هو 1."}$json$::jsonb),
      ('stop-with-break', 'two-numbers', $json${"name_ar": "يجمع 4 و6"}$json$::jsonb),
      ('stop-with-break', 'four-numbers', $json${"name_ar": "يجمع أربعة أرقام", "hint_ar": "يجب أن يستمر البرنامج في السؤال حتى يقرأ 0."}$json$::jsonb),
      ('stop-with-break', 'zero-first', $json${"name_ar": "يعطي 0 عندما يكون أول جواب 0"}$json$::jsonb),
      ('make-a-list', 'first-and-last', $json${"name_ar": "يطبع أول فاكهة وآخر فاكهة"}$json$::jsonb),
      ('make-a-list', 'list-contents', $json${"name_ar": "`fruits` فيها الفواكه الثلاث بالترتيب", "hint_ar": "تأكّد من الترتيب والتهجئة."}$json$::jsonb),
      ('add-to-a-list', 'adds-ruler', $json${"name_ar": "يضيف `ruler` ويعدّ 3"}$json$::jsonb),
      ('add-to-a-list', 'adds-apple', $json${"name_ar": "يعمل مع شيء آخر", "hint_ar": "أضف ما كتبه الشخص."}$json$::jsonb),
      ('loop-over-a-list', 'steps-and-total', $json${"name_ar": "يطبع كل رقم ثم `Total: 1000`", "hint_ar": "سطر المجموع يظهر مرة واحدة، في الآخر."}$json$::jsonb),
      ('define-a-function', 'two-welcomes', $json${"name_ar": "يطبع `Welcome to class.` مرتين"}$json$::jsonb),
      ('define-a-function', 'function-exists', $json${"name_ar": "`welcome()` تطبع السطر عند استدعائها", "hint_ar": "يجب أن يكون اسم الدالة `welcome`."}$json$::jsonb),
      ('function-parameters', 'invite-lina', $json${"name_ar": "`invite(\"Lina\", \"Sunday\")` تطبع السطر"}$json$::jsonb),
      ('function-parameters', 'invite-hamad', $json${"name_ar": "يعمل مع اسم ويوم آخرين", "hint_ar": "استخدم المعاملات، لا كلمات ثابتة."}$json$::jsonb),
      ('return-a-value', 'three-by-four', $json${"name_ar": "`area(3, 4)` تعطي 12"}$json$::jsonb),
      ('return-a-value', 'five-by-five', $json${"name_ar": "`area(5, 5)` تعطي 25"}$json$::jsonb),
      ('return-a-value', 'result-is-usable', $json${"name_ar": "يمكن استخدام النتيجة في حساب", "hint_ar": "الدالة التي تطبع فقط لا ترجع شيئًا."}$json$::jsonb);

    select count(*) into test_cases_updated
    from public.lessons
    cross join lateral jsonb_array_elements(lessons.tests) as test_case (item)
    join pg_temp.python_basics_test_arabic as arabic
      on arabic.slug = lessons.slug and arabic.id = test_case.item ->> 'id'
    where lessons.course_id = course and jsonb_typeof(lessons.tests) = 'array';

    update public.lessons set tests = (
      select jsonb_agg(
          case when arabic.texts is null then test_case.item
            -- An Arabic hint only beside an English one; an Arabic hint
            -- the files do not have is kept.
            when coalesce(test_case.item ->> 'hint', '') = ''
              then test_case.item || (arabic.texts - 'hint_ar')
            else test_case.item || arabic.texts end
          order by test_case.place)
      from jsonb_array_elements(lessons.tests) with ordinality as test_case (item, place)
      left join pg_temp.python_basics_test_arabic as arabic
        on arabic.slug = lessons.slug and arabic.id = test_case.item ->> 'id'
    )
    where lessons.course_id = course
      and jsonb_typeof(lessons.tests) = 'array'
      and exists (
        select 1
        from jsonb_array_elements(lessons.tests) as test_case (item)
        join pg_temp.python_basics_test_arabic as arabic
          on arabic.slug = lessons.slug and arabic.id = test_case.item ->> 'id'
      );

    drop table pg_temp.python_basics_test_arabic;
  end if;

  raise notice 'python_basics_arabic: courses %, chapters %, lessons %, test cases % updated',
    courses_updated, chapters_updated, lessons_updated, test_cases_updated;
end;
$function$;

revoke all on function private.python_basics_arabic() from public;

select private.python_basics_arabic();
