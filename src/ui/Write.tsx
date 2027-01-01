import './write.css'

/** Piirrä-harjoitus. unit rajaa sen yhteen teemaan. */
export function Write({ unit, onExit }: { unit?: number; onExit: () => void }) {
  return (
    <div class="session">
      <button type="button" onClick={onExit}>
        Piirrä {unit}
      </button>
    </div>
  )
}
