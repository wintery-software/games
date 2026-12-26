// What the forms that ask for an account's username or name (SignIn.tsx, Rename.tsx) take, and what they say of what they do not.

import * as z from 'zod'

import { NAME_MAX, USERNAME } from '@/shared/account'

export const USERNAME_SCHEMA = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, { error: '请输入用户名', abort: true })
  .regex(USERNAME, '用户名需以字母开头，3 至 16 位，仅含字母、数字、下划线和连字符')

export const NAME_SCHEMA = z.string().trim().min(1, '请输入昵称').max(NAME_MAX, `昵称最多 ${NAME_MAX} 个字`)
