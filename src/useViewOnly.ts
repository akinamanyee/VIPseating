import { useEffect, useState } from "react";

/** Phones and narrow windows show the finished plan and do not edit it. */
const QUERY = "(max-width: 899px)";

export function useViewOnly(): boolean {
  const [viewOnly, setViewOnly] = useState(() => window.matchMedia(QUERY).matches);

  useEffect(() => {
    const media = window.matchMedia(QUERY);
    const apply = () => setViewOnly(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  return viewOnly;
}
