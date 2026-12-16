# Bloom — reglas permanentes

## Qué es
Bloom es un copiloto de café de especialidad: una PWA para Android (Chrome), en español, para uso personal que escala.
Su pantalla principal es Brew Mode, que acompaña cada preparación segundo a segundo y funciona sin conexión.
Aprende de cada taza con reglas deterministas; el LLM (fase 6+) solo extrae y redacta.

**Fase actual: 5 · Backend + sincronización** (aprobada el 6 nov 2026, `docs/prompts/fase-5.md`; Supabase con cuenta opcional). Encima de la fase 5 ya se entregaron P-15a/b/c y P-16, y están en producción. **En curso: P-17 · Café primero y motor v2** (`docs/prompts/P-17.md`, spec `docs/P-17-cafe-primero-y-motor-v2.md`), por bloques A–D con revisión en el teléfono entre bloques: **bloque A (motor, datos, K-Ultra) en producción desde el 12 dic** (commit `5044305` + docs) y revisado por George en el teléfono (13 dic; el Setup del molino queda para después). **Bloque B (Hacer café v2) en producción desde el 13 dic**; George lo revisó en el teléfono el 13 dic y sus ajustes (P-85) se entregaron ese día; espera su revisión. **P-18 · Evaluar receta (Brew Review)** se entregó el 14 dic (`d401318`) y George la sintetizó el mismo día (D-49: una sola cata final, 3 pantallas); con eso entró la plantilla del Switch (P-68) y la migración SQL 5. Espera su revisión en el teléfono. **Bloque C (agua):** George aprobó el plan el 14 dic; en producción desde el 14 dic; espera su prueba en el teléfono. **P-19 · Bookoo Themis Mini:** bloques A y B el 15 dic (`4692348`, probados por George en el teléfono); **bloque C (Brew Mode con báscula) en producción desde el 15 dic**, espera un V60 real en el teléfono. La fase 2 pasó la prueba en el teléfono (George, 30 nov). Fase 1 cerrada. Siguen abiertas las pruebas en el teléfono de las fases 3, 4 y 5, de P-15b/c y de P-16. Cambiar de fase solo cuando George lo apruebe; la fase 6 (IA) no ha empezado.

> **Al abrir una sesión nueva:** lee "Estado del proyecto" y "Pendientes y decisiones de George" (al final de este archivo), luego `git log --oneline -10` y `git status`. Este archivo es la memoria entre sesiones: **actualiza esas dos secciones cada vez que cierres un entregable** (fecha, commit, tests).

## Precedencia y dónde está cada cosa
Si dos documentos chocan manda el de arriba:
1. `docs/bloom_decisions.md` v1.4 — decisiones D-01…D-39 y PENDIENTES (P-01…P-79).
2. `docs/bloom_tech_architecture.md` v2.1 — stack, fases, flujo con Figma (§0.1), esquema, offline, seguridad.
3. `docs/bloom-design-system.md` v1.2 — tokens, componentes, patrones, `tokens.css` (§9.2), `tailwind.css` (§9.3), mapa de Figma (§12).
   **+ Figma** (`b6fW2A40LxfXyqHOloXxnv`, sección `7:12`, componentes `6:2`) manda en lo visual: layout, jerarquía, composición y copy (D-14).
4. `docs/bloom_product.md` v0.5 — PRD: flujos, recetas seed (§9), motor de ajuste (§10), inventario (§13).
- `docs/SDD.md` — cómo se construye todo: versiones fijadas, modelo de datos, máquina del brew, módulos, IA, tests.
- `docs/prompts/fase-N.md` — prompt de arranque de cada fase. `docs/P-15-recetas-autor-sifon-servicio.md` (spec P-15) manda sobre product §6, §8, §9, §12, §15, §20, §21 y SDD §3.1/§3.5 donde choque; prompt en `docs/prompts/P-15.md`.
- `docs/P-17-cafe-primero-y-motor-v2.md` (spec P-17) con `docs/bloom-motor-de-recetas.md` (motor v2), `docs/recipe-engine.P-17.ts` (fuente de verdad del motor) y `docs/check.P-17.ts` (212 chequeos). Manda sobre P-14.1 y P-16 donde choque.
- `docs/P-18-brew-review-evaluacion-de-la-taza.md` (spec P-18) con `docs/brew-review.P-18.ts` (fuente de verdad, copiada en `src/lib/brew-review.ts`) y `docs/check.P-18.ts` (296 chequeos, portados a `tests/unit/brew-review.test.ts`). Prompt en `docs/prompts/P-18.md`. Manda sobre product §10.1 y P-17 §8.2. Sus pendientes P-42…P-49 se renumeraron P-87…P-94.
- `docs/k-ultra-manual.md` — cuidado, uso y ajustes del 1Zpresso K-Ultra (George, 12 dic), con fuentes.
- `docs/P-16-implementos-y-cafe.md` (spec P-16, implementos y café del autor) con su prompt en `docs/prompts/P-16.md`, el delta `docs/recipes.seed.v2.2.delta.json` y `docs/check.P-16.ts`.
- `docs/bloom_seed_champions.json` v1.3 — seed curado. **Solo lectura** (George aprobó la v1.3 en P-16 B-9).
- `docs/Update 3-11/` — carpeta local de George, **fuera del repo**: nunca se commitea. `moodboard/` tampoco es nuestro: no se commitea.

## Comandos
```
npm run dev          # http://localhost:3000  (/ds = preview del DS)
npm run test         # Vitest
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run check        # typecheck + lint + check:hex + check:accent + check:copy + test
npm run e2e          # Playwright, perfil Pixel
npm run e2e:drift    # deriva real del timer, 3 min
npm run lhci         # Lighthouse a11y sobre /ds
npm run test:cloud   # RLS + sync contra Supabase local (Docker: npx supabase start)
node scripts/build-seed-v2.2.ts   # regenera src/data/recipes.seed.json (v2 + delta P-16 + agua v3)
```
Versiones fijadas en `docs/SDD.md` §1.1 (`save-exact`). No actualizar ni cambiar paquetes sin avisar.
- `test:cloud` necesita Docker Desktop encendido. Si no corre, ábrelo con `%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe`, espera a que arranque y luego corre `npx supabase start` (puertos locales 553xx).
- `e2e` hace `npm run build && next start`: tarda varios minutos, córrelo en segundo plano.
- El seed de la app **no se edita a mano**: cambia el delta o la capa `seed-copy.ts` y corre el build. Si cambian las recetas, sube `SEED_VERSION` o `SEED_COPY_VERSION` (`SEED_LOAD_VERSION` en `src/lib/recipes.ts`; hoy `"3+textos5"`) para que el teléfono las recargue.

## Flujo con Figma (tech §0.1)
- Antes de construir o tocar una pantalla o componente: `get_design_context` + `get_screenshot` del nodo de DS §12.
- La salida del MCP es referencia: tradúcela a tokens y componentes propios. Nada de hex sueltos, px arbitrarios ni nombres de capa como clases.
- Valor de Figma sin token: usa el token más cercano, marca `// TODO(ds-pendiente): <qué falta>` y agrega la fila a PENDIENTES.
- Logo e ilustraciones: SVG en `src/assets/` (P-08). Si en Figma son raster, placeholder con `TODO(ds-pendiente)`; no los redibujes.
- Al cerrar una pantalla: captura 390×844 y compárala con su frame.

## Reglas del design system
- Jerarquía: **Tokens → Componentes → Patrones → Pantallas.** Lo que no está definido en un nivel se resuelve con el nivel anterior.
- **0 hex fuera de `src/styles/tokens.css`.** Ni colores literales, ni tamaños, radios, espacios o duraciones sueltos: todo sale de tokens.
- `tokens.css` es idéntico a DS §9.2; `tailwind.css` a DS §9.3 (`@theme inline`, sin referencia circular de fuentes).
- **No inventar componentes ni tokens.** Si falta uno, compón con los existentes; si es imposible, deja `TODO(ds-pendiente): <justificación>` y agrega la fila a PENDIENTES. No improvises estilo.
- Componentes propios; sin shadcn. Radix solo headless, solo para `BottomSheet`.
- **`crema` (`--accent`) solo en la lista cerrada de DS §2.1:** progreso del paso activo, dot actual, tiempo restante del paso, número del 3-2-1, `:focus-visible`, badge ⭐ de receta bloqueada, ícono `star` del nivel 5. Nunca en botones, fondos ni barras de métricas (P-03).
- **Todo número en mono tabular** (clase `.num`: Geist Mono + `tabular-nums`). Formato DS §7: `15 g`, `92 °C`, `1:16`, `2:40`.
- **Texto mínimo 11 px** (`label`). Nada más chico, aunque Figma lo tenga.
- **Copy en español, tuteo, sin emojis en la UI** (los emojis del PRD se traducen a íconos Lucide, DS §2.8). Siempre "g", nunca "gr"; "vierte", nunca "vertir".
- Un solo `Orb` sólido por vista; targets ≥ 48 px (Brew Mode ≥ 64 px); sin sombras en tema oscuro; Brew Mode siempre oscuro.

## Reglas de Brew Mode
- **Funciona siempre sin conexión.** Nunca depende de la red ni muestra "Sin conexión".
- **Timer por timestamps**, nunca acumulando `setInterval`: `elapsed = (pausedAt ?? now) − t0 − totalPausedMs`. Deriva < 100 ms en 3 min.
- **Screen Wake Lock** al entrar, liberar al salir, re-solicitar en `visibilitychange`.
- **Tocar la pantalla no pausa.** Solo el botón de pausa (64 px). "Listo" existe solo en pasos `prep`. El botón atrás de Android = ✕ con confirmación ("¿Salir del brew?").
- **El último paso lo terminas tú** con "Terminar brew" (D-17); nunca avanza solo. Luego `BrewSummarySheet` → "Evaluar receta" / "Más tarde". La `BrewSession` se guarda al terminar (fase 2).
- **Estado en IndexedDB (Dexie)**, no `sessionStorage`: cada cambio y cada 1 s. Al reabrir ofrece "Retomar brew en m:ss".
- Los pasos `prep` cuentan en "Paso N de M" y no tienen temporizador; el tiempo total arranca en el primer paso con tiempo, tras el 3-2-1 (D-10).
- Aviso visual completo siempre: la vibración puede estar apagada o no existir.

## Reglas de datos e IA
- **El seed de campeones no se toca**: no se edita, no se completa, no se "corrige" con datos generados. Fila nueva solo con fuente y aprobación de George.
- **El LLM no decide parámetros** (gramos, °C, clicks, tiempos, qué ajuste aplicar). Solo extrae de la foto, resume resultados con URL y redacta.
- **Nunca presentar un dato inferido (`~`) como hecho.** Todo dato lleva su estado: observado / verificado / inferido. El discurso no recibe campos inferidos.
- Campo desconocido = `null` (nunca "N/A" ni adivinar). Afirmación sin URL devuelta por la búsqueda = descartada en código.
- Salidas del LLM siempre con esquema Zod. Modelos: `claude-haiku-5-5`, reintento `claude-sonnet-5-5`. No `claude-sonnet-4`.
- Datos y auth (fase 5+): Supabase Auth + RLS, `supabase-js`/`@supabase/ssr` con el JWT del usuario. Nada de Prisma, Auth.js, `AUTH_SECRET` ni `DATABASE_URL` en cliente. `service_role` solo en jobs de servidor.
- Sin datos de terceros (D-04). Todo número de receta sale del seed o de los motores deterministas, nunca de un modelo.

## Definición de "listo" por fase (tech §0)
| Fase | Listo cuando… |
|---|---|
| 1 | DS §9.4: 0 hex fuera de `tokens.css`; todos los componentes DS §3 en `/ds` con todos sus estados; Lighthouse a11y ≥ 95 en `/ds` |
| 2 | 7 días de uso real en el Android de George; timer < 100 ms de deriva en 3 min; retomar tras cerrar la app; PWA instalable y funcional en modo avión |
| 3 | Tests unitarios de todas las tablas de mapeo de `recipe-engine` |
| 4 | Tests que reproducen V1 → V2 revertida → V3 ⭐ (product §10.3) |
| 5 | Brews offline sincronizan sin duplicarse; test de RLS: B no ve ni toca datos de A |
| 6 | Evals E-01 y E-02 corridos; 0 campos inventados en el set del eval |
| 7 | El discurso no contiene ningún dato `~` |

**Prueba final de cada fase:** Chrome Android. Primero Playwright con perfil Pixel (emulación); después el teléfono de George (wake lock, vibración, instalación PWA, modo avión). Una fase no está cerrada hasta pasar las dos.

## Cómo trabajar
1. **Plan antes de cada fase.** Lee `docs/SDD.md` y el prompt de la fase; muestra el plan y espera aprobación antes de escribir código.
2. **Una fase a la vez.** No adelantes código de fases futuras ni dependencias que aún no tocan (ver tabla "Fase" en SDD §1.1).
3. **Contradicción nueva** (entre documentos, o entre un documento y la realidad): no la resuelvas sola. Agrégala a `docs/bloom_decisions.md` § PENDIENTES como `P-xx` (qué choca, opciones, tu recomendación), pregunta a George y espera.
4. No inventes datos de campeones, precios, versiones ni textos de producto faltantes: déjalos `null` y avísalo.
5. Ante duda de API o versión de un paquete, lee su documentación vigente; no la asumas de memoria.
6. Antes de dar algo por hecho corre `npm run check`. Informa fallos con la salida, no los ocultes.
7. TypeScript `strict`. Lógica de negocio pura y testeada en `src/lib` o `features/*`; componentes sin lógica de negocio.
8. **Commit y push solo cuando George lo pide**, y cada push necesita su propio OK. Mensaje: `Bloom <entrega>: <qué> (George, <fecha>)`.

## Seguridad y flujo (no negociable)
- Nunca commitear `.env.local`, respaldos (`supabase/backups/`, ignorado por su propio `.gitignore`) ni tokens. Tampoco `docs/Update 3-11/` ni `moodboard/`: agrega archivos por nombre, nunca `git add -A`.
- El access token de Supabase nunca va a Vercel ni al chat. Si el código lo lee, no se imprime.
- `service_role` nunca aparece en el cliente.
- **Migraciones al Supabase real:** primero respaldo en `supabase/backups/` (gitignored) y OK explícito de George antes de aplicar. En local se prueban con `npm run test:cloud`.
- Login con Google OAuth va **al final** del proyecto; hoy la cuenta es opcional y la app funciona sin ella.

## Estado del proyecto (actualizado 15 dic 2026)
**En producción:** https://www.bloomcoffe.com. Vercel despliega solo desde `main` en GitHub `infogeorgeplua-code/bloom`. Supabase: proyecto `sedzxryrkljrzosadfid`, migraciones en `supabase/migrations/` (init, p15_recetas_v2, p15b_servicio, p17_motor_v2 y p18_brew_review aplicadas; la de P-18 el 14 dic, con respaldo `supabase/backups/2026-12-14-antes-de-p18-*` y OK de George). Hay proyectos duplicados en Vercel: George debe confirmar cuál tiene el dominio (probablemente `bloom-iz3x`) antes de borrar alguno.

**Último commit:** "Bloom P-19 bloque C: Brew Mode con báscula, tara automática, vertidos y retiro del gotero (George, 15 dic)" (`f01b9f3`), en `main` y en vivo (deploy de producción READY, revisado el 16 dic).

**Historial de entregas**
| Commit | Entrega |
|---|---|
| `6f1a7df`, `86d6c55` | Fase 4: evaluación y aprendizaje, motor P-14.1, un cambio por taza (P-26/27/28) |
| `c856173` | Fase 5: Supabase, sync idempotente, cuenta opcional |
| `500ba20` | P-15a: recetas v2, sifón, agua total, un tiempo por paso |
| `eddbc40` | P-15b/c y ajustes de George (30 nov) |
| `def9fb3`, `8fd1354` | Servir taza como principal, "Sirve en 3 tiempos", meta en la tabla, "Sin modificaciones" (1 dic) |
| `00a5ad4` | P-16: implementos, café del autor, 5 campeones WAC (4 dic) |
| `5044305` | P-17 bloque A: motor v2, K-Ultra, cafés con "Sin registro" y variedad, Dexie v4, migración SQL 4 (12 dic) |
| `3630fe1` | P-17 bloque B: Hacer café v2 (café → perfil → configuración → receta), Switch como método, Otras recetas (13 dic) |
| `559ba67`, `1279730` | Ajustes de George al bloque B (P-85, P-86): sin vista previa, "Tu café" una sola vez, Métodos recomendados, desgloses, decantación y Servir en cascada (13 dic) |
| `d401318` | P-18: Evaluar receta en 3 pasos (perfil, calidad, resultado con radar), cata en 3 momentos, "Cata pendiente", Dexie v5 (14 dic) |
| `038a7e1` | D-49: evaluación con una sola cata final (3 pantallas, calidad en 4), migración SQL 5 (`review`), Switch híbrido de Kasuya en el seed (P-68) (14 dic) |
| `6d8455c` | Ajustes de George tras probar el Able Kone: sin el aviso interno del motor, ✕ para salir en cada paso, frase del Switch (P-102), bicarbonato (P-104), íconos de método (14 dic) |
| `e67ac85` | P-17 bloque D: Able Kone ajusta la molienda por el drenaje (P-107), motor P-14.1 borrado (P-74) (14 dic) |
| `f3790fc` | P-17 bloque C: agua v3 (Splendor + Panna predeterminada, Splendor + Epsom, Tesalia retirada), D-37 en la evaluación, seed 3 (14 dic) |
| `4692348` | P-19 bloques A y B: lógica de la Bookoo (copia exacta + 165 chequeos), 8 trazas del spike, conexión por Web Bluetooth, chip y Mi equipo → Báscula (15 dic) |
| `f01b9f3` | P-19 bloque C: Brew Mode con báscula (anillo de tres zonas de George), tara automática, vertidos y retiro del gotero en el resumen, Dexie v6, navegación sin recargas (15 dic) |

**Qué existe hoy**
- Home, Hacer café ("¿Qué receta preparas?": Recomendado + Otras recetas + objetivos), Ver receta, vista previa, Brew Mode, resumen y evaluación, Servir, Setup (molino, agua, termómetro, sifón, **Mi equipo**), inventario local de bolsas.
- **P-17 bloque C (14 dic, en producción):** agua v3 en `docs/recipes.seed.v3.water.delta.json`, aplicada por `scripts/build-seed-v2.2.ts` después del delta P-16 (seed `_meta.version` 3). Fuentes: Splendor (etiqueta + lab, inferido), Acqua Panna, Dasani inferida (sodio ~100 mg/L), concentrado de Epsom (1000 / 0); Tesalia `retired`. Mezclas activas: `splendor-panna` 650/350 (`default`) y `splendor-epsom` 952/48; `simpo-*` retiradas. `water-view.ts`: `blendsFor`/`blendIdFor` (sin mezclas activas declaradas → todas las activas, la predeterminada primero), reparto base + complemento, `acidityWaterNotice` (Floral o frutal). Toda receta con hervidor guarda su `waterBlendId`. D-37: `evaluateBrew` devuelve `waterChange` y no propone ajuste si la mezcla cambió. Setup → Agua: mezcla de hoy, composición por litro y minerales (sin editar %: P-105).
- **Seed v2.2**: 24 versiones, 15 vigentes (con el Switch híbrido). Las 9 recetas P-15 tienen @2 (mismos params + `equipment`/`coffeeFit`). 5 campeones AeroPress nuevos (`wac-2019-van-bunnik@1`, `wac-2022-jibbi-little@1`, `wac-2023-tay-wipvasutt@1`, `wac-2024-stanica@1`, `wac-2025-nemo-pop@1`) con dilución final como pasos `phase:'post'` y `params.bypass`.
- La app siempre usa la **versión vigente** de cada receta seed (`CURRENT`, `currentSeedRecipes()`); una URL o brew @1 se resuelve a la vigente con `currentSeedId()`. Los brews guardados conservan su `versionId`.
- Versiones del usuario: la seed @2 desplaza la numeración, así que el flujo de la fase 4 es **V2 → V3 revertida → V4 ⭐** (P-64, opción a de George).
- Brew Mode con pasos `post`: en el último paso con tiempo, "Listo" congela el tiempo del brew; los post se avanzan con "Listo" y el último muestra "Terminar brew". Chips de implementos por paso y "Ten a mano" en el primer paso prep.
- Mi equipo se guarda en `meta.userGear` (solo local, no sincroniza: P-58). El termómetro tiene una sola verdad: `setup.thermometer`.
- **P-17 bloque A (12 dic, en producción):** motor v2 en `src/lib/recipe-engine.ts` (copia exacta de `docs/recipe-engine.P-17.ts`; un test lo compara byte a byte). Molino único **1Zpresso K-Ultra** (D-39): `setup.grinder = { presetId: 'k-ultra', name, offsetZero }`; cualquier molino guardado antes se lee como K-Ultra con cero 0, sin convertir clics. Simpo usa la molienda media sugerida en K-Ultra: 73 clicks (0.7.3, provisional; George, 12 dic). Las bases V60, AeroPress y Espresso muestran el descriptor sin número (P-71). Proceso sin dato = "Sin registro" (antes "Otro"). Mi equipo: 8 configuraciones y Bookoo en `meta.brewKit` (local, P-78). Cafés: 5 tuestes (con "Ligero"), 9 procesos ("Otro" = null), `varietyId` aparte del texto. Dexie **schema v4** (`migrateToV4`): campos P-17 del brew, cafés y Setup migrados, y los cambios se encolan para subir.
- **P-17 bloque B (13 dic, en producción):** Hacer café v2 en `src/features/make-coffee/` (`MakeCoffeeFlow.tsx`, `flow.ts`, `motor-recipe.ts`) y `src/lib/motor-db.ts`. Café (stock o "Describe tu café", "Lo de siempre") → perfil (6) → configuración (2 recomendadas + tu equipo, bloqueadas con razón) → "Tu receta" (sello, reglas, metas 4:6) → Brew Mode. "Elegir método primero" invierte el orden; un perfil bloqueado ofrece "Cambiar a V60 papel". La receta se guarda como versión `origin:'motor'`, `recipeId = motor:<café>:<config>:<perfil>`, `objective = perfil` y `params.motor` (café, configuración, perfil, reglas, sello); la BrewSession copia esos campos al terminar. Pasos: plantilla del seed escalada (V60 → kasuya-46, sifón → Blue Bottle, AeroPress → base AeroPress). **Hario Switch es método** (`switch`): parámetros del motor y un solo paso con tiempo hasta que George dé los tiempos (P-68). Las recetas de autor, campeón y el espresso viven en **Otras recetas** (`/hacer-cafe/otras`, P-82). Sugerencia de perfil por notas del tostador: no se construye (P-81). Agua: sin cambios hasta el bloque C.
- **Ajustes de George al bloque B (13 dic, P-85):** Brew Mode ya no tiene vista previa (`BrewMode` arranca solo; el aviso de implementos y el agua con desglose y "Base de hoy" van en "Preparando la magia", con ratio). "Tu café" se muestra una vez: un café del stock con tueste lo salta y lo que completas se guarda en la ficha (`stepsFor(mode, skipDescribe)`, `recordWithDraft`). Configuración = "Métodos recomendados" + "Sugerencia experimental". Tu receta: `recipeTitle`, `WaterTotal` y `DisclosureRow` (agua y vertidos), `leverText`, Implementos. El flujo se guarda en `sessionStorage` y se restaura al volver; "Salir" en prep vuelve a la receta (`brew-return.ts`). El último paso con tiempo máximo cuenta lo que falta para retirar el filtro. Servir: cascada en línea de tiempo. Agua compartida en `use-brew-water.ts`.
- **D-49 (George, 14 dic) sobre P-18:** una sola cata, al final (sin momentos ni temperatura). Paso 1 perfil; Paso 2 calidad en 4 ítems (sabor, acidez, boca, retrogusto; número con 3) + síntomas + nota 1–5; Paso 3 resultado + "Para la próxima taza" en la misma pantalla (`Outcome` con `lead`). La cata se guarda en `tasting.al_enfriarse` (`FINAL_MOMENT`); `engineSymptoms` promueve la "pista" de un solo momento a cambio. `review` y `legacy_symptoms` ya sincronizan (migración SQL 5). Lógica para George en `docs/evaluar-receta-logica.md`. **Switch (P-68):** plantilla `kasuya-switch-hibrido@1` en el seed (delta + catálogo `switch`), `SEED_COPY_VERSION` 5; `switchSteps` usa sus tiempos (~) con las metas y temperaturas del motor.
- **P-18 (14 dic, antes de D-49):** `/evaluar` es el Brew Review (`EvaluationScreen.tsx`, `EvaluationOutcome.tsx`, `LevelScale.tsx`, `ReviewRadar.tsx`, `review-flow.ts`). Paso 1: 8 atributos de intensidad + familias (máx. 3). Paso 2: 6 ítems de calidad + 12 síntomas (D-44) + "Sabor extraño" con defectos. Paso 3: `scoreReview` (estado, x de y, % truncado, radar + tabla, lectura, "~ Hipótesis de Bloom"), solo si el brew tiene perfil. Luego tibio y al enfriarse (solo síntomas, temperatura estimada ~ o medida) y la nota 1–5 al final. "Para la próxima taza": `engineSymptoms` (diagnoseTasting) → claves de diagnóstico → R1–R8 (P-99). `BrewSession.review` y `legacySymptoms` en **Dexie v5** (`migrateToV5`), solo locales (P-95: falta la migración SQL). Home: "Cata pendiente" + Retomar. `Symptom` del motor ganó `sabor_extrano` (también en `docs/recipe-engine.P-17.ts`). check-copy prohíbe "mejora/garantiza/asegura".
- **P-17 bloque D (14 dic, en producción):** el motor P-14.1 se borró (P-74): sin `*.legacy.ts`, sin `findActiveVersion`/`saveEngineVersion`; la ficha del café nombra los objetivos viejos con `LEGACY_OBJECTIVE_LABEL`; las pruebas de la fase 4 usan una V1 guardada como fixture (`tests/fixtures/engine-p14-v1.json`, `tests/unit/helpers/legacy-version.ts`). **Able Kone** (`src/features/evaluation/able-kone.ts`): con la configuración `v60-able`, el Paso 2 pregunta cuándo terminó de drenar (propone `durationS`, m:ss) y si rebalsó; `evaluateBrew({ drain, diagnosis })` usa `ableKoneGrindHint` y **manda el drenaje** (P-107): ±3 clics como propuesta R5, en la meta no hay cambio, la cata queda como texto. Se guarda en `review.drain`. Los puntos 12–13 del bloque D ya los cubrían D-49 y el bloque C.
- **Ajustes de George (14 dic, tras probar el Able Kone):** `shownWarnings` (`motor-recipe.ts`) quita el aviso interno "Able Kone: no hay regla única…" de Tu receta, del paso 1 y de la vista previa (también en versiones ya guardadas). `TopBar variant="flow"` acepta `onClose` (✕ "Salir" a la derecha): Hacer café (olvida el flujo guardado), Otras recetas y la evaluación (queda "Cata pendiente"). Íconos de método propios en `src/components/MethodIcon.tsx` (V60, AeroPress, espresso, sifón, Switch; 24 px, trazo 1,5, `currentColor`), en las configuraciones de Hacer café, Otras recetas y `MethodIllustration` (salvo el V60 de Figma). P-102: la frase del Switch del motor dice "~30 s cerrada". P-104 cerrado: el bicarbonato es el del doc de agua de George (Splendor 41–44, mezcla 39–42). La cata se deja para más adelante (George).
- Lo compartido (ebullición, `clampTempC`, `roundWater`, frescura con `freshnessRow`) vive en `src/lib/recipe-math.ts`.
- La fase 4 con seed: como la base V60 ya no trae clics, el e2e es **V2 → V3 revertida → V2 ⭐** (P-73); el revertir con molienda lo cubre `evaluation-db.test.ts` (K-Ultra 73 → 71).
- Sync con Supabase: brews, evaluaciones, recetas del usuario y Setup. Las recetas seed no se suben.

**Mapa de código clave**
- `src/lib/recipe-engine.ts` — motor v2 (P-17; no editar a mano). `src/lib/recipe-math.ts` — ayudas que no son del motor. `src/lib/schemas/brew-p17.ts` — Zod de los campos P-17 del brew.
- `src/lib/recipes.ts` — seed, versión vigente, alias, `PRERENDER_IDS`, `equipmentFor`, `SEED_LOAD_VERSION`.
- `src/lib/recipe-equipment.ts` — lógica pura de P-16 (copia exacta de `docs/recipe-equipment.P-16.ts`; no editar a mano).
- `src/lib/schemas/recipe-seed.ts` — Zod del seed. `src/lib/library-db.ts`, `src/lib/offline-db.ts` — Dexie (schema v4).
- `src/features/brew-mode/brew-machine.ts` — máquina del brew (estados prep/countdown/timed/paused/post/finished). Pantallas en `src/features/brew-mode/screens/`.
- `src/features/make-coffee/` — Hacer café v2 (P-17 bloque B). `src/lib/motor-db.ts` — versiones del motor, R0, "Lo de siempre".
- `src/features/recipes/` — Otras recetas (`OtherRecipesScreen.tsx`), `RecipeGear.tsx` (implementos y café del autor), `use-recipe-gear.ts`, `grinders.ts` (K-Ultra). Capa de textos del seed: `src/lib/seed-copy.ts`.
- `src/features/setup/` — Setup, `user-gear.ts`, `brew-kit.ts` (configuraciones y Bookoo) y `MyGearSection.tsx`. `src/features/serving/` — Servir.
- `scripts/build-seed-v2.2.ts` y `scripts/seed-known-issues.ts` (falsos positivos conocidos, P-52).
- Service worker: `src/app/serwist/[path]/route.ts` precachea cada `/brew-mode/<id>`.

**Última verificación (P-19 bloque B, 15 dic):** `npm run check` verde (70 archivos, 552 unit: +11 de `scale-service`, +8 de `scale-setup`, +13 de `ScaleChip`); e2e 49/49 en una corrida completa. Revisado en el navegador con `?scale=fake`: Setup → Probar conexión muestra el peso en vivo y la conexión sigue al pasar al paso con tiempo.
**Antes (P-19 bloque A, 15 dic):** `npm run check` verde (67 archivos, 520 unit). Sin e2e.
**Antes (ajustes del 14 dic):** `npm run check` verde (497 unit); e2e 49/49 en una corrida completa (con `able-kone.spec.ts`: sin aviso interno y ✕ en cada paso).
**Antes (bloque D, 14 dic):** `npm run check` verde (497 unit: salieron las del motor P-14.1, entraron `able-kone.test.ts`); e2e 48/49 en la corrida completa con `able-kone.spec.ts`; `fase-3` se pasó de 30 s y pasa al repetirla sola (31,6 s: está al borde del límite).
**Antes (bloque C, agua v3, 14 dic):** `npm run check` verde (548 unit, con `water-v3.test.ts`); e2e 48/48 en una corrida completa (con `agua.spec.ts` y el 358 + 192 en `p17b`). Sin migración SQL nueva (`waterBlendId` ya sincronizaba).
**Antes (D-49 + P-68 + migración 5, 14 dic):** `npm run check` verde (537 unit); e2e 46/46 en una corrida completa; `test:cloud` 28/28 (con `migration-p18`, puertos 543xx solo durante la prueba). Migración 5 aplicada al Supabase real.
**Antes (ajustes P-85 y P-86, 13 dic):** `npm run check` verde (519 unit); e2e 42/44 en la corrida completa y los 2 que fallaron (selectores de la prueba) pasan al repetir `fase-3` y `fase-4`. Sin migración nueva.
**Antes (P-17 bloque B, 13 dic):** `npm run check` verde (515 unit); e2e 44/44 (43 en la corrida completa + `p17b` al repetir).
**Antes (P-17 bloque A, 12 dic):** `npm run check` verde (58 archivos, 501 unit, incluidos los 212 chequeos de `check.P-17.ts`); `test:cloud` 23/23 (con `migration-p17`); e2e 42/42 en una corrida completa. Antes (P-16, 4 dic): deriva 9,2 ms en 3 min.
- Si `supabase start` falla con "ports are not available" en 553xx: Windows reservó ese rango (`netsh interface ipv4 show excludedportrange protocol=tcp`). El 12 dic se corrió con los puertos cambiados a 543xx solo durante la prueba y `config.toml` se restauró.

## Pendientes y decisiones de George
**Pruebas en el teléfono (George):** **P-19 bloque C** (un V60 4:6 real con la Themis Mini: tara sola al terminar el 3-2-1, "Para" antes de la meta, "En la meta", resumen con vertidos y gotero; desconectar a media preparación y ver que el anillo vuelve al tiempo); fases 3, 4 y 5; P-15b/c; P-16 (Stanica en modo avión: aviso de Melodrip, chips en los dos vertidos, "Listo" en Presiona, luego Diluye y "Terminar brew"); P-17 bloque A (Setup → Molino K-Ultra y ajuste del cero; Mi equipo con 8 configuraciones y Bookoo; ficha de café con "Ligero", procesos nuevos y variedad; Simpo sin clics; tus cafés "Otro" ahora dicen "No sé"). Bloque A revisado por George el 13 dic, salvo el Setup del molino. **P-17 bloque B** (modo avión: Describe tu café Geisha natural claro → Floral → V60 papel → 94 °C, 0.7.0, 19,4 g / 300 g; "Elegir método primero" con AeroPress papel → Floral bloqueado → "Cambiar a V60 papel"; Switch; "Lo de siempre"; Otras recetas). Una fase no se cierra sin esta prueba.

**Decisiones abiertas.** Mientras George no decida, se mantiene el default indicado; no lo cambies por tu cuenta.
| P | Tema | Default actual |
|---|---|---|
| P-65 | Cero del K-Ultra | `offsetZero = 0` |
| P-71 | Clics de K-Ultra para las bases V60, AeroPress y Espresso | Descriptor sin número (Simpo ya usa 73) |
| P-80 | V60 en K-Ultra: motor 73 vs manual 7.5 | 73 en todo |
| P-73 | La fase 4 no mueve molienda en bases seed sin clics | Solo temperatura; e2e V2 → V3 revertida → V2 ⭐ |
| P-107 | Able Kone: drenaje vs cata | George (14 dic): manda el drenaje; la cata como texto |
| P-103 | Recetas sin perfil | George: se asigna al trabajarlas y guardarlas; hoy "Tu perfil quedó registrado" |
| P-105 | Setup ya no edita el % de cada mezcla | Solo muestra composición y minerales |
| P-106 | Dureza ~68,6 (P-17 dice ~68) | Setup la muestra con un decimal |
| P-82…P-84 | Otras recetas en `/hacer-cafe/otras`; café sin tueste; R0 solo con versión evaluada o bloqueada | Ver `bloom_decisions.md` § P-17 |
| P-66…P-70, P-72, P-76…P-79 | Able Kone, AeroPress Go, Switch, Figma P-17, filas INF, emojis del motor, espresso sin dato K-Ultra, "tabla del fabricante", Mi equipo local, dos vocabularios de evidencia | Ver `bloom_decisions.md` § P-17 |
| **P-43** | Versiones sin fin y ajustes que se repiten (un original + "Tu ajuste"). Propuesta con opciones (a)(b)(c) en `bloom_decisions.md` | **No implementar.** Espera el OK de George |
| P-34 | "Adaptar" en Hacer café | No construido; espera P-14.2 |
| P-47 | Multi-Pour "a 96 °C no para tuestes oscuros" sin fuente | No se muestra |
| P-48 | Sin frames de Figma para aviso inicial, Implementos, Café del autor, chips y Mi equipo | Compuesto con componentes del DS + `TODO(ds-pendiente): P-48` |
| P-52 | Falso positivo "más fino que V60" en base AeroPress | Excluido en `seed-known-issues.ts` |
| P-55 | "paleta" en el texto de base AeroPress sin implemento | Sin chip de paleta |
| P-58 | Mi equipo no sincroniza | Local en `meta.userGear` |
| P-60 | Agua total no suma la dilución | Cálculo igual; la vista previa muestra "Al final, dilución: …" |
| P-62 | WAC 2021 Merikanto sin datos en el delta | `equipment`/`coffee` null con nota; no se inventa |
| P-63 | Pasos de campeones AeroPress sin propósito | Solo Técnica y Después |
| P-38 | Mezclas de agua con otras aguas | Dos mezclas fijas del seed v3 (P-105) |
| P-29–P-33 | Figma P-15, íconos nuevos, SVG del sifón, diagnóstico del sifón | `TODO(ds-pendiente)`, placeholder, sin ajuste automático de sifón |
| P-01, P-02, P-04, P-05, P-06, P-07 | Diario, "Bloom" vs "Blooming", señal en Home, datos en el resumen, últimos 3 s, propósito de decantación | Ver la tabla en `bloom_decisions.md` |
| P-08 | Logo SVG | Se pide al final; sigue el PNG recortado |
| P-10 | Fuentes del seed de campeones (grokipedia / wikipedia) | George reemplaza URL |
| P-11, P-12, P-15, P-18, P-19, P-21, P-22 | `stock_adjustments`, Lighthouse por ruta, tema claro sin `--danger`/`--warning`, colores en sheet claro, Figma `6:2` desactualizado, tamaños sin token, `StepTimeline` | Ver `bloom_decisions.md` |

**Siguiente: P-19 · Bookoo Themis Mini** (George, 14 dic: "quiero ir ya con la Bookoo"). Prompt `docs/prompts/P-19.md`, spec `docs/P-19-bookoo-themis-mini-bluetooth.md`, lógica `docs/scale-bookoo.P-19.ts`, 165 chequeos en `docs/check.P-19.ts`.
1. **Paso 0 · auditoría (hecha, 14 dic):** la máquina tiene prep/countdown/timed/paused/post/finished y emite `haptic`/`announce`; los pasos son prep, pour, wait, press, extract y stir; Dexie está en la v5 (la báscula será la v6); `next.config.ts` no envía Permissions-Policy ni CSP que bloqueen `navigator.bluetooth`; `meta.brewKit.bookoo` es un interruptor "Bookoo Themis Ultra" (se reemplaza por Báscula: true → Themis Mini, false → Sin báscula); Zustand ya está instalado, falta `@types/web-bluetooth`.
2. **Bloque 0 · spike (hecho, 15 dic):** George probó la báscula con la página del spike (rama `spike/bookoo`, worktree `bloom-spike-bookoo`; nunca en `main`). Resultados en `docs/hardware/bookoo-mini-spike.md`, 8 trazas en `tests/fixtures/scale/`. Cerrados P-110, P-111, P-112, P-114, P-115 y P-116; P-113 queda parcial hasta el bloque C. Nada contradice P-19: `SIGN_MAP`, `STALE_MS` (3 s, ~10,8 Hz) y el filtro `BOOKOO` quedan igual. Para el bloque A/B: tara hasta ~4 s, caudal propio (`slopeGps`), ignorar el peso en pasos `press`, no enviar `autoOff`. Al cerrar P-19 se borran la rama y el worktree del spike.
3. **Bloque A · lógica (hecho, 15 dic, sin commit):** `src/lib/scale/bookoo.ts` es copia exacta de `docs/scale-bookoo.P-19.ts` (un test lo compara byte a byte); los 165 chequeos en `tests/unit/scale-bookoo.test.ts`; `src/lib/scale/trace.ts` (`readTrace` con Zod, `traceSamples`, `stepPourStatus`: sin estado en `press`/`stir`) y `tests/unit/scale-trace.test.ts` con las 8 trazas (retiro del gotero a los 302,9 s, AeroPress sin "pasado" al presionar, signo negativo, 8 560 paquetes). `npm run check` verde (520 unit).
4. **Bloque B · conexión (hecho, 15 dic, sin commit):** `src/lib/scale/web-bluetooth.ts` (transporte real: selector solo desde un toque, servicio y características de nuevo en cada conexión, cola de comandos), `fake.ts` (traza del spike o vertido sintético; `?scale=fake&trace=<nombre>` en desarrollo o con `NEXT_PUBLIC_SCALE_FAKE=1`, que pone Playwright: P-118), `scale-service.ts` (una conexión para toda la app con `connReducer`: 5 reintentos, zombi a los 3 s, vuelta a la app, Bluetooth apagado, vibración y aviso `aria-live`; caudal propio con `slopeGps`; `autoOff` nunca: P-119). `src/features/scale/`: `useScaleStore` (Zustand, una publicación por cuadro), `use-scale.ts`, `ScaleChip` (primer paso y pasos prep; compacto junto a la ✕ en la barra del brew con `TopBar` `extra`), `ScaleSheet` (peso, batería, "Se apaga sola a los 30 min"), `ScaleSettings`. Mi equipo: `brewKit.scale = { model: themis_mini | themis_ultra | none, firmware }`; el interruptor viejo se traduce (true → Mini, false → Sin báscula). Sin Figma: P-117. Falta la prueba en el teléfono (necesita HTTPS: rama de preview).
5. **Bloque C · Brew Mode (hecho, 15 dic, en producción):** rediseño de George (tres zonas). Con báscula conectada y un vertido con meta, el anillo muestra la instrucción arriba ("Vierte" → "Para" → "En la meta"; "Más lento" solo en espresso: P-120), el peso real grande (`.num`, "g" más chica), "de 50" o "+3 g" en `warning` debajo, y el progreso de ESTE vertido; debajo del anillo solo "33 s". "Para" se anticipa con `leadS`, vibra una vez, engruesa el anillo e incluye `aria-live="assertive"`. Sin báscula, el anillo es el de siempre. Lógica pura en `src/features/scale/brew-scale.ts`; `brew-scale-controller.ts` (tara `01` al tocar Listo y `07` al terminar el 3-2-1, tara de software a los 4 s: P-121; mantener despierta cada 60 s solo con firmware ≥ V1.4.2; vertidos con `closePour`; retiro del gotero en V60/Switch); `use-brew-scale.ts` lo conecta a `BrewMode`. Al terminar: `BrewSessionRecord.scale` (traza reducida, vertidos, gotero, cobertura, tara) en **Dexie v6**, solo local (`brewToRow` no la sube); el resumen dice "Vertidos: x de y en la meta (±2 g)" y "Retiraste el gotero a las m:ss". `BottomNav` y `ListRow` usan `<Link>`: cambiar de pantalla ya no recarga la página ni corta el Bluetooth. Las trazas de prueba se sirven en `/api/scale-trace/<nombre>` (404 en producción). check-copy prohíbe "Corta ya" y "Faltan <n>". Falta: un brew V60 real en el teléfono de George y calibrar P-113 con 3 brews.
Al cerrar P-19: borrar la rama `spike/bookoo` y el worktree `bloom-spike-bookoo`; registrar D-50…D-60 y E-18…E-22. Además: prueba en el teléfono del Able Kone (Cuerpo → V60 · Able Kone → evaluar con 3:45 → +3 clics), del bloque C (agua) y de los ajustes del 14 dic. La cata queda para más adelante.

**Más adelante (no empezar sin OK):** fase 6 (IA: extracción de foto y resumen con URL, evals E-01/E-02), fase 7 (discurso), login con Google OAuth al final.
