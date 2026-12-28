import type { ReactNode } from "react";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import type { Output } from "@/lib/schema/types";

/** Menu items for every version, under the language each belongs to. */
export function OutputItems({
  outputs,
  onPick,
  children,
}: {
  outputs: Output[];
  onPick: (output: Output) => void;
  children?: (output: Output) => ReactNode;
}) {
  return [...Map.groupBy(outputs, (output) => output.group)].map(([group, items]) => (
    <DropdownMenuGroup key={group}>
      <DropdownMenuLabel>{group}</DropdownMenuLabel>
      {items.map((output) => (
        <DropdownMenuItem key={output.target} onClick={() => onPick(output)}>
          {output.label}
          {children?.(output)}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  ));
}
