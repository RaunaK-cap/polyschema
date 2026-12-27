import { CodeBlock, CodeBlockContent, CodeBlockLine } from "@/components/ui/code-block";
import { highlightCode } from "@/lib/highlighter";
import { convert } from "@/lib/schema/convert";
import type { TargetId } from "@/lib/schema/types";

const SOURCE = `CREATE TABLE posts (
  id serial PRIMARY KEY,
  title varchar(200) NOT NULL,
  body text,
  published boolean NOT NULL
);`;

/** Cuts the imports and setup, leaving the table itself. */
const START: Record<TargetId, string> = {
  prisma: "model ",
  drizzle: "export const ",
  sqlalchemy: "class Posts",
};

const FEATURES = [
  {
    title: "See how it connects",
    text: "Every table and relation is drawn on an endless canvas you can pan, zoom and rearrange.",
  },
  {
    title: "Know what will break",
    text: "Missing indexes, unsupported types and migration steps are listed next to the code they affect.",
  },
  {
    title: "Ask about one card",
    text: "Pick a table or an ORM on the canvas and ask about its problems, relations or columns.",
  },
  {
    title: "Take the code with you",
    text: "Copy any version, or export it as a file that's ready for your project.",
  },
];

async function Sample({
  label,
  code,
  language,
}: {
  label: string;
  code: string;
  language: string;
}) {
  // The same code always gives the same colours, so highlight it once.
  "use cache";
  const lines = (await highlightCode(code, language)) ?? code.split("\n");
  return (
    <figure className="flex min-w-0 flex-col gap-2.5">
      <figcaption className="text-lg font-medium">{label}</figcaption>
      <CodeBlock className="flex-1 rounded-xl bg-background text-base">
        <CodeBlockContent aria-label={`${label} code`} className="p-4 text-[0.8125rem]">
          {lines.map((line, index) => (
            <CodeBlockLine key={index}>{line}</CodeBlockLine>
          ))}
        </CodeBlockContent>
      </CodeBlock>
    </figure>
  );
}

export function Features() {
  // Real converter output, so this page can't promise something the app doesn't do.
  const { outputs } = convert(SOURCE, "sql");
  return (
    <section
      id="features"
      className="flex min-h-svh scroll-mt-0 flex-col justify-center gap-14 border-t bg-sidebar px-6 py-24"
    >
      <div className="mx-auto w-full max-w-6xl">
        <h2 className="max-w-2xl font-display text-[clamp(2.25rem,4.6vw,3.75rem)] leading-none font-medium tracking-[-0.02em] text-balance">
          paste it once. read it everywhere.
        </h2>
        <p className="mt-4 max-w-lg text-[1.1875rem] leading-relaxed text-foreground/65">
          This is one SQL table, converted by the same code the canvas uses.
        </p>
      </div>
      <div className="mx-auto grid w-full max-w-6xl gap-5 lg:grid-cols-2">
        <Sample label="Your SQL" code={SOURCE} language="sql" />
        {outputs.map((output) => (
          <Sample
            key={output.target}
            label={output.label}
            code={output.code.slice(output.code.indexOf(START[output.target])).trim()}
            language={output.language}
          />
        ))}
      </div>
      <dl className="mx-auto grid w-full max-w-6xl gap-x-8 gap-y-8 border-t pt-10 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((feature) => (
          <div key={feature.title}>
            <dt className="text-lg font-medium">{feature.title}</dt>
            <dd className="mt-1.5 text-[1.0625rem] leading-relaxed text-foreground/65">
              {feature.text}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
