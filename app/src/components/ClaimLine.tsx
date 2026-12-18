export type ClaimStation = {
  label: string;
  value?: string;
  note?: string;
};

export default function ClaimLine({
  stations,
  compact = false,
}: {
  stations: ClaimStation[];
  compact?: boolean;
}) {
  return (
    <ol className={compact ? "claim claim--compact" : "claim"}>
      {stations.map((station) => (
        <li className="claim-item" key={station.label}>
          <span className="claim-label">{station.label}</span>
          {station.value ? <span className="claim-value">{station.value}</span> : null}
          {station.note ? <span className="claim-note">{station.note}</span> : null}
        </li>
      ))}
    </ol>
  );
}
