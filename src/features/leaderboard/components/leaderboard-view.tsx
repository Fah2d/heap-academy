import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CONTACT_ADDRESS } from "@/messages/legal";
import { Avatar, Badge, Notice } from "@/ui";
import { cx } from "@/ui/class-names";
import type { ShownList, ShownRow } from "../types";
import { contactLink } from "./contact-link";
import { ReloadButton } from "./reload-button";

/** Rows past this many load their picture only as they near the viewport (plan section 2.5). */
const EAGER_ROWS = 10;
/** The first three places are drawn in `--text` at 600 (plan section 2.3). */
const TOP_PLACES = 3;

/**
 * The leaderboard page (docs/spec/15-leaderboard-and-frames-plan.md section
 * 2.3): the heading, one lede line, the join panel, the list, and the
 * contact line. The list is drawn even when the panel cannot be, and the
 * rest of the page when the list cannot be.
 */
export function LeaderboardView({ list, panel }: { list: ShownList; panel: ReactNode }) {
  const t = useTranslations("leaderboard");
  return (
    <div className="mx-auto flex max-inline-page flex-col gap-7 px-gutter py-7">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold text-text">{t("heading")}</h1>
        <p className="max-inline-prose text-lg text-text-dim">
          {t("lede")} {t("ledeSpend")}
        </p>
      </div>
      {panel}
      <LeaderboardList list={list} />
      <p className="text-sm text-text-dim">
        {t.rich("contact", { email: CONTACT_ADDRESS, ltr: contactLink })}
      </p>
    </div>
  );
}

function LeaderboardList({ list }: { list: ShownList }) {
  const t = useTranslations("leaderboard");
  if (!list.ok) {
    return (
      <Notice kind="error" kindLabel={t("errorLabel")} details={<ReloadButton />}>
        {t("loadFailed")}
      </Notice>
    );
  }
  return (
    <>
      {list.rows.length === 0 ? (
        <p className="rounded-panel border border-border-strong bg-surface p-5 text-base text-text-muted">
          {t("empty")}
        </p>
      ) : (
        <Rows rows={list.rows} label={t("listLabel")} />
      )}
      {list.own !== null && (
        <section aria-labelledby="leaderboard-own" className="flex flex-col gap-3">
          <h2 id="leaderboard-own" className="text-xl font-semibold text-text">
            {t("yourPlace")}
          </h2>
          <Rows rows={[list.own]} label={t("yourPlace")} />
        </section>
      )}
    </>
  );
}

function Rows({ rows, label }: { rows: readonly ShownRow[]; label: string }) {
  return (
    <ol
      aria-label={label}
      className="flex flex-col divide-y divide-border overflow-hidden rounded-panel border border-border-strong bg-surface"
    >
      {rows.map((row, index) => (
        <Row key={row.place} row={row} eager={index < EAGER_ROWS} />
      ))}
    </ol>
  );
}

function Row({ row, eager }: { row: ShownRow; eager: boolean }) {
  const t = useTranslations("leaderboard");
  const top = row.place <= TOP_PLACES;
  return (
    <li
      {...(row.isViewer && { "aria-current": "true" as const })}
      className={cx(
        "flex min-h-leaderboard-row items-center gap-3 px-4 py-2 sm:gap-4",
        // The viewer's own row: one surface step up and the current-item
        // marker at the inline start, with the word "You", so color is not
        // the only sign (DESIGN.md section 2).
        row.isViewer
          ? "border-s-(length:--marker-width) border-s-accent bg-surface-2"
          : "border-s-(length:--marker-width) border-s-transparent",
      )}
    >
      <span
        className={cx(
          "min-w-6 shrink-0 text-end text-sm tabular-nums",
          top ? "font-semibold text-text" : "text-text-dim",
        )}
      >
        <span aria-hidden="true">{row.place}</span>
        <span className="sr-only">{t("place", { place: row.place })}</span>
      </span>
      {/* The name is beside it, so the picture says nothing more. */}
      <Avatar name={row.name} src={row.picture} size="row" alt="" eager={eager} frame={row.frame} />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        {/* The learner's own words, in whatever script: isolated, and cut
            to the row, stacked marks included. */}
        <bdi className="block min-w-0 truncate text-base text-text">{row.name}</bdi>
        {row.isViewer && <Badge variant="tag">{t("you")}</Badge>}
      </span>
      <span className="shrink-0 text-sm text-text tabular-nums">{t("xp", { xp: row.xp })}</span>
    </li>
  );
}
