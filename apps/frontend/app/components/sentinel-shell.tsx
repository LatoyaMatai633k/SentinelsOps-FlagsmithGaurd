"use client";

import type { ReactNode } from "react";

export function Shell({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-lg border border-[#DDE5DE] bg-white shadow-sm ${className}`}
    >
      {children}
    </section>
  );
}

export function Badge({
  tone,
  children,
  className = ""
}: {
  tone: "critical" | "high" | "medium" | "low" | "info";
  children: ReactNode;
  className?: string;
}) {
  const styles = {
    critical: "border-[#C93636] bg-[#FCE8E8] text-[#C93636]",
    high: "border-[#E99A22] bg-[#FFF1D6] text-[#8A5600]",
    medium: "border-[#E99A22] bg-[#FFF1D6] text-[#8A5600]",
    low: "border-[#3F7651] bg-[#E8F0E9] text-[#245C3A]",
    info: "border-[#DDE5DE] bg-[#F6F8F6] text-[#68736B]",
  };

  return (
    <span className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${styles[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function Metric({
  label,
  value,
  tone = "info",
  className = ""
}: {
  label: string;
  value: string;
  tone?: "critical" | "high" | "medium" | "low" | "info";
  className?: string;
}) {
  const color = {
    critical: "text-[#C93636]",
    high: "text-[#E99A22]",
    medium: "text-[#E99A22]",
    low: "text-[#245C3A]",
    info: "text-[#68736B]",
  }[tone];

  return (
    <Card className={className || "p-5"}>
      <div className={`text-3xl font-black ${color}`}>{value}</div>
      <div className="mt-2 text-xs uppercase tracking-[0.16em] text-[#68736B]">{label}</div>
    </Card>
  );
}
