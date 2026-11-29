"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: "D" },
  { href: "/upload", label: "Upload", icon: "U" },
  { href: "/audit", label: "Audit", icon: "A" },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[260px] border-r border-[#DDE5DE] bg-white lg:flex lg:flex-col">
        <Link href="/" className="border-b border-[#DDE5DE] px-5 py-5">
          <div className="text-[18px] font-black tracking-[0.12em] text-[#245C3A]">SENTINELOPS</div>
          <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#68736B]">
            Procurement command
          </div>
        </Link>
        <nav className="flex-1 px-2 py-4">
          {navItems.map((item) => {
            const active = pathname === item.href || (item.href === "/dashboard" && pathname === "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`mb-1 flex items-center gap-3 rounded-md border-l-[3px] px-3 py-3 text-sm transition ${
                  active
                    ? "border-[#245C3A] bg-[#E8F0E9] text-[#245C3A]"
                    : "border-transparent text-[#68736B] hover:bg-[#F6F8F6] hover:text-[#202820]"
                }`}
              >
                <span className="w-5 text-center text-base">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-[#DDE5DE] p-4">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-[#E8F0E9] text-xs font-bold text-[#245C3A]">
              SO
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">Ops Analyst</div>
              <div className="truncate text-[11px] text-[#68736B]">Governance Console</div>
            </div>
          </div>
        </div>
      </aside>
      <header className="sticky top-0 z-10 border-b border-[#DDE5DE] bg-white px-4 py-3 lg:ml-[260px] lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#68736B]">Live workspace</div>
            <div className="text-lg font-bold">AI procurement intelligence</div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-[#3F7651] bg-[#E8F0E9] px-3 py-1.5 text-xs font-semibold text-[#245C3A]">
            <span className="h-2 w-2 rounded-full bg-[#245C3A]" />
            Ready
          </div>
        </div>
        <nav className="mt-3 flex gap-2 lg:hidden">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-md border px-3 py-2 text-xs ${
                pathname === item.href || (item.href === "/dashboard" && pathname === "/")
                  ? "border-[#245C3A] bg-[#E8F0E9] text-[#245C3A]"
                  : "border-[#DDE5DE] text-[#68736B]"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
    </>
  );
}
