/** Whether the player already signed up in the tournament's official app: a blue switch, beside the green one of the payment. */
export function SignupSwitch({ signedUp, onChange }: { signedUp: boolean; onChange: (signedUp: boolean) => void }) {
  return (
    <label className={`roster__pay roster__pay--app${signedUp ? ' roster__pay--signed' : ''}`} title="Já leu o QR code e se inscreveu no app oficial do torneio">
      <span aria-hidden="true">{signedUp ? 'Inscrito' : 'Não inscrito'}</span>
      <input type="checkbox" role="switch" className="switch" aria-label="Inscrito no app" checked={signedUp} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}
