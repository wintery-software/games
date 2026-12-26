// What an account's username and name may be: asked of the page's forms (components/accountForm.ts) and by the server (worker/auth.ts).

/** A username: a letter, then 2 to 15 letters, digits, underscores or hyphens, in lowercase. */
export const USERNAME = /^[a-z][a-z0-9_-]{2,15}$/
export const USERNAME_MAX = 16
/** A name: 1 to 12 characters. */
export const NAME_MAX = 12
