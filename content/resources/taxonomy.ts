export const resourceCollections = {
  "ai-tools": {
    label: "AI Tools",
    singular: "AI Tool",
    description: "Choose software for prototyping, design and building your MVP.",
  },
  mcps: {
    label: "MCPs",
    singular: "MCP",
    description: "Connect your agent to the tools and services you build with.",
  },
  guides: {
    label: "Guides",
    singular: "Guide",
    description: "Practical workflows for validating an idea, building it and finding customers.",
  },
  skills: {
    label: "Skills",
    singular: "Skill",
    description: "Reusable agent playbooks for work you do more than once.",
  },
} as const;

export type ResourceCollection = keyof typeof resourceCollections;
export const resourceStages = ["Validate", "Build", "Launch"] as const;
export type ResourceStage = (typeof resourceStages)[number];

export const resourceCollectionKeys = Object.keys(resourceCollections) as ResourceCollection[];

export function resourceCollection(key: string): ResourceCollection | undefined {
  return resourceCollectionKeys.find((collection) => collection === key);
}
