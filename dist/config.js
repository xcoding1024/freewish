import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
const DEFAULT_API_URL = 'https://api.freewish.org';
export function resolveHomeDir() {
    const override = process.env.FREEWISH_HOME?.trim();
    if (override)
        return override;
    return homedir();
}
export function getConfigDir() {
    return join(resolveHomeDir(), '.config', 'freewish');
}
export function getCredentialsPath() {
    return join(getConfigDir(), 'credentials.json');
}
export function loadCliConfig(overrides) {
    let fileCfg = {};
    const credPath = getCredentialsPath();
    if (existsSync(credPath)) {
        try {
            fileCfg = JSON.parse(readFileSync(credPath, 'utf8'));
        }
        catch {
            fileCfg = {};
        }
    }
    const apiUrl = (overrides?.apiUrl ||
        process.env.FREEWISH_API_URL ||
        fileCfg.apiUrl ||
        DEFAULT_API_URL).replace(/\/+$/, '');
    const token = overrides?.token || process.env.FREEWISH_TOKEN || fileCfg.token || undefined;
    return { apiUrl, token };
}
export function saveCliConfig(config) {
    const credPath = getCredentialsPath();
    mkdirSync(dirname(credPath), { recursive: true });
    writeFileSync(credPath, JSON.stringify({ apiUrl: config.apiUrl, token: config.token }, null, 2), {
        mode: 0o600,
    });
    try {
        chmodSync(credPath, 0o600);
    }
    catch {
        // ignore on platforms without chmod semantics
    }
    return credPath;
}
export function clearCliConfig() {
    const credPath = getCredentialsPath();
    if (existsSync(credPath))
        rmSync(credPath, { force: true });
}
