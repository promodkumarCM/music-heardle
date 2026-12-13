import NextRoundCountdown from './NextRoundCountdown'
import StockFinished from './StockFinished'
import {stockOrder} from '../lib/stockOrder'
import PictureStage from './PictureStage'
import './PictureGame.css'
import './PictureBuzzer.css'
import './PictureSolo.css'
import GameModes from './GameModes'
import useTitleSuggestions from '../lib/useTitleSuggestions'
import TitleInput from './TitleInput'
import { useEffect, useRef, useState } from 'react'
import { fetchPictures, guessPicture } from '../lib/api'
import { useRoundFeedback } from './RoundFeedback'

function shuffle(items) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export default function PictureGame() {
  const { feedback, targetRef, showFeedback, clearFeedback } = useRoundFeedback()
  const [clues, setClues] = useState([])
  const [round, setRound] = useState(0)
  const [guess, setGuess] = useState('')
  const [result, setResult] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const [solved, setSolved] = useState(0)
  const requestRef = useRef(false)
  const mounted = useRef(true)
  const inputRef = useRef(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError('')
    fetchPictures(controller.signal).then(data => {
      if (controller.signal.aborted) return
      setClues(stockOrder(data))
      if (!data.length) setError('No picture clues yet. Add one in Admin → Picture Clues.')
    }).catch(err => { if (!controller.signal.aborted) setError(err.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
  return () => controller.abort()
  }, [retry])
  const clue = clues[round]
  const suggestionsSlot=useRef(null)
  const {titles:suggestions,selectTitle}=useTitleSuggestions(guess,'pictures',!!clue&&!result,clue?.id)
  async function answer() {
    if (!clue || result || requestRef.current || !guess.trim()) return
    requestRef.current = true; setBusy(true); setError(''); setMessage('')
    try {
      const data = await guessPicture(clue.id, guess)
      if (!mounted.current) return
      if (data.correct) {
        setResult(data)
        setSolved(value => value + 1); showFeedback('correct')
      } else { showFeedback('wrong'); setMessage('Not quite. Check your spelling or try another movie.'); inputRef.current?.focus() }
    } catch (err) { if (mounted.current) setError(err.message) }
    finally { requestRef.current = false; if (mounted.current) setBusy(false) }
  }
  function next() {
    if (requestRef.current || !clue) return
    clearFeedback()


    setRound(value => value + 1)
    setGuess(''); setResult(null); setMessage(''); setError('')
  }
  if(!loading&&clues.length>0&&round>=clues.length)return <main className="cinema-home"><div className="dialogue-shell"><GameModes game="pictures"/><StockFinished game="pictures"/></div></main>
  return (
    <main className="cinema-home picture-solo">
      <div className="solo-shell">
        <header className="match-header">
          <a href="#" aria-label="All games">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
          </a>
          <div><small>PADAM · SOLO</small><h1>Picture Clues</h1></div>
          {clue && <strong>Round {round+1}</strong>}
        </header>
        <div className="solo-play">
          <PictureStage image={clue?.image_url} loading={loading} round={round} targetRef={targetRef} feedback={feedback}/>
          <section className="solo-answer" aria-label="Your answer">
            <div className="solo-prompt">
              <h2>{result ? (result.skipped ? 'Round skipped' : 'Correct!') : 'Which movie?'}</h2>
              <span><span aria-hidden="true">★</span> {solved} solved</span>
            </div>
            {result ? <div className="solo-result" role="status">
              {!result.skipped && <strong>{result.movie}</strong>}
              <NextRoundCountdown onAdvance={next}/>
            </div> : clue && !loading ? (
              <form autoComplete="off" onSubmit={e=>{e.preventDefault();answer()}}>
                <div className="answer-suggestions" ref={suggestionsSlot}/>
                <TitleInput slotRef={suggestionsSlot} titles={suggestions}
                  onAccept={title=>{selectTitle(title);setGuess(title);setMessage('')}}
                  ref={inputRef} id="movie-guess" aria-label="Movie name" maxLength={255}
                  placeholder="Type the movie name…" value={guess}
                  onChange={e=>{setGuess(e.target.value);setMessage('')}} disabled={busy}/>
                {message && <p role="status">{message}</p>}
                <div className="solo-actions">
                  <button type="button" disabled={busy} onClick={()=>setResult({skipped:true})}>Skip picture</button>
                  <button type="submit" disabled={busy||!guess.trim()}>{busy?'Checking…':'Check answer'} <span aria-hidden="true">→</span></button>
                </div>
              </form>
            ) : null}
            {error && <div role="alert">{error}{!clue && <button onClick={()=>setRetry(value=>value+1)}>Retry</button>}</div>}
          </section>
        </div>
        <GameModes game="pictures"/>
      </div>
    </main>
  )
}
