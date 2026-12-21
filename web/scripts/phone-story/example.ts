import {
  clarify,
  questionFor,
  type Correspondent,
  type Reading,
  type Gap,
  type SourceNote,
} from '../../lib/clarification'
import { people, questions } from './notes.json'

const album = 'Lau family'

// These are existing, credited fictional notes. Neither the account links nor
// the setting on a note comes from the model. No real membership lookup.
export function example(
  topic: string,
  choices: Record<string, Reading['pairs']>,
  status: Gap['status'] = 'open',
  inPerson = false,
) {
  const item = questions.find((q) => q.id === topic)!
  const gap: Gap = {
    album,
    topic,
    setting: item.setting,
    story: 'two-rings',
    kind: 'family',
    version: 'practice-1',
    visibility: 'shared',
    useful: topic !== 'unknown',
    status: item.recordedAnswer ? 'answered' : status,
  }
  const notes: SourceNote[] = people.map((p) => ({
    ref: p.ref,
    album,
    person: p.ref,
    quote: p.quote,
    shared: true,
    allowed: true,
    setting: p.setting,
    basis: p.setting === 'Recording' ? 'source' : 'witness',
  }))
  const directory: Correspondent[] = people.map((p) =>
    inPerson
      ? { album, person: p.ref, reachable: 'in-person' }
      : {
          album,
          person: p.ref,
          reachable: 'member',
          optedInMember: 'demo-' + p.ref,
        },
  )
  const reading = { version: gap.version, pairs: choices[topic] }
  const suggested = clarify(gap, reading, notes, directory)
  const person = people.find((p) => p.ref === suggested?.person)
  const question =
    topic === 'home' ? 'What did Mei do after Wai hung up?' : item.gap
  const forMember = (member: string) =>
    questionFor(
      { album, member, accepting: true },
      [
        {
          gap,
          reading,
          notes,
          prompt:
            topic === 'home'
              ? 'What did your mum do after Wai hung up?'
              : question,
        },
      ],
      directory,
    )
  return { person, suggested, question, forMember, answer: item.recordedAnswer }
}
