// @vitest-environment jsdom
import { app, testing } from "@questify/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShellProvider, type ShellServices } from "../../shell/context";
import type { Diagnostics, ProviderCheckResult } from "../../shell/diagnostics";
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

async function mount(options?: { initialText?: string; diagnostics?: Diagnostics }) {
  const store = testing.createInMemoryConfigStore();
  store.text = options?.initialText ?? DEFAULT_CONFIG_TEXT;
  const appConfig = new app.AppConfig({
    store,
    defaultText: DEFAULT_CONFIG_TEXT,
  });
  await appConfig.load();

  const diagnostics = options?.diagnostics ?? createFakeDiagnostics();

  render(
    <ShellProvider
      services={
        {
          appConfig,
          diagnostics,
        } as unknown as ShellServices
      }
    >
      <SettingsScreen />
    </ShellProvider>,
  );

  return { appConfig, diagnostics, store };
}

describe("SettingsScreen", () => {
  it("renders active provider from appConfig", async () => {
    await mount();
    const select = screen.getByLabelText<HTMLSelectElement>("Active AI provider");
    expect(select.value).toBe("none");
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

    await waitFor(() => {
      expect(appConfig.state.config.ai.openai_compat_http?.base_url).toBe(
        "http://127.0.0.1:8000/v1",
      );
    });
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
