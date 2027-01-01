import './speak.css'

/** Puhu-harjoitus. unit rajaa sen yhteen teemaan. */
export function Speak({ unit, onExit }: { unit?: number; onExit: () => void }) {
  return (
    <div class="session">
      <button type="button" onClick={onExit}>
        Puhu {unit}
      </button>
    </div>
  )
}
