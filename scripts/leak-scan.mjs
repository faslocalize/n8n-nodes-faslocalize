#!/usr/bin/env node
// Runs the repository leak scan (../scripts/leak-scan.mjs) over everything this package publishes or commits:
// the source, tests, docs and the built dist/, without node_modules.
import { cpSync, mkdirSync, rmSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const tmp = join(root, '.leakscan-tmp')
const skip = new Set(['node_modules', '.leakscan-tmp', '.git'])
rmSync(tmp, { recursive: true, force: true })
mkdirSync(tmp)
for (const name of readdirSync(root)) {
  if (skip.has(name)) continue
  cpSync(join(root, name), join(tmp, name), { recursive: true })
}
const r = spawnSync(process.execPath, [join(root, '..', 'scripts', 'leak-scan.mjs'), tmp], { stdio: 'inherit' })
rmSync(tmp, { recursive: true, force: true })
process.exit(r.status ?? 1)
