# LifeStory album format, version 1

A LifeStory album download is a ZIP file. Extracted, it is a folder that opens in any web browser without an internet connection and without LifeStory.

## For families

1. Extract the ZIP on a computer. On a phone, use the Files app to uncompress it.
2. Open `index.html` in the folder. It shows every photo, message and recording.
3. Keep the whole folder together. The page finds the photos and recordings by their place in the folder.
4. `messages.txt` has every message as plain text, in case nothing else will open it.

## Folder layout

```
index.html        The album as a web page. No JavaScript, no network requests.
messages.txt      Every message as plain text, CRLF line endings.
album.json        Everything on the page as data (described below).
checksums.txt     SHA-256 of every other file.
photos/001.jpg    Original photos, numbered from the most recently added. Use `file` in album.json, not the number, to find a photo.
recordings/001.m4a  Voice recordings attached to messages.
clips/001.mp4     Audio or video items shown in place of a photo.
```

Media paths always match `^(photos|recordings|clips)/\d{3,}\.[a-z0-9]+$`. They never contain names, titles or other text from the album. A reader must reject any other path.

## checksums.txt

One line per file, in the format `sha256sum` writes and checks:

```
<64 lowercase hex digits><two spaces><path>
```

Lines end with LF. `checksums.txt` does not list itself. Check a folder with `sha256sum -c checksums.txt` (or `shasum -a 256 -c checksums.txt` on a Mac), or with `lifestory-album verify <folder>`.

## album.json

UTF-8 JSON. Field order has no meaning.

### Album

| Field | Type | Meaning |
|---|---|---|
| `lifestory_album` | `1` | Format marker and major version. |
| `kind` | `"family"` or `"workplace"` | A family album or a farewell for a colleague. |
| `exported_at` | text or `null` | When the download was made, ISO 8601. `null` only for version 0 files. |
| `title` | text | Album title. |
| `dedication` | text | Opening message. May be empty. |
| `sections` | list of Section | Chapters or roles, in album order. |
| `messages` | list of Message | Replies not attached to any photo, oldest first. |

### Section

| Field | Type | Meaning |
|---|---|---|
| `title` | text | |
| `period` | text | Years or dates, free text. May be empty. |
| `summary` | text | May be empty. |
| `items` | list of Item | Photos and clips, in timeline order. |

### Item

Every item has the fields of an Asset (below) plus:

| Field | Type | Meaning |
|---|---|---|
| `kind` | `"photo"`, `"audio"` or `"video"` | |
| `title` | text | |
| `place` | text | May be empty. |
| `taken` | text | When it was taken, free text. May be empty. |
| `people` | list of text | Names of the people in it. |

A `photo` item also has:

| Field | Type | Meaning |
|---|---|---|
| `caption` | text | May be empty. |
| `format` | `"unknown"`, `"original"`, `"scan"` or `"rephoto"` | Original digital photo, scanned print, or photo of a print. |
| `digitized` | text | When a print was scanned or photographed. May be empty. |
| `questions` | list of Question | Questions asked about the photo. |
| `messages` | list of Message | Replies about the photo, oldest first. |

### Question

| Field | Type | Meaning |
|---|---|---|
| `prompt` | text | The question. |
| `answered` | true or false | Whether anyone has replied to it. |
| `about` | text or `null` | Name of the person in the photo it asks about. |

### Message

| Field | Type | Meaning |
|---|---|---|
| `narrator` | text | Who wrote or recorded it. |
| `body` | text | The written reply. May be empty when there is a recording. |
| `created_at` | text | ISO 8601. |
| `about` | text or `null` | Name of the person it is about. |
| `question` | text or `null` | The question it answers. |
| `recording` | Asset or `null` | The voice recording. |

### Asset

| Field | Type | Meaning |
|---|---|---|
| `file` | text | Path in the folder, matching the media path rule. |
| `sha256` | text | 64 lowercase hex digits. |
| `mime` | text | Such as `image/jpeg` or `audio/mp4`. |
| `bytes` | whole number | File size. |

## Versions

- A file without `lifestory_album` is version 0, a farewell download made before this format had a version number. Read it as version 1 with `kind: "workplace"` and `exported_at: null`. Missing `about`, `question` and `recording` fields mean `null`.
- Readers keep or ignore fields they do not know. New optional fields do not change the version.
- A change that would break existing readers gets version 2.

## What an export never contains

Database ids, member labels and roles, invitation or link details, private notes about where a photo came from, or anything from another album.
