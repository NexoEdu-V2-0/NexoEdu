/** Lo que pasa al retirar a alguien. Se lee antes de aceptar o de retirar. */
export function WithdrawalEffects() {
  return (
    <ul className="list-disc pl-5 leading-relaxed text-text-secondary">
      <li>Queda inactivo y ya no puede entrar a su cuenta.</li>
      <li>Sus datos y su historial se conservan en tu institución.</li>
      <li>Otra institución ya lo puede matricular con su documento.</li>
    </ul>
  );
}
