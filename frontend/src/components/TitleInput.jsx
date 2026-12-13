import {forwardRef, useState} from 'react'
import './TitleInput.css'

export default forwardRef(function TitleInput({titles, onAccept, value, ...props}, ref) {
  const [choice, setChoice] = useState(null)
  const [composing, setComposing] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const matches = titles.filter(title => title.toLowerCase() !== value.trim().toLowerCase())
  const index = matches.length && choice?.query === value ? choice.index % matches.length : 0
  const title = !titles.includes(value) && !props.disabled && !composing && !scrolled && value && matches[index]
  const prefix = title && title.toLowerCase().startsWith(value.toLowerCase())
  const cycle = step => setChoice({query:value, index:(index + step + matches.length) % matches.length})

  function handleKey(event) {
    if (!title || event.nativeEvent.isComposing) return
    if (event.key === 'ArrowRight' && event.target.selectionStart === value.length) {
      event.preventDefault()
      onAccept(title)
    } else if (['ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault()
      cycle(event.key === 'ArrowDown' ? 1 : -1)
    }
  }

  return <span className="title-field">
    <input {...props} ref={ref} value={value} aria-autocomplete="inline"
      onCompositionStart={()=>setComposing(true)} onCompositionEnd={()=>setComposing(false)}
      onScroll={event=>setScrolled(event.currentTarget.scrollLeft > 0)}
      onKeyDown={handleKey}/>
    {title && <span className="title-preview" onMouseDown={event=>event.preventDefault()}>
      <span aria-hidden="true">{value}</span>
      <button type="button" className="title-accept" aria-label={'Use '+title}
        onClick={()=>onAccept(title)}>
        <span>{prefix ? title.slice(value.length) : ' → '+title}</span> ✓
      </button>
      {matches.length>1 && <button type="button" className="title-cycle"
        aria-label={`Next suggestion, ${index+1} of ${matches.length}`}
        onClick={()=>cycle(1)}>›</button>}
    </span>}
  </span>
})
