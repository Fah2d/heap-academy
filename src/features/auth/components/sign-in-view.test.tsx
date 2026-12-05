// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogs, MessagesProvider, translator } from "@/messages/testing";
import type { BotChallengeProps } from "./bot-challenge";
import { RESEND_SECONDS, type SignInActions, SignInView } from "./sign-in-view";

const words = catalogs.en.signIn;
const t = translator();

/** The sentence naming the address, as the learner reads it. */
const codeSentTo = (email: string) =>
  t.markup("signIn.codeSentTo", { email, address: (chunks) => chunks });

/** The text of the line that holds the address, read whole: the address sits in its own element. */
const codeSentLine = async (email: string) =>
  (await screen.findByText(email)).parentElement?.textContent;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/**
 * An announced notice's region is in the page first and its words follow a
 * frame later (`LiveRegion`), so the test waits for the words in the region.
 */
async function expectAlert(text: string) {
  await waitFor(() => {
    expect(screen.getByRole("alert").textContent).toContain(text);
  });
}

/** A challenge that hands out a fresh token on mount and on every reset. */
function PassingChallenge({ onToken, resetKey }: BotChallengeProps) {
  useEffect(() => {
    onToken(`token-${resetKey}-${Math.random()}`);
  }, [onToken, resetKey]);
  return null;
}

function SilentChallenge() {
  return null;
}

function BrokenChallenge({ onLoadFailed }: BotChallengeProps) {
  useEffect(() => onLoadFailed(), [onLoadFailed]);
  return null;
}

function actions(overrides: Partial<SignInActions> = {}): SignInActions {
  return {
    requestEmailCode: vi.fn(() => Promise.resolve({ ok: true as const, value: null })),
    verifyEmailCode: vi.fn(() =>
      Promise.resolve({ ok: true as const, value: { returnTo: "/courses/python" } }),
    ),
    startGoogleSignIn: vi.fn(() => Promise.resolve({ failed: true })),
    ...overrides,
  };
}

function view(
  props: Partial<Parameters<typeof SignInView>[0]> = {},
  given: SignInActions = actions(),
) {
  const navigate = vi.fn();
  render(
    <SignInView
      returnTo="/courses/python"
      inAppBrowser={false}
      googleFailed={false}
      challengeSiteKey="1x00000000000000000000AA"
      actions={given}
      navigate={navigate}
      Challenge={PassingChallenge}
      {...props}
    />,
    { wrapper: MessagesProvider },
  );
  return { navigate, actions: given };
}

async function sendCodeTo(address: string) {
  await userEvent.type(screen.getByRole("textbox", { name: words.emailLabel }), address);
  await userEvent.click(screen.getByRole("button", { name: words.sendCode }));
}

describe("sign-in view", () => {
  // docs/spec/10-redesign-plan.md section 3: one card, the email field and
  // its code step, Google under it.
  it("[FR-AUTH-01] [FR-AUTH-02] offers the email code first, then Google, under one heading", () => {
    view();
    expect(screen.getByRole("heading", { level: 1, name: words.title })).toBeTruthy();
    const google = screen.getByRole("button", { name: words.google });
    const email = screen.getByRole("textbox", { name: words.emailLabel });
    expect(email.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("[NFR-A11Y-01] names Google's button with the English words its image shows, on an Arabic page too", () => {
    render(
      <SignInView
        returnTo="/courses/python"
        inAppBrowser={false}
        googleFailed={false}
        challengeSiteKey="1x00000000000000000000AA"
        actions={actions()}
        navigate={vi.fn()}
        Challenge={PassingChallenge}
      />,
      {
        wrapper: ({ children }) => <MessagesProvider locale="ar">{children}</MessagesProvider>,
      },
    );
    const google = screen.getByRole("button", { name: "Sign in with Google" });
    expect(google.getAttribute("lang")).toBe("en");
  });

  it("[NFR-I18N-03] keeps the email address left to right in either language", () => {
    view();
    expect(screen.getByRole("textbox", { name: words.emailLabel }).getAttribute("dir")).toBe("ltr");
  });

  // Design review WP-11.2: an address that starts with a digit, such as
  // 2024-ada@example.test, takes the Arabic direction at its edge and shows
  // out of order unless it is isolated. The test environment lays out no
  // text, so this checks the isolating element.
  it("[NFR-I18N-03] keeps the address left to right inside the Arabic sentence that names it", async () => {
    render(
      <SignInView
        returnTo="/courses/python"
        inAppBrowser={false}
        googleFailed={false}
        challengeSiteKey="1x00000000000000000000AA"
        actions={actions()}
        navigate={vi.fn()}
        Challenge={PassingChallenge}
      />,
      {
        wrapper: ({ children }) => <MessagesProvider locale="ar">{children}</MessagesProvider>,
      },
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: catalogs.ar.signIn.emailLabel }),
      "2024-ada@example.test",
    );
    await userEvent.click(screen.getByRole("button", { name: catalogs.ar.signIn.sendCode }));
    const address = await screen.findByText("2024-ada@example.test");
    expect(address.tagName).toBe("BDI");
    expect(address.getAttribute("dir")).toBe("ltr");
    expect(address.parentElement?.textContent).toBe(
      translator("ar").markup("signIn.codeSentTo", {
        email: "2024-ada@example.test",
        address: (chunks) => chunks,
      }),
    );
  });

  it("[FR-AUTH-03] in an in-app browser, leads with the email code, says why, and can still show Google", async () => {
    view({ inAppBrowser: true });
    expect(screen.getByText(words.inAppBrowser)).toBeTruthy();
    expect(screen.queryByRole("button", { name: words.google })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: words.showGoogle }));
    const google = screen.getByRole("button", { name: words.google });
    const email = screen.getByRole("textbox", { name: words.emailLabel });
    expect(email.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("[FR-AUTH-01] says when Google sign-in did not finish", () => {
    view({ googleFailed: true });
    expect(screen.getByText(words.googleFailed)).toBeTruthy();
  });

  it("[FR-AUTH-01] shows a notice when Google cannot start, and posts the return path", async () => {
    const given = actions();
    view({}, given);
    await userEvent.click(screen.getByRole("button", { name: words.google }));
    expect(await screen.findByText(words.googleUnavailable)).toBeTruthy();
    const form = vi.mocked(given.startGoogleSignIn).mock.calls[0]?.[1];
    expect(form?.get("returnTo")).toBe("/courses/python");
  });

  it("[FR-AUTH-02] refuses an address without an @ before asking the server", async () => {
    const { actions: given } = view();
    await sendCodeTo("not-an-address");
    expect(screen.getByText(words.emailInvalid)).toBeTruthy();
    expect(given.requestEmailCode).not.toHaveBeenCalled();
  });

  it("[FR-AUTH-06] waits for the bot challenge before sending", async () => {
    const { actions: given } = view({ Challenge: SilentChallenge });
    expect(screen.getByText(words.challengeLoading)).toBeTruthy();
    await sendCodeTo("ada@example.test");
    expect(await screen.findByText(words.challengeNeeded)).toBeTruthy();
    expect(given.requestEmailCode).not.toHaveBeenCalled();
  });

  it("[FR-AUTH-06] says when the bot challenge did not load", async () => {
    view({ Challenge: BrokenChallenge });
    await expectAlert(words.challengeNotLoaded);
  });

  it("[FR-AUTH-02] [FR-AUTH-06] sends the code with the token, then asks for the code in the same view", async () => {
    const { actions: given } = view();
    await sendCodeTo("ada@example.test");
    expect(given.requestEmailCode).toHaveBeenCalledWith({
      email: "ada@example.test",
      challengeToken: expect.stringMatching(/^token-0-/),
    });
    expect(await codeSentLine("ada@example.test")).toBe(codeSentTo("ada@example.test"));
    const field = screen.getByRole("textbox", { name: words.codeLabel });
    expect(document.activeElement).toBe(field);
    expect(field.getAttribute("autocomplete")).toBe("one-time-code");
    expect(field.getAttribute("inputmode")).toBe("numeric");
    expect(field.getAttribute("dir")).toBe("ltr");
  });

  it.each([
    ["rate_limited", words.sendRateLimited],
    ["challenge_failed", words.challengeFailed],
    ["unavailable", words.unavailable],
  ])("[FR-AUTH-06] shows the send failure %s", async (error, text) => {
    view({}, actions({ requestEmailCode: () => Promise.resolve({ ok: false as const, error }) }));
    await sendCodeTo("ada@example.test");
    await expectAlert(text);
    expect(screen.getByRole("textbox", { name: words.emailLabel })).toBeTruthy();
  });

  it("[FR-AUTH-02] [FR-AUTH-04] accepts a pasted code with a space and returns to the page the learner came from", async () => {
    const { actions: given, navigate } = view();
    await sendCodeTo("ada@example.test");
    const field = await screen.findByRole("textbox", { name: words.codeLabel });
    await userEvent.click(field);
    await userEvent.paste("123 456");
    await userEvent.click(screen.getByRole("button", { name: words.verify }));
    expect(given.verifyEmailCode).toHaveBeenCalledWith({
      email: "ada@example.test",
      code: "123456",
      returnTo: "/courses/python",
    });
    expect(navigate).toHaveBeenCalledWith("/courses/python");
  });

  it("[FR-AUTH-02] refuses a code that is not six digits before asking the server", async () => {
    const { actions: given } = view();
    await sendCodeTo("ada@example.test");
    await userEvent.type(await screen.findByRole("textbox", { name: words.codeLabel }), "12a");
    await userEvent.click(screen.getByRole("button", { name: words.verify }));
    expect(screen.getByText(words.codeInvalid)).toBeTruthy();
    expect(given.verifyEmailCode).not.toHaveBeenCalled();
  });

  it.each([
    ["code_rejected", words.codeRejected],
    ["rate_limited", words.tooManyAttempts],
    ["unavailable", words.unavailable],
  ])("[FR-AUTH-02] shows the verify failure %s and stays on the code step", async (error, text) => {
    const { navigate } = view(
      {},
      actions({ verifyEmailCode: () => Promise.resolve({ ok: false as const, error }) }),
    );
    await sendCodeTo("ada@example.test");
    await userEvent.type(await screen.findByRole("textbox", { name: words.codeLabel }), "123456");
    await userEvent.click(screen.getByRole("button", { name: words.verify }));
    await expectAlert(text);
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: words.codeLabel })).toBeTruthy();
  });

  it("[FR-AUTH-02] marks the code field invalid when the code is not accepted, until it changes", async () => {
    view(
      {},
      actions({
        verifyEmailCode: () => Promise.resolve({ ok: false as const, error: "code_rejected" }),
      }),
    );
    await sendCodeTo("ada@example.test");
    const field = await screen.findByRole("textbox", { name: words.codeLabel });
    await userEvent.type(field, "123456");
    await userEvent.click(screen.getByRole("button", { name: words.verify }));
    await waitFor(() => {
      expect(field.getAttribute("aria-invalid")).toBe("true");
    });
    const describedBy = (field.getAttribute("aria-describedby") ?? "").split(" ");
    const described = describedBy.map((id) => document.getElementById(id)?.textContent ?? "");
    expect(described.join(" ")).toContain(words.codeRejected);
    await userEvent.type(field, "7");
    expect(field.getAttribute("aria-invalid")).toBeNull();
  });

  it("[FR-AUTH-02] says a refused code again when the same code is refused again", async () => {
    view(
      {},
      actions({
        verifyEmailCode: () => Promise.resolve({ ok: false as const, error: "code_rejected" }),
      }),
    );
    await sendCodeTo("ada@example.test");
    const field = await screen.findByRole("textbox", { name: words.codeLabel });
    await userEvent.type(field, "123456");
    await userEvent.click(screen.getByRole("button", { name: words.verify }));
    const first = await screen.findByRole("alert");
    await waitFor(() => {
      expect(first.textContent).toBe(words.codeRejected);
    });
    await userEvent.click(screen.getByRole("button", { name: words.verify }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).not.toBe(first);
    });
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(words.codeRejected);
    });
  });

  it("[FR-AUTH-02] holds the resend control for the provider's interval, with the time left shown", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const { actions: given } = view();
    await user.type(screen.getByRole("textbox", { name: words.emailLabel }), "ada@example.test");
    await user.click(screen.getByRole("button", { name: words.sendCode }));
    const resend = await screen.findByRole("button", { name: words.resend });
    expect(resend.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(t("signIn.resendWait", { seconds: RESEND_SECONDS }))).toBeTruthy();
    // One second at a time: each tick renders, and the render sets the next timer.
    for (let second = 0; second < RESEND_SECONDS; second += 1) {
      await act(() => vi.advanceTimersByTimeAsync(1000));
    }
    expect(screen.queryByText(t("signIn.resendWait", { seconds: 1 }))).toBeNull();
    expect(screen.getByRole("button", { name: words.resend }).hasAttribute("disabled")).toBe(false);
    await user.click(screen.getByRole("button", { name: words.resend }));
    expect(given.requestEmailCode).toHaveBeenCalledTimes(2);
    // A token is used once: the resend carries a fresh one.
    const tokens = vi
      .mocked(given.requestEmailCode)
      .mock.calls.map(([input]) => input.challengeToken);
    expect(tokens[1]).not.toBe(tokens[0]);
    expect(await screen.findByText(words.resent)).toBeTruthy();
  });

  it("[FR-AUTH-02] lets the learner change the email", async () => {
    view();
    await sendCodeTo("ada@example.test");
    await userEvent.click(await screen.findByRole("button", { name: words.changeEmail }));
    const field = screen.getByRole("textbox", { name: words.emailLabel });
    expect((field as HTMLInputElement).value).toBe("ada@example.test");
    expect(document.activeElement).toBe(field);
  });

  it("[FR-AUTH-03] moves focus to Google's button when the learner asks to see it", async () => {
    view({ inAppBrowser: true });
    await userEvent.click(screen.getByRole("button", { name: words.showGoogle }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: words.google }));
  });

  it("[FR-AUTH-02] shows a failure inside the form that caused it, next to its button", async () => {
    view(
      {},
      actions({
        requestEmailCode: () => Promise.resolve({ ok: false as const, error: "unavailable" }),
      }),
    );
    await sendCodeTo("ada@example.test");
    const alert = await screen.findByRole("alert");
    const form = screen.getByRole("button", { name: words.sendCode }).closest("form");
    expect(form?.contains(alert)).toBe(true);
  });

  it("[FR-AUTH-02] says it is sending, and holds the button, until the server answers", async () => {
    let answer: (value: { ok: true; value: null }) => void = () => undefined;
    view(
      {},
      actions({
        requestEmailCode: () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      }),
    );
    await sendCodeTo("ada@example.test");
    const button = await screen.findByRole("button", { name: words.sending });
    expect(button.hasAttribute("disabled")).toBe(true);
    await act(async () => {
      answer({ ok: true, value: null });
    });
    expect(await codeSentLine("ada@example.test")).toBe(codeSentTo("ada@example.test"));
  });

  it("[FR-AUTH-02] says it is checking the code, and holds the button, until the server answers", async () => {
    let answer: (value: { ok: false; error: string }) => void = () => undefined;
    view(
      {},
      actions({
        verifyEmailCode: () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      }),
    );
    await sendCodeTo("ada@example.test");
    await userEvent.type(await screen.findByRole("textbox", { name: words.codeLabel }), "123456");
    await userEvent.click(screen.getByRole("button", { name: words.verify }));
    const button = await screen.findByRole("button", { name: words.verifying });
    expect(button.hasAttribute("disabled")).toBe(true);
    await act(async () => {
      answer({ ok: false, error: "code_rejected" });
    });
    await expectAlert(words.codeRejected);
    expect(screen.getByRole("button", { name: words.verify }).hasAttribute("disabled")).toBe(false);
  });

  it("[FR-AUTH-02] an action that cannot be reached shows the provider-down notice, not the error page", async () => {
    view({}, actions({ requestEmailCode: () => Promise.reject(new Error("network")) }));
    await sendCodeTo("ada@example.test");
    await expectAlert(words.unavailable);
  });
});
