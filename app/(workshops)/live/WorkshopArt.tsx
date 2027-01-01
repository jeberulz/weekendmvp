import Image from "next/image";
import { workshopArt } from "@/lib/live/workshop-links";
import s from "./workshops.module.css";

const sizes = {
  feature: "(max-width: 665px) 34vw, (max-width: 1150px) 38vw, 424px",
  scene: "(max-width: 665px) 100vw, (max-width: 1150px) 56vw, 600px",
  thumbnail: "(max-width: 665px) 25vw, (max-width: 960px) 96px, 132px",
};

// Each image sits alongside the actual workshop title and date.
export function WorkshopArt({
  id,
  placement,
}: {
  id: string;
  placement: keyof typeof sizes;
}) {
  return (
    <Image
      className={s[placement]}
      src={workshopArt(id).illustration}
      width={1200}
      height={800}
      alt=""
      sizes={sizes[placement]}
      loading={placement === "thumbnail" ? "lazy" : "eager"}
    />
  );
}
