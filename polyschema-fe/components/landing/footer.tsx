import Link from "next/link";
import { Logo } from "@/components/workspace/logo";

export function Footer() {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-4 border-t px-6 py-8 text-base">
      <span className="flex items-center gap-1.5 font-medium">
        <Logo />
        Polyschema
        <span className="ml-2 font-normal text-foreground/60">One schema, every ORM</span>
      </span>
      <nav className="flex gap-5 text-foreground/65">
        <a href="#features" className="hover:text-foreground">
          Features
        </a>
        <Link href="/canvas" className="hover:text-foreground">
          Open canvas
        </Link>
      </nav>
    </footer>
  );
}
