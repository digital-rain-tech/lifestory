// Types for album.json, format version 1. See SPEC.md.

/**
 * A media file inside the album folder.
 * @typedef {object} Asset
 * @property {string} file Relative path such as photos/001.webp
 * @property {string} sha256 Lowercase hex digest of the file
 * @property {string} mime
 * @property {number} bytes
 */

/** @typedef {'unknown' | 'original' | 'scan' | 'rephoto'} CopyType */

/**
 * A written or recorded reply.
 * @typedef {object} Message
 * @property {string} narrator
 * @property {string} body
 * @property {string} created_at ISO 8601
 * @property {string | null} about Name of the person the reply is about
 * @property {string | null} question The question it answers
 * @property {Asset | null} recording
 */

/**
 * @typedef {object} Question
 * @property {string} prompt
 * @property {boolean} answered
 * @property {string | null} about
 */

/**
 * @typedef {Asset & {
 *   title: string
 *   place: string
 *   taken: string
 *   people: string[]
 * }} Common
 */

/** @typedef {Common & { kind: 'audio' | 'video' }} MediaItem */

/**
 * @typedef {Common & {
 *   kind: 'photo'
 *   caption: string
 *   format: CopyType
 *   digitized: string
 *   questions: Question[]
 *   messages: Message[]
 * }} PhotoItem
 */

/** @typedef {PhotoItem | MediaItem} Item */

/**
 * @typedef {object} Section
 * @property {string} title
 * @property {string} period
 * @property {string} summary
 * @property {Item[]} items
 */

/**
 * @typedef {object} AlbumFile
 * @property {1} lifestory_album Format marker and major version
 * @property {'family' | 'workplace'} kind
 * @property {string | null} exported_at ISO 8601, null only for version 0 files
 * @property {string} title
 * @property {string} dedication
 * @property {Section[]} sections
 * @property {Message[]} messages Replies not attached to any photo
 */

export {}
