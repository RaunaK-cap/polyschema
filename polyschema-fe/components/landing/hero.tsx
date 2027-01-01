import { Logo } from "@/components/workspace/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { CanvasLink } from "./canvas-link";
import { HeroBackground } from "./hero-background";
import { HeroInput } from "./hero-input";

export function Hero() {
  return (
    <section
      data-hero
      className="relative flex min-h-svh flex-col overflow-hidden"
    >
      <HeroBackground />
      <div aria-hidden="true" className="hero-haze hero-reveal absolute inset-0" />
      <header className="hero-reveal relative flex items-center justify-between px-6 py-5 text-lg">
        <span className="flex items-center gap-1.5 font-medium">
          <Logo />
          Polyschema
        </span>
        <nav className="flex items-center gap-5 text-base">
          <ThemeToggle className="-mr-2 text-foreground/70" />
          <a href="#features" className="text-foreground/70 transition-colors hover:text-foreground">
            Features
          </a>
          <CanvasLink className="text-foreground/70 transition-colors hover:text-foreground" />
        </nav>
      </header>
      <div className="relative flex flex-1 flex-col items-center justify-center px-5 pb-24 text-center">
        <h1 className="hero-reveal font-display text-[clamp(3.5rem,8vw,6.5rem)] leading-[0.95] font-medium tracking-[-0.02em]">
          <span data-particle-text className="block whitespace-nowrap">
            one schema.
          </span>
          <span data-particle-text className="block whitespace-nowrap">
            every form.
          </span>
        </h1>
        <p className="hero-reveal mt-4 mb-8 max-w-sm text-[0.9375rem] leading-relaxed text-balance text-foreground/55">
          Paste your database schema and watch it become Prisma, Drizzle, Convex, SQLAlchemy and Rust.
        </p>
        <div className="hero-reveal flex w-full justify-center">
          <HeroInput />
        </div>
      </div>
    </section>
  );
}
