import {forwardRef, useId, useLayoutEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import './TitleInput.css'

export default forwardRef(function TitleInput({titles, onAccept, value, slotRef, ...props}, ref) {
  const field = useRef(null)
  const list = useRef(null)
  const id = useId()
  const [focused, setFocused] = useState(false)
  const [composing, setComposing] = useState(false)
  const [active, setActive] = useState(-1)
  const query = value.trim().toLowerCase()
  const matches = titles.filter(title => title.toLowerCase().includes(query) && title.toLowerCase() !== query)
  const open = !!(focused && !props.disabled && !composing && query && matches.length && !titles.includes(value))

  // Preserve the row during lookups and blur so a tap on Submit cannot miss.
  useLayoutEffect(() => {
    const slot = slotRef?.current
    if (!slot) return
    if (!value) slot.style.minHeight = ''
    else if (open) slot.style.minHeight = (list.current.offsetHeight + 7) + 'px'
  }, [slotRef, value, open])

  // Only the radio dial needs a floating panel outside its clipping container.
  useLayoutEffect(() => {
    if (!open) return
    if (slotRef) {
      field.current.scrollIntoView({block:'nearest',inline:'nearest'})
      return
    }
    const viewport = window.visualViewport
    const panel = list.current
    function position() {
      const rect = field.current.getBoundingClientRect()
      const left = viewport?.offsetLeft ?? 0
      const top = viewport?.offsetTop ?? 0
      const width = Math.min(viewport?.width ?? Infinity, document.documentElement.clientWidth)
      const height = viewport?.height ?? window.innerHeight
      const size = Math.min(width - 16, Math.max(rect.width, 420))
      const above = rect.top - top
      const below = height - (rect.bottom - top)
      const useBelow = above < 72 && below > above
      panel.hidden = rect.bottom <= top || rect.top >= top + height
      if (panel.hidden) return
      panel.style.width = size + 'px'
      panel.style.left = Math.max(left + 8, Math.min(rect.left, left + width - size - 8)) + 'px'
      panel.style.top = (useBelow ? rect.bottom + 6 : rect.top - panel.offsetHeight - 6) + 'px'

    }
    position()
    window.addEventListener('scroll', position, true)
    window.addEventListener('resize', position)
    viewport?.addEventListener('resize', position)
    viewport?.addEventListener('scroll', position)
    return () => {
      window.removeEventListener('scroll', position, true)
      window.removeEventListener('resize', position)
      viewport?.removeEventListener('resize', position)
      viewport?.removeEventListener('scroll', position)
    }
  }, [open, titles, slotRef])

  useLayoutEffect(() => {
    setActive(-1)
    if (list.current) list.current.scrollLeft = 0
  }, [value, titles, open])

  function accept(title) {
    setActive(-1)
    onAccept(title)
  }

  function handleKey(event) {
    if (!open || event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      setFocused(false)
    } else if (event.key === 'Enter' && matches[active]) {
      event.preventDefault()
      accept(matches[active])
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = active < 0 ? (step > 0 ? 0 : matches.length - 1) : (active + step + matches.length) % matches.length
      setActive(next)
      list.current.children[next].scrollIntoView({block:'nearest', inline:'nearest'})
    }
  }

  return <span className="title-field" ref={field}>
    <input {...props} ref={ref} value={value} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} role="combobox" aria-autocomplete="list"
      aria-expanded={open} aria-controls={open ? id : undefined}
      aria-activedescendant={open && matches[active] ? id+'-'+active : undefined}
      onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
      onChange={event=>{setFocused(true);props.onChange(event)}}
      onCompositionStart={()=>setComposing(true)} onCompositionEnd={()=>setComposing(false)}
      onKeyDown={handleKey}/>
    {open && createPortal(
      <div className="title-options" id={id} role="listbox" aria-label="Suggested titles"
        ref={list} onMouseDown={event=>event.preventDefault()}>
        {matches.map((title,i)=>{
          const start = title.toLowerCase().indexOf(query)
          return <button key={title} id={id+'-'+i} type="button" role="option"
            tabIndex={-1} aria-selected={active===i} onClick={()=>accept(title)}>
            {title.slice(0,start)}<b>{title.slice(start,start+query.length)}</b>{title.slice(start+query.length)}
          </button>
        })}
      </div>, slotRef?.current ?? document.body)}
  </span>
})
