/**
 * Static offline page for index.html. No JavaScript, no network requests.
 * @param {AlbumFile} book
 */
export function renderPage(book: AlbumFile): string;
export type AlbumFile = import("./types.js").AlbumFile;
export type Item = import("./types.js").Item;
export type Message = import("./types.js").Message;
