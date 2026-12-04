/**
 * Port a Vitest de docs/check.P-15.ts (spec P-15, 369 chequeos). La lógica de los chequeos no cambia:
 * se cuentan igual que en el script original y el test exige 369 aprobados y 0 fallas.
 */
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars -- port literal de check.P-15.ts */
import { expect, it } from "vitest"
// P-16: los 369 chequeos se escribieron para el seed v2 (P-15). Corren sobre ese archivo, que es el
// de P-15 sin cambios; la v2.2 (pasos post, bypass, @2) la cubre tests/unit/recipe-equipment.test.ts.
import seedJson from "../../docs/recipes.seed.v2.json"
import {
  blendMinerals, bestFraction, splitBlend, waterPlan, servingPlan, coolingK, ambientC, pairingFor,
  type WaterSource, type WaterBlend, type WaterUseDefault, type Method,
} from '@/lib/water-and-serving'

it("check.P-15: los 369 chequeos pasan", () => {

  let pass = 0
  const fails: string[] = []
  const ok = (cond: boolean, msg: string) => (cond ? pass++ : fails.push(msg))

  const seed = seedJson as any
  const sources: WaterSource[] = seed.waterSources
  const blends: WaterBlend[] = seed.waterBlends
  const plans: Record<Method, WaterUseDefault[]> = seed.waterPlanDefaults

  // 1. Validación del seed (reglas de SDD §9.6 + P-15)
  const ids = new Set<string>()
  for (const r of seed.recipes) {
    ok(!ids.has(r.id), `id duplicado ${r.id}`); ids.add(r.id)
    const p = r.params
    const timed = p.steps.filter((s: any) => s.type !== 'prep')
    const prepAfterTimed = p.steps.findIndex((s: any) => s.type !== 'prep') < p.steps.map((s: any) => s.type).lastIndexOf('prep')
    ok(!prepAfterTimed, `${r.id}: prep después de un paso con tiempo`)
    let lastStart = -1, lastEnd = -1, lastTarget = 0
    timed.forEach((s: any, i: number) => {
      const isLast = i === timed.length - 1
      ok(typeof s.startS === 'number', `${r.id}/${s.id}: startS`)
      ok(s.endS === null ? isLast : s.endS > s.startS, `${r.id}/${s.id}: endS`)
      ok(s.startS >= lastEnd && s.startS > lastStart, `${r.id}/${s.id}: ventanas solapadas o desordenadas`)
      lastStart = s.startS; lastEnd = s.endS ?? s.startS
      if (s.targetG != null) { ok(s.targetG > lastTarget, `${r.id}/${s.id}: meta acumulada no monótona`); lastTarget = s.targetG }
      ok(s.type !== 'stir' || s.targetG === null, `${r.id}/${s.id}: stir con targetG`)
    })
    if (p.totalMaxS != null) ok(p.totalMaxS >= (timed.at(-1).endS ?? 0), `${r.id}: totalMaxS < último endS`)
    ok((p.totalMinS == null) === (p.totalMaxS == null), `${r.id}: totales a medias`)
    if (r.method !== 'espresso' && lastTarget > 0) ok(lastTarget === p.waterG, `${r.id}: última meta ${lastTarget} ≠ waterG ${p.waterG}`)
    const ratio = p.waterG / p.doseG
    ok(Math.abs(ratio - p.ratio) < 0.06, `${r.id}: ratio ${p.ratio} ≠ ${ratio.toFixed(2)}`)
    ok(['autor', 'campeon', 'referente', 'sistema', 'encontrada'].includes(r.origin), `${r.id}: origin`)
    const mp = seed.recipes.find((x: any) => x.recipeId === 'kasuya-multipour'); ok(mp.traceability.status === 'verificado', 'Multi-Pour verificado')
    if (r.origin === 'autor') ok(typeof r.name === 'string' && r.name.length > 0 && r.author?.name, `${r.id}: receta de autor sin nombre o autor`)
    ok(r.traceability && r.traceability.status, `${r.id}: trazabilidad`)
  }
  const def = seed.defaultRecipeByMethod
  for (const [m, rid] of Object.entries(def)) {
    const r = seed.recipes.find((x: any) => x.recipeId === rid)
    ok(!!r && r.method === m && !r.retired, `default ${m} → ${rid} inválido`)
  }

  // 2. Agua
  const out: Record<string, unknown> = {}
  for (const b of blends) {
    const m = blendMinerals(b, sources)
    out[b.id] = m
  }
  const dasani = out['simpo-dasani'] as any
  const splendor = out['simpo-splendor'] as any
  ok(dasani.computable === false && dasani.missing.includes('Dasani (sin gas)'), 'Dasani debe ser no calculable')
  ok(splendor.computable && splendor.hardnessPpm === 56.5, `Splendor 97/3 H ${splendor.hardnessPpm}`)
  ok(splendor.alkalinityPpm[0] === 44.9 && splendor.alkalinityPpm[1] === 47.3, `Splendor 97/3 K ${splendor.alkalinityPpm}`)
  ok(splendor.verdict === 'ok', `veredicto Splendor ${splendor.verdict}`)
  const spl11 = blendMinerals({ id: 'y', label: 'y', parts: [{ sourceId: 'splendor', pct: 89 }, { sourceId: 'tesalia', pct: 11 }] }, sources)
  ok(spl11.verdict === 'alcalinidad_alta' && spl11.alkalinityPpm![1] === 77, 'Splendor 89/11 alcalinidad alta')
  const dest = blendMinerals({ id: 'x', label: 'x', parts: [{ sourceId: 'destilada', pct: 89 }, { sourceId: 'tesalia', pct: 11 }] }, sources)
  ok(dest.hardnessPpm === 48.4 && dest.alkalinityPpm![0] === 36.4 && dest.alkalinityPpm![1] === 44.9 && dest.verdict === 'ok', `destilada 89/11 ${JSON.stringify(dest)}`)
  const spl = sources.find((s) => s.id === 'splendor')!
  const tes = sources.find((s) => s.id === 'tesalia')!
  const best = bestFraction({ hardnessPpm: tes.hardnessPpm!, alkalinityPpm: tes.alkalinityPpm! }, { hardnessPpm: spl.hardnessPpm!, alkalinityPpm: spl.alkalinityPpm! })
  out.bestSplendor = best
  ok(best.fractionA === 0.028, `óptimo Splendor ${best.fractionA}`)
  const bestDest = bestFraction({ hardnessPpm: 440, alkalinityPpm: 408 }, { hardnessPpm: 0, alkalinityPpm: 0 }, undefined, undefined, 100)
  ok(Math.abs(bestDest.fractionA - 0.12) < 0.011, `DOC_AGUA: Tesalia+destilada ≈ 0,12 → ${bestDest.fractionA}`)
  const sp = splitBlend(590, blends[0]); ok(sp[0].g + sp[1].g === 590, 'split suma')

  // 3. Agua total y servicio por receta (1 persona, taza 78 ml, jarra 235 ml, Salinas noviembre)
  const amb = ambientC('salinas', 10)
  ok(amb === 22.5, 'ambiente nov Salinas')
  const S = seed.servingDefaults
  const table: any[] = []
  for (const r of seed.recipes.filter((x: any) => !x.retired)) {
    const p = r.params
    const wp = waterPlan(r.method, p.waterG, plans[r.method as Method], r.serving ? 1 : 0)
    const plan = r.serving ? servingPlan({ method: r.method, beverageG: null, waterG: p.waterG, doseG: p.doseG, tiempos: 3, firstMl: r.serving.firstMl, cupMaxMl: S.cupMaxMl, ambientC: amb }) : null
    table.push({ id: r.id, kettle: wp?.kettleTotalG ?? null, bev: plan?.beverageG ?? null, ml: plan?.times.map((t) => t.ml) ?? null,
      at: plan?.times.map((t) => t.atMin) ?? null, jarra: plan?.times.map((t) => t.jarraC) ?? null, taza: plan?.times.map((t) => t.cupC) ?? null,
      sobra: plan?.leftoverMl ?? null, avisos: plan?.warnings.length ?? null })
    if (plan) {
      ok(plan.times.length === 3, `${r.id}: 3 tiempos`)
      ok(plan.times.every((t) => t.ml <= S.cupMaxMl - 8), `${r.id}: cabe en la taza`)
      ok(plan.servedMl <= plan.beverageG, `${r.id}: no sirve más de lo que hay`)
      ok(plan.times[0].ml === 40, `${r.id}: T1 40 ml`)
      ok(plan.times.at(-1)!.atMin + 3 <= 10, `${r.id}: todo dentro de 10 min`)
      ok(plan.times.every((t) => t.cupC >= t.targetC), `${r.id}: la taza llega al ideal sin enfriarse de más`)
      ok(plan.warnings.length === 0, `${r.id}: sin avisos`)
    }
  }
  out.table = table
  const simpoWp = waterPlan('v60', 240, plans.v60, 1)!
  ok(simpoWp.kettleTotalG === 490, `Simpo hervidor ${simpoWp.kettleTotalG}`)
  out.simpoDasani490 = splitBlend(490, blends.find((b) => b.id === 'simpo-dasani')!)
  out.simpoSplendor490 = splitBlend(490, blends.find((b) => b.id === 'simpo-splendor')!)
  const four = servingPlan({ method: 'v60', beverageG: 210, waterG: 240, doseG: 15, tiempos: 4, firstMl: 40, cupMaxMl: 78, ambientC: 25 })!
  ok(four.times.length === 4 && four.times[0].targetC === 70 && four.times[3].targetC === 64, '4 tiempos 70→64')
  ok(servingPlan({ method: 'espresso', beverageG: 36, waterG: 36, doseG: 18, tiempos: 3, firstMl: 40, cupMaxMl: 78, ambientC: 25 }) === null, 'espresso sin servicio')
  ok(pairingFor({ variety: 'Gesha' })?.yes.length === 5, 'Geisha maridaje')
  ok(pairingFor({ name: 'Wild Kopi Luwak' }) !== null, 'Kopi Luwak maridaje')
  ok(pairingFor({ variety: 'Sidra' }) === null, 'sin maridaje documentado')
  ok(waterPlan('espresso', 36, [], 1) === null, 'espresso sin plan de agua')


  expect(fails).toEqual([])
  expect(pass).toBe(369)
  void out
})
