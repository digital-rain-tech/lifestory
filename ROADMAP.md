# LifeStory roadmap

[Product specification](PRODUCT.md) · [All tracked work](https://github.com/digital-rain-tech/lifestory/issues?q=is%3Aissue%20label%3Aroadmap) · [Next field tests](https://github.com/digital-rain-tech/lifestory/issues?q=is%3Aissue%20is%3Aopen%20label%3Anext) · [Milestones](https://github.com/digital-rain-tech/lifestory/milestones)

The starting point is [v0.1.0](https://github.com/digital-rain-tech/lifestory/releases/tag/v0.1.0). The order below reflects user needs. Milestones have no promised delivery dates. GitHub tracks completion, with one issue per outcome and a checklist for its acceptance criteria. Related issues indicate useful context or sequencing. Independent work can proceed in parallel.

## Start here

**First exercise.** With two empty albums and three volunteers, record a fictional visit on one phone. Let the storyteller simply talk. Share one passage to the intended album. Tomorrow a listener on another phone should be able to find it by the speaker’s name without a picture, tree link or help. Confirm that the other album is still empty. Repeat after attaching and detaching a print.

**In parallel.** Run the farewell exercise with analysis disabled. Test what happens to a coworker’s message if the photo is removed. Check the offline copy on a computer without network access.

Issues marked **next** cover these exercises and their immediate dependencies. **Research** issues require evidence before choosing a model or provider. **Hosted** marks service work. Every issue below carries the **roadmap** label.

## 1. [Capture and recover](https://github.com/digital-rain-tech/lifestory/milestone/1)

Start with an ordinary visit. A storyteller should be able to keep talking while the keeper handles the phone. Run a farewell alongside this test to catch regressions.

- [#1 Test a one-hour visit on real iPhones and Android phones](https://github.com/digital-rain-tech/lifestory/issues/1) · next · research · [test sheet](web/guides/phone-visit-test.md)
- [#2 Recover a private recording after interruptions](https://github.com/digital-rain-tech/lifestory/issues/2) · next · recovery is on `main`, tested in Chromium only
- [#3 Resume media uploads without duplicate stories or lost replies](https://github.com/digital-rain-tech/lifestory/issues/3) · next
- [#4 Share several stories from one visit and find each by voice](https://github.com/digital-rain-tech/lifestory/issues/4) · next
- [#5 Preview a batch of scans and phone photos before import](https://github.com/digital-rain-tech/lifestory/issues/5)
- [#6 Evaluate Google, Apple and social archive imports](https://github.com/digital-rain-tech/lifestory/issues/6) · research
- [#7 Rehearse an invitation, contribution and offline farewell on phones](https://github.com/digital-rain-tech/lifestory/issues/7) · next

**Ready when** — A listener finds the right voice tomorrow. After an interruption the keeper can identify the last saved point, retry without duplicates and verify that no surrounding speech escaped. A coworker can contribute and a recipient can open the saved farewell offline.

## 2. [People and faces](https://github.com/digital-rain-tech/lifestory/milestone/2)

Start with a family that has several branches and multiple names for each person. Test detection separately from identification. A successful crop says nothing about whether the suggested name is right.

- [#8 Represent extended families and names in more than one language](https://github.com/digital-rain-tech/lifestory/issues/8)
- [#9 Show kinship from the listener’s point of view](https://github.com/digital-rain-tech/lifestory/issues/9)
- [#10 Give families control over optional processing and derived data](https://github.com/digital-rain-tech/lifestory/issues/10)
- [#11 Find faces locally and let the keeper mark missed faces](https://github.com/digital-rain-tech/lifestory/issues/11) · research
- [#12 Benchmark age-aware face suggestions across photographs](https://github.com/digital-rain-tech/lifestory/issues/12) · research
- [#13 Review overlapping face candidates and undo one decision](https://github.com/digital-rain-tech/lifestory/issues/13)

**Ready when** — A keeper can choose no match, move one face between candidates, keep the preferred portrait independent and undo a decision. Compare time and wrong assignments with manual review. Stop if errors or review time outweigh the benefit.

## 3. [Evidence and analysis](https://github.com/digital-rain-tech/lifestory/milestone/3)

Preserve claims and permissions before proposing changes. Use a rephotographed print, conflicting dates and a conversation in mixed Cantonese and English. Keep a useful path with every provider switched off.

- [#14 Track evidence, uncertainty and revisions for family claims](https://github.com/digital-rain-tech/lifestory/issues/14)
- [#15 Evaluate Cantonese transcription, speaker turns and English translation](https://github.com/digital-rain-tech/lifestory/issues/15) · research
- [#16 Draft metadata from scenes, inscriptions and source records](https://github.com/digital-rain-tech/lifestory/issues/16)
- [#17 Prepare a playable story automatically after a visit](https://github.com/digital-rain-tech/lifestory/issues/17)
- [#18 Suggest one useful question and who might remember](https://github.com/digital-rain-tech/lifestory/issues/18)
- [#19 Connect an assistant to album-scoped draft review through MCP](https://github.com/digital-rain-tech/lifestory/issues/19)

**Ready when** — A suggested passage plays without manual trimming. An uncertain date retains its sources and conflicting accounts. An irrelevant or already answered question stays silent. A corrected field survives a new analysis run.

## 4. [Stories and discovery](https://github.com/digital-rain-tech/lifestory/milestone/4)

Try “Before the move” with a child, a listener who prefers a hands-free tour and a relative who wants to explore. Start with a manually composed collection while analysis develops.

- [#20 Follow a speaker through the tree and resume at the exact moment](https://github.com/digital-rain-tech/lifestory/issues/20)
- [#21 Compose editable memory mosaics and guided tours](https://github.com/digital-rain-tech/lifestory/issues/21)
- [#22 Answer family questions with original voices and cited sources](https://github.com/digital-rain-tech/lifestory/issues/22) · research
- [#23 Offer opt-in rediscovery and exchanges across generations](https://github.com/digital-rain-tech/lifestory/issues/23)
- [#30 Help a listener hand off album setup to a family keeper](https://github.com/digital-rain-tech/lifestory/issues/30)

**Ready when** — All three can tell who is speaking and who is being discussed. After a detour they hear the next sentence. A family question leads to the right passage, competing accounts or an honest gap.

## 5. [Portability and hosted households](https://github.com/digital-rain-tech/lifestory/milestone/5)

Start recovery and account work in parallel with the first field tests. Self-hosters need a working exit path. A managed service also has to preserve access and data when an operator, mailbox or provider disappears.

- [#24 Support email codes and independent households without losing existing access](https://github.com/digital-rain-tech/lifestory/issues/24) · hosted
- [#25 Confirm who a member is without requiring a tree profile to contribute](https://github.com/digital-rain-tech/lifestory/issues/25)
- [#26 Reimport an offline album into a fresh installation](https://github.com/digital-rain-tech/lifestory/issues/26)
- [#27 Rehearse recovery after loss of a hosting provider](https://github.com/digital-rain-tech/lifestory/issues/27) · hosted
- [#28 Design album succession and account closure](https://github.com/digital-rain-tech/lifestory/issues/28)
- [#29 Define a sustainable hosted offer and test the full customer lifecycle](https://github.com/digital-rain-tech/lifestory/issues/29) · hosted

**Ready when** — Before inviting independent households, prove separation and membership continuity. Before charging, restore from independent storage, rehearse cancellation and export, and agree on support, retention and costs. Succession starts as a reviewed procedure.

## Decisions to revisit

| Question | Evidence to collect |
| --- | --- |
| Which workflow deserves the next release? | Compare time to the first voice reply, first recovered passage and first independent offline farewell. Ask where each participant needed help. |
| Does a browser suffice? | Test screen locks, interruptions, large batches, memory and battery on real devices. Consider a native companion only for a demonstrated gap. |
| Which analysis should run? | Compare local and explicitly selected hosted options on accuracy, privacy, time saved, device limits, cost and model terms. Keep private face comparison on the keeper’s device. |
| How much infrastructure is justified? | Measure PostgreSQL queries and retrieval quality first. Revisit vector indexing, a dedicated graph store, public API or separate worker only when a workflow needs it. |
| What should hosting cost? | Measure storage, bandwidth, processing, recovery and support for a continuing family and a one-time farewell. Leave prices and cancellation windows open. |

## Deliberately deferred

Keep the manual workflow and portable album useful without paid services. Defer native app distribution, push notifications, permanent public storage and automatic succession. Likes, engagement scores, public activity feeds, mandatory profiles and rating prompts have no planned release. Rediscovery should be optional and easy to silence.

## Keeping the plan current

Link a pull request to its issue. Record what was verified, which devices were tested and any limitations before closing it. Keep the release baseline in the spec accurate. Add new work here with its milestone and a concrete test. Use fictional examples in [public issues](https://github.com/digital-rain-tech/lifestory/issues) and keep real family evidence private.
