export declare const DIRS: string[];
export declare const FILES: string[];
/** sha256 over the sorted list of `path\0sha256(content)\n` for every source file under `rootDir`. */
export declare function fingerprint(rootDir?: string): { fingerprint: string; files: number };
