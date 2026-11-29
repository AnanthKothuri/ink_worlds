import type { WorldConfig } from '../../core/types'

export const blackDragon: WorldConfig = {
  id: 'black-dragon',
  title: 'The Black Dragon',
  caption: 'A dragon on its crag, high in the peaks',
  artwork: {
    src: '/artwork/black-dragon.png',
    height: 18,
    groundLine: 0.93,
    position: [0, 1.6, 0],
    facing: 0,
    depth: 4,
    motion: 'breathe',
  },
  environment: { preset: 'mountain', seed: 21 },
  player: { spawn: [0, 0, 28], modes: ['walk'] },
  camera: { arc: 110, distance: 9, height: 3.4, lookHeight: 3.6 },
  bounds: { radius: 44, minDistance: 9 },
}
