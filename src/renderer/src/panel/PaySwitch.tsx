/** Paid or not, wherever a registration shows: a green switch with the state written beside it. */
export function PaySwitch({ paid, onChange, label = 'Pago' }: { paid: boolean; onChange: (paid: boolean) => void; label?: string }) {
  return (
    <label className={`roster__pay${paid ? ' roster__pay--paid' : ''}`}>
      <span aria-hidden="true">{paid ? 'Pago' : 'Não pago'}</span>
      <input type="checkbox" role="switch" className="switch" aria-label={label} checked={paid} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}
