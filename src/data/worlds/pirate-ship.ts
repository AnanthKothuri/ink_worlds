import type { WorldConfig } from '../../core/types'

export const pirateShip: WorldConfig = {
  id: 'pirate-ship',
  title: 'The Voyage',
  caption: 'A ship at anchor in a quiet bay',
  artwork: {
    src: '/artwork/pirate-ship.png',
    height: 16,
    groundLine: 0.86,
    position: [0, 0, 0],
    facing: 0,
    motion: 'bob',
  },
  environment: {
    preset: 'coastal',
    seed: 7,
  },
  player: { spawn: [0, 0, 30], modes: ['walk', 'swim'] },
  camera: { arc: 120, distance: 7, height: 2.6 },
  bounds: { radius: 46, minDistance: 6 },
}
