import './match.css'

/** Pikapari-peli. unit rajaa sanat yhteen teemaan. */
export function Match({ unit, onExit }: { unit?: number; onExit: () => void }) {
  return (
    <div class="session match">
      <button type="button" onClick={onExit}>
        Pikapari {unit}
      </button>
    </div>
  )
}
