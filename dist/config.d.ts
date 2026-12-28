export interface CliConfig {
    apiUrl: string;
    token?: string;
}
export declare function resolveHomeDir(): string;
export declare function getConfigDir(): string;
export declare function getCredentialsPath(): string;
export declare function loadCliConfig(overrides?: {
    apiUrl?: string;
    token?: string;
}): CliConfig;
export declare function saveCliConfig(config: CliConfig): string;
export declare function clearCliConfig(): void;
