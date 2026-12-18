export type ClaimStep = {
  title: string;
  body: string;
};

export type ClaimMetric = {
  label: string;
  value: string;
  note?: string;
};

export default function ClaimCard({
  title,
  intro,
  steps,
  metrics,
  footer,
  wide = false,
  className = "",
}: {
  title: string;
  intro: string;
  steps: ClaimStep[];
  metrics: ClaimMetric[];
  footer?: string;
  wide?: boolean;
  className?: string;
}) {
  const classes = ["claim-card", wide ? "claim-card--wide" : "", className]
    .filter(Boolean)
    .join(" ");

  return (
    <section className={classes} aria-label={title}>
      <header className="claim-card-head">
        <h2>{title}</h2>
        <p>{intro}</p>
      </header>

      <ol className="claim-steps">
        {steps.map((step, index) => (
          <li className="claim-step" key={step.title}>
            <span className="claim-step-index" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      {metrics.length > 0 ? (
        <dl className="claim-metrics">
          {metrics.map((metric) => (
            <div className="claim-metric" key={metric.label}>
              <dt>{metric.label}</dt>
              <dd>{metric.value}</dd>
              {metric.note ? <small>{metric.note}</small> : null}
            </div>
          ))}
        </dl>
      ) : null}

      {footer ? <p className="claim-foot">{footer}</p> : null}
    </section>
  );
}
