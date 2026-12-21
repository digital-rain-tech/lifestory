// A wholly fictional album, with no references to the private album or its API.
import {
  connectRelatives,
  type FamilyKind,
  type Kin,
  type Relationship,
} from './kinship'

type Bio = {
  name: string
  zh: string
  kin: string
  term: string
  born: number
  died?: number
  note: string
}
export const people = {
  ling: {
    name: 'Ah Ling',
    zh: '劉美玲',
    kin: 'Our storyteller',
    term: '阿玲',
    born: 1963,
    note: 'I grew up over Dad’s watch shop in Yau Ma Tei. I live in Toronto now. My kitchen clock is still seven minutes fast.',
  },
  dad: {
    name: 'Mr Lau',
    zh: '劉健',
    kin: 'Father',
    term: '爸爸',
    born: 1932,
    note: 'Dad fixed watches and told dreadful jokes. When I left Hong Kong he sent me the sound of the shop on a cassette.',
  },
  mum: {
    name: 'Mei',
    zh: '方美珍',
    kin: 'Mother',
    term: '媽媽',
    born: 1936,
    note: 'Mum grew up in a Chiu Chow merchant family. She could go from Cantonese to Teochew halfway through telling me off.',
  },
  wai: {
    name: 'Ah Wai',
    zh: '劉志偉',
    kin: 'Younger brother',
    term: '細佬',
    born: 1966,
    note: 'My brother lived above a bakery in New York. He came home to Hong Kong with two suitcases and a recipe for the sponge cakes.',
  },
  yan: {
    name: 'Yan',
    zh: '陳欣',
    kin: 'Daughter',
    term: '女兒',
    born: 1990,
    note: 'My daughter grew up in Toronto. She borrowed my first cassette player for show and tell. I got it back thirty years later.',
  },
  sam: {
    name: 'Sam',
    zh: '林心言',
    kin: 'Grandson',
    term: '外孫',
    born: 2022,
    note: 'Yan’s little boy. He knows how to say “again” in both languages and how to press rewind.',
  },
  yeh: {
    name: 'Yeh Yeh',
    zh: '劉永康',
    kin: 'Dad’s father',
    term: '爺爺',
    born: 1902,
    note: 'Grandpa had three wives, five sons and two daughters. In the restaurant, the waiters put the teapot beside him. He was the only one who could make everyone stop talking.',
  },
  ching: {
    name: 'Ah Ching',
    zh: '許清',
    kin: 'Dad’s mother',
    term: '嫲嫲',
    born: 1909,
    note: 'The first of Grandpa’s three wives. Dad said he learned to handle the tiny screws in a watch by threading her needles.',
  },
  sum: {
    name: 'Ah Sum',
    zh: '鄧心',
    kin: 'Grandpa’s second wife',
    term: '二嫲',
    born: 1915,
    note: 'She kept score in pencil on the backs of envelopes. Half of the addresses we still have come from her mahjong book.',
  },
  lin: {
    name: 'Ah Lin',
    zh: '梁蓮',
    kin: 'Grandpa’s third wife',
    term: '三嫲',
    born: 1920,
    note: 'On Sunday calls to Vancouver she asked us to pass the phone around. She always knew who had tried to skip a turn.',
  },
  yu: {
    name: 'Ah Yu',
    zh: '何玉',
    kin: 'Aunt Suen’s mother',
    term: '玉姨',
    born: 1917,
    note: 'Aunt Suen’s mother and Grandpa never married. I know her handwriting from the dates on the backs of Suen’s prints. We’re still looking for her photograph.',
  },
  lan: {
    name: 'Aunt Lan',
    zh: '劉蘭',
    kin: 'Dad’s older sister',
    term: '姑媽',
    born: 1930,
    note: 'Aunt Lan ordered enough for both tables. She always made sure we took something home for whoever was minding the shop.',
  },
  suen: {
    name: 'Aunt Suen',
    zh: '劉雪娟',
    kin: 'Dad’s younger sister',
    term: '姑姐',
    born: 1943,
    note: 'Dad’s half sister kept the family address book in Calgary. Her Christmas cards are how we found our cousins in New York.',
  },
  hung: {
    name: 'Hung',
    zh: '劉志雄',
    kin: 'Dad’s younger brother',
    term: '二叔',
    born: 1935,
    note: 'Uncle Hung stayed in Hong Kong. Whenever a relative flew in he went to meet them with a red plastic bag of oranges.',
  },
  ping: {
    name: 'Ping',
    zh: '劉志平',
    kin: 'Dad’s younger brother',
    term: '三叔',
    born: 1938,
    note: 'He moved to Vancouver. We could tell when it was Uncle Ping calling because he started every conversation with the price of fish.',
  },
  sing: {
    name: 'Sing',
    zh: '劉志成',
    kin: 'Dad’s younger brother',
    term: '四叔',
    born: 1941,
    note: 'Uncle Sing worked in a New York bakery and went home to Kowloon in the nineties. Every Sunday he still makes one tray of egg tarts.',
  },
  tak: {
    name: 'Tak',
    zh: '劉志德',
    kin: 'Dad’s youngest brother',
    term: '五叔',
    born: 1946,
    note: 'Uncle Tak went to Toronto before any of us. He drew Mum a map from the airport to his front door.',
  },
  po: {
    name: 'Por Por',
    zh: '林素娥',
    kin: 'Mum’s mother',
    term: '婆婆',
    born: 1908,
    note: 'Mum’s mother grew up in Chiu Chow. We spoke different languages and understood each other best when our hands were busy.',
  },
  kiu: {
    name: 'Aunt Kiu',
    zh: '方美翹',
    kin: 'Mum’s older sister',
    term: '大姨',
    born: 1933,
    note: 'She kept the family tea set when they sold the house. She took it to California wrapped in three school uniforms.',
  },
  lai: {
    name: 'Aunt Lai',
    zh: '方美麗',
    kin: 'Mum’s younger sister',
    term: '細姨',
    born: 1939,
    note: 'For years I had only her English name and an old address. In California she wrote the Chinese names on my copies of the photographs.',
  },
  man: {
    name: 'Uncle Man',
    zh: '方文傑',
    kin: 'Mum’s brother',
    term: '舅父',
    born: 1931,
    died: 1980,
    note: 'Mum’s only brother died before I left Hong Kong. The three sisters each kept a copy of the photograph with the teapot.',
  },
} satisfies Record<string, Bio>
export type PersonID = keyof typeof people
export const ids = Object.keys(people) as PersonID[]
export const kin = new Map<string, Kin>(
  ids.map((id) => [
    id,
    { person: { id, name: people[id].name }, relatives: [] },
  ]),
)
const links: Relationship[] = []
function link(kind: FamilyKind, from: PersonID, ...others: PersonID[]) {
  for (const to of others)
    links.push({ id: from + '-' + to, kind, from_id: from, to_id: to })
}
link('partner', 'yeh', 'ching', 'sum', 'lin')
link('parent', 'yeh', 'dad', 'hung', 'ping', 'sing', 'tak', 'lan', 'suen')
link('parent', 'ching', 'dad', 'lan', 'hung')
link('parent', 'sum', 'ping', 'sing')
link('parent', 'lin', 'tak')
link('parent', 'yu', 'suen')
link('parent', 'po', 'kiu', 'mum', 'lai', 'man')
link('partner', 'dad', 'mum')
link('parent', 'dad', 'ling', 'wai')
link('parent', 'mum', 'ling', 'wai')
link('parent', 'ling', 'yan')
link('parent', 'yan', 'sam')
// A visible sibling shortcut also works when only one shared parent is known.
function siblings(...group: PersonID[]) {
  group.forEach((p, i) => link('sibling', p, ...group.slice(i + 1)))
}
siblings('ling', 'wai')
siblings('kiu', 'mum', 'lai', 'man')
siblings('dad', 'hung', 'ping', 'sing', 'tak', 'lan', 'suen')
connectRelatives(kin, links)

export const places = {
  hk: ['Hong Kong', '香港'],
  toronto: ['Toronto', '多倫多'],
  ny: ['New York', '紐約'],
  ca: ['California', '加州'],
} as const
export type Place = keyof typeof places
export type Tag = [id: PersonID, x: number, y: number, zoom: number]
export type Page = {
  id: string
  year: number
  month?: string
  place: Place
  area: string
  title: string
  story: string
  alt: string
  tags: Tag[]
  source: string
  sound?: keyof typeof sounds
  film?: boolean
}
export const sounds = {
  lau: {
    label: 'Dad’s cassette',
    zh: '阿玲，早晨呀。係老豆呀。你問舖頭個鐘仲係咪行快咗七分鐘？係呀。我冇較返正呀。等你返嚟較啦。',
    en: 'Morning, Ah Ling. It’s Dad. You asked if the shop clock still runs seven minutes fast. It does. I haven’t fixed it. I’ll let you do it when you come home.',
  },
  ling: {
    label: 'Ah Ling’s reply',
    zh: '咁你打嚟嗰陣，我哋咪可以一齊錯囉。',
    en: 'Now when you call, we can both be wrong.',
  },
  clock: {
    label: 'The shop clocks',
    en: 'Clocks ticking over the counter.',
    zh: '店裏的鐘聲',
  },
  rain: {
    label: 'Rain on the awning',
    en: 'Rain drumming on the shop awning.',
    zh: '雨打簷篷',
  },
  till: {
    label: 'The cash drawer',
    en: 'The click and bell of Dad’s till.',
    zh: '收銀機的聲音',
  },
} as const
export const pages: Page[] = [
  {
    id: 'sisters',
    year: 1951,
    place: 'hk',
    area: 'Kowloon',
    title: 'Three grandmothers',
    story:
      'Yan, you asked which one’s my grandma. On the left. No, the left of the photo. Actually, I called all three of them Grandma.',
    alt: 'Three grandmothers behind four teacups in a black-and-white portrait.',
    tags: [
      ['ching', 0.26, 0.385, 3.55],
      ['sum', 0.53, 0.335, 3.6],
      ['lin', 0.75, 0.32, 3.55],
    ],
    source: 'Scanned print · 2016',
  },
  {
    id: 'tea',
    year: 1956,
    place: 'hk',
    area: 'Kowloon Tong',
    title: 'The fourth cup',
    story:
      'My mum’s the one in green. Beautiful, isn’t she? Those are her sisters. On the left, that’s my uncle. After he died, they still put out four cups for tea.',
    alt: 'Uncle Man, Aunt Kiu, Mei in green and Aunt Lai with four cups of tea.',
    tags: [
      ['man', 0.197, 0.395, 3.6],
      ['kiu', 0.382, 0.387, 3.8],
      ['mum', 0.566, 0.36, 3.65],
      ['lai', 0.785, 0.383, 3.65],
    ],
    source: 'Hand-tinted print · scanned 2003',
  },
  {
    id: 'parents',
    year: 1963,
    place: 'hk',
    area: 'Nathan Road',
    title: 'One more, please',
    story:
      'That baby’s me. Know what your grandpa asked the photographer? “Can you make me look a bit better?” He said, “Just step aside. I’ll take one of your wife and the baby.”',
    alt: 'A black-and-white portrait of baby Ah Ling between Mr Lau and Mei.',
    tags: [
      ['dad', 0.318, 0.33, 2.85],
      ['ling', 0.51, 0.482, 3.6],
      ['mum', 0.71, 0.376, 2.72],
    ],
    source: 'Photo of a print · copied 2025',
  },
  {
    id: 'roof',
    year: 1970,
    place: 'hk',
    area: 'Yau Ma Tei',
    title: 'My first Teochew',
    story:
      'Up on the roof. My grandma only spoke Teochew. I had to ask her in Teochew before she’d peel a tangerine for me. Now… all I remember is how to ask for another one.',
    alt: 'Seven-year-old Ah Ling in red, next to her grandmother in blue.',
    tags: [
      ['ling', 0.37, 0.428, 2.9],
      ['po', 0.617, 0.342, 2.6],
    ],
    source: 'Scanned print · 2016',
  },
  {
    id: 'banquet',
    year: 1971,
    place: 'hk',
    area: 'Mong Kok',
    title: 'All seven at once',
    story:
      'Hang on, let me count. Five boys, two girls… yes, everyone’s here. That’s my grandpa in the middle. Yours is holding up the cup. You should’ve heard them!',
    alt: 'Yeh Yeh in the front row, surrounded by his five sons and two daughters.',
    tags: [
      ['dad', 0.303, 0.498, 5.1],
      ['yeh', 0.501, 0.529, 5.05],
      ['lan', 0.797, 0.533, 5.2],
      ['hung', 0.413, 0.384, 5.8],
      ['ping', 0.477, 0.26, 6.2],
      ['suen', 0.555, 0.358, 7.8],
      ['sing', 0.65, 0.415, 5.4],
      ['tak', 0.814, 0.347, 6.1],
    ],
    source: 'Photo of a print · copied 2025',
  },
  {
    id: 'teens',
    year: 1979,
    place: 'hk',
    area: 'Victoria Harbour',
    title: 'One radio, two fares',
    story:
      'That’s your uncle as a boy. How many ferry rides did we take that day? Three? I was waiting for my request on the radio. He said, “Sis, I can’t afford another crossing.”',
    alt: 'Ah Ling and her younger brother Wai side by side with a cassette on the table.',
    tags: [
      ['ling', 0.396, 0.389, 2.74],
      ['wai', 0.611, 0.439, 3.35],
    ],
    source: 'Scanned print · 2016',
  },
  {
    id: 'shop',
    year: 1984,
    month: 'July',
    place: 'hk',
    area: 'Yau Ma Tei',
    title: 'Seven minutes fast',
    story:
      'Yan, look at this one. That’s me in red. Look how hard your grandpa’s laughing… See the clock up there? I’d set it seven minutes fast. I really thought he didn’t know.',
    alt: 'Ah Ling and her father at the watch shop counter. The middle clock is seven minutes fast.',
    tags: [
      ['ling', 0.297, 0.417, 3.65],
      ['dad', 0.782, 0.364, 3.48],
    ],
    sound: 'clock',
    film: true,
    source: 'Photo of a print · copied 2025',
  },
  {
    id: 'travel',
    year: 1984,
    month: 'September',
    place: 'hk',
    area: 'Kowloon',
    title: 'Both sides',
    story:
      'I was flying to Toronto that day. Your grandpa gave me a cassette. I thought it was music. English lessons on both sides! I told Kit, “When you tape the songs, leave the mic on. I want to hear the shop.”',
    alt: 'Ah Ling alone in a red blouse, with a cassette between two teacups.',
    tags: [['ling', 0.275, 0.476, 4.25]],
    sound: 'rain',
    source: 'Scanned print · 2009',
  },
  {
    id: 'tape',
    year: 1984,
    month: 'December',
    place: 'hk',
    area: 'Yau Ma Tei',
    title: 'Every Sunday',
    story:
      'Remember the clock? Turns out it lost a minute every week. Every Sunday your grandpa would put that minute back. Listen… that’s his voice on the tape.',
    alt: 'Mr Lau in glasses behind a cassette, with five clocks above him.',
    tags: [['dad', 0.412, 0.482, 2.9]],
    sound: 'lau',
    film: true,
    source: 'Scanned print · 2016',
  },
  {
    id: 'toronto',
    year: 1985,
    month: 'January',
    place: 'toronto',
    area: 'Scarborough',
    title: 'My reply',
    story:
      'Recognize this kitchen? Your grandma was boiling water. I climbed up on a chair and set our clock seven minutes fast. Then I wrote to your grandpa to tell him.',
    alt: 'Ah Ling and Mei at a table in Toronto, a cassette between two teacups.',
    tags: [
      ['ling', 0.375, 0.427, 2.92],
      ['mum', 0.634, 0.369, 2.67],
    ],
    sound: 'ling',
    source: 'Scanned print · 2016',
  },
  {
    id: 'ny',
    year: 1991,
    place: 'ny',
    area: 'Chinatown',
    title: 'The pink box',
    story:
      'New York. Wai and my fourth uncle. I asked Wai for his address and he sent me a photo. I had to call my aunt in Calgary to find out where he lived.',
    alt: 'Sing in glasses and a burgundy shirt, with Wai just behind him.',
    tags: [
      ['sing', 0.427, 0.48, 3.65],
      ['wai', 0.567, 0.324, 3.45],
    ],
    source: 'Photo of a print · copied 2021',
  },
  {
    id: 'reunion',
    year: 1996,
    place: 'hk',
    area: 'Mong Kok',
    title: 'My daughter meets Dad',
    story:
      'Yan, that’s you! First time you met Grandpa, you made him say, “Hello, Toronto?” Then you turned around and said, “Mum, it’s him!” You knew his voice.',
    alt: 'Six-year-old Yan with her mother Ah Ling and grandfather Mr Lau.',
    tags: [
      ['ling', 0.468, 0.253, 3.22],
      ['yan', 0.319, 0.537, 3.33],
      ['dad', 0.749, 0.336, 3.08],
    ],
    source: 'Scanned print · 2016',
  },
  {
    id: 'california',
    year: 2003,
    place: 'ca',
    area: 'Monterey Park',
    title: 'The names on the back',
    story:
      'I’d lost touch with my aunts for years. In California I took out that old tea photo. Turn it over. My younger aunt wrote those four names. That’s when I learned my uncle’s name.',
    alt: 'Aunt Kiu, Mei, Ah Ling and Aunt Lai behind four cups of tea in California.',
    tags: [
      ['kiu', 0.211, 0.434, 4.26],
      ['mum', 0.382, 0.473, 4.66],
      ['ling', 0.532, 0.386, 4.67],
      ['lai', 0.683, 0.489, 4.15],
    ],
    source: 'Digital camera · added 2025',
  },
  {
    id: 'return',
    year: 2016,
    place: 'hk',
    area: 'Yau Ma Tei',
    title: 'Back at the shop',
    story:
      'Your uncle moved back to Hong Kong from New York. Outside the old shop we got into an argument about where Dad hid the spare key. And then… the new owner came out and showed us.',
    alt: 'Ah Ling and Wai back at the shop beneath the row of clocks.',
    tags: [
      ['ling', 0.409, 0.481, 2.91],
      ['wai', 0.714, 0.307, 2.32],
    ],
    sound: 'till',
    source: 'Phone photo · added 2025',
  },
  {
    id: 'window',
    year: 2025,
    place: 'toronto',
    area: 'Scarborough',
    title: '“Again, Por Por.”',
    story:
      'Yesterday your little boy asked, “Por Por, who’s Ah Ling?” I pointed to the photo, then to myself. He said, “Play it again, Grandma. I want to hear him say your name.”',
    alt: 'Grey-haired Ah Ling and her grandson Sam beside a cassette, with Yan on the right.',
    tags: [
      ['ling', 0.394, 0.456, 2.63],
      ['sam', 0.596, 0.451, 3.22],
      ['yan', 0.79, 0.337, 3.96],
    ],
    sound: 'lau',
    source: 'Phone photo · added 2025',
  },
]
export const cover = pages.find((p) => p.id === 'shop')!
export const memories = (id: PersonID) =>
  pages.filter((p) => p.tags.some((tag) => tag[0] === id))
export function closestPortrait(id: PersonID, near: Page) {
  const pool = memories(id)
  return (
    pool.find((p) => p === near) ??
    pool.sort(
      (a, b) => Math.abs(a.year - near.year) - Math.abs(b.year - near.year),
    )[0]
  )
}
export function ageIn(id: PersonID, page: Page) {
  const y = page.year - people[id].born
  return y === 0 ? 'Baby' : 'Age ' + y
}
export const dateOf = (page: Page) =>
  [page.month, page.year].filter(Boolean).join(' ')
