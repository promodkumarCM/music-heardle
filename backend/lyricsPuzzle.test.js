import test from 'node:test'
import assert from 'node:assert/strict'
import { puzzle, canMakePuzzle } from './lyricsPuzzle.js'
import songs from './lyricsSeed.js'
const sections = Array.from({length:6}, (_,s)=>Array.from({length:16},(_,w)=>'വാക്ക്'+String.fromCharCode(0x0d15+s)+String.fromCharCode(0x0d15+w)).join(' '))
for (const [preferred, difficulty] of ['easy','medium','hard'].entries()) {
  test(`${difficulty} hides six words in the pallavi with a difficulty bias`,()=>{
    for(let run=0;run<30;run++) {
      const result=puzzle([sections.join('\n'), 'ചരണം നിറയെ വാക്കുകൾ'],difficulty)
      assert.equal(result.length,1)
      const blanks=result.flat().filter(word=>word.id!==undefined)
      assert.deepEqual(blanks.map(word=>word.id),[0,1,2,3,4,5])
      assert.ok(!result.flat().some(word=>word.text==='ചരണം'))
      const counts=[0]
      for(const word of result[0]) {
        if(word.id!==undefined) counts[counts.length-1]++
        if(word.text.includes('\n')) counts.push(0)
      }
      for(let region=0;region<3;region++) {
        assert.equal(counts[region*2]+counts[region*2+1],region===preferred?4:1)
      }
    }
  })
}

test('catalog rounds have six blanks and no answer visible elsewhere',()=>{
  const eligible=songs.filter(canMakePuzzle)
  assert.ok(eligible.length>0)
  for(const song of eligible)for(const difficulty of ['easy','medium','hard']) {
    const words=puzzle(song,difficulty).flat()
    assert.equal(words.filter(w=>w.id!==undefined).length,6)
    const key=s=>s.normalize('NFC').replace(/[\u200c\u200d]/g,'').replace(/[^\p{L}\p{M}\p{N}]/gu,'')
    const visible=new Set(words.filter(w=>w.id===undefined).map(w=>key(w.text)))
    for(const word of words.filter(w=>w.id!==undefined))assert.ok(!visible.has(key(word.text)))
  }
})
test('short lyrics cannot produce undersized rounds',()=>{
  assert.equal(canMakePuzzle(['കാറ്റ് മഴ']),false)
  assert.throws(()=>puzzle(['കാറ്റ് മഴ']))
  assert.throws(()=>puzzle(sections,'invalid'))
})

function assertSeparated(result) {
 const words=result.flat().filter(word=>/[\p{L}\p{M}\p{N}]/u.test(word.text))
 for(let i=1;i<words.length;i++)assert.ok(words[i-1].id===undefined||words[i].id===undefined,'Consecutive words must not both be hidden')
}
test('never hides consecutive words, including across lines and stanzas',()=>{
 for(const song of [sections,[sections.join('\n')],...songs.filter(canMakePuzzle)]) {
  for(const difficulty of ['easy','medium','hard'])for(let run=0;run<30;run++)assertSeparated(puzzle(song,difficulty))
 }
})
test('requires six spaced candidates in the pallavi and avoids random selection dead ends',()=>{
 const unique=sections[0].split(' ')
 assert.equal(canMakePuzzle([unique.slice(0,10).join(' '),sections[1]]),false)
 assert.throws(()=>puzzle([unique.slice(0,10).join(' ')]))
 const exact=unique.slice(0,11).join(' ')
 assert.equal(canMakePuzzle([exact]),true)
 for(let run=0;run<30;run++) {
  const result=puzzle([exact])
  assert.equal(result.flat().filter(word=>word.id!==undefined).length,6)
  assertSeparated(result)
 }
})
