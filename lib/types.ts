export type VideoSource = "youtube" | "tiktok" | "twitch" | "instagram" | "soundcloud" | "twitter";

export interface FormatData {
  itag: number;
  qualityLabel: string;
  height?: number; // YouTube: lets the download fall back to the same height if the itag is gone
  formatId?: string; // e.g. "720p60", "1080p60__source" — Twitch format_id strings
}

export interface VideoData {
  video_details: {
    id?: string;
    title: string;
    description: string;
    duration: string;
    thumbnail: string;
    author: string;
  };
  format: FormatData[];
  hasAudio?: boolean; // false = silent source (GIFs on X), hides the audio option
}

export const TIKTOK_ITAG = {
  WATERMARK: 301,
  NO_WATERMARK: 302,
  AUDIO: 303,
} as const;

export type TikTokItag = (typeof TIKTOK_ITAG)[keyof typeof TIKTOK_ITAG];

export const TWITCH_ITAG = {
  AUDIO: 401,
  VIDEO_BASE: 410,
} as const;

export type TwitchItag = (typeof TWITCH_ITAG)[keyof typeof TWITCH_ITAG];

export const TWITTER_ITAG = {
  VIDEO_BASE: 510,
} as const;

export interface InstagramItem {
  /** 1-based position in the post (carousels). */
  index: number;
  kind: "photo" | "video";
  /** Full-size image, through our signed proxy. For videos: the cover. */
  imageUrl: string;
  previewUrl: string;
  /** Seconds, 0 for photos and when Instagram does not give it. */
  duration: number;
  hasAudio: boolean;
}

export interface InstagramPostData {
  type: "instagram";
  /** "@handle-title-id", without extension. */
  fileName: string;
  items: InstagramItem[];
  video_details: {
    title: string;
    author: string;
    thumbnail: string;
  };
}

export interface TikTokPhotoImage {
  url: string;
  width: number;
  height: number;
}

export interface TikTokPhotoData {
  type: "photo";
  /** "@handle-title-id", without extension. */
  fileName: string;
  images: TikTokPhotoImage[];
  video_details: {
    title: string;
    author: string;
    thumbnail: string;
  };
}
