import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { framing, overlayFits, organize, paragraphs, plainText, types } from '../src/lib/io.mjs'

const fixture = file => JSON.parse(fs.readFileSync('fixtures/caroni/' + file + '.json','utf8'))
const sample = fixture('manifest').imageObjects.objects
const photos = new Map(fixture('photos').map(photo => [photo.id, photo]))
const [c] = fixture('series')
const model = {
  photos,
  position: photo => photo?.position,
  owner(ref) {
    if (ref?.kind === 'site') return { href:'/' }
    if (ref?.collectionId !== c.id) return
    if (ref.kind === 'collection') return { href:'/collection/', members:c.members }
    const s = c.parts.find(s => s.id === ref.storyId)
    if (s) return { href:'/'+s.id+'/', writeup:s.writeup, members:s.members }
  },
}

test('all eight types render, body anchors match, and an orphan moves after the body', () => {
  const { notes, plans } = organize(sample,model)
  assert.equal(notes.length,12)
  assert.deepEqual(new Set(sample.map(io=>io.type)),new Set(Object.keys(types)))
  assert.equal(notes.filter(n=>n.status==='Shown').length,11)
  assert.equal(plans.get('/p2/').body.get('0:after')[0].type,'inset-image')
  assert.equal(plans.get('/p3/').end[0].id,'IO-SAMPLE-DUSK-INSET')
  assert.equal(plans.get('/collection/').end.find(io=>io.type==='map-inset').items.length,11)
})

test('viewer source preserves authored order and empty deliveries replace existing objects', () => {
  const { plans } = organize(sample,model)
  const sequence = plans.get('/p1/').end.find(io=>io.type==='photo-sequence')
  assert.deepEqual(sequence.items.map(item=>item.photoId),['CABS-00001','CABS-00006','CABS-00016'])
  assert.equal(organize([],model).plans.size,0)
})

test('lead order resolves ties, unknown types skip, and missing photos do not produce unusable objects', () => {
  const item = sample[0]
  const { plans, notes } = organize([
    { ...item, id:'IO-B' }, { ...item, id:'IO-A' },
    { ...item, id:'IO-C', type:'future' },
    { ...item, id:'IO-D', items:[{photoId:'absent'}] },
  ], model)
  assert.equal(plans.get('/').lead[0].id,'IO-A')
  assert.equal(notes.filter(n=>n.status==='Skipped').length,3)
})

test('framing preserves a protected region and falls back when an overlay will not fit', () => {
  const item = sample[0].items[0]
  const photo = photos.get(item.photoId)
  const normal = framing(item,photo,2.1)
  const changed = framing({...item,crop:[.1,.1,.8,.8]},photo,2.1)
  assert.notDeepEqual(normal,changed)
  assert.deepEqual(framing(item,photo,2.1),normal)
  assert.equal(overlayFits([.05,.22,.91,.66],normal,'left'),false)
  assert.equal(plainText('A *marked* [word](https://example.test) here.'),'A marked word here.')
  assert.equal(paragraphs('First.\n\n\x60\x60\x60js\ncode\n\x60\x60\x60\n\nLast.').length,2)
})
