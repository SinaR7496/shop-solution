"use client";

/**
 * AttributionTracker
 * Captures marketing campaign tokens (?mkt=... or ?attributionToken=...) from the landing URL
 * and stores them with a 7-day expiration time per contracts/marketing-order-events.schema.json.
 */

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { saveAttributionToken } from "@/features/storefront/utils/attribution";

function AttributionTrackerInner() {
  const searchParams = useSearchParams();

  useEffect(() => {
    const mkt = searchParams.get("mkt") || searchParams.get("attributionToken");
    if (mkt) {
      saveAttributionToken(mkt);
    }
  }, [searchParams]);

  return null;
}

export default function AttributionTracker() {
  return (
    <Suspense fallback={null}>
      <AttributionTrackerInner />
    </Suspense>
  );
}
