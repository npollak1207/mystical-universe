import Link from "next/link";

const btn =
  "rounded-full border border-line px-4 py-2 text-sm font-medium text-[#cdcdd4] transition hover:border-accent/50 hover:text-accent-bright";

export function Pager({
  basePath,
  page,
  hasNext,
}: {
  basePath: string;
  page: number;
  hasNext: boolean;
}) {
  if (page <= 1 && !hasNext) return null;
  return (
    <nav className="mt-10 flex items-center justify-between" aria-label="Pagination">
      {page > 1 ? (
        <Link href={`${basePath}?page=${page - 1}`} className={btn}>
          ← Newer
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-muted">Page {page}</span>
      {hasNext ? (
        <Link href={`${basePath}?page=${page + 1}`} className={btn}>
          Older →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
