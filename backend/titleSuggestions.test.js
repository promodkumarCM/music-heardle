import {test} from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import router from './titleSuggestions.js'
import {pool} from './db.js'

test('autocomplete validates input, uses the right catalog, and only returns matching titles',async()=>{
  const original=pool.query;const queries=[]
  let seedTableMissing=false
  pool.query=async(sql,args)=>{
    queries.push({sql,args})
    if(seedTableMissing&&sql.includes('FROM malayalam_movie_titles'))throw Object.assign(new Error('Missing catalog'),{code:'ER_NO_SUCH_TABLE'})
    return [[{title:'Matching Title',movie:'Hidden',id:99}]]
  }
  const app=express();app.use(express.json());app.use(router)
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r))
  const base=`http://127.0.0.1:${server.address().port}`
  async function post(body){const response=await fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:response.status,data:await response.json()}}
  try{
    assert.deepEqual((await post({game:'pictures',query:' '})).data,{titles:[]});assert.equal(queries.length,0)
    assert.deepEqual((await post({game:'clues',query:'M'})).data,{titles:['Matching Title']})
    const sharedCatalogs=[]
    for(const game of ['pictures','dialogue','clues','characters']) {
      assert.deepEqual((await post({game,query:'Ma'})).data,{titles:['Matching Title']})
      const {sql,args}=queries.at(-1)
      for(const table of ['malayalam_movie_titles','picture_puzzles','dialogues','movie_puzzles','character_puzzles','songs'])assert.ok(sql.includes(`FROM ${table}`))
      sharedCatalogs.push(sql)
      assert.match(sql,/WHERE LOCATE\(LOWER\(\?\), LOWER\(title\)\) = 1/)
      assert.deepEqual(args,['Ma','Ma'])
      assert.ok(sql.includes('ORDER BY LOWER(title) = LOWER(?) DESC, MAX(playable) DESC, title'))
    }
    assert.equal(new Set(sharedCatalogs).size,1)
    await post({game:'song',query:'Ma'})
    assert.ok(queries.at(-1).sql.includes('SELECT title FROM songs'))
    assert.deepEqual(queries.at(-1).args,['Ma','Ma'])
    assert.equal(queries.at(-1).sql.includes('malayalam_movie_titles'),false)
    seedTableMissing=true
    assert.deepEqual((await post({game:'pictures',query:'Ma'})).data,{titles:['Matching Title']})
    assert.equal(queries.at(-1).sql.includes('malayalam_movie_titles'),false)
    seedTableMissing=false
    for(const body of [{game:'lyrics',query:'Ma'},{game:'invalid',query:'Ma'},{game:'song',query:3},{game:'song',query:'a'.repeat(256)}])assert.equal((await post(body)).status,400)
    await post({game:'pictures',query:"%' OR 1=1 --"});assert.equal(queries.at(-1).sql.includes('OR 1=1'),false)
    assert.equal(queries.at(-1).args[0],"%' OR 1=1 --")
  }finally{pool.query=original;await new Promise(r=>server.close(r))}
})
