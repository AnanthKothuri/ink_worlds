export type Vec3 = [number, number, number]

/** How the drawing itself is placed in the world. */
export interface ArtworkConfig {
  /** Transparent PNG made by `npm run art`. */
  src: string
  /** Height of the drawing in world units. The player is about 1.6 tall. */
  height: number
  /** 0–1 from the top of the image: the line that should sit on the ground (or water). */
  groundLine: number
  /** World position of the ground-line centre. */
  position: Vec3
  /** Radians around the vertical axis. 0 faces +z (towards the default spawn side). */
  facing: number
  /** Optional idle motion of the drawing. */
  motion?: 'none' | 'bob' | 'breathe'
  /** Lean back (radians) for drawings seen slightly from above. */
  tilt?: number
  /** How far (world units) the nearest parts of the drawing come forward of its farthest. 0 or unset = flat. */
  depth?: number
  /** 0–1: how much faint, far-away line work is pulled back towards ink (default 0.5). */
  inkBoost?: number
}

export type PresetName = 'coastal' | 'mountain' | 'jungle'

export interface EnvironmentConfig {
  preset: PresetName
  /** Same seed, same world. */
  seed: number
  /** Overrides merged over the preset's defaults. */
  overrides?: DeepPartial<import('../environments/presets').EnvParams>
}

export type MoveMode = 'walk' | 'swim'

export interface PlayerConfig {
  spawn: Vec3
  modes: MoveMode[]
}

export interface CameraConfig {
  /** Total angle (degrees) of the arc in front of the drawing that the player and camera stay inside. */
  arc: number
  /** Follow distance behind the player. */
  distance: number
  /** Height of the camera above the player. */
  height: number
  /** How high ahead of the player the camera aims (default 2.2). Raise it for tall drawings. */
  lookHeight?: number
}

export interface BoundsConfig {
  /** Max distance from the drawing the player can go. */
  radius: number
  /** Min distance from the drawing the player can come. */
  minDistance: number
}

export interface WorldConfig {
  id: string
  title: string
  /** One line shown in the picker. */
  caption?: string
  artwork: ArtworkConfig
  environment: EnvironmentConfig
  player: PlayerConfig
  camera: CameraConfig
  bounds: BoundsConfig
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : DeepPartial<T[K]>) : T[K] }
