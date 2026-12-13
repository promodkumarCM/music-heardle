import StockFinished from './StockFinished'
import FilmClues from './FilmClues'
import GameModes from './GameModes'
import {MovieHeader, MovieAnswer} from './SoloMovie'
import NextRoundCountdown from './NextRoundCountdown'
import useTitleSuggestions from '../lib/useTitleSuggestions'
import { useEffect, useRef, useState } from 'react'
import { clueGameRequest } from '../lib/api'
import RoundFeedback, { useRoundFeedback } from './RoundFeedback'
export default function ClueGame() {
  const { feedback, targetRef, showFeedback, clearFeedback } = useRoundFeedback()
  const [timerSeconds,setTimerSeconds]=useState(0)
  const [timerChoice,setTimerChoice]=useState('0')
  const [customSeconds,setCustomSeconds]=useState('25')
  const validCustom = /^\d+$/.test(customSeconds) && Number(customSeconds)>=1 && Number(customSeconds)<=600
  const [remaining,setRemaining]=useState(0)
  const deadline=useRef(0)
  const autoIssued=useRef(false)
  const actRef=useRef(null)
  const [round,setRound]=useState(null)
  const [setupOpen,setSetupOpen]=useState(true)
  const setupDialog=useRef(null)
  useEffect(()=>{
    const dialog=setupDialog.current
    if(!dialog)return
    if(!round&&setupOpen&&!dialog.open)dialog.showModal()
    else if((round||!setupOpen)&&dialog.open)dialog.close()
  },[round,setupOpen])
  const [guess,setGuess]=useState('')
  const {titles:suggestions,selectTitle}=useTitleSuggestions(guess,'clues',round?.status==='active',round?.token)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [expired,setExpired]=useState(false)
  const [score,setScore]=useState(0)
  const credited=useRef(new Set())
  const lock=useRef(false)
  const alive=useRef(true)
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
  async function act(action) {
    if(lock.current||busy) return
    lock.current=true;setBusy(true);setError('');setMessage('')
    try {
      if(action==='skip'){
        await clueGameRequest(round.token+'/skip')
        if(!alive.current)return
        setRound({...round,status:'skipped'})
        action='start'
      }
      const data=await clueGameRequest(action==='start'?'start':`${round.token}/${action}`,action==='start'?{previousId:round?.puzzleId}:{guess})
      if(!alive.current)return
      setRound(data);setExpired(false)
      if(action==='start'||action==='reveal')clearFeedback()
      if(data.incorrect)showFeedback('wrong')
      if(data.status==='correct'&&!credited.current.has(data.token))showFeedback('correct')
      if(action==='start')setGuess('')
      if(data.incorrect)setMessage('Not quite. Try another name or open the next clue.')
      if(data.status==='correct'&&!credited.current.has(data.token)){credited.current.add(data.token);setScore(value=>value+data.points)}
    }catch(err){if(alive.current){setError(err.message);setExpired(!!err.expired)}}
    finally{lock.current=false;if(alive.current)setBusy(false)}
  }
  const active=round?.status==='active'
  actRef.current=act
  useEffect(()=>{
    deadline.current=Date.now()+timerSeconds*1000
    autoIssued.current=false
    setRemaining(timerSeconds)
  },[round?.token,round?.clues.length,timerSeconds])
  useEffect(()=>{
    if(!timerSeconds||!active||expired||error)return
    const tick=()=>{
      const left=Math.max(0,Math.ceil((deadline.current-Date.now())/1000))
      setRemaining(left)
      if(left===0&&!busy&&!lock.current&&!autoIssued.current){
        autoIssued.current=true
        actRef.current(round.clues.length<5?'next':'reveal')
      }
    }
    tick()
    const interval=setInterval(tick,200)
    return ()=>clearInterval(interval)
  },[timerSeconds,active,expired,error,busy,round?.token,round?.clues.length])
  if(round?.status==='exhausted')return <main className="cinema-home"><div className="dialogue-shell"><GameModes game="clues"/><StockFinished game="clues"/></div></main>
  return <main className="cinema-home picture-solo solo-clues"><div className="solo-shell">
    <MovieHeader title="Five Clues" badge={score+" pts"}/>
    {!round&&<><button className="buzzer-setup-launch" onClick={()=>setSetupOpen(true)}>Set up game</button><dialog ref={setupDialog} className="buzzer-setup-dialog clue-timer-dialog" aria-labelledby="clue-setup-title" onCancel={()=>setSetupOpen(false)} onClose={()=>setSetupOpen(false)}>
      <div className="buzzer-dialog-heading"><h2 id="clue-setup-title">Before the first clue</h2><button aria-label="Close timer setup" disabled={busy} onClick={()=>setSetupOpen(false)}>×</button></div>
      <form onSubmit={e=>{e.preventDefault();if(timerChoice==='custom'&&!validCustom)return;setTimerSeconds(timerChoice==='custom'?Number(customSeconds):Number(timerChoice));act('start')}}>
        <label htmlFor="clue-timer">Timer per clue</label>
        <select id="clue-timer" value={timerChoice} disabled={busy} onChange={e=>setTimerChoice(e.target.value)}>
          <option value="0">Off · play at your pace</option>
          {[10,20,30,45,60].map(seconds=><option key={seconds} value={seconds}>{seconds} seconds</option>)}
          <option value="custom">Custom time…</option>
        </select>
        {timerChoice==='custom'&&<label>Seconds per clue<input type="number" min="1" max="600" required value={customSeconds} disabled={busy} onChange={e=>setCustomSeconds(e.target.value)}/></label>}
        <p>Choose your pace. The first clue appears when you start. A timer automatically reveals the next clue, then the answer after clue five.</p>
        <button disabled={busy||(timerChoice==='custom'&&!validCustom)}>{busy?'Loading…':'Start · reveal first clue'}</button>
      </form>
      {error&&<p role="alert">{error}</p>}
    </dialog></>}
    {round&&<div className="solo-play">
    <div className="solo-scene">
    <FilmClues targetRef={targetRef} clues={round?.clues||[]} roundKey={round?.token} busy={busy} feedback={<RoundFeedback feedback={feedback}/>} />
    {active&&!expired&&<div className="clue-board-controls">
      <span>{timerSeconds?timerSeconds+'s per clue':'Timer off'}</span>
      {round.clues.length<5?<button disabled={busy} onClick={()=>act('next')}>Next clue · {round.availablePoints-20} pts →</button>:<button disabled={busy} onClick={()=>act('reveal')}>Reveal movie →</button>}
    </div>}
    {timerSeconds>0&&active&&!expired&&<div className={'clue-countdown'+(remaining<=5?' urgent':'')}>
      <span>{error?'Timer paused — use the buttons below to retry.':round.clues.length<5?'NEXT CLUE IN':'ANSWER REVEALS IN'}</span>
      <strong role="timer" aria-label="Seconds remaining">{remaining}s</strong>
      <div className="clue-clock-track"><div style={{width:Math.min(100,remaining/timerSeconds*100)+'%'}} /></div>
    </div>}
    </div>
    <section className="solo-answer" aria-label="Movie answer">
      <div className="solo-prompt">
        <h2>{expired?'Round expired':active?'Which movie?':round.status==='correct'?'Correct!':round.status==='skipped'?'Round skipped':'Movie revealed'}</h2>
        {!expired&&<span>{active?round.availablePoints:round.points||0} pts</span>}
      </div>
      {active&&!expired?<MovieAnswer suggestions={suggestions} selectTitle={selectTitle}
                guess={guess} setGuess={setGuess} setMessage={setMessage} busy={busy}
        onCheck={()=>act('guess')} onSkip={()=>act('skip')} skipLabel="Skip movie"/>
      :!expired&&<div className="solo-result" role="status">
        <strong>{round.movie}</strong>
        {error?<button disabled={busy} onClick={()=>act('start')}>Retry loading round</button>:round.status!=='skipped'&&<NextRoundCountdown key={round.token} onAdvance={()=>act('start')}/>}
      </div>}
      {message&&<p role="status">{message}</p>}
      {error&&<p role="alert">{error}</p>}
      {expired&&!busy&&<button onClick={()=>act('start')}>Start a new movie</button>}
    </section>
    </div>}
    <GameModes game="clues"/>
  </div></main>
}
