"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronDown, FileText, Plug, Search, Sparkles } from "lucide-react";

import {
  resourceCollections,
  resourceStages,
  type ResourceCollection,
  type ResourceStage,
} from "@/content/resources/taxonomy";

import styles from "./resources.module.css";

type ResourceCard = {
  collection: ResourceCollection;
  title: string;
  description: string;
  stage: ResourceStage;
  note: string;
  href: string;
};

const icons = { "ai-tools": Sparkles, mcps: Plug, guides: BookOpen, skills: FileText };

export function ResourceBrowser({
  cards,
  collection,
  featured,
}: {
  cards: readonly ResourceCard[];
  collection?: ResourceCollection;
  featured?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visibleCards = cards.filter((card) => {
    const text = [card.title, card.description, card.note, card.stage, resourceCollections[card.collection].singular, resourceCollections[card.collection].label].join(" ").toLowerCase();
    return (!stage || card.stage === stage) && terms.every((term) => text.includes(term));
  });

  return (
    <>
      <div className={styles.controls}>
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Search resources</span>
          <input
            ref={search}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Try “waitlist”"
          />
        </label>
        <label className={styles.select}>
          <span className="sr-only">Founder stage</span>
          <select value={stage} onChange={(event) => setStage(event.target.value)}>
            <option value="">All stages</option>
            {resourceStages.map((option) => <option key={option}>{option}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </label>
      </div>

      {!terms.length && !stage && featured}

      <section className={styles.library} aria-labelledby="resource-results">
        <div className={styles.libraryHeader}>
          <h2 id="resource-results">{collection ? `${resourceCollections[collection].label} directory` : "Browse resources"}</h2>
          <p aria-live="polite">{visibleCards.length} {visibleCards.length === 1 ? "resource" : "resources"}</p>
        </div>
        {visibleCards.length > 0 ? (
          <ul className={styles.cards}>
            {visibleCards.map((card) => {
              const Icon = icons[card.collection];
              return (
                <li key={card.href}>
                  <article>
                    <Link href={card.href} className={styles.card}>
                      <span className={styles.cardHeader}>
                        <span className={styles.tile} data-collection={card.collection}><Icon size={16} aria-hidden="true" /></span>
                        <span>{resourceCollections[card.collection].singular}</span>
                        <ArrowRight size={16} aria-hidden="true" className={styles.cardArrow} />
                      </span>
                      <h3>{card.title}</h3>
                      <p>{card.description}</p>
                      <span className={styles.cardNote}>{card.note}</span>
                    </Link>
                  </article>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className={styles.empty}>
            <p>No resources match these filters.</p>
            <button type="button" onClick={() => {
              setQuery("");
              setStage("");
              search.current?.focus();
            }}>Clear filters</button>
          </div>
        )}
      </section>
    </>
  );
}
