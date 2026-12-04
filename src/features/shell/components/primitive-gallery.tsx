"use client";

import { type ReactNode, useState } from "react";
import { gallery as m } from "@/messages/gallery";
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  CodeBlock,
  ConfirmDialog,
  Container,
  Disclosure,
  EmptyState,
  Field,
  Input,
  LanguageSwitch,
  Link,
  Notice,
  PageHeader,
  Pill,
  Play,
  ProgressBar,
  Select,
  Status,
  Tabs,
  Textarea,
} from "@/ui";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="flex flex-col gap-4 scroll-mbs-4">
      <h2 id={`${id}-heading`} className="text-lg font-semibold text-text">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Example({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-mono text-xs text-text-muted">{label}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

/** A select keeps its own choice here; in a form its owner keeps it. */
function LevelSelect(
  props: { label: string; help?: string; isDisabled?: boolean } & (
    { isInvalid?: false } | { isInvalid: true; errorMessage: string }
  ),
) {
  const [value, setValue] = useState<string>(m.levels[0].value);
  return <Select {...props} value={value} options={m.levels} onChange={setValue} />;
}

/**
 * Every primitive in every state that props can set (WP-1.4, WP-10.1). Hover,
 * press, and focus come from the pointer and the keyboard. Development only:
 * the page that renders this is absent from the production build.
 */
export function PrimitiveGallery() {
  return (
    <Container>
      <div className="flex flex-col gap-7 py-6">
        <PageHeader title={m.title} lede={m.intro} />

        <Section id="buttons" title={m.buttons}>
          <Example label={m.rest}>
            <Button variant="primary">{m.check}</Button>
            <Button variant="secondary">{m.run}</Button>
            <Button variant="ghost">{m.showHint}</Button>
            <Button variant="destructive">{m.deleteTestCase}</Button>
          </Example>
          <Example label={m.small}>
            <Button variant="primary" size="sm">
              {m.check}
            </Button>
            <Button variant="secondary" size="sm">
              {m.run}
            </Button>
            <Button variant="ghost" size="sm">
              {m.showHint}
            </Button>
            <Button variant="destructive" size="sm">
              {m.deleteTestCase}
            </Button>
          </Example>
          <Example label={m.disabled}>
            <Button variant="primary" isDisabled>
              {m.check}
            </Button>
            <Button variant="secondary" isDisabled>
              {m.run}
            </Button>
            <Button variant="ghost" isDisabled>
              {m.showHint}
            </Button>
            <Button variant="destructive" isDisabled>
              {m.deleteTestCase}
            </Button>
          </Example>
          <Example label={m.withIcon}>
            <Button variant="secondary" icon={<Play size={16} />}>
              {m.run}
            </Button>
          </Example>
          <Example label={m.fullWidth}>
            <Button variant="primary" block>
              {m.check}
            </Button>
          </Example>
        </Section>

        <Section id="links" title={m.links}>
          <p className="max-w-prose text-prose text-text">
            {m.inlineBefore}{" "}
            <Link href="#text-fields" variant="inline">
              {m.inlineLink}
            </Link>{" "}
            {m.inlineAfter}
          </p>
          <Example label={m.standaloneVariant}>
            <Link href="#notices" variant="standalone">
              {m.standaloneLink}
            </Link>
          </Example>
          <Example label={m.headingVariant}>
            <p className="text-lg">
              <Link href="#dialog" variant="heading">
                {m.headingLink}
              </Link>
            </p>
          </Example>
          <Example label={m.navVariant}>
            <nav aria-label={m.navLabel} className="flex gap-5">
              <Link href="#buttons" variant="nav" current>
                {m.navCurrent}
              </Link>
              <Link href="#links" variant="nav">
                {m.navOther}
              </Link>
            </nav>
          </Example>
          <Example label={m.breadcrumbs}>
            <Breadcrumb
              label={m.breadcrumbLabel}
              items={[
                { label: m.breadcrumbCourses, href: "/courses" },
                { label: m.breadcrumbCourse },
              ]}
            />
          </Example>
          <Example label={m.languageSwitch}>
            <LanguageSwitch href="/ar" label={m.otherLanguage} locale="ar" />
          </Example>
        </Section>

        <Section id="containers" title={m.containers}>
          <Container width="prose">
            <p className="text-prose text-text">{m.proseContainer}</p>
          </Container>
        </Section>

        <Section id="cards" title={m.cards}>
          <div className="grid gap-5 md:grid-cols-2">
            <Card>
              <p className="text-base text-text">{m.plainCard}</p>
            </Card>
            <Card track="python">
              <p className="text-base text-text">{m.trackCard}</p>
            </Card>
          </div>
        </Section>

        <Section id="text-fields" title={m.textFields}>
          <div className="grid gap-5 md:grid-cols-2">
            <Field label={m.emailLabel} type="email">
              <Input placeholder={m.emailPlaceholder} />
            </Field>
            <Field
              label={`${m.emailLabel} (${m.withDescription})`}
              help={m.emailDescription}
              type="email"
            >
              <Input placeholder={m.emailPlaceholder} />
            </Field>
            <Field
              label={`${m.emailLabel} (${m.filled})`}
              defaultValue={m.emailFilled}
              type="email"
            >
              <Input />
            </Field>
            <Field
              label={`${m.emailLabel} (${m.invalid})`}
              defaultValue={m.emailInvalidValue}
              isInvalid
              errorMessage={m.emailError}
              type="email"
            >
              <Input />
            </Field>
            <Field
              label={`${m.emailLabel} (${m.disabled})`}
              defaultValue={m.emailFilled}
              isDisabled
              type="email"
            >
              <Input />
            </Field>
            <Field
              label={`${m.emailLabel} (${m.readOnly})`}
              defaultValue={m.emailFilled}
              isReadOnly
              type="email"
            >
              <Input />
            </Field>
          </div>
        </Section>

        <Section id="text-areas" title={m.textAreas}>
          <div className="grid gap-5 md:grid-cols-2">
            <Field label={m.batchLabel} help={m.batchHelp}>
              <Textarea rows={3} mono />
            </Field>
            <Field
              label={`${m.instructionsLabel} (${m.invalid})`}
              isInvalid
              errorMessage={m.instructionsError}
            >
              <Textarea rows={3} />
            </Field>
            <Field label={`${m.instructionsLabel} (${m.disabled})`} isDisabled>
              <Textarea rows={3} />
            </Field>
          </div>
        </Section>

        <Section id="selects" title={m.selects}>
          <div className="grid gap-5 md:grid-cols-2">
            <LevelSelect label={m.levelLabel} help={m.levelHelp} />
            <LevelSelect
              label={`${m.levelLabel} (${m.invalid})`}
              isInvalid
              errorMessage={m.levelError}
            />
            <LevelSelect label={`${m.levelLabel} (${m.disabled})`} isDisabled />
          </div>
        </Section>

        <Section id="pills" title={m.pills}>
          <Example label={`${m.rest}, ${m.selected}, ${m.disabled}`}>
            <Pill>{m.pillBeginner}</Pill>
            <Pill defaultSelected>{m.pillIntermediate}</Pill>
            <Pill isDisabled>{m.pillAdvanced}</Pill>
          </Example>
        </Section>

        <Section id="tabs" title={m.tabs}>
          <Tabs
            label={m.tabsLabel}
            items={[
              { id: "lesson", title: m.tabLesson, content: <p>{m.tabLessonBody}</p> },
              { id: "code", title: m.tabCode, content: <p>{m.tabCodeBody}</p> },
              { id: "output", title: m.tabOutput, content: <p>{m.tabOutputBody}</p> },
            ]}
          />
        </Section>

        <Section id="dialog" title={m.dialogs}>
          <div className="flex">
            <ConfirmDialog
              trigger={<Button variant="secondary">{m.openDialog}</Button>}
              title={m.dialogTitle}
              body={m.dialogBody}
              confirmLabel={m.dialogConfirm}
              cancelLabel={m.dialogCancel}
              destructive
              onConfirm={() => undefined}
            />
          </div>
        </Section>

        <Section id="disclosures" title={m.disclosures}>
          <Example label={m.closed}>
            <Disclosure title={m.disclosureTitle}>{m.disclosureBody}</Disclosure>
          </Example>
          <Example label={m.expanded}>
            <Disclosure title={m.disclosureTitle} defaultExpanded>
              {m.disclosureBody}
            </Disclosure>
          </Example>
        </Section>

        <Section id="notices" title={m.notices}>
          <div className="flex max-w-prose flex-col gap-3">
            <Notice kind="information" kindLabel={m.information}>
              {m.informationBody}
            </Notice>
            <Notice kind="warning" kindLabel={m.warning}>
              {m.warningBody}
            </Notice>
            <Notice kind="error" kindLabel={m.error}>
              {m.errorBody}
            </Notice>
            <Notice kind="success" kindLabel={m.success}>
              {m.successBody}
            </Notice>
          </div>
        </Section>

        <Section id="empty-state" title={m.emptyStates}>
          <EmptyState
            level={3}
            title={m.emptyTitle}
            body={m.emptyBody}
            action={
              <Link href="/courses" variant="standalone">
                {m.emptyAction}
              </Link>
            }
          />
        </Section>

        <Section id="progress" title={m.progress}>
          <div className="flex max-w-prose flex-col gap-5">
            <ProgressBar
              label={m.progressLabel}
              value={0}
              maxValue={5.5}
              valueLabel={m.progressEmpty}
            />
            <ProgressBar
              label={m.progressLabel}
              value={2.7}
              maxValue={5.5}
              valueLabel={m.progressPart}
            />
            <ProgressBar
              label={m.progressLabel}
              value={5.5}
              maxValue={5.5}
              valueLabel={m.progressFull}
            />
          </div>
        </Section>

        <Section id="badges" title={m.badges}>
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="level">{m.levelBadge}</Badge>
            <Badge variant="status" status="published">
              {m.published}
            </Badge>
            <Badge variant="status" status="draft">
              {m.draft}
            </Badge>
            <Badge variant="status" status="archived">
              {m.archived}
            </Badge>
          </div>
        </Section>

        <Section id="code" title={m.code}>
          <div className="flex max-w-prose flex-col gap-5">
            <div className="flex flex-col gap-2">
              <p className="font-mono text-xs text-text-muted">{m.plainCode}</p>
              <CodeBlock label={m.codeLabel} code={m.sampleCode} />
            </div>
            <div className="flex flex-col gap-2">
              <p className="font-mono text-xs text-text-muted">{m.highlightedCode}</p>
              <CodeBlock label={m.codeLabel} code={m.sampleCode} tokens={m.sampleTokens} />
            </div>
          </div>
        </Section>

        <Section id="status" title={m.status}>
          <div className="flex flex-wrap items-center gap-3">
            <Status state="pass" label={m.passed} />
            <Status state="fail" label={m.failed} />
            <Status state="not-run" label={m.notRun} />
          </div>
        </Section>
      </div>
    </Container>
  );
}
