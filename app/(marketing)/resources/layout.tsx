import { newsreaderEditorial } from "@/lib/fonts";

import styles from "./resources.module.css";

export default function ResourcesLayout({ children }: { children: React.ReactNode }) {
  return <main className={`${newsreaderEditorial.variable} ${styles.page}`}>{children}</main>;
}
