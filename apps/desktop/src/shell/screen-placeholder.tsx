import { COMING_SOON } from "./navigation";
import { RAIL } from "./registry";

/** A screen that is not built yet: says what it will be and when it arrives. */
export function ScreenPlaceholder({ id }: { id: string }) {
  const info = COMING_SOON[id];
  const title = RAIL[id]?.label ?? id;
  return (
    <section className="pane screen-placeholder" aria-label={title}>
      <h1>{title}</h1>
      <p>{info?.blurb ?? "This screen is not built yet."}</p>
      {info === undefined ? null : <code>arrives with roadmap {info.arrives}</code>}
    </section>
  );
}
