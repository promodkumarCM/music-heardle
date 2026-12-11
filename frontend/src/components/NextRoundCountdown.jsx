export default function NextRoundCountdown({seconds}) {
  return <div className="next-round-countdown">
    <span role="timer">{seconds>0?`Next round in ${seconds}s`:'Loading next round…'}</span>
    <progress aria-label="Time until next round" value={5-Math.min(5,seconds)} max={5}/>
  </div>
}
