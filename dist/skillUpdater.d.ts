export interface SkillSyncState {
    etag?: string;
    sha256?: string;
    version?: string;
    source?: string;
    checkedAt: number;
    updatedAt?: number;
}
export interface SkillSyncResult {
    status: 'updated' | 'up_to_date' | 'offline' | 'skipped';
    source?: string;
    version?: string;
    sha256?: string;
    installedPaths: string[];
    updatedPaths: string[];
    unchangedPaths: string[];
    error?: string;
}
export interface SkillTargetStatus {
    path: string;
    exists: boolean;
    sha256: string | null;
    matchesCachedLatest: boolean | null;
}
export interface SkillStatusReport {
    autoUpdateEnabled: boolean;
    state: SkillSyncState | null;
    targets: SkillTargetStatus[];
}
export interface SkillSyncOptions {
    apiUrl: string;
    cwd?: string;
    homeDir?: string;
    timeoutMs?: number;
    explicitDir?: string;
    allowOfflineFallback?: boolean;
    forceFetch?: boolean;
}
export declare function discoverSkillTargets(options?: {
    homeDir?: string;
    cwd?: string;
    explicitDir?: string;
    createDefaultIfEmpty?: boolean;
}): string[];
export declare function isAutoSkillUpdateEnabled(flags?: Record<string, string | boolean>): boolean;
export declare function syncFreeWishSkill(options: SkillSyncOptions): Promise<SkillSyncResult>;
export declare function getFreeWishSkillStatus(options?: {
    homeDir?: string;
    cwd?: string;
    flags?: Record<string, string | boolean>;
}): SkillStatusReport;
export declare function formatHomeShortPath(targetPath: string, homeDir?: string): string;
