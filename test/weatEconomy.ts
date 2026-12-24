// What all costs in Weat as the migrations first set it, for the tests of what goes by it: in force once this is read.

import { type EconomyRow, economyFrom, setEconomy } from '@/weat/economy'
import { migrated } from './d1'

export const ECONOMY = economyFrom(migrated().prepare('SELECT place, item, value FROM weat_economy').all() as EconomyRow[])
setEconomy(ECONOMY)
