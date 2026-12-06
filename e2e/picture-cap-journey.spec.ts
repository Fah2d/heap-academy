import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { expect, test } from "@playwright/test";
import { sql, sqlRows } from "./admin-helpers";

// WP-12.1 security review 1, MAJOR 1 (T-14, T-25): a learner holding their
// own session can send uploads straight to Storage, all at the same moment.
// The bucket's insert policy allows three objects in a folder, and a count
// taken by each upload before the others commit would let them all pass.
// pgTAP runs in one session, so this test, in the `stack` project, opens two
// sessions of its own through the local stack's database container, as the
// same learner, the way two Storage requests would arrive. Nothing waits for
// time: the second upload is seen waiting on the folder's lock in pg_locks,
// or seen finished, before the first commits.

const USER = "00000000-0000-4000-8000-000000002001";
const name = (digit: string) => `${USER}/${digit.repeat(32)}.webp`;

/** A psql session as the learner, fed one line at a time. */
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
      "--echo-errors",
    ]);
    this.process.stdout.on("data", (chunk: Buffer) => {
      this.output += chunk.toString("utf8");
    });
    this.process.stderr.on("data", (chunk: Buffer) => {
      this.output += chunk.toString("utf8");
    });
    this.send("begin;");
    this.send("set local role authenticated;");
    this.send(
      `select 'claims' || set_config('request.jwt.claims', '{"sub":"${USER}","role":"authenticated"}', true) is not null;`,
    );
  }

  send(line: string) {
    this.process.stdin.write(`${line}\n`);
  }

  /** Inserts an object, then prints a marker once the statement has finished, with or without an error. */
  insert(object: string, marker: string) {
    this.send(`insert into storage.objects (bucket_id, name) values ('avatars', '${object}');`);
    this.send(`\\echo ${marker}`);
  }

  async close() {
    this.send("\\q");
    this.process.stdin.end();
    await new Promise((resolve) => this.process.on("close", resolve));
  }
}

function folderCount(): number {
  const [[count = ""] = []] = sqlRows(
    `select count(*) from storage.objects where bucket_id = 'avatars' and name like '${USER}/%';`,
  );
  return Number(count);
}

function cleanUp() {
  sql(`select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where bucket_id = 'avatars' and name like '${USER}/%';
delete from auth.users where id = '${USER}';`);
}

test.beforeAll(() => {
  cleanUp();
  sql(`insert into auth.users (id, email) values ('${USER}', 'picture-cap@example.test');`);
});

test.afterAll(cleanUp);

test("[T-14] [T-25] uploads sent at the same moment cannot pass a folder's cap of three objects", async () => {
  const first = new Session();
  const second = new Session();
  try {
    // The first upload request fills the folder to the cap and stays open.
    first.insert(name("1"), "first-1");
    first.insert(name("2"), "first-2");
    first.insert(name("3"), "first-3");
    await expect.poll(() => first.output).toContain("first-3");
    expect(first.output).not.toContain("ERROR");

    // The second arrives before the first commits: it must wait for it.
    second.insert(name("4"), "second-done");
    await expect
      .poll(() => {
        const [[waiting = ""] = []] = sqlRows(
          "select count(*) from pg_locks where locktype = 'advisory' and not granted;",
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
  expect(folderCount()).toBe(3);
});
