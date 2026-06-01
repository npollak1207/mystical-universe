/**
 * Renders a JSON-LD <script> for structured data (rich results in search).
 * Server-rendered; the payload is trusted (built from our own data).
 */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
