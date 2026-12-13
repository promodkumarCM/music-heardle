import NextRoundCountdown from './NextRoundCountdown'
import StockFinished from './StockFinished'
import {stockOrder} from '../lib/stockOrder'
import DialogueText from './DialogueText'
import Clapperboard from './Clapperboard'
import GameModes from './GameModes'
import useTitleSuggestions from '../lib/useTitleSuggestions'
import {MovieHeader, MovieAnswer} from './SoloMovie'
import { useEffect, useRef, useState } from 'react'
import { fetchDialogues, guessDialogue } from '../lib/api'
import RoundFeedback, { useRoundFeedback } from './RoundFeedback'

function shuffle(items) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export default function DialogueGame() {
  const { feedback, targetRef, showFeedback, clearFeedback } = useRoundFeedback()
  const [clues, setClues] = useState([])
  const [turningPage, setTurningPage] = useState(null)
  const turnLock = useRef(false)
  const turnTimer = useRef(null)
  useEffect(() => () => clearTimeout(turnTimer.current), [])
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
    fetchDialogues(controller.signal).then(data => {
      if (controller.signal.aborted) return
      setClues(stockOrder(data))
      if (!data.length) setError('The next scene is still being prepared. Check back soon.')
    }).catch(err => { if (!controller.signal.aborted) setError(err.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
  return () => controller.abort()
  }, [retry])
  const clue = clues[round]
  const {titles:suggestions,selectTitle}=useTitleSuggestions(guess,'dialogue',!!clue&&!result,clue?.id)
  async function answer(reveal = false) {
    if (!clue || result || requestRef.current || (!reveal && !guess.trim())) return
    requestRef.current = true; setBusy(true); setError(''); setMessage('')
    try {
      const data = await guessDialogue(clue.id, guess, reveal)
      if (!mounted.current) return
      if (data.correct || reveal) {
        setResult({ ...data, revealed: reveal })
        if (data.correct) { setSolved(value => value + 1); showFeedback('correct') }
        else clearFeedback()
      } else { showFeedback('wrong'); setMessage('Not quite. Check your spelling or try another movie.'); inputRef.current?.focus() }
    } catch (err) { if (mounted.current) setError(err.message) }
    finally { requestRef.current = false; if (mounted.current) setBusy(false) }
  }
  function finishPageTurn() {
    clearTimeout(turnTimer.current)
    turnLock.current = false
    setTurningPage(null)
  }
  function next() {
    if (turnLock.current || requestRef.current || !clue) return
    clearFeedback()
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      turnLock.current = true
      setTurningPage({ dialogue: clue.dialogue, round, solved })
      turnTimer.current = setTimeout(finishPageTurn, 900)
    }

    setRound(value => value + 1)
    setGuess(''); setResult(null); setMessage(''); setError('')
  }
  if(!loading&&clues.length>0&&round>=clues.length)return <main className="cinema-home"><div className="dialogue-shell"><GameModes game="dialogue"/><StockFinished game="dialogue"/></div></main>
  return (
    <main className="cinema-home picture-solo solo-dialogue">
      <div className="solo-shell">
        <MovieHeader title="Guess the Movie" badge={clue && `Round ${round+1}`}/>
        <div className="solo-play">
          <div className="solo-scene">
            <DialogueText lines={clue?.dialogue_lines} text={clue?.dialogue} english={clue?.dialogue_english}>
              {content=><Clapperboard round={round+1} targetRef={targetRef} feedback={<RoundFeedback feedback={feedback}/>}>
                {loading ? <span role="status">Setting the scene…</span> : clue?content:'No dialogue loaded.'}
              </Clapperboard>}
            </DialogueText>
          </div>
          <section className="solo-answer" aria-label="Your answer">
            <div className="solo-prompt">
              <h2>{result ? (result.correct?'Correct!':'Movie revealed') : 'Which movie?'}</h2>
              <span>★ {solved} solved</span>
            </div>
            {result ? <div className="solo-result" role="status">
              <strong>{result.movie}</strong>
              <NextRoundCountdown onAdvance={next}/>
            </div> : clue && !loading && (
              <MovieAnswer inputRef={inputRef} suggestions={suggestions} selectTitle={selectTitle}
                guess={guess} setGuess={setGuess} setMessage={setMessage} busy={busy} disabled={!!turningPage}
                onCheck={answer} onSkip={next} skipLabel="Skip dialogue">
                <button className="solo-reveal" type="button" disabled={busy||!!turningPage} onClick={()=>answer(true)}>Reveal movie</button>
              </MovieAnswer>
            )}
            {message && <p role="status">{message}</p>}
            {error && <div role="alert">{error}{!clue && <button onClick={()=>setRetry(value=>value+1)}>Retry</button>}</div>}
          </section>
        </div>
        <GameModes game="dialogue"/>
      </div>
    </main>
  )
}
