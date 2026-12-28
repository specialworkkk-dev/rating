"use client";

import { useLinkStatus } from "next/link";

/**
 * Put inside a tab's <Link> (which must be `relative`): the moment it is tapped the tab lights up with a small spinner,
 * until the new screen is on. Without it a slow phone line looks as if the tap was missed.
 */
export default function TabPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] bg-current/10" data-testid="tab-pending">
      <span className="absolute top-1 right-1 size-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
    </span>
  );
}
