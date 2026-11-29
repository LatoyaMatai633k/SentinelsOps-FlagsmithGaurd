"use client";

import { Card, Badge } from "./sentinel-shell";

export type RiskCardProps = {
  score: number;
  label: string;
};

export function RiskCard({ score, label }: RiskCardProps) {
  const tone = score > 80 ? "critical" : score > 60 ? "high" : score > 30 ? "medium" : "low";

  return (
    <Card className={`relative overflow-hidden p-5 ${score > 80 ? "ring-2 ring-[#C93636]" : ""}`}>
      {score > 80 && (
        <div className="absolute top-0 left-0 right-0 bg-[#C93636] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white text-center">
          Lockdown alert — risk threshold exceeded
        </div>
      )}
      <div className={`text-3xl font-black mt-1 ${score > 80 ? "text-[#C93636]" : score > 30 ? "text-[#A96800]" : "text-[#245C3A]"}`}>
        {score}
      </div>
      <div className="mt-2 text-xs uppercase tracking-[0.16em] text-[rgba(245,245,245,0.46)]">{label}</div>
      <div className="mt-3">
        <Badge tone={tone}>{tone}</Badge>
      </div>
    </Card>
  );
}
