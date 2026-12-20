import { describe, expect, it } from 'vitest'

import { cleanUsername, newUsername } from '../worker/auth'

describe('newUsername', () => {
  it('is u and nine digits, the first not 0, and a username a player could give', () => {
    for (let i = 0; i < 1000; i++) {
      const username = newUsername()
      expect(username).toMatch(/^u[1-9][0-9]{8}$/)
      expect(cleanUsername(username)).toBe(username)
    }
  })
})
