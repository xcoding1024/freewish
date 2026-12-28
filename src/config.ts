import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export interface CliConfig {
  apiUrl: string;
  token?: string;
}

const DEFAULT_API_URL = 'https://api.freewish.org';

export function resolveHomeDir(): string {
  const override = process.env.FREEWISH_HOME?.trim();
  if (override) return override;
  return homedir();
}

export function getConfigDir(): string {
  return join(resolveHomeDir(), '.config', 'freewish');
}

export function getCredentialsPath(): string {
  return join(getConfigDir(), 'credentials.json');
}

export function loadCliConfig(overrides?: { apiUrl?: string; token?: string }): CliConfig {
  let fileCfg: Partial<CliConfig> = {};
  const credPath = getCredentialsPath();
  if (existsSync(credPath)) {
    try {
      fileCfg = JSON.parse(readFileSync(credPath, 'utf8')) as Partial<CliConfig>;
    } catch {
      fileCfg = {};
    }
  }

  const apiUrl = (
    overrides?.apiUrl ||
    process.env.FREEWISH_API_URL ||
    fileCfg.apiUrl ||
    DEFAULT_API_URL
  ).replace(/\/+$/, '');
  const token = overrides?.token || process.env.FREEWISH_TOKEN || fileCfg.token || undefined;

  return { apiUrl, token };
}

export function saveCliConfig(config: CliConfig): string {
  const credPath = getCredentialsPath();
  mkdirSync(dirname(credPath), { recursive: true });
  writeFileSync(credPath, JSON.stringify({ apiUrl: config.apiUrl, token: config.token }, null, 2), {
    mode: 0o600,
  });
  try {
    chmodSync(credPath, 0o600);
  } catch {
    // ignore on platforms without chmod semantics
  }
  return credPath;
}

export function clearCliConfig(): void {
  const credPath = getCredentialsPath();
  if (existsSync(credPath)) rmSync(credPath, { force: true });
}
