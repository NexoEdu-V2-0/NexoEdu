/**
 * Franja tricolor institucional de Barranquilla (azul, amarillo, verde).
 * Se usa en la parte superior de layouts y piezas de marca.
 */
export function BrandStripe() {
  return (
    <div className="tricolor-bar" aria-hidden="true">
      <span className="flex-1 bg-baq-blue-600" />
      <span className="flex-1 bg-baq-yellow-400" />
      <span className="flex-1 bg-baq-green-500" />
    </div>
  );
}
