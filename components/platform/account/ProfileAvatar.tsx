"use client";

import { useQuery } from "convex/react";
import { useState, type ReactNode } from "react";
import { QuietErrorBoundary, WhenConvexReady } from "@/components/platform/client-gates";
import { api } from "@/convex/_generated/api";
import { cn } from "@/lib/utils";

/**
 * WP118: one avatar picture, or the given placeholder when there is no
 * picture or it fails to load (a Google photo can expire between sign-ins).
 * `alt` defaults to decorative, for places where nearby text names the account.
 */
export function AvatarPicture({
  url,
  placeholder,
  className,
  alt = "",
}: {
  url: string | null;
  placeholder: ReactNode;
  className?: string;
  alt?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (url === null || url === failedUrl) return <>{placeholder}</>;

  return (
    // Signed Convex and Google URLs; the image optimiser adds nothing at this size.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      // Google refuses profile photos requested with some referrers.
      referrerPolicy="no-referrer"
      decoding="async"
      draggable={false}
      onError={() => setFailedUrl(url)}
      className={cn("shrink-0 rounded-full bg-home-sunk object-cover", className)}
    />
  );
}

function LiveAvatar({ className, placeholder }: { className?: string; placeholder: ReactNode }) {
  const avatar = useQuery(api.account.avatar.current, {});
  return <AvatarPicture url={avatar?.url ?? null} placeholder={placeholder} className={className} />;
}

/**
 * The signed-in member's avatar for the workspace account controls. Shows the
 * placeholder on the server, while loading, and if the read fails.
 */
export function CurrentAvatar({ className, placeholder }: { className?: string; placeholder: ReactNode }) {
  return (
    <WhenConvexReady fallback={placeholder}>
      <QuietErrorBoundary fallback={placeholder}>
        <LiveAvatar className={className} placeholder={placeholder} />
      </QuietErrorBoundary>
    </WhenConvexReady>
  );
}
