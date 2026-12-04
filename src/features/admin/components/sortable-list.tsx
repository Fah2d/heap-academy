"use client";

import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  type Modifier,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type ReactNode, useId, useRef, useState } from "react";
import { contentTree as words } from "@/messages/admin";
import { Draggable } from "@/ui/icons";

// One list the owner reorders by dragging (docs/spec/10-redesign-plan.md
// section 5.1): courses in the catalog, chapters in a course, or lessons in
// a chapter. Each item has a handle, a button that picks it up with a
// pointer or with Space or Enter and moves with the arrow keys; the moves are
// announced. Each list has its own drag context, so an item never leaves
// its parent. A drop shows the new order at once and calls `onMove`; when
// that fails, the list goes back to the order it had.

export type SortableItem = { id: string; title: string };

export type SortableListProps<Item extends SortableItem> = {
  items: readonly Item[];
  /** Saves a drop: the item and its new place, from 0. True when saved. */
  onMove: (id: string, to: number, order: readonly string[]) => Promise<boolean>;
  /** One item; `handle` is its drag handle, placed where the row wants it. */
  renderItem: (item: Item, handle: ReactNode) => ReactNode;
  className?: string;
  /** Turns dragging off while a change is being saved. */
  disabled?: boolean;
};

/** Items move up and down only. */
const vertical: Modifier = ({ transform }) => ({ ...transform, x: 0 });

/** The place of a drag item and how many share its list, from what dnd-kit gives. */
function placeOf(data: unknown): { index: number; total: number } | undefined {
  if (typeof data !== "object" || data === null || !("sortable" in data)) return undefined;
  const sortable = (data as { sortable: unknown }).sortable;
  if (typeof sortable !== "object" || sortable === null) return undefined;
  const { index, items } = sortable as { index?: unknown; items?: unknown };
  if (typeof index !== "number" || !Array.isArray(items)) return undefined;
  return { index, total: items.length };
}

export function SortableList<Item extends SortableItem>({
  items,
  onMove,
  renderItem,
  className,
  disabled = false,
}: SortableListProps<Item>) {
  const contextId = useId();
  // The order shown: the given one, or a drop's while it is being saved.
  const given = items.map((item) => item.id).join(" ");
  const [shown, setShown] = useState<{ given: string; order: string[] | null }>({
    given,
    order: null,
  });
  // New items from the server replace any order left from a drop.
  const order = shown.given === given && shown.order !== null ? shown.order : null;
  const byId = new Map(items.map((item) => [item.id, item]));
  const ordered =
    order === null
      ? items
      : order.flatMap((id) => {
          const item = byId.get(id);
          return item === undefined ? [] : [item];
        });
  const ids = ordered.map((item) => item.id);
  const titleOf = (id: unknown) => byId.get(String(id))?.title ?? "";

  const sensors = useSensors(
    // A few pixels of movement before a drag starts, so a click on the handle stays a click.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // dnd-kit reports the item over itself as soon as it is picked up; that is
  // not a move, and saying it would cut off "Picked up".
  const moved = useRef(false);
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      moved.current = false;
      const place = placeOf(active.data.current);
      return place && words.pickedUp(titleOf(active.id), place.index, place.total);
    },
    onDragOver: ({ active, over }) => {
      if (!moved.current && over?.id === active.id) return undefined;
      moved.current = true;
      const place = placeOf(over?.data.current);
      return place && words.movedTo(titleOf(active.id), place.index, place.total);
    },
    onDragEnd: ({ active, over }) => {
      const place = placeOf(over?.data.current);
      return place && words.dropped(titleOf(active.id), place.index, place.total);
    },
    onDragCancel: ({ active }) => words.cancelled(titleOf(active.id)),
  };

  function onDragEnd({ active, over }: DragEndEvent) {
    if (over === null || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    const next = arrayMove(ids, from, to);
    setShown({ given, order: next });
    void onMove(String(active.id), to, next).then((saved) => {
      if (!saved) setShown({ given, order: null });
    });
  }

  return (
    <DndContext
      id={contextId}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[vertical]}
      accessibility={{ announcements, screenReaderInstructions: { draggable: words.instructions } }}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={disabled}>
        <ol className={className}>
          {ordered.map((item) => (
            <Row key={item.id} id={item.id} title={item.title}>
              {(handle) => renderItem(item, handle)}
            </Row>
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function Row({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, attributes: { roleDescription: words.roleDescription } });
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label={words.reorder(title)}
      className="inline-flex size-target shrink-0 cursor-grab touch-none items-center justify-center rounded-control text-text-faint transition-colors hover:bg-surface-2 hover:text-text active:cursor-grabbing aria-disabled:cursor-default aria-disabled:opacity-50"
    >
      <Draggable size={16} aria-hidden="true" />
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? "relative z-10 bg-surface-2" : undefined}
    >
      {children(handle)}
    </li>
  );
}
