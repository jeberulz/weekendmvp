import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { featuredResource, resourcePath, resources } from "@/content/resources/catalog";
import { resourceCollectionKeys, resourceCollections, type ResourceCollection } from "@/content/resources/taxonomy";

import { ResourceBrowser } from "./resource-browser";
import styles from "./resources.module.css";

export function resourceMetadata(title: string, description: string, path: string): Metadata {
  const socialTitle = `${title} | Weekend MVP`;
  const images = ["/image/og-image.png"];
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title: socialTitle, description, type: "website", url: path, images },
    twitter: { card: "summary_large_image", title: socialTitle, description, images },
  };
}

function FeaturedWorkflow() {
  return (
    <section aria-labelledby="featured-workflow" className={styles.feature}>
      <div className={styles.featureCopy}>
        <p className={styles.eyebrow}>Start here · Validate</p>
        <h2 id="featured-workflow">Go from idea to first signal.</h2>
        <p>Talk to potential customers and plan a landing-page test before you build.</p>
        <Link href={resourcePath(featuredResource)}>
          See the workflow <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <div className={styles.featureArt}>
        <Image
          src="/image/hero-cover-desktop.webp"
          alt=""
          fill
          sizes="(max-width: 520px) 0px, (max-width: 1216px) 45vw, 510px"
        />
      </div>
    </section>
  );
}

export function ResourceIndex({ collection }: { collection?: ResourceCollection }) {
  const info = collection ? resourceCollections[collection] : undefined;
  const cards = resources
    .filter((resource) => !collection || resource.collection === collection)
    .map((resource) => ({
      collection: resource.collection,
      title: resource.title,
      description: resource.description,
      stage: resource.stage,
      note: resource.note,
      href: resourcePath(resource),
    }));

  return (
    <div className={styles.wrap}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Resource library</p>
          <h1>{info?.label ?? <>Build better <em>this weekend.</em></>}</h1>
        </div>
        <p>{info?.description ?? "Find the tools, connections and playbooks to validate an idea, build the MVP or land your first customers."}</p>
      </header>

      <nav aria-label="Resource collections" className={styles.collections}>
        <Link href="/resources" aria-current={collection ? undefined : "page"} scroll={false}>All</Link>
        {resourceCollectionKeys.map((key) => (
          <Link key={key} href={`/resources/${key}`} aria-current={collection === key ? "page" : undefined} scroll={false}>
            {resourceCollections[key].label}
          </Link>
        ))}
      </nav>

      <ResourceBrowser
        key={collection ?? "all"}
        collection={collection}
        cards={cards}
        featured={collection ? undefined : <FeaturedWorkflow />}
      />

      <div className={styles.more}>
        <Link href="/articles">Explore all articles <ArrowRight size={15} aria-hidden="true" /></Link>
        <Link href="/newsletter">Get the newsletter <ArrowRight size={15} aria-hidden="true" /></Link>
      </div>
    </div>
  );
}
