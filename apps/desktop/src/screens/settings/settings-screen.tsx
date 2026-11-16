import type { formats } from "@questify/core";
import {
  AlertCircle,
  Bot,
  Check,
  Code2,
  FolderOpen,
  RefreshCw,
  Settings as SettingsIcon,
  Sparkles,
  Terminal,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { DegradationState } from "../../motion";
import { useAppConfig, useServices, useShellState } from "../../shell/context";
import type { ProviderCheckResult } from "../../shell/diagnostics";
import { TargetsSection } from "./targets-section";
import "./settings.css";

type AIProviderName = formats.AIProviderName;

/** The `linux` target (WSL) is a Windows capability; on Linux it is the host itself. */
const HAS_WSL_TARGET = navigator.platform.startsWith("Win");

const PROVIDERS: readonly { readonly id: AIProviderName; readonly label: string }[] = [
  { id: "none", label: "None (Authored hints only)" },
  { id: "claude_code_cli", label: "Claude Code CLI (claude -p)" },
  { id: "antigravity_cli", label: "Antigravity CLI (agy -p)" },
  { id: "codex_cli", label: "Codex CLI (codex exec)" },
  { id: "opencode_cli", label: "opencode CLI (opencode run)" },
  { id: "openai_compat_http", label: "OpenAI-compatible HTTP (Ollama, LM Studio)" },
  { id: "anthropic_http", label: "Anthropic API (HTTP)" },
];

/** What each adaptive motion tier turned off, for the Settings row (docs/spec/motion.md). */
const TIER_LABELS: Record<number, string> = {
  0: "Full effects",
  1: "Solid surfaces (glass off)",
  2: "Fewer particles",
  3: "30 fps cap",
  4: "No particles",
};

export function SettingsScreen() {
  const { appConfig, diagnostics, shell, degradation } = useServices();
  const { config } = useAppConfig();
  const shellState = useShellState();
  const { editor } = shellState.settings;

  const [testResult, setTestResult] = useState<ProviderCheckResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [logs, setLogs] = useState<readonly string[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // The monitor's state object is a fresh object per read, so hold it in state instead of reading it
  // during render (that would loop the store).
  const [motion, setMotion] = useState<DegradationState | null>(() => degradation?.state ?? null);

  useEffect(() => {
    if (!degradation) return undefined;
    return degradation.subscribe(() => {
      setMotion(degradation.state);
    });
  }, [degradation]);

  useEffect(() => {
    let active = true;
    diagnostics
      .readRecentLogs(100)
      .then((recent) => {
        if (active) setLogs(recent);
      })
      .catch(() => {
        if (active) setLogs(["(could not read logs)"]);
      });
    return () => {
      active = false;
    };
  }, [diagnostics]);

  const handleRefreshLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const recent = await diagnostics.readRecentLogs(100);
      setLogs(recent);
    } catch {
      setLogs(["(could not read logs)"]);
    } finally {
      setLoadingLogs(false);
    }
  }, [diagnostics]);

  const handleProviderChange = async (newProvider: AIProviderName) => {
    setTestResult(null);
    await appConfig.updateAI({ provider: newProvider });
  };

  const handleTestConnection = async () => {
    if (config.ai.provider === "none") {
      setTestResult({ available: true, message: "Authored hints are always available." });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await diagnostics.checkProvider(config.ai.provider);
      setTestResult(res);
    } catch (err: unknown) {
      setTestResult({
        available: false,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesting(false);
    }
  };

  const handleToggleAnimatedCaret = async (checked: boolean) => {
    await shell.updateSettings({ editor: { animatedCaret: checked } });
  };

  const handleToggleVim = async (checked: boolean) => {
    await shell.updateSettings({ editor: { vim: checked } });
  };

  return (
    <section className="settings" aria-label="Settings">
      <div className="settings-header">
        <div className="settings-title-row">
          <SettingsIcon size={20} />
          <h1 className="settings-title">Settings & Diagnostics</h1>
        </div>
        <p className="settings-subtitle">
          Configure editor preferences, AI hint provider, and inspect system diagnostics.
        </p>
      </div>

      <div className="settings-section">
        <div className="settings-section-header">
          <h2 className="settings-section-title">
            <Code2 size={16} /> Code Editor
          </h2>
          <p className="settings-section-desc">
            Configure the built-in lesson code editor, cursor animations, and keybindings.
          </p>
        </div>

        <div className="settings-toggle-group">
          <div className="settings-toggle-row">
            <div className="settings-toggle-info">
              <span className="settings-toggle-label">Animated Cursor</span>
              <span className="settings-toggle-desc">
                Smoothly glides the caret when typing and moving (disabled under reduce-motion).
              </span>
            </div>
            <label className="settings-switch">
              <input
                type="checkbox"
                aria-label="Animated cursor"
                data-testid="toggle-animated-caret"
                checked={editor.animatedCaret}
                onChange={(e) => {
                  handleToggleAnimatedCaret(e.target.checked).catch(() => undefined);
                }}
              />
              <span className="settings-switch-slider" />
            </label>
          </div>

          <div className="settings-toggle-row">
            <div className="settings-toggle-info">
              <span className="settings-toggle-label">Vim Emulation</span>
              <span className="settings-toggle-desc">
                Modal Vim keybindings and animated block cursor navigation.
              </span>
            </div>
            <label className="settings-switch">
              <input
                type="checkbox"
                aria-label="Vim mode"
                data-testid="toggle-vim-mode"
                checked={editor.vim}
                onChange={(e) => {
                  handleToggleVim(e.target.checked).catch(() => undefined);
                }}
              />
              <span className="settings-switch-slider" />
            </label>
          </div>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-section-header">
          <h2 className="settings-section-title">
            <Sparkles size={16} /> Motion & Effects
          </h2>
          <p className="settings-section-desc">
            The app lowers effect quality when frames run long. Reset if it dropped too far.
          </p>
        </div>

        <div className="settings-toggle-group">
          <div className="settings-toggle-row">
            <div className="settings-toggle-info">
              <span className="settings-toggle-label">Effects quality</span>
              <span className="settings-toggle-desc">
                {motion === null
                  ? "Not monitored in this build."
                  : `${TIER_LABELS[motion.tier] ?? "Custom"} (tier ${String(motion.tier)})`}
              </span>
            </div>
            <button
              type="button"
              className="settings-btn"
              data-testid="reset-motion"
              disabled={motion === null || motion.tier === 0}
              onClick={() => {
                degradation?.reset();
              }}
            >
              <RefreshCw size={14} /> Reset
            </button>
          </div>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-section-header">
          <h2 className="settings-section-title">
            <Bot size={16} /> AI Provider
          </h2>
          <p className="settings-section-desc">
            Choose which assistant generates progressive hints. Authored hints always remain
            available as a fallback.
          </p>
        </div>

        <div className="settings-field-group">
          <div className="settings-field">
            <label htmlFor="ai-provider-select" className="settings-field-label">
              Active Provider
            </label>
            <select
              id="ai-provider-select"
              aria-label="Active AI provider"
              className="settings-select"
              value={config.ai.provider}
              onChange={(e) => {
                handleProviderChange(e.target.value as AIProviderName).catch(() => undefined);
              }}
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {config.ai.provider === "openai_compat_http" ? (
            <>
              <div className="settings-field">
                <label htmlFor="openai-base-url" className="settings-field-label">
                  Base URL
                </label>
                <input
                  id="openai-base-url"
                  aria-label="OpenAI Base URL"
                  className="settings-input settings-input-mono"
                  value={config.ai.openai_compat_http?.base_url ?? "http://localhost:11434/v1"}
                  onChange={(e) => {
                    appConfig
                      .updateAI({
                        openai_compat_http: {
                          base_url: e.target.value,
                          model: config.ai.openai_compat_http?.model ?? "qwen2.5-coder:7b",
                          api_key_env:
                            config.ai.openai_compat_http?.api_key_env ?? "OPENAI_API_KEY",
                        },
                      })
                      .catch(() => undefined);
                  }}
                />
              </div>
              <div className="settings-field">
                <label htmlFor="openai-model" className="settings-field-label">
                  Model
                </label>
                <input
                  id="openai-model"
                  aria-label="OpenAI Model"
                  className="settings-input settings-input-mono"
                  value={config.ai.openai_compat_http?.model ?? "qwen2.5-coder:7b"}
                  onChange={(e) => {
                    appConfig
                      .updateAI({
                        openai_compat_http: {
                          base_url:
                            config.ai.openai_compat_http?.base_url ?? "http://localhost:11434/v1",
                          model: e.target.value,
                          api_key_env:
                            config.ai.openai_compat_http?.api_key_env ?? "OPENAI_API_KEY",
                        },
                      })
                      .catch(() => undefined);
                  }}
                />
              </div>
            </>
          ) : null}

          {config.ai.provider === "anthropic_http" ? (
            <>
              <div className="settings-field">
                <label htmlFor="anthropic-model" className="settings-field-label">
                  Model
                </label>
                <input
                  id="anthropic-model"
                  aria-label="Anthropic Model"
                  className="settings-input settings-input-mono"
                  value={config.ai.anthropic_http?.model ?? "claude-sonnet-5-5"}
                  onChange={(e) => {
                    appConfig
                      .updateAI({
                        anthropic_http: {
                          model: e.target.value,
                          api_key_env: config.ai.anthropic_http?.api_key_env ?? "ANTHROPIC_API_KEY",
                        },
                      })
                      .catch(() => undefined);
                  }}
                />
              </div>
            </>
          ) : null}

          <div className="settings-actions-row">
            <button
              type="button"
              className="settings-btn"
              data-testid="test-connection-btn"
              disabled={testing}
              onClick={() => {
                handleTestConnection().catch(() => undefined);
              }}
            >
              {testing ? "Testing..." : "Test Connection"}
            </button>

            {testResult !== null ? (
              <span
                className={`settings-status-badge ${
                  testResult.available ? "settings-status-success" : "settings-status-error"
                }`}
                data-testid="provider-status-badge"
              >
                {testResult.available ? <Check size={14} /> : <AlertCircle size={14} />}
                {testResult.available
                  ? testResult.version
                    ? `Available (${testResult.version})`
                    : "Available"
                  : (testResult.message ?? "Unavailable")}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {HAS_WSL_TARGET ? <TargetsSection /> : null}

      <div className="settings-section">
        <div className="settings-section-header">
          <h2 className="settings-section-title">
            <FolderOpen size={16} /> Configuration & Data Folders
          </h2>
          <p className="settings-section-desc">
            Open the directories where configuration and log files are stored on this computer.
          </p>
        </div>

        <div className="settings-actions-row">
          <button
            type="button"
            className="settings-btn"
            data-testid="open-config-folder-btn"
            onClick={() => {
              diagnostics.openFolder("config").catch(() => undefined);
            }}
          >
            <FolderOpen size={14} /> Open Config Folder
          </button>
          <button
            type="button"
            className="settings-btn"
            data-testid="open-log-folder-btn"
            onClick={() => {
              diagnostics.openFolder("log").catch(() => undefined);
            }}
          >
            <FolderOpen size={14} /> Open Log Folder
          </button>
        </div>
      </div>

      <div className="settings-section settings-log-viewer">
        <div className="settings-log-toolbar">
          <div className="settings-section-header">
            <h2 className="settings-section-title">
              <Terminal size={16} /> Recent Application Logs
            </h2>
            <p className="settings-section-desc">Latest 100 log lines from the host file log.</p>
          </div>
          <button
            type="button"
            className="settings-btn"
            data-testid="refresh-logs-btn"
            disabled={loadingLogs}
            onClick={() => {
              handleRefreshLogs().catch(() => undefined);
            }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        <pre
          className="settings-log-console"
          data-testid="log-console"
          role="region"
          aria-label="Application logs"
        >
          {logs.length > 0 ? (
            logs.join("\n")
          ) : (
            <span className="settings-log-empty">No recent log entries found.</span>
          )}
        </pre>
      </div>
    </section>
  );
}
