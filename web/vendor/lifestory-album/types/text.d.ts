/** @typedef {import('./types.js').AlbumFile} AlbumFile */
/** @typedef {import('./types.js').Message} Message */
/**
 * Plain-text copy of the album, CRLF line endings, for messages.txt.
 * @param {AlbumFile} book
 */
export function renderText(book: AlbumFile): string;
export type AlbumFile = import("./types.js").AlbumFile;
export type Message = import("./types.js").Message;
