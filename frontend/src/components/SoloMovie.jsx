import {useRef} from 'react'
import TitleInput from './TitleInput'
import './PictureBuzzer.css'
import './PictureSolo.css'
import './SoloMovie.css'

export function MovieHeader({title, badge, mode='Solo'}) {
  return <header className="match-header">
    <a href="#" aria-label="All games">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
    </a>
    <div><small>PADAM · {mode.toUpperCase()}</small><h1>{title}</h1></div>
    {badge && <strong>{badge}</strong>}
  </header>
}

export function MovieAnswer({inputRef, suggestions, selectTitle, guess, setGuess, setMessage,
  busy, disabled, onCheck, onSkip, skipLabel, children}) {
  const slot = useRef(null)
  const update = text => { setGuess(text); setMessage('') }
  return <form autoComplete="off" onSubmit={event=>{event.preventDefault();onCheck()}}>
    <div className="answer-suggestions" ref={slot}/>
    <TitleInput slotRef={slot} titles={suggestions} onAccept={title=>{selectTitle(title);update(title)}}
      ref={inputRef} id="movie-guess" aria-label="Movie name" maxLength={255}
      placeholder="Type the movie name…" value={guess} onChange={event=>update(event.target.value)} disabled={busy||disabled}/>
    <div className="solo-actions">
      <button type="button" disabled={busy||disabled} onClick={onSkip}>{skipLabel}</button>
      <button type="submit" disabled={busy||disabled||!guess.trim()}>{busy?'Checking…':'Check answer'} <span aria-hidden="true">→</span></button>
    </div>
    {children}
  </form>
}
