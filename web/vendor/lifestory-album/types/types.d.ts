/**
 * A media file inside the album folder.
 */
export type Asset = {
    /**
     * Relative path such as photos/001.webp
     */
    file: string;
    /**
     * Lowercase hex digest of the file
     */
    sha256: string;
    mime: string;
    bytes: number;
};
export type CopyType = "unknown" | "original" | "scan" | "rephoto";
/**
 * A written or recorded reply.
 */
export type Message = {
    narrator: string;
    body: string;
    /**
     * ISO 8601
     */
    created_at: string;
    /**
     * Name of the person the reply is about
     */
    about: string | null;
    /**
     * The question it answers
     */
    question: string | null;
    recording: Asset | null;
};
export type Question = {
    prompt: string;
    answered: boolean;
    about: string | null;
};
export type Common = Asset & {
    title: string;
    place: string;
    taken: string;
    people: string[];
};
export type MediaItem = Common & {
    kind: "audio" | "video";
};
export type PhotoItem = Common & {
    kind: "photo";
    caption: string;
    format: CopyType;
    digitized: string;
    questions: Question[];
    messages: Message[];
};
export type Item = PhotoItem | MediaItem;
export type Section = {
    title: string;
    period: string;
    summary: string;
    items: Item[];
};
export type AlbumFile = {
    /**
     * Format marker and major version
     */
    lifestory_album: 1;
    kind: "family" | "workplace";
    /**
     * ISO 8601, null only for version 0 files
     */
    exported_at: string | null;
    title: string;
    dedication: string;
    sections: Section[];
    /**
     * Replies not attached to any photo
     */
    messages: Message[];
};
