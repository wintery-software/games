import shared from './shared'
import facts from './weat/facts'
import names from './weat/names'
import lessons from './weat/lessons'
import opening from './weat/opening'
import people from './weat/people'
import rising from './weat/rising'
import said from './weat/said'
import settings from './weat/settings'
import things from './weat/things'
import world from './weat/world'

export default { shared, weat: { settings, ...names, ...facts, ...said, ...things, ...people, ...world, ...lessons, ...rising, ...opening } } as const
