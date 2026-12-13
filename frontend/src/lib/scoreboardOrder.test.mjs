import test from 'node:test'
import assert from 'node:assert/strict'
import {scoreboardOrder} from './scoreboardOrder.mjs'

test('each player sees themselves first, then descending scores with stable ties', () => {
  const teams = [100, 300, 0, 100].map(score => ({score}))
  assert.deepEqual(scoreboardOrder(teams, 2), [2, 1, 0, 3])
  assert.deepEqual(scoreboardOrder(teams, 1), [1, 0, 3, 2])
  assert.deepEqual(scoreboardOrder(teams), [1, 0, 3, 2])
  assert.deepEqual(teams.map(team => team.score), [100, 300, 0, 100])
})

test('the next round can change the leader without moving the current player', () => {
  const teams = [0, 0, 0].map(score => ({score}))
  assert.deepEqual(scoreboardOrder(teams, 1), [1, 0, 2])
  teams[2].score += 100
  assert.deepEqual(scoreboardOrder(teams, 1), [1, 2, 0])
  teams[0].score += 200
  assert.deepEqual(scoreboardOrder(teams, 1), [1, 0, 2])
})
