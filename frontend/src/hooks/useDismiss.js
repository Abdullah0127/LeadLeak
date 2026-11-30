import { useEffect } from "react";

// Calls onDismiss on Escape or on a pointer press outside every ref given.
export function useDismiss(refs, onDismiss, active = true) {
  useEffect(() => {
    if (!active) return undefined;

    const handlePointer = (event) => {
      const inside = refs.some((ref) => ref.current?.contains(event.target));
      if (!inside) onDismiss("outside");
    };

    const handleKey = (event) => {
      if (event.key === "Escape") onDismiss("escape");
    };

    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [refs, onDismiss, active]);
}
