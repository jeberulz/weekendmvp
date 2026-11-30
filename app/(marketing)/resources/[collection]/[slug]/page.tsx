import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";

import { resourcePath, resources } from "@/content/resources/catalog";
import { resourceCollections } from "@/content/resources/taxonomy";

import { resourceMetadata } from "../../resource-index";
import styles from "../../resources.module.css";

type Props = { params: Promise<{ collection: string; slug: string }> };

export function generateStaticParams() {
  return resources
    .filter((resource) => !("canonicalPath" in resource))
    .map(({ collection, slug }) => ({ collection, slug }));
}

async function loadProfile(params: Props["params"]) {
  const { collection, slug } = await params;
  const resource = resources.find((entry) => entry.collection === collection && entry.slug === slug);
  if (!resource || "canonicalPath" in resource) notFound();
  return resource;
}

export async function generateMetadata({ params }: Props) {
  const resource = await loadProfile(params);
  return resourceMetadata(resource.title, resource.description, resourcePath(resource));
}

export default async function ResourceDetailPage({ params }: Props) {
  const resource = await loadProfile(params);
  const collection = resourceCollections[resource.collection];
  const related = resources.filter((entry) => entry.collection === resource.collection && entry.slug !== resource.slug);

  return (
    <article className={`${styles.wrap} ${styles.detail}`}>
      <Link className={styles.back} href={`/resources/${resource.collection}`}>
        <ArrowLeft size={15} aria-hidden="true" /> All {collection.label}
      </Link>
      <header>
        <p className={styles.eyebrow}>{collection.singular} · {resource.stage}</p>
        <h1>{resource.title}</h1>
        <p className={styles.deck}>{resource.description}</p>
      </header>

      <section>
        <h2>When to use it</h2>
        <p>{resource.brief}</p>
      </section>
      <section>
        <h2>Try it this weekend</h2>
        <ol>{resource.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      </section>
      <section className={styles.example}>
        <h2>Example brief</h2>
        <p>{resource.example}</p>
      </section>
      <section>
        <h2>What to check</h2>
        <p>{resource.limitation}</p>
      </section>
      <section>
        <h2>Sources</h2>
        <p>This walkthrough draws on public documentation and uses a fictional example.</p>
        <ul className={styles.sourceLinks}>
          {resource.sources.map((source) => (
            <li key={source.label}>
              {"url" in source ? (
                <a href={source.url}>{source.label} <ArrowUpRight size={14} aria-hidden="true" /></a>
              ) : (
                <span>{source.label} · {source.reference}</span>
              )}
            </li>
          ))}
        </ul>
      </section>
      {related.length > 0 && (
        <section className={styles.related}>
          <h2>Keep exploring</h2>
          <ul className={styles.sourceLinks}>
            {related.map((entry) => (
              <li key={resourcePath(entry)}>
                <Link href={resourcePath(entry)}>{entry.title} <ArrowRight size={15} aria-hidden="true" /></Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
