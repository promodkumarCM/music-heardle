import {Router} from 'express'
import {pool} from './db.js'

const movieGames=new Set(['characters','pictures','dialogue','clues'])
const movieSources=['character_puzzles','picture_puzzles','dialogues','movie_puzzles','songs']
const movieTitles=movieSources.map(table=>`SELECT CONVERT(movie USING utf8mb4) COLLATE utf8mb4_unicode_ci AS title FROM ${table}`).join(' UNION ')
const releasedMovieTitles='SELECT title FROM malayalam_movie_titles UNION '+movieTitles

async function searchTitles(source,query,prefixOnly=true){
  const match='LOCATE(LOWER(?), LOWER(title))'
  const order=prefixOnly?'title':`(${match} = 1) DESC, title`
  const [rows]=await pool.query(`SELECT DISTINCT title FROM (${source}) AS catalog
    WHERE ${match} ${prefixOnly?'= 1':'> 0'}
    ORDER BY ${order} LIMIT 8`,prefixOnly?[query]:[query,query])
  return rows.map(row=>row.title)
}

const router=Router()
router.post('/',async(req,res)=>{
  res.set('Cache-Control','no-store')
  const {game,query}=req.body||{}
  if((game!=='song'&&!movieGames.has(game))||typeof query!=='string'||query.length>255)return res.status(400).json({error:'Enter a song or movie name.'})
  const q=query.trim().normalize('NFKC')
  if(q.length<(game==='song'?2:1))return res.json({titles:[]})
  try {
    if(game==='song')return res.json({titles:await searchTitles('SELECT title FROM songs',q,false)})
    // Every movie game searches the same catalog, independent of its current clue.
    let titles
    try {
      titles=await searchTitles(releasedMovieTitles,q)
    }catch(error){
      if(error.code!=='ER_NO_SUCH_TABLE')throw error
      titles=await searchTitles(movieTitles,q)
    }
    res.json({titles})
  }catch{res.status(503).json({error:'Suggestions unavailable. You can still type your answer.'})}
})
export default router
