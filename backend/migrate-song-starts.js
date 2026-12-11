import {pool} from './db.js'

try {
  const [columns]=await pool.query("SHOW COLUMNS FROM songs LIKE 'song_start_seconds'")
  if (!columns.length) {
    await pool.query('ALTER TABLE songs ADD COLUMN song_start_seconds SMALLINT UNSIGNED NOT NULL DEFAULT 0')
  }
  console.log('Song clip start settings are ready.')
} finally {
  await pool.end()
}
