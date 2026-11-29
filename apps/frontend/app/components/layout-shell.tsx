"use client";

import type { ReactNode } from "react";
import { Navbar } from "./Navbar";

export function LayoutShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white text-[#202820]">
      <Navbar />
      <main className="relative z-[1] px-4 py-6 lg:ml-[260px] lg:px-8">{children}</main>
    </div>
  );
}
