import {useEffect, useRef, useState} from 'react'

const duration = 10_000

export default function NextRoundCountdown({onAdvance, deadline}) {
  const advance = useRef(onAdvance)
  useEffect(() => { advance.current = onAdvance }, [onAdvance])
  const [end] = useState(() => deadline ?? Date.now() + duration)
  const [remaining, setRemaining] = useState(() => Math.max(0, end - Date.now()))

  useEffect(() => {
    const interval = setInterval(() => setRemaining(Math.max(0, end - Date.now())), 100)
    const timer = setTimeout(() => {
      clearInterval(interval)
      setRemaining(0)
      advance.current?.()
    }, Math.max(0, end - Date.now()))
    return () => { clearInterval(interval); clearTimeout(timer) }
  }, [end])

  return <div className="next-round-countdown">
    <span role="timer">{remaining > 0 ? `Next round in ${Math.ceil(remaining / 1000)}s` : 'Loading next round…'}</span>
    <progress aria-label="Time until next round" value={Math.max(0, duration - remaining)} max={duration}/>
  </div>
}
