import type { WorldConfig } from '../../core/types'
import { pirateShip } from './pirate-ship'
import { blackDragon } from './black-dragon'
import { tiger } from './tiger'

/** Every world in the picker, in order. Add a drawing by adding its config here. */
export const worlds: WorldConfig[] = [pirateShip, blackDragon, tiger]
