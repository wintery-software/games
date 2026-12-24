// Being treated, and operated on, on the admin page.

import { hoursOf, SURGERIES, waitFor } from '../medical'
import type { GameFunction } from './kinds'
import { pickOf, surgeryWord } from './words'

export const MEDICAL: readonly GameFunction[] = [
  {
    id: 'treatment',
    name: '治疗与手术时间',
    group: 'medical',
    formula: ['普通治疗：每项 {treatS}', '手术：[现实等待时间] = [手术时长] × {hourMin}'],
    params: { treatS: { name: '普通治疗时间', unit: '秒' }, hourMin: { name: '每 1 小时手术的现实等待时间', unit: '分钟' }, ...Object.fromEntries(SURGERIES.map((what) => [what, { name: surgeryWord(what), unit: '小时' }])) },
    bars: [{ name: '各项手术的现实等待时间', y: { unit: '分钟' }, of: () => SURGERIES.map((what) => ({ name: surgeryWord(what), value: waitFor(what) })) }],
    trial: {
      inputs: [pickOf('surgery', '手术', SURGERIES.map(surgeryWord))],
      facts: ({ surgery }) => [
        { name: '手术时长', unit: '小时', value: hoursOf(SURGERIES[surgery]) },
        { name: '现实等待时间', unit: '分钟', value: waitFor(SURGERIES[surgery]) },
      ],
    },
  },
]
