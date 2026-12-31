import { fields } from "@keystatic/core";

const text = (label: string, multiline = false) =>
  fields.text({ label, multiline, validation: { isRequired: true } });

export const liveHubFields = {
  seoTitle: text("Search and social title"),
  seoDescription: text("Search and social description between workshops", true),
  hero: fields.object(
    {
      eyebrow: text("Series label"),
      title: text("Heading between workshops"),
      intro: text("Description between workshops", true),
      exercise: text("Live exercise", true),
    },
    { label: "Opening" },
  ),
  upcoming: fields.object(
    { eyebrow: text("Calendar heading") },
    { label: "Upcoming sessions" },
  ),
  sections: fields.blocks(
    {
      host: {
        label: "Host",
        schema: fields.object({ body: text("About the host", true) }),
      },
      pastSessions: {
        label: "Past sessions",
        schema: fields.object({ eyebrow: text("Replay heading") }),
      },
      faq: {
        label: "FAQ",
        schema: fields.object({
          title: text("Heading"),
          items: fields.array(
            fields.object({
              question: text("Question"),
              answer: text("Answer", true),
            }),
            {
              label: "Questions",
              validation: { length: { min: 1 } },
              itemLabel: (p) => p.fields.question.value,
            },
          ),
        }),
      },
    },
    {
      label: "Editorial sections · reorder",
      validation: { length: { min: 3, max: 3 } },
    },
  ),
  finalCta: fields.object(
    { title: text("Closing invitation") },
    { label: "Final signup" },
  ),
};
