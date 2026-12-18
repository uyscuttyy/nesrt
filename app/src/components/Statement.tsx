export type StatementRow = {
  label: string;
  value: string;
  note?: string;
  strong?: boolean;
};

export default function Statement({
  title,
  meta,
  rows,
  foot,
}: {
  title: string;
  meta?: string;
  rows: StatementRow[];
  foot?: string;
}) {
  return (
    <section className="statement" aria-label={title}>
      <div className="statement-head">
        <h2 className="statement-title">{title}</h2>
        {meta ? <span className="statement-meta">{meta}</span> : null}
      </div>
      <dl className="statement-rows">
        {rows.map((row) => (
          <div
            className={row.strong ? "statement-row statement-row--strong" : "statement-row"}
            key={row.label}
          >
            <dt className="statement-label">{row.label}</dt>
            <dd className="statement-value">
              <span>{row.value}</span>
              {row.note ? <small>{row.note}</small> : null}
            </dd>
          </div>
        ))}
      </dl>
      {foot ? <p className="statement-foot">{foot}</p> : null}
    </section>
  );
}
