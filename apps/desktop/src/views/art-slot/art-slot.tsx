import { domain, type app } from "@questify/core";
import { useMemo, useState, useSyncExternalStore } from "react";
import "./art-slot.css";

const MIME: Record<domain.ThemeAssetKind, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

/**
 * A blob: URL that lives exactly while something is subscribed to it: made on subscribe, revoked on
 * unsubscribe (so a changed slot or an unmount frees it, and StrictMode's double mount is safe).
 */
function blobUrlStore(bytes: Uint8Array | undefined) {
  const kind = bytes ? domain.sniffImage(bytes)?.type : undefined;
  let url: string | null = null;
  return {
    get: () => url,
    subscribe: (onChange: () => void) => {
      if (bytes && kind !== undefined) {
        url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: MIME[kind] }));
        onChange();
      }
      return () => {
        if (url !== null) URL.revokeObjectURL(url);
        url = null;
      };
    },
  };
}

/**
 * One theme art slot (ADR 0016): the image from its bytes (a `blob:` URL made here and revoked when
 * the bytes change or the view goes away), required alt text, and a scrim over it so text laid on
 * top stays readable. Renders nothing when the slot is empty or the image cannot be shown. Static:
 * no animation loop.
 */
export function ArtSlot(props: { slot: app.ResolvedArtSlot | undefined; className?: string }) {
  const { slot, className } = props;
  const bytes = slot?.bytes;
  const store = useMemo(() => blobUrlStore(bytes), [bytes]);
  const url = useSyncExternalStore(store.subscribe, store.get);
  const [failedFor, setFailedFor] = useState<Uint8Array | undefined>(undefined);

  if (!slot || url === null || failedFor === bytes) return null;
  return (
    <div className={className ? `art-slot ${className}` : "art-slot"} data-slot-file={slot.file}>
      <img
        className="art-slot-img"
        src={url}
        alt={slot.alt}
        draggable={false}
        onError={() => {
          setFailedFor(bytes);
        }}
      />
      <div className="art-slot-scrim" style={{ opacity: slot.scrim }} aria-hidden="true" />
    </div>
  );
}
