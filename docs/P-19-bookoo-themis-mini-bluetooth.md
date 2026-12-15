# P-19 · Bookoo Themis Mini en Brew Mode (Bluetooth en vivo)

Fecha: 14-dic-2026 · **v1.1** · Corresponde a la **fase 2** de `bloom-fases-salida-al-aire.md` (en el repo: entrega P-19, ver §10).
Archivos que acompañan este documento:

| Archivo | Qué es | Va en el repo como |
|---|---|---|
| `docs/scale-bookoo.P-19.ts` | Lógica pura: protocolo, firmware, señales, metas, conexión. Fuente de verdad | `src/lib/scale/bookoo.ts` |
| `docs/check.P-19.ts` | 165 chequeos (corren con `npx tsx`) | `tests/unit/scale-bookoo.test.ts` |
| `docs/spike/bookoo-spike.P-19.html` | Página de medición para tu teléfono, sin dependencias | `public/spike/bookoo.html`, solo en la rama del spike (nunca en `main`) |
| `docs/prompts/P-19.md` | Prompt para Claude Code | — |

---

## 0. Resumen

**Veredicto: viable, con 4 correcciones al plan de la fase 2.** Bloom puede leer peso, caudal y batería de la Themis Mini en vivo desde Chrome Android y enviarle tara, timer y autoapagado. El fabricante publica el protocolo con licencia MIT, así que no hay ingeniería inversa: hay un spike corto para confirmar 6 detalles que el documento no trae.

Las 4 correcciones:

1. **El drenaje no se puede medir con el peso.** Con gotero y jarra sobre la báscula, el agua solo baja de un recipiente al otro: el total no cambia. Lo que sí se detecta es el momento en que **retiras el gotero** (una caída grande y rápida). Ese instante es el tiempo total que alimenta `ableKoneGrindHint` (D-55).
2. **El peso no mueve el reloj.** Las recetas tienen ventanas de tiempo (4:6, Simpo). Llegar a la meta antes no adelanta el siguiente vertido: Bloom te dice "Corta ya", "En la meta" o "+5 g", y lo registra (D-53).
3. **El comando "mantener despierta" depende del firmware.** En la Mini cambia de byte entre versiones (`0x12` en V1.4.2, `0x25` desde V1.4.3). Si Bloom no conoce tu firmware, no lo envía; usa autoapagado de 30 min y lo restaura al terminar (D-54, E-20).
4. **Hay que tocar "Conectar" cada vez que abres la app.** Chrome Android no deja que una web recuerde dispositivos (`getDevices()` viene deshabilitado por defecto). Dentro de la misma sesión, la reconexión es automática y sin selector (D-58).

Además: tus documentos anteriores (validación del 7-dic, fases, memoria) hablan de la **Themis Ultra**. Hoy dices **Themis Mini**. La lógica soporta las dos con perfiles separados; el modelo por defecto es la Mini (P-118).

---

## 1. Lo que dice el fabricante (protocolo de la Mini)

Fuente: `github.com/BooKooCode/OpenSource`, archivo `bookoo_mini_scale/protocols.md`, actualizado el 17-nov-2026. El repo se presenta como "Open protocols and development resources for BOOKOO coffee equipment", con licencia MIT.

### 1.1 Identificadores

| Elemento | Valor |
|---|---|
| Servicio | `0x0FFE` → `00000ffe-0000-1000-8000-00805f9b34fb` |
| Comandos (write) | `0xFF12` |
| Peso (notify) | `0xFF11` |
| Checksum | XOR de todos los bytes menos el último |

Ejemplo oficial de tara: `03 0A 01 00 00 08` (03 ⊕ 0A ⊕ 01 ⊕ 00 ⊕ 00 = 08). Es el primer chequeo de `check.P-19.ts`.

### 1.2 Paquete de peso (20 bytes, tipo `0x0B`)

Numeración del documento (1 a 20). En el código los índices empiezan en 0.

| Byte | Contenido | Escala |
|---|---|---|
| 1–2 | `03` producto · `0B` tipo | — |
| 3–5 | Milisegundos del timer de la báscula | entero 24 bits, big-endian |
| 6 | Unidad | solo gramos en la Mini |
| 7 | Signo del peso | valores **no documentados** (P-110) |
| 8–10 | Peso | gramos × 100, 24 bits |
| 11 | Signo del caudal | ídem |
| 12–13 | Caudal | g/s × 100, 16 bits |
| 14 | Batería | % |
| 15–16 | Standby | "minutos × 10" (¿duración o cuenta regresiva? P-112) |
| 17 | Volumen del pitido | — |
| 18 | Suavizado de caudal | on/off |
| 19 | Reservado | — |
| 20 | Checksum | XOR 1–19 |

El documento no dice cada cuánto llega un paquete. La comunidad reporta que la Mini "performs excellent with frequent weight updates" (librería ESP32 BLEScale). El spike lo mide (P-111).

### 1.3 Comandos (6 bytes: `03 0A CMD D2 D3 XOR`)

| CMD | Acción | Firmware y condiciones (texto del fabricante, resumido) |
|---|---|---|
| `01` | Tara | V1.0.0–1.0.1: solo modo peso o tiempo. Desde V1.0.2 también en auto ready. Se ignora en auto running/done y calibración |
| `07` | Tara + arranque (recomendado) | Modo peso: solo tara. Modo tiempo: tara, reinicia y arranca |
| `04` / `05` / `06` | Start / stop / reset timer | Solo modo tiempo, y cada uno en su estado (start con timer en cero, stop corriendo, reset detenido) |
| `02` | Pitido (D2 00–05) | Se guarda |
| `03` | Autoapagado (D2 05–1E = 5–30 min) | — |
| `08` | Suavizado de caudal (D2 00/01) | Se guarda |
| `25` | Reiniciar la cuenta de autoapagado | **V1.4.3+**. En V1.4.2 es `12`. No existe antes ni en la beta V1.5.0.0806 |
| `15` | Apagar | **V1.4.3+**. En V1.4.2 es `11` |

**No hay comando para cambiar de modo** (peso, tiempo, auto). Lo eliges en la báscula. Por eso Bloom lleva su propio reloj (D-52).

### 1.4 Diferencias con la Ultra (por si es la que usas)

| Tema | Mini | Ultra |
|---|---|---|
| Firmware | V1.x | 3.x / 4.x |
| Pitido | D2, 0–5 | D3, 0–3 |
| Autoapagado | D2 | D3 |
| Mantener despierta | `12` (1.4.2) / `25` (1.4.3+) | `25` (4.0.1+) |
| Modo ratio, peso del café molido (`0D`), parada automática (`0B`), Ready (`18`) | No | Sí |

`commandSupport()` resuelve todo esto. Ningún componente arma bytes a mano.

---

## 2. Lo que impone Web Bluetooth en Chrome Android

| Restricción | Consecuencia en Bloom |
|---|---|
| Solo en contexto seguro (HTTPS o `localhost`) | Probar en el preview de Vercel. En desarrollo: Chrome de escritorio (macOS/Windows) también tiene Web Bluetooth, útil para que Claude Code pruebe con la báscula al lado |
| `requestDevice()` exige un gesto del usuario | El selector se abre solo desde un botón. Nunca en `useEffect` |
| `getDevices()` está **deshabilitado por defecto** en Chrome Android (caniuse, versión 155) | Al reabrir la app hay que tocar "Conectar" otra vez. Dentro de la sesión, el `BluetoothDevice` vive en un singleton y la reconexión es sin selector |
| No funciona en Safari/iOS ni en Android WebView | Si algún día empaquetas con Capacitor, hace falta un plugin nativo. Una TWA (Play Store) sí corre en Chrome |
| Android pide permiso de "Dispositivos cercanos" (12+) o de ubicación (11 o menos) a Chrome | Si lo niegas, el selector sale vacío. Texto de ayuda en la hoja de conexión |
| Las operaciones GATT no corren en paralelo | Cola de escritura: un comando a la vez (`GATT operation already in progress` si no) |
| Al desconectar, las características quedan inválidas | Cada reconexión vuelve a pedir servicio y características |
| Un `Permissions-Policy` restrictivo bloquea `navigator.bluetooth` | Revisar los headers de seguridad (arquitectura §7): `bluetooth=(self)` |
| Con la pantalla apagada la página se suspende | El wake lock de Brew Mode ya mantiene la pantalla encendida. Al volver a primer plano se verifica la conexión |
| La báscula acepta, en la práctica, una app a la vez | Si la app Bookoo o Beanconqueror está conectada, la Mini no aparece en el selector. Texto: "¿Está conectada a otra app?" |

Fuentes: estado de implementación del WebBluetoothCG (tabla por plataforma y flags), caniuse `getDevices`, documento de diseño de permisos de Chrome ("Android WebView will not be supported").

---

## 3. Arquitectura

```
┌───────────────────────────── Brew Mode (React) ─────────────────────────────┐
│  TimerRing con peso · línea de estado · chip de báscula · hoja de conexión  │
│                 ▲ selectores (máx. 1 render por frame)                      │
│          useScaleStore (Zustand)  ◄── publica con requestAnimationFrame      │
└─────────────────▲───────────────────────────────────────────────────────────┘
                  │
        ScaleService (singleton, fuera de React, 'use client')
        · connReducer + ejecutor de efectos (backoff, haptics, aria-live)
        · parsePacket → buffer de muestras (10 s en vivo + brew completo)
        · TICK cada 1 s (conexión zombi) · visibilitychange → reconectar
        · comandos con commandSupport() según modelo y firmware
                  │
        ScaleTransport (interfaz)
        ├── web-bluetooth.ts   navigator.bluetooth (real)
        └── fake.ts            reproduce trazas del spike (tests, e2e, demo)
                  │
        bookoo.ts (= scale-bookoo.P-19.ts) · puro, sin DOM
```

**Por qué un singleton fuera de React:** el dispositivo tiene que sobrevivir a la navegación entre Vista previa y Brew Mode, y a los re-render. Con 10 paquetes por segundo, meter cada paquete en el estado de React haría re-render a 10 Hz en toda la pantalla; el store publica a lo sumo una vez por frame y cada componente se suscribe solo a lo que muestra.

### 3.1 Transporte real (referencia)

```ts
// src/lib/scale/web-bluetooth.ts — 'use client'. Tipos: @types/web-bluetooth (devDependency, D-50)
import { BOOKOO } from './bookoo'

export interface ScaleTransport {
  pick(): Promise<void>                                  // requiere gesto del usuario
  connect(): Promise<void>                               // sin selector si ya hay dispositivo
  disconnect(): void
  write(bytes: Uint8Array): Promise<void>                // serializado
  onBytes(cb: (b: Uint8Array, tMs: number) => void): () => void
  onDisconnect(cb: () => void): () => void
  readonly deviceName: string | null
}

export function createWebBluetoothTransport(): ScaleTransport {
  let device: BluetoothDevice | null = null
  let cmd: BluetoothRemoteGATTCharacteristic | null = null
  let queue: Promise<unknown> = Promise.resolve()
  const bytesCbs = new Set<(b: Uint8Array, t: number) => void>()
  const discCbs = new Set<() => void>()

  const onValue = (e: Event) => {
    const dv = (e.target as BluetoothRemoteGATTCharacteristic).value!
    const b = new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength)) // copia: el buffer se reutiliza
    const t = performance.now()
    bytesCbs.forEach((cb) => cb(b, t))
  }

  return {
    get deviceName() { return device?.name ?? null },
    async pick() {
      device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [BOOKOO.serviceUuid] }, { namePrefix: 'BOOKOO' }], // P-116: confirmar el nombre anunciado
        optionalServices: [BOOKOO.serviceUuid, 'device_information'],
      })
      device.addEventListener('gattserverdisconnected', () => discCbs.forEach((cb) => cb()))
    },
    async connect() {
      if (!device?.gatt) throw new DOMException('Sin dispositivo elegido', 'NotFoundError')
      const server = await device.gatt.connect()
      const svc = await server.getPrimaryService(BOOKOO.serviceUuid)
      const weight = await svc.getCharacteristic(BOOKOO.weightCharUuid)
      cmd = await svc.getCharacteristic(BOOKOO.commandCharUuid)
      weight.addEventListener('characteristicvaluechanged', onValue)
      await weight.startNotifications()
      if (cmd.properties.notify) {                          // P-115: la comunidad ve eventos 0x0D aquí
        cmd.addEventListener('characteristicvaluechanged', onValue)
        await cmd.startNotifications()
      }
    },
    disconnect() { if (device?.gatt?.connected) device.gatt.disconnect() },
    write(bytes) {
      const run = async () => {
        if (!cmd) throw new DOMException('Sin conexión', 'NetworkError')
        if (cmd.properties.write) await cmd.writeValueWithResponse(bytes)
        else await cmd.writeValueWithoutResponse(bytes)
      }
      const p = queue.then(run, run)                        // un comando a la vez
      queue = p.catch(() => undefined)
      return p
    },
    onBytes(cb) { bytesCbs.add(cb); return () => bytesCbs.delete(cb) },
    onDisconnect(cb) { discCbs.add(cb); return () => discCbs.delete(cb) },
  }
}
```

### 3.2 Báscula simulada

`fake.ts` implementa la misma interfaz y reproduce una traza del spike (`bloom-scale-trace/1`: `[ms, hex]`) respetando los tiempos, o genera un vertido sintético con `encodeWeightPacket`. Se activa solo en desarrollo con `?scale=fake&trace=v60-simpo`. Así Playwright prueba Brew Mode con báscula sin Bluetooth, y tú puedes ver la UI sin preparar café.

---

## 4. Brew Mode con báscula

### 4.1 Reglas por tipo de paso

| Paso | Qué hace el peso | Qué NO hace |
|---|---|---|
| `prep` | Muestra el peso en pequeño. Al tocar **Listo** en el último prep: **tara automática** (`01`) y verificación con `tareSettled` (D-60) | — |
| Cuenta regresiva | Al terminar, `07` para que el timer de la pantalla de la báscula arranque junto con Bloom (solo tiene efecto en modo tiempo) | No vuelve a tarar con agua encima |
| `pour` con `targetG` | Anillo = progreso del vertido. Línea de estado con `pourLine()`: Empieza a verter · Faltan 12 g · **Corta ya** · En la meta · +5 g sobre la meta. Aviso "Vierte más lento" con `pourPace()` | No avanza el paso. El tiempo manda |
| `wait` | Muestra el peso. En el último paso, detecta el **retiro del gotero** | — |
| `press`, `stir` | Nada: presionar el AeroPress suma la fuerza de tu mano (D-56) | No avisa "pasado" |
| `extract` (espresso) con `targetG` | Igual que `pour`, con `TARGET_DEFAULTS.espresso` y 1 decimal | — |

"Corta ya" se adelanta al peso: `peso + caudal × anticipación ≥ meta − tolerancia`. Con 4 g/s y 0,8 s de anticipación avisa 3,2 g antes. Los valores de `TARGET_DEFAULTS` son de interfaz, no de café, y se calibran con tus trazas (P-113).

### 4.2 Lo que se guarda

```ts
// BrewSession gana un campo opcional (Dexie v6 con upgrade, sin tocar los brews viejos). Solo local: no sube a Supabase (D-59, P-119)
interface BrewScaleRecord {
  model: 'themis_mini' | 'themis_ultra'
  deviceName: string | null
  firmware: string | null              // el que declaraste en Setup, o el leído si la báscula lo expone (P-114)
  coverage: number                     // 0–1: fracción del brew con paquetes
  disconnects: number
  trace: Array<[number, number]>       // [ms desde t0, g] a 5 Hz con downsample() · ~15 KB por brew de 4 min
  pours: Array<{ stepId: string; targetG: number; finalG: number; deltaG: number; withinTol: boolean }>
  dripperRemovedAtS: number | null     // segundos desde t0 (D-55)
  maxWaterG: number | null             // peso máximo antes del retiro
}
// y en BrewSession: totalTimeSource?: 'bascula' | 'manual'
```

`finalG` de cada vertido = peso al cerrar el paso por tiempo. Con `dripperRemovedAtS`, el paso 14 de P-17 (Able Kone) deja de preguntar el tiempo: lo propone con la etiqueta "~ retiro del gotero" y te deja corregirlo.

### 4.3 Mantener la báscula despierta (sifón y brews largos)

| Firmware en Setup | Qué hace Bloom |
|---|---|
| V1.4.3 o superior | `keepAwake` (`25`) cada 60 s mientras el brew esté activo |
| V1.4.2 | `keepAwake` (`12`) cada 60 s |
| Desconocido, beta o anterior | Al empezar: lee el standby actual, envía autoapagado 30 min (`03 1E`) y al terminar restaura el valor anterior (E-20) |

El restaurar depende de P-112 (si `standby` es la duración configurada). Si el spike muestra que es una cuenta regresiva, Bloom no restaura y lo dice en Setup.

---

## 5. Experiencia

| Dónde | Qué ve George |
|---|---|
| **Setup → Mi equipo → Báscula** | Modelo (Themis Mini por defecto · Themis Ultra · Sin báscula conectada), firmware opcional ("Lo ves en la app Bookoo → Ajustes"), probar conexión |
| **Preparando la magia** (primer paso prep de Brew Mode; la vista previa ya no existe, P-85) | Chip `Conectar báscula`. Al conectar: `Báscula · 64 %`. Batería < 20 %: "Carga la báscula antes de un brew largo" |
| **Hoja de conexión** | Antes de abrir el selector: "Enciende la báscula y cierra la app Bookoo si está abierta". Errores con `ERROR_COPY` (cerrar el selector no es error) |
| **Brew Mode** | Chip en la `TopBar brew` con el estado. Pérdida: vibración `scaleLost`, el brew sigue por tiempo, "Reconectando…". Tras 5 intentos: botón "Reconectar" (sin selector) |
| **Resumen** | "Vertidos: 4 de 5 en la meta (±2 g)" y "Retiraste el gotero a las 3:12" |

Jerarquía del DS en el paso con tiempo (meta > tiempo > nombre…): sin báscula, igual que hoy. Con báscula, el centro del anillo muestra el peso en vivo grande y la meta debajo ("de 140 g"). Componentes nuevos sin nodo de Figma → `TODO(ds-pendiente): P-117`.

---

## 6. Pruebas

| Nivel | Qué | Herramienta |
|---|---|---|
| Unitario | 165 chequeos de `check.P-19.ts` + reproducción de trazas reales (tara, signo, V60 completo, retiro, AeroPress) | Vitest |
| Componente | `ScaleService` con transporte simulado: pérdida, 5 reintentos, zombi, vuelta a primer plano | Vitest + fake timers |
| e2e | Brew V60 con `?scale=fake`: "Corta ya" aparece, el paso NO avanza antes de su `endS`, resumen con precisión y retiro | Playwright, perfil Pixel |
| Real | Checklist del spike + 3 brews reales: V60 papel, Switch, AeroPress | Tu teléfono |

Criterio de la fase 2 ("deriva < 1 g frente a la pantalla de la báscula"): se mide en el spike comparando el número en Bloom con el de la báscula, quieta, con 3 pesos distintos.

---

## 7. Riesgos

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| El signo del peso usa otros bytes | Media | `SIGN_MAP` se fija con el spike; mientras tanto `signKnown: false` y la UI no muestra negativos |
| Frecuencia baja (< 5 Hz) | Baja | "Corta ya" usa el caudal de la báscula y anticipación; con < 5 Hz se sube `leadS` |
| Conexión zombi (sin desconexión, sin paquetes) | Media | `STALE_MS` + `TICK` → reconecta |
| El firmware cambia los bytes otra vez | Media | `commandSupport` por versión; firmware desconocido = solo comandos universales |
| Otra app tiene la báscula | Alta en el día a día | Texto en la hoja de conexión; nunca bloquea el brew |
| Chrome cambia Web Bluetooth | Baja | Todo aislado en `web-bluetooth.ts` |
| Retiro del gotero mal detectado (golpe, mano) | Media | Confirmación de 1 s abajo y quieto; queda como propuesta editable |
| Pantalla apagada a mitad del brew | Baja (wake lock) | Al volver: verificar conexión y reconectar |

---

## 8. Spike (bloque 0, antes de escribir la integración)

1. Claude Code copia `docs/spike/bookoo-spike.P-19.html` a `public/spike/bookoo.html` en una rama aparte y, con tu OK, la empuja para obtener un preview de Vercel (producción sale solo de `main`).
2. Abres esa URL en Chrome de tu Android y sigues la "Prueba guiada" (11 pasos, ~20 min).
3. Descargas el resumen y las trazas (`signo`, `tara`, `v60-…`, `aeropress-presion`, `retiro-gotero`) y se las pasas a Claude Code.
4. Claude Code escribe `docs/hardware/bookoo-mini-spike.md`, guarda las trazas en `tests/fixtures/scale/` y actualiza **solo con esos datos** `SIGN_MAP`, `STALE_MS`, el filtro de nombre y P-110…P-116.

---

## 9. Decisiones

### 9.1 Cerradas

| # | Decisión | Por qué |
|---|---|---|
| D-50 | Web Bluetooth directo, sin librerías de BLE ni código nativo. Única dependencia nueva: `@types/web-bluetooth` (solo tipos, dev) | El protocolo cabe en 300 líneas puras y testeables |
| D-51 | La báscula es opcional y nunca bloquea un brew: sin ella, Brew Mode funciona igual que hoy | Offline-first y confiable a las 7 a. m. |
| D-52 | El reloj de Bloom manda. El timer de la báscula es solo lo que ves en su pantalla | No se puede cambiar el modo por Bluetooth y el timer solo existe en modo tiempo |
| D-53 | Los pasos avanzan por tiempo. El peso informa (Corta ya, En la meta, +x g) y se registra | Las recetas (4:6, Simpo) son ventanas de tiempo |
| D-54 | Comandos según modelo y firmware con `commandSupport()`. Firmware desconocido: solo comandos universales | `0x12` y `0x25` cambian de significado entre versiones |
| D-55 | Tiempo total = retiro del gotero detectado. Si no se detecta, se pregunta como en P-17 paso 14 | Con todo sobre la báscula, el drenaje no cambia el peso |
| D-56 | En `press` y `stir` el peso se ignora | Presionar suma la fuerza de la mano |
| D-57 | Solo se avisa "Vierte más lento". El caudal esperado sale de la receta (gramos ÷ ventana) | Un aviso de "lento" a mitad del vertido distrae |
| D-58 | Un toque en "Conectar" por sesión de la app. El dispositivo vive en un singleton; reconexión automática sin selector | `getDevices()` está deshabilitado en Chrome Android |
| D-59 | La traza se guarda a 5 Hz en la `BrewSession`. Nada sale del teléfono | Aprendizaje local; ~15 KB por brew |
| D-60 | Tara automática al tocar Listo en el último paso de preparación, con verificación. Si no se confirma en 1,5 s: "Tara la báscula" + reintentar | Es el momento en que todo ya está encima |

### 9.2 Abiertas (valor por defecto para no bloquear)

| # | Pregunta | Por defecto |
|---|---|---|
| E-18 | ¿Arrancar el reloj cuando cae el primer agua (sin cuenta regresiva)? | No. Opción en Setup, apagada |
| E-19 | ¿Vibrar en "Corta ya"? | Sí, patrón corto nuevo (`TODO(ds-pendiente): P-117`) |
| E-20 | Mantener despierta con firmware desconocido | Autoapagado 30 min y restaurar al terminar |
| E-21 | Tolerancias y anticipación | `TARGET_DEFAULTS`; se revisan tras 10 brews con traza |
| E-22 | Decimales | Vertidos enteros; espresso y dosis con 1 decimal |

### 9.3 Pendientes

| # | Tema | Mientras tanto |
|---|---|---|
| P-110 | Bytes del signo de peso y caudal | `SIGN_MAP = {2B: +, 2D: −}` y `signKnown` |
| P-111 | Frecuencia real y `STALE_MS` | 3 s |
| P-112 | `standby`: ¿duración o cuenta regresiva? | No restaurar si no está claro |
| P-113 | Calibrar `tolG`, `leadS`, `minDropG` con tus trazas | `TARGET_DEFAULTS` |
| P-114 | ¿La Mini expone Device Information con el firmware? | Campo manual en Setup |
| P-115 | ¿`FF12` notifica eventos `0x0D` en la Mini? | Se registran y se ignoran |
| P-116 | Nombre anunciado (filtro del selector y detección de modelo) | Filtro por servicio o prefijo `BOOKOO` |
| P-117 | Figma: chip de báscula, anillo con peso, hoja de conexión, vibración "Corta ya" | Componentes existentes + `TODO(ds-pendiente): P-117` |
| P-118 | ¿Mini, Ultra o ambas? Los docs del 7 y 12-dic dicen Ultra | Mini por defecto; Ultra soportada |
| P-119 | ¿Sincronizar el resumen de la báscula (vertidos, retiro, `totalTimeSource`)? La traza nunca sale del teléfono (D-59) | Todo local; sin migración SQL |
| P-120 | Paso 14 de P-17 (pregunta del tiempo total para Able Kone) no tiene pantalla | P-19 solo guarda `dripperRemovedAtS`; la pantalla se construye aparte, con OK de George |

---

## 10. Revisión contra el repo (v1.1, Claude Code, 14-dic)

| # | Choque | Corrección |
|---|---|---|
| 1 | D-49 ya es la evaluación sintetizada; P-50…P-58 ya existían en `bloom_decisions.md` | Decisiones D-50…D-60 y pendientes P-110…P-120 (P-104…P-109 quedan para el bloque C de agua). E-18…E-22 estaban libres |
| 2 | La vista previa no existe desde P-85 | El chip y el aviso de batería van en "Preparando la magia" y en la TopBar brew |
| 3 | La máquina no tiene estado `running`: es prep / countdown / timed / paused / post / finished | El "último paso" es el último con tiempo, antes de los pasos `post` (dilución de los campeones AeroPress) |
| 4 | Dexie está en la v5 y la fase 5 sincroniza brews con Supabase | Dexie v6; `BrewScaleRecord` queda local y `brewToRow` lo excluye (P-119) |
| 5 | El paso 14 de P-17 no tiene pantalla (`ableKoneGrindHint` solo está en el motor) | Se guarda `dripperRemovedAtS`; la pregunta se construye aparte (P-120) |
| 6 | Mi equipo ya tiene `brewKit.bookoo: boolean` (Themis Ultra, 7-dic) | La Báscula de P-19 lo reemplaza: true → Themis Mini, false → Sin báscula. Resuelve P-118 hacia la Mini |
| 7 | Vercel publica a producción solo desde `main` | El spike vive en una rama aparte; empujarla necesita OK de George |

Verificado: los 165 chequeos de `check.P-19.ts` pasan tal cual (Node 24); la renumeración solo tocó comentarios. Zustand 5.0.16 ya está instalado. No hay `Permissions-Policy` ni CSP que bloqueen `navigator.bluetooth`. Los tipos de paso del código (`prep, pour, wait, press, extract, stir`) coinciden con los de la spec.

## Fuentes

- BOOKOO, `OpenSource` (MIT): `bookoo_mini_scale/protocols.md` y `bookoo_ultra_scale/protocols.md`, ambos del 17-nov-2026. github.com/BooKooCode/OpenSource
- `pybookoo` 0.4.2 (PyPI, base de la integración de Home Assistant): eventos `0x0D` de auto-timer en la característica de comandos.
- ESP32Arduino-BLEScale: la Mini envía actualizaciones frecuentes.
- WebBluetoothCG, `implementation-status.md`: `getDevices()` y `watchAdvertisements()` detrás de flags en Android.
- caniuse, `Bluetooth API: getDevices` — Chrome for Android: deshabilitado por defecto.
- Chromium, documento de diseño de permisos persistentes de Web Bluetooth: sin soporte en Android WebView.
- Proyecto: `docs/hardware/bookoo-themis-ultra-validacion.md` (7-dic), `bloom-fases-salida-al-aire.md` §Fase 2, `SDD.md` §3.3–3.4, `bloom-design-system.md` §4.3, P-17 (`ableKoneGrindHint`, paso 14).
