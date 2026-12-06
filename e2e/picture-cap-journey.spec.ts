import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { accessToken, PUBLISHABLE_KEY, SUPABASE, sql, sqlRows } from "./admin-helpers";
import { signInWithCode } from "./sign-in-helpers";

// WP-12.1 security review 1, MAJOR 1, and code review 2, MAJOR 1 (T-14, T-25):
// a learner holding their own session can send uploads straight to Storage,
// all at the same moment. Storage checks the insert policy inside a savepoint
// it rolls back, then inserts the row with its own role, which no policy
// limits. So the cap of three objects in a folder is held by a trigger on the
// row that is committed, and uploads into one folder wait for each other.
//
// The first test sends six uploads at once through the Storage API, as a
// learner would. The second shows the waiting itself: two database sessions,
// each doing what Storage does for one upload, in the `stack` project's local
// database container. Nothing waits for time: the second upload is seen
// waiting on the folder's lock in pg_locks, or seen finished, before the
// first commits.

const USER = "00000000-0000-4000-8000-000000002001";
const name = (folder: string, digit: string) => `${folder}/${digit.repeat(32)}.webp`;

function folderCount(folder: string): number {
  const [[count = ""] = []] = sqlRows(
    `select count(*) from storage.objects where bucket_id = 'avatars' and name like '${folder}/%';`,
  );
  return Number(count);
}

function emptyFolder(folder: string) {
  sql(`select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where bucket_id = 'avatars' and name like '${folder}/%';`);
}

/** The `sub` of an access token, the learner's user ID. */
function subject(token: string): string {
  const [, payload = ""] = token.split(".");
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { sub: string };
  return claims.sub;
}

test("[T-14] [T-25] six uploads sent at once through Storage leave three objects in the folder", async ({
  page,
  request,
}) => {
  await signInWithCode(page, request, `picture-cap-${String(Date.now())}@example.test`);
  const token = await accessToken(page);
  const folder = subject(token);
  emptyFolder(folder);
  try {
    // Any bytes: the bucket checks only the declared type, as "Risks" says.
    const body = Buffer.from("RIFF\0\0\0\0WEBP");
    const statuses = await Promise.all(
      Array.from({ length: 6 }, async () => {
        const response = await request.post(
          `${SUPABASE}/storage/v1/object/avatars/${folder}/${randomBytes(16).toString("hex")}.webp`,
          {
            headers: {
              apikey: PUBLISHABLE_KEY,
              authorization: `Bearer ${token}`,
              "content-type": "image/webp",
            },
            data: body,
          },
        );
        return response.ok();
      }),
    );
    expect(statuses.filter(Boolean)).toHaveLength(3);
    expect(folderCount(folder)).toBe(3);
  } finally {
    emptyFolder(folder);
  }
});

/** A psql session in the local database, fed one line at a time. */
class Session {
  private readonly process: ChildProcessWithoutNullStreams;
  output = "";

  constructor() {
    this.process = spawn("docker", [
      "exec",
      "-i",
      "supabase_db_heap-academy",
      "psql",
      "-U",
      "postgres",
      "--no-psqlrc",
      "--quiet",
      "--tuples-only",
      "--echo-errors",
    ]);
    this.process.stdout.on("data", (chunk: Buffer) => {
      this.output += chunk.toString("utf8");
    });
    this.process.stderr.on("data", (chunk: Buffer) => {
      this.output += chunk.toString("utf8");
    });
    this.send("select 'backend:' || pg_backend_pid() || ':';");
    this.send("begin;");
  }

  send(line: string) {
    this.process.stdin.write(`${line}\n`);
  }

  /** The session's server process, to find its locks. */
  async backend(): Promise<string> {
    await expect.poll(() => /backend:(\d+):/.exec(this.output)?.[1]).toBeDefined();
    return /backend:(\d+):/.exec(this.output)?.[1] ?? "";
  }

  /**
   * One upload as Storage makes it: the insert policy checked as the learner
   * in a savepoint that is rolled back, then the row inserted with a role no
   * policy limits. Prints a marker once the insert has finished, with or
   * without an error.
   */
  upload(object: string, marker: string) {
    this.send("savepoint policy_check;");
    this.send("set local role authenticated;");
    this.send(
      `select set_config('request.jwt.claims', '{"sub":"${USER}","role":"authenticated"}', true) is not null;`,
    );
    this.send(`insert into storage.objects (bucket_id, name) values ('avatars', '${object}');`);
    this.send("rollback to savepoint policy_check;");
    this.send(`insert into storage.objects (bucket_id, name) values ('avatars', '${object}');`);
    this.send(`\\echo ${marker}`);
  }

  async close() {
    if (this.process.exitCode === null) {
      const closed = new Promise((resolve) => this.process.on("close", resolve));
      this.send("\\q");
      this.process.stdin.end();
      await closed;
    }
  }
}

test.describe("two uploads in the database", () => {
  test.beforeAll(() => {
    emptyFolder(USER);
    sql(`delete from auth.users where id = '${USER}';
insert into auth.users (id, email) values ('${USER}', 'picture-cap@example.test');`);
  });

  test.afterAll(() => {
    emptyFolder(USER);
    sql(`delete from auth.users where id = '${USER}';`);
  });

  test("[T-14] [T-25] an upload waits for one in progress in the same folder, then is refused past three", async () => {
    const first = new Session();
    const second = new Session();
    try {
      const secondBackend = await second.backend();
      // The first upload request fills the folder to the cap and stays open.
      first.upload(name(USER, "1"), "first-1");
      first.upload(name(USER, "2"), "first-2");
      first.upload(name(USER, "3"), "first-3");
      await expect.poll(() => first.output).toContain("first-3");
      expect(first.output).not.toContain("ERROR");

      // The second must wait for the first: the trigger takes the folder's
      // lock already in the policy check, and again on Storage's own insert.
      second.upload(name(USER, "4"), "second-done");
      await expect
        .poll(() => {
          const [[waiting = ""] = []] = sqlRows(
            `select count(*) from pg_locks where locktype = 'advisory' and not granted and pid = ${secondBackend};`,
          );
          return waiting !== "0" || second.output.includes("second-done");
        })
        .toBe(true);
      expect(second.output, "the second upload ran without waiting for the first").not.toContain(
        "second-done",
      );

      first.send("commit;");
      first.send("\\echo first-committed");
      await expect.poll(() => first.output).toContain("first-committed");
      await expect.poll(() => second.output).toContain("second-done");
      expect(second.output).toContain("new row violates row-level security policy");
      second.send("rollback;");
    } finally {
      await first.close();
      await second.close();
    }
    expect(folderCount(USER)).toBe(3);
  });
});
