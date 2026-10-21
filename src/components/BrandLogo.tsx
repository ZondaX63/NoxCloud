import { cn } from "@/lib/utils";

/** NoxStock brand mark: an "N" whose two stems end in stock boxes. Colors come from sidebar tokens. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("h-8 w-8", className)}>
      <rect width="64" height="64" rx="14" className="fill-sidebar-accent" />
      <path d="M17 47V17h7l16 19V17h7v30h-7L24 28v19z" className="fill-sidebar-foreground" />
      <rect x="40" y="40" width="9" height="9" rx="2" className="fill-sidebar-primary" />
      <rect x="15" y="15" width="9" height="9" rx="2" className="fill-sidebar-primary" opacity=".55" />
    </svg>
  );
}

export function BrandLogo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <BrandMark />
      <span className="text-lg font-semibold tracking-tight">
        Nox<span className="text-sidebar-primary">Stock</span>
      </span>
    </div>
  );
}
