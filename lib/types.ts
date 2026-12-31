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

/** One photo or video of a post, as shown by PostSlider. */
export interface PostItem {
  kind: "photo" | "video";
  previewUrl: string;
  /** Photos: URL of the file. Videos: URL that prepares the file and returns `{ downloadUrl }`. */
  downloadUrl: string;
}

/** Post on X that has at least one photo. */
export interface TwitterPostData {
  type: "twitter-post";
  items: PostItem[];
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
  images: TikTokPhotoImage[];
  video_details: {
    title: string;
    author: string;
    thumbnail: string;
  };
}
