import type { Like } from '../like'
import type zhCN from '../zh-CN'
import shared from './shared'
import settings from './weat/settings'

const messages = { shared, weat: { settings } }

export default messages satisfies Like<typeof zhCN>
