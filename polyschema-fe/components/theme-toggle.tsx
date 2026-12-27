"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toggleTheme } from "@/lib/theme";

export function ThemeToggle({ className }: { className?: string }) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Switch between light and dark"
      className={className}
      onClick={toggleTheme}
    >
      {/* CSS picks the icon, so the server doesn't need to know the theme. */}
      <MoonIcon className="dark:hidden" />
      <SunIcon className="not-dark:hidden" />
    </Button>
  );
}
