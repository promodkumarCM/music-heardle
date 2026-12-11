import RoundFeedback from './RoundFeedback'

const celebration = {id: 1, type: 'correct'}

export default function PartyResults({teams, playerTeam}) {
  const standings = teams.map((team, index) => ({...team, index}))
    .sort((a, b) => b.score - a.score)
  const topScore = standings[0].score
  const winners = standings.filter(team => team.score === topScore)
  let place = 1

  return <section className="party-results" aria-labelledby="party-results-title">
    <RoundFeedback feedback={celebration}/>
    <h2 id="party-results-title">Final standings</h2>
    <p className="party-results-winner" role="status">
      {topScore===0?'No points scored':winners.length===1?`${winners[0].name} wins!`:`Joint winners · ${winners.map(team=>team.name).join(', ')}`}
    </p>
    <table aria-label="Final scores">
      <thead><tr><th scope="col">Place</th><th scope="col">Name</th><th scope="col">Points</th></tr></thead>
      <tbody>{standings.map((team, index)=>{
        if(index>0&&team.score!==standings[index-1].score)place=index+1
        return <tr key={team.index} className={place===1&&topScore>0?'party-results-first':undefined}>
          <td>{place}</td>
          <th scope="row">{team.name}{team.index===playerTeam?' (you)':''}</th>
          <td>{team.score}</td>
        </tr>
      })}</tbody>
    </table>
  </section>
}
