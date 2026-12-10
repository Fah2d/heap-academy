import { describe, expect, it } from "vitest";
import { type LegalDocument, privacy, terms } from "./legal";

function words(content: LegalDocument): string[] {
  return [
    content.title,
    content.description,
    content.updated.text,
    content.intro,
    ...content.sections.flatMap((section) => [
      section.heading,
      ...section.blocks.flatMap((block) => {
        if (block.kind === "paragraph") return [block.text];
        if (block.kind === "list") return block.items;
        return [block.before, block.label, block.after];
      }),
    ]),
  ];
}

const privacyText = words(privacy).join("\n");
const termsText = words(terms).join("\n");

describe("legal text", () => {
  for (const content of [privacy, terms]) {
    it(`[FR-SYS-03] dates the ${content.title} with a real day, written out the same`, () => {
      expect(content.updated.iso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const day = new Date(`${content.updated.iso}T00:00:00Z`);
      expect(day.toISOString().slice(0, 10)).toBe(content.updated.iso);
      const written = new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(day);
      expect(content.updated.text).toBe(written);
    });

    it(`[FR-SYS-03] gives each section of the ${content.title} its own anchor`, () => {
      const ids = content.sections.map((section) => section.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
    });

    it(`[FR-SYS-03] writes the ${content.title} without empty text, em dashes or exclamation marks`, () => {
      for (const text of words(content)) {
        expect(text.trim()).not.toBe("");
        expect(text).not.toMatch(/[—!]/);
      }
    });
  }

  // docs/spec/06-security-privacy.md section 7.2: the processors are listed.
  it("[NFR-PRIV-01] names every processor in the privacy policy", () => {
    for (const name of ["Vercel", "Supabase", "Resend", "Cloudflare", "Google", "GitHub"]) {
      expect(privacyText, name).toContain(name);
    }
  });

  // Every row of the data inventory in docs/spec/06-security-privacy.md section 7.1.
  it("[NFR-PRIV-01] states each kind of data the inventory lists", () => {
    for (const data of [
      "email address",
      "display name",
      "time zone",
      "code that passed",
      "saved code",
      "counts page views",
      "server logs and error reports",
      "account's ID",
      "encrypted copy",
      "last signed in",
      "network address",
      "your name, your profile picture, and your Google account ID",
      "log of account events",
    ]) {
      expect(privacyText, data).toContain(data);
    }
  });

  it("[FR-SYS-03] links the terms to the privacy policy", () => {
    const links = terms.sections.flatMap((section) =>
      section.blocks.filter((block) => block.kind === "link"),
    );
    expect(links.map((block) => block.href)).toEqual(["/privacy"]);
  });

  it("[T-17] states how long the backups and the deletion email are kept", () => {
    expect(privacyText).toContain("keep it for 7 days");
    expect(privacyText).toContain("delete that email after 8 days");
    expect(privacyText).toContain("anyone can download an encrypted copy");
  });

  // docs/spec/12-profile-picture-plan.md section 5.
  // Changed by docs/spec/15-leaderboard-and-frames-plan.md section 2.8: the
  // picture is public for a learner who joined the leaderboard.
  it("[FR-PRF-02] [NFR-PRIV-01] says where a profile picture is kept, who sees it, and when it goes", () => {
    expect(privacyText).toContain(
      "Your profile picture, if you add one. We store it privately, and only you see it, unless you join the leaderboard: then everyone who opens the leaderboard sees it. We delete it when you remove it or delete your account.",
    );
    expect(privacy.updated.iso).toBe("2026-12-09");
  });

  // docs/spec/15-leaderboard-and-frames-plan.md section 2.8.
  it("[FR-LDB-02] [NFR-PRIV-01] says what the leaderboard shows, to whom, and how long a picture can stay", () => {
    expect(privacyText).toContain(
      "Your display name, which you see on your profile and can change. If you join the leaderboard, everyone who opens it sees your name.",
    );
    expect(privacyText).toContain(
      "Whether you joined the leaderboard. When you have joined and completed a lesson, the leaderboard shows your display name, your picture, your frame and your XP to everyone, signed in or not. You can leave at any time, and they stop showing within a minute. A copy of the picture can stay in a browser's cache, or our host's, for up to an hour.",
    );
  });

  // docs/spec/15-leaderboard-and-frames-plan.md section 3.5.
  it("[FR-FRM-03] [NFR-PRIV-01] says the frames bought and worn are kept, and where a worn frame shows", () => {
    expect(privacyText).toContain(
      "The frames you bought with XP, and the one you wear. A frame you wear shows on the leaderboard if you joined it.",
    );
  });

  it("[FR-LDB-04] [T-26] the terms set the rule for names and pictures on the leaderboard", () => {
    expect(termsText).toContain(
      "A name or a picture on the leaderboard must not insult or threaten anyone, and must be suitable for young learners. We can remove a learner from the leaderboard.",
    );
    expect(terms.updated.iso).toBe("2026-12-09");
  });

  // docs/spec/06-security-privacy.md section 7.2.
  it("[FR-SYS-03] says that a learner deletes the account without contacting anyone", () => {
    expect(privacyText).toContain("You can delete your account yourself");
    expect(privacyText).toContain("You do not need to contact anyone");
  });
});
