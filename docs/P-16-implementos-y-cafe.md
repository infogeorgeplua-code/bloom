# P-16 · Implementos y café del autor en cada receta

Fecha: 4-dic-2026 · v1.1 (respuestas de George, 10:00) · Estado: **lista para Claude Code** (decisiones de George cerradas, §6)
Extiende P-15 (no lo reemplaza). Archivos en `docs/`:

| Archivo | Qué es | Estado |
|---|---|---|
| `recipes.seed.v2.2.delta.json` | Catálogo de 23 implementos, tu equipo, implementos y café de las 9 recetas actuales (como versiones @2) y **5 recetas nuevas de campeones de AeroPress** | Generado desde las páginas oficiales |
| `recipe-equipment.P-16.ts` | Lógica pura: estado de tu equipo, aviso inicial, chips de Brew Mode, café del autor, validación, fusión con el seed v2 | Compila en `strict` |
| `check.P-16.ts` | Chequeos para portar a Vitest | **254 pasan** |

Límite: no inspeccioné el código de la app. Los chequeos corren contra un stub del seed v2 con sus ids y los textos de pasos que nombran implementos; Claude Code debe correr la fusión contra el `recipes.seed.v2.json` real.

---

## 1. Qué encontré

1. **El esquema no tenía dónde guardar implementos.** Por eso la receta de George Stanica perdió el Melodrip, el filtro Aesir, el molino (C40 Mk4 con Red Clix, 58 clicks, 870 µm) y el agua (~85–90 ppm). Pasó lo mismo en las otras 4 recetas de campeones de AeroPress: Némo Pop tamiza a 200 µm, Jibbi Little muele en dos etapas y retira finos, Tay Wipvasutt usa un palillo chino.
2. **Las recetas de campeones de AeroPress no se podían preparar.** Solo vivían en `bloom_seed_champions.json`, no en el seed de recetas.
3. **Hay 3 datos en conflicto o sin confirmar** (§5, P-29 a P-31).

## 2. Qué cambia

### 2.1 Cada receta guarda sus implementos (`equipment`)

| Campo | Qué guarda |
|---|---|
| `items[]` | Cafetera, filtro, accesorios, medición, fuente de calor. Cada uno con `use` (**receta** = el autor lo usa · **opcional** = el autor dice que es opcional), los pasos donde se usa (`stepIds`), fuente y estado |
| `grinder` | Molino y ajuste **del autor**, con fuente |
| `water` | Agua del autor, con fuente |
| `notPublished` | Lo que la fuente no publica (filtro, molino, agua): así se distingue "no publicado" de "nos faltó" |
| `pending` | Datos por confirmar |

### 2.2 Café del autor (`coffeeFit`), sin inferencias (D-28)

- `authorCoffee`: el café con el que el autor preparó la receta (país, región, finca, proceso, variedad, altura, tostador, **nivel de tueste solo si la fuente lo dice**).
- `roastGuidance`: frases del autor o de la fuente sobre tueste. Hoy solo hay una: van Bunnik, "temperatura más baja con tuestes más oscuros".
- `authorNote`: por ejemplo Stanica: la hizo para ese café y ese tueste.
- **Sin fuente, no se muestra.** Ninguna fuente de las 14 recetas da el nivel de tueste del café usado, así que hoy la app no dice "para qué tueste" en ninguna. Solo podrá decirlo con una fuente nueva o con una comparación investigada y citada.

### 2.3 Tu equipo (Setup › Mi equipo)

Lo que dijiste: V60 con filtro de papel normal, **Melodrip**, AeroPress con **filtro Aesir**, **sifón con filtro de tela**, molino eléctrico **Leburry (38 niveles)**, máquina de espresso con tamper "y demás". **No tienes** tamiz ni termómetro (puedes medir la temperatura de otra forma). Lo demás queda **sin dato**: la app pregunta, no asume.

| Estado | Qué muestra |
|---|---|
| Lo tienes | ✓ "Lo tienes." |
| Variante | "Tienes Hario V60; la receta usa Hario V60 cerámico." |
| No lo tienes | "La receta original lo usa. Puedes prepararla sin él, pero ya no es la receta original." **Nunca bloquea** (D-26) |
| Sin dato | "¿Lo tienes? Márcalo en Mi equipo." |

**Molino Leburry:** la tarjeta del fabricante da rangos por método: Espresso 0–5, Moka 6–10, Pour over 11–20, Prensa francesa 21–28, Cold brew 29–38 (y empezar en 3 o 4 si el café no muele en 0). La app no convierte clicks de otros molinos (no hay micras por click). Usa la tarjeta solo cuando la receta fija la categoría:

| Receta | Categoría y por qué | Lo que ves |
|---|---|---|
| Simpo Brew, base V60, video 16/240 | Pour over (método) | "En tu Leburry: rango Pour over 11–20 (tabla del fabricante)…" |
| Kasuya 4:6 | Prensa francesa (el autor dice "como prensa francesa") | "rango Prensa francesa 21–28" |
| Base Espresso | Espresso (método) | Rango 0–5. **Aviso: el seed dice 8 clicks, fuera de ese rango** (P-34) |
| Multi-Pour, AeroPress, sifón | El autor no la fija o la tarjeta no tiene ese método | "Ajusta a tu Leburry. Referencia del autor: …" |

### 2.4 Dónde se ve

| Lugar | Qué |
|---|---|
| **Vista previa y Ver receta, arriba** | Aviso desde el inicio: "Esta receta usa Melodrip." (solo accesorios que el autor usa) |
| **Ver receta, abajo** | Sección **Implementos**: cada uno con su detalle, estado frente a tu equipo y, si tiene fuente, qué hace ("Dispersa el chorro del hervidor antes de que llegue al café, para reducir la agitación al verter"). Molino y agua del autor |
| **Ver receta, abajo** | Sección **Café del autor**, solo si hay datos con fuente. Con enlace a la fuente |
| **Brew Mode, primer paso de preparación** | "Ten a mano: Melodrip · Filtro Aesir." |
| **Brew Mode, cada paso** | Chip "Con Melodrip" en los pasos donde se usa, con su estado (✓ si lo tienes) |

### 2.5 Recetas nuevas: campeones de AeroPress

| Receta | Implementos clave | Café del autor |
|---|---|---|
| WAC 2024 · George Stanica | **Melodrip** en los dos vertidos, filtro Aesir, invertida | Etiopía Guji, Arsosala, lavado, heirloom, 1800–1900 m, Olisipo |
| WAC 2025 · Némo Pop | Flow Control Cap + 2 microfiltros, **tamiz 200 µm**, bypass de 70 g a 50 °C en la jarra | La fuente no lo da |
| WAC 2023 · Tay Wipvasutt | Palillo chino, dosis partida 16 g + 2 g | Kenia Nyeri, Karindundu (AB), lavado, Fieldwork |
| WAC 2022 · Jibbi Little | **Tamiz** (finos de 100–200 µm), dos molinos, refractómetro opcional | Colombia, Finca Juan Martín, natural, Striped Red Bourbon |
| WAC 2019 · van Bunnik (adaptación oficial) | Flow Control Cap | Solo guía de tueste |

Las marcas de tiempo que la fuente no da (fin de un vertido, fin de un revuelto) son convención de Bloom y están en `assumptions` de cada receta. La dilución final es un paso nuevo `phase: "post"` (D-27).

### 2.6 Validación (sin inferencias, a prueba de olvidos)

`validateRecipe()` rechaza:

- Un paso que nombra un implemento ("Melodrip", "tamiza", "Aesir", "Flow Control", "paleta"…) que no está en `equipment`. **Esto habría atrapado el caso Stanica.**
- Un accesorio de la receta que no aparece en ningún paso de Brew Mode.
- Un implemento sin fuente, o un `coffeeFit` sin fuente o marcado como inferido.
- Un paso `post` que no está al final.

`completeness()` marca **Incompleta** una receta de campeón o referente sin cafetera, filtro o molino, salvo que la fuente no lo publique. Hoy las 14 están completas.

## 3. Versiones

Ninguna receta @1 se toca (hay brews que las referencian). `applyDelta()` crea @2 de las 9 recetas actuales con los mismos `params` y `steps` + `equipment` + `coffeeFit`, y agrega las 5 nuevas como @1. La vigente es la de número más alto (`latestVersion`).

## 4. Para `bloom_seed_champions.json` v1.3

El archivo es curado a mano. **Aprobado por George (4-dic):** Claude Code lo aplica: en cada fila de `world_aeropress_championship` agregar `equipment` y `coffee` con los mismos datos y fuentes del delta, y en Kasuya 4:6 el gotero queda "Hario V60". Las filas existentes no cambian sus números.

## 5. Decisiones (para `bloom_decisions.md`)

> **D-26 · Implementos por receta, sin bloquear.** Cada receta guarda sus implementos con fuente: cafetera, filtro, accesorios, medición, molino y agua del autor. Si al usuario le falta uno, la app avisa ("ya no es la receta original") y deja preparar. No sugiere sustitutos sin fuente. Molino distinto: muestra la referencia del autor, no convierte clicks.

> **D-27 · Los implementos se ven desde el inicio y en todo Brew Mode.** Aviso en vista previa y Ver receta ("Esta receta usa Melodrip"), sección Implementos al final de Ver receta, "Ten a mano" en el primer paso de preparación y chip "Con Melodrip" en cada paso donde se usa. Nuevo `phase: "post"` para pasos de preparación después del último paso con tiempo (dilución de AeroPress): el reloj se detiene y avanza con "Listo".

> **D-28 · Café del autor, sin inferencias.** "Para qué café" muestra solo lo que la fuente dice: el café con el que el autor la preparó, guías de tueste del autor y su nota. Sin fuente, la sección no aparece. Nivel de tueste solo si la fuente lo da. Una recomendación futura de café o tueste exige comparación investigada y citada.

> **D-29 · Campeones de AeroPress jugables.** Stanica 2024, Némo Pop 2025, Tay Wipvasutt 2023, Jibbi Little 2022 y van Bunnik 2019 (adaptación) entran al seed como recetas `campeon`, con implementos y café del autor. Tiempos no publicados = convención declarada en `assumptions`.

PENDIENTES nuevos:

| # | Tema | Mientras tanto… |
|---|---|---|
| ~~P-28~~ | Molino: Leburry de 38 niveles con tabla del fabricante | Cerrado (4-dic) |
| ~~P-29~~ | Kasuya 4:6: se queda "V60" | Cerrado (4-dic) |
| ~~P-30~~ | Sifón Blue Bottle: filtro de tela | Cerrado (4-dic) |
| P-31 | Multi-Pour: "a 96 °C no para tuestes oscuros" sin fuente identificada | No se muestra (D-28) |
| P-32 | Figma: aviso inicial, sección Implementos, sección Café del autor, chip de paso, Mi equipo | Componentes existentes + `TODO(ds-pendiente): P-32` |
| ~~P-33~~ | Equipo de George | Cerrado (4-dic) |
| P-34 | Base Espresso pide 8 clicks; en el Leburry eso es rango Moka (6–10), no Espresso (0–5) | La app muestra el aviso; no cambia el número. Tu calibración en la máquina decide |

## 6. Decisiones de George (4-dic-2026)

| # | Decisión |
|---|---|
| B-1 | Tienes Melodrip, molino eléctrico Leburry y equipo de espresso (tamper y demás) |
| B-2 | Si la receta usa Melodrip, debe saberse desde el inicio y verse en todo Brew Mode |
| B-3 | Simpo Brew: V60 con filtro normal, sin accesorios especiales |
| B-4 | Sin inferencias: si la fuente no menciona el tueste, no se muestra |
| B-5 | Faltar un implemento no bloquea la receta |
| B-6 | Equipo: AeroPress, filtro Aesir, sifón con tela, Melodrip, Leburry de 38 niveles (tabla del fabricante); sin tamiz ni termómetro |
| B-7 | Kasuya 4:6: V60, sin variante |
| B-8 | Sifón Blue Bottle: filtro de tela |
| B-9 | Archivo de campeones v1.3 aprobado |

## Fuentes

- Stanica 2024: [World AeroPress Championship](https://worldaeropresschampionship.com/pages/1st-george-stanica-romania-2024)
- Némo Pop 2025: [aeropress.com](https://aeropress.com/blogs/w-a-c-aeropress-recipes/1st-nemo-pop-australia-2025)
- Tay Wipvasutt 2023: [World AeroPress Championship](https://worldaeropresschampionship.com/pages/1st-tay-wipvasutt-thailand-2023)
- Jibbi Little 2022: [World AeroPress Championship](https://worldaeropresschampionship.com/pages/1st-jibbi-little-australia-2022)
- van Bunnik 2019: [aeropress.com](https://aeropress.com/blogs/w-a-c-aeropress-recipes/1st-wendelien-van-bunnik-the-netherlands-2019)
- Kasuya 4:6: [Kurasu](https://kurasu.kyoto/blogs/kurasu-journal/2016-world-brewers-cup-champion-tetsu-kasuya) · [Hario Europe](https://hario-europe.com/blogs/hario-community/v60-ambassadors-tetsu-kasuya)
- Sifón: [Blue Bottle](https://bluebottlecoffee.com/us/eng/brew-guides/siphon) · [Hario Europe](https://www.hario-europe.com/blogs/hario-community/an-introduction-to-brewing-with-siphons)
- Molino Leburry: tarjeta del fabricante «Coffee Grinder Hint Card» (foto de George, 4-dic-2026)
- Melodrip: [Sprudge](https://sprudge.com/?p=129194) · [Daily Coffee News](https://dailycoffeenews.com/2017/07/21/agitation-investigation-the-melodrip-alters-pourover-control)
