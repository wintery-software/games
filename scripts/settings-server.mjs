// Writes the settings files for the dev panel on a local built site (wrangler dev, which cannot write files):
// the Worker passes the panel's POST /api/settings/<name> here when .env sets DEV_SETTINGS_SERVER to this
// server's address (see worker/index.ts). Checked against the schemas as the dev server does (settings.mjs).
//
//   node scripts/settings-server.mjs [port, 4398] [folder, src/settings]

import { createServer } from 'node:http'
import { resolve } from 'node:path'

import { PATH, SETTINGS_DIR, saveSettings } from './settings.mjs'

const port = Number(process.argv[2] ?? 4398)
const dir = process.argv[3] ? resolve(process.argv[3]) : SETTINGS_DIR

createServer((req, res) => {
  const path = (req.url ?? '').split('?')[0]
  if (!path.startsWith(PATH)) {
    res.statusCode = 404
    return res.end()
  }
  saveSettings(dir, path.slice(PATH.length), req, res, (file) => console.log(`wrote ${file}`))
}).listen(port, '127.0.0.1', () => console.log(`Settings for the dev panel: http://127.0.0.1:${port}${PATH}<name> → ${dir}`))
