/**
 * Check every file listed in checksums.txt.
 * @param {string} dir
 * @returns {Promise<{ bad: string[], missing: string[] }>}
 */
export function verifyFolder(dir: string): Promise<{
    bad: string[];
    missing: string[];
}>;
/**
 * Rebuild index.html and messages.txt from album.json and update their
 * lines in checksums.txt. album.json itself is never rewritten.
 * @param {string} dir
 */
export function renderFolder(dir: string): Promise<void>;
