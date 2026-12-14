# P-18 · Brew Review: evaluación estandarizada de la taza

Fecha: 14-dic-2026 · **v1.1** (revisada contra la hoja del WBrC 2026 y los formularios de la SCA) · Estado: **lista para Claude Code** (decisiones en §10; las abiertas llevan valor por defecto)

Extiende y en parte reemplaza P-17 §8 (cata en 3 temperaturas) y product §10.1 (los 9 chips de síntomas). Archivos en `docs/`:

| Archivo | Qué es | Estado |
|---|---|---|
| `brew-review.P-18.ts` | Lógica pura: perfil buscado, puntaje, estados, lectura en texto, calidad, defectos, vocabulario de síntomas | Compila en `strict` |
| `check.P-18.ts` | Chequeos para portar a Vitest | **296 pasan** |
| `prompts/P-18.md` | Prompt para Claude Code | v1.1 |

Límite: no inspeccioné el código de la app. Los chequeos corren sobre las tablas de P-18, no contra el repo. Por eso el prompt empieza con una auditoría (¿ya existe el bloque D de P-17?).

---

## 0. Qué cambió en v1.1 tras revisar las hojas

| Qué encontré | Qué cambia |
|---|---|
| La hoja WBrC 2026 puntúa **7 dimensiones** (aroma, sabor, retrogusto, acidez, dulzor, sensación en boca, general) y la SCA-104 puntúa esas mismas en "impresión de calidad". Ambas separan cuánto hay de algo de qué tan bueno es | **Paso 2 ahora puntúa la calidad de las mismas 6 dimensiones** (antes eran 4 ítems propios, uno de ellos "Balance"). El "General" de las hojas es la nota 1–5 del final |
| La hoja WBrC describe el retrogusto por **cuánto dura** (largo/corto) y la SCA-103 por su intensidad | Bloom sigue al WBrC: **retrogusto = duración** (E-16). Cuerpo pasa a "ligero ↔ pleno", como la hoja |
| El WBrC juzga el **aroma primero y rápido**, sigue evaluando mientras se enfría y da el general al final, cuando ya se enfrió | El aroma ya iba primero; ahora lleva una pista ("huélelo antes del primer sorbo"). La nota 1–5 se pide al final y su texto dice "piensa en toda la taza". Esto respalda D-36 |
| La SCA-103 omite la fragancia en café filtrado | Bloom evalúa solo aroma. Coincide |
| Las **9 casillas CATA** del formulario descriptivo de la SCA son 9 familias | Las 9 familias de Bloom son esas mismas; "Fermentado" pasa a "Ácido o fermentado" y se limita a 3 por taza |
| El formulario afectivo de la SCA tiene un campo de **defectos de taza** (mohoso, fenólico, papa) | "Sabor extraño" gana un detalle opcional con esas 3 opciones. **No cambian la receta**: suelen venir del grano |
| **Claridad** y **amargor** sí tienen anclaje parcial: el WBrC evalúa claridad dentro del aroma y penaliza el amargor persistente en el retrogusto | Se mantienen como atributos de Bloom, ahora con ese respaldo explicado (§8) |
| El WBrC **pondera todas las dimensiones por igual** | Mis ponderaciones por perfil no tienen contraparte en ninguna hoja. Es correcto (miden ajuste a un perfil, no calidad), pero queda explícito como hipótesis (P-42) |
| El orden de los atributos | Ahora sigue el de la hoja: aroma, sabor, acidez, dulzor, cuerpo, … El retrogusto va después de la boca porque se juzga al tragar |

---

## 1. Qué pediste y dónde se responde

| Pregunta | Qué la responde | Pantalla |
|---|---|---|
| ¿Qué conseguimos? | Perfil sensorial: 8 atributos de intensidad en 5 niveles + familias de sabor | Paso 1 · Descubre tu taza |
| ¿Qué tan bien quedó? | Calidad de 6 dimensiones + síntomas por momento + la nota 1–5 de siempre | Paso 2 · Evalúa la experiencia |
| ¿Conseguimos lo que buscábamos? | Lo obtenido frente al **perfil que elegiste** (D-33), con radar y lectura | Paso 3 · Valida tu perfil |

El nombre "Brew Review" es interno. En pantalla se mantiene **"Evaluar receta"** (D-17).

### Choques con Bloom (siguen vigentes desde v1.0)

| # | Choque | Qué hace P-18 |
|---|---|---|
| 1 | La propuesta usa 5 objetivos y Bloom ya tiene **6 perfiles** (D-33) | Se mapean: Equilibrado→Equilibrio y redondez · Brillante→Floral o frutal · Dulce→Dulzor · Cuerpo→Cuerpo · Claridad→Claridad y ligereza. **Intensidad** se diseña (§5.2) |
| 2 | **Tres vocabularios de síntomas**: product §10.1 (9), P-17 §8 (11), propuesta (8) | Uno solo: P-17 + `sabor_extrano` (D-44) |
| 3 | La propuesta evalúa una vez en 60–90 s; Bloom ya evalúa en **3 temperaturas** (D-36) | Perfil y calidad se captan **una vez** (por defecto "caliente"); los otros dos momentos son solo chips |
| 4 | "¿Volverías a preparar…?" duplica la nota 1–5, de la que dependen R1–R8 | Se mantiene la nota 1–5 (es el "General" de las hojas). No se agrega la pregunta (D-47) |
| 5 | **Modo profesional** (0–15, 1–9, TDS, rendimiento) | Fuera de V1 (D-46): TDS y cupping SCA están en "Descartar del MVP" |
| 6 | La tabla "sensación → causa → ajuste" se superpone con la brújula y a veces la contradice | Los cambios de receta salen solo de `diagnoseTasting` + R1–R8 (D-45) |
| 7 | `plano`: product §10.2 = subextracción; bloom-motor §6 y P-17 = **sobreextracción** | Se deja P-17 y se registra P-44 |
| 8 | El ejemplo de la propuesta no cuadra con su propia matriz (daría 100 %) | Se rehace en §5.4 |
| 9 | La propuesta omite la **intensidad de sabor** | Se agrega `sabor` como 8.º atributo (E-11) |
| 10 | "Barista frente a cliente" requiere datos de terceros (D-04) | Fuera de V1 (P-47) |
| 11 | "Estado de la receta: exitosa, con oportunidad de mejora" mezcla cumplimiento y calidad | Se quita: son dos indicadores separados |

---

## 2. Flujo y estados

```mermaid
flowchart TD
  F[Fin del brew · Evaluar receta] --> P1[Paso 1 · Perfil sensorial]
  F -. Más tarde .-> PEN[Cata pendiente en Home]
  PEN --> P1
  P1 --> P2[Paso 2 · Calidad + síntomas del momento]
  P2 --> P3[Paso 3 · Resultado frente al perfil]
  P3 --> M2[Tibio: solo chips]
  M2 --> M3[Al enfriarse: solo chips]
  M3 --> N[Nota 1–5 · General · ⭐ si es 5]
  N --> NX[Para la próxima taza · diagnoseTasting → R3–R5]
```

| Etapa | Qué se capta | Cuándo | Se guarda |
|---|---|---|---|
| `perfil` | 8 atributos + familias de sabor | Una vez, en el momento elegido (**caliente** por defecto) | Al responder cada atributo |
| `calidad` | 6 ítems de calidad + chips del momento | Mismo momento | Al terminar el paso |
| `momentos` | Solo chips de síntomas o "Me gusta así" | Tibio (52–60 °C) y al enfriarse (40–48 °C) | Por momento; se puede saltar |
| `nota` | Nota 1–5 ("General") | Al final, ya frío, o "Terminar ahora" | Al responder |
| `completa` | — | — | `snapshot` del resultado |

Reglas:

- **El resultado del Paso 3 aparece apenas termina el Paso 2** (depende solo del perfil). La propuesta de cambio para la próxima taza aparece cuando `diagnoseTasting` tiene datos de ≥ 2 momentos, o al terminar.
- **Por qué "caliente" por defecto:** el protocolo de la SCA califica mientras el café se enfría entre 71 y 60 °C, que cae en el "caliente" (62–70 °C) de D-36. El usuario puede cambiarlo en el encabezado.
- **Por qué el aroma va primero:** la hoja del WBrC lo juzga apenas se sirve, porque se va rápido al enfriarse.
- **"Más tarde"** deja la evaluación en `stage: 'perfil'` y aparece como chip "Cata pendiente" en Home. Sin notificaciones push en V1.
- **Todo funciona sin conexión.** La lectura en texto son plantillas, no LLM.

---

## 3. Paso 1 · Descubre tu taza (descriptivo)

Objetivo: perfil descriptivo, **cuánto hay de cada cosa, no si es bueno**. No se muestra ningún valor esperado en este paso.

**Escala:** 5 niveles segmentados (Muy bajo · Bajo · Medio · Alto · Muy alto). Debajo, dos opciones separadas: **"No lo percibo"** (cuenta como nivel 1) y **"No sé identificarlo"** (no cuenta). Todas las preguntas son omitibles. Las anclas de los extremos son neutras: ninguna dice "bueno" o "malo".

**Orden fijo, el mismo para todos los perfiles** (reordenarlo según el perfil lo delataría):

| Atributo | Pregunta | Extremos | Equivale en las hojas |
|---|---|---|---|
| Aroma | ¿Qué tan intenso es su aroma? *Huélelo primero, antes del primer sorbo: se va rápido.* | Sutil → Intenso | Aroma |
| Sabor | ¿Qué tan intenso es el sabor en general? | Suave → Intenso | Flavor |
| Acidez | ¿Qué tan intensa es su acidez, esa sensación de frescura? | Baja → Alta | Acidity |
| Dulzor | ¿Qué tan dulce lo percibes naturalmente? | Imperceptible → Pronunciado | Sweetness |
| Cuerpo | ¿Qué tan lleno o espeso se siente en tu boca? | Ligero → Pleno | Mouthfeel |
| Claridad | ¿Qué tan fácil es distinguir sus sabores? | Difuso → Definido | *(Bloom; el WBrC la juzga en el aroma)* |
| Retrogusto | ¿Cuánto dura el sabor agradable después de tragar? *Espera unos segundos después de tragar.* | Corto → Largo | Aftertaste |
| Amargor | ¿Qué tan intenso es su sabor amargo? | Imperceptible → Pronunciado | *(Bloom; el WBrC lo penaliza en el retrogusto)* |

**Sabores (opcional):** las 9 familias en chips, **máximo 3**: Frutal, Floral, Dulce, Cacao y frutos secos, Especiado, Tostado, Vegetal, Ácido o fermentado, Otros. Son las 9 casillas CATA del formulario descriptivo de la SCA. Los descriptores específicos de la rueda quedan para el modo profesional.

**Accesibilidad:** cada escala es un `radiogroup` de 5 radios (objetivo táctil ≥ 48 px); el nivel nunca se comunica solo por color.

---

## 4. Paso 2 · Evalúa la experiencia (afectivo)

Texto de apertura: *"Ahora, según tu gusto: no importa si hay mucho o poco de algo, importa qué tan bueno es."* Esa frase es la clave del paso: el WBrC dice que una acidez alta o baja puede puntuar muy bien si su calidad es buena, así que la calidad **no se deduce** de la intensidad del Paso 1.

**Calidad percibida: las mismas 6 dimensiones que puntúan la SCA-104 y la hoja del WBrC**, en 5 niveles (Deficiente · Aceptable · Buena · Muy buena · Excelente), todas omitibles:

| Ítem | Pregunta |
|---|---|
| Aroma | ¿Qué tan agradable es su aroma? |
| Sabor | ¿Qué tan agradables son sus sabores? |
| Acidez | ¿Qué tan agradable es su acidez? |
| Dulzor | ¿Qué tan agradable es su dulzor? |
| Sensación en boca | ¿Qué tan agradable es su textura? |
| Retrogusto | ¿Qué tan agradable es lo que queda después de tragar? |

Claridad y amargor no tienen calidad propia: se leen dentro del sabor y del retrogusto, igual que en el WBrC. El **"General"** de ambas hojas (equilibrio entre componentes y cómo se sostiene al enfriarse) es la **nota 1–5** que se pide al final.

`qualityScore` = promedio de los respondidos, con 1 decimal. **Con menos de 4 de 6 no hay número** (se muestra "Evaluación parcial").

**¿Cómo sabe en este momento?** Los 12 chips del vocabulario único (D-44), cada uno con una línea de ayuda (ⓘ):

| Chip | Ayuda |
|---|---|
| Ácido punzante | Acidez agria o que pica, sin dulzor que la equilibre. |
| Salado | Un toque salino o de caldo en el fondo. |
| Aguado | Se siente diluido, con poca concentración. |
| Final corto | El sabor se apaga rápido al tragar. |
| Amargo | Un amargor que domina sobre el resto. |
| Astringente | Sensación seca o áspera que se queda en la boca. |
| Seco | Deja la boca seca al final. |
| Plano | Sabores poco expresivos, sin altos ni bajos. |
| Rico pero débil | El sabor es agradable pero se siente escaso. |
| Demasiado intenso | Más fuerza de la que quieres: concentrado, potente. |
| Sabor extraño | Una nota inesperada o desagradable que no sabes ubicar. No cambia la receta; queda anotada. |
| Me gusta así | Nada que corregir en este momento. |

- "Me gusta así" es **excluyente** con todos los demás.
- **Sabor extraño** abre un detalle opcional: **Mohoso** (olor o sabor a humedad, como de sótano) · **Fenólico** (sabor medicinal, a yodo o antiséptico) · **Papa** (sabor a papa cruda, terroso y vegetal). Texto de aviso: *"Estos sabores suelen venir del grano o de su proceso, no de la receta. Se anotan sin cambiar la receta."* No entra en el diagnóstico (D-45).

**La nota 1–5** ("¿Qué tal esta receta?", product §10.1) se pide al final, con la ayuda "Piensa en toda la taza, hasta que se enfrió", y sigue alimentando R1–R8 sin cambios.

**Tiempo:** 8 respuestas del Paso 1 + 6 de calidad + chips + nota son unas 16 interacciones. La hipótesis de la propuesta (60–90 s) no aplica a esta versión: se asume **≤ 2:30 min** y se mide con `durationMs` (P-45). Si pasa de eso, el recorte previsto es dejar 4 ítems de calidad (sabor, acidez, boca, retrogusto) y exigir 3 para el número (E-17).

---

## 5. Paso 3 · Valida tu perfil

La app ya sabe qué perfil elegiste (P-17), así que no se lo pregunta: compara.

### 5.1 Qué se muestra

1. **Estado** en palabras + "5 de 7 atributos en su rango". El porcentaje va como dato secundario (E-12).
2. **Radar** con el rango buscado como **banda** y lo obtenido como línea, más una **tabla equivalente** (Esperado · Obtenido · Resultado: ✓ / Superior / Inferior). El radar sirve para ver la forma; la tabla, para leer el valor exacto y para accesibilidad.
3. **Lectura** en 1–2 frases (plantillas): "El dulzor quedó dentro de lo que buscaba el perfil. Tu taza tuvo más cuerpo y menos claridad de lo que buscaba el perfil."
4. **Calidad percibida** como indicador aparte (ej. "4,3 / 5", o "Evaluación parcial"). Una taza puede cumplir el perfil y ser desagradable.
5. **Sello de la receta** (Base sólida / media / Experimental).
6. Los rangos buscados se rotulan **"~ Hipótesis de Bloom"**. Se muestran **después** de evaluar, nunca antes.
7. **Para la próxima taza:** el resultado de `diagnoseTasting` con el formato de product §10.4. Sin síntomas: "Sin cambio propuesto" (R8). Las acciones de la propuesta ("Guardar receta · Optimizar receta · Volver a preparar") ya existen: Bloquear ⭐ (R2) · Usar Vn+1 (R3–R5) · Preparar de nuevo (R1).

### 5.2 Perfil buscado y ponderaciones (hipótesis de diseño · INF · P-42)

Formato: **rango · peso %**. Cada columna suma 100. "—" = el perfil no espera nada: se registra pero no puntúa.

| Atributo | Equilibrio y redondez | Claridad y ligereza | Dulzor | Floral o frutal | Cuerpo | Intensidad |
|---|---|---|---|---|---|---|
| Aroma | 2–4 · 15 | 4 · 15 | 3 · 10 | 4 · 15 | 3 · 10 | 3–5 · 15 |
| Sabor | — | — | — | — | — | **4–5 · 40** |
| Acidez | 2–4 · 15 | 3–4 · 15 | 2–3 · 15 | **4–5 · 40** | 2–3 · 10 | 2–4 · 5 |
| Dulzor | 2–4 · 20 | 3 · 10 | **4–5 · 40** | 3 · 10 | 3–4 · 15 | 2–4 · 5 |
| Cuerpo | 2–4 · 15 | 1–3 · 5 | 3–4 · 10 | 2–3 · 5 | **4–5 · 40** | 3–5 · 5 |
| Claridad | 2–4 · 15 | **4–5 · 40** | 3–4 · 10 | 4 · 20 | 2–3 · 5 | — |
| Retrogusto | 2–4 · 10 | 3–4 · 10 | 3–4 · 5 | 3 · 5 | 4 · 15 | 4–5 · 20 |
| Amargor | 1–2 · 10 | 1–2 · 5 | 1–2 · 10 | 1–2 · 5 | 1–3 · 5 | 1–3 · 10 |

Qué viene de la propuesta y qué no:

- **Cinco columnas vienen de la propuesta** (valores y pesos tal cual), con **una excepción:** Equilibrio y redondez usa rangos 2–4 en lugar de un punto 3. "Equilibrado" significa que nada es extremo, no que todo sea exactamente medio; con el punto 3, una taza de "todo 4" sacaría 50 %. Si prefieres el punto 3, cambia la columna (E-13).
- **Intensidad es nuevo.** Se apoya en la intensidad de sabor y espera **menos dulzor (2–4)**: en goteo, el dulzor percibido bajó al subir la concentración (Frost 2020, ya citado en product §11).
- **Retrogusto** ahora es duración (largo/corto): los rangos no cambian, pero "retrogusto 4" se lee "dura bastante", no "es muy intenso".
- **Aroma, Retrogusto y Amargor en Intensidad** son suposiciones razonables sin fuente propia.
- **Los pesos no tienen contraparte en ninguna hoja:** el WBrC pondera todas las dimensiones por igual porque puntúa calidad. Aquí se mide ajuste a un perfil, que es otra pregunta. Por eso todo se rotula hipótesis.

### 5.3 Ajuste según el café (INF · E-14)

| Café | Cambia lo esperado |
|---|---|
| Tueste medio oscuro | Acidez con techo 3 · el amargor admite un nivel más |
| Tueste oscuro | Acidez con techo 2 · el amargor admite un nivel más |
| Descascarado húmedo o Kopi Luwak | Acidez con techo 2 · cuerpo desde 4 (ver *Fuentes ratios de cafe*, fila INF) |

La pantalla informa cuándo se ajustó ("Tueste oscuro: acidez esperada hasta 2"). Proceso, variedad, altura y método no ajustan nada todavía (P-42).

### 5.4 Cómo se calcula

Por cada atributo con expectativa y respuesta:

| Dónde cae | Crédito |
|---|---|
| Dentro del rango | 1 |
| A 1 nivel del rango | 0,5 |
| A 2 o más niveles | 0 |

`cumplimiento = Σ(peso × crédito) ÷ Σ(peso de lo respondido)`. "No sé" y lo omitido salen del cálculo; "No lo percibo" cuenta como nivel 1.

| Cumplimiento | Estado |
|---|---|
| 90–100 % | Perfil conseguido |
| 75–89 % | Muy cerca del perfil |
| 60–74 % | Perfil parcialmente conseguido |
| < 60 % | La receta necesita ajustes |
| Respondido < 60 % del peso, o falta el atributo clave | **Evaluación incompleta** (sin porcentaje) |

- **El porcentaje se muestra truncado**, no redondeado: 89,47 % se ve como 89 % "Muy cerca", no como 90 % "conseguido".
- **No hay "compuerta" aparte para el atributo clave.** Con peso 40, estar a un nivel ya baja el máximo a 80 %, así que no puede salir "conseguido" (lo verifica un chequeo para los 5 perfiles con atributo clave).
- **Sin precisión inventada:** con menos de 60 % del peso respondido no hay estado.

**Ejemplo (verificado en `check.P-18.ts`):** perfil Dulzor · V60 · tueste medio · lavado.

| Atributo | Esperado | Obtenido | Resultado | Puntos |
|---|---|---|---|---|
| Aroma | 3 | 3 | ✓ | 10 de 10 |
| Sabor | — | 3 | no puntúa | — |
| Acidez | 2–3 | 2 | ✓ | 15 de 15 |
| Dulzor | 4–5 | 4 | ✓ | 40 de 40 |
| Cuerpo | 3–4 | 5 | Superior | 5 de 10 |
| Claridad | 3–4 | 2 | Inferior | 5 de 10 |
| Retrogusto | 3–4 | 3 | ✓ | 5 de 5 |
| Amargor | 1–2 | 2 | ✓ | 10 de 10 |
| **Total** | | | **Perfil conseguido · 90 % · 5 de 7 en rango** | **90 de 100** |

Si en este mismo ejemplo se omite el retrogusto, el cumplimiento es 89,47 % → se muestra **89 % · Muy cerca**.

---

## 6. Datos y migración

`BrewSession` gana un campo opcional. **No se tocan** `calificacion`, `tasting`, `waterBlendId` ni lo demás de P-17.

```ts
interface BrewReview {
  modelVersion: 'P-18.1'
  captureMoment: Moment                      // 'caliente' por defecto
  // Copia de lo usado, para recalcular sin depender de la ficha del café:
  profile: Profile; roast: Roast; process: Process | null
  attrs: Partial<Record<Attr, Answer>>
  flavorFamilies: FlavorFamily[]             // máx. 3
  quality: Partial<Record<QualityItem, Level | null>>   // aroma, sabor, acidez, dulzor, boca, retrogusto
  defect?: FlavorDefect                      // 'mohoso' | 'fenolico' | 'papa', solo si marcó "Sabor extraño"
  stage: 'perfil' | 'calidad' | 'momentos' | 'nota' | 'completa'
  startedAt: number; completedAt?: number; durationMs?: number   // para medir el tiempo real (P-45)
  snapshot?: { status: ReviewStatus; pct: number | null; pctShown: number | null
               coverage: number; inRange: number; answered: number; quality: number | null }
}
```

- **Se guardan las respuestas crudas y un `snapshot` con la versión del modelo.** Si mañana cambia la matriz, las tazas viejas conservan el resultado con que se evaluaron.
- **Migración:** las tazas anteriores quedan con `review` indefinido ("sin evaluación de perfil"). Los chips antiguos de product §10.1 se pasan al vocabulario único con `LEGACY_SYMPTOM_MAP`; lo que no tiene equivalente exacto (Vacío, Falta dulzor, Falta cuerpo) va a `legacySymptoms` como texto. **No se inventan equivalencias.**
- `Symptom` en el motor gana `'sabor_extrano'`. `SYMPTOM_DIAG` es parcial, así que `diagnoseTasting` lo ignora sin tocar su lógica (si solo hay "sabor extraño", devuelve `sin_cambio`).

---

## 7. Lo que NO entra en V1

| Qué | Por qué | Cuándo |
|---|---|---|
| Modo profesional (0–15, 1–9, TDS, rendimiento, descriptores específicos, registro de temperatura) | Refractómetro/TDS y cupping SCA están fuera del MVP | V3. Hoy no se define conversión de los 5 niveles a 0–9 o 0–15 |
| Cambios de receta por desviación de perfil o por defectos | Se superpone con la brújula y R1–R8; "requiere validación experimental" (la propia propuesta) | Cuando haya ≥ 3 tazas del mismo café (P-42) |
| Barista frente a cliente | Datos de terceros (D-04) | V2 (P-47) |
| Exactitud de descriptores frente a lo que anuncia el tostador (el WBrC la puntúa de 0 a 3) | Hace falta un léxico notas → familias | V2 (P-46) |
| Uniformidad entre tazas repetidas (el WBrC la puntúa en el servicio obligatorio) | Requiere comparar sesiones de la misma receta | P-49 |
| Descriptores de boca y "sabores principales" de la SCA (áspero, metálico, aceitoso, suave, que seca; salado, ácido, dulce, amargo, umami) | Duplican chips y atributos existentes | Evaluar con datos |
| LLM en la lectura | No hay red al catar; las plantillas bastan | Fase 5+ |
| Notificaciones para "ya está tibio" | Permisos y fiabilidad offline | Después |

---

## 8. Qué está respaldado y qué hay que validar

Revisé el 14-dic-2026: reglamento oficial del WBrC 2026, hoja de jueces del servicio obligatorio 2026, SCA-103 (sept 2024) y el paquete de formularios CVA (mayo 2025).

| Componente | Estado |
|---|---|
| Separar evaluación descriptiva (intensidad) y afectiva (calidad) | **Respaldado:** SCA CVA (103 descriptiva, 104 afectiva). El reglamento WBrC también separa intensidad de calidad |
| 7 dimensiones: aroma, sabor, retrogusto, acidez, dulzor, boca, general | **Verificado** en el reglamento y en la hoja WBrC 2026 (escala 0–9, total /63) |
| Escala 0–15 descriptiva y 1–9 de impresión de calidad | **Verificado** en los formularios SCA. Bloom lo **adapta** a 5 niveles |
| Retrogusto como duración; cuerpo lleno/delgado; amargor persistente lo baja | **Verificado** en la hoja y el reglamento WBrC |
| Aroma juzgado primero y rápido; seguir evaluando al enfriarse; general al final | **Verificado** (procedimiento del reglamento WBrC) |
| Sin fragancia en café filtrado | **Verificado** (SCA-103) |
| Familias de sabor = casillas CATA | **Verificado** (formulario descriptivo SCA). El máximo de 3 es de Bloom |
| Defectos mohoso, fenólico, papa | **Verificado** (formulario afectivo SCA) |
| Claridad | **Anclaje parcial:** el WBrC la evalúa dentro del aroma. Bloom la extiende a toda la taza (adaptación) |
| Amargor | **Anclaje parcial:** el WBrC lo penaliza en el retrogusto y la SCA lo ofrece como "sabor principal" opcional. Bloom lo pide como intensidad de 5 niveles (adaptación) |
| Balance | Ya no es un ítem propio: lo cubre el "General" (nota 1–5), como en ambas hojas |
| Rangos y pesos por perfil | **Hipótesis (INF).** Ninguna hoja pondera: el WBrC da igual peso a cada dimensión |
| Porcentaje de cumplimiento y umbrales 90/75/60 | **Modelo propio de Bloom** |
| Ajuste por tueste y proceso | **INF** |
| Tiempo de la evaluación | **Hipótesis de usabilidad**, se mide con `durationMs` |

Notas de lectura:

- La numeración de secciones del reglamento WBrC 2026 no coincide entre el índice y el cuerpo, y la leyenda de la escala 0–9 se describe con palabras distintas en el reglamento y en la hoja. Por eso cito por tema y no replico las etiquetas de los niveles.
- El formulario afectivo de la SCA que revisé no lleva impreso el código "SCA-104" y su pie dice "Version 1 (June 2024)" mientras el descriptivo dice "Version 2": no leí el texto completo de la norma 104 (P-48).
- No se presenta como puntuación oficial SCA ni WBrC. Es una adaptación de sus principios para evaluar preparaciones individuales; la evaluación sensorial sigue dependiendo de la percepción y la calibración de quien cata.

---

## 9. Qué reemplaza

| Documento | Sección | Qué pasa |
|---|---|---|
| product v0.6 | §10.1 chips de síntomas (9) | Reemplazados por el vocabulario único (D-44). La nota 1–5 y los niveles se mantienen |
| P-17 | §8.2 chips de síntomas | Se amplía con `sabor_extrano` y su detalle de defectos; se agregan ayudas de una línea |
| P-17 | §8 y bloque D (pasos 12–13 del prompt) | Se reorganizan alrededor de los 3 pasos (§2). `diagnoseTasting`, R1–R8 y D-36 no cambian |
| P-17 | D-36 | Sigue vigente; P-18 solo define **cuándo** se capta cada cosa |
| Propuesta "Brew Review" | Matriz, ponderaciones, 3 pasos | Adoptada con las adaptaciones de §0 y §1 |

---

## 10. Decisiones

### Propuestas (para `bloom_decisions.md`)

> **D-40 · Brew Review son tres pasos sobre la cata existente, no un flujo paralelo.** Paso 1 perfil descriptivo (intensidad), Paso 2 calidad y síntomas, Paso 3 validación frente al perfil elegido. Descriptivo y afectivo van separados (SCA CVA, y la hoja WBrC separa intensidad de calidad).

> **D-41 · Escala de 5 niveles y 8 atributos de intensidad**, en el orden de la hoja WBrC: aroma, sabor, acidez, dulzor, cuerpo, claridad, retrogusto, amargor. Seis equivalen a dimensiones de las hojas; **claridad y amargor son adaptaciones de Bloom**. Retrogusto = duración. "No lo percibo" (nivel 1) y "No sé" (no cuenta) son distintos.

> **D-42 · El perfil buscado es un rango por atributo y por perfil, ponderado, oculto hasta evaluar y rotulado como hipótesis.** Sin expectativa = no puntúa. Se ajusta por tueste y por Kopi Luwak / descascarado húmedo (INF).

> **D-43 · Cumplimiento y calidad se muestran separados.** Estados por 90/75/60 sobre el porcentaje sin redondear; el porcentaje se trunca; con < 60 % del peso respondido no hay estado.

> **D-44 · Un solo vocabulario de síntomas:** el de P-17 + `sabor_extrano`. Los chips de product §10.1 y de la propuesta se retiran y se migran.

> **D-45 · Los cambios de receta salen solo de `diagnoseTasting` + R1–R8.** Las desviaciones de perfil y los defectos de taza se guardan como evidencia; no cambian la receta en V1. Un solo cambio por taza.

> **D-46 · El modo profesional queda fuera de V1.** El modelo no impide agregarlo (V3).

> **D-47 · La nota 1–5 de "¿Qué tal esta receta?" se mantiene y es el "General" de las hojas.** Se pide al final, ya frío. No se agrega "¿Volverías a preparar…?".

> **D-48 · La calidad percibida se puntúa en las mismas 6 dimensiones que la SCA-104 y la hoja WBrC** (aroma, sabor, acidez, dulzor, boca, retrogusto), separada de la intensidad. Sin ítem "Balance" propio. Número solo con ≥ 4 de 6 respondidos.

### Abiertas (usa el valor por defecto; no bloquea)

| # | Pregunta | Por defecto |
|---|---|---|
| E-9 | ¿Entra el modo profesional a V1? | No (D-46) |
| E-10 | ¿En qué momento se captan Paso 1 y 2? | Caliente (62–70 °C), editable |
| E-11 | ¿8 atributos (con Sabor) o 7? | 8. Sin Sabor, Intensidad no tiene qué medir |
| E-12 | ¿Porcentaje visible o solo estado? | Estado y "x de y en rango" primero; el porcentaje, secundario y truncado |
| E-13 | Equilibrio y redondez: ¿rango 2–4 o punto 3? | 2–4 |
| E-14 | ¿Ajustar lo esperado por tueste y proceso? | Sí, como en §5.3 |
| E-15 | `plano`: ¿subextraído o sobreextraído? | Como P-17 (sobreextraído); ver P-44 |
| E-16 | Retrogusto: ¿duración (WBrC) o intensidad (SCA-103)? | Duración |
| E-17 | Calidad: ¿6 ítems (como las hojas) o 4 para ir más rápido? | 6. Si `durationMs` pasa de 2:30 de mediana, pasar a 4 |

### Pendientes nuevos

| # | Tema | Mientras tanto |
|---|---|---|
| P-42 | Validar rangos y pesos con tazas reales (≥ 10 evaluaciones) y, si puedes, con otro catador | Todo se rotula "~ Hipótesis de Bloom" |
| P-43 | Figma: escala segmentada de 5, chips con ayuda, radar con bandas y tabla, tarjeta de resultado, chip "Cata pendiente", detalle de defectos | Componentes existentes + `TODO(ds-pendiente): P-43` |
| P-44 | Contradicción sobre `plano` (product §10.2 frente a bloom-motor §6 y P-17) | Se usa P-17; se registra |
| P-45 | Medir el tiempo real de la evaluación (hipótesis ≤ 2:30) | `durationMs` local |
| P-46 | Léxico notas del tostador → familias, para medir la exactitud de descriptores | No se construye |
| P-47 | Opinión del invitado frente a la del barista | No se construye |
| P-48 | Leer el texto completo de la norma SCA-104 (solo revisé el formulario) y confirmar sus etiquetas de la escala de 9 puntos | Se cita el formulario |
| P-49 | Uniformidad entre tazas repetidas de la misma receta (idea tomada del WBrC) | No se construye |

*(Nota de numeración: P-18 y P-19 ya existen como pendientes del DS en el log v1.1. Este documento se llama P-18 por continuidad con los prompts; los pendientes nuevos empiezan en P-42. El P-48 de la v1.0 ("revisar la hoja WBrC 2026") quedó resuelto el 14-dic-2026 y se reemplazó por el de arriba.)*

---

## 11. Fases

Entra en la **Fase 3 · Cata y aprendizaje** de `bloom-fases-salida-al-aire.md`, junto con P-17 bloque D. Si el bloque D ya se implementó, P-18 lo migra; si no, P-18 lo reemplaza.

| Bloque | Contenido |
|---|---|
| P-18a | Lógica, Dexie, migración de síntomas |
| P-18b | Pasos 1 y 2, "Cata pendiente" |
| P-18c | Paso 3: resultado, radar, tabla, lectura, integración con `diagnoseTasting` |

---

## Fuentes

- WCC, [2026 World Brewers Cup Official Rules and Regulations](https://static1.squarespace.com/static/65fb773fac2112270b71798a/t/6942b766a2a7f0622f09368d/1765980006073/2026+World+Brewers+Cup+Rules+and+Regulations.pdf): componentes de la evaluación, escalas, procedimiento de cata y enfriamiento, exactitud de descriptores.
- WCC, [2026 WBrC Compulsory Service Scoresheet](https://static1.squarespace.com/static/65fb773fac2112270b71798a/t/6942b8285a4885616b8e6796/1765980200379/2026+WBrC+Compulsory+Service+Scoresheet.pdf): las 7 dimensiones, escala 0–9, total /63. Índice de documentos: [wcc.coffee/rules-regulations](https://wcc.coffee/rules-regulations).
- SCA, [SCA-103-2024 Descriptive Assessment](https://static1.squarespace.com/static/584f6bbef5e23149e5522201/t/671f86dbe069633d51f3d6e6/1730119387854/AW_SCA-103_Descriptive-Assessment_Sept2024_Secured.pdf): atributos, escala de intensidad 0–15, CATA, fragancia omitida en café filtrado.
- SCA, [CVA Forms (mayo 2025)](https://library.sweetmarias.com/wp-content/uploads/2025/06/SCA-CVA-Forms-English-May-2025.pdf): formularios descriptivo y afectivo (8 filas, escala 1–9 de impresión de calidad, defectos).
- SCA, [The Coffee Value Assessment](https://sca.coffee/value-assessment) y [adopción de SCA-102/103/104](https://sca.coffee/sca-news/sca-new-cva-cupping-standards): marco y estándares vigentes.
- Del proyecto: `bloom_product.md` §10–11 · `bloom-motor-de-recetas.md` §6 · `Fuentes ratios de cafe.md` · P-17 §8 · `recipe-engine.P-17.ts`.
