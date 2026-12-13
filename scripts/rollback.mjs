import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { json, pending } from './delivery.mjs'

const to = process.env.ROLLBACK_TO
const git = (...args) => execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','inherit']}).trim()
if (!/^P-\d{4,}$/.test(to ?? '')) throw new Error('Enter a valid Publish ID.')
if (pending(process.cwd()).length) throw new Error('Receive the waiting delivery before rolling back.')
const current = json('content/published.json')
if (to === current.latest || !current.history.some(entry => entry.id === to)) throw new Error('Choose an earlier accepted Publish ID.')
const tag = 'publish-' + to
const restored = JSON.parse(git('show',tag+':content/published.json'))
const number = 1 + Math.max(...current.history.map(v=>Number(v.id.slice(2))),Number(current.latest.slice(2)))
const id = 'P-' + String(number).padStart(4,'0')
git('restore','--source',tag,'--staged','--worktree','--','content')
const manifest = json('content/manifest.json')
manifest.publishId = id
manifest.previousPublishId = current.latest
fs.writeFileSync('content/manifest.json', JSON.stringify(manifest,null,2) + '\n')
const publishedAt = new Date().toISOString()
const history = [...current.history, {...restored.history.at(-1), id,time:publishedAt,rollbackOf:current.latest}]
fs.writeFileSync('content/published.json',JSON.stringify({...restored,latest:id,publishedAt,history},null,2) + '\n')
fs.appendFileSync(process.env.GITHUB_OUTPUT,'publish_id='+id+'\n')
