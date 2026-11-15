export interface ProviderCheckResult {
  readonly available: boolean;
  readonly message?: string;
  readonly version?: string;
}

/** Host capabilities for diagnostics, recent log inspection, and opening system folders. */
export interface Diagnostics {
  checkProvider(provider: string): Promise<ProviderCheckResult>;
  readRecentLogs(limit?: number): Promise<readonly string[]>;
  openFolder(target: "config" | "log" | "data" | "userspace"): Promise<void>;
}
