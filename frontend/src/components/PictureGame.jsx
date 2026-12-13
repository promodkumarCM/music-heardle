import NextRoundCountdown from './NextRoundCountdown'
import StockFinished from './StockFinished'
import {stockOrder} from '../lib/stockOrder'
import PictureStage from './PictureStage'
import './PictureGame.css'
import GameModes from './GameModes'
import useTitleSuggestions from '../lib/useTitleSuggestions'
import {MovieHeader, MovieAnswer} from './SoloMovie'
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
        <MovieHeader title="Picture Clues" badge={clue && `Round ${round+1}`}/>
        <div className="solo-play">
          <PictureStage image={clue?.image_url} loading={loading} round={round} targetRef={targetRef} feedback={feedback}/>
          <section className="solo-answer" aria-label="Your answer">
            <div className="solo-prompt">
              <h2>{result ? 'Correct!' : 'Which movie?'}</h2>
              <span><span aria-hidden="true">★</span> {solved} solved</span>
            </div>
            {result ? <div className="solo-result" role="status">
              <strong>{result.movie}</strong>
              <NextRoundCountdown onAdvance={next}/>
            </div> : clue && !loading ? (
              <MovieAnswer inputRef={inputRef} suggestions={suggestions} selectTitle={selectTitle}
                guess={guess} setGuess={setGuess} setMessage={setMessage} busy={busy}
                onCheck={answer} onSkip={next} skipLabel="Skip picture"/>
            ) : null}
            {message && <p role="status">{message}</p>}
            {error && <div role="alert">{error}{!clue && <button onClick={()=>setRetry(value=>value+1)}>Retry</button>}</div>}
          </section>
        </div>
        <GameModes game="pictures"/>
      </div>
    </main>
  )
}
