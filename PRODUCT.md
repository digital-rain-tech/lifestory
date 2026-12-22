# LifeStory product specification

[Roadmap and issues](ROADMAP.md) · [Try the examples](README.md#try-the-examples) · [Contribute](CONTRIBUTING.md)

**A family should be able to find a person by their voice, follow their life through other people’s memories and keep a working copy for the next generation.** A team can use the same tools to make a farewell someone can keep after they leave.

Imagine Sam looking for his great-grandmother Mei. The album has two stories about her and one tape of her talking about her son. Sam chooses **Told by Mei** and hears her laugh. Nobody took a picture. Later he finds a scan, follows his great-uncle through the tree and comes back to the tape.

This is a target journey using fictional people. The release table describes what works now. The remaining sections define the behavior we want and the decisions still open.

## What ships in 0.1.0

| Area | Available in the [release](https://github.com/digital-rain-tech/lifestory/releases/tag/v0.1.0) | Still to build or verify |
| --- | --- | --- |
| Recording | Stories without photos, local excerpt selection up to six minutes, playback and [speaker and subject credits](web/lib/voice-credits.ts) | [Recovery after an interruption](web/tests/visit-recovery.spec.ts) is on `main`, after 0.1.0. Hour-long visits on real phones are [not yet verified](web/guides/phone-visit-test.md). Suggested chapters, transcription and translation |
| Album | Private family and workplace albums, invitations, guest questions, uploads and [shared fact corrections](web/tests/family-facts.spec.ts) | Resumable batches, provider archives and an evidence history covering more than photo fields |
| People | Relationship links, portrait tree, year and companion browsing, manual face tags, [corrections, rejection, portrait choice and undo](web/tests/family-faces.spec.ts) | Alias and kinship support, automatic detection, local comparisons and overlapping candidates in real albums |
| Listening | Tours, voice search, recordings and offline playback | Exact return across detours, an optional speaker tree, themed collections and questions answered from evidence |
| Assistance | [Local MCP draft validators](web/scripts/tree-mcp.ts) and tests for [story selection](web/tests/story-preview.test.ts) and [clarification](web/tests/clarification.test.ts) | Connected album tools and automatic analysis. Prepared demo suggestions and test fixtures do not analyze uploads. |
| Operations | Single-owner installation, disk or private R2 storage, stopped backups and [offline downloads](web/tests/farewell-download.spec.ts) for both album types | Independent household accounts, restored editable albums from ZIPs, managed recovery, succession and billing |

## Who participates

- **Storyteller.** Can simply talk. Someone else may handle the recording, explain the audience and play the passage back. The storyteller never needs a device, profile or login.
- **Listener.** Can press Play and put the phone down. A child or older relative should be able to hear a name, see who it refers to and return from a detour without help.
- **Keeper.** Can organize a large collection, fix a name or date and review uncertain suggestions. Ordinary family corrections should work while the keeper is away.
- **Farewell organizer.** Can bring together people from different roles and years. A coworker can participate with only a short message. A recipient can take the result home.

A keeper is a job someone does. Permissions come from the role granted in the album. A person depicted in the tree may have no account at all.

## Capture a visit

1. A relative gets permission to record and starts without finding a photo or filling in a title. Show the microphone state and the last recoverable point. Explain limitations before recording. Offer a phone recorder and later file selection when the browser cannot reliably handle the visit.
2. Keep the full visit private to the recorder, including when the recorder is a contributor. Tell them what exists only on this device. An interruption must never look like a successful save.
3. After the visit, offer a playable passage first. Where permitted, suggest its bounds, speakers, subject and title. A person can adjust either edge, split, combine, discard or select manually. A pause in speech grants no consent to share.
4. Preview the exact cut and name the album audience. Only the recorder can release the chosen passage. Keep excluded speech, transcripts and unshared analysis out of album search, downloads and questions.
5. Make several stories from one visit. Attaching, replacing or removing a picture must preserve the audio, its credits and the link to the story. Retrying an interrupted upload must yield one copy.

**Field test.** Use an hour of invented conversation with distinctive phrases outside a three-minute selection. Interrupt the phone and network. The next day, a second listener finds the passage by speaker with no photo. Check both ends by ear in the app and in the offline copy. Measure time, retries and help needed. See [the browser test](web/tests/family-passage.spec.ts) for the narrower case already covered.

## Build a family record

### Keep sources and recollections separate

A photograph, a scan of it and a social post can describe one event. Keep the originals and the links between them. A fictional 1977 dinner scanned in 2016 and posted in 2023 belongs in 1977 when the evidence supports it. Preserve all three dates and the import time. A file timestamp alone cannot establish the event year.

For each claim, preserve the original words, contributor, evidence, precision and revision. A source might be a caption, an inscription, a region of a scan or a passage on tape. Record whether a value was entered, inferred, confirmed, disputed or left unknown. Two independent edits combine. If one cousin remembers 1977 and another 1978, keep both accounts visible. Let a relative restore one detail without rolling back unrelated changes. An assistant must respect corrections and deliberate blanks on subsequent runs.

### Follow a person

The uploader, photographer, person in the picture, person speaking and person discussed can all differ. Results for Mei should explain **Told by**, **About**, **In the picture** or **Together at an event**. When Wai quotes Mei, Wai is speaking. A mention never adds a face tag. A typed speaker name remains searchable without a profile.

Start from a name, photo, story, event or tree. Change the year to see the person at that age. Choose **With** to find shared appearances. Selecting a relative keeps the current photo where possible, otherwise explain the move to a nearby dated memory. Leave a route through relatives without photos. Provide a list and page through large branches so portraits stay legible.

Represent each relationship separately, including multiple partners, half-siblings, adoption, stepfamilies, deceased relatives and unknown or disputed branches. Partnership alone does not establish parentage. Record changes over time and moves between places. Keep aliases, Chinese characters, birth names and nicknames searchable. A listener may prefer 爺爺 or 外公 depending on their connection. Show the path, accept the family’s own term and leave ambiguous cases open.

### Correct a face

Keep a marker on a particular photo, its assigned person and the person’s preferred portrait independent. A keeper can change the portrait without changing any tags. Moving one appearance must leave the rest of the group alone. Rejection rules out that pairing only. Uncertainty remains pending. Preview affected items, show what changed and support undo.

For optional comparison, show the same uncertain appearance between candidate groups or in an accessible list. Compare against confirmed examples from several ages. Use dates and co-appearances as evidence with known limitations. Include unknown people and close relatives in the evaluation. A resemblance score is never permission to name someone. Every saved identity requires a human choice.

## Ask, listen and explore

**One question at a time.** Look for an answer already in the album. If a genuine gap remains, explain who might know and cite first-hand evidence. A family connection or a shared city alone is insufficient. A keeper can ask in person, send a reviewed question to a willing recipient, or leave it alone. A guest sees the approved context and audience, can play back a reply and submit once without joining. Declining or ignoring the request must be easy. Never reopen a dismissed question just because a model rephrases it.

**A tour with detours.** Keep the current speaker and subject readable as speakers change. Offer a small, hideable tree showing only the relevant people. Let a listener follow a cousin, listen to an earlier account and resume at the precise point they left. Preserve a simple audio-only path, readable controls, keyboard access and large text.

**Memory mosaics.** A mosaic is an editable collection of references to photos, sound, text and video around a person, place, event or theme. For “Before the move”, suggest a family meal, a letter and two different accounts of leaving. Explain why each belongs. Let a keeper compose one manually, reorder it and play or export the tour. Keep the original accounts separate. Recheck source access whenever the collection is opened or exported.

**Questions in everyday language.** For “What was the shop like before the move?”, offer the original evidence with a playable time or image link. Distinguish a quotation from a summary. Surface competing accounts and say when there is no answer. Never invent a quote or simulate testimony. Opt-in anniversaries, greetings and requests for advice can bring people back. Avoid pressure to respond or a public activity feed.

## Access and continuity

| Situation | Rule |
| --- | --- |
| Sharing | A shared contribution is immediately visible to all members of that album. Create a separate album for a smaller group. A guest question exposes only its approved context. |
| Family editing | Contributors can correct shared facts throughout the album without approval. Add a different account alongside someone else’s words. Keep face identity decisions with authorized keepers. |
| Member identity | For the hosted beta, plan email codes for owners, organizers and contributors. Retain invitation access for viewers and one-question guests. Preserve existing access during migration. A keeper proposes a tree link and the member confirms “That’s me”. No relationship grants permissions. |
| Farewell | Invite each person separately. Coworkers can edit or delete their contributions. Organizers can manage all contributions. Deleting a photo preserves replies. A seven-day invitation does not set an expiry for the album. |
| Leaving | An owner or organizer can take an offline copy. Warn that recipients can keep it after revocation. Document what is portable, what requires a full backup and how ownership can pass to a successor. |

Keep public storytelling fictional and easy to share. A listener can send a public introduction to the person likely to set up an album. Never include an invitation or current album URL. Hosted demo access, optional marketing consent and private membership remain separate. Publishing the source makes the software readable by anyone.

## Processing and deployment

- **Phone.** Prioritize recording, playback, individual corrections and guest answers. **Desktop browser.** Prioritize batch review, tree editing and optional face processing. Evaluate a native companion only if actual device tests establish a need.
- **Server.** Keep album scope, permissions, records, storage and exports in the existing Next.js and PostgreSQL application. Evaluate relationship queries and full-text search before adding more infrastructure. Add semantic retrieval only where it improves the evidence shown.
- **Optional analysis.** Start with explicit choices for voice, translation, images and face processing. Explain where processing occurs, cost, retention and removal. Keep face measurements on the keeper’s device. No silent cloud fallback. Review model rights and evaluation data separately. Keep manual paths available with analysis disabled.
- **Assistant tools.** Start from selected evidence in one album. Validate structured drafts, show the proposed changes and keep a human in control of saving and sharing. Recheck authorization and versions when applying. A model cannot choose permissions or send messages on its own.
- **Hosting.** Keep the application available to self-hosters. Charge for operating it, including updates, monitored backups, support, storage and optional processing. Test an independent recovery before promising service levels. Pricing, cancellation windows, regions and succession procedures remain open.

## How we judge progress

Measure whether someone can hear the right voice on a second device, correct one mistaken face without moving others, and open a farewell after leaving work. Compare time, mistakes, retries and help needed against the manual path. A lost reply, disclosure to the wrong audience or overwritten recording blocks release of the affected workflow. Keep real recordings and family details out of public reports.
