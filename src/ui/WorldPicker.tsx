import type { WorldConfig } from '../core/types'

export function WorldPicker({ worlds, current, onPick }: { worlds: WorldConfig[]; current?: string; onPick: (id: string) => void }) {
  return (
    <nav className="picker">
      <div className="picker-title">Ink Worlds</div>
      {worlds.map((w) => (
        <button key={w.id} className={w.id === current ? 'active' : ''} onClick={() => onPick(w.id)}>
          <img src={w.artwork.src} alt="" />
          <span>
            <strong>{w.title}</strong>
            {w.caption && <em>{w.caption}</em>}
          </span>
        </button>
      ))}
    </nav>
  )
}
