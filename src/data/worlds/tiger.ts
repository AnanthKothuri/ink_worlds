import type { WorldConfig } from '../../core/types'

export const tiger: WorldConfig = {
  id: 'tiger',
  title: 'Tiger',
  caption: 'Something watches from the leaves',
  artwork: {
    src: '/artwork/tiger.png',
    height: 11,
    groundLine: 0.96,
    position: [0, 0, 0],
    facing: 0,
    depth: 2.5,
    motion: 'breathe',
  },
  environment: { preset: 'jungle', seed: 3 },
  player: { spawn: [0, 0, 20], modes: ['walk'] },
  camera: { arc: 100, distance: 6, height: 2.2 },
  bounds: { radius: 32, minDistance: 6 },
}
