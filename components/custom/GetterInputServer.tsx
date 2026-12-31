import { siteConfig } from "@/lib/site-config";
import { GetterInput } from "./GetterInput";

export function GetterInputServer({ defaultFormat }: { defaultFormat?: string } = {}) {
  const disabledMessages = {
    youtube: siteConfig.youtubeDisabledMessage
      ? {
          text: siteConfig.youtubeDisabledMessage,
          href: siteConfig.youtubeDisabledHref || undefined,
        }
      : undefined,
    tiktok: siteConfig.tiktokDisabledMessage
      ? { text: siteConfig.tiktokDisabledMessage, href: siteConfig.tiktokDisabledHref || undefined }
      : undefined,
    twitch: siteConfig.twitchDisabledMessage
      ? { text: siteConfig.twitchDisabledMessage, href: siteConfig.twitchDisabledHref || undefined }
      : undefined,
    instagram: siteConfig.instagramDisabledMessage
      ? {
          text: siteConfig.instagramDisabledMessage,
          href: siteConfig.instagramDisabledHref || undefined,
        }
      : undefined,
    soundcloud: siteConfig.soundcloudDisabledMessage
      ? {
          text: siteConfig.soundcloudDisabledMessage,
          href: siteConfig.soundcloudDisabledHref || undefined,
        }
      : undefined,
    twitter: siteConfig.twitterDisabledMessage
      ? {
          text: siteConfig.twitterDisabledMessage,
          href: siteConfig.twitterDisabledHref || undefined,
        }
      : undefined,
  };

  return <GetterInput disabledMessages={disabledMessages} defaultFormat={defaultFormat} />;
}
