import './sentences.css'

/** Lauseet-harjoitus. unit rajaa sen yhteen teemaan. */
export function Sentences({ unit, onExit }: { unit?: number; onExit: () => void }) {
  return (
    <div class="session">
      <button type="button" onClick={onExit}>
        Lauseet {unit}
      </button>
    </div>
  )
}
