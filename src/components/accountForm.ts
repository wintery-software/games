// What the forms that ask for an account's username or name (SignIn.tsx, Rename.tsx) take, and what they say of what they do not.

import * as z from 'zod'

import { t } from '@/i18n'

import { NAME_MAX, USERNAME } from '@/shared/account'

export const USERNAME_SCHEMA = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, { error: () => t('shared.account.usernameMissing'), abort: true })
  .regex(USERNAME, { error: () => t('shared.account.usernameWrong') })

export const NAME_SCHEMA = z.string().trim().min(1, { error: () => t('shared.account.nameMissing') }).max(NAME_MAX, { error: () => t('shared.account.nameLong', { most: NAME_MAX }) })
