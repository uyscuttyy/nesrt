"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtAmount } from "../format";

type Point = { t: number; v: number };

const KEY = "nesrt-profit-history-v1";
const MAX_POINTS = 200;

export default function YieldChart({ profit }: { profit: number | null }) {
  const [points, setPoints] = useState<Point[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setPoints(JSON.parse(raw) as Point[]);
    } catch {
      setPoints([]);
    }
  }, []);

  useEffect(() => {
    if (profit === null || !Number.isFinite(profit)) return;
    setPoints((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.abs(last.v - profit) < 1e-9 && Date.now() - last.t < 60_000) {
        return prev;
      }
      const next = [...prev, { t: Date.now(), v: profit }];
      const trimmed = next.slice(-MAX_POINTS);
      try {
        localStorage.setItem(KEY, JSON.stringify(trimmed));
      } catch {
        /* storage full or unavailable, chart still works in memory */
      }
      return trimmed;
    });
  }, [profit]);

  if (points.length < 2) {
    return (
      <section className="empty-state empty-state--compact">
        <h2>Profit earned</h2>
        <p>
          {profit === null
            ? "Vault once to start tracking real earnings."
            : "Earning history builds as yield accrues. Deposits never count as profit."}
        </p>
      </section>
    );
  }

  const last = points[points.length - 1].v;
  const data = points.map((p) => ({
    ...p,
    time: new Date(p.t).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
  }));

  return (
    <section className="chart-panel">
      <div className="panel-head">
        <div>
          <h2>Profit earned</h2>
          <p className="fine">Real earnings only. Deposits never count.</p>
        </div>
        <strong className="mono chart-value">
          {last >= 0 ? "+" : ""}
          {fmtAmount(last, 6)} TSLAx
        </strong>
      </div>
      <div className="chart-area">
        <ResponsiveContainer>
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="time"
              tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={48}
            />
            <YAxis
              tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={64}
              domain={["auto", "auto"]}
              tickFormatter={(v: number) => v.toFixed(2)}
            />
            <Tooltip
              contentStyle={{
                background: "var(--panel-2)",
                border: "none",
                borderRadius: 12,
                boxShadow: "0 18px 44px rgba(0, 0, 0, 0.4)",
                color: "var(--ink)",
                fontFamily: "var(--font-code)",
                fontSize: 12,
              }}
              formatter={(v) => [`${fmtAmount(Number(v), 6)} TSLAx`, "Profit"]}
            />
            <Area
              type="monotone"
              dataKey="v"
              stroke="var(--accent)"
              strokeWidth={2}
              fill="url(#profitFill)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
