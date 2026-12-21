// Run only as part of init --example. These inputs come from the source distribution.
import { readFile } from 'node:fs/promises'
import { db } from '../lib/db'
import { action } from '../lib/actions'
import { getAlbum } from '../lib/read'
import { meiNote } from '../lib/voice-notes'
import { mutate } from '../lib/mutate'
import { pages, people, sounds } from '../lib/ah-ling'
import type { Actor } from '../lib/access'
async function sample() {
  if (
    !process.env.LIFESTORY_SOCKET ||
    !process.env.LIFESTORY_MEDIA_DIR ||
    process.env.LIFESTORY_DATABASE_URL
  )
    throw Error('Use init --example on a new local installation.')
  await db().begin(async (sql) => {
    const open = async (scope: string) => {
      await sql`select set_config('lifestory.scope',${scope},true)`
      const [actor] = await sql<
        Actor[]
      >`select u.*,a.kind from lifestory.actor() u join lifestory.albums a on a.id=u.space`
      if (actor?.authority !== 'owner') throw Error('Expected a new album.')
      return actor
    }
    let actor = await open('owner')
    const change = async (value: unknown, file?: string) => {
      const type = file?.endsWith('.webp')
        ? 'image/webp'
        : file?.endsWith('.mp4')
          ? 'video/mp4'
          : 'audio/mpeg'
      const input = file
        ? new File(
            [new Uint8Array(await readFile('public/ah-ling/' + file))],
            file,
            { type },
          )
        : null
      return (await mutate({ sql, actor }, action.parse(value), input)).id!
    }
    if ((await sql`select 1 from lifestory.photos limit 1`).length)
      throw Error('Album already in use.')
    await change({
      type: 'describe',
      title: 'The Lau family · Example',
      dedication:
        'Fictional album with illustrated scenes and computer-generated Cantonese voices.',
    })
    let portrait: string | undefined
    for (const page of pages.filter((p) =>
      ['parents', 'shop', 'toronto', 'reunion', 'window'].includes(p.id),
    )) {
      const id = await change(
        {
          type: 'add',
          details: {
            title: page.title,
            taken: String(page.year),
            place: page.area,
            caption: page.story,
            format: 'scan',
            digitized: '2025',
          },
        },
        page.id + '.webp',
      )
      for (const [name, x, y, zoom] of page.tags) {
        const marker = await change({
          type: 'tag',
          photo: id,
          marker: null,
          name: people[name].name,
          point: { x, y },
          zoom,
        })
        if (page.id === 'shop' && name === 'ling') portrait = marker
      }
      if (page.id === 'shop')
        await change(
          {
            type: 'story',
            photo: id,
            marker: null,
            question: null,
            narrator: 'Ah Ling',
            body: sounds.ling.en,
          },
          'ling.mp3',
        )
    }
    const ids = new Map(
      (
        await sql<
          { id: string; name: string }[]
        >`select id,name from lifestory.people`
      ).map((p) => [p.name, p.id]),
    )
    for (const [parent, child] of [
      ['Mei', 'Ah Ling'],
      ['Mr Lau', 'Ah Ling'],
      ['Ah Ling', 'Yan'],
      ['Yan', 'Sam'],
    ]) {
      await change({
        type: 'connect',
        person: ids.get(parent),
        relative: { id: ids.get(child) },
        role: 'child',
      })
    }
    await change({
      type: 'connect',
      person: ids.get('Mei'),
      relative: { id: ids.get('Mr Lau') },
      role: 'partner',
    })
    // The app only treats explicit, confirmed links as tree credits.
    for (const [narrator, subject, body, file] of [
      ['Mr Lau', 'Ah Ling', sounds.lau.en, 'lau.mp3'],
      ['Mei', 'Mr Lau', meiNote.en, 'mei.mp3'],
    ]) {
      const story = await change(
        { type: 'voice', narrator, subject, body },
        file,
      )
      const saved = (await getAlbum({ sql, actor })).stories.find(
        (s) => s.id === story,
      )
      await change({
        type: 'credits',
        story,
        photo: null,
        version: saved?.voice?.version,
        cues: [
          {
            at_ms: 0,
            speaker: '',
            speaker_id: ids.get(narrator),
            subject: '',
            subject_id: ids.get(subject),
          },
        ],
      })
    }
    await change({
      type: 'face',
      version: (await getAlbum({ sql, actor })).faceReview?.version,
      decision: { kind: 'portrait', marker: portrait },
    })
    await change(
      {
        type: 'clip',
        title: 'The watch shop',
        taken: '1984',
        place: 'Hong Kong',
        people: [ids.get('Ah Ling'), ids.get('Mr Lau')],
      },
      'watchmaker.mp4',
    )
    const work = await change({
      type: 'newAlbum',
      kind: 'workplace',
      title: 'Thank you, Robin',
      dedication: 'A fictional farewell. What did Robin teach you?',
    })
    actor = await open('owner:' + work)
    await change({
      type: 'message',
      narrator: 'Alex',
      body: 'On my first day you saved a seat next to you at lunch. I do that for every new starter now.',
    })
    await change({
      type: 'message',
      narrator: 'Jo',
      body: 'I still write “who needs to know?” at the bottom of my notes. Thank you, Robin.',
    })
  })
  console.log(
    'Created separate family and farewell examples. Start a new instance without --example for real memories.',
  )
}
sample()
  .catch((e) => {
    console.error('Could not populate the example:', e.message)
    process.exitCode = 1
  })
  .finally(() => db().end())
