import { notFound } from "next/navigation";
import { z } from "@/domain/schema";
import { renderMarkdown } from "@/content/markdown";
import { createSessionClient } from "@/infrastructure/db/session-client";
import { requestNonce } from "@/infrastructure/http/nonce";
import { lessonEditor as words, structure } from "@/messages/admin";
import { Notice } from "@/ui";
import { requireAdminStage } from "../server/gate";
import {
  deleteLesson,
  duplicateLesson,
  renderInstructionsPreview,
  saveLesson,
  setLessonStatus,
} from "../server/lesson-actions";
import { reorder } from "../server/structure-actions";
import { exportLesson } from "../server/transfer-actions";
import { lessonForEditor } from "../server/lessons";
import { LessonEditor } from "./lesson-editor";

/**
 * `/admin/lessons/[id]` (docs/spec/03-experience.md section 7.4): one lesson
 * with its solution, read through the admin's own session. An address that
 * names no lesson, or one this session may not read, gets the standard
 * not-found page.
 */
export async function LessonEditorPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminStage("allow");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const result = await lessonForEditor(await createSessionClient("read-only"), id.data);
  if (result.ok && result.lesson === null) notFound();
  if (!result.ok || result.lesson === null) {
    return (
      <section aria-labelledby="admin-lesson" className="flex flex-col gap-5">
        <h1 id="admin-lesson" className="text-2xl font-semibold text-text">
          {words.metaTitle}
        </h1>
        <Notice kind="error" kindLabel={structure.errorLabel}>
          {words.loadFailed}
        </Notice>
      </section>
    );
  }
  const lesson = result.lesson;
  return (
    <LessonEditor
      // Another lesson from the tree is a new editor, with nothing carried over.
      key={lesson.id}
      lesson={lesson}
      initialPreview={renderMarkdown(lesson.instructionsMd)}
      initialPreviewAr={renderMarkdown(lesson.instructionsMdAr ?? "")}
      nonce={await requestNonce()}
      save={saveLesson}
      setStatus={setLessonStatus}
      renderPreview={renderInstructionsPreview}
      reorder={reorder}
      duplicateLesson={duplicateLesson}
      exportLesson={exportLesson}
      deleteLesson={deleteLesson}
    />
  );
}
