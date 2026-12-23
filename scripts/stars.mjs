// Draws the last twelve months on GitHub as a night sky: one star for every day with activity, bigger for more of it.
// A paper plane flies through the year and lights up the stars it passes. Below: the numbers and the main languages.
// The job in .github/workflows/stars.yml runs this every night and puts both pictures on the branch "output".
//
//   GITHUB_TOKEN=... node scripts/stars.mjs <folder>
//   node scripts/stars.mjs <folder> <answer.json>     with a saved answer from GitHub instead of a token

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const [folder = 'sky', saved] = process.argv.slice(2)
const login = process.env.GITHUB_REPOSITORY_OWNER || 'sandeepbollavaram'
const letters = JSON.parse(readFileSync(new URL('letters.json', import.meta.url), 'utf8'))

// sky: where the colours of the night begin and end, counted from the top of the picture. They continue the pictures above and below.
const pictures = [
  { file: 'stars.svg', width: 880, height: 430, map: 230, side: 44, edge: 36, star: [1.2, 5.6], month: 16, every: 1, plane: 1, number: 50, label: 17, language: [22, 46], rows: [5], sky: [-208, 996] },
  { file: 'stars-phone.svg', width: 360, height: 366, map: 200, side: 18, edge: 15, star: [0.9, 3.6], month: 12, every: 2, plane: 0.72, number: 27, label: 11.5, language: [18, 38], rows: [2, 3], sky: [-136, 672] },
]
const night = [['#2b4d70', 0], ['#17304d', 0.36], ['#0a1424', 1]]
const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const seconds = 18   // one flight through the year
const markup = ['HTML', 'CSS', 'SCSS', 'Jupyter Notebook']   // left out of the languages

async function ask() {
  const query = `query ($login: String!) { user(login: $login) {
    contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) { nodes { languages(first: 12, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } } } }
  } }`
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { login } }),
  })
  const answer = await response.json()
  if (!answer.data?.user) throw new Error(`GitHub did not answer: ${response.status} ${JSON.stringify(answer.errors ?? answer.message)}`)
  return answer
}

const round = (n) => Math.round(n * 10) / 10
/** the same number between 0 and 1 for the same day, so a star keeps its height in the sky */
const chance = (text) => {
  let n = 2166136261
  for (const letter of text) n = Math.imul(n ^ letter.charCodeAt(0), 16777619)
  n = Math.imul(n ^ (n >>> 15), 2246822507)
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296
}

// ---------- text as outlines: Dela Gothic One for the big words, Onest for the small ones ----------
const tight = { dela: -4, onest: -1 }
const wide = (text, font, size) => ([...text].reduce((sum, letter) => sum + (letters[font][letter]?.[0] ?? 0) + tight[font], 0) * size) / 100
function write(text, font, size, x, y, color, middle) {
  let at = 0
  const shapes = [...text].map((letter) => {
    const [width, shape] = letters[font][letter] ?? [0, '']
    const place = at
    at += width + tight[font]
    return shape && `<path transform="translate(${round(place)})" d="${shape}"/>`
  })
  return `<g fill="${color}" transform="translate(${round(middle ? x - wide(text, font, size) / 2 : x)} ${round(y)}) scale(${size / 100})">${shapes.join('')}</g>`
}

function draw({ days, total, streak, languages }, p) {
  const { width, height, map, side, edge, star: [small, big], sky } = p
  const most = Math.max(...days.map((day) => day.count)), step = (width - side * 2) / (days.length - 1)
  const stars = days
    .map((day, i) => ({ ...day, x: side + step * i, r: small + (big - small) * Math.sqrt(day.count / most) }))
    .filter((day) => day.count > 0)
    .sort((a, b) => b.r - a.r)

  // the biggest stars choose their place first, and no two touch
  const foot = p.month * 2.7, placed = []
  for (const day of stars) {
    let y = 0
    for (let attempt = 0; attempt < 60; attempt++) {
      y = big + 4 + chance(`${day.date} ${attempt}`) * (map - foot - big * 2 - 8)
      if (placed.every((other) => Math.hypot(other.x - day.x, other.y - y) > other.r + day.r + 3)) break
    }
    placed.push({ ...day, y })
  }

  // the plane needs 80 % of the time to cross the picture; each star lights up when it passes
  const from = -60, to = width + 60, passes = (x) => (seconds * 0.8 * (x - from)) / (to - from)
  const circles = placed.map(({ x, y, r, count }, i) =>
    `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}"${i < 3 ? ' fill="#f5c518"' : ''} opacity="${round(0.75 + 0.25 * Math.sqrt(count / most))}" style="animation-delay:${round(passes(x))}s"/>`)

  // each month is named below the middle of its days
  const months = names.map((name, month) => {
    const own = days.flatMap((day, i) => (Number(day.date.slice(5, 7)) === month + 1 ? [i] : []))
    // the oldest month can also be the newest: keep the longer part
    const cut = own.findIndex((day, i) => i && day - own[i - 1] > 1), parts = cut < 0 ? [own] : [own.slice(0, cut), own.slice(cut)]
    const part = parts.sort((a, b) => b.length - a.length)[0]
    return part.length < 12 || month % p.every ? '' : write(name, 'onest', p.month, side + (step * (part[0] + part.at(-1))) / 2, map - p.month * 0.9, '#b9c9da', true)
  })

  const numbers = [[total.toLocaleString('en-US'), 'contributions in a year'], [String(streak), 'days in a row'], [String(stars.length), 'active days']]
  const line = map + p.number * 1.45, columns = [0, 0.42, 0.76].map((part) => edge + (width - edge * 2) * part)
  const facts = numbers.flatMap(([number, label], i) => [write(number, 'dela', p.number, columns[i], line, '#fff'), write(label, 'onest', p.label, columns[i] + 1, line + p.label * 1.6, '#b9c9da')])

  // the languages: the more code, the bigger the word. On a phone they take two lines.
  const sizes = languages.map((l) => p.language[0] + (p.language[1] - p.language[0]) * Math.sqrt(l.size / languages[0].size)), gap = p.language[0] * 0.7
  let used = 0
  const rows = p.rows.map((amount) => languages.map((l, i) => ({ ...l, i })).slice(used, (used += amount)))
  const longest = Math.max(...rows.map((row) => row.reduce((sum, l) => sum + wide(l.name, 'dela', sizes[l.i]) + gap, -gap))), fit = Math.min(1, (width - edge * 2) / longest)
  const words = rows.flatMap((row, r) => {
    let x = edge
    return row.map((l) => {
      const word = write(l.name, 'dela', sizes[l.i] * fit, x, height - p.label * 1.8 - (rows.length - 1 - r) * p.language[1] * 1.05, l.i ? '#dcedf9' : '#f5c518')
      x += (wide(l.name, 'dela', sizes[l.i]) + gap) * fit
      return word
    })
  })

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<style>
circle{transform-box:fill-box;transform-origin:center}
@media (prefers-reduced-motion:no-preference){
circle{animation:light ${seconds}s linear infinite}
.fly{animation:fly ${seconds}s linear infinite}
.sway{animation:sway 4.5s ease-in-out infinite alternate}
}
@keyframes light{0%{transform:scale(1)}.8%{transform:scale(2.1);fill:#f5c518}6%,100%{transform:scale(1)}}
@keyframes fly{0%{transform:translateX(${from}px)}80%,100%{transform:translateX(${to}px)}}
@keyframes sway{0%{transform:translateY(${round(map * 0.18)}px) rotate(7deg)}100%{transform:translateY(${round(map * 0.55)}px) rotate(-9deg)}}
</style>
<linearGradient id="n" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${sky[0]}" y2="${sky[1]}">${night.map(([color, at]) => `<stop offset="${at}" stop-color="${color}"/>`).join('')}</linearGradient>
<rect width="${width}" height="${height}" fill="url(#n)"/>
<g fill="#f4f8fc">
${circles.join('\n')}
</g>
${months.filter(Boolean).join('\n')}
<g class="fly" transform="translate(${width - side} 0)"><g class="sway" transform="translate(0 ${round(map * 0.3)})"><g transform="scale(${p.plane})"><path fill="#fff" d="M24 0-22-15-13-1Z"/><path fill="#c3d2e0" d="M24 0-13-1-15 6Z"/><path fill="#e8f0f7" d="M24 0-9 4-6 14Z"/><path fill="#94a9bd" d="M-15 6-9 4-12 13Z"/></g></g></g>
${facts.join('\n')}
${words.join('\n')}
</svg>
`
}

const { user } = (saved ? JSON.parse(readFileSync(saved, 'utf8')) : await ask()).data
const calendar = user.contributionsCollection.contributionCalendar
const days = calendar.weeks.flatMap((week) => week.contributionDays).map((day) => ({ date: day.date, count: day.contributionCount })).sort((a, b) => a.date.localeCompare(b.date))
if (!days.some((day) => day.count)) throw new Error('No activity in the answer, so there is nothing to draw')

let run = 0
const streak = Math.max(...days.map((day) => (run = day.count ? run + 1 : 0)))
const code = {}
for (const repository of user.repositories.nodes) for (const { size, node } of repository.languages.edges) if (!markup.includes(node.name)) code[node.name] = (code[node.name] ?? 0) + size
const languages = Object.entries(code).map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size).slice(0, 5)

mkdirSync(folder, { recursive: true })
for (const picture of pictures) writeFileSync(`${folder}/${picture.file}`, draw({ days, total: calendar.totalContributions, streak, languages }, picture))
console.log(`${days.filter((day) => day.count).length} stars, ${calendar.totalContributions} contributions, longest streak ${streak}, ${languages.map((l) => l.name).join(', ')}`)
