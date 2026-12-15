# Bloom · Lógica de "Evaluar receta" (P-18 + D-49)

> Versión del 14 dic 2026. Resume cómo evalúa Bloom una taza después de Brew Mode y cómo esa evaluación cambia, o no, la receta.
> Las fuentes de verdad son el código: `src/lib/brew-review.ts` (copia de `docs/brew-review.P-18.ts`), `src/features/evaluation/review-flow.ts`, `src/features/evaluation/brew-adjust.ts` (R1–R8) y `src/lib/recipe-engine.ts` (`diagnoseTasting`).

## 1. Principios
- **Una sola cata, al final** (D-49, George, 14 dic). Se cata cuando la taza ya se enfrió un poco. Ya no hay momentos (caliente, tibio, al enfriarse) ni temperatura.
- **Tres pantallas.** Todo se guarda al tocarlo, en IndexedDB y sin red. Si cierras la app, retomas donde quedaste. En el inicio aparece "Cata pendiente" con el botón "Retomar".
- **El cumplimiento del perfil y la calidad van separados.** Una taza puede cumplir su perfil y no gustarte.
- **Solo la cata cambia la receta**, a través de su diagnóstico y las reglas R1–R8 (D-45). Las desviaciones del perfil y los defectos se anotan, pero no cambian la receta.
- **Un solo cambio por taza.** Así la taza siguiente dice si ese cambio funcionó.
- **Nunca se presenta lo inferido como hecho.** Los rangos de cada perfil son "~ Hipótesis de Bloom", no una norma de la SCA ni del WBrC.

## 2. Paso 1 · ¿Qué percibes en tu café? (descriptivo, sin juicio)
- **8 atributos de intensidad**, en una escala de 1 a 5: aroma, sabor, acidez, dulzor, cuerpo, claridad, retrogusto (duración) y amargor.
- Los niveles se llaman Muy bajo, Bajo, Medio, Alto y Muy alto.
- Cada atributo tiene dos respuestas aparte: "No lo percibo" y "No sé identificarlo". Son distintas.
- **Sabores que reconoces:** hasta 3 familias (Frutal, Floral, Dulce, Cacao y frutos secos, Especiado, Tostado, Vegetal, Ácido o fermentado, Otros). Si marcas una cuarta, sale la más vieja.
- Todo es opcional.

## 3. Paso 2 · ¿Cómo quedó tu café?
- **Calidad en 4 ítems** (D-49): sabor, acidez, sensación en boca y retrogusto.
  - Cada uno va de 1 a 5: Deficiente, Aceptable, Buena, Muy buena, Excelente.
  - Hay promedio (con 1 decimal) cuando respondes al menos 3 de los 4.
  - Aroma y dulzor ya se midieron como intensidad en el Paso 1.
- **Qué notaste en la taza**, con 12 síntomas y una ayuda "Qué es":
  - Extracción baja (subextraído): ácido punzante, salado, aguado, final corto.
  - Extracción alta (sobreextraído): amargo, astringente, seco, plano.
  - Fuerza: "débil pero rico" (le falta fuerza) y "demasiado intenso" (le sobra fuerza).
  - "Me gusta así" excluye a todos los demás.
  - "Sabor extraño" abre los defectos (mohoso, fenólico, papa). Un defecto se anota y no cambia la receta: es del café, no de la receta.
- **La nota de la receta**, de 1 a 5:
  - 1 = No me gustó
  - 2 = Le falta algo
  - 3 = Quedó bien
  - 4 = Muy rica
  - 5 = De campeonato

  Es el "General" de las hojas SCA y WBrC. Sin nota no hay resultado.

## 4. Paso 3 · Resultado y "Para la próxima taza"
### 4.1 Cumplimiento del perfil
Solo aparece si la receta tiene un perfil elegido. Las recetas del motor lo tienen. Las de autor, campeón y las bases no lo tienen; ahí se muestra "Tu perfil quedó registrado". (George: se les asignará perfil cuando se trabajen y se guarden.)

Cada perfil tiene, por atributo, un rango esperado y un peso. El rango se ajusta por tueste y proceso.

**Crédito por atributo:**
| Resultado | Crédito |
|---|---|
| Dentro del rango | 1 |
| A un nivel del rango | 0,5 |
| A dos niveles o más | 0 |

**Cálculo:**
- Porcentaje = Σ(peso × crédito) / Σ(peso respondido) × 100.
- Se muestra truncado: 89,9 % se ve como 89 %, nunca como "90 % conseguido".

**Estados:**
| Porcentaje | Estado |
|---|---|
| ≥ 90 | Perfil conseguido |
| ≥ 75 | Muy cerca del perfil |
| ≥ 60 | Perfil parcialmente conseguido |
| Menos de 60 | La receta necesita ajustes |

Si respondiste menos del 60 % del peso, o falta un atributo clave del perfil, el estado es **"Evaluación incompleta"**, sin porcentaje.

**En pantalla:**
- el estado;
- "N de M atributos en su rango · X %";
- una lectura en frases ("Tu taza tuvo más cuerpo y menos claridad de lo que buscaba el perfil");
- el radar, con la banda esperada y tu línea;
- la tabla Esperado (~) · Obtenido · Resultado;
- la calidad percibida, las familias de sabor y el defecto anotado.

### 4.2 Para la próxima taza (cambio de receta)
1. **Diagnóstico de la cata final**, con los síntomas de §3:
   - Solo síntomas de un tipo → ese diagnóstico.
   - Señales de falta y de exceso de extracción a la vez → **no cambia** y pregunta: "cuéntame cómo sale la próxima taza".
   - Sin síntomas de extracción o fuerza ("Me gusta así", sabor extraño, nada) → sin diagnóstico.
   - **D-49:** con una sola cata, un diagnóstico en la cata final basta para proponer el cambio. Antes hacía falta que se repitiera en 2 momentos.
2. **El diagnóstico entra a R1–R8 como clave** (subextraído, sobreextraído, falta de fuerza, sobra de fuerza). La primera candidata que aplica con tu equipo es el cambio.
   | Diagnóstico | Primera candidata | Segunda candidata |
   |---|---|---|
   | Subextraído | Molienda 1 paso más fina (−3 clics del K-Ultra) | +1 °C |
   | Sobreextraído | Molienda 1 paso más gruesa (+3 clics) | −1 °C |
   | Le falta fuerza | −10 g de agua | Más fina |
   | Le sobra fuerza | +10 g de agua | Más gruesa |

   Si la primera no aplica (sin clics en la receta, sin molino o fuera de límites), se usa la segunda.
3. **La nota decide cuánto se cambia** (R1–R8):
   - **R1:** se parte de la versión bloqueada; si no hay, de la más nueva que no revertiste.
   - **R2:** con nota 5 ("De campeonato") te ofrece bloquear la receta. Una receta bloqueada no se ajusta sola.
   - **R7:** si la receta bloqueada sale ≤ 3 dos veces seguidas, sugiere desbloquearla y menciona los días desde el tueste.
   - **R6:** si la versión nueva salió peor que su madre, propone volver y probar la otra variable.
   - **R5:** nota 1–2 con diagnóstico → cambio de paso completo.
   - **R4:** nota 3 con diagnóstico → medio paso.
   - **R3:** nota 4 → se guarda la pista. Si se repite en el brew siguiente de esa versión, cambia medio paso.
   - **R8:** nota 1–3 sin diagnóstico → no se inventa un ajuste ("Sin cambio propuesto").
   - **Able Kone (bloque D, P-107):** con la configuración V60 · Able Kone, el Paso 2 pregunta cuándo terminó de drenar (propone el tiempo del brew) y si rebalsó. **Manda el drenaje**: rebalsó o pasó de 3:30 → +3 clics (más grueso); antes de 3:00 y la cata dijo subextraído → −3 clics; en la meta (3:00–3:30) → no hay cambio. Es una propuesta (necesita tu OK) y la cata queda como texto.
   - **D-37 (agua, bloque C):** si esta taza usó otra mezcla de agua que la taza evaluada anterior de la misma receta, el agua fue el cambio de esa taza. No se propone otro ajuste (ni cambio, ni volver, ni desbloquear) y se dice "En esta taza cambiaste el agua (A → B)". R2 (bloquear con nota 5) sí sigue. Si la próxima taza con la nueva agua sale igual, ahí se propone el ajuste.
4. **Nada cambia sin tu OK.** "Usar V3 la próxima vez" crea la versión nueva; "Mantener" no toca nada.

## 5. Datos que se guardan
- **`BrewSession.review`** guarda el perfil, el tueste, el proceso, los atributos, las familias, la calidad, el defecto, la etapa (perfil → calidad → completa), los tiempos (`durationMs`) y un snapshot del resultado.
- **`BrewSession.tasting.al_enfriarse`** guarda los síntomas de la cata final.
- **`BrewSession.symptoms`** guarda la clave de diagnóstico que usó R1–R8.
- **`legacySymptoms`** guarda los chips de la evaluación vieja que no tienen equivalente (Vacío, Falta dulzor, Falta cuerpo).
- **Supabase:** columnas `review` (jsonb) y `legacy_symptoms` (text[]), migración 5. Se aplicó el 14 dic, con respaldo previo.

## 6. Pendientes ligados
- **P-87:** validar los rangos y pesos de cada perfil con tazas reales (≥ 10 evaluaciones).
- **P-88:** Figma de estas pantallas.
- **P-90:** medir la duración real de la evaluación con `durationMs`.
- **P-103:** asignar un perfil a las recetas de autor, campeón y bases cuando se trabajen y se guarden.
