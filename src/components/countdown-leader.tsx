import { cn } from "@/lib/utils";

/**
 * Film "countdown leader" loading placeholder — the 3·2·1 circle with a
 * sweeping projector hand and crosshair registration lines. Fills its
 * container; the parent sets the box size.
 */
export function CountdownLeader({ className }: { className?: string }) {
  return (
    <div className={cn("leader", className)} role="status" aria-label="Loading">
      <span className="leader-ring" aria-hidden />
      <span className="leader-nums" aria-hidden>
        <span className="leader-num">3</span>
        <span className="leader-num">2</span>
        <span className="leader-num">1</span>
      </span>
    </div>
  );
}

/**
 * Article-reader skeleton styled as a clapperboard slate: a leader hero with
 * "scene/take" slate lines below.
 */
export function ClapperboardSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-6 w-24 rounded-full bg-cloud" />
      <div className="mt-4 h-10 w-3/4 rounded bg-cloud" />
      <div className="mt-3 h-5 w-1/2 rounded bg-cloud" />
      <CountdownLeader className="mt-6 aspect-[16/9] w-full" />
      <div className="mt-6 space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-4 w-full rounded bg-cloud" />
        ))}
      </div>
    </div>
  );
}
