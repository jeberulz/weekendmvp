import { notFound } from "next/navigation";

import { resourceCollection, resourceCollectionKeys, resourceCollections } from "@/content/resources/taxonomy";

import { ResourceIndex, resourceMetadata } from "../resource-index";

type Props = { params: Promise<{ collection: string }> };

export function generateStaticParams() {
  return resourceCollectionKeys.map((collection) => ({ collection }));
}

export async function generateMetadata({ params }: Props) {
  const collection = resourceCollection((await params).collection);
  if (!collection) notFound();
  const { label, description } = resourceCollections[collection];
  return resourceMetadata(label, description, `/resources/${collection}`);
}

export default async function ResourceCollectionPage({ params }: Props) {
  const collection = resourceCollection((await params).collection);
  if (!collection) notFound();
  return <ResourceIndex collection={collection} />;
}
