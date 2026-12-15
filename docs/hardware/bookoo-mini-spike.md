# Bookoo Themis Mini · resultados del spike (P-19 bloque 0)

**Prueba:** George, 15 dic 2026, Chrome en Android, página `public/spike/bookoo.html` (rama `spike/bookoo`, nunca en `main`).
**Báscula:** se anuncia como `BOOKOO_SC 932994`. Firmware: no lo expone la báscula ni se anotó (ver P-114).
**Trazas:** `tests/fixtures/scale/` en formato `bloom-scale-trace/1` (`[ms desde el inicio, hex]`). De 11 archivos recibidos, 3 eran copias idénticas; quedan 8.

| Traza | Qué es | Duración | Paquetes |
|---|---|---|---|
| `v60-kasuya-46.json` | V60 4:6 solo con agua: tara, tara + timer, 5 vertidos y retiro del gotero al final | 314 s | 3115 |
| `aeropress-presion.json` | Presión de AeroPress sin agua | 24 s | 240 |
| `tara.json` | Tara con y sin peso, y tara + timer | 37 s | 367 |
| `signo-negativo.json` | Peso negativo quieto (−270,6 g) y comando de autoapagado | 14 s | 134 |
| `autoapagado.json` | Autoapagado a 5 min (no se aplicó) con peso movido | 343 s | 3402 |
| `pantalla-bloqueada.json` | Pantalla bloqueada mientras se apoya peso | 36 s | 358 |
| `frecuencia.json` | Báscula quieta en cero | 37 s | 372 |
| `comandos-y-reconexion.json` | Suavizado, parar timer, tara y una desconexión/reconexión | 60 s | 572 |

**Todos los paquetes (8560) tienen el formato esperado y el checksum XOR correcto.**

## Resultados

### P-110 · Signo de peso y caudal → **confirmado**
- Byte 7 (índice 6) y byte 11 (índice 10): `0x2B` = positivo, `0x2D` = negativo. No apareció ningún otro valor.
- Prueba directa: tras tarar con la jarra (288,5 g) y retirarla, la báscula envía `0x2D` + 288,5 g; vuelve a `0x2B` al apoyarla.
- Con la báscula quieta el caudal oscila entre `+0,0x` y `−0,0x` g/s: es ruido; no indica nada.
- `SIGN_MAP = {2B: +, 2D: −}` queda igual. `signKnown` sigue siendo `true` para ambos.

### P-111 · Frecuencia y `STALE_MS` → **~10,8 Hz; 3 s se mantiene**
- Intervalo mediano 93 ms (10,8 Hz), p95 116 ms, máximo normal 139 ms, en las 8 trazas.
- Un solo hueco: 2,6 s en `comandos-y-reconexion.json`, durante la desconexión y reconexión que hizo George.
- `STALE_MS = 3000` equivale a ~30 periodos: no da falsas alarmas con el ritmo normal y detecta una conexión zombi en 3 s. Se mantiene. (El comentario del código decía "10× el periodo"; con 93 ms eso serían ~1 s, demasiado sensible frente al hueco de pantalla bloqueada de 738 ms.)

### P-112 · `standby` → **es la duración configurada, no una cuenta regresiva; Bloom no la toca**
- Bytes 15–16 valen `300` (30,0 min) en todos los paquetes, también durante 343 s seguidos: no baja.
- El comando `autoOff` (`03 0a 03 05 00`, 5 min) se envió 3 veces y el valor siguió en 300. George tampoco vio el apagado. En este firmware el comando no tuvo efecto o la báscula lo rechaza.
- Decisión: Bloom no envía `autoOff` ni intenta restaurar el standby. Setup muestra el valor leído ("La báscula se apaga sola a los 30 min") y nada más.

### P-113 · `tolG`, `leadS`, `minDropG` → **parcial: `minDropG` validado; el resto se calibra en el bloque C**
- Caudal real de los vertidos (agua sola, hervidor): 6–15 g/s de media, picos de 11–19 g/s.
- Con `leadS = 0,8` s, "Corta ya" avisa 5–12 g antes de la meta: razonable, pero las trazas no tienen metas, así que no se puede medir la precisión final. Se mantienen `TARGET_DEFAULTS` y se calibran con los 3 brews reales del bloque C.
- **Retiro del gotero:** al final del 4:6 el peso cae de 344 g (mano apoyada) a 200 g en < 1 s y se queda quieto. `detectDripperRemoval` (minDrop 40 g, ventana 1,5 s) lo detecta a los 302,9 s, en el instante correcto, si se busca después del último vertido. `minDropG = 40` queda.
- **Apoyar objetos** (jarra, gotero) genera caudales absurdos (hasta 650 g/s) durante 1–2 paquetes. El caudal que reporta la báscula no sirve fuera de un vertido: Bloom usa su propio `slopeGps` y solo durante pasos `pour`.
- **AeroPress:** al presionar, la báscula marca hasta 4 058 g (la fuerza de la mano). Durante pasos `press` el peso no se interpreta como vertido ni dispara "Corta ya".

### P-114 · Firmware → **no se expone; campo manual en Setup**
- Ningún paquete ni característica del spike trae la versión. Queda el campo manual. Sin firmware declarado, Bloom no envía `keepAwake` ni `shutdown` (D-54).

### P-115 · Notificaciones de `FF12` (`0x0D`) → **no llegaron**
- `cmdNotifications` vacío en las 8 trazas, aun con tara, timer y suavizado. Bloom se suscribe si la característica lo permite, registra lo que llegue y lo ignora.

### P-116 · Nombre anunciado → **`BOOKOO_SC …`; el filtro por prefijo funciona**
- El selector la mostró con el filtro `namePrefix: 'BOOKOO'`. El nombre no dice Mini ni Ultra: el modelo sale de Setup (Báscula: Themis Mini), no del nombre.

## Otros datos útiles

| Tema | Resultado |
|---|---|
| Tara (`0x01`) | El peso llega a 0 en 90–190 ms. Una vez tardó 3,4 s (con 63 g encima): la báscula parece esperar a que el peso esté estable. `tareSettled` debe esperar hasta ~4 s antes de dar la tara por fallida. |
| Tara + timer (`0x07`) | Peso en 0 en 20–70 ms; el timer arranca a los 230–280 ms. En la Mini arrancó el timer (el doc decía "modo peso: solo tara"). |
| Parar timer (`0x05`) | Funciona: el timer queda fijo. |
| Suavizado (`0x08`) | Funciona: el byte 18 pasa de 0 a 1. |
| Timer de la báscula | Avanza de 100 en 100 ms. Bloom usa su propio reloj (D-52); el de la báscula solo como referencia. |
| Pantalla bloqueada | Los datos siguen llegando. Chrome los retrasa a veces: un hueco de 738 ms y luego 6 paquetes en el mismo instante. No se pierde ninguno. Brew Mode igual mantiene la pantalla encendida (wake lock). |
| App de Bookoo abierta | George vio la báscula conectada en la app de Bookoo y aun así pudo conectarla en Chrome. No sabemos si las dos reciben datos a la vez: Bloom debe seguir pidiendo cerrar la app si la conexión falla. |
| Mantener despierta (`0x25`) | No se pudo probar: requiere firmware ≥ V1.4.3 declarado. |
| Unidad y batería | Unidad siempre `0x01` (gramos). Batería 100 % en todas las trazas. |
| Volumen del pitido | Byte 17 cambió de 1 a 2 entre pruebas (George lo cambió en la báscula). |

## Qué cambia en la lógica (`scale-bookoo.P-19.ts`)
Nada de lo medido contradice P-19. Constantes que quedan igual: `SIGN_MAP`, `STALE_MS`, el filtro `BOOKOO`, `minDropG`. Al copiar a `src/lib/scale/bookoo.ts` (bloque A) solo se corrige el comentario de `STALE_MS` con el dato real. Lo que sí entra en el plan del bloque A/B:
1. `tareSettled` con espera de hasta ~4 s.
2. El caudal de la báscula no se usa; manda `slopeGps`.
3. Ignorar el peso en pasos `press` (AeroPress).
4. No enviar `autoOff`; mostrar el standby leído.
