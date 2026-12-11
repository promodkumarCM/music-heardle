import {test} from 'node:test'
import assert from 'node:assert/strict'
import {partyAction,partyView,expireParty} from './partyEngine.js'
const alice={id:'alice',name:'Alice',team:0,token:'secret-a'}
const bob={id:'bob',name:'Bob',team:1,token:'secret-b'}
function make(mode='buzzer',game='pictures') {
  return {mode,game,creator:'alice',players:[alice,bob],teams:[{name:'Alice',score:0},{name:'Bob',score:0}],
    phase:'lobby',version:0,round:1,seconds:10,content:'clue.jpg',target:'Test Movie',answer:'Test Movie',movieCatalog:[{movie:'Test Movie',aliases:['Alias']}],active:null,blocked:[],settled:{},winner:null}
}
const act=(room,player,action,extra={},now=1000)=>partyAction(room,player,{action,version:room.version,...extra},now)
test('spoken lyrics use one vote each and require a majority of the other players',()=>{
  const room=make('buzzer','lyrics')
  const carol={id:'carol',name:'Carol',team:2}
  const dan={id:'dan',name:'Dan',team:3}
  room.players.push(carol,dan)
  room.teams.push({name:'Carol',score:0},{name:'Dan',score:0})
  room.content=[[{id:0,text:'പൂവ്'}]]
  act(room,alice,'start')
  act(room,alice,'buzz')
  const {attempt,needed}=partyView(room,bob,1000).lyricVote
  assert.equal(needed,2)
  assert.throws(()=>act(room,alice,'guess',{guess:'പൂവ്'}),/aloud/)
  assert.throws(()=>act(room,alice,'vote-lyric',{attempt,correct:true}),/Other players/)
  act(room,bob,'vote-lyric',{attempt,correct:true})
  act(room,bob,'vote-lyric',{attempt,correct:false})
  assert.equal(room.phase,'answering')
  assert.deepEqual(partyView(room,bob,1000).lyricVote,{attempt,voted:true,correct:1,incorrect:0,needed:2})
  assert.equal(partyView(room,bob,1000).answer,undefined)
  partyAction(room,carol,{action:'vote-lyric',version:attempt,attempt,correct:true},1000)
  assert.equal(room.phase,'settled')
  assert.equal(room.teams[0].score,10)
  assert.equal(partyView(room,bob,1000).answer,'പൂവ്')
})
test('a rejected or expired spoken answer reopens the buzzer and invalidates old votes',()=>{
  const room=make('buzzer','lyrics')
  const carol={id:'carol',name:'Carol',team:2}
  room.players.push(carol)
  room.teams.push({name:'Carol',score:0})
  room.content=[[{id:0,text:'പൂവ്'}]]
  act(room,alice,'start')
  act(room,alice,'buzz')
  const {attempt}=room.lyricVote
  act(room,bob,'vote-lyric',{attempt,correct:false})
  assert.equal(room.phase,'answering')
  act(room,carol,'vote-lyric',{attempt,correct:false})
  assert.equal(room.phase,'open')
  assert.deepEqual(room.blocked,[alice.team])
  act(room,bob,'buzz')
  assert.throws(()=>act(room,carol,'vote-lyric',{attempt,correct:true}),/closed/)
  act(room,alice,'vote-lyric',{attempt:room.lyricVote.attempt,correct:true})
  assert.throws(()=>act(room,carol,'vote-lyric',{attempt:room.lyricVote.attempt,correct:true},11000),/closed/)
  assert.equal(room.phase,'open')
  assert.deepEqual(room.blocked,[alice.team,bob.team])
  assert.deepEqual(room.teams.map(team=>team.score),[0,0,0])
})
test('creator is also a player; first buzz wins and only winner can answer',()=>{
  const r=make();act(r,alice,'start');const version=r.version
  act(r,alice,'buzz');assert.equal(r.winner.id,'alice')
  assert.throws(()=>partyAction(r,bob,{action:'buzz',version},1000))
  assert.throws(()=>act(r,bob,'guess',{guess:'Test Movie'}))
  assert.equal(partyView(r,alice,1000).answer,undefined)
  act(r,alice,'guess',{guess:'Alias'});assert.equal(r.teams[0].score,100);assert.equal(r.phase,'settled')
  assert.equal(partyView(r,bob,1000).answer,'Test Movie')
  assert.throws(()=>act(r,alice,'guess',{guess:'Test Movie'}));assert.equal(r.teams[0].score,100)
})
test('wrong answer locks out player and immediately reopens for others',()=>{
  const r=make();act(r,alice,'start');act(r,bob,'buzz');act(r,bob,'guess',{guess:'wrong'})
  assert.equal(r.phase,'open');assert.deepEqual(r.blocked,[1]);assert.throws(()=>act(r,bob,'buzz'))
  act(r,alice,'buzz');act(r,alice,'guess',{guess:'Test Movie'});assert.equal(r.teams[0].score,100)
})
test('timeout reopens for others; all attempts used reveals with zero points',()=>{
  const r=make();act(r,alice,'start');act(r,alice,'buzz');expireParty(r,11000)
  assert.equal(r.phase,'open');assert.throws(()=>act(r,alice,'guess',{guess:'Test Movie'},11001))
  act(r,bob,'buzz',{},12000);act(r,bob,'guess',{guess:'wrong'},12500)
  assert.equal(r.phase,'settled');assert.deepEqual(r.teams.map(t=>t.score),[0,0])
})
test('players cannot mark scores, reveal answers, or start another player’s room',()=>{
  const r=make();assert.throws(()=>act(r,bob,'start'));act(r,alice,'start')
  assert.throws(()=>act(r,alice,'mark',{team:0}));assert.throws(()=>act(r,alice,'reveal'))
  assert.equal(partyView(r,alice,1000).answer,undefined)
  assert.equal(JSON.stringify(partyView(r,alice,1000)).includes('secret-'),false)
})
test('host awards spoken answers to selected teams with no device players needed',()=>{
  const r=make('host');r.players=[alice];act(r,alice,'start');act(r,alice,'mark',{team:1})
  assert.equal(r.teams[1].score,100);assert.throws(()=>act(r,alice,'mark',{team:1}));assert.equal(r.teams[1].score,100)
})
for(const wordCount of [6,10])test(`lyrics completes after all ${wordCount} words`,()=>{
  const r=make('solo','lyrics');r.players=[alice];r.teams=r.teams.slice(0,1)
  r.content=[Array.from({length:wordCount},(_,id)=>({id,text:`വാക്ക്${id}`}))]
  act(r,alice,'start')
  for(let id=0;id<wordCount;id++) {
    assert.equal(r.active,id)
    assert.equal(partyView(r,alice,1000).content[0][id].text,null)
    act(r,alice,'guess',{guess:`വാക്ക്${id}`})
    if(id<wordCount-1)act(r,alice,'continue')
  }
  assert.equal(r.teams[0].score,wordCount*10);assert.equal(partyView(r,alice,1000).complete,true)
  assert.throws(()=>act(r,alice,'continue'))
})
test('five clue points use current clue and cannot change during answer window',()=>{
  const r=make('buzzer','clues');r.content=['one','two','three','four','five'];r.clue=1
  act(r,alice,'start');act(r,alice,'clue');act(r,bob,'buzz')
  assert.throws(()=>act(r,alice,'clue'))
  act(r,bob,'guess',{guess:'Test Movie'});assert.equal(r.teams[1].score,80)
})
test('one player cannot start a buzzer room alone',()=>{
  const r=make();r.players=[alice];assert.throws(()=>act(r,alice,'start'))
})
test('majority skip voting ends the round without awarding points',()=>{
  const r=make();act(r,alice,'start');act(r,alice,'skip');act(r,alice,'skip')
  assert.equal(r.phase,'open');assert.equal(r.skipVotes.length,1)
  act(r,bob,'skip');assert.equal(r.phase,'settled');assert.deepEqual(r.teams.map(t=>t.score),[0,0])
})


test('solo can select any unanswered lyric blank without exposing or scoring it',()=>{
 const r=make('solo','lyrics');r.content=[Array.from({length:10},(_,id)=>({id,text:`വാക്ക്${id}`}))]
 act(r,alice,'start');act(r,alice,'select',{id:7})
 assert.equal(r.active,7);assert.equal(r.phase,'answering')
 assert.equal(partyView(r,alice,1000).content[0][7].text,null)
 assert.equal(r.teams[0].score,0)
 act(r,alice,'guess',{guess:'വാക്ക്7'})
 assert.equal(r.teams[0].score,10)
 act(r,alice,'continue');assert.equal(r.active,8)
 assert.throws(()=>act(r,alice,'select',{id:7}))
 assert.throws(()=>act(r,alice,'select',{id:99}))
 assert.throws(()=>act(r,bob,'select',{id:3}))
 act(r,alice,'select',{id:3});assert.equal(r.active,3)
})

test('buzzer players cannot change the shared active lyric word',()=>{
 const r=make('buzzer','lyrics');r.content=[[{id:0,text:'ഒന്ന്'},{id:1,text:'രണ്ട്'}]]
 act(r,alice,'start')
 assert.throws(()=>act(r,alice,'select',{id:1}))
 act(r,alice,'buzz');assert.throws(()=>act(r,alice,'select',{id:1}))
 assert.equal(r.active,0)
})

test('lyrics awards points for a small final-letter spelling variation',()=>{
 const r=make('solo','lyrics');r.content=[[{id:0,text:'പുഞ്ചിരിക്കും'}]]
 act(r,alice,'start');act(r,alice,'guess',{guess:'പുഞ്ചിരിക്കു'})
 assert.equal(r.teams[0].score,10)
 assert.equal(r.notice,'Correct answer!')
 assert.equal(r.phase,'settled')
})
