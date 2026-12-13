import {scoreboardOrder} from '../lib/scoreboardOrder.mjs'
import './PictureBuzzer.css'
import StockFinished from './StockFinished'
import LyricsPlayLayout from './LyricsPlayLayout'
import {useEffect,useRef,useState} from 'react'
import GameModes from './GameModes'
import useTitleSuggestions from '../lib/useTitleSuggestions'
import BuzzerStage from './BuzzerStage'
import TitleInput from './TitleInput'
import NextRoundCountdown from './NextRoundCountdown'
import PartyResults from './PartyResults'
import {clearPartySession,findPartySession,readPartySession,savePartySession} from '../lib/partySession'

const BASE=import.meta.env.VITE_API_URL||`${location.protocol}//${location.hostname}:4000`
const games={characters:'Character Files',pictures:'Picture Clues',song:'Guess the Song',dialogue:'Guess the Movie',clues:'Five Clues',lyrics:'Missing Lyrics'}
const labels={host:'Host',buzzer:'Buzzer',solo:'Solo'}
export default function PartyGame({mode='buzzer',game:gameProp,backdrop}) {
  const params=new URLSearchParams(location.hash.split('?')[1]||'')
  const initialGame=gameProp||params.get('game')||'pictures'
  const [session,setSession]=useState(()=>findPartySession(mode,initialGame,params.get('room')))
  const [room,setRoom]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const invited=mode==='buzzer'&&!!params.get('room')
  const [tab,setTab]=useState(invited?'join':'create'),[code,setCode]=useState(params.get('room')||''),[name,setName]=useState('')
  const [teamNames,setTeamNames]=useState(['Team A','Team B']),[seconds,setSeconds]=useState('20'),[difficulty,setDifficulty]=useState('easy')
  const [guess,setGuess]=useState(''),[remaining,setRemaining]=useState(0),[copied,setCopied]=useState(''),[nextGame,setNextGame]=useState(initialGame)
  const lock=useRef(false),generation=useRef(0),offset=useRef(0),setupDialog=useRef(null)
  const game=room?.game||initialGame
  const phase=room?.phase
  const lyricVote=room?.lyricVote
  const votingAttempt=lyricVote&&room.winner?.id!==room.me?lyricVote.attempt:null
  const voteDialog=useRef(null)
  useEffect(()=>{
    const dialog=voteDialog.current
    if(votingAttempt!==null&&dialog&&!dialog.open)dialog.showModal()
  },[votingAttempt])
  const preflight=!room||phase==='lobby'
  useEffect(()=>{const d=setupDialog.current;if(!d)return;if(preflight&&!d.open)d.showModal();else if(!preflight&&d.open)d.close()},[preflight])
  function receive(data){offset.current=data.serverNow-Date.now();setRoom(data)}
  async function request(path,body,credentials=session) {
    const response=await fetch(`${BASE}/party-game/${path}`,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(credentials?{Authorization:`Bearer ${credentials.token}`}:{})},...(body?{body:JSON.stringify(body)}:{})})
    const data=await response.json()
    if(!response.ok)throw Object.assign(new Error(data.error||'Connection failed.'),{status:response.status})
    return data
  }
  useEffect(()=>{
    if(!session)return
    let alive=true,inflight=false
    async function poll(){
      if(inflight||lock.current)return
      inflight=true;const version=generation.current
      try{const data=await request(`rooms/${session.code}`,null,session);if(alive&&version===generation.current)receive(data)}
      catch(e){
        if(alive&&version===generation.current){
          setError(e.message)
          if(e.status===403||e.status===404){
            clearPartySession(mode,session)
            generation.current++;setSession(null);setRoom(null)
          }
        }
      }
      finally{inflight=false}
    }
    poll();const timer=setInterval(poll,mode==='buzzer'?400:1500)
    const refresh=room?.nextRoundAt
      ? setTimeout(poll,Math.max(0,room.nextRoundAt-offset.current-Date.now()))
      : null
    return()=>{alive=false;clearInterval(timer);clearTimeout(refresh)}
  },[session,mode,room?.nextRoundAt])
  const countdownDeadline=room?.deadline
  useEffect(()=>{
    if(!countdownDeadline){setRemaining(0);return}
    const tick=()=>setRemaining(Math.max(0,Math.ceil((countdownDeadline-Date.now()-offset.current)/1000)))
    tick();const timer=setInterval(tick,100);return()=>clearInterval(timer)
  },[countdownDeadline])
  useEffect(()=>{setGuess('')},[room?.round,room?.active,room?.phase])
  useEffect(()=>setNextGame(game),[game])
  async function run(fn){
    if(lock.current)return
    lock.current=true;generation.current++;setBusy(true);setError('')
    try{await fn()}catch(e){setError(e.message)}finally{lock.current=false;setBusy(false)}
  }
  function enter(join=false){run(async()=>{
    const roomCode=code.trim().toUpperCase()
    const saved=join?readPartySession(mode):null
    if(saved?.code===roomCode){
      setSession(saved)
      return
    }
    const data=await request(join?`rooms/${roomCode}/join`:'rooms',join?{name}:{mode,game:initialGame,teams:teamNames,seconds:Number(seconds),difficulty,name:mode==='buzzer'?name:mode==='host'?'Host':'You'},null)
    const nextSession={code:data.code,token:data.token,game:data.game,entryGame:initialGame}
    savePartySession(mode,nextSession)
    setSession(nextSession);receive(data)
  })}
  function act(action,extra={}){run(async()=>{
    const data=await request(`rooms/${room.code}/action`,{action,version:room.version,...extra})
    receive(data)
    if(action==='game'&&readPartySession(mode)?.token===session.token){
      const nextSession={...session,game:data.game}
      savePartySession(mode,nextSession)
      setSession(nextSession)
    }
  })}
  function leave(){clearPartySession(mode,session);generation.current++;setSession(null);setRoom(null);setError('');setCopied('')}
  const joinLink=room?`${location.origin}${location.pathname}#buzzer-game?game=${game}&room=${room.code}`:''
  async function copyLink(){try{await navigator.clipboard.writeText(joinLink);setCopied('Copied')}catch{setCopied('Copy the link from the field below.')}}
  const canAnswer=mode==='solo'||room?.winner?.id===room?.me
  const buzzerLocked=mode==='buzzer'&&phase==='answering'&&!canAnswer
  const attemptUsed=mode==='buzzer'&&room?.blocked.includes(room.team)
  const buzzerClass=attemptUsed?'team-buzzer team-buzzer-used':buzzerLocked?'team-buzzer team-buzzer-locked':'team-buzzer'
  const suggestionsSlot=useRef(null)
  const {titles:suggestions,selectTitle}=useTitleSuggestions(guess,game,game!=='lyrics'&&phase==='answering'&&canAnswer&&mode!=='host',`${room?.round}:${room?.active}`)
  const settled=phase==='settled'
  const pictureMatch=mode==='buzzer'&&game==='pictures'&&!preflight&&phase!=='exhausted'
  const status=phase==='open'?'Buzzers open — first to buzz answers.':phase==='answering'&&mode==='buzzer'?`${room.winner.name} buzzed in` :settled?'Answer revealed':mode==='host'?'Listen to your teams, then award the answer.':'Your turn'
  return <>{preflight&&backdrop}<main className={`cinema-home party-page ${pictureMatch?"picture-match":""} ${preflight?'party-preflight':''} ${game==='lyrics'?'lyrics-page':''}`}><div className="dialogue-shell">
    <dialog ref={setupDialog} className="buzzer-setup-dialog party-setup-dialog" aria-label={`${labels[mode]} setup`} onCancel={()=>{location.hash='#'}}>
      <div className="buzzer-dialog-heading"><h2>{games[game]} · {labels[mode]}</h2><a className="popup-close" href="#" aria-label="Close setup">×</a></div>
    {!session&&<section className="party-setup clue-case" aria-label={`${labels[mode]} setup`}>
      <h2>{invited?'Join a room':mode==='host'?'Set up your teams':mode==='buzzer'?'Play with buzzers':'Start a solo game'}</h2>
      {mode==='buzzer'&&!invited&&<div className="buzzer-setup-tabs"><button aria-pressed={tab==='create'} onClick={()=>setTab('create')}>Create room</button><button aria-pressed={tab==='join'} onClick={()=>setTab('join')}>Join room</button></div>}
      <form onSubmit={e=>{e.preventDefault();enter(mode==='buzzer'&&tab==='join')}}>
        {mode==='buzzer'&&<><label>Your name<input required maxLength={30} autoComplete="nickname" value={name} onChange={e=>setName(e.target.value)}/></label>{tab==='join'&&<label>Room code<input required maxLength={6} pattern="[a-fA-F0-9]{6}" value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/></label>}</>}
        {!(mode==='buzzer'&&tab==='join')&&<>
          {mode==='host'&&<><label>Number of teams<select value={teamNames.length} onChange={e=>setTeamNames(names=>Array.from({length:Number(e.target.value)},(_,i)=>names[i]||`Team ${String.fromCharCode(65+i)}`))}>{[2,3,4,5,6,7,8].map(n=><option key={n}>{n}</option>)}</select></label><div className="party-team-fields">{teamNames.map((team,i)=><label key={i}>Team {i+1}<input required maxLength={30} value={team} onChange={e=>setTeamNames(names=>names.map((n,j)=>j===i?e.target.value:n))}/></label>)}</div></>}
          {game==='lyrics'&&<label>Difficulty<select value={difficulty} onChange={e=>setDifficulty(e.target.value)}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>}
          {mode==='buzzer'&&<label>Answer timer (seconds)<input required type="number" min={5} max={120} value={seconds} onChange={e=>setSeconds(e.target.value)}/></label>}
        </>}
        {game==='characters'&&<p>Character name and actor photo are shown. Reveal the actor’s name if you need a hint: the round then awards 60 points instead of 100.</p>}<p>{mode==='buzzer'?(game==='lyrics'?'Buzz in and say the missing word aloud. The other players vote on your answer.':'Each player competes individually. The room creator plays too. Answers and points are checked automatically.'):mode==='host'?'Teams answer aloud. Award points to the first correct team, or reveal for no points.':game==='lyrics'?'Complete six missing words from the pallavi. Each correct answer earns 10 points.':''}</p>
        <button disabled={busy}>{busy?'Loading…':mode==='buzzer'?(tab==='join'?'Join room':'Create room & join'):'Start game'}</button>
      </form>
    </section>}
    {session&&!room&&<p>Connecting… <button onClick={()=>{location.hash='#'}}>All games</button></p>}
      {room&&phase==='lobby'&&<section className="party-setup clue-case">
        {mode==='buzzer'?<><h2>Room {room.code}</h2><p>Share this code or link. Everyone joins as a player, including you.</p><div className="party-invite-actions"><button onClick={copyLink}>Copy invite link</button><a href={`https://wa.me/?text=${encodeURIComponent(joinLink)}`} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a></div><input aria-label="Room invite link" readOnly value={joinLink}/><p role="status">{copied}</p><ul className="lobby-players" aria-label="Players">
          {room.players.map(player=><li key={player.id}>
            <span>{player.name}{player.id===room.me?' (you)':''}</span>
            {room.creator&&player.id!==room.me&&<button type="button" disabled={busy}
              aria-label={`Remove ${player.name} from room`}
              onClick={()=>act('remove-player',{playerId:player.id})}>×</button>}
          </li>)}
        </ul>{room.creator?<button disabled={busy||room.players.length<2} onClick={()=>act('start')}>Start game · {room.players.length} players</button>:<p>Waiting for the room creator to start.</p>}</>:<><h2>Ready to play</h2><button disabled={busy} onClick={()=>act('start')}>Start game</button></>}
      </section>}
    {error&&preflight&&<p role="alert">{error}</p>}
    </dialog>
    {room&&!preflight&&<>
      {phase==='exhausted'?<>{mode!=='solo'&&<PartyResults key={game} teams={room.teams} playerTeam={mode==='buzzer'?room.team:undefined}/>}<StockFinished game={game}/>{room.creator&&mode!=='solo'&&<form className="party-switch" onSubmit={e=>{e.preventDefault();act('game',{game:nextGame})}}><label>Switch game · keep scores<select value={nextGame} onChange={e=>setNextGame(e.target.value)}>{Object.entries(games).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label><button disabled={busy||nextGame===game}>Switch game</button></form>}</>:phase!=='lobby'&&<>
        {pictureMatch&&<header className="match-header">
          <a href="#" aria-label="All games"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 12H4m7-7-7 7 7 7"/></svg></a>
          <div><small>PADAM · BUZZER</small><h1>Picture Clues</h1></div>
          <strong>Round {room.round}</strong>
        </header>}
        <div className="party-round">
        <LyricsPlayLayout fitViewport={game==='characters'} enabled={game==='lyrics'||game==='characters'} readingLabel={game==='characters'?'Character clue':undefined} answerLabel={game==='characters'?'Movie answer and round controls':undefined} activeKey={`${room.round}:${room.active}`}>
        <BuzzerStage game={game} room={room} busy={busy} act={act} automaticWords={mode==='buzzer'}/>
        <section className="party-answer-panel clue-case">
          <h2 role="status" data-phase={phase}>{pictureMatch&&phase==='open'?(attemptUsed?'Waiting for other players':'Buzzers open'):game==='lyrics'?`Word ${(room.active??0)+1} of ${room.wordCount??room.content.flat().filter(word=>word.id!==undefined).length}`:phase==='answering'&&mode==='buzzer'?'Answer window':status}</h2>
          {mode==='buzzer'&&phase==='answering'&&<p className="party-buzzed-player" role="status"><strong>{room.winner.name}</strong> buzzed in</p>}
          {game==='lyrics'&&mode==='buzzer'&&phase!=='answering'&&<p>{status}</p>}
          {phase==='answering'&&mode==='buzzer'&&canAnswer&&<p role="timer">{remaining} seconds remaining</p>}
          {game==='lyrics'&&phase==='answering'&&mode==='buzzer'&&canAnswer&&<p role="status">Say the missing word aloud. The other players will vote.</p>}
          {room.notice&&<p aria-live="polite">{pictureMatch&&phase==="open"&&!attemptUsed&&room.notice==="Incorrect answer."?"You can still buzz in.":room.notice}</p>}
          {mode==='buzzer'&&(phase==='open'||buzzerLocked)&&<div className="party-buzzer-controls">
            {buzzerLocked&&<p className="party-buzzer-countdown" role="timer" id="party-buzzer-countdown">Answer window <strong>{remaining}s</strong></p>}
            <button type="button" className={buzzerClass} disabled={busy||buzzerLocked||attemptUsed} aria-describedby={buzzerLocked?'party-buzzer-countdown':undefined} onClick={()=>act('buzz')}>
              {pictureMatch?<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 1 3 14h7l-1 9 12-14h-8z"/></svg>:<span className="team-buzzer-light" aria-hidden="true"/>}
              <span>{attemptUsed?'Attempt used':buzzerLocked?'Buzzer unavailable':'Buzz in'}</span>
            </button>
            {phase==='open'&&<button type="button" className="party-skip-vote" disabled={busy||room.skipVotes.includes(room.me)} onClick={()=>act('skip')}>{room.skipVotes.includes(room.me)?'Skip vote recorded':'Vote to skip round'} <span>{room.skipVotes.length}/{Math.floor(room.players.length/2)+1}</span></button>}
          </div>}
          {!pictureMatch&&attemptUsed&&!settled&&<p>Your attempt is used. Other players can still buzz.</p>}
          {game!=='lyrics'&&phase==='answering'&&canAnswer&&mode!=='host'&&<form className="party-guess" onSubmit={e=>{e.preventDefault();act('guess',{guess})}}><div className="party-title-entry"><label htmlFor="party-title">{game==='song'?'Song name':'Movie name'}</label><div className="answer-suggestions" ref={suggestionsSlot}/><TitleInput slotRef={suggestionsSlot} id="party-title" titles={suggestions} onAccept={title=>{selectTitle(title);setGuess(title)}} autoFocus required autoComplete="off" maxLength={255} value={guess} onChange={e=>setGuess(e.target.value)}/></div><button disabled={busy||!guess.trim()}>Submit answer</button></form>}
          {mode==='host'&&!settled&&<><div className="lyrics-controls">{room.teams.map((team,i)=><button key={i} disabled={busy} onClick={()=>act('mark',{team:i})}>{team.name} · +{game==='lyrics'?10:game==='clues'?120-room.clue*20:game==='characters'?room.availablePoints:100}</button>)}<button disabled={busy} onClick={()=>act('reveal')}>Nobody · Reveal</button></div><details><summary>Check answer</summary><p>{room.answer}</p></details></>}
          {game==='clues'&&!settled&&room.clue<5&&<button disabled={busy||mode==='buzzer'&&phase!=='open'} onClick={()=>act('clue')}>Next clue ({room.clue}/5)</button>}
          {mode==='solo'&&!settled&&<button disabled={busy} onClick={()=>act('reveal')}>Reveal · 0 points</button>}
          {settled&&<><p className="party-revealed-answer">{room.answer}</p>{room.complete?<NextRoundCountdown key={room.nextRoundAt} deadline={room.nextRoundAt-offset.current}/>:<button disabled={busy} onClick={()=>act('continue')}>Next word →</button>}
            {room.creator&&room.complete&&mode!=='solo'&&<form className="party-switch" onSubmit={e=>{e.preventDefault();act('game',{game:nextGame})}}><label>Switch game · keep scores<select value={nextGame} onChange={e=>setNextGame(e.target.value)}>{Object.entries(games).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label><button disabled={busy||nextGame===game}>Switch game</button></form>}
          </>}
        </section>
        </LyricsPlayLayout>
        </div>
      </>}
    </>}
    {votingAttempt!==null&&<dialog ref={voteDialog} className="buzzer-setup-dialog lyric-vote-dialog" aria-labelledby="lyric-vote-title">
      <h2 id="lyric-vote-title">Did {room.winner.name} answer correctly?</h2>
      <p>Listen to their spoken answer, then vote.</p>
      <p className="lyric-vote-timer" role="timer">{remaining}s remaining</p>
      <div className="lyric-vote-actions">
        <button type="button" disabled={busy||lyricVote.voted||remaining===0} onClick={()=>act('vote-lyric',{attempt:votingAttempt,correct:true})}>Correct</button>
        <button type="button" disabled={busy||lyricVote.voted||remaining===0} onClick={()=>act('vote-lyric',{attempt:votingAttempt,correct:false})}>Incorrect</button>
      </div>
      <p role="status">{lyricVote.voted?'Vote recorded. ':''}{lyricVote.correct} correct · {lyricVote.incorrect} incorrect · {lyricVote.needed} needed</p>
      {error&&<p role="alert">{error}</p>}
    </dialog>}
    {error&&!preflight&&votingAttempt===null&&<p role="alert" className="dialogue-feedback">{error}</p>}
    {room&&!preflight&&<div className="game-page-menu">
      {(phase!=='exhausted'||mode==='solo')&&<div className="party-scores" aria-label="Scores">
        {scoreboardOrder(room.teams, mode==='buzzer'?room.team:undefined).map(id=>{
          const team=room.teams[id]
          const self=mode==='buzzer'&&room.team===id
          return <div key={id} data-self={self} className={room.winner?.team===id?'winning':''}>
            <span>{team.name}{self?' (you)':''}</span>
            <strong>{team.score} pts</strong>
          </div>
        })}
      </div>}
      {!pictureMatch&&<><header className="dialogue-nav"><a href="#">← All games</a><span>PADAM / {labels[mode].toUpperCase()}</span></header>
      <div className="dialogue-heading"><p className="cinema-eyebrow">THE FILM PLAYHOUSE</p><h1>{games[game]}</h1><p>{mode==='host'?'One screen. Your teams. You keep score.':mode==='buzzer'?'Everyone plays. First to buzz gets the answer.':'Play at your own pace.'}</p></div>
      </>}
      <GameModes game={game} context={!pictureMatch&&<span>{labels[mode]} · Round {room.round}{game==='characters'?' · '+room.availablePoints+' points':''}{game==='lyrics'?` · ${room.difficulty} · ${room.wordCount??room.content?.flat().filter(word=>word.id!==undefined).length??6} hidden words`:''}</span>} actions={<button type="button" className="game-menu-action game-leave-action" disabled={busy} onClick={leave}>Leave game</button>}/>
    </div>}
  </div></main></>
}
