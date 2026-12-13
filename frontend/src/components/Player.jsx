import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

let apiReadyPromise = null
function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT)
  if (apiReadyPromise) return apiReadyPromise
  apiReadyPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady
    const tag = document.createElement('script')
    const ready = () => {
      cleanup()
      resolve(window.YT)
      prev?.()
    }
    const fail = () => {
      cleanup()
      tag.remove()
      reject(new Error('Could not connect to YouTube. Reload the page to try again.'))
    }
    const timer = setTimeout(fail, WATCHDOG_MS)
    function cleanup() {
      clearTimeout(timer)
      if(window.onYouTubeIframeAPIReady === ready)window.onYouTubeIframeAPIReady = prev
      tag.onerror = null
    }
    window.onYouTubeIframeAPIReady = ready
    tag.src = 'https://www.youtube.com/iframe_api'
    tag.onerror = fail
    document.head.appendChild(tag)
  }).catch(error => {
    apiReadyPromise = null
    throw error
  })
  return apiReadyPromise
}

const MAX_ATTEMPTS = 2
const WATCHDOG_MS = 10000
const videoErrors = {
  2: 'This song has an invalid video link.',
  100: 'This video is unavailable or private.',
  101: 'The owner does not allow this video to play here.',
  150: 'The owner does not allow this video to play here.',
  153: 'YouTube could not verify this player. Reload the page and try again.',
}

// Keep the same iframe mounted for browsers that require a direct tap.
const Player = forwardRef(function Player({ onReady, onPrepared, onUnplayable, onPlaybackStatus }, ref) {
  const dialogRef = useRef(null)
  const startRef = useRef(0)
  const containerRef = useRef(null)
  const playerRef = useRef(null)
  const iframeReadyRef = useRef(false)
  const stopTimerRef = useRef(null)
  const watchdogTimerRef = useRef(null)
  const pendingDurationRef = useRef(null)
  const pendingVideoIdRef = useRef(null)
  const lastRequestRef = useRef({ videoId: null, at: 0 })
  const attemptRef = useRef({ videoId: null, count: 0 })
  const armWatchdogRef = useRef(null)
  const preparedVideoRef = useRef(null)
  const preparationTimerRef = useRef(null)
  const preparationAttemptsRef = useRef(0)
  const preparedCallbackRef = useRef(onPrepared)
  preparedCallbackRef.current = onPrepared
  const playbackStatusRef = useRef(onPlaybackStatus)
  playbackStatusRef.current = onPlaybackStatus
  const onReadyRef = useRef(onReady)
  const onUnplayableRef = useRef(onUnplayable)
  onReadyRef.current = onReady
  onUnplayableRef.current = onUnplayable

  function preparationFallback(videoId) {
    if (preparedVideoRef.current !== videoId || pendingVideoIdRef.current) return
    // A failed background cue must not prevent a user-initiated playback attempt.
    preparedCallbackRef.current?.(videoId)
    playbackStatusRef.current?.('Preparation is taking longer. Press Tune to try playing, or skip this song.')
  }
  function cue(videoId) {
    clearTimeout(preparationTimerRef.current)
    preparationAttemptsRef.current++
    preparationTimerRef.current=setTimeout(()=>{
      if(preparedVideoRef.current!==videoId||pendingVideoIdRef.current)return
      if(preparationAttemptsRef.current<MAX_ATTEMPTS)cue(videoId)
      else preparationFallback(videoId)
    },WATCHDOG_MS)
    playerRef.current?.cueVideoById?.({videoId,startSeconds:startRef.current})
  }

  function prepare(videoId, startSeconds = 0) {
    if (!videoId || (preparedVideoRef.current === videoId && startRef.current === startSeconds)) return
    if (pendingVideoIdRef.current) stop()
    startRef.current = startSeconds
    preparedVideoRef.current = videoId
    preparationAttemptsRef.current = 0
    clearTimeout(preparationTimerRef.current)
    preparedCallbackRef.current?.(null)
    playbackStatusRef.current?.('Preparing song…')
    // Cue without autoplay; the CUED event confirms that this song is ready.
    if (iframeReadyRef.current) cue(videoId)
  }

  useEffect(() => {
    let cancelled = false
    let iframeTimer
    // YT.Player replaces its target element with an iframe. Give it a plain
    // node we create ourselves, not the div React renders/owns via ref —
    // otherwise React's unmount later tries to remove a node YT already
    // swapped out from under it and crashes with a removeChild error.
    const target = document.createElement('div')
    containerRef.current.appendChild(target)

    // Re-arms itself on every retry, so a video that keeps silently failing
    // (no onError, never reaches PLAYING) gets caught on attempt 2 as well,
    // not just attempt 1. Stops once MAX_ATTEMPTS is hit, or once the video
    // starts playing (onStateChange clears watchdogTimerRef then). Shared by
    // both the "never got any event at all" path and the onError path.
    function armWatchdog(videoId, startSeconds) {
      clearTimeout(watchdogTimerRef.current)
      watchdogTimerRef.current = setTimeout(() => {
        if (pendingVideoIdRef.current !== videoId || attemptRef.current.videoId !== videoId) return
        if (attemptRef.current.count >= MAX_ATTEMPTS) {
          pendingDurationRef.current = null
          pendingVideoIdRef.current = null
          playerRef.current?.pauseVideo?.()
          playbackStatusRef.current?.('The clip timed out. Press Tune to retry or skip this song.')
          onUnplayableRef.current?.(videoId)
          return
        }
        attemptRef.current.count += 1
        playbackStatusRef.current?.('Still waiting for YouTube. Retrying clip…')
        playerRef.current?.loadVideoById?.({ videoId, startSeconds })
        armWatchdog(videoId, startSeconds)
      }, WATCHDOG_MS)
    }
    armWatchdogRef.current = armWatchdog

    loadYouTubeApi().then((YT) => {
      if (cancelled) return
      iframeTimer = setTimeout(() => {
        playbackStatusRef.current?.('The YouTube player did not respond. Reload the page to try again.')
      }, WATCHDOG_MS)
      playerRef.current = new YT.Player(target, {
        height: '200',
        width: '100%',
        playerVars: { playsinline: 1, controls: 0, disablekb: 1, fs: 0, origin: window.location.origin },
        events: {
          // player methods (loadVideoById etc) don't exist until this fires
          onReady: (event) => {
            clearTimeout(iframeTimer)
            playerRef.current = event.target
            iframeReadyRef.current = true
            if (preparedVideoRef.current) cue(preparedVideoRef.current)
            onReadyRef.current?.()
          },
          onAutoplayBlocked: () => {
            const videoId = pendingVideoIdRef.current
            const duration = pendingDurationRef.current
            const dialog = dialogRef.current
            if (!videoId || !duration || !dialog || dialog.open) return
            clearTimeout(watchdogTimerRef.current)
            dialog.querySelector('details').open = false
            dialog.showModal()
            const startSeconds = startRef.current
            playerRef.current.cueVideoById({ videoId, startSeconds, endSeconds: startSeconds + duration })
            playbackStatusRef.current?.('Tap Play in the YouTube player.')
          },
          onStateChange: (e) => {
            const currentId = playerRef.current?.getVideoData?.()?.video_id
            if (e.data === window.YT.PlayerState.CUED && currentId === preparedVideoRef.current && !pendingVideoIdRef.current) {
              clearTimeout(preparationTimerRef.current)
              preparedCallbackRef.current?.(currentId)
              playbackStatusRef.current?.('Song ready. Press Tune to play the clip.')
            }
            // Only start the "stop after N seconds" clock once playback has
            // actually begun — starting it at loadVideoById() time meant a
            // short snippet (e.g. Impossible's 1s) could get paused by our
            // own timer while the video was still buffering, before the
            // listener heard anything.
            //
            // A PLAYING event doesn't say which video it's for, and a
            // trailing event from the PREVIOUS song can arrive right as the
            // next one starts loading — which would wrongly arm (and almost
            // immediately fire) the stop timer for the new song. Guard by
            // checking the player's actual currently-loaded video id.
            if (e.data !== window.YT.PlayerState.PLAYING || pendingDurationRef.current == null) return
            if (currentId !== pendingVideoIdRef.current) return

            dialogRef.current?.close()
            playbackStatusRef.current?.('Playing…')
            clearTimeout(watchdogTimerRef.current)
            const duration = pendingDurationRef.current
            pendingDurationRef.current = null
            clearTimeout(stopTimerRef.current)
            stopTimerRef.current = setTimeout(() => {
              pendingVideoIdRef.current = null
              playerRef.current?.pauseVideo?.()
              playbackStatusRef.current?.('Clip finished. Press Tune to replay.')
            }, duration * 1000)
          },
          onError: (event) => {
            dialogRef.current?.close()
            // Known video restrictions cannot be resolved with a retry.
            // Transient playback errors leave the existing watchdog running.
            const videoId = pendingVideoIdRef.current
            const code = Number(event?.data)
            const reason = videoErrors[code]
            const message = reason && `${reason} (YouTube ${code})${code===153?'':' Skip to try another song.'}`
            if (!videoId) {
              clearTimeout(preparationTimerRef.current)
              const preparing=preparedVideoRef.current
              if(!preparing)return
              if(!reason) {
                if(preparationAttemptsRef.current<MAX_ATTEMPTS) {
                  playbackStatusRef.current?.('Retrying song preparation…')
                  preparationTimerRef.current=setTimeout(()=>{
                    if(preparedVideoRef.current===preparing&&!pendingVideoIdRef.current)cue(preparing)
                  },1000)
                } else preparationFallback(preparing)
                return
              }
              preparedCallbackRef.current?.(null)
              playbackStatusRef.current?.(message)
              return
            }
            if (attemptRef.current.videoId !== videoId) return
            if (reason) {
              clearTimeout(watchdogTimerRef.current)
              clearTimeout(stopTimerRef.current)
              pendingDurationRef.current = null
              pendingVideoIdRef.current = null
              preparedCallbackRef.current?.(null)
              playbackStatusRef.current?.(message)
            }
          },
        },
      })
    }).catch(error => {
      clearTimeout(iframeTimer)
      if (!cancelled) playbackStatusRef.current?.(error.message)
    })
    return () => {
      cancelled = true
      iframeReadyRef.current = false
      clearTimeout(iframeTimer)
      clearTimeout(stopTimerRef.current)
      clearTimeout(watchdogTimerRef.current)
      clearTimeout(preparationTimerRef.current)
      playerRef.current?.destroy?.()
    }
  }, [])

  useImperativeHandle(ref, () => ({
    prepare,
    playSnippet(videoId, startSeconds, durationSeconds, volume = 70) {
      const player = playerRef.current
      if (!player || !player.loadVideoById) return
      if (pendingVideoIdRef.current === videoId && pendingDurationRef.current != null) return
      // Calling loadVideoById() again for the same video while the previous
      // call is still loading interrupts it — repeated fast clicks (e.g. a
      // user re-clicking Play because a 1s "Impossible" clip was easy to
      // miss) can leave the player stuck never reaching PLAYING at all.
      // Ignore an accidental rapid re-click of the exact same clip.
      const now = Date.now()
      const last = lastRequestRef.current
      if (last.videoId === videoId && now - last.at < 500) return
      lastRequestRef.current = { videoId, at: now }
      attemptRef.current = { videoId, count: 1 }

      clearTimeout(stopTimerRef.current)
      clearTimeout(watchdogTimerRef.current)
      clearTimeout(preparationTimerRef.current)
      pendingDurationRef.current = durationSeconds
      pendingVideoIdRef.current = videoId
      playbackStatusRef.current?.('Loading clip…')
      armWatchdogRef.current?.(videoId, startSeconds)
      player.unMute?.()
      player.setVolume(volume)
      if (player.getVideoData?.()?.video_id === videoId &&
          player.getPlayerState?.() === window.YT.PlayerState.CUED && startRef.current === startSeconds) {
        player.playVideo()
      } else {
        startRef.current = startSeconds
        player.loadVideoById({ videoId, startSeconds })
      }
    },
    setVolume(value) {
      playerRef.current?.setVolume?.(value)
    },
    stop,
  }))

  function stop() {
    dialogRef.current?.close()
    pendingDurationRef.current = null
    pendingVideoIdRef.current = null
    clearTimeout(stopTimerRef.current)
    clearTimeout(watchdogTimerRef.current)
    clearTimeout(preparationTimerRef.current)
    playerRef.current?.pauseVideo?.()
  }

  function cancelPlayback() {
    stop()
    playbackStatusRef.current?.('Press Tune to play or skip this song.')
  }

  return <dialog className="clip-dialog" ref={dialogRef} onCancel={cancelPlayback} aria-label="Play song clip">
    <strong>Tap Play inside YouTube</strong>
    <p>Your browser needs a direct tap. The video may show the song title.</p>
    <details>
      <summary>Show player</summary>
      <div ref={containerRef} />
    </details>
    <button type="button" onClick={cancelPlayback}>Cancel</button>
  </dialog>
})

export default Player
