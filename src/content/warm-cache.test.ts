import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, type FakeDb } from "../../scripts/testing/fake-db";

// WP-5.1: a page view with a warm cache makes no database query
// (docs/spec/02-architecture.md section 12). The framework's data cache is
// replaced by one that keeps each answer under its key parts and arguments,
// as the real one does, and keeps nothing when the read throws.

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  db: null as unknown as FakeDb,
  store: new Map<string, unknown>(),
  database: "http://127.0.0.1:54321",
  clients: [] as string[],
  keys: [] as string[],
}));

vi.mock("next/cache", () => ({
  unstable_cache:
    (read: (...args: unknown[]) => Promise<unknown>, keyParts: string[]) =>
    async (...args: unknown[]) => {
      const key = JSON.stringify([keyParts, args]);
      state.keys.push(key);
      if (state.store.has(key)) return state.store.get(key);
      const value = await read(...args);
      state.store.set(key, value);
      return value;
    },
  updateTag: () => undefined,
}));
vi.mock("@/infrastructure/db/public-client", () => ({
  createPublicClient: (address: string) => {
    state.clients.push(address);
    return state.db;
  },
  publicDatabaseAddress: () => state.database,
}));
vi.mock("@/infrastructure/logging/logger", () => ({ log: () => undefined }));

const content = await import("./index");
const { cachedReader } = await import("./published");

/** A course's fields beside its texts, with no Arabic written. */
const ENGLISH_COURSE = {
  title_ar: null,
  summary_ar: null,
  track: "python",
  level: "beginner",
  status: "published",
  announced: false,
};

const course = {
  slug: "one",
  title: "One",
  summary: "S",
  outcomes: [],
  ...ENGLISH_COURSE,
  outcomes_ar: null,
  chapters: [
    {
      id: "00000000-0000-4000-8000-000000000d01",
      title: "First",
      title_ar: null,
      summary: "",
      summary_ar: null,
      position: 0,
      lessons: [
        {
          id: "00000000-0000-4000-8000-0000000001a1",
          slug: "a",
          title: "A",
          title_ar: null,
          instructions_md_ar: null,
          xp: 10,
          position: 0,
        },
      ],
    },
  ],
};

/** A course list row whose one chapter holds one lesson. */
const row = (slug: string, title: string, lesson: string, id: string) => ({
  slug,
  title,
  summary: "S",
  ...ENGLISH_COURSE,
  chapters: [{ position: 0, lessons: [{ id, slug: lesson, position: 0 }] }],
});

const list = { data: [row("one", "One", "a", "00000000-0000-4000-8000-0000000001a1")] };

beforeEach(() => {
  state.db = fakeDb();
  state.store.clear();
  state.database = "http://127.0.0.1:54321";
  state.clients = [];
  state.keys = [];
});

describe("published content with a warm cache [FR-ADM-11]", () => {
  it("reads the course list from the database once, then from the cache", async () => {
    state.db.answer(list);
    const first = await content.publishedCourses("en");
    const second = await content.publishedCourses("en");
    expect(second).toEqual(first);
    expect(state.db.calls).toHaveLength(1);
  });

  it("reads a course page from the database once, then from the cache", async () => {
    state.db.answer(list, { data: course });
    const first = await content.publishedCourse("one", "en");
    const second = await content.publishedCourse("one", "en");
    expect(second).toEqual(first);
    expect(first.ok && first.value?.title).toBe("One");
    // The course list, read first to rule out a made-up address, and the course.
    expect(state.db.calls).toHaveLength(2);
  });

  it("keeps no failed read, so the next view asks the database again", async () => {
    state.db.answer(list, { error: { code: "57014" } }, { data: course });
    expect(await content.publishedCourse("one", "en")).toEqual({ ok: false });
    const retried = await content.publishedCourse("one", "en");
    expect(retried.ok && retried.value?.slug).toBe("one");
    // The list once (kept), the failed course read, then the course again.
    expect(state.db.calls).toHaveLength(3);
  });
  // The cache is kept on disk and shared by every server of one build, so an
  // answer read from one database must never answer for another.
  it("keeps the answers of two databases apart", async () => {
    state.db.answer(list, {
      data: [row("two", "Two", "b", "00000000-0000-4000-8000-0000000001b1")],
    });
    const first = await content.publishedCourses("en");
    state.database = "http://127.0.0.1:1";
    const second = await content.publishedCourses("en");
    expect(first.ok && first.value.map((row) => row.slug)).toEqual(["one"]);
    expect(second.ok && second.value.map((row) => row.slug)).toEqual(["two"]);
    expect(state.db.calls).toHaveLength(2);
  });

  it("keeps a course page of two databases apart", async () => {
    state.db.answer(list, { data: course }, list, { data: { ...course, title: "Other" } });
    const first = await content.publishedCourse("one", "en");
    state.database = "http://127.0.0.1:1";
    const second = await content.publishedCourse("one", "en");
    expect(first.ok && first.value?.title).toBe("One");
    expect(second.ok && second.value?.title).toBe("Other");
    expect(state.db.calls).toHaveLength(4);
  });

  // An English answer must never serve an Arabic page, or the other way.
  it("[NFR-I18N-04] keeps the answers of the two languages apart", async () => {
    state.db.answer(list, {
      data: [
        {
          ...row("one", "One", "a", "00000000-0000-4000-8000-0000000001a1"),
          title_ar: "واحد",
          summary_ar: "م",
        },
      ],
    });
    const english = await content.publishedCourses("en");
    const arabic = await content.publishedCourses("ar");
    expect(english.ok && english.value[0]?.title).toBe("One");
    expect(arabic.ok && arabic.value[0]?.title).toBe("واحد");
    expect(await content.publishedCourses("en")).toEqual(english);
    expect(await content.publishedCourses("ar")).toEqual(arabic);
    expect(state.db.calls).toHaveLength(2);
  });

  it("keeps a lesson of two databases apart", async () => {
    const lesson = (title: string) => ({
      data: {
        id: "00000000-0000-4000-8000-00000000a001",
        slug: "a",
        title,
        xp: 10,
        instructions_md: "",
        hints: [],
        starter_code: "",
        tests: [],
        courses: { slug: "one", title: "One", title_ar: null, summary_ar: null },
        title_ar: null,
        instructions_md_ar: null,
        hints_ar: null,
      },
    });
    state.db.answer(lesson("A"), lesson("Other"));
    const first = await content.publishedLesson("one", "a", "en");
    expect(await content.publishedLesson("one", "a", "en")).toEqual(first);
    state.database = "http://127.0.0.1:1";
    const second = await content.publishedLesson("one", "a", "en");
    expect(first.ok && first.value?.title).toBe("A");
    expect(second.ok && second.value?.title).toBe("Other");
    expect(state.db.calls).toHaveLength(2);
  });

  // The address in the key and the address the client reads are one value,
  // read once per call (security review 3 of WP-5.1, MINOR 1). Each read of
  // the address here gives a new one, so reading it twice would show.
  it("builds the client with the address that formed the cache key", async () => {
    let reads = 0;
    Object.defineProperty(state, "database", {
      configurable: true,
      get: () => `http://127.0.0.1:${String(54321 + reads++)}`,
    });
    try {
      state.db.answer(list, { data: course });
      const read = await content.publishedCourse("one", "en");
      expect(read.ok && read.value?.slug).toBe("one");
      expect(state.clients).toEqual(["http://127.0.0.1:54321", "http://127.0.0.1:54322"]);
      expect(state.keys).toHaveLength(2);
      state.keys.forEach((key, index) => {
        expect(JSON.parse(key)[1][0]).toBe(state.clients[index]);
      });
    } finally {
      Object.defineProperty(state, "database", {
        configurable: true,
        writable: true,
        value: "http://127.0.0.1:54321",
      });
    }
  });

  // Two readers with one key part would share cache entries, so a lesson
  // could answer for a course (security review of WP-5.1 owner action 7).
  it("refuses a second reader with a key part already in use", () => {
    for (const keyPart of [
      "published-course-3-en",
      "published-course-3-ar",
      "published-courses-4-en",
      "published-courses-4-ar",
      "published-lesson-3-en",
      "published-lesson-3-ar",
    ]) {
      expect(() => cachedReader(keyPart, () => Promise.resolve(null), ["content:en"])).toThrow(
        `content cache: key part ${keyPart} is taken`,
      );
    }
  });
});
