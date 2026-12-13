import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ioStandards } from '../src/lib/io.mjs'

export const json = file => JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/, ''))
const idPattern = /^P-\d{4,}$/
const imageHost = 'https://img.cynmark.app/io'
const arrays = ['photos','series','features','locations','shoots','withdrawn','redirects']
const permittedFile = /^(?:manifest\.json|photos\.json|series\.json|features\.json|facets\.json|locations\.json|shoots\.json|withdrawn\.json|redirects\.json|xmp\/[A-Z0-9]{4}-\d{5,}\.xmp|features\/[a-z0-9-]+\/(?:index\.md|sources\.md|illustrations\/[\w.-]+\.(?:png|webp|svg)|data\/[\w.-]+\.(?:csv|json)|media\/media\.json))$/

function files(dir, parent = '') {
  return fs.readdirSync(path.join(dir,parent),{ withFileTypes:true }).flatMap(entry => {
    const relative = parent ? parent + '/' + entry.name : entry.name
    if (entry.isDirectory()) return files(dir,relative)
    if (!entry.isFile() || !permittedFile.test(relative)) throw new Error('Unexpected file in the delivery: ' + relative)
    return [relative]
  })
}

export function pending(root) {
  const dir = path.join(root,'incoming')
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir,{withFileTypes:true}).filter(e => e.isDirectory() && idPattern.test(e.name))
    .map(e => e.name).filter(id => fs.existsSync(path.join(dir,id,'manifest.json')))
    .sort((a,b) => Number(b.slice(2))-Number(a.slice(2)))
}

export function validate(dir, id, ledger) {
  const included = files(dir)
  const manifest = json(path.join(dir,'manifest.json'))
  if (!idPattern.test(id) || manifest.publishId !== id || manifest.site?.key !== 'io' ||
      manifest.format !== 'facets-export/1' || manifest.standard !== '1.6' || manifest.complete !== true) {
    throw new Error('Expected a complete Facets 1.6 delivery for site io with a matching Publish ID.')
  }
  if (manifest.privacyAudit?.passed === false) throw new Error('The Facets privacy audit failed.')
  if ((manifest.previousPublishId || null) !== (ledger?.latest || null)) throw new Error('The delivery was prepared against a different publish. Send a new delivery from Facets.')
  if (ledger?.history?.some(entry => entry.id === id) || Number(id.slice(2)) <= Number(ledger?.latest?.slice(2) || 0)) throw new Error('This Publish ID is already used or older than the active delivery.')
  const section = manifest.imageObjects
  if (!ioStandards.includes(section?.standard) || !Array.isArray(section.objects)) {
    throw new Error('Enable Send Image Objects for the io destination and send IO Standard ' + ioStandards.join(' or ') + '.')
  }
  const ids = new Set()
  for (const object of section.objects) {
    if (!object || typeof object.id !== 'string' || !/^IO-[A-Za-z0-9-]+$/.test(object.id) || ids.has(object.id) ||
        !Number.isInteger(object.revision) || object.revision < 1 || (object.items != null && !Array.isArray(object.items))) {
      throw new Error('An Image Object has invalid identity, revision or items.')
    }
    ids.add(object.id)
  }
  const sizes = manifest.images?.sizes
  if (manifest.images?.store !== 'r2' || manifest.images?.base?.replace(/\/$/,'') !== imageHost ||
      !Array.isArray(sizes) || !sizes.length || sizes.some(size => !Number.isInteger(size) || size <= 0)) {
    throw new Error('Set the Facets R2 image base to ' + imageHost + ' and specify image sizes.')
  }
  for (const name of arrays) {
    const file = name + '.json'
    if (included.includes(file)) {
      if (!Array.isArray(json(path.join(dir,file)))) throw new Error(file + ' must contain an array.')
    } else if (name === 'photos' || name === 'series') throw new Error('Missing ' + file)
  }
  const facets = json(path.join(dir,'facets.json'))
  if (!Array.isArray(facets.trees) || !Array.isArray(facets.nodes)) throw new Error('Invalid Facet data.')
  const photos = json(path.join(dir,'photos.json'))
  const photoIds = new Set()
  for (const photo of photos) {
    if (!/^[A-Z0-9]{4}-\d{5,}$/.test(photo?.id || '') || photoIds.has(photo.id) || !/^sha256:[a-f0-9]{64}$/i.test(photo.imageHash ?? '')) {
      throw new Error('Invalid or duplicate Photo ID or missing rendition hash.')
    }
    photoIds.add(photo.id)
  }
  if (manifest.counts?.photos != null && manifest.counts.photos !== photos.length) throw new Error('Photo count does not match the manifest.')
  const collections = json(path.join(dir,'series.json'))
  return { manifest, included, photos, collections }
}

export async function prepare(root = process.cwd(), checkImages = true) {
  const backlog = pending(root)
  if (!backlog.length) return null
  const id = backlog[0]
  const dir = path.join(root,'incoming',id)
  const content = path.join(root,'content')
  const ledgerFile = path.join(content,'published.json')
  const old = fs.existsSync(ledgerFile) ? json(ledgerFile) : null
  const { manifest, included, photos, collections } = validate(dir,id,old)
  if (checkImages) {
    const changed = photos.filter(photo => old?.images?.[photo.id] !== photo.imageHash)
    for (let i=0; i<changed.length; i+=12) {
      await Promise.all(changed.slice(i,i+12).flatMap(photo => manifest.images.sizes.map(async size => {
        const response = await fetch(imageHost + '/' + size + '/' + photo.id + '-' + photo.imageHash.slice(7,15) + '.jpg',
          {method:'HEAD',signal:AbortSignal.timeout(15000)})
        if (!response.ok) throw new Error('R2 rendition missing for ' + photo.id + ' at ' + size + ' px (HTTP ' + response.status + ').')
      })))
    }
  }
  const ledger = {
    site:'io',latest:id,publishedAt:new Date().toISOString(),
    images:Object.fromEntries(photos.map(p=>[p.id,p.imageHash])),records:manifest.recordHashes ?? {},
    history:[...(old?.history ?? []),{id,time:new Date().toISOString(),photos:photos.length,series:collections.length,
      added:manifest.diff?.added?.length ?? 0,changed:manifest.diff?.changed?.length ?? 0,removed:manifest.diff?.removed?.length ?? 0}],
  }

  fs.mkdirSync(content,{recursive:true})
  for (const name of ['manifest','facets',...arrays]) fs.rmSync(path.join(content,name+'.json'),{force:true})
  const activeFeatures = new Set((included.includes('features.json') ? json(path.join(dir,'features.json')) : []).map(f=>f.slug))
  const featureDir = path.join(content,'features')
  if (fs.existsSync(featureDir)) {
    for (const slug of fs.readdirSync(featureDir)) {
      if (!activeFeatures.has(slug) || included.includes('features/'+slug+'/index.md')) fs.rmSync(path.join(featureDir,slug),{recursive:true,force:true})
    }
  }
  for (const file of included) {
    if (file.startsWith('features/') && !activeFeatures.has(file.split('/')[1])) continue
    const dest = path.join(content,file)
    fs.mkdirSync(path.dirname(dest),{recursive:true})
    fs.copyFileSync(path.join(dir,file),dest)
  }
  const sidecars = path.join(content,'xmp')
  if (fs.existsSync(sidecars)) {
    const surviving = new Set(photos.map(photo => photo.id + '.xmp'))
    for (const file of fs.readdirSync(sidecars)) if (!surviving.has(file)) fs.rmSync(path.join(sidecars,file),{force:true})
  }
  fs.writeFileSync(ledgerFile, JSON.stringify(ledger,null,2) + '\n')
  for (const superseded of backlog) fs.rmSync(path.join(root,'incoming',superseded),{recursive:true})
  return id
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const id = await prepare()
    console.log(id ? 'Accepted ' + id : 'No new Facets delivery')
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT,'publish_id='+(id ?? '')+'\n')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
