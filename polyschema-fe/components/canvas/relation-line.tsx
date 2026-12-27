"use client";

import { memo } from "react";
import {
  BaseEdge,
  getSmoothStepPath,
  useNodesStore,
  type EdgeProps,
  type NodesStore,
} from "@xyflow/react";
import type { RelationEdge } from "./layout";

const selectedNodes = (state: NodesStore) =>
  state.nodes
    .filter((node) => node.selected && node.type === "table")
    .map((node) => node.id)
    .join(" ");

/** A line from a table to one that points at it, marked 1 and N at its ends. */
const RelationLine = memo(function RelationLine({
  source,
  target,
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
  style,
  data,
}: EdgeProps<RelationEdge>) {
  // Clicking a table brings its own lines forward and fades the others.
  const selected = useNodesStore(selectedNodes);
  const chosen = selected.split(" ");
  const mine = chosen.includes(source) || chosen.includes(target);
  const forward = targetX > sourceX;
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 14,
    centerX: forward && data ? targetX - data.turn : undefined,
  });
  return (
    <g
      className="transition-opacity duration-200"
      opacity={selected && !mine ? 0.12 : 1}
      fill={data?.color}
      fontSize="13"
      fontWeight="600"
    >
      <BaseEdge path={path} style={{ ...style, strokeWidth: selected && mine ? 3 : 1.8 }} />
      <text x={sourceX + 9} y={sourceY - 7}>
        1
      </text>
      <text x={targetX - 9} y={targetY - 7} textAnchor="end">
        {data?.many ? "N" : "1"}
      </text>
    </g>
  );
});

export const edgeTypes = { relation: RelationLine };
