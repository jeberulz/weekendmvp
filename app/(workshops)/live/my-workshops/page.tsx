import type { Metadata } from "next";
import { newsreaderEditorial } from "@/lib/fonts";
import { MyWorkshops } from "./MyWorkshops";

export const metadata: Metadata = {
  title: "My workshops",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page() {
  return (
    <div className={newsreaderEditorial.variable}>
      <MyWorkshops />
    </div>
  );
}
