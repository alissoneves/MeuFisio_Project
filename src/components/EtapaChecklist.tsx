type Props = {
  titulo: string;
  itens: string[];
  marcados: Record<string, boolean>;
  aoMarcar(item: string, marcado: boolean): void;
};

export function EtapaChecklist({ titulo, itens, marcados, aoMarcar }: Props) {
  return (
    <section className="cartao" aria-label={titulo}>
      <h3>{titulo}</h3>
      <ul className="checklist">
        {itens.map((i) => (
          <li key={i}>
            <label>
              <input type="checkbox" checked={marcados[i] === true} onChange={(e) => aoMarcar(i, e.target.checked)} />
              <span>{i}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
