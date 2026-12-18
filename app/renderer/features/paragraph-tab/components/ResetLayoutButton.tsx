import { useState } from "react";
import { RotateCcw } from "lucide-react";

/** Built-in layouts can't be deleted; this puts one back to its original design (asks first). */
export default function ResetLayoutButton({ onReset }: { onReset: () => void }) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <span className="inline-flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Lose your changes to this layout?</span>
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            onReset();
          }}
          className="rounded-md bg-foreground px-3 py-2 text-xs font-semibold text-background transition-colors hover:bg-foreground/90"
        >
          Yes, reset
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="rounded-md border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted"
        >
          Keep
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      title="Built-in layouts can't be deleted — this restores the original design"
      className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted"
    >
      <RotateCcw className="h-3.5 w-3.5" />
      Reset to original
    </button>
  );
}
