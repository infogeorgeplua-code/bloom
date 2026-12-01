# P-15 · Recetas de autor, Simpo Brew, Kasuya, sifón japonés, agua total y servicio en tiempos

Fecha: 29-nov-2026 · v2.1 · Estado: **lista para Claude Code. Decisiones de George cerradas (§9)**
Archivos que la acompañan (en `docs/`):

| Archivo | Qué es | Estado |
|---|---|---|
| `recipes.seed.v2.json` | Reemplaza `recipes.seed.json` v1: 8 recetas, fuentes de agua, mezclas, valores por defecto | 9 recetas. Validado: ids únicos, ventanas en orden, metas acumuladas monótonas, ratio = agua/dosis |
| `water-and-serving.P-15.ts` | Lógica pura: mezcla de agua, agua total, enfriamiento, plan de servicio, maridaje | Compila en `strict`. **369 chequeos pasan** (`check.P-15.ts`) |
| `check.P-15.ts` | Los chequeos, para portarlos a Vitest | 369 |
| `bloom_seed_champions.json` v1.2 | Kasuya 2016 gana sus dos recetas V60 | JSON válido |

No inspeccioné el código de la app. Los ids de las recetas seed actuales en el repo pueden ser otros: Claude Code los mapea (§11).

**Precedencia.** Las entradas D-18…D-25 (§10) van a `bloom_decisions.md`. Mientras no exista una v0.7 de `bloom_product.md` ni una v1.2 del SDD, este documento manda sobre product §6 (receta), §8 (fin del brew), §9, §12, §15, §20, §21 y SDD §3.1, §3.5 en lo que choquen.

---

## 0. Lo que pediste y lo que cambia

| Pediste | Qué cambia en Bloom | Decisión |
|---|---|---|
| Una receta predefinida, la de V60 | Cada método tiene una **receta predefinida**, que la app llama **"Recomendado"**. La de V60 es Simpo Brew. La base V60 de product §9 queda como una receta más para elegir | D-19 |
| Poder agregar recetas de autor, con nombre | Nuevo origen de receta **"de autor"**: nombre obligatorio, autor, se prepara tal cual, cambia solo cuando tú la editas | D-18 |
| Simpo Brew (tu receta) | Seed `simpo-brew` | D-19 |
| Kasuya V60 de 5 y de 10 vertidos, y la receta del video | Seeds `kasuya-46` (Método 4:6, bloom de 50 g), `kasuya-multipour` (Multi-Pour, 2026) y `video-16-240` (16 g / 240 g) | D-20 |
| Agua total (limpiar filtro, precalentar) | **Plan de agua** en la vista previa y en el primer paso: cuánto calentar y cuánto de cada agua | D-22 |
| Sifón japonés, 1 o 2 recetas | Nuevo método `sifon` con 2 recetas: Blue Bottle y Hario | D-21 |
| Pantalla al terminar: qué servir, cuánto y a qué temperatura, mínimo 3 tiempos | Pantalla **"Sirve en 3 tiempos"**: 1 persona, taza de 78 ml, todo dentro de 10 min | D-23 |
| Que los tiempos no confundan | En pantalla, **un solo tiempo por paso** ("0:45 · Vierte hasta 150 g") y una sola meta ("Termina antes de 2:00") | D-25 |
| Usar el archivo de agua y café de especialidad | Fuente de la mezcla de agua, del modelo de enfriamiento, de las temperaturas de servicio y del maridaje | D-22, D-23 |

---

## 1. Qué encontré

**1.1 Splendor y Dasani no llevan la misma proporción de Tesalia.** El 11 % del doc de agua se calculó sobre agua sin minerales. Dasani se parece a esa base (ósmosis con sulfato de magnesio y cloruro de potasio, sin bicarbonato declarado). Splendor no: trae Ca 8, Mg 6 y bicarbonato 44 mg/L según la Fine Water Society. Con el algoritmo de mezcla del doc (balance de masa, alcalinidad con peso doble) las proporciones quedan así:

| Base | Proporción | Por litro | Dureza (ppm) | Alcalinidad (ppm) |
|---|---|---|---|---|
| Objetivo SCA | — | — | 68 | 40 |
| **Dasani** | **89 % + 11 % Tesalia** | 890 g + 110 g | ~48 + el magnesio que agrega Dasani | 36–45 |
| **Splendor** | **97 % + 3 % Tesalia** | 970 g + 30 g | 56 | 45–47 |
| Splendor con 11 % (descartado) | 89 % + 11 % | — | 88 | 69–77 ⚠️ casi el doble del objetivo |

El rango de alcalinidad sale de los dos bicarbonatos publicados de Tesalia (ficha 497 mg/L, análisis UCE 2018 404 mg/L). Dasani no publica cantidades: confirma con un kit GH/KH.

**1.2 La jarra no limita el servicio.** Sirves primero en la taza y el resto queda en la jarra; con las recetas de 300 g sirves directo del server del V60. Por eso las recetas de 300 g (4:6, Multi-Pour) no llevan aviso de capacidad.

**1.3 Hay dos recetas distintas de video.** La de 16 g / 240 g (5 vertidos) entra como "encontrada", sin autor hasta tener su enlace. El Multi-Pour de 10 vertidos queda **✓ verificado**: revisaste el video de Lance Hedrick sobre la receta de Kasuya y los números coinciden (20 g, 300 g, 95–96 °C, bloom de 30 g por 30 s, 9 vertidos de 30 g cada 15 s, drenaje de 3:00 a 3:30).

**1.4 Hario no publica molienda ni tiempo total para su sifón.** El esquema acepta `tempC`, `totalMinS` y `totalMaxS` en `null`, y el último paso con tiempo puede no tener `endS` (§5).

**1.5 Los grados del servicio tienen fuente; los minutos no.** Cerca de 68–70 °C nadie calificó el café como demasiado frío (UC Davis 2022); entre 56 y 68 °C un 6–12 % ya lo sintió frío. Como la gente bebe máximo 10 min, el plan apunta a la parte alta de la ventana: 70, 67 y 64 °C. Los minutos y las temperaturas de jarra y taza son del modelo de Newton del doc de agua y se marcan con ~. Ese estudio también encontró que en su rango la temperatura casi no cambió la acidez, la intensidad ni el cuerpo percibidos: por eso los textos invitan a observar y no prometen un sabor.

**1.6 El agua de enjuague y precalentado no tiene fuente.** Los valores por defecto (150 g de enjuague, 50 g por taza, 50 g de margen) se editan en Setup. Lo confiable es pesar el hervidor antes y después una vez.

---

## 2. Recetas de autor (D-18)

### 2.1 Qué es

Una receta de autor es una receta con **nombre propio y autor** que funciona como plantilla de un método. No pertenece a un café. Ejemplo: "Simpo Brew · receta de autor · George".

| Regla | Detalle |
|---|---|
| Nombre | Obligatorio y único por autor y método |
| Autor | Por defecto, el nombre del Setup |
| Trazabilidad | `kind: 'autor'`, estado 👁 Personal (product §15) |
| Cómo se prepara | **Tal cual** (en la UI: "Recomendado" cuando es la predefinida). Ni el ajuste por tueste ni el perfil la tocan, salvo que elijas "Adaptar" (2.3) |
| Cómo cambia | Solo cuando la editas. Cada edición crea una versión nueva (Simpo Brew v2) con `parentVersionId`. Las versiones viejas quedan porque hay brews que las referencian |
| Aprendizaje (fase 4) | Cuando la preparas con un café y la evalúas, R1–R8 crean versiones **de ese café** que derivan de la plantilla ("Simpo Brew · ajustada para El Paraíso Sidra · V2"). La plantilla no cambia sola |
| Promover | Desde una versión de café: "Guardar como nueva versión de Simpo Brew". Es explícito y crea la versión siguiente de la plantilla |
| Predefinida | Una receta de autor o de campeón puede ser la predefinida de su método (D-19) |

### 2.2 Punto de partida (R0, antes de R1)

```
1. ¿Hay historial de este café con este método? → R1 (tu mejor versión, product §10.3)
2. Si no → la receta predefinida del método (meta.defaultRecipeByMethod)
3. Si no hay predefinida → la receta base del sistema
```

En el Flujo 1, al elegir método aparece la predefinida preseleccionada y un enlace "Otras recetas" (de autor, de campeón y base).

### 2.3 Recetas de autor y de campeón con el perfil de taza (P-14.2)

La receta predefinida del método aparece en la pantalla de perfil como **"Recomendado"** y viene seleccionada: es la receta original, tal cual. Las demás recetas del método (de campeón, base, encontradas) se eligen según el perfil buscado. Si eliges otro perfil, la app ofrece **"Adaptar"**: aplica `ruleForProfile`, escala todas las metas acumuladas en la misma proporción y crea una versión nueva etiquetada "~ Adaptada de Simpo Brew". La receta original no se toca. Confirmado por George (29-nov).

### 2.4 Formulario "Agregar receta" (product §15)

Cambios sobre el formulario actual:

- Origen: se agrega **"Receta de autor (con nombre)"** como primera opción. "Receta mía (experimento)" se mantiene para pruebas sin nombre.
- Si es de autor: campos `Nombre` (obligatorio) y `Usar como predefinida para [método]` (toggle).
- Método: se agrega **Sifón**.
- Tipos de paso: se agrega **Agitar** (`stir`, con número de veces opcional).
- Agua: selector de mezcla (perfil de agua) y servicio (tiempos y ml del primer tiempo).
- El formulario de recetas propias se adelanta de la fase 7 a la fase 3 (§8).

---

## 3. Recetas nuevas

### 3.1 Simpo Brew · V60 · receta de autor (Recomendado en V60)

| Parámetro | Valor |
|---|---|
| Café | 15 g · molienda media · 15 clicks en tu molino |
| Agua | 240 g · ratio 1:16 · 92 °C |
| Mezcla | 89 % Dasani + 11 % Tesalia, o 97 % Splendor + 3 % Tesalia (eliges la base en la vista previa) |
| Meta | Termina antes de 2:00 |

Así se ve en pantalla (un solo tiempo por paso, D-25):

| Cuándo | Paso | Meta en la báscula |
|---|---|---|
| — | Prepara el agua | — |
| — | Prepara (muele, enjuaga, precalienta, tara) | — |
| 0:00 | Bloom | 45 g |
| 0:45 | Vierte | hasta 150 g |
| 1:05 | Espera 20 s | — |
| 1:25 | Vierte | hasta 240 g |
| 1:40 | Decantación, termina antes de 2:00 (la terminas tú) | — |

Confirmado: 150 g y 240 g son lo que marca la báscula, y la pausa de 20 s va entre los dos vertidos. Supuesto que queda: llegar a 150 g te toma ~20 s (de 0:45 a 1:05). Si tardas más, pausa; la app no se adelanta.

### 3.2 Método 4:6 · 5 vertidos · Tetsu Kasuya (WBrC 2016) ✓

20 g gruesa (como prensa francesa) · 300 g · 92 °C · Hario V60 cerámico. Vertidos acumulados: 50 g (0:00, bloom de 45 s) → 120 g (0:45) → 180 g (1:30) → 240 g (2:10) → 300 g (2:40). Retira el V60 a las 3:30. Es el reparto "dulce" (50 + 70) que usó en la competencia: el `fourSixSchedule(300, 'dulce')` de P-14.2 da exactamente esos números. Kasuya usó agua casi destilada (0,3 ppm, pH 6,6). Fuente: entrevista en Kurasu; confirman Hario Europe y Standart.

### 3.3 Multi-Pour · 10 vertidos · Tetsu Kasuya (2026) ✓

20 g muy gruesa (~40–45 clicks en Comandante C40 o ~82 en EasyPresso Q2) · 300 g · 95–96 °C · V60 02 o V60 NEO. Bloom de 30 g por 30 s y luego 9 vertidos de 30 g cada 15 s hasta 300 g (el último a las 2:30). Drenaje entre 3:00 y 3:30. Fuente: video de Lance Hedrick "The Wildest V60 Recipe I Have Tried (Tetsu Kasuya 10 Pour)", revisado por George con marcas de tiempo; el video original de Kasuya sigue como fuente primaria. Kasuya dice que de 7 a 10 vertidos funciona. A 96 °C no se recomienda para tuestes oscuros (fuente secundaria).

### 3.3b V60 · 16 g / 240 g · receta del video ~

La receta que compartiste: 16 g media gruesa o gruesa (800–1200 µm) · 240 g · 90–95 °C (la app usa 92,5 °C).

| Cuándo | Paso | Meta en la báscula |
|---|---|---|
| 0:00 | Bloom en círculos, florece 30 s | 40 g |
| 0:30 | Vierte | hasta 100 g |
| 1:00 | Vierte | hasta 145 g |
| 1:30 | Vierte | hasta 190 g |
| 2:00 | Vertido central | hasta 240 g |
| 2:15 | Decantación, termina antes de 3:00. Agita la jarra antes de servir | — |

Las marcas del video están en mL y se toman como gramos en la báscula. Autor pendiente: falta el enlace del video.

### 3.4 Sifón · Blue Bottle ✓ (predefinida de sifón)

20 g (Blue Bottle da 20–25 g) · 300 g · un poco más fina que goteo · 85–90 °C en el embudo (termómetro) · filtro de tela remojado ≥ 5 min.

| # | Paso | Tipo | Ventana |
|---|---|---|---|
| 1 | Prepara el filtro | prep | — |
| 2 | Agua y fuego (300 g en la esfera; muele mientras calienta) | prep | — |
| 3 | Espera que suba; baja el fuego a 85–90 °C | prep | — |
| 4 | Agrega el café y sumérgelo | stir | 0:00–0:10 |
| 5 | Infusión sin tocar | wait | 0:10–1:10 |
| 6 | Retira del calor y agita 10 veces | stir | 1:10–1:20 |
| 7 | Decantación (listo con domo de café en el filtro) | wait | 1:20–2:30 |

Tiempo total publicado: 2:00–2:30.

### 3.5 Sifón · Hario 2 tazas ✓

Receta por taza de Hario: 10 g y 120 ml de agua recién hervida, 40–60 s de infusión con calor. Para 2 tazas: 20 g · 240 g · ratio 1:12. El café va en la cámara superior **antes** de calentar. Pasos: filtro con cadena → café arriba y agua abajo → calienta (cámara inclinada hasta ver burbujas en la cadena) → remueve (0:00–0:10) → infusión con calor (0:10–1:10, retira el calor entre 0:50 y 1:10) → decantación. Hario no publica molienda ni tiempo total: la primera taza es tu calibración.

### 3.6 Qué pasa con las recetas base

| Receta | Estado |
|---|---|
| Base V60 (product §9) | Sigue disponible como una receta más de V60, elegible según el perfil buscado. Ya no es la predefinida |
| Base AeroPress, Base Espresso | Siguen como predefinidas ("Recomendado") de su método, con `origin: 'sistema'` |

---

## 4. Agua: mezcla y agua total (D-22)

### 4.1 Mezcla

- `waterSources` guarda la composición publicada de cada agua con su estado: Tesalia ✓ (ficha, con el valor alternativo de UCE), Splendor ~ (fuente secundaria, confirma con tu etiqueta), Dasani "no publicado", destilada ✓.
- `waterBlends` guarda tus mezclas. Hoy: "Mezcla Simpo · Dasani" (89/11) y "Mezcla Simpo · Splendor" (97/3).
- `blendMinerals()` calcula dureza y alcalinidad por balance de masa (fórmulas del doc de agua). Si falta un dato, devuelve "no calculable" y la UI dice "mide con kit GH/KH". Nunca adivina.
- Veredicto con la lectura simple del doc: dureza mayor que alcalinidad y alcalinidad ≤ 70 ppm.
- En Setup › Perfil de agua: "Calcular la mejor proporción" corre el algoritmo del doc (`bestFraction`, alcalinidad con peso doble).

### 4.2 Agua total

`waterPlan()` suma lo que vas a calentar:

| Uso | V60 | AeroPress | Sifón | Espresso |
|---|---|---|---|---|
| Extracción | agua de la receta | agua de la receta | agua de la receta (en la esfera) | no aplica (caldera) |
| Enjuague del filtro y precalentado de dripper y jarra | 150 g | 50 g | — | — |
| Remojo del filtro de tela | — | — | 200 g, **aparte** (agua tibia, no del hervidor) | — |
| Precalentar tazas | 50 g por taza | 50 g por taza | 50 g por taza | — |
| Margen del hervidor | 50 g | 50 g | 50 g | — |

Todo menos la extracción es punto de partida editable en Setup. Ejemplos (1 persona, 1 taza que se reusa en los 3 tiempos):

| Receta | Hervidor | Mezcla Simpo |
|---|---|---|
| Simpo Brew con Dasani | **490 g** | 436 g de Dasani + 54 g de Tesalia |
| Simpo Brew con Splendor | **490 g** | 475 g de Splendor + 15 g de Tesalia |
| Receta del video (16 g / 240 g) | 490 g | — |
| Kasuya 4:6 o Multi-Pour | 550 g | — |
| Sifón Blue Bottle | 400 g + 200 g aparte | — |

### 4.3 Dónde se ve

- **Vista previa:** "Agua total a calentar: 490 g" con el desglose plegable y, si la receta tiene dos mezclas, un selector "Base de hoy: Dasani / Splendor".
- **Primer paso prep** (plantilla): "Mezcla 436 g de Dasani y 54 g de Tesalia (490 g). Calienta a 92 °C." Con Splendor: "Mezcla 475 g de Splendor y 15 g de Tesalia (490 g)…"
- Placeholders de plantilla nuevos: `{blend.base.g}`, `{blend.base.label}`, `{blend.tesalia.g}`, `{water.kettleTotalG}`.

---

## 5. Sifón como método (D-21)

### 5.1 Cambios de esquema

```ts
export type Method = 'v60' | 'aeropress' | 'espresso' | 'sifon'
export type StepType = 'prep' | 'pour' | 'wait' | 'press' | 'extract' | 'stir'

interface RecipeStep {
  // …campos de SDD §3.1, más:
  count: number | null          // 'stir': veces que agitas (Blue Bottle: 10). null = sin conteo
  endS: number | null           // null permitido SOLO en el último paso con tiempo (D-17 lo termina el usuario)
}

interface RecipeParams {
  // …campos de SDD §3.1, con estos cambios:
  tempC: number | null          // null solo si la fuente no publica temperatura (sifón Hario)
  tempRangeC: [number, number] | null
  tempPoint: 'hervidor' | 'camara_superior' | 'esfera_inferior' | 'caldera'
  totalMinS: number | null      // null solo si la fuente no publica tiempo total; ambos o ninguno
  totalMaxS: number | null
  waterBlendIds: string[]       // mezclas que acepta la receta; [] = la del Setup
}
```

### 5.2 Records que pasan a necesitar `sifon`

| Dónde | Valor para `sifon` |
|---|---|
| `TEMP_LIMITS_BY_METHOD` (P-14.1) | `[85, 100]` (guardrail; Blue Bottle 85–90 °C, Hario recién hervida) |
| `OPEN_KETTLE` | `true`: la ebullición local es el techo |
| `RATIO_DEFINITION` | `agua_extraccion_sobre_dosis` |
| `OBJECTIVE_RULES` / `PROFILE_RULES` (P-14.2) | Todo `BASE`: no hay evidencia para sifón |
| `ROAST_WINDOW_DAYS` | Usa la ventana de filtrado |
| `monthly-stats` (orden de empate) | V60, AeroPress, Espresso, Sifón |
| `MethodIllustration` | Falta el SVG del sifón (P-25) |
| `DIAGNOSIS` (fase 4) | Pendiente: tiempo de infusión y molienda como variables (P-26) |

### 5.3 Brew Mode

- `stir`: paso con tiempo sin meta de gramos. El centro del anillo muestra "Agita 10 veces" si hay `count`; si no, la técnica corta.
- Último paso con `endS: null`: el anillo muestra el tiempo total corriendo, sin "N s restantes".
- `totalMinS/MaxS: null`: la barra superior muestra "META —" y la línea de estado nunca dice "En la ventana objetivo".
- La cuenta regresiva usa el texto del primer paso con tiempo ("Primer paso: agrega el café").
- Sifón vive casi todo en pasos prep (el agua tarda lo que tarda en subir). El reloj arranca cuando tocas "Listo" en "Espera que suba".

### 5.4 Setup

Se agregan: fuente de calor del sifón (alcohol / butano / halógeno), filtro (tela / papel / metal) y termómetro (sí / no; también lo usa el servicio).

---

## 6. Pantalla "Sirve en 3 tiempos" (D-23)

### 6.1 Flujo

```
Último paso → "Terminar brew" → Tu café está listo
   [ Servir en 3 tiempos ]   ← CTA principal (todas las recetas menos espresso)
   [ Evaluar receta ]  ·  Más tarde
        ↓
Servicio (pantalla completa, wake lock activo, máximo 10 min)
   Aroma (ahora) → Tiempo 1 (min 1) → Tiempo 2 (min 4) → Tiempo 3 (min 7)
        ↓
"Evaluar receta" (CTA principal): evalúas después de probarlo en los tres tiempos
```

### 6.2 Tu caso (Setup)

1 persona · taza de 78 ml (se reusa en los 3 tiempos) · la persona bebe máximo 10 min. Sirves primero en la taza y el resto queda en la jarra (235 ml) o, con recetas de 300 g, en el server del V60: la jarra no limita el plan.

### 6.3 Lo que muestra (Simpo Brew, noviembre en Salinas)

| Bloque | Cuándo | Cuánto | Texto | Por qué |
|---|---|---|---|---|
| Aroma | al terminar | — | "Huele ahora, apenas sirves." | El WBrC evalúa el aroma al servir porque su intensidad baja con la temperatura |
| Tiempo 1 | min 1 | **40 ml** | "Sirve 40 ml. Vigila la temperatura: ~70 °C es el ideal para este tiempo." | Cerca de 68–70 °C nadie lo calificó como demasiado frío (UC Davis 2022) |
| Tiempo 2 | min 4 | **70 ml** | "Sirve 70 ml. … ~67 °C …" | Parte alta de la ventana ideal de 70 a 55 °C |
| Tiempo 3 | min 7 | **70 ml** | "Sirve 70 ml. … ~64 °C …" | Sigue en la parte alta; el WBrC evalúa si el café se sostiene al enfriarse |

Debajo de cada tiempo: la temperatura estimada (~ jarra o server 80 / 76 / 71 °C → taza 76 / 72 / 67 °C) y "Si la taza está más caliente que el ideal, espera unos segundos antes de sorber". En la jarra sobran ~30 ml.

Por qué 40 + 70 + 70: el primero es corto porque se sirve más caliente y se bebe rápido. Los otros dos llenan la taza hasta 70 ml (8 ml de margen) porque, según el modelo del doc de agua, más volumen se enfría más lento. Así los tres tiempos se beben entre ~64 y 70 °C dentro de los 10 minutos.

**Observa** (una línea por tiempo, invita a mirar, no promete): T1 "Huele y anota lo primero que notas"; T2 "Fíjate si la acidez y los florales se leen distinto"; T3 "Compara con el tiempo 1: ¿se sostiene?".

**Maridaje** (plegable): solo si el café es Geisha o Kopi Luwak, los "sí" y "no" del doc de agua con su nota de fuente. Siempre: agua para el paladar, el bocado antes del café, nada de ceviche, picante, ajo ni cítricos fuertes.

### 6.4 Reglas del plan (`servingPlan()`)

- **Cuándo:** de 1 min a (10 − 3) min, repartido en partes iguales: 1, 4 y 7. Con más tiempos se reparten en el mismo intervalo.
- **Cuánto:** tiempo 1 = 40 ml; los demás = lo que queda en la jarra repartido, con tope de 70 ml (taza de 78 − 8). Nunca sirve más de lo que hay.
- **Ideal:** 70, 67 y 64 °C (±2). Con más de 3 tiempos se interpola entre 70 y 64.
- **Estimaciones (~):** jarra con la ley de Newton del doc de agua (82 °C al servir, ambiente de Salinas por mes según INAMHI M076, `k` por volumen); taza = jarra − 4 °C (heurística sin fuente). Error esperable ±3–5 °C.
- **Con termómetro:** manda la lectura. **Sin termómetro:** al minuto de cada tiempo el teléfono vibra.
- **Jarra:** no limita. Lo que no se sirve se queda en la jarra o en el server.
- Cada tiempo tiene un botón "Servido" de 64 px. Lo servido y las temperaturas medidas se guardan en la `BrewSession` (§7). Espresso no tiene servicio.

---

## 7. Modelo de datos (SDD §3)

```ts
export type RecipeOrigin = 'autor' | 'campeon' | 'referente' | 'sistema' | 'encontrada' | 'experimento' | 'motor'

interface RecipeVersionRecord {
  // …campos de SDD §3.2, más:
  origin: RecipeOrigin
  name: string                            // obligatorio si origin = 'autor'
  author: { name: string } | null
  retired: boolean                        // oculta de selectores; nunca se borra
  waterBlendIds: string[]                 // (vive en params)
  serving: { tiempos: number; firstMl: number } | null
}
// Traceability.kind suma 'autor'.

interface BrewSessionRecord {
  // …campos de SDD §3.2, más:
  waterBlendId: string | null
  serving: {
    beverageG: number
    beverageMeasured: boolean
    times: { index: number; ml: number; servedAtEpochMs: number | null; measuredC: number | null }[]
  } | null
}

// meta: { key: 'defaultRecipeByMethod', value: Record<Method, recipeId> }
// meta: { key: 'waterSetup', value: { baseBlendId, waterPlanDefaults, thermometer: boolean, siphon: {...} } }
// meta: { key: 'servingSetup', value: { cupMaxMl: 78, jarraMl: 235, personas: 1, windowMin: 10 } }  // jarraMl es informativo
```

**Dexie v2:**

```ts
db.version(2).stores({
  recipes:      'id, recipeId, method, source, origin, retired',
  activeBrew:   'id',
  brewSessions: 'id, versionId, finishedAtEpochMs, syncState',
  syncQueue:    '++seq, createdAtEpochMs',
  meta:         'key',
  water:        'id',            // waterSources + waterBlends (id con prefijo 'src:' o 'blend:')
}).upgrade(tx => {
  // recipes: source 'seed' → origin 'sistema'; 'engine' → 'motor'; 'user' → 'experimento'; retired = false
  // la receta seed V60 v1 se mapea a base-v60@1 (sigue activa como una opción más)
  // meta.defaultRecipeByMethod = seed v2
})
```

La carga del seed (SDD §3.2) no cambia: `meta.seedVersion` ≠ `"2"` → `bulkPut` de las filas seed sin tocar filas `engine`/`user` ni `brewSessions`. Test: abrir una base v1 con brews y migrar a v2 sin perder nada.

---

## 8. En qué fase entra

| Bloque | Contenido | Fase | Backend |
|---|---|---|---|
| P-15a | Seed v2, esquemas, Dexie v2, `stir`, `endS`/totales nulos, un solo tiempo por paso, plan de agua en vista previa y prep, receta predefinida ("Recomendado") | 2 (extensión de Brew Mode) | No |
| P-15b | Pantalla de servicio, `servingPlan`, maridaje, datos de servicio en la `BrewSession` | 2–3 | No |
| P-15c | Recetas de autor: R0, "Recomendado" / "Adaptar", edición con versiones, formulario §15 (se adelanta desde la fase 7), Setup de agua, termómetro y sifón | 3 | No |
| Fase 4 | "Guardar como nueva versión de Simpo Brew", diagnóstico de sifón | 4 | No |

---

## 9. Decisiones de George (29-nov-2026)

| # | Tema | Decisión |
|---|---|---|
| A-1 | Proporción de agua | Por cálculo: Dasani 89 % + 11 % Tesalia; Splendor 97 % + 3 % Tesalia |
| A-2 | Metas de Simpo Brew | 150 g y 240 g son lo que marca la báscula |
| A-3 | Pausa | 20 s de espera entre el vertido hasta 150 g y el vertido hasta 240 g |
| A-4 | Tiempos en pantalla | Un solo tiempo por paso y una sola meta (D-25) |
| A-5 | Receta predefinida | Se llama "Recomendado" y es la original; se puede adaptar según el perfil buscado |
| A-6 | Base V60 | Se queda como una receta más, elegible según el perfil |
| A-7 | Servicio | 1 persona, taza de 78 ml, 3 tiempos en máximo 10 min: 40 + 70 + 70 ml. La jarra (235 ml) no limita |
| A-8 | Kasuya 5 vertidos | El método que ganó el mundial, con bloom de 50 g (20 g / 300 g) |
| A-9 | Videos | `video-16-240` se agrega como encontrada; el Multi-Pour queda ✓ con el video de Lance Hedrick |

Queda pendiente (no bloquea): el enlace del video para atribuir `video-16-240`.

---

## 10. Entradas para `bloom_decisions.md`

Agregar a la tabla resumen y al cuerpo del log (v1.2), D-18 a D-25:

> **D-18 · Recetas de autor.** Nuevo origen de receta `autor`: nombre obligatorio, autor y trazabilidad 👁 Personal. Es una plantilla por método, se prepara tal cual (sin ajuste por tueste ni perfil salvo "Adaptar", que crea una versión ~ derivada) y solo cambia cuando el usuario la edita (versión nueva). El aprendizaje por café crea versiones de ese café que derivan de la plantilla. Por qué: George investiga y firma sus recetas; el motor no debe reescribirlas en silencio.

> **D-19 · Receta predefinida por método ("Recomendado").** `meta.defaultRecipeByMethod`; en la UI se llama "Recomendado" y es la receta original, adaptable según el perfil. V60 → Simpo Brew (receta de autor de George: 15 g, 240 g, 1:16, 92 °C, 15 clicks, bloom 45 g hasta 0:45, vierte hasta 150 g, pausa 20 s, vierte hasta 240 g, termina antes de 2:00). La base V60 de product §9 sigue como una receta más. R0: historial del café → Recomendado → base.

> **D-20 · Recetas de Kasuya y del video en el seed.** Método 4:6 (5 vertidos, bloom de 50 g, WBrC 2016, ✓ Kurasu/Hario) y Multi-Pour (10 vertidos, 2026, ✓ con el video de Lance Hedrick revisado por George). La receta del video compartido por George (16 g / 240 g, 5 vertidos) entra como `encontrada`, sin autor hasta tener el enlace. Entran a `bloom_seed_champions.json` v1.2 bajo la fila de Kasuya y a `recipes.seed.json` v2 con `origin: 'campeon'`. Se preparan tal cual (D-18).

> **D-21 · Sifón japonés entra al MVP.** `Method` suma `sifon`; `StepType` suma `stir` (con `count`). Dos recetas: Blue Bottle (predefinida) y Hario 2 tazas. Se permiten `tempC`, totales y el `endS` del último paso en `null` cuando la fuente no los publica. Setup: fuente de calor, filtro, termómetro. Sale del backlog V2 de product §23.

> **D-22 · Agua total y mezcla de agua.** Mezclas de George por cálculo: Dasani 89/11 y Splendor 97/3 con Tesalia. La vista previa y el primer paso muestran cuánto calentar (extracción + enjuague y precalentado + tazas + margen) y cuánto de cada agua. Las mezclas guardan la composición publicada por fuente, con estado; si falta un dato la mezcla es "no calculable" y se pide medir. Splendor y Dasani no son bases equivalentes (P-15 §1.1). Los usos distintos de la extracción son valores editables sin fuente.

> **D-23 · Servicio en tiempos.** Tras "Terminar brew", la pantalla "Sirve en 3 tiempos" (mínimo 3, máximo 10 min) indica ml y temperatura ideal por tiempo: min 1 → 40 ml a ~70 °C, min 4 → 70 ml a ~67 °C, min 7 → 70 ml a ~64 °C, para 1 persona y taza de 78 ml; la jarra no limita (UC Davis 2022, doc de agua, reglamento WBrC). Los minutos son estimación de modelo (~) y el termómetro manda. "Evaluar receta" pasa después del servicio. No aplica a espresso.

> **D-24 · Seed de recetas v2.** `recipes.seed.json` v2 con `origin`, `name`, `author`, `retired`, `waterSources`, `waterBlends`, `waterPlanDefaults`, `servingDefaults`, `setupDefaults` y `defaultRecipeByMethod`. Dexie v2 con migración que no borra datos.

> **D-25 · Un solo tiempo por paso en pantalla.** La vista previa y Brew Mode muestran el momento de inicio de cada paso ("0:45 · Vierte hasta 150 g") y una sola meta ("Termina antes de 2:00" = `totalMaxS`). Las ventanas `[startS, endS]` y `totalMinS` siguen en los datos para la máquina de estados (S-04) y para "En la ventana objetivo", pero no se muestran como rangos. Por qué: George encontró confusos los rangos.

PENDIENTES nuevos:

| # | Tema | Mientras tanto, Claude Code… |
|---|---|---|
| P-23 | Figma: vista previa con agua total, pantalla de servicio, CTA "Servir en 3 tiempos" en el resumen | Construye con componentes existentes (`InfoList`, `StatRow`, `Stepper`, `Button`) y deja `TODO(ds-pendiente): P-23` |
| P-24 | Íconos nuevos en DS §2.8: `glass-water`, `flame`, `rotate-cw` | Los usa y deja `TODO(ds)` |
| P-25 | Ilustración SVG del sifón para `MethodIllustration` y el tile del Home | Placeholder con `TODO` |
| P-26 | Diagnóstico post-brew para sifón (variables: tiempo de infusión, molienda) | Sin ajuste automático para sifón en fase 4 hasta definirlo |
| P-27 | `ProgressDots` con 12 pasos (Multi-Pour) | Si no caben, muestra "Paso 5 de 12" sin puntos |

---

## 11. Prompt para Claude Code (listo para pegar)

También está en `docs/prompts/P-15.md`.

```
Contexto: Bloom, PWA offline-first para Android. Lee, en este orden:
docs/bloom_decisions.md, docs/SDD.md, docs/P-15-recetas-autor-sifon-servicio.md.
P-15 manda donde choque con product §6, §8, §9, §12, §15, §20, §21 y SDD §3.1 y §3.5.
Archivos de entrada: docs/recipes.seed.v2.json, docs/water-and-serving.P-15.ts, docs/check.P-15.ts,
docs/bloom_seed_champions.json (v1.2). Si P-14.2 (perfiles) ya está integrado, lee también recipe-profiles.ts.

Reglas:
- Empieza con /plan para P-15a y espera mi aprobación antes de codificar.
- No cambies ningún número de los seeds, de las mezclas de agua ni del plan de servicio.
- Si algo no calza con el código real (ids, nombres de stores, rutas), regístralo como PENDIENTE en
  docs/bloom_decisions.md y sigue con lo demás. No lo resuelvas en silencio.
- Ningún texto de UI puede prometer un resultado sensorial. Siempre "g", nunca "gr"; "vierte", no "vertir".
- Todo sigue funcionando sin conexión.

P-15a · Recetas y Brew Mode (fase 2, sin backend)
1. Esquemas Zod (src/lib/schemas/recipe-seed.ts), según P-15 §5.1 y §7:
   Method + 'sifon'; StepType + 'stir'; RecipeStep.count; endS null solo en el último paso con tiempo;
   RecipeParams.tempC | null, tempRangeC, tempPoint, totalMinS/totalMaxS null (ambos o ninguno), waterBlendIds;
   RecipeVersionRecord.origin, name, author, retired, serving. Traceability.kind + 'autor'.
   Valida recipes.seed.v2.json con el esquema.
2. Reemplaza src/data/recipes.seed.json por la v2. Mapea el id actual de la receta V60 del repo a base-v60@1
   (sigue activa) para no romper brewSessions existentes.
3. Dexie v2 con la migración de P-15 §7. Test: una base v1 con brews migra a v2 sin perder datos.
4. Copia water-and-serving.P-15.ts a src/lib/water-and-serving.ts. Ajusta solo los imports (Method, Evidence)
   al código real; la lógica no se toca. tsc strict.
5. Brew Mode:
   - Paso 'stir': el centro del anillo dice "Agita N veces" si hay count; si no, la técnica corta.
   - Último paso con endS null: el anillo muestra el tiempo total corriendo.
   - Totales null: "META —" y nunca "En la ventana objetivo".
   - D-25: en la vista previa y en cada paso se muestra UN solo tiempo (el inicio: "0:45 · Vierte hasta 150 g")
     y UNA sola meta ("Termina antes de 2:00" = totalMaxS). Nada de rangos "0:45–1:05" en pantalla.
   - Cuenta regresiva con el texto del primer paso con tiempo.
   - Plantillas de los pasos prep con {blend.base.g}, {blend.base.label}, {blend.tesalia.g}, {water.kettleTotalG}.
6. Vista previa: "Agua total a calentar: 490 g" con desglose plegable (waterPlan) y selector
   "Base de hoy: Dasani / Splendor" cuando la receta tiene dos mezclas (Dasani 89/11, Splendor 97/3).
7. Receta predefinida por método (meta.defaultRecipeByMethod) mostrada como "Recomendado", y regla R0
   (P-15 §2.2): historial del café → Recomendado → base.
8. Completa todos los Record<Method, …> que ahora necesitan 'sifon' (P-15 §5.2). tsc strict te los va a marcar.
9. Tests: porta los 369 chequeos de check.P-15.ts a Vitest (tests/unit/recipe-seed.test.ts y
   tests/unit/water-and-serving.test.ts).
Revisión en el teléfono: preparo Simpo Brew completo en modo avión.

P-15b · Servicio en 3 tiempos (después de mi revisión de P-15a)
10. BrewSummarySheet: CTA principal "Servir en 3 tiempos" (todas menos espresso); "Evaluar receta" y "Más tarde" debajo.
11. Pantalla de servicio (P-15 §6): Setup por defecto 1 persona, taza 78 ml, máximo 10 min (la jarra no limita).
    servingPlan() da: aroma al terminar; min 1 → 40 ml a ~70 °C; min 4 → 70 ml a ~67 °C; min 7 → 70 ml a ~64 °C.
    Muestra la temperatura estimada de jarra y taza con badge "~ Estimado", el "por qué" con su fuente y la línea "Observa".
    Wake lock activo, vibración en el minuto de cada tiempo, entrada de temperatura si Setup.thermometer,
    botón "Servido" de 64 px, maridaje plegable con pairingFor().
    Guarda BrewSession.serving. Al terminar el tiempo 3, CTA "Evaluar receta".
12. e2e con reloj falso: Simpo Brew offline → servicio de 3 tiempos → "Evaluar receta".

P-15c · Recetas de autor y Setup (fase 3)
13. Pantalla de perfil: "Recomendado" (receta original) preseleccionado; otro perfil ofrece "Adaptar", que crea una
    versión "~ Adaptada de <nombre>" escalando las metas acumuladas. La original no se toca.
14. Editar una receta de autor crea una versión nueva con parentVersionId. Formulario de product §15 con los cambios
    de P-15 §2.4 (origen "Receta de autor", nombre obligatorio, "Usar como Recomendado", método Sifón, paso Agitar).
15. Setup: mezclas de agua y plan de agua editables, termómetro, taza (ml), sifón (fuente de calor, filtro).

Al final de cada bloque: agrega a docs/bloom_decisions.md las entradas D-18…D-25 y P-23…P-27 (texto en P-15 §10),
y dame un reporte corto: qué quedó, qué no pudiste verificar y qué PENDIENTES nuevos registraste.
```

---

## Fuentes

**Del proyecto:** doc "Bloom: agua, tiempos de servicio en Salinas y maridajes para Geisha y Kopi Luwak" (fórmulas, algoritmo de mezcla, modelo de enfriamiento, clima INAMHI M076, reglamento WBrC 2026, Ristenpart et al. 2022, maridajes) · `recipe-profiles.P-14.2.ts` (`fourSixSchedule`) · `bloom_product.md` v0.6 · `SDD.md` v1.1 · `bloom_decisions.md` v1.1.

**Recetas:**
- Kasuya 4:6: [Kurasu, entrevista WBrC 2016](https://kurasu.kyoto/blogs/kurasu-journal/2016-world-brewers-cup-champion-tetsu-kasuya) · [Hario Europe, V60 Ambassadors](https://hario-europe.com/blogs/hario-community/v60-ambassadors-tetsu-kasuya) · [Standart](https://medium.com/standart-magazine/tetsu-kasuya-78a65906da71) · [Honest Coffee Guide](https://honestcoffeeguide.com/brew-recipes/tetsu-kasuya-4-6-method/)
- Kasuya Multi-Pour: [Lance Hedrick, The Wildest V60 Recipe I Have Tried](https://www.youtube.com/watch?v=62OQtajQ1kg) (revisado por George) · [video original de Kasuya](https://www.youtube.com/watch?v=k0nsShguOsU) · [video compartido por George](https://www.youtube.com/watch?v=x-T5eWd1NSs) (no revisado) · [Gota](https://gota.cafe/en/recipes/v60-02/kasuya-multi-pour) · [Coffee Notes](https://www.coffeenotes.fyi/recipe/v60-kasuya-10-pour) · [BrewSmart](https://brewsmart.app/recipes/10-pour-method) · [Barista Coffee Sofia](https://baristacoffeesofia.bg/tetsu-kasuya-10-pour-v60-recipe-explained-and-tested.html) · [note.com, reseña en japonés](https://note.com/udatsunoagaru919/n/n51d188a44d72)
- Receta del video 16 g / 240 g: compartida por George (29-nov-2026), enlace pendiente
- Sifón: [Blue Bottle](https://bluebottlecoffee.com/us/eng/brew-guides/siphon) · [Hario Europe](https://www.hario-europe.com/blogs/hario-community/an-introduction-to-brewing-with-siphons)

**Agua:** [Splendor, Fine Water Society](https://finewaters.com/bottled-waters-of-the-world/ecuador/splendor) (secundaria) · Tesalia y Dasani según el doc de agua del proyecto.
