// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Field, Input, Select, Textarea } from "@/ui";
import { INVALID_WITHOUT_SENTENCE } from "./field-parts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Field with Input", () => {
  it("[ADR-0014] names the control by its label and describes it by the help", () => {
    render(
      <Field label="Email address" help="We send a code.">
        <Input placeholder="name@example.com" />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Email address" });
    expect(input.getAttribute("placeholder")).toBe("name@example.com");
    expect(screen.getByRole("textbox", { description: "We send a code." })).toBe(input);
  });

  it("[ADR-0014] marks an invalid field and links the sentence that says why", () => {
    render(
      <Field label="Email address" help="We send a code." isInvalid errorMessage="Add an @ sign.">
        <Input />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Email address" });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = (input.getAttribute("aria-describedby") ?? "").split(" ");
    const error = screen.getByText("Add an @ sign.").closest("[id]");
    expect(error).not.toBeNull();
    expect(describedBy).toContain(error?.id);
    expect(input.className).toContain("data-invalid:data-hovered:border-danger");
  });

  it("[ADR-0014] shows the sentence its validation returns, and none while valid", async () => {
    render(
      <Field label="Name" validate={(value) => (value === "" ? "Enter your name." : null)}>
        <Input />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(screen.getByText("Enter your name.")).toBeTruthy();
    await userEvent.type(input, "Sara");
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByText("Enter your name.")).toBeNull();
  });

  it("[ADR-0014] refuses an invalid field whose sentence is blank", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() =>
      render(
        <Field label="Name" isInvalid errorMessage=" ">
          <Input />
        </Field>,
      ),
    ).toThrow(INVALID_WITHOUT_SENTENCE);
  });

  it("[ADR-0014] refuses a validation whose sentence is blank", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() =>
      render(
        <Field label="Name" validate={() => " "}>
          <Input />
        </Field>,
      ),
    ).toThrow(INVALID_WITHOUT_SENTENCE);
  });

  it("[ADR-0014] refuses a blank sentence even when validation has one", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() =>
      render(
        <Field label="Name" errorMessage=" " validate={() => "Enter your name."}>
          <Input />
        </Field>,
      ),
    ).toThrow(INVALID_WITHOUT_SENTENCE);
  });

  it("[ADR-0014] never shows the browser's own message for an empty required field", async () => {
    render(
      <form>
        <Field label="Name" isRequired>
          <Input />
        </Field>
      </form>,
    );
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(input.hasAttribute("required")).toBe(false);
    await userEvent.type(input, "a");
    await userEvent.clear(input);
    await userEvent.tab();
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(input.getAttribute("aria-describedby")).toBeNull();
  });

  it("[ADR-0014] shows no error icon on a valid field", () => {
    const { container } = render(
      <Field label="Name" validate={() => null}>
        <Input />
      </Field>,
    );
    expect(container.querySelector("svg")).toBeNull();
  });

  it("[ADR-0014] supports disabled and read-only fields", () => {
    render(
      <>
        <Field label="Disabled" isDisabled>
          <Input />
        </Field>
        <Field label="Read-only" isReadOnly>
          <Input />
        </Field>
      </>,
    );
    expect(screen.getByRole("textbox", { name: "Disabled" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("textbox", { name: "Read-only" })).toHaveProperty("readOnly", true);
  });

  it("[NFR-A11Y-07] draws the control with the 3 to 1 field border, 44 px tall", () => {
    render(
      <Field label="Slug">
        <Input mono />
      </Field>,
    );
    const classes = screen.getByRole("textbox", { name: "Slug" }).className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining([
        "border-border-field",
        "bg-surface",
        "rounded-control",
        "min-h-target",
        "font-mono",
      ]),
    );
  });
});

describe("[NFR-I18N-03] an Input for a value that reads left to right", () => {
  it("keeps an email address or a code left to right on an Arabic page, and others follow the page", () => {
    render(
      <div dir="rtl">
        <Field label="Email address">
          <Input ltr />
        </Field>
        <Field label="Display name">
          <Input />
        </Field>
      </div>,
    );
    expect(screen.getByRole("textbox", { name: "Email address" }).getAttribute("dir")).toBe("ltr");
    expect(screen.getByRole("textbox", { name: "Display name" }).hasAttribute("dir")).toBe(false);
  });
});

describe("[NFR-I18N-04] Arabic fields on an English page", () => {
  it("marks an Arabic Input and Textarea as Arabic, right to left, and the Textarea not mono", () => {
    render(
      <div>
        <Field label="Title in Arabic">
          <Input arabic />
        </Field>
        <Field label="Instructions in Arabic">
          <Textarea mono arabic />
        </Field>
      </div>,
    );
    for (const name of ["Title in Arabic", "Instructions in Arabic"]) {
      const box = screen.getByRole("textbox", { name });
      expect([box.getAttribute("lang"), box.getAttribute("dir")]).toEqual(["ar", "rtl"]);
    }
    expect(
      screen
        .getByRole("textbox", { name: "Instructions in Arabic" })
        .classList.contains("font-mono"),
    ).toBe(false);
  });
});

describe("Field with Textarea", () => {
  it("[ADR-0014] is a multi-line textbox with its label, rows, and invalid state", () => {
    render(
      <Field label="Instructions" isInvalid errorMessage="Write the instructions.">
        <Textarea rows={4} mono />
      </Field>,
    );
    const area = screen.getByRole("textbox", { name: "Instructions" });
    expect(area.tagName).toBe("TEXTAREA");
    expect(area.getAttribute("rows")).toBe("4");
    expect(area.getAttribute("spellcheck")).toBe("false");
    expect(area.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("textbox", { description: "Write the instructions." })).toBe(area);
    // As the one-line control: the invalid border outlasts the hover border.
    expect(area.className).toContain("data-invalid:data-hovered:border-danger");
  });
});

describe("Select", () => {
  const options = [
    { value: "beginner", label: "Beginner" },
    { value: "intermediate", label: "Intermediate" },
  ];

  it("[NFR-A11Y-03] is the browser's own select, named by its label, changed from the keyboard", async () => {
    const onChange = vi.fn();
    render(
      <Select
        label="Level"
        help="Shown on the course card."
        value="beginner"
        options={options}
        onChange={onChange}
      />,
    );
    const select = screen.getByRole("combobox", { name: "Level" });
    expect(select.tagName).toBe("SELECT");
    expect(screen.getByRole("combobox", { description: "Shown on the course card." })).toBe(select);
    await userEvent.selectOptions(select, "intermediate");
    expect(onChange).toHaveBeenCalledWith("intermediate");
  });

  it("[ADR-0014] marks an invalid select and links its sentence", () => {
    render(
      <Select
        label="Level"
        value="beginner"
        options={options}
        onChange={() => undefined}
        isInvalid
        errorMessage="Choose a level."
      />,
    );
    const select = screen.getByRole("combobox", { name: "Level" });
    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("combobox", { description: "Choose a level." })).toBe(select);
  });

  it("[ADR-0014] is valid with no sentence by default, and can be disabled", () => {
    render(
      <Select
        label="Level"
        value="beginner"
        options={options}
        onChange={() => undefined}
        isDisabled
      />,
    );
    const select = screen.getByRole("combobox", { name: "Level" });
    expect(select.hasAttribute("aria-invalid")).toBe(false);
    expect(select.hasAttribute("aria-describedby")).toBe(false);
    expect(select).toHaveProperty("disabled", true);
  });

  it("[ADR-0014] refuses an invalid select whose sentence is blank", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() =>
      render(
        <Select
          label="Level"
          value="beginner"
          options={options}
          onChange={() => undefined}
          isInvalid
          errorMessage=""
        />,
      ),
    ).toThrow(INVALID_WITHOUT_SENTENCE);
  });
});
