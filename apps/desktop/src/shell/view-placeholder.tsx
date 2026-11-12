import { VIEWS } from "./registry";

/** Stand-in for a real view until its milestone ships. Shows what will live here. */
export function ViewPlaceholder({ id }: { id: string }) {
  const meta = VIEWS[id];
  return (
    <section className="view" aria-label={meta?.title ?? id}>
      <h2 className="view-title">{meta?.title ?? id}</h2>
      <p className="view-blurb">{meta?.blurb ?? "Unknown view."}</p>
      <code className="view-id">{id}</code>
    </section>
  );
}
