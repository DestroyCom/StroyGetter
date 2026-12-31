import { instagramGuide } from "./instagram";
import { soundcloudGuide } from "./soundcloud";
import { tiktokGuide } from "./tiktok";
import { twitchGuide } from "./twitch";
import { twitterGuide } from "./twitter";
import type { Guide } from "./types";

export { instagramGuide, soundcloudGuide, tiktokGuide, twitchGuide, twitterGuide };

/** Every platform guide, in display order. Drives the sitemap, the footer and "More guides". */
export const guides: Guide[] = [
  tiktokGuide,
  instagramGuide,
  twitterGuide,
  soundcloudGuide,
  twitchGuide,
];
