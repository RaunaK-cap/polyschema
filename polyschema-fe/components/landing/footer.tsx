import type { ReactNode } from "react";
import { Logo } from "@/components/workspace/logo";
import { ButterflyPile } from "./butterfly-pile";
import { CanvasLink } from "./canvas-link";

const LINK = "text-foreground/60 transition-colors hover:text-foreground";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-3 text-[0.6875rem] font-semibold tracking-wide text-primary uppercase">
        {title}
      </h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </div>
  );
}

function DocsLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <li>
      <a href={href} target="_blank" rel="noreferrer" className={LINK}>
        {children}
      </a>
    </li>
  );
}

export function Footer() {
  return (
    <footer className="relative min-h-[36rem] overflow-hidden border-t bg-white px-6 pt-12 pb-64 text-base sm:min-h-[34rem]">
      <ButterflyPile />
      <div className="relative mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-[1fr_1fr_auto_1fr_1fr]">
        <p className="col-span-2 flex items-center justify-center gap-1.5 text-[1.5rem] font-medium tracking-tight sm:order-3 sm:col-span-1 sm:self-start sm:px-10">
          <Logo />
          Polyschema
        </p>
        <div className="sm:order-1">
          <Column title="Product">
            <li>
              <a href="#features" className={LINK}>
                Features
              </a>
            </li>
            <li>
              <CanvasLink className={LINK} />
            </li>
            <li>
              <a href="#top" className={LINK}>
                Back to top
              </a>
            </li>
          </Column>
        </div>
        <div className="sm:order-2">
          <Column title="Reads">
            <DocsLink href="https://www.postgresql.org/docs/current/ddl.html">Postgres SQL</DocsLink>
            <DocsLink href="https://www.prisma.io/docs/orm/prisma-schema">Prisma schema</DocsLink>
          </Column>
        </div>
        <div className="sm:order-4 sm:justify-self-end">
          <Column title="Writes">
            <DocsLink href="https://www.prisma.io/docs">Prisma</DocsLink>
            <DocsLink href="https://orm.drizzle.team/docs/overview">Drizzle</DocsLink>
            <DocsLink href="https://docs.sqlalchemy.org/">SQLAlchemy</DocsLink>
          </Column>
        </div>
        <div className="sm:order-5 sm:justify-self-end">
          <Column title="Migrate with">
            <DocsLink href="https://www.prisma.io/docs/orm/prisma-migrate">Prisma Migrate</DocsLink>
            <DocsLink href="https://orm.drizzle.team/docs/kit-overview">Drizzle Kit</DocsLink>
            <DocsLink href="https://alembic.sqlalchemy.org/">Alembic</DocsLink>
          </Column>
        </div>
      </div>
    </footer>
  );
}
