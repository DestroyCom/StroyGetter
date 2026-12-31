import { PostSlider } from "@/components/custom/PostSlider";
import type { TikTokPhotoData } from "@/lib/types";

export function TikTokPhotoSlider({ data }: { data: TikTokPhotoData }) {
  return (
    <PostSlider
      source="tiktok"
      title={data.video_details.title}
      author={data.video_details.author}
      items={data.images.map((img, i) => ({
        kind: "photo",
        previewUrl: img.url,
        downloadUrl: `/api/download/tiktok-image?url=${encodeURIComponent(img.url)}&index=${i + 1}`,
      }))}
    />
  );
}
