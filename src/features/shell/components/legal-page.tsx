import { useLocale, useTranslations } from "next-intl";
import type { LegalBlock, LegalDocument } from "@/messages/legal";
import { localizedPath } from "@/messages/routing";
import { Link, Notice } from "@/ui";

function Block({ block, locale }: { block: LegalBlock; locale: string }) {
  switch (block.kind) {
    case "paragraph":
      return <p>{block.text}</p>;
    case "link":
      return (
        <p>
          {block.before}
          <Link
            href={block.href.startsWith("/") ? localizedPath(locale, block.href) : block.href}
            variant="inline"
          >
            {block.label}
          </Link>
          {block.after}
        </p>
      );
    case "list":
      return (
        <ul className="flex list-disc flex-col gap-2 ps-5">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
  }
}

/**
 * The privacy policy and the terms (FR-SYS-03): the title, the date the text
 * last changed (docs/spec/06-security-privacy.md section 8), then each section
 * under its own heading. Text only, at the reading measure. The sections carry
 * no accessible name, so they are not landmarks; the headings give the
 * structure.
 */
//
// The text exists in English only. An Arabic page says so in one line and
// sets the English text left to right, with its language, until the owner
// supplies an Arabic text (docs/spec/10-redesign-plan.md section 3).
export function LegalPage({ content }: { content: LegalDocument }) {
  const t = useTranslations("legal");
  const locale = useLocale();
  const english = locale === "en";
  return (
    <div className="mx-auto flex max-inline-page flex-col gap-5 px-gutter py-7">
      {!english && (
        <div className="max-inline-legal">
          <Notice kind="information" kindLabel={t("noteLabel")}>
            {t("englishOnly")}
          </Notice>
        </div>
      )}
      <article
        lang={english ? undefined : "en"}
        dir={english ? undefined : "ltr"}
        className="flex max-inline-legal flex-col gap-6 text-base text-text"
      >
        <div className="flex flex-col gap-3">
          <h1 className="text-xl font-semibold text-balance">{content.title}</h1>
          <p className="text-xs text-text-muted">
            {content.updated.label}{" "}
            <time dateTime={content.updated.iso}>{content.updated.text}</time>
          </p>
          <p>{content.intro}</p>
        </div>
        {content.sections.map((section) => (
          <section key={section.id} className="flex flex-col gap-3">
            <h2 id={section.id} className="text-lg font-semibold text-balance">
              {section.heading}
            </h2>
            {section.blocks.map((block, index) => (
              <Block key={index} block={block} locale={locale} />
            ))}
          </section>
        ))}
      </article>
    </div>
  );
}
