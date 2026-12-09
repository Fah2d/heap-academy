// The words of the admin area (docs/spec/03-experience.md section 7;
// FR-ADM-01, FR-ADM-02). Strangers never see any of them: every `/admin`
// address answers them with the standard not-found page.

import { DEFAULT_LOCALE } from "./locale";

export const adminArea = {
  narrowHeading: "The dashboard needs a wider window",
  narrowScreen:
    "The dashboard is made for windows at least 1024 pixels wide. Make the window wider, zoom out, or use a larger screen.",
} as const;

export const secondStep = {
  /** The name the authenticator app shows beside the code. */
  issuer: "Heap Academy",
  setupTitle: "Set up your authenticator app",
  setupIntro:
    "The dashboard asks for a code from an authenticator app at the start of every session. Add Heap Academy to your app once.",
  scanHeading: "1. Add Heap Academy to your app",
  qrAlt: "QR code to add Heap Academy to an authenticator app",
  scanHint: "Scan the QR code with your authenticator app.",
  start: "Show the QR code",
  starting: "Making the QR code",
  startHint:
    "Each press makes a new QR code and replaces any you did not finish, so scan the one on the screen.",
  manualKeyLabel: "Or enter this key by hand",
  codeHeading: "2. Enter the code your app shows",
  confirm: "Finish setup",
  setupUnavailable: "The QR code could not be made right now. Reload the page in a few minutes.",
  verifyTitle: "Enter your authenticator code",
  verifyIntro: "Open your authenticator app and enter the code it shows for Heap Academy.",
  verify: "Check code",
  checking: "Checking code",
  codeLabel: "Six-digit code",
  codeInvalid: "Enter the six digits from your app.",
  codeRejected:
    "That code did not work. A code changes every 30 seconds: enter the one your app shows now.",
  tooManyAttempts: "Too many tries. Wait a minute, then enter a new code.",
  setupReplaced:
    "This setup was replaced, perhaps in another tab. Reload the page for a new QR code.",
  unavailable: "The second sign-in step is not working right now. Try again in a few minutes.",
  errorLabel: "Error",
} as const;

export const dashboard = {
  title: "Courses",
  empty:
    "There are no courses yet. Start with New course: give it a title, an address and a summary, then add its chapters.",
  newCourse: "New course",
  columnOrder: "Order",
  loadFailed: "The courses could not be loaded. Reload the page to try again.",
  tableCaption: "Every course, with its status and lessons",
  columnCourse: "Course",
  columnStatus: "Status",
  columnPublished: "Published lessons",
  columnDrafts: "Draft lessons",
  status: { draft: "Draft", published: "Published", archived: "Archived" },
  errorLabel: "Error",
} as const;

/** Words shared by the structure editors (docs/spec/03-experience.md section 7.3). */
export const structure = {
  // The visible words come first, so a voice command that says them matches.
  moveUp: (name: string) => `Move up: ${name}`,
  moveDown: (name: string) => `Move down: ${name}`,
  moveUpShort: "Move up",
  moveDownShort: "Move down",
  errorLabel: "Error",
  savedLabel: "Saved",
  failure: {
    slug_taken: "Another course already uses this address. Choose a different one.",
    stale:
      "This was changed somewhere else after you opened it, so your change was not saved. Reloading shows the newer version and drops what you typed here, so copy anything you want to keep first.",
    no_published_lesson:
      "A course needs at least one published lesson before it can be published. Publish a lesson in this course first.",
    status_not_allowed:
      "The course cannot move to that status from its current one. Reload the page.",
    chapter_has_lessons:
      "This chapter still has lessons. Move or delete them before deleting the chapter.",
    cannot_move: "The order changed since this page loaded. Reload the page and try again.",
    not_found: "The course or chapter you changed no longer exists. Reload the page.",
    unavailable: "The change could not be saved right now. Try again in a minute.",
    invalid_input: "Some of the values were not accepted. Check them and save again.",
  },
  reload: "Reload the page",
  moved: "Order saved.",
} as const;

export const courseEditor = {
  /** A lesson's completion count in its row (FR-ADM-13). */
  completions: (count: number) =>
    count === 1 ? "1 completion" : `${count.toLocaleString(DEFAULT_LOCALE)} completions`,
  newTitle: "New course",
  metaTitle: "Edit course",
  loadFailed: "This course could not be loaded. Reload the page to try again.",
  backToCourses: "All courses",
  titleLabel: "Title",
  titleHint: "1 to 60 characters.",
  slugLabel: "Address",
  slugHint:
    "Lowercase letters, digits and hyphens, such as python-basics. Learners see it in the course's link.",
  summaryLabel: "Summary",
  summaryHint: "One sentence, at most 140 characters.",
  outcomeLabel: (n: number) => `Outcome ${String(n)} (optional)`,
  outcomesLabel: "Outcomes",
  outcomesHint: "Up to five things a learner will be able to do. Start each with a verb.",
  fieldInvalid: {
    title: "Enter a title of 1 to 60 characters.",
    slug: "Use lowercase letters, digits and single hyphens, up to 60 characters.",
    summary: "Enter one sentence of 1 to 140 characters.",
    outcome: "Keep each outcome to 140 characters.",
  },
  create: "Create course",
  creating: "Creating course",
  save: "Save details",
  saving: "Saving details",
  saved: "Details saved.",
  unsavedWarning: "You have unsaved changes to this course. Leave without saving them?",
  statusHeading: "Status",
  statusNow: (status: string) => `This course is ${status}.`,
  statusAction: { draft: "Move back to draft", published: "Publish", archived: "Archive" },
  /** Archived to draft (docs/spec/10-redesign-plan.md section 5.2). */
  restore: "Restore as draft",
  statusExplain: {
    draft: "Only admins can see it, in the dashboard.",
    published: "Everyone can see it on the site.",
    archived: "It is gone from the site. Learners keep their completions.",
  },
  /** A draft shown as soon (docs/spec/11-arabic-and-catalog-plan.md section 5.2). */
  statusExplainAnnounced:
    "It is marked Soon on the catalog: anyone can read its title, summary and outcomes. Only admins can see its chapters and lessons.",
  statusName: { draft: "a draft", published: "published", archived: "archived" },
  changingStatus: "Changing status",
  statusChanged: (status: string) => `The course is now ${status}.`,
  confirmStatusTitle: {
    draft: "Move this course back to draft?",
    restore: "Restore this course as a draft?",
    archived: "Archive this course?",
  },
  confirmStatusBody: {
    draft:
      "Learners will no longer see this course or its lessons on the site. Their completions are kept, and publishing it again brings it back.",
    restore:
      "It comes back as a draft, so learners still do not see it. Publish it to put it on the site again.",
    archived:
      "The course and its lessons leave the site. Learners keep their completions. You can restore it as a draft later.",
  },
  chaptersHeading: "Chapters",
  chaptersEmpty: "This course has no chapters yet. Add the first one from the content list.",
  chapterLessonsEmpty: "No lessons in this chapter yet.",
  lessonStatus: { draft: "Draft", published: "Published", archived: "Archived" },
  renameTitleLabel: (title: string) => `New title for ${title}`,
  renameSummaryLabel: (title: string) => `New summary for ${title} (optional)`,
  /** The numbers learners see beside a chapter and a lesson: 2, and 2.3. */
  chapterNumber: (chapter: number) => String(chapter),
  lessonNumber: (chapter: number, lesson: number) => `${String(chapter)}.${String(lesson)}`,
  chapterTitleInvalid: "Enter a chapter title of 1 to 60 characters.",
  rename: "Rename",
  renameChapter: (title: string) => `Rename ${title}`,
  saveChapter: "Save chapter",
  savingChapter: "Saving chapter",
  cancel: "Cancel",
  deleteChapter: (title: string) => `Delete ${title}`,
  deleteShort: "Delete",
  deleteConfirmTitle: "Delete this chapter?",
  deleteConfirmBody: (title: string) =>
    `Deleting removes the chapter "${title}". You cannot undo this.`,
  deleteConfirm: "Delete chapter",
  chapterSaved: "Chapter saved.",
  chapterDeleted: "Chapter deleted.",
  chapterLessonsLabel: (title: string) => `Lessons in ${title}`,
} as const;

/** Export and import on the course editor (docs/spec/04-content-system.md section 8; FR-ADM-12). */
export const transfer = {
  heading: "Export and import",
  exportExplain:
    "Export saves this course, with every chapter and lesson, solutions and wrong answers included, as one JSON file.",
  exportCourse: "Export course",
  exporting: "Exporting course",
  exported: (fileName: string) => `Saved as ${fileName}.`,
  exportFailed: "The course could not be exported right now. Try again in a minute.",
  exportBroken:
    "A lesson in this course could not be read, so the course was not exported. Open each lesson to find the one that does not load.",
  importHeading: "Import a lesson",
  importExplain:
    "Import adds one lesson from a JSON file as a draft at the end of the chapter you choose. Nothing in it runs. Publish it like any other lesson, after Validate passes.",
  importNeedsChapter: "Add a chapter before you import a lesson.",
  chapterLabel: "Chapter",
  fileLabel: "Lesson file",
  fileHint: "A .json file in the lesson export format.",
  importLesson: "Import lesson",
  importing: "Importing lesson",
  fileMissing: "Choose a lesson file.",
  fileTooLarge: "This file is too large to be one lesson. Choose a lesson file.",
  fileUnreadable: "This file could not be read. Choose it again.",
  notJson: "This file is not JSON. Choose a lesson file exported from Heap Academy.",
  fieldInvalid: (field: string) =>
    `The lesson was not imported: ${field} is missing or not valid. Fix it in the file and choose it again.`,
  imported: (title: string, chapter: string) =>
    `Imported "${title}" as a draft at the end of ${chapter}.`,
  slugChanged: (slug: string, wanted: string) =>
    `Another lesson in this course uses ${wanted}, so its address is ${slug}.`,
  openLesson: (title: string) => `Open ${title}`,
  failure: {
    invalid_file: "The lesson was not imported. Choose the file again.",
    import_left_draft:
      "The lesson was not imported, and an empty draft with its title may be left at the end of the chapter. Reload the page to check before you try again.",
    chapter_not_found: "That chapter is no longer in this course. Reload the page.",
    not_found: "This course no longer exists. Reload the page.",
    unavailable: "The change could not be saved right now. Try again in a minute.",
    invalid_input: "The lesson was not imported. Choose the file again.",
  },
} as const;

/** The lesson editor (docs/spec/03-experience.md section 7.4). */
export const lessonEditor = {
  metaTitle: "Edit lesson",
  loadFailed: "This lesson could not be loaded. Reload the page to try again.",
  statusNow: { draft: "Draft", published: "Published", archived: "Archived" },
  /** The label of a neutral notice, such as how a published lesson's code changes. */
  noteLabel: "Note",
  unsavedWarning: "You have unsaved changes to this lesson. Leave without saving them?",
  detailsHeading: "Details",
  titleLabel: "Title",
  titleHint: "1 to 60 characters.",
  slugLabel: "Address",
  slugHint:
    "Lowercase letters, digits and hyphens, such as ask-then-answer. Unique in this course.",
  chapterLabel: "Chapter",
  chapterHint: "Moving the lesson to another chapter puts it last there.",
  xpLabel: "XP",
  xpHint: "A whole number from 5 to 50. XP already earned does not change.",
  instructionsLabel: "Instructions in Markdown",
  instructionsHint:
    "Headings of level two and three, emphasis, code, fenced code blocks, lists, tables, quotes and https links. Anything else is dropped. Needed before publishing.",
  previewHeading: "Preview",
  previewMetaTitle: "Lesson preview",
  backToEditor: "Back to the lesson editor",
  previewLoadFailed: "The preview could not be loaded. Reload the page to try again.",
  previewDescription: "Exactly as learners will see it.",
  previewEmpty: "Nothing to preview yet. Write the instructions in the Markdown field.",
  previewUpdating: "Updating the preview",
  previewFailed: "The preview could not be updated. It shows the last version that worked.",
  hintsLabel: "Hints",
  hintsHint:
    "Up to five, each at most 300 characters. Learners see them one at a time. Text between backticks shows as code.",
  hintLabel: (n: number) => `Hint ${String(n)} (optional)`,
  codeHeading: "Code",
  starterLabel: "Starter",
  starterHint: "What the learner sees first. It may be empty.",
  solutionLabel: "Solution",
  solutionHint: "Your correct answer. Only admins ever see it.",
  wrongAnswersLabel: "Wrong answers",
  wrongAnswersHint:
    "Up to three programs a learner might write by mistake. Each must fail at least one test case before the lesson can be published.",
  wrongAnswersEmpty: "No wrong answers yet.",
  wrongAnswerLabel: (n: number) => `Wrong answer ${String(n)}: what the mistake is`,
  wrongAnswerCodeLabel: (n: number) => `Wrong answer ${String(n)}: code`,
  addWrongAnswer: "Add a wrong answer",
  removeWrongAnswer: (n: number) => `Remove wrong answer ${String(n)}`,
  removeShort: "Remove",
  publishedCodeNote:
    "This lesson is published. A change to its starter, solution, wrong answers or test cases is saved only together with a passing validation.",
  testCasesHeading: "Test cases",
  fieldInvalid: {
    title: "Enter a title of 1 to 60 characters.",
    slug: "Use lowercase letters, digits and single hyphens, up to 60 characters.",
    xp: "Enter a whole number from 5 to 50.",
    instructionsMd: "Keep the instructions to 20,000 characters.",
    hint: "Keep each hint to 300 characters.",
    starterCode: "Keep the starter to 10,000 characters.",
    solutionCode: "Keep the solution to 10,000 characters.",
    wrongAnswerLabel: "Say what the mistake is, in 1 to 80 characters.",
    wrongAnswerCode: "Keep each wrong answer to 10,000 characters.",
  },
  failure: {
    slug_taken: "Another lesson in this course already uses this address. Choose a different one.",
    stale:
      "This lesson was changed somewhere else after you opened it, so your change was not saved. Reloading shows the newer version and drops what you typed here, so copy anything you want to keep first.",
    needs_validation:
      "This lesson is published. A change to its starter, solution, wrong answers or test cases is saved only together with a passing validation, so nothing was saved.",
    published_incomplete:
      "A published lesson needs instructions and at least one test case, so nothing was saved.",
    chapter_not_found: "That chapter is no longer in this course. Reload the page.",
    slug_needed: "Write a title with letters or digits, so the lesson gets an address.",
    not_found: "This lesson no longer exists. Go back to the course.",
    unavailable: "The lesson could not be saved right now. Try again in a minute.",
    invalid_input: "Some of the values were not accepted. Check them and save again.",
  },
} as const;

/** The status of one lesson, on the lesson editor's Settings tab (docs/spec/10-redesign-plan.md section 5.1; FR-ADM-09). */
export const lessonStatus = {
  heading: "Status",
  now: (status: string) => `This lesson is ${status}.`,
  name: { draft: "a draft", published: "published", archived: "archived" },
  explain: {
    draft: "Only admins can see it, in the dashboard.",
    published: "Learners can open it while its course is published.",
    archived: "It is gone from the site. Learners keep their completions.",
  },
  action: { draft: "Move back to draft", restore: "Restore as draft", archived: "Archive" },
  changing: "Changing status",
  changed: (status: string) => `The lesson is now ${status}.`,
  confirmTitle: {
    draft: "Move this lesson back to draft?",
    restore: "Restore this lesson as a draft?",
    archived: "Archive this lesson?",
  },
  confirmBody: {
    draft:
      "Learners will no longer see this lesson on the site. Their completions are kept, and publishing it again brings it back.",
    restore:
      "It comes back as a draft, so learners still do not see it. Save and publish puts it on the site again.",
    archived:
      "Learners will not see this lesson on the site. Anyone who completed it keeps the completion and its XP. You can restore it as a draft later.",
  },
  cancel: "Cancel",
  /** Why a status change was refused. A refused Publish save uses the save's messages. */
  failure: {
    needs_validation:
      "The lesson changed after its last passing validation, so it was not published. Press Save and publish, which validates it first.",
    published_incomplete:
      "A published lesson needs instructions and at least one test case, so it was not published.",
    status_not_allowed:
      "The lesson's status was changed somewhere else, so this change was not made. Reloading shows it and drops what you typed here, so copy anything you want to keep first.",
    stale:
      "This lesson was changed somewhere else after you opened it, so its status did not change. Reloading shows the newer version and drops what you typed here, so copy anything you want to keep first.",
    not_found: "This lesson no longer exists. Go back to the course.",
    unavailable: "The status could not be changed right now. Try again in a minute.",
    invalid_input: "The change was not accepted. Reload the page and try again.",
  },
} as const;

const count = new Intl.NumberFormat("en");

const testCaseGroup = (n: number) => `Test case ${String(n)}`;
const testCaseTitleName = (name: string) => (name.trim() === "" ? ": no name yet" : `: ${name}`);

/** The test case list of the lesson editor (docs/spec/03-experience.md section 7.5; FR-ADM-05). */
export const testCaseList = {
  intro: (limit: number) =>
    `Each test case runs the program on its own and compares what it prints. Learners see every test case, including its follow-up code. A lesson has 1 to ${count.format(limit)}.`,
  empty: "No test case yet. A lesson needs at least one before it can be published.",
  full: (limit: number) =>
    `This lesson has ${count.format(limit)} test cases, the most a lesson can have.`,
  add: "Add a test case",
  /** The group around one test case's fields, and the number at the start of its title. */
  group: testCaseGroup,
  /** The rest of the title after the number; title() is the two together. */
  titleName: testCaseTitleName,
  title: (n: number, name: string) => `${testCaseGroup(n)}${testCaseTitleName(name)}`,
  nameLabel: "Name",
  nameHint: (limit: number) =>
    `What the learner reads, written as a requirement, such as: Prints the total on one line. Text between backticks shows as code. 1 to ${count.format(limit)} characters.`,
  stdinLabel: "Input",
  stdinHint: "What the program is given, one answer per line. It may be empty.",
  expectedLabel: "Expected output",
  expectedHint: "Exactly what the program must print. A prompt given to input() is part of it.",
  matchLabel: "How to compare",
  matchHint: "Letter case and spaces at the start of a line always count.",
  match: {
    normalized: "Ignore spaces at line ends and blank lines at the end",
    exact: "Character for character",
    contains: "The output contains this text",
  },
  hintLabel: "Hint (optional)",
  hintHint:
    "Shown when this test case fails. Say what to look at, never the answer. Text between backticks shows as code.",
  afterCodeLabel: "Follow-up code (optional)",
  afterCodeHint:
    "Python that runs after the learner's program, for checking a variable or calling a function.",
  duplicate: (name: string) => `Duplicate: ${name}`,
  duplicateShort: "Duplicate",
  remove: (name: string) => `Delete: ${name}`,
  removeShort: "Delete",
  problem: {
    nameMissing: "Give this test case a name.",
    tooLong: {
      name: (limit: number) => `Keep the name to ${count.format(limit)} characters.`,
      stdin: (limit: number) => `Keep the input to ${count.format(limit)} characters.`,
      expected: (limit: number) => `Keep the expected output to ${count.format(limit)} characters.`,
      hint: (limit: number) => `Keep the hint to ${count.format(limit)} characters.`,
      afterCode: (limit: number) => `Keep the follow-up code to ${count.format(limit)} characters.`,
      name_ar: (limit: number) => `Keep the Arabic name to ${count.format(limit)} characters.`,
      hint_ar: (limit: number) => `Keep the Arabic hint to ${count.format(limit)} characters.`,
    },
  },
} as const;

const listed = (items: readonly string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1] ?? ""}`;

/** Validate in the lesson editor (docs/spec/03-experience.md section 7.6; FR-ADM-06, FR-ADM-07). */
export const validation = {
  intro:
    "Validate runs the solution, the starter and each wrong answer against every test case, in the same Python learners use. A lesson is published only when every rule passed for the lesson as it is in the editor.",
  pythonLabel: "Python",
  python: {
    loading: "Loading. Validate waits for it.",
    ready: "Ready.",
    failed: "Python could not start, so nothing can be validated.",
  },
  retry: "Try again",
  checklistLabel: "Checklist",
  rule: {
    complete: "The lesson has a title, an address, instructions and at least one test case.",
    solution_passes: "The solution passes every test case.",
    starter_fails: "The starter fails at least one test case.",
    wrong_answers_fail: "Every wrong answer fails at least one test case.",
    no_time_limit: "No run reached the time limit.",
  },
  state: { passed: "Passed", failed: "Failed", not_run: "Not checked" },
  part: {
    title: "a title",
    slug: "an address",
    instructions: "instructions",
    test_cases: "a test case",
  },
  missing: (parts: readonly string[]) => `Still missing: ${listed(parts)}.`,
  testCaseRef: (n: number, name: string) =>
    name.trim() === "" ? `test case ${String(n)}` : `test case ${String(n)} (${name})`,
  solutionFailed: (cases: readonly string[]) =>
    cases.length === 1
      ? `The solution did not pass ${listed(cases)}. Open it to see what the solution printed.`
      : `The solution did not pass ${listed(cases)}. Open each to see what the solution printed.`,
  /** Opens one of the test cases the solution failed, in the test case list. */
  openTestCase: (ref: string) => `Open ${ref}`,
  starterPasses:
    "The starter passes every test case, so a learner would have nothing to do. Change the starter, or make a test case stricter.",
  wrongAnswersPass: (numbers: readonly number[]) =>
    numbers.length === 1
      ? `Wrong answer ${String(numbers[0])} passes every test case. Add a test case that this mistake fails.`
      : `Wrong answers ${listed(numbers.map(String))} pass every test case. Add a test case that each of these mistakes fails.`,
  program: {
    solution: "the solution",
    starter: "the starter",
    wrongAnswer: (n: number) => `wrong answer ${String(n)}`,
  },
  timedOut: (seconds: number, programs: readonly string[]) =>
    `Stopped at the ${count.format(seconds)} second limit: ${listed(programs)}. Look for a loop that never ends.`,
  validate: "Validate",
  validating: "Validating",
  validatesWhenReady: "Validates when Python is ready",
  stop: "Stop",
  status: {
    running: "Validating the lesson.",
    stopping: "Stopping the validation.",
    passed: "Validation finished. Every rule passed.",
    failed: (n: number) =>
      n === 1
        ? "Validation finished. 1 rule failed."
        : `Validation finished. ${String(n)} rules failed.`,
    stopped: "Validation stopped. No rule was decided.",
  },
  unavailableLabel: "Error",
  unavailable:
    "Python could not run the programs, so nothing was checked. Press Validate to try again.",
  unavailableStart:
    "Python could not start, so nothing was checked. Press Try again, then Validate.",
  outdatedLabel: "Note",
  outdated: "You changed the lesson after this validation. Validate again before publishing.",
  /** The solution's result inside one test case (section 7.5). */
  solutionHeading: "What the solution printed",
  verdict: { pass: "Passed", fail: "Failed", not_run: "Not run" },
  /** The verdict in a test case's title, as a screen reader reads it after the name. */
  titleVerdict: (verdict: string) => `, ${verdict}`,
  reason: {
    mismatch: "The output is different from the expected output.",
    program_error: "The solution stopped with an error.",
    after_code_error: "The follow-up code stopped with an error.",
    output_limit: (limit: number) =>
      `The solution printed more than ${count.format(limit)} characters.`,
    time_limit: (seconds: number) =>
      `The solution reached the ${count.format(seconds)} second limit.`,
    stopped: "The validation was stopped.",
    crashed: "Python stopped working during this test case.",
  },
  /** Python's own message, which names the error, such as "ValueError: invalid literal". */
  error: (message: string, line: number | undefined) =>
    line === undefined ? message : `Line ${String(line)}: ${message}`,
  noOutput: "Nothing was printed.",
  truncated: (limit: number) => `The output was cut at ${count.format(limit)} characters.`,
  cleaned:
    "Control characters were removed from this output, so it cannot be copied into the expected output.",
  verdictOutdated:
    "You changed the expected output or how to compare after this validation. Validate again for a verdict.",
  fill: "Fill from solution",
  fillLabel: (name: string) => `Fill from solution: ${name}`,
} as const;

/** The two parts of the dashboard, in its header (docs/spec/10-redesign-plan.md section 5). */
export const adminNav = {
  label: "Dashboard",
  content: "Content",
  learners: "Learners",
} as const;

const position = (index: number, total: number) => `${String(index + 1)} of ${String(total)}`;

/** The content tree, the dashboard's left pane (section 5.1). */
export const contentTree = {
  label: "Courses, chapters and lessons",
  heading: "Courses",
  empty: "No courses yet. Add the first one.",
  loadFailed: "The content could not be loaded. Reload the page to try again.",
  addCourse: "Course",
  addCourseLabel: "Add a course",
  addChapter: "Chapter",
  addChapterLabel: (course: string) => `Add a chapter to ${course}`,
  addLesson: "Lesson",
  addLessonLabel: (chapter: string) => `Add a lesson to ${chapter}`,
  /** The title a new chapter or lesson starts with, until the owner renames it. */
  newChapterTitle: "New chapter",
  newLessonTitle: "New lesson",
  chapterLine: (number: number, title: string) => `${String(number)} · ${title}`,
  lessonCount: (count: number) => (count === 1 ? "1 lesson" : `${String(count)} lessons`),
  noChapters: "No chapters yet.",
  noLessons: "No lessons yet.",
  showCourse: (title: string) => `Show the chapters of ${title}`,
  status: { draft: "Draft", published: "Published", archived: "Archived" },
  showArchived: "Show archived",
  reorder: (title: string) => `Reorder ${title}`,
  roleDescription: "sortable item",
  instructions:
    "To move it, press Space or Enter, use the Up and Down arrow keys, then press Space or Enter again to drop it. Escape puts it back.",
  pickedUp: (title: string, index: number, total: number) =>
    `Picked up ${title}, at place ${position(index, total)}.`,
  movedTo: (title: string, index: number, total: number) =>
    `${title} is now at place ${position(index, total)}.`,
  dropped: (title: string, index: number, total: number) =>
    `Dropped ${title} at place ${position(index, total)}. Saving the order.`,
  cancelled: (title: string) => `Moving ${title} was cancelled. It is back where it was.`,
  moved: "Order saved.",
  moveFailed: "The new order was not saved, so the list is back as it was. Try again in a minute.",
  moveStale:
    "The order changed somewhere else, so this move was not saved and the list is back as it was. Reload the page to see the latest order.",
  addLessonFailed: "The lesson could not be added right now. Try again in a minute.",
  addChapterFailed: "The chapter could not be added right now. Try again in a minute.",
  errorLabel: "Error",
} as const;

/** The editors' shared header and tabs (section 5.1). */
export const editorFrame = {
  breadcrumbLabel: "Breadcrumb",
  content: "Content",
  tabsLabel: "Parts of this lesson",
  courseTabsLabel: "Parts of this course",
  english: "English",
  arabic: "Arabic",
  /** The Arabic tab when the lesson or course would be shown in English on /ar. */
  arabicMissing: "Arabic · missing",
  codeAndTests: "Code and tests",
  chapters: "Chapters",
  settings: "Settings",
  unsaved: "Unsaved changes",
  allSaved: "All changes saved",
  validatedAgo: (minutes: number) =>
    minutes < 1
      ? "Validated just now"
      : minutes === 1
        ? "Validated 1 min ago"
        : minutes < 60
          ? `Validated ${String(minutes)} min ago`
          : minutes < 120
            ? "Validated 1 hour ago"
            : minutes < 48 * 60
              ? `Validated ${String(Math.floor(minutes / 60))} hours ago`
              : `Validated ${String(Math.floor(minutes / (24 * 60)))} days ago`,
  notValidated: "Not validated since the last change",
  preview: "Preview",
  saveDraft: "Save draft",
  saveArchived: "Save",
  saveAndPublish: "Save and publish",
  publishing: "Publishing",
  saving: "Saving",
  published: "Saved and published.",
  savedDraft: "Draft saved.",
  /** Save and publish ran the validation first, and a rule failed. */
  notPublished: "Nothing was saved or published. These rules failed:",
  notPublishedStopped: "The validation was stopped, so nothing was saved or published.",
  notPublishedUnavailable:
    "Python could not run the programs, so nothing was saved or published. Try again in a minute.",
  notPublishedStart:
    "Python could not start, so nothing was saved or published. Press Try again in the checklist, then Save and publish.",
  openChecklist: "Open the checklist",
} as const;

/** Arabic beside English, in the editors (sections 4.2 and 5.1). */
export const arabicFields = {
  intro:
    "Arabic is optional. A lesson is shown in Arabic on the Arabic site when its title and instructions are both written here; otherwise learners there see the English with a note. Code, program output and expected output are never translated.",
  courseIntro:
    "Arabic is optional. The course card is shown in Arabic on the Arabic site when its title and summary are both written here.",
  titleLabel: "Title in Arabic",
  summaryLabel: "Summary in Arabic",
  instructionsLabel: "Instructions in Arabic, in Markdown",
  hintLabel: (n: number) => `Hint ${String(n)} in Arabic (optional)`,
  outcomeLabel: (n: number) => `Outcome ${String(n)} in Arabic (optional)`,
  /** The English line an Arabic line stands beside. */
  besideEnglish: (english: string) => `English: ${english}`,
  noEnglishLine: "The English line is empty, so this line is not used.",
  previewHeading: "Arabic preview",
  hintsHint:
    "Each line stands beside the English hint with the same number. Leave a line empty to show the English hint there.",
  outcomesHint:
    "Each line stands beside the English outcome with the same number. Leave a line empty to show the English outcome there.",
  fieldInvalid: {
    titleAr: "Keep the Arabic title to 60 characters.",
    summaryAr: "Keep the Arabic summary to 140 characters.",
    instructionsMdAr: "Keep the Arabic instructions to 20,000 characters.",
    hintAr: "Write the English hint first, and keep each Arabic hint to 300 characters.",
    outcomeAr: "Write the English outcome first, and keep each Arabic outcome to 140 characters.",
  },
  chapterTitleLabel: (title: string) => `Arabic title for ${title} (optional)`,
  chapterSummaryLabel: (title: string) => `Arabic summary for ${title} (optional)`,
  testCaseArabic: "Arabic name and hint",
  testNameLabel: (n: number) => `Test case ${String(n)}: name in Arabic (optional)`,
  testHintLabel: (n: number) => `Test case ${String(n)}: hint in Arabic (optional)`,
  testArabicHint:
    "Shown on the Arabic site in a translated lesson. Text between backticks shows as code.",
} as const;

/** A course's Settings tab (section 5.1). */
export const courseSettings = {
  trackLabel: "Track",
  trackHint: "The course card's color and mark on the catalog.",
  track: { python: "Python", "machine-learning": "Machine Learning", java: "Java" },
  levelLabel: "Level",
  levelHint: "Shown on the course card.",
  level: { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" },
  detailsHeading: "Address, track and level",
  announceLabel: "Show as soon on the catalog",
  announceHelp:
    "The home page and the course list show its title and summary with a Soon badge. Anyone can also read, through the site's public data, its outcomes in English and Arabic and when it was created and last changed. Its chapters and lessons stay hidden until you publish it.",
  announceDraftOnly:
    "Only a draft can be marked Soon on the catalog. Publishing or archiving the course turns this off.",
} as const;

/** A lesson's Settings tab (section 5.1). */
export const lessonSettings = {
  placeHeading: "Place in the chapter",
  place: (index: number, count: number) => `Lesson ${String(index + 1)} of ${String(count)}.`,
  moved: "Moved.",
  moveUnsaved: "Save your changes before moving the lesson.",
  toolsHeading: "Copy and export",
  duplicate: "Duplicate",
  duplicating: "Duplicating",
  duplicateExplain:
    "Duplicate makes a draft copy of the lesson as it was last saved, at the end of this chapter, and opens it.",
  exportLesson: "Export JSON",
  exporting: "Exporting",
  exportExplain:
    "Export JSON saves the lesson as it was last saved, solution and wrong answers included, as one file you can import into any course.",
  exported: (fileName: string) => `Saved as ${fileName}.`,
  deleteHeading: "Delete",
  deleteExplain:
    "Only a draft that no learner completed can be deleted. A published or archived lesson is archived or restored instead.",
  delete: "Delete lesson",
  deleting: "Deleting",
  deleteTitle: "Delete this lesson?",
  deleteBody: (title: string, slug: string) =>
    `Deleting removes the draft "${title}" at the address ${slug}, its solution and its test cases. You cannot undo this.`,
  cancel: "Cancel",
  failure: {
    has_completions:
      "Learners completed this lesson, so it cannot be deleted. Archive it to take it off the site.",
    status_not_allowed:
      "Only a draft can be deleted, and this lesson is no longer a draft. Reload the page.",
    lesson_broken:
      "This lesson's test cases could not be read, so it was not copied. Open Code and tests to find the one that does not load.",
    export_broken:
      "This lesson's test cases could not be read, so it was not exported. Open Code and tests to find the one that does not load.",
    import_left_draft:
      "The copy was not made, and an empty draft may be left at the end of the chapter. Reload the page to check before you try again.",
    chapter_not_found: "That chapter is no longer in this course. Reload the page.",
    cannot_move: "The order changed since this page loaded. Reload the page and try again.",
    not_found: "This lesson no longer exists. Go back to the course.",
    unavailable: "This could not be done right now. Try again in a minute.",
    invalid_input: "The change was not accepted. Reload the page and try again.",
  },
} as const;

/** The Learners page (section 5.3; FR-ADM-13). */
export const learners = {
  title: "Learners",
  intro: (days: number) =>
    `How many learners completed each lesson, in all and in the last ${String(days)} days.`,
  loadFailed: "The counts could not be loaded. Reload the page to try again.",
  empty: "No courses yet, so there is nothing to count.",
  tableCaption: (course: string) => `Completions in ${course}`,
  columnLesson: "Lesson",
  columnStatus: "Status",
  columnAll: "Completions",
  columnRecent: (days: number) => `Last ${String(days)} days`,
  courseTotal: "Course total",
  chapterRow: (number: number, title: string) => `Chapter ${String(number)}: ${title}`,
  noLessons: "No lessons in this course yet.",
  status: { draft: "Draft", published: "Published", archived: "Archived" },
  count: (n: number) => count.format(n),
  errorLabel: "Error",
} as const;

/**
 * A learner's own name inside a sentence, isolated, so a right-to-left name
 * keeps the sentence's order (FIRST STRONG ISOLATE and POP DIRECTIONAL
 * ISOLATE, written as escapes).
 */
const isolated = (name: string) => `\u2068${name}\u2069`;

/** The Learners page's Leaderboard section (docs/spec/15-leaderboard-and-frames-plan.md section 2.7). */
export const leaderboardAdmin = {
  heading: "Leaderboard",
  intro:
    "The first 50 learners on the public leaderboard, and the learners you removed from it. A removed learner's name and picture show nowhere.",
  loadFailed: "The leaderboard could not be loaded. Reload the page to try again.",
  listedCaption: "The first 50 learners on the leaderboard",
  columnPlace: "Place",
  columnPicture: "Picture",
  columnName: "Name",
  columnXp: "XP",
  columnAction: "Action",
  xp: (n: number) => `${count.format(n)}\u00A0XP`,
  noneListed: "Nobody is on the leaderboard yet.",
  remove: "Remove from leaderboard",
  removeTitle: (name: string) => `Remove ${isolated(name)} from the leaderboard?`,
  removeBody:
    "Their name and picture leave the leaderboard at once, everywhere. They cannot join again until you allow them.",
  cancel: "Cancel",
  removedHeading: "Removed",
  removedCaption: "Learners removed from the leaderboard",
  noneRemoved: "You have not removed anyone.",
  allow: "Allow again",
  allowLabel: (name: string) => `Allow again: ${isolated(name)}`,
  removeLabel: (name: string) => `Remove from leaderboard: ${isolated(name)}`,
  removedDone: (name: string) => `${isolated(name)} is removed from the leaderboard.`,
  allowedDone: (name: string) =>
    `${isolated(name)} can join the leaderboard again. They are listed once they join and have XP.`,
  saveFailed: "That could not be saved. Nothing changed. Try again.",
  notFound: "That learner is no longer in this list. Reload the page.",
  errorLabel: "Error",
  successLabel: "Done",
} as const;
