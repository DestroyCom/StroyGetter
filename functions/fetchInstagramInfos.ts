"use server";

import { getInstagramDump } from "@/lib/instagram-client";
import { InstagramError, parseInstagramPost } from "@/lib/instagram-post";
import { logger } from "@/lib/logger";
import { canonicalInstagramUrl, instagram_validate } from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";
import type { InstagramPostData } from "@/lib/types";

const log = logger.child({ module: "fetch-instagram-infos" });

export const getInstagramInfos = async (
  url: string
): Promise<InstagramPostData | { error: string }> => {
  if (!siteConfig.enableInstagram) return { error: "INSTAGRAM_DISABLED" };
  if (!instagram_validate(url)) return { error: "INSTAGRAM_UNSUPPORTED" };

  const canonicalUrl = canonicalInstagramUrl(url);
  const startTime = Date.now();
  try {
    const post = parseInstagramPost(await getInstagramDump(canonicalUrl));
    log.info(
      { url: canonicalUrl, items: post.items.length, durationMs: Date.now() - startTime },
      "Instagram post fetched"
    );
    return post;
  } catch (err) {
    log.error(
      { url: canonicalUrl, err, durationMs: Date.now() - startTime },
      "Instagram post fetch failed"
    );
    return { error: err instanceof InstagramError ? err.code : "INSTAGRAM_FAILED" };
  }
};
