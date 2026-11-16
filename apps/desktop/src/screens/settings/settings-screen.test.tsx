// @vitest-environment jsdom
import { app, testing } from "@questify/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShellProvider, type ShellServices } from "../../shell/context";
import type { Diagnostics, ProviderCheckResult } from "../../shell/diagnostics";
import { AdaptiveDegradation, type DegradationStorage } from "../../motion";
import { SettingsScreen } from "./settings-screen";

afterEach(cleanup);

const DEFAULT_CONFIG_TEXT = `
format_version = 1
[logging]
level = "info"
[ai]
provider = "none"
timeout_seconds = 60
`;

function createFakeDiagnostics(overrides?: Partial<Diagnostics>): Diagnostics {
  return {
    checkProvider: vi.fn().mockResolvedValue({
      available: true,
      version: "1.0.0",
    } satisfies ProviderCheckResult),
    readRecentLogs: vi
      .fn()
      .mockResolvedValue([
        "2026-11-15T12:00:00Z INFO ui: interface started",
        "2026-11-15T12:01:00Z INFO core: library loaded 4 courses",
      ]),
    openFolder: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function createFakeShell(overrides?: Partial<app.ShellState>) {
  const listeners = new Set<() => void>();
  const state: app.ShellState = {
    ready: true,
    settings: {
      format_version: 1,
      theme: "system",
      themes: { light: "default-light", dark: "default-dark" },
      layout: "study",
      reduceMotion: "system",
      glass: "auto",
      editor: { vim: false, animatedCaret: true },
    },
    theme: {
      name: "default-dark",
    } as unknown as app.ShellState["theme"],
    art: {},
    layoutName: "study",
    layout: { name: "study" } as unknown as app.ShellState["layout"],
    issues: [],
    ...overrides,
  };

  const notify = () => {
    listeners.forEach((l) => {
      l();
    });
  };

  const updateSettings = vi.fn().mockImplementation((patch: app.SettingsPatch) => {
    if (patch.editor) {
      state.settings.editor = {
        ...state.settings.editor,
        ...patch.editor,
      };
    }
    notify();
    return Promise.resolve();
  });

  return {
    state,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    updateSettings,
    notify,
  };
}

/** A toast store that records what would be shown, so a silent failure cannot pass a test. */
function createFakeToasts() {
  const toasts: { severity: string; title: string; message: string }[] = [];
  return {
    toasts,
    push: (toast: { severity: string; title: string; message: string }) => {
      toasts.push(toast);
    },
    subscribe: () => () => {},
  };
}

async function mount(options?: {
  initialText?: string;
  diagnostics?: Diagnostics;
  shell?: ReturnType<typeof createFakeShell>;
  degradation?: AdaptiveDegradation;
  toasts?: ReturnType<typeof createFakeToasts>;
}) {
  const store = testing.createInMemoryConfigStore();
  store.text = options?.initialText ?? DEFAULT_CONFIG_TEXT;
  const appConfig = new app.AppConfig({
    store,
    defaultText: DEFAULT_CONFIG_TEXT,
  });
  await appConfig.load();

  const diagnostics = options?.diagnostics ?? createFakeDiagnostics();
  const shell = options?.shell ?? createFakeShell();

  render(
    <ShellProvider
      services={
        {
          appConfig,
          diagnostics,
          shell,
          degradation: options?.degradation,
          toasts: options?.toasts ?? createFakeToasts(),
        } as unknown as ShellServices
      }
    >
      <SettingsScreen />
    </ShellProvider>,
  );

  return { appConfig, diagnostics, store, shell };
}

describe("SettingsScreen", () => {
  it("renders active provider from appConfig", async () => {
    await mount();
    const select = screen.getByLabelText<HTMLSelectElement>("Active AI provider");
    expect(select.value).toBe("none");
  });

  it("renders editor preferences for animated caret and vim mode", async () => {
    await mount();
    const caretToggle = screen.getByLabelText<HTMLInputElement>("Animated cursor");
    const vimToggle = screen.getByLabelText<HTMLInputElement>("Vim mode");
    expect(caretToggle.checked).toBe(true);
    expect(vimToggle.checked).toBe(false);
  });

  it("toggling animated cursor updates shell settings", async () => {
    const { shell } = await mount();
    const caretToggle = screen.getByLabelText<HTMLInputElement>("Animated cursor");
    fireEvent.click(caretToggle);
    expect(shell.updateSettings).toHaveBeenCalledWith({
      editor: { animatedCaret: false },
    });
  });

  it("toggling vim mode updates shell settings", async () => {
    const { shell } = await mount();
    const vimToggle = screen.getByLabelText<HTMLInputElement>("Vim mode");
    fireEvent.click(vimToggle);
    expect(shell.updateSettings).toHaveBeenCalledWith({
      editor: { vim: true },
    });
  });

  it("shows the adaptive motion tier and resets it", async () => {
    let stored: string | null = "3";
    const storage: DegradationStorage = {
      getItem: () => stored,
      setItem: (_key, value) => {
        stored = value;
      },
    };
    const degradation = new AdaptiveDegradation(storage);
    expect(degradation.state.tier).toBe(3);
    await mount({ degradation });

    expect(screen.getByText(/30 fps cap/)).not.toBeNull();
    fireEvent.click(screen.getByTestId("reset-motion"));

    await waitFor(() => {
      expect(degradation.state.tier).toBe(0);
    });
    expect(screen.getByText(/Full effects/)).not.toBeNull();
    expect(screen.getByTestId<HTMLButtonElement>("reset-motion").disabled).toBe(true);
  });

  it("switching provider updates appConfig and notifies subscribers immediately", async () => {
    const { appConfig } = await mount();
    let notified = 0;
    appConfig.subscribe(() => {
      notified += 1;
    });

    const select = screen.getByLabelText<HTMLSelectElement>("Active AI provider");
    fireEvent.change(select, { target: { value: "claude_code_cli" } });

    await waitFor(() => {
      expect(appConfig.state.config.ai.provider).toBe("claude_code_cli");
    });
    expect(notified).toBeGreaterThan(0);
  });

  it("shows Base URL and Model inputs when openai_compat_http is selected and allows editing", async () => {
    const initialText = `
format_version = 1
[ai]
provider = "openai_compat_http"
[ai.openai_compat_http]
base_url = "http://localhost:11434/v1"
model = "qwen2.5-coder:7b"
`;
    const { appConfig } = await mount({ initialText });

    const baseUrlInput = screen.getByLabelText<HTMLInputElement>("OpenAI Base URL");
    expect(baseUrlInput.value).toBe("http://localhost:11434/v1");

    fireEvent.change(baseUrlInput, { target: { value: "http://127.0.0.1:8000/v1" } });
    fireEvent.blur(baseUrlInput);

    await waitFor(() => {
      expect(appConfig.state.config.ai.openai_compat_http?.base_url).toBe(
        "http://127.0.0.1:8000/v1",
      );
    });
  });

  it("writes the config once when the field is committed, not once per keystroke", async () => {
    const initialText = `
format_version = 1
[ai]
provider = "openai_compat_http"
[ai.openai_compat_http]
base_url = "http://localhost:11434/v1"
model = "qwen2.5-coder:7b"
`;
    const { appConfig } = await mount({ initialText });

    const writes: string[] = [];
    appConfig.subscribe(() => {
      writes.push(appConfig.state.config.ai.openai_compat_http?.base_url ?? "");
    });

    const baseUrlInput = screen.getByLabelText<HTMLInputElement>("OpenAI Base URL");
    const typed = "http://127.0.0.1:8000/v1";
    for (let i = 1; i <= typed.length; i++) {
      fireEvent.change(baseUrlInput, { target: { value: typed.slice(0, i) } });
    }
    // Nothing is written while typing.
    expect(writes).toEqual([]);

    fireEvent.keyDown(baseUrlInput, { key: "Enter" });

    await waitFor(() => {
      expect(appConfig.state.config.ai.openai_compat_http?.base_url).toBe(typed);
    });
    expect(writes).toEqual([typed]);
  });

  it("reports a rejected write instead of dropping it silently", async () => {
    const initialText = `
format_version = 1
[ai]
provider = "openai_compat_http"
[ai.openai_compat_http]
base_url = "http://localhost:11434/v1"
model = "qwen2.5-coder:7b"
`;
    const toasts = createFakeToasts();
    const { appConfig } = await mount({ initialText, toasts });

    const baseUrlInput = screen.getByLabelText<HTMLInputElement>("OpenAI Base URL");
    fireEvent.change(baseUrlInput, { target: { value: "not a url" } });
    fireEvent.keyDown(baseUrlInput, { key: "Enter" });

    await waitFor(() => {
      expect(toasts.toasts).toHaveLength(1);
    });
    expect(toasts.toasts[0]?.title).toBe("Base URL not saved");
    expect(appConfig.state.config.ai.openai_compat_http?.base_url).toBe(
      "http://localhost:11434/v1",
    );
  });

  it("shows Model input when anthropic_http is selected and allows editing", async () => {
    const initialText = `
format_version = 1
[ai]
provider = "anthropic_http"
[ai.anthropic_http]
model = "claude-sonnet-5-5"
`;
    const { appConfig } = await mount({ initialText });

    const modelInput = screen.getByLabelText<HTMLInputElement>("Anthropic Model");
    expect(modelInput.value).toBe("claude-sonnet-5-5");

    fireEvent.change(modelInput, { target: { value: "claude-haiku-4" } });
    fireEvent.blur(modelInput);

    await waitFor(() => {
      expect(appConfig.state.config.ai.anthropic_http?.model).toBe("claude-haiku-4");
    });
  });

  it("clicking Test Connection runs checkProvider and displays available badge", async () => {
    const checkSpy = vi.fn().mockResolvedValueOnce({
      available: true,
      version: "2.1.325",
    });
    const diagnostics = createFakeDiagnostics({
      checkProvider: checkSpy,
    });
    const initialText = `
format_version = 1
[ai]
provider = "claude_code_cli"
`;
    await mount({ initialText, diagnostics });

    const testBtn = screen.getByTestId("test-connection-btn");
    fireEvent.click(testBtn);

    await waitFor(() => {
      expect(screen.getByTestId("provider-status-badge")).toBeTruthy();
    });
    expect(screen.getByText("Available (2.1.325)")).toBeTruthy();
    expect(checkSpy).toHaveBeenCalledWith("claude_code_cli");
  });

  it("clicking Test Connection displays error message when provider is unavailable", async () => {
    const checkSpy = vi.fn().mockResolvedValueOnce({
      available: false,
      message: "claude was not found on PATH",
    });
    const diagnostics = createFakeDiagnostics({
      checkProvider: checkSpy,
    });
    const initialText = `
format_version = 1
[ai]
provider = "claude_code_cli"
`;
    await mount({ initialText, diagnostics });

    const testBtn = screen.getByTestId("test-connection-btn");
    fireEvent.click(testBtn);

    await waitFor(() => {
      expect(screen.getByTestId("provider-status-badge")).toBeTruthy();
    });
    expect(screen.getByText("claude was not found on PATH")).toBeTruthy();
    expect(checkSpy).toHaveBeenCalledWith("claude_code_cli");
  });

  it("displays recent logs and refreshes them on button click", async () => {
    const readSpy = vi
      .fn()
      .mockResolvedValueOnce(["line 1: app started", "line 2: user opened quest"])
      .mockResolvedValueOnce([
        "line 1: app started",
        "line 2: user opened quest",
        "line 3: refreshed",
      ]);
    const diagnostics = createFakeDiagnostics({
      readRecentLogs: readSpy,
    });

    await mount({ diagnostics });

    await waitFor(() => {
      expect(screen.getByTestId("log-console").textContent).toContain("line 1: app started");
    });

    const refreshBtn = screen.getByTestId("refresh-logs-btn");
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(screen.getByTestId("log-console").textContent).toContain("line 3: refreshed");
    });
    expect(readSpy).toHaveBeenCalledTimes(2);
  });

  it("opens config and log folders via diagnostics", async () => {
    const openSpy = vi.fn().mockResolvedValue(undefined);
    const diagnostics = createFakeDiagnostics({ openFolder: openSpy });
    await mount({ diagnostics });

    const openConfigBtn = screen.getByTestId("open-config-folder-btn");
    fireEvent.click(openConfigBtn);
    expect(openSpy).toHaveBeenCalledWith("config");

    const openLogBtn = screen.getByTestId("open-log-folder-btn");
    fireEvent.click(openLogBtn);
    expect(openSpy).toHaveBeenCalledWith("log");
  });
});
