/** Where config.toml lives is the host's business (OS config dir); core sees only its text. */
export interface ConfigStore {
  /** Writes `content` only if config.toml does not exist yet; never overwrites. */
  ensureDefault(content: string): Promise<void>;
  /** The file text, or null when it does not exist. */
  read(): Promise<string | null>;
  /** Writes new content to config.toml atomically. */
  write?(content: string): Promise<void>;
}
