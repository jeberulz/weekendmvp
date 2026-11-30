import { ResourceIndex, resourceMetadata } from "./resource-index";

const title = "Resources for Weekend Builders";
const description = "AI tools, MCP servers, guides and skills to validate an idea, build your MVP and find your first customers.";

export const metadata = resourceMetadata(title, description, "/resources");

export default function ResourcesPage() {
  return <ResourceIndex />;
}
