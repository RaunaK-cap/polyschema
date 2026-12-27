"use client";

import { DownloadIcon } from "lucide-react";
import { DitherButton } from "@/components/dither-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Output } from "@/lib/schema/types";

function download({ code, filename }: Output) {
  const url = URL.createObjectURL(new Blob([code], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function ExportMenu({ outputs }: { outputs: Output[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<DitherButton />}>Export</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {outputs.map((output) => (
          <DropdownMenuItem key={output.target} onClick={() => download(output)}>
            <DownloadIcon />
            {output.label}
            <span className="ml-auto text-xs text-muted-foreground">{output.filename}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
