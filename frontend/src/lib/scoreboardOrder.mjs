export function scoreboardOrder(teams, playerTeam) {
  // Keep the original team IDs for scoring and buzzer highlights.
  return teams.map((_, id) => id).sort((a, b) =>
    Number(b === playerTeam) - Number(a === playerTeam) ||
    teams[b].score - teams[a].score ||
    a - b
  )
}
