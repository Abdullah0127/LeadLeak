import { useEffect } from "react";

const SITE_NAME = "LeadLeak";

// Sets the browser tab title for a page ("Page · LeadLeak").
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${SITE_NAME}` : `${SITE_NAME} · Website monitoring that protects every lead`;
  }, [title]);
}
