import Link from "next/link";

type AdminArea = { title: string; description: string; href: string };

export function AdminAreaLinks({ areas, label }: { areas: readonly AdminArea[]; label: string }) {
  return <nav className="admin-area-list" aria-label={label}>
    {areas.map((area) => <Link className="admin-area-link" href={area.href} key={area.href}>
      <span><strong>{area.title}</strong><small>{area.description}</small></span>
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m7 4 6 6-6 6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>
    </Link>)}
  </nav>;
}
