import {pool} from './db.js'
import {normalizeMovie} from './movieMatching.js'

// Soundtrack credits for existing lyrics entries whose titles differ from the
// song catalog or have not been added to it.
const creditedMovies = new Map([
  ['ചോര വീണ മണ്ണിൽ', 'Arabikkatha'],
  ['നിലാ പൈതലേ', 'Olympiyan Anthony Adam'],
  ['ഹരിമുരളീ രവം', 'Aaraam Thampuraan'],
  ['മഴത്തുള്ളികൾ', 'Vettam'],
  ['Vennila Chandanakkinnam', 'Azhakiya Ravanan'],
  ['Kilukil Pambaram', 'Kilukkam'],
  ['Mizhiyariyaathe', 'Niram'],
  ['Karuthappenne', 'Thenmaavin Kombathu'],
  ['Nilavinte', 'Agnidevan'],
  ['Allimar Kavil', 'Mithunam'],
  ['Udhicha Chandirante', 'Punjabi House'],
  ['Vaalinmel Poovum', 'Pavithram'],
  ['Minnal Kaivala Chaarthi', 'Harikrishnans'],
  ['Manjakkiliyude Moolippaatunde', 'Kanmadam'],
  ['Samayamithapoorva', 'Harikrishnans'],
  ['Neeyoru Puzhayayi', 'Thilakkam'],
  ['Pichakappoomkaavukalkkum', 'No. 20 Madras Mail'],
  ['Njanoru Pattu Padam', 'Megham'],
  ['Pathu Veluppinu', 'Venkalam'],
  ['Naran (Omal Kanmani)', 'Naran'],
  ['Kaadirangi', 'C.I.D. Moosa'],
  ['Kai niraye venna tharam M', 'Baba Kalyani'],
  ['Oru Venal Puzhayil', 'Pranayakaalam'],
  ['Annarakanna Va', 'Bhramaram'],
  ['Muttathe Mulle', 'Mayavi'],
  ['Theeppori', 'C.I.D. Moosa'],
  ['Pottukuthedi', 'Ravanaprabhu'],
  ['Mukile Mukile', 'Keerthi Chakra'],
  ['Velmuruka', 'Naran'],
  ['Vande Mukundahare', 'Devaasuram'],
  ['O Sinaba', 'Amrutham'],
  ['Azhalinte Azhangalil', 'Ayalum Njanum Thammil'],
  ['Enne Thallendammaava', 'Oru Vadakkan Selfie'],
].map(([title,movie])=>[normalizeMovie(title),movie]))

try {
  const [columns]=await pool.query("SHOW COLUMNS FROM lyric_songs LIKE 'movie'")
  if(!columns.length)await pool.query('ALTER TABLE lyric_songs ADD COLUMN movie VARCHAR(255) NULL')

  const [songs]=await pool.query("SELECT DISTINCT title,movie FROM songs WHERE movie <> ''")
  const catalog=new Map()
  for(const {title,movie} of songs){
    const key=normalizeMovie(title)
    if(!key)continue
    if(!catalog.has(key))catalog.set(key,new Set())
    catalog.get(key).add(movie.trim())
  }

  const [lyrics]=await pool.query("SELECT id,title FROM lyric_songs WHERE movie IS NULL OR movie=''")
  let updated=0
  for(const {id,title} of lyrics){
    const key=normalizeMovie(title)
    const matches=catalog.get(key)
    const movie=creditedMovies.get(key)||(matches?.size===1?[...matches][0]:null)
    if(!movie)continue
    const [result]=await pool.execute("UPDATE lyric_songs SET movie=? WHERE id=? AND title=? AND (movie IS NULL OR movie='')",[movie,id,title])
    updated+=result.affectedRows
  }
  const [[{total,named}]]=await pool.query("SELECT COUNT(*) AS total, COUNT(NULLIF(movie,'')) AS named FROM lyric_songs")
  console.log(`Cinema names saved for ${updated} songs. ${named}/${total} lyric entries have a cinema name.`)
}finally{
  await pool.end()
}
