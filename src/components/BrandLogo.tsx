import { cn } from "@/lib/utils";

/** Nox Cloud platform mark: an "N" carried by a cloud arc; amber node marks the active app. Colors come from sidebar tokens. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("h-8 w-8 shrink-0", className)}>
      <rect width="64" height="64" rx="14" className="fill-sidebar-accent" />
      <path
        d="M12 44a9 9 0 0 1 4-17 13 13 0 0 1 25-4 10 10 0 0 1 11 10"
        fill="none"
        strokeWidth="3.5"
        strokeLinecap="round"
        className="stroke-sidebar-primary"
      />
      <path d="M21 48V30h5l10 11V30h5v18h-5L26 37v11z" className="fill-sidebar-foreground" />
      <circle cx="49" cy="44" r="4" className="fill-sidebar-primary" />
    </svg>
  );
}

export function BrandLogo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <BrandMark />
      <span className="text-lg font-semibold tracking-tight">
        Nox<span className="text-sidebar-primary"> Cloud</span>
      </span>
    </div>
  );
}
