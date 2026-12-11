import {readFile} from 'node:fs/promises'
import {pool} from './db.js'

try {
  const seed=JSON.parse(await readFile(new URL('./malayalam-movie-titles.json',import.meta.url),'utf8'))
  const exclusions=JSON.parse(await readFile(new URL('./malayalam-movie-title-exclusions.json',import.meta.url),'utf8'))
  await pool.query(`CREATE TABLE IF NOT EXISTS malayalam_movie_titles (
    title VARCHAR(255) NOT NULL PRIMARY KEY
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)

  // An earlier snapshot picked up names from obituary tables. Exact matching
  // keeps this cleanup limited to those imported spellings.
  await pool.query('DELETE FROM malayalam_movie_titles WHERE BINARY title IN (?)',[exclusions])

  for(let start=0;start<seed.length;start+=500){
    const batch=seed.slice(start,start+500).map(title=>[title])
    await pool.query('INSERT INTO malayalam_movie_titles (title) VALUES ? ON DUPLICATE KEY UPDATE title=malayalam_movie_titles.title',[batch])
  }

  const [[{total}]]=await pool.query('SELECT COUNT(*) AS total FROM malayalam_movie_titles')
  console.log(`Malayalam movie autocomplete catalog ready: ${total} titles.`)
} finally {
  await pool.end()
}
