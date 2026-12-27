import "./landing.css";
import Link from "next/link";
import { Logo } from "@/components/workspace/logo";
import { HeroBackground } from "./hero-background";
import { HeroInput } from "./hero-input";

export function Hero() {
  return (
    <section
      data-hero
      className="hero-paper relative flex min-h-svh flex-col overflow-hidden bg-[#fbfbfb]"
    >
      <HeroBackground />
      <div aria-hidden="true" className="hero-haze hero-reveal absolute inset-0" />
      <header className="hero-reveal relative flex items-center justify-between px-6 py-5 text-lg">
        <span className="flex items-center gap-1.5 font-medium">
          <Logo />
          Polyschema
        </span>
        <nav className="flex items-center gap-1 rounded-lg border border-foreground/10 bg-white/60 p-1 text-base shadow-sm backdrop-blur-md">
          <a href="#features" className="rounded-md px-3 py-1.5 hover:bg-foreground/5">
            Features
          </a>
          <Link href="/canvas" className="rounded-md px-3 py-1.5 hover:bg-foreground/5">
            Open canvas
          </Link>
        </nav>
      </header>
      <div className="relative flex flex-1 flex-col items-center justify-center px-5 pb-24 text-center">
        <h1 className="hero-reveal text-[clamp(2.75rem,7.2vw,5.5rem)] leading-[1.02] font-light tracking-[-0.055em]">
          <span data-particle-text className="block whitespace-nowrap">
            one schema.
          </span>
          <span data-particle-text className="block whitespace-nowrap">
            every form.
          </span>
        </h1>
        <p className="hero-reveal mt-5 mb-9 max-w-md text-[1.1875rem] leading-relaxed text-balance text-foreground/65">
          Paste your database schema and watch it become Prisma, Drizzle and SQLAlchemy.
        </p>
        <div className="hero-reveal flex w-full justify-center">
          <HeroInput />
        </div>
      </div>
    </section>
  );
}
