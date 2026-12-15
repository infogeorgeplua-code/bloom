# Bloom — Log de decisiones (ADR)
> v1.5 · 14 dic 2026 (D-40…D-48 de la spec P-18) · v1.4 · 12 dic 2026 (D-30…D-39 de la spec P-17) · v1.3 · 4 dic 2026 (D-26…D-29 de la spec P-16) · v1.2 · 29 nov 2026 (D-18…D-25 de la spec P-15) · Fuente de verdad cuando dos documentos se contradicen.
> Orden de precedencia: **este log → bloom_tech_architecture.md v2.1 → bloom-design-system.md v1.2 (+ Figma `7:12` en lo visual) → bloom_product.md v0.5**.
> Cada decisión: contexto · decisión · por qué · consecuencias. Si Claude Code encuentra una contradicción nueva, la agrega aquí como `PENDIENTE` y no la resuelve solo.

---

## Resumen

| # | Tema | Decisión | Estado |
|---|---|---|---|
| D-01 | Orden de construcción | Brew Mode offline primero (walking skeleton) | ✅ Cerrada |
| D-02 | Plataforma MVP | PWA para Android (Chrome). iOS fuera del MVP | ✅ Cerrada |
| D-03 | Auth y seguridad de datos | Supabase Auth + RLS. Se elimina Auth.js y Prisma | ✅ Cerrada |
| D-04 | Datos de clientes | Fuera del MVP (pasa a V2) | ✅ Cerrada |
| D-05 | Proveedor de búsqueda | Exa (principal) + Perplexity Search API (respaldo). Bing retirado | ✅ Cerrada (validar con eval E-02) |
| D-06 | LLM | Claude Haiku 5.5 por defecto, con capa de proveedor intercambiable | ✅ Cerrada (validar con eval E-01) |
| D-07 | Stack frontend | Next.js + Tailwind v4 + componentes propios del DS (sin shadcn) + Serwist | ✅ Cerrada |
| D-08 | Persistencia del brew en curso | IndexedDB (Dexie), no `sessionStorage` | ✅ Cerrada |
| D-09 | Umbrales de stock | Aviso < 50 g · crítico < 2 dosis · agotado < 1 dosis | ✅ Cerrada |
| D-10 | Pasos de preparación | Los pasos de preparación cuentan como pasos; el bloom puede ser el paso 2 | ✅ Cerrada |
| D-11 | Evaluación y aprendizaje | Escala de 5 niveles + motor de ajuste determinista que aprende de tu historial | ✅ Cerrada |
| D-12 | Campeones y trazabilidad | Seed curado a mano con fuente por fila. El LLM nunca genera campeones | ✅ Cerrada |
| D-13 | `@theme` de Tailwind | Usar `@theme inline` y nombres sin referencia circular | ✅ Cerrada |
| D-14 | Fuente visual | Figma (sección `7:12`) manda en lo visual; el DS manda en tokens y reglas | ✅ Cerrada |
| D-15 | Home y navegación | Métricas de uso en Home (Stock, Este mes, por método); nav Inicio · Stock · Hacer café · Diario · Setup | ✅ Cerrada (P-01 abierto) |
| D-16 | Anatomía del paso con tiempo | Barra `brew` (✕ a la derecha), bloque centrado, anillo sin ticks, `InfoList` | ✅ Cerrada |
| D-17 | Cierre del brew | El último paso lo terminas tú ("Terminar brew"); resumen con "Servir taza", "Evaluar taza" y ✕ (30 nov · 1 dic) | ✅ Cerrada |
| D-18 | Recetas de autor | Origen `autor`: nombre y autor; se prepara tal cual y solo cambia si la editas | ✅ Cerrada (P-15c pendiente) |
| D-19 | Receta predefinida ("Recomendado") | `defaultRecipeByMethod`; V60 → Simpo Brew; R0: historial → Recomendado → base | ✅ Cerrada (P-15a) |
| D-20 | Kasuya y la receta del video | 4:6 y Multi-Pour (`campeon`) y `video-16-240` (`encontrada`) en el seed v2 | ✅ Cerrada (P-15a) |
| D-21 | Sifón japonés | `Method` + `sifon`, `StepType` + `stir`; Blue Bottle (Recomendado) y Hario | ✅ Cerrada (P-15a) |
| D-22 | Agua total y mezcla | Cuánto calentar y cuánto de cada agua; Dasani 89/11, Splendor 97/3 | ✅ Cerrada (P-15a) |
| D-23 | Servicio en tiempos | "Sirve en 3 tiempos": 40 + 70 + 70 ml a min 1/4/7, ~70/67/64 °C | ✅ Cerrada (P-15b pendiente) |
| D-24 | Seed de recetas v2 | Origen, nombre, autor, retirada, agua, servicio y Recomendado; Dexie sin perder datos | ✅ Cerrada (P-15a) |
| D-25 | Un solo tiempo por paso | En pantalla, el inicio de cada paso y una sola meta ("Termina antes de 2:00") | ✅ Cerrada (P-15a) |
| D-26 | Implementos por receta, sin bloquear | Cada receta guarda sus implementos con fuente; si falta uno, avisa y deja preparar | ✅ Cerrada (P-16) |
| D-27 | Implementos desde el inicio y en todo Brew Mode | Aviso arriba, sección Implementos, "Ten a mano" y chip por paso; pasos `post` | ✅ Cerrada (P-16) |
| D-28 | Café del autor, sin inferencias | Solo lo que dice la fuente; sin fuente, la sección no aparece | ✅ Cerrada (P-16) |
| D-29 | Campeones de AeroPress jugables | Stanica, Némo Pop, Tay Wipvasutt, Jibbi Little y van Bunnik en el seed v2.2 | ✅ Cerrada (P-16) |
| D-30 | Café primero | Hacer café = Café → Perfil → Configuración → Receta → Brew Mode → Cata | ✅ George (P-17) · pantallas en el bloque B |
| D-31 | Motor de recetas v2 | `bloom-motor-de-recetas.md` v1.0 reemplaza a P-14.1 §11; reglas con evidencia y sello de confianza | ✅ George (P-17) · motor y datos en el bloque A |
| D-32 | Configuración = cafetera + filtro | Clics base por configuración; sin dato propio = provisional | ✅ George (P-17) · bloque A |
| D-33 | Seis perfiles, una palanca | El perfil nunca toca temperatura ni molienda | ✅ George (P-17) · motor en el bloque A |
| D-34 | Recomendación de configuración | ⭐ de este café → perfil → última usada → resto | ✅ George (P-17) · motor en el bloque A |
| D-35 | Receta calculada como punto de partida | R0 = historial + configuración + perfil; autores en "Otras recetas" | ✅ George (P-17) · bloque B |
| D-36 | Cata en 3 temperaturas | Un diagnóstico en ≥ 2 momentos cambia la receta; en uno, pista | ✅ George (P-17) · bloque C |
| D-37 | Agua | Splendor 65 % + Acqua Panna 35 % por defecto; Tesalia sale de los selectores | ✅ George (P-17) · bloque C |
| D-38 | Método primero y bloqueo sin palanca | Flujo secundario "Elegir método primero"; perfil sin palanca se bloquea | ✅ George (P-17) · bloque B |
| D-39 | Equipo final | Molino único 1Zpresso K-Ultra (el anterior sale de la app), 8 configuraciones, Melodrip y Bookoo | ✅ George (P-17) · bloque A |
| D-40 | Brew Review | Tres pasos sobre la cata existente: perfil descriptivo, calidad y síntomas, validación frente al perfil | ✅ George (P-18, 14 dic) |
| D-41 | Escala | 5 niveles y 8 atributos de intensidad en el orden de la hoja WBrC; claridad y amargor son de Bloom; retrogusto = duración | ✅ George (P-18, 14 dic) |
| D-42 | Perfil buscado | Rango ponderado por atributo y perfil, oculto hasta evaluar, rotulado "~ Hipótesis de Bloom"; ajuste por tueste y proceso | ✅ George (P-18, 14 dic) |
| D-43 | Cumplimiento y calidad | Separados; estados 90/75/60; porcentaje truncado; < 60 % del peso = incompleta | ✅ George (P-18, 14 dic) |
| D-44 | Un solo vocabulario de síntomas | El de P-17 + sabor_extrano; los chips de product §10.1 se migran | ✅ George (P-18, 14 dic) |
| D-45 | Cambios de receta | Solo diagnoseTasting + R1–R8; desviaciones de perfil y defectos se guardan sin cambiar la receta | ✅ George (P-18, 14 dic) |
| D-46 | Modo profesional | Fuera de V1 | ✅ George (P-18, 14 dic) |
| D-47 | Nota 1–5 | Se mantiene y es el "General"; al final, ya frío | ✅ George (P-18, 14 dic) |
| D-48 | Calidad percibida | 6 dimensiones SCA-104 / WBrC, número con ≥ 4 de 6 | ✅ George (P-18, 14 dic) |
| D-49 | Evaluación sintetizada | Una sola cata, al final (sin caliente/tibio/al enfriarse ni temperatura). 3 pantallas: perfil · calidad en 4 ítems (número con 3) + síntomas + nota · resultado + "Para la próxima taza". Un diagnóstico en la cata final basta para proponer el cambio; la nota decide cuánto (R1–R8). Lógica en `docs/evaluar-receta-logica.md` | ✅ George (14 dic) |

---

## D-01 · Brew Mode offline primero

**Contexto.** El MVP v0.3 listaba 16 funcionalidades. Para uso personal eso retrasa semanas el primer café preparado con la app.
**Decisión.** Construir por fases (ver `bloom_tech_architecture.md` §0). Hasta la fase 4 la app funciona sin backend, sin auth y sin LLM: recetas en JSON local + IndexedDB.
**Por qué.** Brew Mode es la pantalla de mayor uso y la de mayor riesgo técnico (wake lock, timer sin deriva, haptics, offline). Validarla primero abarata los cambios. Patrón *walking skeleton* (Alistair Cockburn): la porción más delgada que funciona de punta a punta.
**Consecuencias.** Escaneo, investigación y narrativa llegan en las fases 6–7. La app es útil desde la fase 2.

## D-02 · Android primero

**Decisión.** PWA instalable desde Chrome Android. El dispositivo de prueba es el teléfono Android de George. Publicación en Play Store (Trusted Web Activity) queda para V2.
**Por qué.** Chrome Android soporta Screen Wake Lock y `navigator.vibrate`, que Brew Mode necesita. Ver [MDN · Screen Wake Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API) y [MDN · Vibration API](https://developer.mozilla.org/en-US/docs/Web/API/Vibration_API).
**Consecuencias.** Las pruebas e2e emulan un Android de gama media (Playwright, perfil Pixel). Los haptics pasan de "opcional" a parte de la experiencia. El aviso visual se mantiene igual de completo.

## D-03 · Supabase Auth + RLS

**Contexto.** v1.0 combinaba Auth.js con políticas `auth.uid() = user_id`. `auth.uid()` solo funciona con sesiones de Supabase Auth, y Prisma se conecta con un rol que ignora RLS.
**Decisión.** Supabase Auth (Google OAuth + magic link). Acceso a datos con `supabase-js` / `@supabase/ssr` usando el JWT del usuario, para que RLS aplique siempre. Esquema y migraciones con Supabase CLI (SQL). Tipos con `supabase gen types`. La `service_role` key solo existe en jobs de servidor y nunca llega al cliente.
**Consecuencias.** Se eliminan Auth.js y Prisma del stack.

## D-04 · Sin datos de clientes en el MVP

**Decisión.** Se elimina el registro de cliente (nombre + celular), la tabla y el almacenamiento local. El objetivo de taza "Para alguien más" se mantiene, pero solo traduce preferencias ("le gusta dulce") a parámetros, sin guardar a la persona.
**Por qué.** Quita datos personales de terceros del alcance y simplifica la privacidad.
**Consecuencias.** El registro de clientes pasa a V2, con consentimiento explícito como requisito.

## D-05 · Proveedor de búsqueda: Exa + Perplexity Search API

**Contexto.** Microsoft retiró todas las Bing Search APIs el 11 de agosto de 2025 ([Neowin](https://www.neowin.net/news/microsoft-pulls-plug-on-bing-search-apis/), [Firecrawl](https://firecrawl.dev/blog/bing-search-api-alternatives)).

**Datos comparados (1 nov 2026).**

| Proveedor | Precio / 1.000 búsquedas | Crédito gratis | Precisión en búsqueda factual* | Latencia media* |
|---|---|---|---|---|
| **Exa** (fast) | $7 (hasta 10 resultados) | $10/mes | **99,3 %** | 652 ms |
| **Perplexity Search API** (low) | $5 | No | 97,3 % | 1,38 s |
| Brave (LLM context) | $5 | $5/mes | 94,0 % | 601 ms |
| Tavily (advanced) | $16 (2 créditos) | 1.000 créditos/mes | 93,0 % | 4,29 s |
| Tavily (basic) | $8 | 1.000 créditos/mes | 87,7 % | 1,88 s |
| Web search nativo de Claude | $10 + tokens del contenido | No | sin dato comparable | — |

\* Benchmark independiente de búsqueda factual de OpenBenchmarks, medido el 21 oct 2026 ([openbenchmarks.com/web-search](https://openbenchmarks.com/web-search)). Precios: [beri.net](https://www.beri.net/article/tavily-vs-exa-vs-brave-vs-perplexity-search-api-agent-cost-2026), [devtoollab](https://devtoollab.com/blog/best-ai-search-apis), [Exa](https://exa.ai/blog/best-web-search-tools-for-ai-agents). Claude web search: [docs.claude.com · pricing](https://docs.claude.com/ko/docs/about-claude/pricing).

**Decisión.** Exa como principal y Perplexity Search API (resultados crudos, no Sonar) como respaldo, detrás de una interfaz `SearchProvider`. El LLM sintetiza **solo** a partir de los resultados devueltos, con URL por afirmación.
**Por qué.**
1. A tu escala el costo no decide: ~8 escaneos/mes × 4 consultas = ~32 búsquedas/mes. Eso cabe en el crédito gratis de Exa ($10 ≈ 1.400 búsquedas).
2. Lo que decide es no inventar. Exa y Perplexity lideran la precisión factual en el benchmark independiente.
3. Usar resultados crudos (y no un buscador que entrega la respuesta redactada) permite clasificar cada fuente como ✓ o ~ según su dominio, que es el corazón del sistema de confianza.

**Límite honesto.** Los benchmarks usan preguntas generales. Tostadores pequeños de Ecuador o fincas poco documentadas son *long tail*. Por eso la decisión queda sujeta al eval **E-02**.

## D-06 · LLM: Claude Haiku 5.5 por defecto

> **Conflicto de interés declarado:** esta comparación la hizo Claude. Por eso la decisión queda atada a un eval propio (E-01) y la integración es intercambiable.

**Precios de lista (por millón de tokens, entrada / salida).**

| Nivel | Anthropic | OpenAI |
|---|---|---|
| Económico | Claude Haiku 5.5 · $0,10 / $0,50 (prompts ≤ 100K) | GPT-6 Luna · $0,10 / $0,50 |
| Intermedio | Claude Sonnet 5.5 · $2 / $10 | GPT-6.1 Sol · $2 / $10 |
| Tope | Claude Opus 5.5 · $4 / $20 | GPT-6 Astra · $10 / $50 |
| Más barato del catálogo | — | GPT-5 nano · $0,05 / $0,40 |

Fuentes: [platform.claude.com · Sonnet 5.5](https://platform.claude.com/docs/zh-CN/models/sonnet-5-5/overview), [aifreeapi · Claude pricing oct 2026](https://www.aifreeapi.com/en/posts/claude-api-pricing-per-million-tokens), [UsagePricing · página de precios de OpenAI, 5 oct 2026](https://www.usagepricing.com/blueprint/activity/openai-2026-10-05-gpt-6-api-launch), [spendlint · OpenAI](https://spendlint.dev/pricing/openai-api).

**Benchmarks relevantes para Bloom (nivel económico).**

| Qué mide | Por qué importa en Bloom | Haiku 5.5 | GPT-6 Luna | Fuente |
|---|---|---|---|---|
| Visión (6 tareas: OCR, extracción, etc.) | Leer la bolsa | 77,2 % | 77,2 % | [Roboflow Vision Evals](https://playground.roboflow.com/models/anthropic/claude-haiku-5-5) |
| Tasa de alucinación (AA-Omniscience) | "No encontrado — no inventar" | ~40 % | ~77 % | [CodingFleet](https://codingfleet.com/blog/claude-haiku-5-5-vs-gpt-6-luna/), [Suprmind](https://suprmind.ai/hub/ai-hallucination-rates-and-benchmarks/) |
| Respuestas correctas (AA-Omniscience) | Cuánto sabe sin buscar | ~36 % | ~44 % | [CodingFleet](https://codingfleet.com/blog/claude-haiku-5-5-vs-gpt-6-luna/) |
| Intelligence Index (Artificial Analysis) | Capacidad general | 43 | 38 | [Emergent](https://emergent.sh/learn/claude-haiku-5-5-vs-gpt-6-luna) |
| Costo por tarea del índice (máx. esfuerzo) | Factura real | $0,21 | $0,07 | [Orcarouter](https://www.orcarouter.ai/blog/claude-haiku-5-5-vs-gpt-6-luna) |
| Mediana de tiempo de respuesta (test de 160 respuestas) | Espera en el escaneo | 6,8 s | 2,9 s | [Kingy AI](https://kingy.ai/blog/claude-haiku-5-5-vs-gpt-6-luna-benchmark/) |

Cómo leer la tasa de alucinación de AA-Omniscience: de las preguntas que el modelo no sabe, qué porcentaje responde algo incorrecto en lugar de decir "no sé". Más bajo es mejor.

**Decisión.** Claude Haiku 5.5 para todas las llamadas del MVP (visión y texto). Si la extracción de la bolsa falla la validación de esquema, un único reintento con Sonnet 5.5.
**Por qué.**
1. En visión empatan. En precio de lista empatan.
2. La diferencia que importa para un producto cuyo principio es "nunca presentar inferido como hecho" es la alucinación: Haiku 5.5 dice "no sé" con mucha más frecuencia.
3. Luna es ~3× más barato por tarea y ~2× más rápido. A tu escala eso son centavos (ver tabla de costo abajo). A 1.000 usuarios la diferencia sería real y habría que revisarla.

**Costo estimado, uso personal** (8 escaneos, 40 recetas, 30 diagnósticos, 15 discursos, 8 narrativas al mes ≈ 160K tokens de entrada + 60K de salida):

| Modelo | Precio de lista | Con la verbosidad medida (×3 en Haiku) |
|---|---|---|
| Haiku 5.5 | ~$0,05/mes | ~$0,14/mes |
| GPT-6 Luna | ~$0,05/mes | ~$0,05/mes |

Nota: Anthropic indica que desde los modelos 4.7 el tokenizador cuenta ~30 % más tokens por el mismo texto ([T-Minus AI](https://www.tminusai.com/blog/claude-sonnet-5-5-haiku-5-5-what-changed)). Ya está absorbido en el margen.

**Consecuencias.** Interfaz `LLMProvider` con dos implementaciones (Anthropic, OpenAI). Cambiar de modelo es una variable de entorno, no un refactor.

## D-07 · Stack frontend

Ver `bloom_tech_architecture.md` §1. Puntos que cambian respecto a v1.0:
- **Sin shadcn/ui.** Los componentes se construyen desde el DS. Se permiten primitivas *headless* sin estilos (Radix) para accesibilidad de diálogos y sheets.
- **Serwist** reemplaza a `next-pwa`, que dejó de mantenerse para App Router.
- **Sin librería de animación** en fases 1–2. Transiciones CSS con los tokens de motion. El anillo del timer es SVG + `requestAnimationFrame`.
- **Upstash y Cloudflare R2 salen del MVP.** Fotos en Supabase Storage. Límites de uso con contadores diarios en Postgres.

## D-08 · Persistencia del brew en curso en IndexedDB

**Decisión.** El estado del brew se guarda en IndexedDB (Dexie) cada segundo y en cada cambio de paso. Al abrir la app con un brew a medias: "Retomar brew en 1:12".
**Por qué.** `sessionStorage` se borra al cerrar la pestaña o la PWA. Justo el caso que "Retomar" debe cubrir.

## D-09 · Umbrales de stock

| Estado | Regla | Copy | Estilo |
|---|---|---|---|
| OK | ≥ 50 g | "145 g · ~9 preparaciones" | `--text-1` |
| Bajo | < 50 g | "Te queda poco: ~3 preparaciones" | `--warning` |
| Crítico | < 2 × dosis de la receta activa | "Alcanza para 1 preparación más" | `--danger` |
| Agotado | < 1 dosis | "No alcanza para otra taza. ¿Lo marcamos como terminado?" | `--danger` + acción |

Sin receta activa, la dosis por defecto es 15 g (crítico < 30 g). Las preparaciones restantes se calculan con `floor(stock / dosis)`.
**Por qué.** 50 g es tu umbral. "Crítico" se ata a la dosis real, porque 30 g no significa lo mismo con 15 g de V60 que con 18 g de espresso.

## D-10 · Los pasos de preparación son pasos

**Decisión.** Una receta tiene pasos de tipo `prep` (enjuagar filtro, tarar) y pasos con tiempo (`pour`, `wait`, `press`, `extract`). Los `prep` avanzan con un botón "Listo" de 64 px, no tienen temporizador y sí cuentan en el progreso. El tiempo total empieza con el primer paso con tiempo, después del 3-2-1. Por eso el bloom puede ser "Paso 2 de 6".
**Por qué.** Refleja cómo preparas de verdad. En los `prep` todavía no tienes las manos ocupadas, así que tocar la pantalla está bien.

## D-11 · Evaluación de 5 niveles + motor de ajuste que aprende

**Pregunta:** "¿Qué tal esta receta?"

| Nivel | Copy | Qué pasa después |
|---|---|---|
| 1 | No me gustó | Pide síntoma (recomendado, se puede saltar) → propone Vn+1 con hasta 2 cambios |
| 2 | Le falta algo | Igual que 1 |
| 3 | Quedó bien | "¿Qué le faltó?" opcional. Con síntoma → Vn+1 con 1 cambio pequeño. Sin síntoma → se mantiene |
| 4 | Muy rica | Se mantiene. Un síntoma opcional queda como "pista" |
| 5 | De campeonato ★ | Propone bloquear la receta ⭐ |

El motor es determinista y explicable (detalle en `bloom_product.md` §10). Aprende de tu historial con estas reglas: partir siempre de tu mejor versión, cambiar de 1 a 2 variables por vez, revertir si un cambio empeoró la taza y probar la otra variable candidata, y avisar cuando una receta bloqueada empieza a fallar (posible café fuera de su ventana de tueste).
**Por qué.** Aprender de 5–30 tazas por café no necesita ML: con un historial pequeño, reglas explícitas y reversibles son más confiables y puedes auditarlas. El Personal Taste Engine entre cafés distintos queda en V2, pero el modelo de datos ya guarda lo necesario.

## D-12 · Campeones: seed curado, nunca generado

**Decisión.** La tabla de referentes vive en `bloom_seed_champions.json`, con fuente por fila. Todas las filas están verificadas al 2 nov 2026 (WBC 2026 en Sprudge, WBrC 2026 en wcc.coffee, recetas WAC en worldaeropresschampionship.com / aeropress.com). Las recetas WAC distinguen `publicada_por_ganador` de `adaptacion_oficial` (la de 2019 es una adaptación; la de 2021 no se carga). Una fila nueva entra solo con fuente.
**Por qué.** La tabla de v0.3 tenía 7 errores (campeones inexistentes, años y países equivocados). En un producto cuyo diferenciador es la trazabilidad, ese dato no puede venir de un modelo.

## D-13 · `@theme inline`

**Decisión.** Los colores del DS se exponen a Tailwind con `@theme inline` (variables de runtime que cambian con el tema). Las familias tipográficas se definen directo en `@theme` con su valor final, sin `--font-sans: var(--font-sans)`, que es una referencia circular. Ver DS v1.1 §9.3.

---

## Evals pendientes (se corren al iniciar la fase 6, antes de cablear producción)

**E-01 · LLM.** 20 fotos reales de bolsas (10 buenas, 10 difíciles: poca luz, letra pequeña, bolsas metálicas) + 10 fichas para narrativa. Métricas: campos extraídos correctos, campos inventados (debe ser 0), costo y latencia por llamada. Se corre con Haiku 5.5 y GPT-6 Luna. Gana el que no invente; si empatan, el más barato.

**E-02 · Búsqueda.** 10 cafés reales (al menos 5 de tostadores ecuatorianos). Métricas: ¿encontró la web oficial del tostador?, ¿encontró la finca o el productor?, fuentes basura por consulta. Se corre con Exa y Perplexity Search.

---

## D-14 · Figma como fuente visual

**Contexto.** George rediseñó Home y el Brew Mode en Figma (archivo `bloom`, sección `7:12`) después de que Claude Code ejecutara la fase 1 con el DS v1.1.
**Decisión.** Figma manda en layout, jerarquía, composición y copy de pantalla. `bloom-design-system.md` v1.2 manda en tokens, accesibilidad, voz y comportamiento. Un valor de Figma que no existe como token no se hardcodea: se usa el token más cercano y se anota aquí como PENDIENTE.
**Consecuencias.** Claude Code lee los frames con el MCP de Figma antes de construir cada pantalla (mapa de nodos en DS §12). Lo construido en la fase 1 se actualiza a v1.2 (prompt 3 del kickoff).

## D-15 · Home orientada a uso y navegación renombrada

**Decisión.** Home muestra: hero del café habitual con ilustración del método; Stock total + "N cafés en stock"; brews del mes; uso por método (V60 y AeroPress, con % del mes). Se quitan los tiles Tueste y Última taza. Nav: **Inicio · Stock · Hacer café · Diario · Setup** ("Mis cafés" → Stock, "Lab" → Diario).
**Por qué.** Prioriza lo que George mira al abrir la app: cuánto café le queda y cómo lo está preparando.
**Consecuencias.** El modelo de datos necesita agregados mensuales por método (consulta sobre `brew_sessions`, sin tabla nueva). La señal "la app aprendió de tu última taza" necesita otro lugar (P-04).

## D-16 · Anatomía del paso con tiempo

**Decisión.** Patrón canónico = Figma 05: barra `brew` (meta a la izquierda, tiempo total centrado, ✕ a la derecha); progreso y título centrados; anillo de 300 px sin ticks, con "Vierte hasta" encima del número; tiempo restante en crema bajo el anillo; `InfoList` con Propósito / Técnica / Después; pausa centrada.
**Consecuencias.** Pausado, Fin y Salir usan la misma barra aunque en Figma aún tengan la anterior.

## D-17 · El último paso lo terminas tú

**Decisión.** Decantación, presión y extracción no avanzan solas: botón **"Terminar brew"**. El resumen se titula "Tu café está listo", muestra el tiempo total y café/agua/temperatura, y su CTA es **"Evaluar receta"**.
**Por qué.** El tiempo real de caída es el dato que más dice de la molienda; "Terminar brew" y "Evaluar receta" siguen la regla verbo + objeto.
**Actualización (George, 30 nov y 1 dic 2026).** El resumen ofrece **"Servir taza"** (principal, abre "Sirve en 3 tiempos"; no aparece en espresso) y **"Evaluar taza"** (secundario; principal en espresso), y una **✕** arriba que cierra y deja la evaluación pendiente (reemplaza "Más tarde"). La pausa también tiene ✕, que abre "¿Salir del brew?". Sigue el orden de la spec P-15 §6.1.
**Actualización P-16 (4 dic 2026, P-61).** Si después del último paso con tiempo siguen pasos `post` (dilución de AeroPress), ese paso dice **"Listo"**: detiene el reloj y ese es el tiempo total del brew. Los pasos post se avanzan con "Listo" y el último dice **"Terminar brew"**. Las recetas sin pasos post no cambian.

---

> D-18 a D-25 vienen de la spec P-15 (`docs/P-15-recetas-autor-sifon-servicio.md` §10, 29 nov 2026). Texto tal cual.

## D-18 · Recetas de autor

Nuevo origen de receta `autor`: nombre obligatorio, autor y trazabilidad 👁 Personal. Es una plantilla por método, se prepara tal cual (sin ajuste por tueste ni perfil salvo "Adaptar", que crea una versión ~ derivada) y solo cambia cuando el usuario la edita (versión nueva). El aprendizaje por café crea versiones de ese café que derivan de la plantilla. Por qué: George investiga y firma sus recetas; el motor no debe reescribirlas en silencio.

## D-19 · Receta predefinida por método ("Recomendado")

`meta.defaultRecipeByMethod`; en la UI se llama "Recomendado" y es la receta original, adaptable según el perfil. V60 → Simpo Brew (receta de autor de George: 15 g, 240 g, 1:16, 92 °C, 15 clicks, bloom 45 g hasta 0:45, vierte hasta 150 g, pausa 20 s, vierte hasta 240 g, termina antes de 2:00). La base V60 de product §9 sigue como una receta más. R0: historial del café → Recomendado → base.

## D-20 · Recetas de Kasuya y del video en el seed

Método 4:6 (5 vertidos, bloom de 50 g, WBrC 2016, ✓ Kurasu/Hario) y Multi-Pour (10 vertidos, 2026, ✓ con el video de Lance Hedrick revisado por George). La receta del video compartido por George (16 g / 240 g, 5 vertidos) entra como `encontrada`, sin autor hasta tener el enlace. Entran a `bloom_seed_champions.json` v1.2 bajo la fila de Kasuya y a `recipes.seed.json` v2 con `origin: 'campeon'`. Se preparan tal cual (D-18).

## D-21 · Sifón japonés entra al MVP

`Method` suma `sifon`; `StepType` suma `stir` (con `count`). Dos recetas: Blue Bottle (predefinida) y Hario 2 tazas. Se permiten `tempC`, totales y el `endS` del último paso en `null` cuando la fuente no los publica. Setup: fuente de calor, filtro, termómetro. Sale del backlog V2 de product §23.

## D-22 · Agua total y mezcla de agua

Mezclas de George por cálculo: Dasani 89/11 y Splendor 97/3 con Tesalia. La vista previa y el primer paso muestran cuánto calentar (extracción + enjuague y precalentado + tazas + margen) y cuánto de cada agua. Las mezclas guardan la composición publicada por fuente, con estado; si falta un dato la mezcla es "no calculable" y se pide medir. Splendor y Dasani no son bases equivalentes (P-15 §1.1). Los usos distintos de la extracción son valores editables sin fuente.

## D-23 · Servicio en tiempos

Tras "Terminar brew", la pantalla "Sirve en 3 tiempos" (mínimo 3, máximo 10 min) indica ml y temperatura ideal por tiempo: min 1 → 40 ml a ~70 °C, min 4 → 70 ml a ~67 °C, min 7 → 70 ml a ~64 °C, para 1 persona y taza de 78 ml; la jarra no limita (UC Davis 2022, doc de agua, reglamento WBrC). Los minutos son estimación de modelo (~) y el termómetro manda. "Evaluar receta" pasa después del servicio. No aplica a espresso.

## D-24 · Seed de recetas v2

`recipes.seed.json` v2 con `origin`, `name`, `author`, `retired`, `waterSources`, `waterBlends`, `waterPlanDefaults`, `servingDefaults`, `setupDefaults` y `defaultRecipeByMethod`. Dexie v2 con migración que no borra datos. *(En el repo es Dexie **v3** y `_meta.version` "3": ver choques C y D abajo.)*

## D-25 · Un solo tiempo por paso en pantalla

La vista previa y Brew Mode muestran el momento de inicio de cada paso ("0:45 · Vierte hasta 150 g") y una sola meta ("Termina antes de 2:00" = `totalMaxS`). Las ventanas `[startS, endS]` y `totalMinS` siguen en los datos para la máquina de estados (S-04) y para "En la ventana objetivo", pero no se muestran como rangos. Por qué: George encontró confusos los rangos.

---

> D-26 a D-29 vienen de la spec P-16 (`docs/P-16-implementos-y-cafe.md` §5, 4 dic 2026). Texto tal cual.

## D-26 · Implementos por receta, sin bloquear

Cada receta guarda sus implementos con fuente: cafetera, filtro, accesorios, medición, molino y agua del autor. Si al usuario le falta uno, la app avisa ("ya no es la receta original") y deja preparar. No sugiere sustitutos sin fuente. Molino distinto: muestra la referencia del autor, no convierte clicks.

## D-27 · Los implementos se ven desde el inicio y en todo Brew Mode

Aviso en vista previa y Ver receta ("Esta receta usa Melodrip"), sección Implementos al final de Ver receta, "Ten a mano" en el primer paso de preparación y chip "Con Melodrip" en cada paso donde se usa. Nuevo `phase: "post"` para pasos de preparación después del último paso con tiempo (dilución de AeroPress): el reloj se detiene y avanza con "Listo".

## D-28 · Café del autor, sin inferencias

"Para qué café" muestra solo lo que la fuente dice: el café con el que el autor la preparó, guías de tueste del autor y su nota. Sin fuente, la sección no aparece. Nivel de tueste solo si la fuente lo da. Una recomendación futura de café o tueste exige comparación investigada y citada.

## D-29 · Campeones de AeroPress jugables

Stanica 2024, Némo Pop 2025, Tay Wipvasutt 2023, Jibbi Little 2022 y van Bunnik 2019 (adaptación) entran al seed como recetas `campeon`, con implementos y café del autor. Tiempos no publicados = convención declarada en `assumptions`.

## D-30 · Café primero (P-17, 12 dic 2026)

Hacer café = Café → Perfil → Configuración → Receta → Brew Mode → Cata. El café puede venir del stock o describirse sin registrarlo (tueste obligatorio; proceso, variedad, altura y días opcionales).

## D-31 · Motor de recetas v2

`bloom-motor-de-recetas.md` v1.0 reemplaza a P-14.1 §11: el tueste fija la temperatura; proceso, altura o variedad y frescura suman deltas con topes de ±4 °C y ±6 clics. Cada regla lleva su evidencia y la receta muestra un sello (base sólida, base media, experimental). Lo que el usuario declara de su café es observado por él; D-28 sigue aplicando al café del autor de una receta. Código: `src/lib/recipe-engine.ts`, copia exacta de `docs/recipe-engine.P-17.ts` (un test lo verifica byte a byte). El motor P-14.1 queda en cuarentena (`*.legacy.ts`) solo para la pantalla vieja de Hacer café hasta el bloque B, y se borra en el bloque D (P-74).

## D-32 · Configuración = cafetera + filtro

Clics base por configuración. Los datos sin fuente propia (AeroPress con papel, V60 con papel) se marcan provisionales hasta calibrar.

## D-33 · Seis perfiles, una palanca

Equilibrio y redondez (fusionados), Claridad y ligereza, Dulzor, Floral o frutal, Cuerpo, Intensidad. El perfil nunca toca temperatura ni molienda: mueve la ratio, el reparto 4:6 o la 2.ª fase del Switch, o solo cambia la configuración recomendada.

## D-34 · Recomendación de configuración

Orden: versión ⭐ de este café → preferencia del perfil (con fuente) → última usada → resto de tu equipo. Muestra 2 y deja elegir cualquiera.

## D-35 · Receta calculada como punto de partida

R0: historial de este café + configuración + perfil → receta del motor v2. Las recetas de autor y de campeón van en "Otras recetas", tal cual.

## D-36 · Cata en 3 temperaturas

Caliente (62–70 °C), tibio (52–60 °C), al enfriarse (40–48 °C). Un diagnóstico en ≥ 2 momentos genera un cambio; en uno solo, una pista. Diagnósticos opuestos no cambian nada y preguntan.

## D-37 · Agua

Predeterminada: Splendor 65 % + Acqua Panna 35 %. Alternativas: Splendor 90/10, Dasani + Panna (46/54 y 54/46), Splendor + concentrado de Epsom (952/48, pendiente). Tesalia se retira de los selectores. El agua no mueve parámetros; se guarda en cada taza y cuenta como el cambio de esa taza.

**Bloque C (George, 14 dic: "Apruebo el plan").** Seed v3 de agua en `docs/recipes.seed.v3.water.delta.json` (el build lo aplica después del delta P-16). Solo dos mezclas activas: **Splendor + Panna** (650/350, predeterminada, dureza ~50,9 · alcalinidad 52–54) y **Splendor + Epsom** (952 + 48 g de concentrado, ~68,6 · 32–34). Splendor 90/10 y Dasani + Panna no entran (recomendación aceptada con el plan). Tesalia y las mezclas `simpo-*` quedan `retired` (no se borran). Dasani queda inferida con aviso de sodio ~100 mg/L. Toda receta con agua del hervidor (seed y motor) usa la mezcla de hoy o, si no, la predeterminada; el espresso no. Si una taza usó otra mezcla que la taza evaluada anterior de la receta, la evaluación no propone otro ajuste y lo dice (`waterChange` en `evaluateBrew`). Floral o frutal con la predeterminada muestra el aviso de alcalinidad (P-17 §7.2). Sin frames de Figma: componentes del DS + `TODO(ds-pendiente): P-48`.

## D-38 · Método primero y bloqueo sin palanca

El flujo principal es café → perfil → configuración. Hay un flujo secundario "Elegir método primero" que lleva a la misma receta. Un perfil sin palanca en una configuración se bloquea (Floral o frutal fuera de V60; Cuerpo con papel) y Bloom sugiere configuraciones que sí sirven.

## D-39 · Equipo final (12 dic 2026)

Molino único: 1Zpresso K-Ultra; el molino anterior sale de toda la app (George, 12 dic). Configuraciones: V60 papel, V60 Able Kone, V60 cerámico papel, Switch papel, AeroPress papel, AeroPress disco, AeroPress Go papel, Sifón tela. Melodrip y Bookoo Themis Ultra se mantienen.

Consecuencias en el bloque A:
- Setup guarda `grinder = { presetId: 'k-ultra', name, offsetZero }`. Cualquier molino guardado antes se lee como K-Ultra con cero 0; los clics viejos **no se convierten**.
- Rangos del K-Ultra en Mi equipo: los de `bloom-motor-de-recetas.md` §3.1, en clics desde el cero de fábrica. El aprendizaje de la fase 4 mueve 3 clics por paso dentro de 43–126; el medio paso son 2 clics (regla 4 del motor: ,5 se redondea alejándose de cero).
- Las recetas seed que traían clics del molino anterior (Simpo Brew, bases V60, AeroPress y Espresso) muestran el descriptor del autor sin número (P-71). El JSON del seed no cambia: lo hace la capa `seed-copy.ts` (v4).
- Mi equipo: las 8 configuraciones con su interruptor y sus clics base, y la Bookoo. Se guardan en `meta.brewKit`, solo en el teléfono (como P-58).

## Choques de P-17 con el código (resueltos por George, 12 dic 2026)

| # | Choque | Decisión |
|---|---|---|
| 1 | Falta `bloom-motor-de-recetas.md` | George lo compartió; el `.ts` manda donde el texto no alcanza |
| 2 | Dos motores a la vez | Un solo motor vigente (v2). Lo que no es del motor (ebullición local, `clampTempC`, `roundWater`, frescura) vive en `src/lib/recipe-math.ts` sin duplicados; la frescura sale de `freshnessRow` del motor. El P-14.1 queda en `*.legacy.ts` solo para la pantalla vieja hasta el bloque B |
| 3 | Nombre del test viejo | `tests/unit/recipe-engine.legacy.test.ts`; `recipe-engine.test.ts` corre los 212 chequeos de `check.P-17.ts` |
| 4a | Variedad: texto libre vs 11 opciones del motor | **Campo nuevo** `varietyId` (11 opciones + "No sé"); el texto queda como nota. La migración lo llena desde el texto solo si nombra exactamente una variedad |
| 4b | Proceso "Otro" no existe en el motor | **"Otro" = sin dato** (`null`), que en pantalla se llama **"Sin registro"** (George, 12 dic). Entran los 5 procesos nuevos y el tueste "Ligero (muy claro)" |
| 5 | Migración de Supabase | Se prueba en local con `test:cloud`; al Supabase real solo con respaldo y OK de George (P-75) |
| 6 | Molino | K-Ultra para todo (D-39) |

---

## PENDIENTES (necesitan aprobación de George)

| # | Tema | Situación en Figma | Propuesta | Mientras tanto, Claude Code… |
|---|---|---|---|---|
| P-01 | Qué es **Diario** | Ítem de nav deshabilitado | Definir contenido. Si es el historial de brews y evaluaciones, el modelo de datos ya lo soporta | Lo deja deshabilitado con `aria-label` |
| P-02 | **"Blooming" vs "Bloom"** | El paso dice "Blooming"; la vista previa, "Bloom" | Un solo nombre: "Bloom" | Usa "Bloom" en ambos y deja `TODO(ds-pendiente): P-02` |
| P-03 | **Crema en la barra del tile V60** (✅ resuelto 4 nov) | V60 en crema, AeroPress en blanco | Ambas en `--text-1`: crema solo significa "ahora" | Usa `--text-1` |
| P-04 | **Señal de aprendizaje en Home** | Se quitó "Última taza / V2 lista" | Subtítulo del hero: "V60 · V4 lista · +0,5 °C" cuando hay propuesta | Implementa el subtítulo estándar y deja el estado listo para P-04 |
| P-05 | **Datos del brew en el resumen** | Se quitaron "En tiempo" y "Stock: 145 → 130 g" | Línea `caption` bajo el tiempo: "En tiempo · meta 2:40 – 3:00" (+ stock desde fase 5) | Implementa Figma; deja el slot preparado |
| P-06 | **Estado "últimos 3 s"** | El frame 06 repite Bloom con datos mezclados | Línea de tiempo restante: "Cambia en 3 s" + vibración corta | Implementa la propuesta (es comportamiento, no estética) |
| P-07 | **Propósito de la decantación en verde mono** | Quedó con el estilo de "En la ventana objetivo" | Propósito en `body-lg` blanco como en los demás pasos; "En la ventana objetivo" como línea de estado | Implementa la propuesta (consistencia de `InfoList`) |
| P-08 | **Assets raster** | Logo `bloom` e `image 4` (fila de datos del Fin) son imágenes | Exportar logo e ilustraciones como SVG; la fila de datos es `StatRow` en código | Usa SVG si está en `src/assets/`; si no, placeholder con `TODO` |

Correcciones aplicadas sin pedir aprobación, porque son errores y no decisiones de diseño:
- Eyebrow del hero a 11 px (Figma: 8,8 px, bajo el mínimo legible).
- "vertir 45 gr" → "vierte 45 g".
- Label "PRIMER VERTIDO" junto al propósito del bloom → "PROPÓSITO".
- "Agua a" (cortado) → "Temp." en el resumen.
- Stock bajo en `ListRow`: además del color, ícono de alerta.
- Estrella sola del hero con `aria-label="Receta bloqueada"`.

Claude Code agrega aquí cualquier contradicción nueva que encuentre.

### Pendientes agregados por Claude Code (3 nov 2026)

Los pendientes P-09 a P-16 venían del log v1.0 (antes numerados P-01 a P-08, hallados al escribir el SDD y en la fase 1) y se renumeran para no chocar con la tabla de arriba. P-17 a P-19 salen de comparar Figma con el DS v1.2.

| # | Tema | Qué choca | Propuesta | Mientras tanto, Claude Code… | Bloquea |
|---|---|---|---|---|---|
| P-09 | **Hex en manifest PWA** (✅ resuelto, ver abajo) | DS §9.4 pide 0 hex fuera de `tokens.css`; `theme_color`/`background_color` del manifest necesitan literales | Script que lee `--bg` de `tokens.css` al construir | No crea el manifest | Fase 2 |
| P-10 | **Fuentes del seed de campeones** | D-12 habla de fuentes oficiales; las filas WBrC 2016–2025 citan `grokipedia.com` y las WBC 2019–2025, `en.wikipedia.org` | George reemplaza las URL por wcc.coffee u otra fuente primaria | No toca el seed | Fase 7 |
| P-11 | **`stock_adjustments` y FKs** | Tech §4 dice que el ajuste manual es "un evento más", pero §3 no tiene tabla; un FK ignora RLS | Tabla `stock_adjustments`, FKs compuestas `(id, user_id)` (SDD §3.6) | Nada hasta la fase 5 | Fase 5 |
| P-12 | **Rutas medidas por Lighthouse** | DS §9.4 pide Home, Brew Mode y Perfil de café; en la fase 1 solo existe `/ds` | Medir cada ruta cuando exista | Mide `/ds` | No |
| P-13 | **Propósitos de AeroPress** (✅ resuelto, ver abajo) | Product §8–9 no define el propósito de "Vertido principal", "Espera" ni "Presiona" | George escribe los 3 textos | Los deja `null` y `InfoList` omite la fila | No |
| P-14 | **Tablas numéricas del motor de recetas** (✅ reemplazada por P-14.1, 4 nov) | Product §11 da dirección y límites, no valores por objetivo, tueste, proceso, variedad, altitud ni agua | Claude propone valores en el plan de la fase 3 y George confirma | Nada hasta la fase 3 | Fase 3 |
| P-15 | **Tema claro sin `--danger`/`--warning`** | Con los valores del tema oscuro no llegan a 4,5:1 sobre `#FAFAF7` (axe lo marca) | Agregar ambos tokens al tema claro del DS | El e2e del tema claro omite solo `color-contrast` | Antes de activar "Automático" |
| P-16 | **`eslint-plugin-jsx-a11y` y ESLint 10** | El plugin declara peer `eslint ≤ 9`; instalarlo suelto falla | Usar el que trae `eslint-config-next` (hecho) o fijar ESLint 9 | Usa el de `eslint-config-next` | No |
| P-17 | **Ícono de Diario** (✅ resuelto 4 nov) | Figma 01 usa el matraz (`flask-conical`) de Lab; DS §2.8 dice `notebook` | `notebook`: Diario ya no es Lab | Usa `notebook` | No |
| P-18 | **Colores sobre el sheet claro** | Figma 09 usa un botón "Oscuro" y un verde "success-light" que no existen como variante de `Button` ni como token | Dentro de una superficie inversa los tokens semánticos se invierten (`.inverse-scope`), así `primary` se ve oscuro y `--success` usa `green-700` | Usa `.inverse-scope` en `BrewSummarySheet` | No |
| P-20 | **Ventanas de la receta V60** | Figma 02 muestra ventanas contiguas (Bloom 0:00–0:45, Primer vertido 0:45–1:30, Segundo 1:30–2:10, Final 2:10–2:40, Decantación 2:40–3:00); product §9 da 0:00–0:40, 0:45–1:10, 1:30–1:50, 2:10–2:30 y "hasta 3:00" con huecos entre pasos | ✅ **Resuelto por George (3 nov 2026): mandan las ventanas de product §9.** Figma 02 debe actualizar los textos de `StepRow` | Seed y `/ds` usan product §9; entre ventanas se mantiene el estado "Siguiente en N s" (SDD S-04) | No (resuelto) |
| P-21 | **Tamaños de Figma sin token** | Botón xl con texto de 18 px; gramos de `ListRow` en mono 14 px; barras con radio 2 y 4 px; orb de pausa de 180 px (DS: 160); columna de `InfoList` de 52 px, donde "PROPÓSITO" no cabe (se usa 72 px) | Agregar tokens o ajustar Figma a `button` 16, `body` 15 y `radius-xs/2` | Usa el token más cercano con `TODO(ds-pendiente): P-21` | No |
| P-22 | **`StepTimeline` sin barra ni número** | DS §3.20 pide número de paso y barra vertical de 1,5 px; Figma 02 (`StepRow`) usa filas de 56 px con divisor, sin barra ni número | Actualizar DS §3.20 a la anatomía de Figma | Sigue Figma (D-14) | No |
| P-23 | **Serwist con Turbopack** (✅ resuelto, ver abajo) | Tech §1 pide `@serwist/next`, que según su documentación es solo para webpack; Next 16.4 compila con Turbopack por defecto (visto en la fase 1) | Usar `@serwist/turbopack` 9.5.13 (+ `esbuild` 0.28.2 como dependencia de desarrollo), que sirve el service worker desde un route handler. Alternativa: mantener `@serwist/next` y compilar con `next build --webpack` | Nada hasta la aprobación | Fase 2 |
| P-24 | **PWA en el teléfono necesita HTTPS** (✅ resuelto, ver abajo) | El service worker y la instalación solo funcionan en contexto seguro (HTTPS o `localhost`); `http://192.168.1.104` no sirve para la prueba de 7 días | Desplegar en Vercel (Hobby) con la URL protegida; alternativa: depurar por USB con `chrome://inspect` (reenvío de puerto a `localhost`) | Nada hasta la aprobación | Cierre de la fase 2 |
| P-25 | **Inventario antes del backend** (✅ resuelto, ver abajo) | Figma 01 muestra Stock y gramos en "Cafés recientes"; tech §0 pone bolsas y stock en la fase 5 | Inventario local en IndexedDB desde la fase 3; la fase 5 lo sincroniza | Nada hasta la aprobación | Fase 3 |
| P-26 | **R5 mueve hasta 2 variables; P-14.1 pide una** (✅ resuelto 5 nov) | Product §10.3 R5: nivel 1–2 con síntomas → hasta 2 cambios. P-14.1 principio 1: un cambio por taza, porque con dos R6 no sabe cuál falló (lo escribe para la primera taza, pero el argumento vale igual para R5) | (a) dejar R5 como está; (b) **recomendado:** R5 también con 1 cambio (el del primer síntoma) y el segundo síntoma queda como pista | Implementa product §10.3 (2 cambios); pasar a (b) es una constante | Fase 4 |
| P-27 | **Tabla de diagnóstico §10.2 en espresso y AeroPress** (✅ resuelto 5 nov) | La tabla está escrita para filtrado: el espresso no tiene bloom ni vertidos y "±10 g de agua" sobre 36 g es un 28 %; el seed de AeroPress ya agita en sus dos vertidos; "agua ≥ 2 × dosis" bloquea cualquier shot más corto | Bloom y agitación no aplican en espresso (pasa a la candidata 2); agitación solo en V60; en espresso el paso de agua = 10 % de la bebida en taza (medio paso 5 %), igual que el paso relativo de P-14.1, y la bebida queda entre 1:1,5 y 1:3 | Implementa la propuesta (`adjust-tables.ts`) | Fase 4 |
| P-29 | **Figma de la spec P-15** (spec P-15 §10, su P-23) | Sin frames de la vista previa con agua total, la pantalla de servicio ni el CTA "Servir en 3 tiempos" | Dibujar los frames | Construye con componentes existentes y deja `TODO(ds-pendiente): P-29` (incluye el modo `action` de `TimerRing` para "Agita 10 veces") | P-15a/b |
| P-30 | **Íconos nuevos** (spec P-15 §10, su P-24) | El seed v2 usa `glass-water`, `flame` y `rotate-cw`, que no están en DS §2.8 | Agregarlos a DS §2.8 | Los usa con `TODO(ds-pendiente): P-30` | P-15a |
| P-31 | **SVG del sifón** (spec P-15 §10, su P-25) | `MethodIllustration` y el tile del Home no tienen dibujo de sifón | Exportar el SVG | Placeholder punteado | P-15a |
| P-32 | **Diagnóstico post-brew del sifón** (spec P-15 §10, su P-26) | La tabla §10.2 no tiene variables de sifón (tiempo de infusión, molienda) | Definir la fila | Sin ajuste automático para sifón | Fase 4 |
| P-33 | **`ProgressDots` con 13 pasos** (spec P-15 §10, su P-27) | Multi-Pour tiene 13 pasos y los puntos no caben | Mostrar "Paso 5 de 13" sin puntos | Hecho: más de 10 pasos → texto (`StepProgress`) | P-15a |
| P-28 | **"Intensidad" como objetivo visible** (✅ resuelto 5 nov) | P-14.1 agrega el objetivo técnico `intensidad` (product §11 "Más intensidad") y deja a George decidir si se muestra | Mostrarlo en "¿Cómo quieres la taza?" como "Más intensidad" | Solo se alcanza con "Para alguien más · Intenso" | Fase 4 |
| P-19 | **Sección de componentes de Figma desactualizada** | `6:2` todavía muestra "Mis cafés", "Lab · PRONTO" y `ListRow` con `StockMeter` | Actualizar `6:2` a v1.2 | Sigue el DS v1.2 y el frame 01 | No |

### Ajustes de George y P-15b/c (30 nov 2026)

| # | Tema | Qué se hizo | Estado |
|---|---|---|---|
| P-34 | **"Adaptar" (P-15c ítem 13)** | Necesita los perfiles de P-14.2, que no están integrados (choque H). "Recomendado" funciona; "Adaptar" no se construyó | Abierto: espera P-14.2 o tu decisión |
| P-35 | **Textos que estorban** | Se quitaron: "Se prepara tal cual…" con su trazabilidad (paso 4 de Hacer café), "Desde el primer vertido…", "Lo que no es la receta…" y "La pantalla se mantiene encendida…" (vista previa). Se mantiene "La fuente no publica un tiempo total…" solo cuando la receta no tiene meta (explica el "—") | ✅ George |
| P-36 | **Preparación en un paso y propósitos** | En V60 la preparación es un solo paso (Simpo Brew unía 2), con los mismos textos y números, una línea por acción. Cada paso con tiempo de las 9 recetas tiene un propósito que explica el porqué, sin prometer sabor; los efectos que vienen de un autor se citan como suyos ("según Kasuya"). Vive en la capa `seed-copy.ts` (v2), que también llega a las copias por café; el JSON del seed no cambia | ✅ George · revisa los textos |
| P-37 | **"¿Qué receta preparas?"** | Rediseño de George: "Recomendado:" con la receta y "Otras recetas" en la misma fila; debajo, los objetivos | ✅ George |
| P-38 | **Mezclas de agua editables** (P-15c ítem 15) | En Setup → Agua se edita el % de la base de cada mezcla (Tesalia es el resto) y los gramos del plan de agua por método. Crear mezclas con otras aguas queda para cuando haya más fuentes en el seed | Parcial |
| ~~P-39~~ | **Molino para sifón** (obsoleto por D-39: el K-Ultra tiene rango de sifón) | El LEBURRY no publica rango de sifón. "Calibrar" en Setup parte de tu punto de V60 y lo dice en pantalla; no es un dato del fabricante | ✅ Por defecto |
| P-42 | **Menos ruido antes de preparar** (George, 1 dic) | La meta ya no va como titular: en la vista previa cierra la tabla de pasos ("Tiempo total · antes de 2:00") y en Hacer café es una fila de la tabla ("Tiempo total máximo"). La card de agua lleva el rótulo y el total en una fila. El primer paso de preparación muestra todo en tabla (agua a calentar, reparto de la mezcla, temperatura, café, molienda) y debajo las acciones, una por fila; en Simpo Brew el texto quedó solo con acciones (los números salen de params, iguales al seed). En "Quedó bien" se agregó "Sin modificaciones", que guarda la taza sin ajuste | ✅ George |
| P-43 | **Versiones sin fin y ajustes que se repiten** (George, 1 dic) | Ver § "P-43 · propuesta" abajo. Toca product §10.3 y el criterio de "listo" de la fase 4 (V1 → V2 revertida → V3 ⭐) | Abierto: espera tu OK |
| P-41 | **"Sirve en 3 tiempos" más simple** (George, 1 dic) | La pantalla muestra solo: aroma ("Huele ahora, apenas sirves."), y en cada tiempo los ml, "Ideal para tomar: ~X °C", la temperatura estimada de jarra y taza, la cuenta regresiva y "Servido". Se quitaron los porqués (World Brewers Cup, UC Davis), "Observa:" y las notas (Newton, taza caliente, café estimado, lo que queda en la jarra). `servingPlan()` sigue igual: solo cambia lo que se muestra | ✅ George |
| P-40 | **Dónde se guarda** | Lo servido va en `brew_sessions.serving` (migración SQL 3). Termómetro, taza, sifón, autor, agua y "Recomendado" propio van en el Setup (se sincroniza). "Base de hoy" sigue solo en el teléfono | ✅ Por defecto |

### P-16 · Implementos y café del autor (4 dic 2026)

P-44…P-50 son los PENDIENTES de la spec P-16 §5 (allá P-28…P-34, renumerados: P-51). P-51…P-63 son choques de P-16 con el código real; cada uno dice qué hace la app mientras tanto. Ningún número ni texto de las recetas, del catálogo ni del delta cambió.

| # | Tema | Qué pasa / mientras tanto | Estado |
|---|---|---|---|
| ~~P-44~~ | Molino: Leburry de 38 niveles con tabla del fabricante (P-28 de P-16) | Mi equipo muestra la tabla y su fuente | ✅ Cerrado (George, 4 dic) |
| ~~P-45~~ | Kasuya 4:6: se queda "V60" (P-29 de P-16) | Archivo de campeones v1.3: `dripper` = "Hario V60" | ✅ Cerrado (George, 4 dic) |
| ~~P-46~~ | Sifón Blue Bottle: filtro de tela (P-30 de P-16) | En el delta | ✅ Cerrado (George, 4 dic) |
| P-47 | Multi-Pour: "a 96 °C no para tuestes oscuros" sin fuente identificada (P-31 de P-16) | No se muestra (D-28): `coffeeFitView()` devuelve null | Abierto |
| P-48 | Figma no tiene frames para el aviso inicial, Implementos, Café del autor, el chip de paso ni Mi equipo (P-32 de P-16) | Compuestos con Banner, TrustBadge, SegmentedControl, TextField y filas de tabla, con `TODO(ds-pendiente): P-48`. El chip de paso usa el aspecto de `Chip` en solo lectura (no es un botón) | Abierto |
| ~~P-49~~ | Equipo de George (P-33 de P-16) | `userGearDefaults` del delta: es lo que ve Mi equipo sin guardar nada | ✅ Cerrado (George, 4 dic) |
| ~~P-50~~ | (Obsoleto por D-39: la base Espresso ya no muestra clicks) Base Espresso pide 8 clicks; en el Leburry eso es rango Moka (6–10), no Espresso (0–5) (P-34 de P-16) | Ver receta muestra el aviso; no cambia el número. Tu calibración en la máquina decide | Abierto |
| P-51 | **Numeración.** P-16 §5 usa P-28…P-34, que ya existían aquí (P-28…P-43) | Entran como P-44…P-50, en el mismo orden y citando su número original. D-26…D-29 tal cual | ✅ Por defecto |
| P-52 | **Falso positivo de `validateRecipe()`.** El paso `aero-prep` de la base AeroPress dice "más fino que V60" (compara la molienda) y la validación lo lee como un Hario V60 que falta | `scripts/seed-known-issues.ts` lo salta con el mensaje exacto; el test sobre el seed real falla si aparece otro issue o si el texto cambia. Opciones: (a) dejarlo así, (b) cambiar el texto del seed, (c) que la validación ignore comparaciones. Recomiendo (a) | Abierto |
| P-53 | **Vigente y URLs @1.** `recommendedRecipe`, `systemRecipe` y "Otras recetas" tomaban la primera versión del seed; `/brew-mode/simpo-brew@1` abría la @1, sin implementos | Todo usa la vigente (`latestVersion`). Una URL @1 abre la vigente (mismos params) y un brew a medias de una @1 se retoma en ella. Las @1 siguen en el seed y en Dexie para los brews que las usan. `_meta.version` pasa de "3" a "2.2" (lo fija `applyDelta`; solo se compara por igualdad, así que el teléfono recarga las recetas una vez) | ✅ Por defecto |
| P-54 | **Copias por café y versiones ajustadas no traen implementos** (copian solo params, choque J de P-15) | `equipmentFor()` sigue `parentVersionId` hasta la seed y usa la vigente. Una V1 del motor usa los implementos de la base del sistema del método, sin café del autor. Una receta tuya sin padre seed no muestra implementos | ✅ Por defecto |
| P-55 | **"paleta" en la capa de textos.** `seed-copy.ts` (P-13/P-27) dice "Remueve el café con la paleta" en la base AeroPress y su @2 no trae `paleta` | La validación corre sobre el JSON crudo (0 issues). No hay chip de paleta en la base AeroPress. Tú decides: agregar la paleta a su equipo o cambiar el texto | Abierto |
| ~~P-56~~ | (Obsoleto por D-39) **Dos datos del mismo molino.** El preset `LEBURRY_38` del motor (espresso 1–5, V60 10–20, AeroPress 8–14 *inferido*) no coincide con la tarjeta del fabricante (0–5 / 6–10 / 11–20 / 21–28 / 29–38) | Mi equipo y `grinderNote()` usan la tarjeta; el motor no cambia. Recomiendo alinear el preset a la tarjeta: espresso 0–5 y V60 11–20 | Abierto |
| P-57 | **Termómetro duplicado.** Setup › Servicio tiene "Tengo termómetro" (P-15b) y Mi equipo trae `termometro` | Una sola verdad: el ítem de Mi equipo lee y escribe `setup.thermometer`. El filtro del sifón (`setup.siphon.filter`) queda aparte. Nota del delta: "sin termómetro, pero puede medir la temperatura" | ✅ Por defecto |
| P-58 | **Mi equipo no se sincroniza.** Va en `meta.userGear`, solo en el teléfono (P-40 dice que el Setup sí se sincroniza) | Queda local. Sincronizarlo con `profiles.setup` necesita tu OK | Abierto |
| P-59 | **Servir en 3 tiempos con dilución.** `planFor` estimaba la bebida con `waterG` (100 g) y la taza real es la del bypass (130–170 g) | Si hay `bypass`, la bebida es el punto medio de `bypass.targetTotalG` (dato del seed) y sigue marcada como estimada. Si pesas la jarra, manda la báscula. `servingPlan()` no cambia | ✅ Por defecto |
| P-60 | **Agua total sin la dilución.** El plan de agua no suma el agua del bypass | El cálculo no cambia; la vista previa dice "Al final, dilución: …" con el texto del seed bajo el agua total | Abierto |
| P-61 | **Último paso con pasos post.** D-17 dice "Terminar brew" en el último paso; P-16 dice que el reloj se detiene y se avanza con "Listo" | Ese paso dice "Listo" y fija el tiempo del brew; los post avanzan con "Listo" y el último dice "Terminar brew" (actualización en D-17). Se guarda y se retoma en el paso post | ✅ Por defecto |
| P-62 | **WAC 2021 · Tuomas Merikanto** está en el archivo de campeones pero no en el delta | En la v1.3 su fila queda con `equipment` y `coffee` en null y una nota. No se inventa | Abierto |
| P-64 | **Las @2 del seed corren la numeración de tus versiones.** La @2 solo agrega implementos (mismos params), pero ocupa el número 2: en la base V60 el resumen dice "Usar V3 la próxima vez / Mantener V2" y el primer ajuste es V3. Choca con el criterio de "listo" de la fase 4 (V1 → V2 revertida → V3, product §10.3); el e2e `fase-4.spec.ts` falla por eso | Opciones: (a) aceptar la numeración (V2 → V3 → V4) y ajustar el e2e; (b) que la pantalla cuente desde la original (la seed vigente se ve como V1 y tus ajustes desde V2), sin tocar los datos. Recomendé (b). **George eligió (a) (4 dic):** la numeración sigue (en la base V60, V2 → V3 revertida → V4) y `fase-4.spec.ts` se ajustó a esos números; la lógica del motor no cambia | ✅ George |
| P-63 | **Pasos de campeones AeroPress sin propósito.** El delta no trae `purpose` (la fuente no lo publica) y la regla de P-36 pedía uno en cada paso con tiempo | Brew Mode muestra solo Técnica y Después. El test de propósitos quedó para las recetas de P-15. Escribir propósitos necesita fuente y tu OK | Abierto |

### P-17 · Café primero y motor v2 (12 dic 2026)

P-65…P-71 son los PENDIENTES de la spec P-17 §11 (allá P-35…P-41; renumerados porque esos números ya existían aquí). P-72…P-79 son choques del bloque A con el código real; cada uno dice qué hace la app mientras tanto. P-81…P-84 son del bloque B (13 dic). Ningún número del motor, del agua ni del seed cambió.

| # | Tema | Qué pasa / mientras tanto | Estado |
|---|---|---|---|
| P-65 | Calibrar el cero del K-Ultra | `offsetZero = 0`; se ajusta en Setup → Molino | Abierto |
| P-66 | Able Kone: sin regla única en las fuentes (P-17 §5.1b) | Parte de tu 1.0.0 y ajusta por drenaje con `ableKoneGrindHint` | Abierto |
| P-67 | Capacidad máxima de agua de tu AeroPress Go | Aviso en la receta | Abierto |
| ~~P-68~~ | Plantilla Switch (Kasuya híbrido) con tiempos y fuente | **Bloque B (George, 13 dic: "el Hario Switch debe existir como método"):** `switch` es método de la app (Dexie, sync y SQL ya lo aceptaban desde la migración 4). Los parámetros son los del motor: 1.ª fase por tueste (85–96 °C), 2.ª fase a 70 °C, 0.8.0 de base, ratio 1:14–1:16, 280 g. Brew Mode: Prepara + **un solo paso con tiempo que terminas tú**, con las metas abiertas escaladas de 60 + 60 g por cada 280 g ("Abierta 60 g + 60 g; cerrar; resto a 70 °C; 10 s; abrir", técnica del motor). **Falta de George:** el segundo en que empieza cada fase (vertido 1, vertido 2, cierre, apertura) y la fuente, para partirlo en pasos | Abierto |
| P-68 (cierre) | **George, 14 dic:** plantilla Kasuya híbrido en el seed (`kasuya-switch-hibrido@1`, delta v2.2 + catálogo `switch`), 20 g / 280 g, metas 60 / 120 / 280: 0:00 bloom 60 g a 93 °C abierta · 0:30 hasta 120 g abierta · ~1:00 baja el agua a 70 °C (sin cantidad: ninguna fuente la publica) · 1:15 cierra y vierte hasta 280 g a 70 °C · ~1:45 abre · drena hasta ~3:00. totalMinS 180, totalMaxS 185. Pasos de válvula como `wait`. Fuente: "Kasuya, híbrido, vía Honest Coffee Guide, Outpost y Homegrounds; tiempos conciliados (INF)"; Homegrounds dice 75 °C sobre la mezcla ya enfriada (anotado en `assumptions`). El motor escala metas y temperaturas a la receta de hoy | ✅ Cargada (14 dic). Ver P-102 |
| P-69 | Figma: "Describe tu café", rejilla de 6 perfiles, tarjeta de configuración, sello de confianza, cata por momento | Componentes existentes + `TODO(ds-pendiente): P-69` | Abierto |
| P-70 | Reemplazar filas INF con tus datos (Kopi Luwak, Gayo, nitrógeno, variedades nuevas, frescura > 15 días) | Se muestran como experimental | Abierto |
| P-71 | Simpo Brew y recetas con clics del molino anterior: tu punto en K-Ultra | **Simpo (George, 12 dic: "sugerencia para molienda media en V60"):** 73 clicks = 0.7.3, los clics base del motor para V60 con papel, marcado "Sugerido en K-Ultra… provisional". Las bases V60 (media-fina), AeroPress y Espresso siguen con el descriptor sin número: no hay dato para su descriptor | Parcial · faltan las bases |
| P-72 | **Textos del motor con ⭐ y 👁.** `recipe-engine.ts` es copia exacta y trae emojis en comentarios y en el motivo de la recomendación | `check:copy` exceptúa ese archivo. La pantalla del bloque B debe traducir ⭐ a ícono antes de mostrar el motivo | Abierto |
| P-73 | **El aprendizaje no puede mover la molienda en las bases del seed.** Sin clics (P-71) la fase 4 solo prueba temperatura; tras "peor" propone volver sin otra variable. El e2e de la fase 4 queda V2 → V3 revertida → V2 ⭐; el V1 → V2 revertida → V3 con molienda lo cubre `evaluation-db.test.ts` con una receta del motor (73 → 71 clics) | Se resuelve con P-71. El texto "Ya probamos las dos variables" no es exacto cuando la molienda no estaba disponible | Abierto |
| ~~P-74~~ | **Motor P-14.1 en cuarentena.** Hacer café (objetivos), Home y la ficha del café todavía lo usan | **Bloque B:** Hacer café, Home y la ficha ya usan el motor v2. El legado solo queda en `library-db` (`saveEngineVersion`, `findActiveVersion`), sus tests y el título de recetas viejas de la ficha; se borra en el bloque D | Por defecto ✅ Bloque D (14 dic): borrado. La ficha nombra los objetivos viejos con un mapa propio; las pruebas usan una V1 fija (`tests/fixtures/engine-p14-v1.json`) |
| ~~P-75~~ | **Migración `20261212120000_p17_motor_v2.sql`** (aplicada al Supabase real el 12 dic, con respaldo previo y OK de George; antes del despliegue). El teléfono, tras su migración local, sube `variety_id`, procesos nuevos, "ligero" y "switch"; la base de producción todavía los rechaza | **No desplegar el bloque A antes de aplicarla.** Orden: respaldo en `supabase/backups/` → tu OK → aplicar → desplegar | ✅ Aplicada (George, 12 dic) |
| P-76 | **K-Ultra sin dato de espresso.** El motor no tiene configuración de espresso y `bloom-motor-de-recetas.md` no da rango | La base Espresso muestra el descriptor sin número; el motor viejo devuelve clicks `null` para espresso | Abierto |
| P-77 | **"(tabla del fabricante)"** en la nota del molino de `recipe-equipment.ts` (copia exacta de P-16): con el K-Ultra los rangos vienen de la guía de bloom-motor §3.1, no de una tarjeta del fabricante | Sin cambio (archivo de copia exacta). Propuesta: "(rango de la guía)" | Abierto |
| P-78 | **Mi equipo (configuraciones y Bookoo) no sincroniza** | En `meta.brewKit`, solo en el teléfono, como P-58 | Abierto |
| P-80 | **V60 en K-Ultra: 73 o 75.** El motor usa 73 (centro del rango, provisional); el manual del K-Ultra que trajo George (`docs/k-ultra-manual.md`, slide 3) sugiere empezar en 7.5 (usuarios 7.0–8.5) | Simpo y Mi equipo usan 73 para que haya un solo número. Cambiar a 75 es tocar `BASE_CLICKS` del motor (copia exacta): necesita tu OK | Abierto |
| P-81 | **Sugerencia de perfil por notas del tostador (P-14.2).** El documento P-14.2 no está en el repo y los cafés no guardan notas | **No se construye** (George, 13 dic) | Cerrado |
| P-82 | **Otras recetas.** Las recetas de autor, campeón y referencia, y el espresso, salen de Hacer café y viven en `/hacer-cafe/otras` (la pantalla de P-15 sin objetivos), tal cual y con "Esta receta no se ajusta a tu café". Se llega desde "Tu receta" (con el café y el método) y desde "¿Qué café?" | Por defecto |
| P-83 | **Café del stock sin tueste.** Un café sin tueste no tiene receta del motor: "Tu café para esta taza" lo pide antes de seguir; en Home, el café habitual sin tueste ni versión deja la tarjeta vacía | Por defecto |
| P-84 | **R0 de una V1 sin evaluar.** §6.4 dice "versión ⭐ o la mejor calificada": una V1 que no evaluaste no cuenta y el motor la recalcula con los datos de hoy (versión siguiente). En "Tu receta" puedes alternar entre tu versión y la calculada hoy | Por defecto |
| P-85 | **Revisión de George del bloque B en el teléfono (13 dic)** | (1) Otras recetas: solo Implementos; sin nota del molino del autor, aviso de rango ni agua del autor. (2) "Tu café" sale una sola vez: lo que completas se guarda en la ficha y un café con tueste salta ese paso (antes era "solo para esta taza", §3 A). (3) Configuración: "Métodos recomendados", solo las 2 recomendadas; las bloqueadas no se listan y lo demás preparable es "Sugerencia experimental" con el perfil donde rinde mejor. (4) Tu receta: título "café · variedad con perfil …", agua con desglose del hervidor, vertidos con sus tiempos (cerrados), palanca del 4:6 en palabras e Implementos; atrás y "Salir" antes de empezar el tiempo vuelven a la receta. (5) Brew Mode sin vista previa: el aviso de implementos y el desglose del agua (con "Base de hoy") pasan a "Preparando la magia", que suma el ratio y quita la nota de clicks. (6) Último paso con tiempo máximo: el anillo cuenta lo que falta para retirar el filtro; sin "+m:ss sobre la meta" (cierra P-05 en el Brew Mode). (7) Servir: "Servicio" y ✕ en una fila, sin "Desde que terminaste" ni la temperatura estimada; cascada en línea de tiempo | Hecho (George, 13 dic) |
| P-86 | **Segunda ronda de George (13 dic)** | Una sola sugerencia experimental; "Filtro: … para tu <método>"; nombres "Hario V60" y "Hario Switch" y la razón propia de cada recomendada (antes todas repetían la frase del perfil); sin sello de confianza en Tu receta; "No evaluar" en el aviso del Home; "Agregar café nuevo" como botón; desglose abierto con fondo; "Preparemos tu café" | Hecho (George, 13 dic) |
| P-87 | Validar rangos y pesos por perfil con tazas reales (≥ 10 evaluaciones). Era el P-42 de la spec P-18: renumerado porque P-42…P-49 ya existían | Todo se rotula "~ Hipótesis de Bloom" |
| P-88 | Figma: escala de 5, chips con ayuda, radar con bandas y tabla, tarjeta de resultado, "Cata pendiente", detalle de defectos (era P-43 de la spec) | Componentes del DS + `TODO(ds-pendiente): P-88` |
| P-89 | `plano`: product §10.2 dice subextraído; bloom-motor §6 y P-17 dicen sobreextraído (era P-44) | Se usa P-17 (sobreextraído) |
| P-90 | Medir el tiempo real de la evaluación, hipótesis ≤ 2:30 (era P-45) | `review.durationMs` local |
| P-91 | Léxico notas del tostador → familias (era P-46) | No se construye |
| P-92 | Opinión del invitado frente a la del barista (era P-47) | No se construye |
| P-93 | Leer la norma SCA-104 completa (era P-48) | Se cita el formulario |
| P-94 | Uniformidad entre tazas repetidas (era P-49) | No se construye |
| ~~P-95~~ | `review` y `legacySymptoms` en Supabase: migración SQL 5 (`20261214120000_p18_brew_review.sql`, columnas `review` jsonb y `legacy_symptoms` text[]) | ✅ Aplicada al Supabase real el 14 dic, con respaldo `supabase/backups/2026-12-14-antes-de-p18-*` y OK de George; `test:cloud` 28/28 antes |
| P-96 | Los brews de antes tenían una sola evaluación sin momento: sus chips mapeados se anotan en "caliente". Con D-49 la cata nueva va en "al_enfriarse"; el diagnóstico lee todos los momentos, así que los brews viejos siguen leyéndose igual | Así en la migración Dexie v5; `symptoms` no se toca |
| ~~P-97~~ | El propósito del bloom en el seed dice "mejora el dulzor" | ✅ George (14 dic): el texto se queda. check-copy sigue sin revisar el seed y exime /ds |
| ~~P-98~~ | P-18 §5.1 pide el sello de la receta en el resultado | ✅ George (14 dic): sin sello |
| P-99 | El bloque D de P-17 no existía: R1–R8 leía los 9 chips. Puente: diagnoseTasting → clave de diagnóstico (subextraido, sobreextraido, falta_fuerza, sobra_fuerza) → R1–R8 con su tabla (molienda 1 paso = 3 clics, o temperatura sin clics). La nota decide la regla (R4 medio paso con "Quedó bien", R5 con 1–2, R3 con 4) | Implementado así |
| ~~P-100~~ | D-37 ("si cambió el agua no propongas otro cambio") no aplica aún: el agua llega en el bloque C | ✅ Bloque C (14 dic): `evaluateBrew` compara la mezcla con la taza evaluada anterior; si cambió, no propone ajuste (ni revertir ni desbloquear) y dice "ese fue el cambio de esta taza" |
| P-101 | Lighthouse a11y ≥ 95 en las 3 pantallas: lhci solo corre sobre /ds | axe WCAG 2 AA en el e2e de las 3 pantallas, sin hallazgos |
| ~~P-102~~ | Switch: el motor decía "cerrar; resto a 70 °C; **10 s**; abrir" y la plantilla de George abre a ~1:45 (30 s después de cerrar a 1:15) | ✅ Decidido por Claude con el OK de George (14 dic: "decídelo tú"): opción (b). La frase del motor pasa a "~30 s cerrada", igual en `docs/recipe-engine.P-17.ts` y en la copia `src/lib/recipe-engine.ts`. Brew Mode sigue con la plantilla |
| P-103 | Recetas sin perfil (autor, campeón, bases): el Paso 3 no puede comparar | George (14 dic): se les asignará perfil cuando se trabajen y se guarden. Hoy: "Tu perfil quedó registrado" |
| ~~P-104~~ | **Alcalinidad de Splendor + Epsom.** `agua-splendor-epsom.md` da 34–41 (Splendor) y 32–39 (mezcla), que no cuadran con HCO₃ × 0,82 | ✅ George (14 dic): el bicarbonato es el de su doc de agua: Splendor 41–44 mg/L (laboratorios y FWS), mezcla con Epsom 39–42. Es lo que ya usa el seed v3 (HCO₃ 41, alternativa 44). La alcalinidad sale de la fórmula del mismo doc (× 0,8202): Splendor 34–36, Splendor + Epsom 32–34, Splendor + Panna 52–54. Sin cambio de números |
| P-105 | **Setup ya no edita el % de cada mezcla** (P-38). El paso de % era de las mezclas con Tesalia; las dos nuevas tienen proporciones de George (650/350 y 952/48) | Setup → Agua muestra la mezcla de hoy, la composición por litro y los minerales. `blendBasePct` sigue en el código, sin pantalla. Si George quiere ajustar proporciones, se vuelve a mostrar |
| P-107 | **Able Kone: drenaje vs cata.** `ableKoneGrindHint` (motor v2) y R1–R8 pueden pedir cambios distintos en la misma taza, y solo hay uno por taza | George (14 dic, plan del bloque D): **manda el drenaje**. Con `v60-able`, el Paso 2 pregunta el tiempo total (propone el del brew) y si rebalsó; si la pista pide ±3 clics es la propuesta (R5, nunca automática); en la meta no hay cambio. La cata se muestra como texto. La Bookoo (P-19) reemplazará la pregunta del tiempo |
| P-106 | **Dureza con decimal.** Splendor + Epsom da 68,56 ppm (P-17 dice ~68; redondear daría 69) | Setup muestra la dureza con un decimal (~50,9 y ~68,6); la alcalinidad en ppm enteros |
| P-79 | **Dos vocabularios de evidencia.** El motor v2 usa SCA/CAMP/FAB/TUYO/TOST/COM/INF; agua y servicio siguen con mecanica/medida/heuristica/hipotesis (`recipe-math.ts`) | Conviven hasta el bloque C (agua) | Abierto |

### P-19 · Bookoo Themis Mini: spike (15 dic 2026)
Datos de George con la báscula (`docs/hardware/bookoo-mini-spike.md`, trazas en `tests/fixtures/scale/`). Ninguno contradice P-19.

| P | Tema | Resultado |
|---|---|---|
| ~~P-110~~ | Bytes del signo de peso y caudal | ✅ Medido: `0x2B` = +, `0x2D` = −; ningún otro valor en 8 560 paquetes. `SIGN_MAP` queda igual |
| ~~P-111~~ | Frecuencia real y `STALE_MS` | ✅ ~10,8 Hz (mediana 93 ms, p95 116 ms). `STALE_MS` queda en 3 s (con pantalla bloqueada hubo un hueco de 738 ms) |
| ~~P-112~~ | `standby`: ¿duración o cuenta regresiva? | ✅ Es la duración configurada (300 = 30 min, no baja en 343 s). El comando `autoOff` no tuvo efecto: Bloom no lo envía ni restaura; Setup solo muestra el valor leído |
| P-113 | Calibrar `tolG`, `leadS`, `minDropG` | Parcial: `minDropG = 40` validado (el retiro del gotero se detecta en el 4:6). Vertidos de 6–15 g/s. `tolG` y `leadS` siguen en `TARGET_DEFAULTS` hasta los 3 brews reales del bloque C |
| ~~P-114~~ | ¿La Mini expone el firmware? | ✅ No. Campo manual en Setup; sin firmware declarado no se envía `keepAwake` ni `shutdown` (D-54) |
| ~~P-115~~ | ¿`FF12` notifica eventos `0x0D`? | ✅ No llegó ninguno en 8 trazas. Se registran y se ignoran |
| ~~P-116~~ | Nombre anunciado | ✅ `BOOKOO_SC <serie>`. El filtro por prefijo `BOOKOO` funciona; el nombre no distingue Mini de Ultra, el modelo sale de Setup |

**Bloque B · conexión (15 dic 2026, sin commit).** Lo que se decidió al construirlo:

| P | Tema | Cómo quedó |
|---|---|---|
| P-117 | Sin Figma para el chip de báscula, la hoja de conexión, la sección Báscula de Setup, el indicador en la barra del brew ni la vibración de pérdida/vuelta | Compuestos con Chip, IconButton, BottomSheet, Banner, SegmentedControl y TextField + `TODO(ds-pendiente): P-117`. Vibración provisional: pérdida `[200, 100, 200]`, vuelta `[40]` |
| P-118 | El prompt dice "báscula simulada solo en desarrollo", pero las e2e del bloque C corren sobre un build de producción | Se activa con `?scale=fake` en desarrollo o con `NEXT_PUBLIC_SCALE_FAKE=1` (lo pone `playwright.config.ts`). En Vercel no existe la variable: nunca se carga (George aprobó el plan, 15 dic) |
| P-119 | `commandSupport` permite `autoOff`, pero en el spike no tuvo efecto (P-112) | `scale-service.ts` nunca lo envía (`NEVER_SENT`). E-20 se revisa en el bloque C |

**Bloque C · Brew Mode con báscula (15 dic 2026).** George rediseñó el anillo (tres zonas: instrucción · peso real · "de 50"; debajo solo el tiempo) y pidió construirlo, probarlo y pasarlo a producción. Lo que se decidió al construirlo:

| P | Tema | Cómo quedó |
|---|---|---|
| P-117 | (amplía) Sin token para el anillo grueso de "Para" ni color propio para su etiqueta | Anillo al doble de `--stroke-progress`, etiqueta en `t-title` + ícono `Hand`, sin fondo. George escribió "P-57" en su documento, pero P-57 ya es el termómetro: se registra aquí |
| P-120 | "Más lento" (`pourPace`) compara el caudal con la ventana del paso, que en V60, AeroPress y sifón incluye la espera (50 g en 45 s; se vierten en ~10 s): con la traza del spike salía en cada vertido | Solo espresso (la ventana es la extracción). Para los demás métodos falta un dato de caudal de vertido con fuente; George decide |
| P-121 | Tara: el prompt pedía avisar a los 1,5 s con "Reintentar / Seguir sin tara"; George pidió que todo pase desde la app | Tara (`01`) al tocar Listo y tara + timer (`07`) al terminar la cuenta 3-2-1. Bloom muestra 0 desde el primer instante: si la báscula no confirma en 4 s (el spike vio 3,4 s), Bloom resta el peso él mismo (tara de software) y lo guarda en `scale.tare` |
| P-122 | E-20 (autoapagado a 30 min y restaurar) | No se envía nunca (P-119). Mantener despierta solo con firmware declarado V1.4.2 o superior, cada 60 s |
| P-123 | Retiro del gotero durante el brew | Se detecta (V60 y Switch, desde el último paso con tiempo), se anuncia a lectores de pantalla y sale en el resumen. En pantalla no se agrega texto: debajo del anillo solo va el tiempo |
| P-124 | Paso 14 de P-17 (Able Kone): proponer el tiempo total con el retiro del gotero | Solo se guarda `dripperRemovedAtS`. La pregunta del tiempo no se construye sin OK de George |

### P-43 · propuesta: una receta original y un solo ajuste tuyo (abierto, 1 dic 2026)

**Qué choca.** Hoy cada propuesta aceptada crea una versión nueva (V2, V3, V4…) y la pantalla dice "Usar V3 la próxima vez / Mantener V2", que no se entiende. Además, si una taza sale "muy ácido" otra vez después de subir la temperatura y no salió *peor*, R4/R5 vuelven a subirla medio grado o un grado: el motor insiste en la misma variable hasta topar el límite del método, sin preguntarse si el cambio sirvió.

**Propuesta (lógica, sin código todavía).**
1. **Dos recetas como máximo por café y receta:** la *original* (seed, autor o motor), que nunca cambia, y **tu ajuste**, una sola copia que acumula los cambios que aceptas. Las versiones siguen en la base como historial, pero en pantalla no se habla de V2 o V3: se ve "Original" y "Tu ajuste", y el historial como una lista de cambios ("1 dic · 92 → 92,5 °C por muy ácido"). "Volver a la original" siempre está disponible. Al bloquear ⭐, se bloquea tu ajuste.
2. **Cada cambio es una prueba**, y la taza siguiente la juzga con el mismo síntoma:
   - El síntoma desaparece o la calificación sube → el cambio se queda.
   - Mismo síntoma y la calificación mejoró → va en la dirección correcta: un paso más de la misma variable.
   - Mismo síntoma y la calificación igual o peor → el cambio no sirvió: se deshace y se prueba la **otra** variable de la tabla (para muy ácido: molienda más fina en vez de más temperatura).
   - Síntoma contrario (muy ácido → muy amargo) → te pasaste: se vuelve a la mitad del camino y esa variable queda **calibrada**; no se vuelve a mover.
3. **Tope por variable:** como máximo 2 pasos completos de distancia de la original (±2 °C, ±2 pasos de molienda, ±20 g de agua). Al llegar, esa variable no se mueve más.
4. **Si ya no queda qué probar** (las dos variables del síntoma calibradas o en el tope), Bloom deja de proponer: "Con esta receta ya probamos temperatura y molienda. Si sigue ácido, puede ser el café (días desde el tueste) o el agua."
5. **"Quedó bien" con un síntoma** (nivel 3) se anota como pista y solo propone un cambio si el mismo síntoma se repite en la taza siguiente, como ya pasa con "Muy rica". Una sola taza no basta para mover una receta que quedó bien. "No me gustó" y "Le falta algo" proponen en la primera taza.
6. **Comparar con la original:** si después de 2 tazas tu ajuste promedia peor que la original, se propone volver a la original.
7. **Textos:** "Probar 92,5 °C en la próxima taza" / "Dejarla como está", y debajo "Tu receta original no cambia".

**Qué falta decidir.** (a) Un ajuste por café y receta (recomendado), o uno por receta sin importar el café. (b) Los topes de 2 pasos. (c) Si "Quedó bien" debe esperar 2 tazas (recomendado). (d) Los datos de prueba con V2/V3 en el teléfono se convierten: la última versión vigente pasa a ser "tu ajuste" y las demás quedan como historial. Cambia product §10.3 y el criterio de "listo" de la fase 4, que habla de V1 → V2 revertida → V3 ⭐. No hace falta migración SQL: las filas de `recipe_versions` se conservan.

### Resueltos por George (3 nov 2026, arranque de la fase 2)

| # | Resolución |
|---|---|
| P-09 | Los colores del manifest salen de `tokens.css` (el manifest lee `--bg` al compilar). Si hace falta un color nuevo, se suma a `tokens.css` dentro de la misma gama; nunca un literal suelto. |
| P-13 | Textos de propósito de AeroPress escritos por Claude a partir de guías públicas ([CoffeeGeek · inverted](https://coffeegeek.com/guides/aeropress-inverted-brew-method-how-to/), [Honest Coffee Guide](https://honestcoffeeguide.com/brew-recipes/basic-inverted-aeropress-recipe/), [The Barn](https://thebarn.de/blogs/the-barn-blog/aeropress)). Quedan en `recipes.seed.json`; George los valida en el uso real. |
| P-23 | `@serwist/turbopack` 9.5.13 + `esbuild` 0.28.2. Sin `--webpack`: el build queda en el bundler por defecto de Next 16 para escalar sin fricción. |
| P-24 | La app se publica en Vercel; George compra un dominio. Mientras tanto se usa la URL de Vercel. |
| P-08 (parcial) | El ícono de la app y el wordmark del Home salen del logo PNG de George (`logo bloom`), recortados y con fondo transparente. Sigue pendiente el SVG. |
| Fase 2 | "Tu café habitual": "Prepara tu primer café" hasta el primer brew; luego, la última receta usada. Sonido fuera de la fase 2. Sin Sentry. |

### Resueltos por George (4 nov 2026, arranque de la fase 3)

| # | Resolución |
|---|---|
| P-03 | La barra del tile de método **no usa crema**. Usa otro color del DS: el método más usado en `--text-1`, el segundo en `--text-2`. Crema sigue reservado a "ahora" (DS §2.1). |
| P-17 | Diario usa su propio ícono (`notebook`, DS §2.8), no el matraz de Lab. |
| P-25 | **Inventario local adelantado a la fase 3.** Bolsas, gramos y alertas (D-09) viven en IndexedDB desde la fase 3: el tile Stock, los gramos de "Cafés recientes" y el descuento por brew funcionan sin backend. En la fase 5 el mismo modelo se sube a Supabase (`bags`, `stock_adjustments`, vista `bag_stock`) con la sync idempotente; no cambia la lógica. |
| Fase 3 | Arranca en paralelo a los 7 días de uso de la fase 2 (que se cierra con su checklist). Las pantallas sin frame en Figma ("Tengo un café nuevo", Stock, perfil de café, Hacer café, Setup) las diseña Claude con componentes y patrones del DS. |
| Home | El contenido de Figma 01 es demo: "Tu café habitual" lo elige el sistema (regla en SDD §5.9), nunca un nombre fijo. |
| Molino (reemplazado por D-39) | George usaba un **LEBURRY** eléctrico de muelas cónicas, **38 posiciones** (1 = más fina). Rangos del fabricante (descripción del producto): espresso 1–5, moka 5–10, pour-over 10–20, prensa francesa 20–28, cold brew 28–38. AeroPress no aparece: se infiere entre moka y pour-over (8–14, `inferido`). [Ficha en Amazon](https://www.amazon.com/dp/B0D6QY9KFC) · [descripción con rangos](https://pacifiko.com/compras-en-linea/leburry-burr-coffee-grinder-portable-espresso-grinder-with-stainless-steel-conical-mill-for-travel-camping-cordless-rechargeable-electric-coffee-bean-grinders-with-38-adjustable-grind-settings-color-black&pid=ZDFiOGNhYm). |
| P-08 | El logo SVG se pide al final del proyecto; mientras tanto sigue el PNG recortado. |

### Resueltos por George (4–5 nov 2026, arranque de la fase 4)

| # | Resolución |
|---|---|
| P-14 | **Reemplazada por P-14.1**, entregada por George (`recipe-mapping.P-14.1.ts`, en `docs/Update 3-11/`, carpeta local fuera del repo) y copiada tal cual a `src/features/recipes/engine-tables.ts` (solo se quitó `PROCESS_TEMP_ADJUST`, que el archivo pedía quitar en fase 4). Resumen abajo. |
| Fase 4 | Aprobada ("Vamos con la siguiente fase", 4 nov). Corre mientras sigue la prueba de 7 días de la fase 2 y la prueba en el teléfono de la fase 3. |

### Resueltos por George (5 nov 2026, cierre de la fase 4)

| # | Resolución |
|---|---|
| P-26 | **Un cambio por taza y nada cambia sin aprobación.** "No quiero que se cambien las recetas sin que se apruebe; con dos tazas ya se puede evaluar." R5 propone un solo cambio (el del primer síntoma con candidata posible). Revertir (R6) también se aprueba: "Usar V3 la próxima vez" · "Volver a V1" · "Seguir con V2". R1 deja de elegir sola por promedio: usa la bloqueada o, si no hay, la versión vigente (la más nueva que no revertiste). Ajusta product §10.3 R1, R5 y R6. |
| P-27 | Espresso sin bloom ni agitación: confirmado. AeroPress sí ajusta el bloom. Toda técnica dice qué se mueve y cómo: V60 "gira suavemente el dripper", AeroPress "remueve el café con la paleta", y "sin girar el dripper ni remover el café" para quieto. Se reescribieron los textos del seed de recetas (v2) y de product §9. La agitación como ajuste sigue solo en V60. |
| P-28 | "Intensidad" (y objetivos parecidos) **no** va en la lista principal de objetivos: se usa en "Para alguien más · Intenso" y, más adelante, en Lab/Diario. |

### Resueltos por George (6 nov 2026, arranque de la fase 5)

| # | Resolución |
|---|---|
| Fase 5 | Aprobada ("vamos con la fase 5"). Proyecto Supabase `sedzxryrkljrzosadfid`; Docker Desktop para la base local de pruebas; sitio `https://www.bloomcoffe.com`. |
| Cuenta | **Opcional.** La app funciona igual sin cuenta y sin conexión; entrar sube lo que ya tienes en el teléfono. Entrada por enlace al correo (sirve con Gmail). "Continuar con Google" queda listo y se activa cuando haya credenciales OAuth de Google Cloud. |
| S-19 | **Modelo del sync** (aplica tech §3–4 con un ajuste): cada fila se identifica por `(user_id, id)`, con el id que genera el teléfono. Así, reenviar la misma fila no la duplica (cumple la función de `client_uuid`) y las FKs compuestas no pueden apuntar a filas de otro usuario (P-11). Las recetas base que usas se guardan como copia tuya (`v60-base-v1`), con su estado de bloqueo. Gana el cambio más reciente con un trigger `keep_newest`. Fuera de esta migración: `research_sources`, `usage_counters`, `champion_refs` y el bucket `bag-photos` (fases 6–7). |

### Choques de la spec P-15 con el código real (resueltos por George, 29 nov 2026)

Al integrar la spec P-15 (que no revisó el repo) aparecieron estos choques. George aprobó el plan P-15a con estas resoluciones.

| # | Choque | Resolución |
|---|---|---|
| A | `check.P-15.ts` no estaba en la carpeta al planificar | George lo dejó en `29-11/`. Copiado a `docs/` y portado a Vitest (`tests/unit/water-and-serving.test.ts`): **369 chequeos, 0 fallas**, importando desde `src/lib/water-and-serving.ts`. Además, tests propios de invariantes y de los números de §4.2 y §6.3 |
| B | La spec numera P-15 y P-23…P-27, ya usados en este log | El documento se cita como "spec P-15 (29 nov)"; sus pendientes entran como **P-29…P-33**. D-18…D-25 sin cambios |
| C | Dexie ya estaba en v2 (fase 3) | La migración de la spec es **Dexie v3**: store `water` e índice `origin`. `retired` no se indexa porque IndexedDB no acepta booleanos como clave; se filtra en memoria |
| D | `SEED_VERSION` ya era "2" | `_meta.version` del seed sube a **"3"** (decisión de George). Es metadato: ninguna receta cambia (test lo verifica contra el archivo original) |
| E | Ids del seed v1 en brews, versiones ajustadas, Supabase y URLs | `v60-base-v1 → base-v60@1`, `aeropress-base-v1 → base-aeropress@1`, `espresso-base-v1 → base-espresso@1` (y los `recipeId`). En **Dexie v3** y en la **migración SQL 2**, en la misma transacción, sin filas huérfanas. Las URLs viejas siguen abriendo la receta (alias prerenderizado). Test local y en la nube |
| F | El seed v2 volvía a "agita" (antes de P-27), dejaba sin propósito pasos de AeroPress (P-13) y la base V60 prometía sabor ("mejora el dulzor", "da mayor claridad") | Capa de textos `src/lib/seed-copy.ts`: solo texto de las recetas base, nunca números. Los propósitos de Kasuya ("inclina la taza hacia el dulzor, según Kasuya") se dejaron porque citan al autor; revisar si se prefiere otra redacción |
| G | Hay backend (fase 5): Supabase rechazaba `sifon` y no conocía las columnas nuevas | Migración SQL 2 (`supabase/migrations/20261129230805_p15_recetas_v2.sql`): `method` acepta `sifon`, `recipe_versions` suma `origin`, `author`, `retired` y `serving`, `brew_sessions` suma `water_blend_id`; esquemas Zod del sync al día. Respaldo (`supabase db dump`) y OK de George antes de aplicarla al proyecto real |
| H | P-14.2 (perfiles) no está integrado | "Recomendado" va como primera opción en "¿Qué receta preparas?"; los objetivos siguen con P-14.1 sobre la base. "Adaptar" (P-15c) espera a P-14.2 |
| I | `baseRecipe` tomaba la primera seed del método y el sifón no tiene receta `sistema` | La base del motor es la receta `sistema`; para sifón, la Recomendado (Blue Bottle), con todas las reglas en BASE |
| J | Preparar una Recomendado con un café no descontaba stock y el aprendizaje habría tocado la plantilla | Se usa una copia del café (`recipeId` `<café>:<método>:<receta>`, hija de la plantilla, mismos parámetros). La plantilla no cambia (D-18) |

### P-14.1 · Tablas del motor de recetas (vigente)

Principios: un objetivo mueve **una** variable en la primera taza; cada regla declara su evidencia (`mecanica` · `medida` · `heuristica` · `hipotesis`); el ratio se mueve en % relativo; la altitud de **cultivo** no mueve la temperatura y la de **preparación** pone un techo físico (ebullición local) en métodos con hervidor abierto; ningún texto promete un sabor.

| Objetivo | V60 | AeroPress | Espresso |
|---|---|---|---|
| Equilibrado | base + tueste | base + tueste | base + tueste |
| Dulce | agua +6 % (medida) | agua +6 % (heurística) | sin cambio |
| Brillante | −1 °C (hipótesis, apagada) | −1 °C (hipótesis, apagada) | −1 °C (hipótesis, apagada) |
| Con cuerpo | agua −6 % (hipótesis, apagada) | agua −6 % (hipótesis, apagada) | bebida −10 % (heurística) |
| Más claridad | agua +6 % (heurística) | agua +6 % (heurística) | bebida +10 % (hipótesis, apagada) |
| Intensidad (vía "Intenso") | agua −6 % (mecánica) | agua −6 % (mecánica) | bebida −10 % (mecánica) |

Preferencia → objetivo: dulce → dulce · intenso → intensidad · floral → claridad · suave → dulce · sorpréndeme → equilibrado. Tueste → °C (heurística): claro +1 · medio 0 · medio-oscuro −1 · oscuro −2. Límites por método: V60 85–96 · AeroPress 80–96 · espresso 88–96 °C; techo por ebullición local en V60 y AeroPress (Quito ~90,5 °C). Ventana de tueste orientativa (nunca bloquea): filtrado 7–21 d, espresso 14–30 d. Cada V1 guarda `engineVersion: "P-14.1"`; una V1 de P-14 sin evaluar se regenera.

### P-14 · Propuesta de tablas del motor de recetas (histórico · reemplazada por P-14.1)

Valores iniciales escritos por Claude a partir de la dirección y los límites de product §11. Viven en un solo archivo (`src/features/recipes/engine-tables.ts`), cada fila tiene test y cambiar un número no toca la lógica. Si George no está de acuerdo con alguno, se cambia ahí.

**Objetivo de la taza** (máximo 2 variables por objetivo, product §11):

| Objetivo | Variable 1 | Variable 2 |
|---|---|---|
| Equilibrado | — | — |
| Dulce | +1 °C | molienda 1 paso más fina |
| Brillante | −1 °C | bloom 5 s más corto (V60, AeroPress); espresso solo temperatura |
| Con cuerpo | molienda 1 paso más gruesa (product §11, literal) | técnica: más agitación en los vertidos |
| Claridad máxima | ratio +1 (espresso +0,5) | técnica: vertidos lentos y al centro |
| Para alguien más | preferencia → objetivo: dulce→Dulce · intenso→Con cuerpo · floral→Brillante · suave→Equilibrado · sorpréndeme→Dulce (product §11: "dulzor prioritario") | |

**Ajustes por café** (se suman al objetivo; temperatura final acotada a 80–100 °C y redondeada a 0,5):

| Tabla | Valores |
|---|---|
| Tueste → °C | claro +1 · medio 0 · medio-oscuro −1 · oscuro −2 |
| Proceso → °C | lavado 0 · honey 0 · natural −1 · anaeróbico −1 · otro 0 |
| Altitud del cultivo → °C | ≥ 1800 m +1 · 1200–1799 m 0 · < 1200 m −1 |
| Días desde el tueste | filtrado: < 7 reposo · 7–21 ideal · > 21 pasado; espresso: < 14 · 14–30 · > 30. Solo aviso, no mueve números |
| Altitud donde preparas | el agua hierve a ≈ 100 − altitud/300 °C: la temperatura se limita a 1 °C bajo ese punto (física, no gusto) |
| Variedad · perfil de agua | **sin efecto en V1**: no hay datos confiables para una tabla; se guardan para fases futuras |

**Molienda** (reemplazado por D-39: K-Ultra, 3 clics por paso, 43–126)**:** con molino configurado, clicks = punto de partida del método (Setup) ± pasos del objetivo; en el LEBURRY 1 paso = 2 posiciones y el punto de partida es V60 15 · AeroPress 11 · espresso 3, acotado a 1–38. Sin molino, solo el descriptor ("media-fina, un poco más fina").
