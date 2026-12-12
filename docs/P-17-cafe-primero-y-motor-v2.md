# P-17 · Café primero: flujo "Hacer café" y motor de recetas v2

Fecha: 12-dic-2026 · v1.2 final · Estado: **lista para Claude Code** (decisiones de George cerradas en §11; las que quedan abiertas tienen valor por defecto)

Cambios v1.2: equipo final (sin Leburry; AeroPress Go solo papel; Switch solo papel), bloqueo de perfiles sin palanca y flujo secundario "método primero" (D-38). v1.1: Equilibrio y redondez fusionados, Kopi Luwak con nombre propio, Able Kone revisado con fuentes.
Extiende y en parte reemplaza P-14.1, P-14.2, P-15 y P-16 (detalle en §10). Archivos en `docs/`:

| Archivo | Qué es | Estado |
|---|---|---|
| `recipe-engine.P-17.ts` | Lógica pura: receta a partir de café + configuración + perfil, recomendación de configuración, diagnóstico de la cata en 3 temperaturas | Compila en `strict` |
| `check.P-17.ts` | Chequeos para portar a Vitest | **212 pasan** |
| `bloom-motor-de-recetas.md` y `Fuentes ratios de cafe.md` | Las tablas y sus fuentes (subidos hoy) | Base de este documento |

Límite: no inspeccioné el código de la app. Los chequeos corren sobre las tablas del motor, no contra el repo.

---

## 0. Lo que pediste y lo que cambia

| Pediste | Qué cambia |
|---|---|
| Que hacer café empiece por el café, esté o no registrado | Paso 1 = **¿Qué café?** De tu stock, o "Describe tu café" sin registrarlo (proceso, tueste, variedad, días) |
| Elegir proceso: lavado, natural, honey, anaeróbico, co-fermentado, descafeinado, Kopi Luwak… | Chips de proceso con las filas del motor. **Kopi Luwak es una opción con su nombre** y se ve así en toda la app (§3) |
| Elegir tueste: ligero, claro, medio, medio oscuro, oscuro | 5 tuestes. **El tueste fija la temperatura** |
| Perfil: equilibrio, redondez, claridad y ligereza, dulzor, cuerpo, intensidad, floral o frutal | 6 perfiles (Equilibrio y redondez van juntos), **después** del café. Cada uno mueve una sola variable (§4) |
| Que recomiende el método ideal o elegirlo yo | Bloom recomienda hasta 2 **configuraciones** (cafetera + filtro) de tu equipo, con su porqué, y te deja elegir cualquiera (§5) |
| Receta confiable: método, ratio, molienda, temperatura, dosis, técnica, tiempos | Motor v2 con reglas visibles y un sello de confianza: base sólida, base media o experimental (§6) |
| Feedback caliente, tibio y al enfriarse | La pantalla de servicio pasa a **cata en 3 temperaturas** y alimenta el ajuste (§8) |
| K-Ultra y Bookoo Themis Ultra | Molienda en notación `v.n.c` del K-Ultra; Bookoo en Brew Mode (§9) |
| Agua: Dasani, Splendor, Splendor + Panna; Epsom después | Mezclas vigentes con Panna y Epsom como pendiente (§7) |

---

## 1. Qué encontré: por qué Bloom no "toma" tu café

1. **El café casi no mueve la receta.** El motor actual (P-14.1, product §11) decidió que proceso, variedad y altitud son "contexto": no mueven ningún número. Solo el tueste mueve la temperatura, ±1 °C por nivel. Para Bloom, un Geisha natural claro y un Kopi Luwak casi solo se distinguen por el tueste.
2. **La receta predefinida ignora el café a propósito.** "Recomendado" (D-19) es Simpo Brew tal cual: 15 g, 240 g, 92 °C, para cualquier café. D-18 dice que una receta de autor no se ajusta ni por tueste ni por perfil. Es correcto para una receta firmada, pero no puede ser el punto de partida para un café nuevo.
3. **El orden del flujo deja el café en segundo plano.** Hoy es Café → Método → Objetivo, y el objetivo solo cambia la ratio o la temperatura: 7 de 12 celdas con algún ajuste (P-14.2). El método se elige sin saber qué buscas.
4. **El filtro no existe para el motor.** V60 con papel y V60 con Able Kone son la misma receta. Tu propio dato dice que no: tu 1.0.0 con Able Kone queda fuera del rango con papel (53–92 clics).
5. **Un café nuevo exige registrarlo.** El único camino es escanear (fase 6) o llenar el formulario. No hay "es un natural, claro, de 9 días" sin crear una ficha.
6. **"Mi equipo" está desactualizado.** P-16 registra el molino Leburry, V60 solo con papel y filtro Aesir. Hoy tienes K-Ultra, Switch, Able Kone, V60 cerámico, AeroPress y AeroPress Go (papel o disco), sifón de tela y Bookoo.
7. **El agua del seed ya no es la tuya.** El seed v2 usa mezclas con Tesalia. Tus mezclas actuales son con Acqua Panna (chat "Mezcla de aguas minerales SCA", 10-dic).
8. **La evaluación es una sola, al final.** La pantalla "Sirve en 3 tiempos" (D-23) va de 70 a 64 °C en 10 minutos: no llega a tibio ni a frío, y no se conecta con "¿Qué tal esta receta?".

**La pieza que lo resuelve ya está escrita:** `bloom-motor-de-recetas.md` calcula temperatura, clics, ratio, bloom y agitación a partir de método, tueste, proceso, altura o variedad, y días desde el tueste. P-17 lo convierte en el motor del flujo y le suma tres cosas que le faltaban: filtro, perfil y cata.

---

## 2. Flujo nuevo

```mermaid
flowchart TD
  H[Hacer café] --> C{¿Qué café?}
  C -->|De mi stock| F[Ficha: atributos precargados 👁]
  C -->|Sin registrar| D[Describe tu café: proceso · tueste · variedad · días]
  F --> P[¿Qué perfil buscas?]
  D --> P
  P --> M[Configuración: 1–2 recomendadas + todo tu equipo]
  M --> R[Receta calculada para tu café · reglas visibles · sello de confianza]
  R -->|Otras recetas| A[Autor o campeón, tal cual]
  R --> B[Brew Mode + Bookoo]
  A --> B
  B --> T[Cata: caliente · tibio · al enfriarse]
  T --> N[Un solo cambio para la próxima taza]
```

| Paso | Pantalla | Qué decides | Atajo |
|---|---|---|---|
| 1 | ¿Qué café? | Café del stock o descripción | "Lo de siempre" repite café, perfil y configuración de la última taza |
| 2 | ¿Qué perfil buscas? | 1 de 6 | Sugerencia por notas del tostador (P-14.2, siempre `~`) |
| 3 | ¿Con qué lo preparas? | Configuración | Las 2 recomendadas arriba; el resto, debajo |
| 4 | Tu receta | Agua total y mezcla de hoy; "Preparar" | "Otras recetas": Simpo Brew, Kasuya, campeones |
| 5 | Brew Mode | — | Con Bookoo, las metas se leen en vivo |
| 6 | Cata | Síntomas por momento; nota 1–5 al final | Puedes saltar momentos |

### 2.1 Flujo secundario: método primero (D-38)

El flujo principal es siempre el de arriba: café → perfil → configuración. El secundario existe para cuando ya sabes con qué quieres prepararlo ("hoy quiero AeroPress").

```
Hacer café → "Elegir método primero" (enlace secundario, debajo de ¿Qué café?)
  → Configuración (todo tu equipo)
  → ¿Qué café? (igual que en el principal)
  → ¿Qué perfil buscas? (los perfiles sin palanca para ese método aparecen bloqueados)
  → Receta → Brew Mode → Cata
```

**No hay conflicto entre los dos flujos.** El motor recibe los mismos tres datos (café, perfil, configuración) y da la misma receta, sin importar el orden. El método decide la estructura (plantilla de pasos, rangos de ratio, columna de temperatura); el café decide los números dentro de esos rangos; el perfil elige la palanca que ese método tiene.

### 2.2 Bloqueo de perfiles sin palanca (D-38)

| Perfil | Bloqueado con | Por qué | Bloom sugiere |
|---|---|---|---|
| Floral o frutal | Switch, AeroPress, AeroPress Go, Sifón | La única palanca publicada para brillo es el 4:6 del V60 (Kasuya) | V60 papel · V60 cerámico · V60 Able Kone |
| Cuerpo | Cualquier configuración con papel | El cuerpo lo da el filtro metálico o de tela | AeroPress disco · V60 Able Kone · Sifón |

Cómo se ve:

- **Flujo principal** (el perfil va antes): en "¿Con qué lo preparas?", las configuraciones bloqueadas no aparecen entre las recomendadas y, en la lista completa, salen deshabilitadas con su razón.
- **Flujo método primero**: en "¿Qué perfil buscas?", el chip bloqueado sale deshabilitado. Al tocarlo: "Floral o frutal no tiene palanca con AeroPress · papel. Para este perfil: V60 papel o V60 Able Kone" con botón **Cambiar a V60 papel**. No hay botón para preparar igual.
- `computeRecipe()` rechaza una combinación bloqueada; `checkProfile()` y `profilesFor()` dan el estado y la razón para la UI; `recommendConfigs()` nunca sugiere algo bloqueado.

---

## 3. Paso 1 · ¿Qué café?

**A. De mi stock.** Precarga los atributos de la ficha (👁 o ✓). Puedes corregirlos para esta taza sin tocar la ficha.

**B. Describe tu café** (sin registrar). Campos, en este orden:

| Campo | Opciones | Obligatorio | Mueve |
|---|---|---|---|
| Tueste | Ligero (muy claro, nórdico) · Claro · Medio · Medio oscuro · Oscuro | **Sí** | Temperatura de partida, clics, ratio, agitación |
| Proceso | Lavado · Honey · Natural · Anaeróbico · Co-fermentado · Macerado con nitrógeno · Descascarado húmedo · Descafeinado · **Kopi Luwak** · No sé | No | Temperatura, clics, ratio, agitación |
| Variedad | Geisha · Etíope · SL28/34 · Sidra · Pink Bourbon · Chiroso · Bourbon/Typica/Caturra · Castillo · Ombligón · Pacamara/Maragogype · Gayo · No sé | No | Temperatura y clics, **solo si no hay altura** |
| Altura | metros, si la bolsa la trae | No | Temperatura, clics, ratio (gana sobre la variedad) |
| Días desde el tueste | fecha o "no sé" | No | Bloom y clics; aviso de reposo |
| Nombre | texto libre | No | "Guardar en mi stock" al terminar, opcional |

Reglas:

- **Lo que declaras es 👁 observado.** D-28 ("sin inferencias") aplica al café del autor de una receta, no a lo que tú dices de tu café.
- **"No sé" no adivina.** Sin proceso o sin variedad, esa fila no se aplica y la receta lo dice.
- **Co-fermentado** usa la fila de anaeróbico (el motor las agrupa) con evidencia COM. **Kopi Luwak** es un chip propio del proceso (§3.1).

### 3.1 Kopi Luwak: siempre con su nombre

Por dentro, Bloom calcula el Kopi Luwak con los números de descascarado húmedo y grano Gayo, porque así se procesa en Gayo (bloom-motor §3.5). **En pantalla nunca aparecen esas palabras sueltas**, para que no lo confundas con otro café:

| Dónde | Qué ves |
|---|---|
| Chip de proceso | **Kopi Luwak** |
| Título de la receta y de Brew Mode | "Kopi Luwak · Wallacea · tueste medio" (Kopi Luwak siempre primero) |
| Reglas aplicadas | "Kopi Luwak · −2 °C · +2 clics · INF" y "Kopi Luwak · grano Gayo · −1 °C · +1 clic · INF" |
| Aviso | "Estás preparando Kopi Luwak. No hay recetas publicadas con mediciones: es experimental y tu cata manda." |
| Historial y stock | Filtro "Kopi Luwak" propio |

Si declaras otra variedad, esa reemplaza a Gayo. Los números son los mismos que descascarado húmedo + Gayo (lo verifica un chequeo).
- Si el café es claro o ligero y tiene menos de 7 días, Bloom sugiere esperar. No bloquea.

---

## 4. Paso 2 · ¿Qué perfil buscas?

El perfil va **después** del café porque el mismo perfil da números distintos en cafés distintos: el café fija la receta base y el perfil la mueve con **una sola palanca**. Así, si la taza empeora, se sabe qué revertir.

| Perfil | V60 (papel o Able Kone) | Switch | AeroPress · Sifón | Evidencia |
|---|---|---|---|---|
| Equilibrio y redondez | Receta del café, sin palanca extra · recomienda tu última configuración o, sin historial, metal o inmersión (§5) | igual | igual | — / INF |
| Claridad y ligereza | Ratio +6 % | Ratio +6 % | Ratio +6 % | TOST (heurística de P-14.1) |
| Dulzor | 4:6 con el 1.er vertido **menor** | 2.ª fase a 70 °C | Ratio +6 % | CAMP (Kasuya) · medida en goteo (Frost 2020) |
| Floral o frutal | 4:6 con el 1.er vertido **mayor** | Receta del café | Receta del café | CAMP (Kasuya) |
| Cuerpo | Receta del café · recomienda metal o inmersión | igual | igual | TOST/FAB (filtro) |
| Intensidad | Ratio −6 % | Ratio −6 % | Ratio −6 % | Mecánica |

**Dos verdades incómodas:**

- Seis perfiles, pero solo **cuatro palancas reales**: la ratio (fuerza), el reparto 4:6, la 2.ª fase del Switch y el filtro. Cuerpo no mueve números: lo da el filtro. Equilibrio y Redondez se fusionaron (E-4) porque daban la misma receta.
- **El perfil nunca toca temperatura ni molienda.** Esas dos las fija el café. Los chequeos lo verifican en todas las combinaciones permitidas de perfil × configuración (6 × 8, menos las bloqueadas).

---

## 5. Paso 3 · ¿Con qué lo preparas?

### 5.1 Configuración = cafetera + filtro

| id | Configuración | Clics base (K-Ultra) | Origen del dato |
|---|---|---|---|
| `v60-papel` | V60 · papel | 73 (`0.7.3`) | Centro del rango con papel, 53–92 (Honest Coffee Guide, TOST). **Provisional** |
| `v60-able` | V60 · Able Kone | 100 (`1.0.0`) | Tuyo |
| `v60c-papel` | V60 cerámico · papel | 73 | Igual que V60 con papel; pide más precalentado |
| `switch-papel` | Switch · papel | 80 (`0.8.0`) | Tuyo |
| `ap-metal` | AeroPress · disco metálico | 70 (`0.7.0`) | Tuyo |
| `ap-papel` / `apgo-papel` | AeroPress / AeroPress Go · papel | 70 | **INF**: tu 0.7.0 es con disco. Calibra |
| `sifon-tela` | Sifón · tela | 75 (`0.7.5`) | Tuyo |

### 5.1b Able Kone: ¿más fino o más grueso que el papel? (revisado 12-dic)

**No hay norma de la SCA sobre filtros metálicos**, y las fuentes de baristas y fabricantes se contradicen:

| Dirección | Fuente | Por qué | Nivel |
|---|---|---|---|
| Más grueso | Ratio Coffee, centro de ayuda del Able Kone (lo vende con su dripper) | Evita que rebalse y deja pasar menos sólidos a la taza | FAB |
| Más grueso | Difford's Guide | Los agujeros del metal son más grandes que el poro del papel | TOST |
| Más fino | Keith Gehrke, fundador de Able, citado por Oil Slick Coffee | La cama de café molido más fino hace de filtro | FAB (vía tercero) |
| Más fino | Prima Coffee, tabla de molinos manuales: Able Kone 35 clics frente a 45 del V60-02 en Comandante | Mismo argumento | TOST |
| Más fino | Cook's Illustrated | El agua pasa más rápido que por papel | TOST |
| Más grueso | Tu dato: 1.0.0 en K-Ultra, por encima del rango con papel | Tu taza | TUYO |

**La lectura:** las dos posturas no se pelean por el sabor, sino por el **drenaje**. Muy fino rebalsa o se atasca; muy grueso pasa rápido y sin cama que retenga finos. Por eso Bloom no aplica una regla fija por filtro:

1. Parte de **tu 1.0.0** (es el único dato medido con tu molino y tu Able Kone).
2. Ajusta por el drenaje, con la meta del V60 (3:00–3:30), medida con la Bookoo (`ableKoneGrindHint`):

| Lo que pasa | Cambio |
|---|---|
| Rebalsa o termina después de 3:30 | +3 clics (más grueso) |
| Termina antes de 3:00 y sabe débil o ácido | −3 clics (más fino) |
| Termina antes de 3:00 con mucho sedimento | −3 clics (la cama retiene finos) |
| Termina entre 3:00 y 3:30 | Igual |

Sigue siendo un cambio por taza. La regla es INF hasta juntar tus datos.

### 5.2 Cómo recomienda

Orden (`recommendConfigs`):

1. La configuración donde ya tienes una versión ⭐ de **este café**.
2. La preferida por el perfil (tabla abajo), en ese orden.
3. La última que usaste.
4. El resto de tu equipo.

Muestra las 2 primeras arriba, con su porqué, y todas las demás debajo. Nunca recomienda algo que no tienes.

| Perfil | Recomienda | Por qué | Fuente |
|---|---|---|---|
| Claridad y ligereza | V60 papel → V60 cerámico → Switch → AeroPress papel | El papel retiene finos y aceites | AeroPress (vía Perfect Daily Grind) · Cook's Illustrated |
| Floral o frutal | V60 papel → V60 cerámico | Única palanca publicada para brillo: 4:6 | Kasuya (CAMP) |
| Dulzor | Switch → V60 papel | Dos palancas de campeón para dulzor | Kasuya (CAMP) |
| Cuerpo | AeroPress metal → V60 Able Kone → Sifón | El metal deja pasar finos y aceites | Cook's Illustrated · AeroPress |
| Intensidad | AeroPress (cualquiera) | Acepta ratios cortas | Campeones WAC (CAMP) |
| Equilibrio y redondez | Tu última configuración primero; sin historial, AeroPress metal → V60 Able Kone → Sifón | Lo que ya conoces manda; si no, más cuerpo sin subir la concentración | INF |

Lo dice la fabricante: según AeroPress, el filtro metálico deja pasar los aceites y da una taza con algo más de cuerpo, mientras que el microfiltro de papel los retiene y da un perfil más limpio. Y en la prueba de Cook's Illustrated, el café del filtro metálico tuvo claramente más cuerpo, por las partículas finas, y supo apenas más débil que el de papel.

---

## 6. Paso 4 · La receta

### 6.1 Cómo se calcula

`computeRecipe(café, configuración, perfil, agua?)` aplica bloom-motor §1 tal cual, más el filtro y el perfil:

```
temperatura = temp_por_tueste(familia)            # AeroPress usa su columna; Switch 85–96; sifón 88–93
            + Δ proceso + Δ (altura o variedad)   # tope ±4 °C
clics       = base(configuración) + Δ tueste
            + Δ proceso + Δ (altura o variedad) + Δ frescura   # tope ±6 sobre la receta del tueste
ratio       = centro(método ∩ tueste ∩ proceso)  → palanca del perfil si es de ratio
dosis       = agua ÷ ratio
bloom       = frescura (en V60 4:6, el 1.er vertido es el bloom)
agitación   = la más baja de las filas aplicadas
```

Los pasos de Brew Mode salen de la **plantilla del método** del seed, escalada a la dosis: V60 → `kasuya-46` (tiempos del seed), sifón → Blue Bottle, AeroPress → base AeroPress. El Switch necesita su plantilla (Kasuya híbrido): falta cargarla al seed con fuente (P-38).

### 6.2 Sello de confianza

Cada regla aplicada lleva su etiqueta de evidencia. La receta toma la más débil:

| Sello | Cuándo | Ejemplo |
|---|---|---|
| **Base sólida** | Todas las reglas son SCA, CAMP, FAB o tu propio dato | Lavado claro de altura en V60 con Able Kone |
| **Base media** | La más débil es TOST | Geisha natural en V60 papel |
| **Experimental** | Alguna es COM o INF | Kopi Luwak, co-fermentados, variedades nuevas |

Debajo del sello, la lista "Reglas aplicadas" muestra cada fila con su efecto: "Natural · −1,5 °C · +2 clics · TOST".

### 6.3 Dos ejemplos (verificados en `check.P-17.ts`)

**A. Geisha natural · claro · 9 días · sin altura · V60 papel · Floral o frutal**

| Paso | Temp. | Clics |
|---|---|---|
| Tueste claro | 94 °C | 73 − 3 |
| Natural | −1,5 | +2 |
| Geisha (no hay altura) | +1,5 | −2 |
| Frescura 9 días | 0 | 0 |
| **Resultado** | **94 °C** | **70 → `0.7.0`** |

Ratio 1:15,5 (V60 ∩ claro ∩ natural = 1:15–1:16) · **19,4 g → 300 g** · 4:6 brillante: **70 → 120 → 180 → 240 → 300 g** · agitación baja · 3:00–3:30 · **Base media**.

**B. Kopi Luwak · Wallacea · tueste medio (supuesto, confírmalo en la bolsa) · 20 días · AeroPress disco · Equilibrio y redondez**

85 °C (AeroPress, tueste medio) − 2 (Kopi Luwak) − 1 (Kopi Luwak · grano Gayo) = **82 °C** · clics 70 + 0 + 2 + 1 − 1 = **72 → `0.7.2`** · ratio 1:15 · **13,3 g → 200 g** · bloom 27 g por 30 s · agitación baja · **Experimental**. Aviso: "Estás preparando Kopi Luwak. No hay recetas publicadas con mediciones: es experimental y tu cata manda".

### 6.4 Recetas de autor y de campeón

No desaparecen. Pasan a "Otras recetas" y se preparan **tal cual** (D-18 sigue vigente), con una línea: "Esta receta no se ajusta a tu café". Lo que cambia es el punto de partida (R0):

```
1. ¿Hay una versión ⭐ o la mejor calificada de este café + configuración + perfil? → esa (R1)
2. Si no → la receta calculada por el motor v2
3. Las recetas de autor y de campeón se eligen a mano
```

---

## 7. Agua

### 7.1 Tus mezclas vigentes

Datos validados en el chat del 10-dic: etiqueta de Splendor (Ca 6,57 · Mg 1,26) y bicarbonato de sus análisis de laboratorio (41–44); etiqueta de Acqua Panna (Ca 31,5 · Mg 6,5 · HCO₃ 106). Dureza = Ca × 2,5 + Mg × 4,1; alcalinidad = HCO₃ × 0,82. Objetivo SCA: 68 / 40.

| Mezcla (por litro) | Dureza | Alcalinidad | Para qué |
|---|---|---|---|
| **Splendor 650 g + Panna 350 g** | ~51 | 52–54 | **Predeterminada hoy**: la más cercana a la SCA solo con aguas |
| Splendor 900 g + Panna 100 g | ~30 | 39–41 | Alcalinidad en 40, pero dureza baja |
| Dasani 460 g + Panna 540 g | ~57 | ~47 | Mejor punto con Dasani (Dasani tratada como casi destilada: ~) |
| Dasani 540 g + Panna 460 g | ~48 | 40 | Alcalinidad en 40 con Dasani |
| **Splendor 952 g + 48 g de concentrado de Epsom** | ~68 | 32–34 | **Llega al objetivo SCA.** Pendiente: conseguir la sal |
| Mezclas con Tesalia (seed v2) | — | — | Se retiran de los selectores (`retired: true`), no se borran |

Corrección: en ese chat una respuesta dio "Dasani 46 % + Panna 54 % → 49 / 40". Las proporciones estaban invertidas: 46 % Dasani da 57 / 47 y 54 % Dasani da 48 / 40.

Concentrado de Epsom: 2,45 g de sal de Epsom (grado alimenticio) en 1 L de agua destilada = 1.000 ppm de dureza (Barista Hustle). Rotúlalo: no se bebe directo.

### 7.2 Qué hace el agua en la receta

- **No mueve ningún número.** No hay fuente que traduzca dureza o alcalinidad en °C o clics.
- **La vista previa dice cuánto mezclar.** Ejemplo A (V60, 550 g a calentar): 358 g de Splendor + 192 g de Panna.
- **Se guarda en cada taza** (`waterBlendId`), para que el aprendizaje compare.
- **Cambiar de agua cuenta como el cambio de esa taza.** Si cambias el agua, Bloom no propone otro ajuste en la misma taza.
- Aviso sobre la predeterminada: con alcalinidad de 52–54, el bicarbonato amortigua la acidez (doc de agua §1). En cafés de perfil Floral o frutal, Bloom lo menciona; la solución de fondo es la mezcla con Epsom.

---

## 8. Cata en 3 temperaturas (reemplaza "Sirve en 3 tiempos" como evaluación)

### 8.1 Por qué tres momentos

Barista Hustle explica que para tener el cuadro completo de un café hay que probarlo en un rango amplio de temperaturas y observar cómo cambia el sabor al enfriarse, y su protocolo hace la tercera pasada tibia, a 45 °C. En el protocolo de la SCA, la acidez, el cuerpo y el balance se califican a medida que el café se enfría, entre 160 y 140 °F (71–60 °C).

Un matiz que la app debe respetar: en el estudio de UC Davis, entre 56 y 71 °C la temperatura casi no cambió cómo se juzgaron la intensidad del sabor, la acidez y la sensación en boca. Por eso los momentos están separados, y el último baja hasta ~45 °C.

| Momento | Rango objetivo | Cómo lo sabe Bloom |
|---|---|---|
| Caliente | 62–70 °C | Termómetro, o estimación del modelo de enfriamiento (~) |
| Tibio | 52–60 °C | Igual |
| Al enfriarse | 40–48 °C | Igual. Puede caer después de los 10 minutos del plan de servicio |

### 8.2 Qué preguntas hace

En cada momento: "¿Cómo sabe?" con chips de síntomas (de la brújula, bloom-motor §6) y "Me gusta así". Al final: la nota de 5 niveles de siempre (product §10.1).

| Chip | Diagnóstico |
|---|---|
| Ácido punzante · Salado · Aguado · Final corto | Subextraído |
| Amargo · Astringente · Seco · Plano | Sobreextraído |
| Rico pero débil | Falta fuerza |
| Demasiado intenso | Sobra fuerza |

### 8.3 Cómo decide (heurística, INF)

| Lo que reportas | Qué hace Bloom |
|---|---|
| El mismo diagnóstico en **2 o 3 momentos** | Un cambio para la próxima taza |
| El diagnóstico en **1 solo momento** | Lo guarda como pista; actúa si se repite en la próxima taza (R3) |
| Subextraído en un momento y sobreextraído en otro | No cambia nada y te pregunta cuál pesó más |
| Todo "Me gusta así" | Sin cambio; propone ⭐ si la nota es 5 |

El cambio sigue la brújula: subextraído → 3 clics más fino; sobreextraído → 3 clics más grueso; fuerza → ratio un punto. En el sifón, la palanca primera es el contacto (±15 s). **Un solo cambio por taza.**

El plan de servicio de P-15 (40 + 70 + 70 ml) se queda para cuando sirves a alguien. Cuando catas tú, manda la temperatura, no el minuto.

---

## 9. Equipo y hardware

**Mi equipo (reemplaza P-16 §2.3):**

| Implemento | Estado |
|---|---|
| Molino 1Zpresso K-Ultra | **Único molino.** 1 clic = 20 µm, 100 por vuelta. Bloom guarda clics enteros y muestra `v.n.c`. Pide un `offset_cero` si recalibras |
| Báscula Bookoo Themis Ultra | Peso, caudal y batería en vivo; tara y timer por Bluetooth (validación del 7-dic) |
| V60 (papel o Able Kone Mini), V60 cerámico (papel) | Lo tienes |
| Hario Switch | Solo con papel por ahora. El Able Kone le calza, pero no entra al motor hasta que lo decidas |
| AeroPress estándar | Papel y disco de acero |
| AeroPress Go | Solo papel. Falta su capacidad máxima de agua (P-37) |
| Sifón con filtro de tela | Lo tienes |
| Melodrip | Lo tienes (P-16) |
| Espresso | Sale de "Hacer café" mientras te enfocas en estos métodos (E-7) |

**Leburry: sale de toda la app** (Mi equipo, Setup, seed de equipo, la tabla del fabricante de P-16 §2.3, el aviso P-34 y cualquier texto "En tu Leburry"). Donde una receta tenía clics de Leburry (por ejemplo Simpo Brew, "15 clicks"), se muestra el descriptor del autor ("molienda media") sin número hasta que George dé su punto en K-Ultra (P-41). Bloom no convierte clics entre molinos (D-26). Las recetas de campeones siguen mostrando el molino y ajuste **del autor** como referencia.

**Bookoo en este flujo:** en V60 y Switch, la meta acumulada ("hasta 120 g") se lee en vivo y el paso avanza al llegar, con el tiempo como respaldo. El caudal sirve para el aviso "vierte más lento". Bloom lleva su propio reloj (la balanza no deja cambiar de modo). Va después del spike de la validación del 7-dic.

---

## 10. Qué reemplaza

| Documento | Sección | Qué pasa |
|---|---|---|
| product v0.6 | §6 Flujo 1 | Reemplazado por §2 de P-17 |
| product v0.6 / P-14.1 | §11 "proceso, variedad y altitud solo contexto" y "ajuste por tueste ±1 °C" | **Reemplazado** por el motor v2. Se mantienen: techo por ebullición local, límites por método, una variable por objetivo |
| P-14.2 | 5 perfiles | 6 perfiles (§4). La predicción por notas del tostador se mantiene |
| P-15 | D-19 "Recomendado" como punto de partida | El punto de partida es la receta calculada (§6.4). Simpo Brew sigue como receta de autor, tal cual |
| P-15 | D-22 mezclas con Tesalia | Mezclas con Panna y Epsom (§7) |
| P-15 | D-23 servicio | Servicio se queda; la evaluación pasa a la cata en 3 temperaturas (§8) |
| P-16 | Mi equipo, molino Leburry y su tabla (§2.3), P-28, P-34 | §9: el Leburry sale de toda la app |
| P-16 | D-28 | Se aclara su alcance (D-31) |

---

## 11. Decisiones propuestas (para `bloom_decisions.md`)

> **D-30 · Café primero.** Hacer café = Café → Perfil → Configuración → Receta → Brew Mode → Cata. El café puede venir del stock o describirse sin registrarlo (tueste obligatorio; proceso, variedad, altura y días opcionales).

> **D-31 · Motor de recetas v2.** `bloom-motor-de-recetas.md` v1.0 reemplaza a P-14.1 §11: tueste fija la temperatura; proceso, altura o variedad y frescura suman deltas con topes de ±4 °C y ±6 clics. Cada regla lleva su evidencia y la receta muestra un sello (base sólida, base media, experimental). Lo que el usuario declara de su café es 👁; D-28 sigue aplicando al café del autor de una receta.

> **D-32 · Configuración = cafetera + filtro.** Clics base por configuración. Datos sin fuente propia (AeroPress con papel, V60 con papel) se marcan provisionales hasta calibrar.

> **D-33 · Seis perfiles, una palanca.** Equilibrio y redondez (fusionados), Claridad y ligereza, Dulzor, Floral o frutal, Cuerpo, Intensidad. El perfil nunca toca temperatura ni molienda; mueve la ratio, el reparto 4:6 o la 2.ª fase del Switch, o solo cambia la configuración recomendada.

> **D-34 · Recomendación de configuración.** Orden: versión ⭐ de este café → preferencia del perfil (con fuente) → última usada → resto de tu equipo. Muestra 2 y deja elegir cualquiera.

> **D-35 · Receta calculada como punto de partida.** R0: historial de este café + configuración + perfil → receta del motor v2. Recetas de autor y de campeón en "Otras recetas", tal cual.

> **D-36 · Cata en 3 temperaturas.** Caliente (62–70 °C), tibio (52–60 °C), al enfriarse (40–48 °C). Un diagnóstico en ≥ 2 momentos genera un cambio; en uno solo, una pista. Diagnósticos opuestos no cambian nada y preguntan.

> **D-38 · Método primero y bloqueo sin palanca.** El flujo principal es café → perfil → configuración. Hay un flujo secundario "Elegir método primero" que lleva a la misma receta. Un perfil sin palanca en una configuración se bloquea (Floral o frutal fuera de V60; Cuerpo con papel) y Bloom sugiere configuraciones que sí sirven.

> **D-39 · Equipo final (12-dic).** Molino único: 1Zpresso K-Ultra (el Leburry sale de la app). Configuraciones: V60 papel, V60 Able Kone, V60 cerámico papel, Switch papel, AeroPress papel, AeroPress disco, AeroPress Go papel, Sifón tela. Melodrip y Bookoo Themis Ultra se mantienen.

> **D-37 · Agua.** Predeterminada: Splendor 65 % + Acqua Panna 35 %. Alternativas: Splendor 90/10, Dasani + Panna (46/54 y 54/46), Splendor + concentrado de Epsom (952/48, pendiente). Tesalia se retira de los selectores. El agua no mueve parámetros; se guarda en cada taza y cuenta como el cambio de esa taza.

**Tus decisiones** (las tachadas están cerradas; las abiertas usan el valor por defecto y Claude Code lo aplica):

| # | Pregunta | Supuesto mientras tanto |
|---|---|---|
| E-1 | ¿"Ligero" es más claro que "claro" (nórdico)? | Sí, como en el motor |
| E-2 | Para V60, ¿la plantilla de pasos es el 4:6 o Simpo Brew escalado? | 4:6: es la que trae la palanca de dulzor y brillo |
| E-3 | ¿Base de clics para V60 con papel: 73 (centro del rango) o tu dato? | 73, provisional |
| ~~E-4~~ | Equilibrio y Redondez | **Fusionados** (George, 12-dic) |
| ~~E-5~~ | Switch con Able Kone | **Solo papel por ahora** (George, 12-dic) |
| ~~E-6~~ | Leburry | **Sale de toda la app** (George, 12-dic) |
| E-7 | ¿Espresso sale de "Hacer café" por ahora? | Sí, sigue en "Otras recetas" |
| E-8 | ¿Qué tueste tiene tu Kopi Luwak de Wallacea? | Medio, solo para el ejemplo B |

**PENDIENTES nuevos:**

| # | Tema | Mientras tanto |
|---|---|---|
| P-35 | Calibrar el cero del K-Ultra | `offset_cero = 0` |
| P-36 | Able Kone: sin regla única en las fuentes (§5.1b) | Parte de tu 1.0.0 y ajusta por drenaje con `ableKoneGrindHint` |
| P-37 | Capacidad máxima de agua de tu AeroPress Go | Aviso en la receta |
| P-38 | Plantilla Switch (Kasuya híbrido) con tiempos y fuente | Solo parámetros, sin pasos con tiempo |
| P-39 | Figma: "Describe tu café", rejilla de 6 perfiles, tarjeta de configuración recomendada, sello de confianza, cata por momento | Componentes existentes + `TODO(ds-pendiente): P-39` |
| P-41 | Simpo Brew y recetas con clics de Leburry: punto en K-Ultra | Descriptor del autor sin número |
| P-40 | Reemplazar filas INF con tus datos (Kopi Luwak, Gayo, nitrógeno, variedades nuevas, frescura > 15 días) | Se muestran como experimental |

---

## 12. Fases

| Bloque | Contenido | Fase |
|---|---|---|
| P-17a | Motor v2 (`recipe-engine.P-17.ts`), "Describe tu café", Mi equipo nuevo, configuraciones | 3 |
| P-17b | Perfiles (6), bloqueo y flujo método primero, recomendación de configuración, sello y reglas visibles, R0 nuevo | 3 |
| P-17c | Mezclas de agua v3 (seed), plan de agua con Panna | 3 |
| P-17d | Cata en 3 temperaturas + `diagnoseTasting` conectado a R1–R8 | 4 |
| Bookoo | Metas en vivo en Brew Mode | Después del spike |

---

## 13. Prompt para Claude Code

Está en `docs/prompts/P-17.md`. Es la versión final: incluye este documento, el motor, los chequeos, las decisiones cerradas y los valores por defecto de las abiertas.

---

## Fuentes

**Del proyecto:** `bloom-motor-de-recetas.md` v1.0 y `Fuentes ratios de cafe.md` (12-dic) · `bloom_product_1.md` v0.6 §6, §10, §11 · P-14.2 · P-15 · P-16 · `docs/hardware/bookoo-themis-ultra-validacion.md` · doc "Bloom: agua, tiempos de servicio…" · chat "Mezcla de aguas minerales SCA" (10-dic, etiquetas de Splendor y Acqua Panna).

**Filtro:** [Ratio Coffee, Able Kone Troubleshooting](https://help.ratiocoffee.com/able-kone-troubleshooting) · [Oil Slick Coffee, «Kone From Able Brewing»](https://oilslickcoffee.com/reviews/kone-from-able-brewing/) · [Prima Coffee, guía de molienda para molinos manuales](https://prima-coffee.com/hand-grinder-grind-size-guide/) · [Difford's Guide](https://www.diffordsguide.com/encyclopedia/1049/whisky/highland-park-distillery/visitor-centre) · [Cook's Illustrated, «The Final Word on Coffee Filters»](https://www.americastestkitchen.com/how-tos/5632-the-final-word-on-coffee-filters) · [Perfect Daily Grind, papel vs. metal en AeroPress (2023)](https://perfectdailygrind.com/2023/04/how-do-paper-and-metal-aeropress-filters-compare/).

**Cata y temperatura:** [Barista Hustle, «Time and Temperature»](https://www.baristahustle.com/?p=168984) · [SCAA Cupping Protocols](https://www.scribd.com/document/428096283/cupping-protocols-pdf) · [Cotter, Ristenpart y Guinard, UC Davis 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9712614).
