"use client";

import { DitherButton } from "@/components/dither-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { OutputItems } from "./output-items";
import type { Output } from "@/lib/schema/types";

/** A download can't carry a folder. */
const baseName = (filename: string) => filename.split("/").at(-1)!;

function download({ code, filename }: Output) {
  const url = URL.createObjectURL(new Blob([code], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = baseName(filename);
  link.click();
  URL.revokeObjectURL(url);
}

export function ExportMenu({ outputs }: { outputs: Output[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<DitherButton disabled={outputs.some((output) => output.writing)} />}>Export</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <OutputItems outputs={outputs} onPick={download}>
          {({ filename }) => (
            <span className="ml-auto text-xs text-muted-foreground">{baseName(filename)}</span>
          )}
        </OutputItems>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
