export default function MovieSuggestions({titles,onSelect}) {
  if(!titles.length)return null
  return <ul className="movie-suggestions" aria-label="Movie suggestions">
    {titles.map(title=><li key={title}><button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>onSelect(title)}>{title}</button></li>)}
  </ul>
}
