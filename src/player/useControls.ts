import { useEffect, useRef } from 'react'

export interface ControlState {
  forward: number
  right: number
  run: boolean
  /** Accumulated camera turn from mouse drag / Q,E since last read. */
  turn: number
}

/** Keyboard (WASD / arrows, Shift, Q/E) and mouse-drag input. */
export function useControls() {
  const keys = useRef(new Set<string>())
  const turn = useRef(0)
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current.add(e.code)
    const up = (e: KeyboardEvent) => keys.current.delete(e.code)
    const blur = () => keys.current.clear()
    let dragging = false
    const pdown = (e: PointerEvent) => { if ((e.target as HTMLElement).tagName === 'CANVAS') dragging = true }
    const pup = () => (dragging = false)
    const pmove = (e: PointerEvent) => { if (dragging) turn.current -= e.movementX * 0.005 }
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', blur)
    addEventListener('pointerdown', pdown)
    addEventListener('pointerup', pup)
    addEventListener('pointermove', pmove)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', blur)
      removeEventListener('pointerdown', pdown)
      removeEventListener('pointerup', pup)
      removeEventListener('pointermove', pmove)
    }
  }, [])

  return (dt: number): ControlState => {
    const k = keys.current
    const has = (...c: string[]) => c.some((x) => k.has(x))
    const forward = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0)
    const right = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0)
    const t = turn.current + ((has('KeyQ') ? 1 : 0) - (has('KeyE') ? 1 : 0)) * 1.6 * dt
    turn.current = 0
    return { forward, right, run: has('ShiftLeft', 'ShiftRight'), turn: t }
  }
}
