/** Una fila de la lista de conteos. */
export interface ImportCountItem {
  label: string;
  value: string | number;
}

/**
 * Lista de conteos del lote (filas leídas, nuevos, actualizados…) como `dl`,
 * con la etiqueta a la izquierda y el valor en negrita a la derecha.
 */
export function ImportCounts({ items }: { items: ImportCountItem[] }) {
  return (
    <dl>
      {items.map((item) => (
        <div
          key={item.label}
          className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-border-subtle py-2.5"
        >
          <dt className="text-text-secondary">{item.label}</dt>
          <dd className="text-right font-bold wrap-anywhere">
            {typeof item.value === 'number' ? item.value.toLocaleString('es-CO') : item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
