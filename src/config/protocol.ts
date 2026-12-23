// `protocol` (app.json): the number of the language the pages and the server speak (the online rooms' and Weat's
// messages). One more whenever a page of before would no longer be understood, or would not understand: such a page is
// let in no more (worker/index.ts), and refreshes at once (src/shared/newVersion.ts). For any other change it stays as it is.
//
// (By itself, for the worker too, which has nothing of the pages' environment that app.ts asks for.)

import app from './app.json'

if (!Number.isInteger(app.protocol) || app.protocol < 1) throw new Error('app.json: protocol must be a whole number from 1')

export const PROTOCOL: number = app.protocol
