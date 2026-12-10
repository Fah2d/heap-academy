// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, ConfirmDialog } from "@/ui";

afterEach(cleanup);

function Triggered({ onConfirm, destructive }: { onConfirm: () => void; destructive?: boolean }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="secondary">Archive</Button>}
      title="Archive this course?"
      body="Learners will no longer see it."
      confirmLabel="Archive course"
      cancelLabel="Keep it"
      onConfirm={onConfirm}
      {...(destructive !== undefined && { destructive })}
    />
  );
}

describe("ConfirmDialog", () => {
  it("[ADR-0014] opens from its trigger as a named alertdialog with its question", async () => {
    render(<Triggered onConfirm={() => undefined} />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    const dialog = screen.getByRole("alertdialog", { name: "Archive this course?" });
    expect(dialog.textContent).toContain("Learners will no longer see it.");
  });

  // docs/spec/15-leaderboard-and-frames-plan.md section 2.4: the join dialog
  // shows the name and picture that become public, and a way to change them.
  it("[FR-LDB-02] shows its details after the body, and focus still starts on Cancel", async () => {
    render(
      <ConfirmDialog
        trigger={<Button variant="primary">Join</Button>}
        title="Join?"
        body="Everyone will see this."
        details={<a href="/profile">Change it first</a>}
        confirmLabel="Join"
        cancelLabel="Cancel"
        onConfirm={() => undefined}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Join" }));
    const dialog = screen.getByRole("alertdialog", { name: "Join?" });
    expect(dialog.textContent).toMatch(/Everyone will see this\.Change it first/);
    expect(screen.getByRole("link", { name: "Change it first" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });

  it("[ADR-0014] calls onConfirm once and closes when confirmed", async () => {
    const onConfirm = vi.fn();
    render(<Triggered onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    await userEvent.click(screen.getByRole("button", { name: "Archive course" }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("[ADR-0014] closes without confirming on Cancel and on Escape", async () => {
    const onConfirm = vi.fn();
    render(<Triggered onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    await userEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("[NFR-A11Y-03] starts on Cancel, keeps focus inside, and returns it to the trigger", async () => {
    render(<Triggered onConfirm={() => undefined} />);
    const trigger = screen.getByRole("button", { name: "Archive" });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const cancel = screen.getByRole("button", { name: "Keep it" });
    const confirm = screen.getByRole("button", { name: "Archive course" });
    await waitFor(() => expect(document.activeElement).toBe(cancel));
    await userEvent.tab();
    expect(document.activeElement).toBe(confirm);
    await userEvent.tab();
    expect(document.activeElement).toBe(cancel);
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(confirm);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("[ADR-0014] stays open on a click outside, so a stray click never loses the question", async () => {
    render(<Triggered onConfirm={() => undefined} />);
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    const dialog = screen.getByRole("alertdialog");
    const overlay = dialog.parentElement?.parentElement;
    expect(overlay).toBeTruthy();
    await userEvent.click(overlay as HTMLElement);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("[ADR-0014] gives a destructive confirmation the destructive button", async () => {
    render(<Triggered onConfirm={() => undefined} destructive />);
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    const confirm = screen.getByRole("button", { name: "Archive course" });
    expect(confirm.className).toContain("text-danger");
    expect(confirm.className).not.toContain("bg-accent");
  });

  it("[ADR-0014] can be opened by its owner and reports when it closes", async () => {
    const onConfirm = vi.fn();
    function Owned() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <p>{open ? "open" : "closed"}</p>
          <ConfirmDialog
            isOpen={open}
            onOpenChange={setOpen}
            title="Discard changes?"
            body="Your edits since the last save are lost."
            confirmLabel="Discard"
            cancelLabel="Keep editing"
            onConfirm={onConfirm}
          />
        </>
      );
    }
    render(<Owned />);
    expect(screen.getByRole("alertdialog", { name: "Discard changes?" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText("closed")).toBeTruthy();
  });
});
