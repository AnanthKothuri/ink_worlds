/** Render layers. The drawing lives on its own layer so the ink pass can leave it untouched. */
export const LAYER_SCENE = 0
export const LAYER_ARTWORK = 1
/** Water gets its own layer so the ink pass can hatch it horizontally, like drawn sea. */
export const LAYER_WATER = 2
