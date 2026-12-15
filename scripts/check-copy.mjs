// Reglas de copy: sin emojis en la UI (DS §0.6) y, desde P-18, sin promesas de resultado sensorial
// ("mejora", "garantiza", "asegura"; product §10.4). Uso: node scripts/check-copy.mjs [raíz]
import { walk, readLines } from './lib/walk.mjs'

const root = process.argv[2] ?? process.cwd()
const EMOJI = /\p{Extended_Pictographic}/u
// P-17: el motor v2 es copia exacta de docs/recipe-engine.P-17.ts (no se edita; lo verifica un test).
// Sus textos con ⭐/👁 no llegan crudos a la UI: la pantalla los traduce a íconos (PENDIENTE P-72).
const EXEMPT = new Set(['src/lib/recipe-engine.ts'])
const PROMISE = /\b(mejora|mejorar[áa]s?|garantiza|asegura)\b/i
// El texto de ejemplo del preview del DS copia el propósito del bloom del seed (PENDIENTE P-97: lo decide George)
const PROMISE_EXEMPT = new Set(['src/app/ds/DisplaySections.tsx'])
// P-19 bloque C (George, 15 dic): el anillo con báscula dice "Para", "Más lento", "En la meta".
// "Corta ya" y "Faltan <n> g" quedan prohibidos ("Faltan respuestas" de la evaluación no es de la báscula). bookoo.ts es copia exacta de la spec (pourLine) y no llega a la UI.
const SCALE_BANNED = /Corta ya|Faltan (\d|\$\{)/
const SCALE_EXEMPT = new Set(['src/lib/scale/bookoo.ts'])
const isComment = (line) => /^\s*(\/\/|\*|\/\*)/.test(line)

const hits = []
for (const rel of walk(root, ['.ts', '.tsx', '.css'])) {
  if (!rel.startsWith('src/') || EXEMPT.has(rel)) continue
  readLines(root, rel).forEach((line, i) => {
    if (EMOJI.test(line)) hits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 100)}`)
    else if (!PROMISE_EXEMPT.has(rel) && !isComment(line) && PROMISE.test(line)) hits.push(`${rel}:${i + 1} (promesa): ${line.trim().slice(0, 100)}`)
    else if (!SCALE_EXEMPT.has(rel) && !isComment(line) && SCALE_BANNED.test(line)) hits.push(`${rel}:${i + 1} (báscula: usa "Para"): ${line.trim().slice(0, 100)}`)
  })
}

if (hits.length) {
  console.error(`check:copy — emojis, promesas o textos prohibidos en src/:\n${hits.join('\n')}`)
  process.exit(1)
}
console.log('check:copy — sin emojis ni promesas en src/')
