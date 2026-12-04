// The English catalog, for the journeys to find what a learner reads by the
// same words the app shows (src/messages/en.json).
import { createTranslator } from "next-intl";
import ar from "../src/messages/ar.json" with { type: "json" };
import en from "../src/messages/en.json" with { type: "json" };

/** The catalog's plain strings: `words.shell.skipLink`. */
export const words = en;

/** The catalog's ICU messages: `t("catalog.common.progress", { completed: 1, total: 3 })`. */
export const t = createTranslator({ locale: "en", messages: en });

/** The workspace's words, for the builders in src/messages/workspace.ts. */
export const workspaceT = createTranslator({ locale: "en", messages: en, namespace: "workspace" });

/** The Arabic catalog's plain strings, for the pages under /ar. */
export const arWords = ar;

/** The Arabic catalog's ICU messages, as the pages under /ar format them. */
export const arT = createTranslator({ locale: "ar", messages: ar });
