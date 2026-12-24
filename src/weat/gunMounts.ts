// Where the parts a gun is made better with go on it (weaponAffixes.ts), for when they are to be seen there, in the gun's own
// view (rifleModel.ts): a glass or a dot over it, what is screwed to the muzzle, a grip under the handguard, a laser at its
// left side or under its nose, the magazine at its well's mouth, a stock.

import type { GunKind } from './guns'

export type Mount = 'sight' | 'muzzle' | 'foregrip' | 'laser' | 'magazine' | 'stock'
type At = readonly [x: number, y: number, z: number]
export const GUN_MOUNTS: Record<GunKind, Partial<Record<Mount, At>> & { sight: At; muzzle: At }> = {
  mcx: { sight: [0, 0.04, -0.066], muzzle: [0, 0.476, -0.014], foregrip: [0, 0.33, 0.0275], laser: [0.026, 0.4, -0.014], magazine: [0, 0.115, 0.08], stock: [0, -0.131, -0.014] },
  ddm4: { sight: [0, 0.04, -0.06], muzzle: [0, 0.729, -0.017], foregrip: [0, 0.48, 0.012], laser: [0.029, 0.62, -0.017], magazine: [0, 0.103, 0.094], stock: [0, -0.146, -0.017] },
  // (On the handle over it.)
  ar15: { sight: [0, 0.06, -0.112], muzzle: [0, 0.704, -0.015], foregrip: [0, 0.34, 0.026], laser: [0.042, 0.42, -0.015], magazine: [0, 0.114, 0.09], stock: [0, -0.126, -0.015] },
  ak47: { sight: [0, 0.08, -0.0735], muzzle: [0, 0.7, -0.02], foregrip: [0, 0.38, 0.009], laser: [0.0215, 0.42, -0.02], magazine: [0, 0.155, 0.01], stock: [0, -0.092, -0.01] },
  mp5: { sight: [0, 0.04, -0.0635], muzzle: [0, 0.396, -0.014], foregrip: [0, 0.28, 0.004], laser: [0.0235, 0.33, -0.018], magazine: [0, 0.134, 0.048], stock: [0, -0.134, -0.014] },
  vector: { sight: [0, 0.09, -0.077], muzzle: [0, 0.38, -0.014], foregrip: [0, 0.282, 0.018], laser: [0.0225, 0.29, -0.03], magazine: [0, 0.14, 0.108], stock: [0, -0.09, -0.045] },
  sr25: { sight: [0, 0.04, -0.062], muzzle: [0, 0.812, -0.017], foregrip: [0, 0.4, 0.012], laser: [0.034, 0.56, -0.012], magazine: [0, 0.116, 0.075], stock: [0, -0.12, -0.017] },
  rimfireRifle: { sight: [0, 0.09, -0.033], muzzle: [0, 0.72, -0.018], magazine: [0, 0.126, 0.048] },
  huntingRifle: { sight: [0, 0.12, -0.031], muzzle: [0, 0.83, -0.0155] },
  t3x: { sight: [0, 0.11, -0.0385], muzzle: [0, 0.82, -0.016], magazine: [0, 0.11, 0.057] },
  shotgun: { sight: [0, 0.12, -0.0325], muzzle: [0, 0.77, -0.0145], laser: [0.0175, 0.537, 0.017] },
  m14: { sight: [0, 0.15, -0.0515], muzzle: [0, 0.724, -0.0135], foregrip: [0, 0.4, 0.0455], laser: [0.033, 0.53, 0.015], magazine: [0, 0.137, 0.05], stock: [0, -0.106, 0.027] },
  // (Its rail is at its left side: a glass is brought over it from there.)
  svd: { sight: [0, 0.09, -0.047], muzzle: [0, 0.846, -0.0155], magazine: [0, 0.152, 0.008] },
  axmc: { sight: [0, 0.08, -0.059], muzzle: [0, 0.882, -0.018], foregrip: [0, 0.36, 0.0145], laser: [0.0325, 0.615, -0.018], magazine: [0, 0.125, 0.055], stock: [0, -0.112, -0.004] },
  m82: { sight: [0, 0.08, -0.062], muzzle: [0, 0.918, -0.013], laser: [0.0265, 0.541, -0.02], magazine: [0, 0.125, 0.06] },
  // (On what a clip is pushed in through, before it, or over the bolt.)
  garand: { sight: [0, 0.198, -0.0285], muzzle: [0, 0.84, -0.0145] },
  mosin: { sight: [0, 0.18, -0.0255], muzzle: [0, 0.935, -0.016] },
  kar98k: { sight: [0, 0.21, -0.0245], muzzle: [0, 0.84, -0.0155] },
  sks: { sight: [0, 0.02, -0.031], muzzle: [0, 0.775, -0.0135] },
  // (A dot stands on the slide before the rear sight.)
  pistol: { sight: [0, -0.012, -0.0335], muzzle: [0, 0.21, -0.0165], laser: [0, 0.172, 0.0225], magazine: [0, -0.03, 0.146] },
  glock18: { sight: [0, -0.01, -0.0325], muzzle: [0, 0.227, -0.0165], laser: [0, 0.18, 0.0225], magazine: [0, -0.03, 0.146] },
  p320: { sight: [0, -0.012, -0.04], muzzle: [0, 0.227, -0.0195], laser: [0, 0.18, 0.024], magazine: [0, -0.03, 0.157] },
  p365: { sight: [0, -0.02, -0.0365], muzzle: [0, 0.147, -0.0175], laser: [0, 0.125, 0.014], magazine: [0, -0.015, 0.136] },
  pdp: { sight: [0, -0.012, -0.0364], muzzle: [0, 0.21, -0.0175], laser: [0, 0.17, 0.026], magazine: [0, -0.03, 0.167] },
  staccato: { sight: [0, -0.01, -0.035], muzzle: [0, 0.227, -0.0175], laser: [0, 0.165, 0.0225], magazine: [0, -0.03, 0.165] },
  m1911: { sight: [0, -0.01, -0.031], muzzle: [0, 0.228, -0.0125], magazine: [0, -0.06, 0.165] },
  revolver: { sight: [0, 0.06, -0.044], muzzle: [0, 0.2935, -0.021], laser: [0.0145, 0.25, 0.006] },
}
