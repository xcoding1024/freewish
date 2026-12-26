import { chmodSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const binPath = resolve(import.meta.dirname, '..', 'dist', 'index.js');
if (existsSync(binPath)) {
  try {
    chmodSync(binPath, 0o755);
  } catch {
    // Ignore on platforms without POSIX chmod semantics (e.g. Windows).
  }
}
