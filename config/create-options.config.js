import { AudioLines, ImagePlus, PenLine, Video } from "lucide-react";

export const CREATE_OPTIONS = Object.freeze([
  {
    id: "blog",
    label: "Write a blog",
    description: "Turn your words into value.",
    icon: PenLine,
    href: "/create/blog",
  },
  {
    id: "image",
    label: "Create an image",
    description: "Turn your visuals into value.",
    icon: ImagePlus,
    href: "/studio/image/new",
  },
  {
    id: "video",
    label: "Video",
    description: "Make every frame count.",
    icon: Video,
    disabled: true,
  },
  {
    id: "audio",
    label: "Audio",
    description: "Give your sound value.",
    icon: AudioLines,
    disabled: true,
  },
]);
