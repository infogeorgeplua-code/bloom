# Bloom · Motor de recetas de café

Especificación de datos y reglas para que Bloom calcule una receta a partir de: **método + tueste + proceso + altura + variedad + días desde el tueste**, y la corrija con el sabor.

Versión 1.0 · dic 2026 · Fuente: guía A3 «Ratios de café» (Hojas 1 y 2) y su reporte de fuentes (`claude/fuentes-ratios-de-cafe.md` en el proyecto Garuwa).

---

## 1. Cómo calcula una receta

```
receta = base_del_metodo
temperatura = temp_por_tueste(metodo, tueste)          # el tueste FIJA la temperatura
temperatura += delta_temp(proceso) + delta_temp(altura o variedad)
clics       = clics_base(metodo) + delta_clics(tueste) + delta_clics(proceso)
              + delta_clics(altura o variedad) + delta_clics(frescura)
ratio       = interseccion(rango_ratio(metodo), rango_ratio(tueste), rango_ratio(proceso))
bloom       = bloom(frescura)
agitacion   = la más baja entre tueste, proceso y altura
```

**Reglas:**

1. **El tueste fija la temperatura de partida.** El resto son deltas que se suman.
2. **Altura y variedad no se suman entre sí.** Si la bolsa trae la altura, usa la altura. Si no, usa la variedad. (Ambas miden lo mismo: la densidad del grano.)
3. **Topes:** la suma de deltas no pasa de **±4 °C** ni de **±6 clics** sobre la receta del tueste.
4. **Rangos → un número:** usa el centro del rango; si el centro cae en ,5 en clics, redondea alejándote de cero (−2,5 → −3).
5. **Ratio:** toma el valor central de la intersección de rangos. Si no se cruzan, gana el rango del método.
6. **Agitación:** usa la más conservadora (la más baja) de las filas aplicadas.
7. **AeroPress tiene su propia columna de temperatura por tueste** (ver 3.1). Si el usuario elige receta de campeonato, cambia a ratio concentrada y dilución final.
8. **Un solo cambio por taza** al corregir con la brújula (sección 6).

### Ejemplo

Etiopía natural · tueste claro · 2.000 m · 9 días · V60

| Paso | Temperatura | Clics |
|---|---|---|
| Tueste claro | 94 °C (centro de 93–95) | 100 − 2,5 → −3 |
| Natural | −1,5 °C | +2 |
| Altura > 1.700 m | +1,5 °C | −2,5 → −3 |
| Frescura 4–14 días | 0 | 0 |
| **Resultado** | **94 °C** | **100 − 3 + 2 − 3 = 96 → 0.9.6** |

Ratio: V60 [1:14–1:16,7] ∩ claro [1:15–1:17] ∩ natural [1:15–1:16] = 1:15–1:16 → **1:15,5**. Bloom: 2× dosis, 45 s.

---

## 2. Notación de molienda (1Zpresso K-Ultra)

- 1 clic = 20 µm · 10 clics por número · 100 clics por vuelta.
- Notación `vuelta.número.clic`: `0.8.0` = 80 clics desde cero; `1.0.0` = 100 clics.
- Bloom debe guardar clics como entero (`clics_totales`) y mostrarlos como `v.n.c`.
- Conversión: `v = clics // 100`, `n = (clics % 100) // 10`, `c = clics % 10`.
- Los rangos asumen el cero de fábrica. Si el usuario recalibra, todo se desplaza por igual: Bloom debería pedir un `offset_cero`.

---

## 3. Datos

### 3.1 Métodos (receta base)

| id | Método | Ratio base | Rango ratio | Dosis / agua ejemplo | Temp. | Clics base (George) | Rango K-Ultra | Tiempo | Técnica | Palanca primera | Evidencia |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `sifon` | Sifón (Havmore tela, 360 ml) | 1:15 | 1:15–1:18 | 24 g / 360 g | 88–93 °C en cámara superior | 75 (`0.7.5`) | 50–105 | Contacto 60–90 s · total 3:00–4:00 | Doble agitación: al echar el café y antes de quitar el fuego | Tiempo de contacto ±15 s | CAMP (Narumi Sato 2016) · SCA |
| `switch` | Hario Switch (papel, híbrido) | 1:14 | 1:14–1:16 | 20 g / 280 g | 93 °C (120 g) → 70 °C (160 g) | 80 (`0.8.0`) | 54–122 | ≈3:00 | Abierta 60 g + 60 g; cerrar; 160 g a 70 °C; 10 s; abrir | Temp. de la 2.ª fase (más baja = más dulce) | CAMP (Kasuya 2016) |
| `v60` | V60 (Able Kone Mini) | 1:15 | 1:14–1:16,7 | 20 g / 300 g | Según tueste | 100 (`1.0.0`) | 53–92 con papel; el metal va más grueso | 3:00–3:30 | 4:6: el 40 % en 2 vertidos; el 60 % en 1–3 | Tamaño de vertidos | CAMP (Kasuya 2016, Winton 2021, Wölfl 2024, Peng 2025, Hoffmann) |
| `aeropress` | AeroPress (disco acero 316) | 1:16 | 1:15–1:18 diario · 1:6–1:11 campeonato | 11–15 g / 200–240 g | Según tueste (col. AeroPress) | 70 (`0.7.0`) | 43–126 | Infusión 1:00–2:15 | Si es concentrado, diluir al final | Molienda primero, luego temperatura | FAB · CAMP (WAC 2009–2019, Hoffmann) |

**V60 · palanca 4:6 (Kasuya):**
- 40 % del agua en 2 vertidos: 1.er vertido menor que el 2.º = más dulce; mayor = más brillante.
- 60 % en 1, 2 o 3 vertidos: más vertidos = más fuerte. En tuestes oscuros, 2.
- Cada vertido baja en ~45 s.

### 3.2 Tueste (fija la temperatura)

| id | Tueste | Temp. percolación | Temp. AeroPress | Δ clics | Ratio | Agitación | Reposo | Evidencia |
|---|---|---|---|---|---|---|---|---|
| `ligero` | Ligero (muy claro, nórdico) | 95–99 °C | 90–99 °C | −3 a −5 | 1:15–1:17 | alta | ≥10 días | CAMP · TOST |
| `claro` | Claro | 93–95 °C | 85 °C | −2 a −3 | 1:15–1:17 | media-alta | 7–14 días | CAMP · FAB |
| `medio` | Medio | 88–92 °C | 85 °C | 0 | 1:15–1:16 | normal | 4–10 días | CAMP · FAB |
| `medio_oscuro` | Medio oscuro | 85–88 °C | 80–85 °C | +1 a +2 | 1:14–1:15 | baja | 3–7 días | CAMP · INF |
| `oscuro` | Oscuro | 82–86 °C | 80 °C | +2 a +4 | 1:13–1:15 | sin agitar; pocos vertidos; diluir si queda espeso | 3–7 días | CAMP · FAB |

Nota: el **Switch** usa su propia curva (93 → 70 °C). Aplica el delta del tueste solo a la 1.ª fase, con límites de 85–96 °C.

### 3.3 Proceso (delta)

| id | Proceso | Δ temp. | Δ clics | Ratio | Agitación | Evidencia |
|---|---|---|---|---|---|---|
| `lavado` | Lavado | 0 a +1 | 0 a −2 | 1:15–1:17 | normal | TOST · COM |
| `honey` | Honey / pulped natural | 0 | +1 | 1:15–1:16 | normal | TOST |
| `natural` | Natural | −1 a −2 | +2 | 1:15–1:16 | baja | TOST · COM |
| `anaerobico` | Anaeróbico · maceración carbónica · co-fermento | −2 a −4 (o escalonada 80→95→80) | +2 a +4 | 1:13–1:15 | baja | CAMP (Fukahori 2018) · COM |
| `nitrogeno` | Macerado con nitrógeno (nitro wash, nitro culturing) | −1 a −2 | +1 a +2 | 1:15–1:16 | baja | INF |
| `descascarado_humedo` | Descascarado húmedo (Giling Basah · Sumatra · Kopi Luwak de Gayo) | −1 a −3 | +2 | 1:15 | baja | INF |
| `descafeinado` | Descafeinado | −1 a −2 | +1 a +2 | 1:14–1:16 | normal | TOST |

Reglas extra:
- `nitrogeno` con final lavado → usar los valores de `lavado` con Δ temp. −1.
- `descafeinado` con sabor plano o aguado → +1 g de café.

### 3.4 Altura (delta · tiene prioridad sobre la variedad)

| id | Altura | Δ temp. | Δ clics | Ratio | Agitación | Evidencia |
|---|---|---|---|---|---|---|
| `alta` | > 1.700 m | +1 a +2 | −2 a −3 | 1:15–1:17 | media-alta | TOST |
| `media` | 1.200–1.700 m | 0 | 0 | 1:15–1:16 | normal | TOST |
| `baja` | < 1.200 m | −2 | +2 a +3 | 1:15–1:16 | baja | TOST |

### 3.5 Variedad (delta · solo si no hay altura)

| id | Variedad | Δ temp. | Δ clics | Por qué | Evidencia |
|---|---|---|---|---|---|
| `geisha` | Geisha / Gesha | +1 a +2 | −2 | Denso; florales frágiles | TOST |
| `etiope` | Etíope (heirloom / landrace) | +1 a +2 | −2 | Grano pequeño y denso | TOST |
| `sl28_sl34` | SL28 / SL34 (Kenia) | +1 a +2 | −2 | Altura alta, acidez viva | INF |
| `sidra` | Sidra | +1 | −1 a −2 | Linaje etíope; dulce y floral | TOST (origen) · INF (ajuste) |
| `pink_bourbon` | Pink Bourbon | +1 | −1 | Linaje etíope; acidez alta | INF |
| `chiroso` | Chiroso | 0 | 0 | Grano alargado; perfil dulce | TOST (forma) · INF (ajuste) |
| `bourbon_typica_caturra` | Bourbon · Typica · Caturra | 0 | 0 | Referencia de densidad media | INF |
| `castillo` | Castillo | −1 | +1 | Más cuerpo, menos floral | INF |
| `ombligon` | Ombligón | −1 a −2 | +2 | Grano grande; suele venir fermentado | TOST (tamaño) · INF (ajuste) |
| `pacamara_maragogype` | Pacamara · Maragogype | −2 | +2 a +3 | Grano muy grande y blando | TOST · COM |
| `gayo` | Gayo 1–2 · Abyssinia · Catimor (Sumatra, Kopi Luwak de Gayo) | −1 | +1 | Densidad media-baja; cuerpo alto | INF |

**Kopi Luwak no es una variedad:** es un café que pasa por el sistema digestivo de la civeta. En Gayo, además, suele procesarse con descascarado húmedo. Bloom debe pedirlo como **proceso** (`descascarado_humedo`) + **variedad** (`gayo`) y guardar «Kopi Luwak» como etiqueta de origen.

### 3.6 Frescura (días desde el tueste)

| id | Días | Bloom (agua) | Bloom (tiempo) | Δ clics | Estado | Evidencia |
|---|---|---|---|---|---|---|
| `muy_fresco` | 0–3 | 3× el peso del café | 60 s | +1 a +2 | Mucho gas, flujo irregular | TOST |
| `ideal` | 4–14 | 2× | 45 s | 0 | Ventana ideal para filtro | TOST · CAMP (Hoffmann: 2×, 45 s) |
| `estable` | 15–30 | 2× | 30 s | 0 a −1 | Estable, aún pleno | INF |
| `maduro` | > 30 | 2× | 30 s | −1 a −2 | Poco gas, aroma en baja | INF |

Ajuste por tueste: si el café es `ligero` o `claro` y tiene menos de 7 días, Bloom debería sugerir esperar.

---

## 4. Calculadora de dosis

`dosis_g = agua_g / ratio`

| Ratio | g/L | 250 g | 300 g | 360 g |
|---|---|---|---|---|
| 1:13 | 77 | 19,2 | 23,1 | 27,7 |
| 1:14 | 71 | 17,9 | 21,4 | 25,7 |
| 1:15 | 67 | 16,7 | 20,0 | 24,0 |
| 1:16 | 63 | 15,6 | 18,8 | 22,5 |
| 1:17 | 59 | 14,7 | 17,6 | 21,2 |
| 1:18 | 56 | 13,9 | 16,7 | 20,0 |

Referencia SCA: 55 g/L (≈1:18) para probar cafeteras.

---

## 5. Agua (meta SCA para preparar)

| Parámetro | Meta | Rango |
|---|---|---|
| TDS | 150 mg/L | 75–250 |
| Dureza cálcica | 68 mg/L (CaCO₃) | 17–85 |
| Alcalinidad | 40 mg/L | cerca de 40 |
| pH | 7,0 | 6,5–7,5 |
| Sodio | 10 mg/L | cerca de 10 |
| Cloro | 0 | 0 |

---

## 6. Brújula de sabor (corrección después de probar)

Bloom pregunta: **¿cómo sabe?** y aplica **un solo cambio** por taza, en este orden.

| Sabor | Diagnóstico | Cambio 1 | Cambio 2 | Cambio 3 |
|---|---|---|---|---|
| Ácido punzante, salado, aguado, final corto | Subextraído | −2 a −4 clics | +2 °C | Más agitación o más tiempo |
| Amargo, astringente, seco, plano | Sobreextraído | +2 a +4 clics | −2 °C | Menos agitación |
| Rico pero débil | Falta fuerza | Ratio un punto más baja (1:16 → 1:15) | — | — |
| Rico pero demasiado intenso | Sobra fuerza | Ratio un punto más alta o diluir | — | — |

Palanca primera por método (antes de la tabla):
- Sifón: tiempo de contacto ±15 s.
- Switch: temperatura de la 2.ª fase.
- V60 (4:6): tamaño del 1.er vertido.
- AeroPress: molienda.

**Regla de fondo:** la ratio decide la fuerza (es gusto); molienda, temperatura y tiempo deciden la extracción (es técnica). Meta SCA: 18–22 % de extracción, 1,15–1,35 % TDS.

---

## 7. Esquema sugerido para Bloom

```json
{
  "metodo": "v60",
  "tueste": "claro",
  "proceso": "natural",
  "altura_m": 2000,
  "variedad": "etiope",
  "dias_desde_tueste": 9,
  "agua_g": 300,
  "salida": {
    "temp_c": 94,
    "clics": 96,
    "k_ultra": "0.9.6",
    "ratio": 15.5,
    "dosis_g": 19.4,
    "bloom": { "agua_x": 2, "seg": 45 },
    "agitacion": "baja",
    "reglas_aplicadas": ["tueste.claro", "proceso.natural", "altura.alta", "frescura.ideal"],
    "evidencia_min": "COM"
  },
  "correccion": { "sabor": "acido", "cambio": "clics", "valor": -2 }
}
```

- `evidencia_min`: la evidencia más débil entre las reglas usadas. Útil para mostrar «receta con base sólida» o «receta experimental».
- Guardar cada taza con su corrección: con eso Bloom puede aprender los deltas reales del usuario y reemplazar las filas `INF`.

---

## 8. Etiquetas de evidencia

| Etiqueta | Significado | Peso |
|---|---|---|
| SCA | Norma o investigación de la Specialty Coffee Association | Alto |
| CAMP | Receta de campeón mundial | Alto para esa receta |
| FAB | Fabricante del equipo | Medio-alto |
| TOST | Tostador o medio especializado | Medio |
| COM | Foros de baristas caseros | Bajo |
| INF | Inferencia sin fuente directa | Bajo: validar con datos del usuario |

## 9. Pendientes para validar con tus datos

1. Filas `INF`: macerado con nitrógeno, descascarado húmedo, Gayo, Castillo, Pink Bourbon, SL28/34, frescura > 15 días.
2. Switch: temperatura de la 2.ª fase (70 °C o 75 °C según la fuente).
3. Able Kone Mini: el rango K-Ultra con filtro metálico.
4. Calibración del cero de tu K-Ultra.
