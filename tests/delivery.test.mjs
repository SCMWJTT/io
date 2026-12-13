import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { json, pending, prepare, validate } from '../scripts/delivery.mjs'
const fixture = 'fixtures/caroni'
function delivery(root,id,previous,objects,standard = '0.1') {
  const folder = path.join(root,'incoming',id)
  fs.cpSync(fixture,folder,{recursive:true})
  const manifest = json(path.join(folder,'manifest.json'))
  Object.assign(manifest, {publishId:id, previousPublishId:previous, complete:true, site:{key:'io'}})
  Object.assign(manifest.images,{store:'r2',base:'https://img.cynmark.app/io'})
  manifest.imageObjects.standard = standard
  if (objects) manifest.imageObjects.objects=objects
  fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(manifest))
  return folder
}
test('receives a complete delivery, preserves the live ledger on refusal and replaces IOs on the next delivery', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'facets-io-'))
  try {
    delivery(root,'P-0001',null)
    assert.deepEqual(pending(root),['P-0001'])
    assert.equal(await prepare(root,false),'P-0001')
    assert.equal(json(path.join(root,'content','manifest.json')).imageObjects.objects.length,12)
    assert.deepEqual(pending(root),[])
    const next = delivery(root,'P-0002','P-0001',[], '0.9')
    assert.throws(()=>validate(next,'P-0002',null),/different publish/)
    await assert.rejects(prepare(root,false),/IO Standard 0\.1 or 0\.2 or 0\.3 or 0\.4/)
    assert.equal(json(path.join(root,'content','published.json')).latest,'P-0001')
    delivery(root,'P-0002','P-0001',[], '0.4')
    assert.equal(await prepare(root,false),'P-0002')
    assert.deepEqual(json(path.join(root,'content','manifest.json')).imageObjects, { standard: '0.4', objects: [] })
    assert.equal(json(path.join(root,'content','published.json')).history.length,2)
  } finally { fs.rmSync(root,{recursive:true,force:true}) }
})
