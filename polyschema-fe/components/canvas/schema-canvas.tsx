"use client";

import "@xyflow/react/dist/style.css";
import * as React from "react";
import {
  Background,
  Controls,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type FitViewOptions,
} from "@xyflow/react";
import { DitherButton } from "@/components/dither-button";
import { Button } from "@/components/ui/button";
import type { Conversion } from "@/lib/schema/types";
import { FRAME_ID, layout, outputId, type CanvasNode } from "./layout";
import { nodeTypes } from "./nodes";

/** Leaves room at the top and bottom for the buttons, and on the left for the controls. */
const FIT: FitViewOptions = {
  padding: { top: "56px", right: "32px", bottom: "72px", left: "64px" },
  maxZoom: 1,
};

export function SchemaCanvas({
  conversion,
  onTryExample,
}: {
  conversion?: Conversion;
  onTryExample: () => void;
}) {
  const initial = React.useMemo(
    () => (conversion ? layout(conversion) : { nodes: [], edges: [] }),
    [conversion]
  );

  return (
    <ReactFlowProvider>
      <ReactFlow<CanvasNode>
        defaultNodes={initial.nodes}
        defaultEdges={initial.edges}
        nodeTypes={nodeTypes}
        fitView={Boolean(conversion)}
        fitViewOptions={FIT}
        minZoom={0.05}
        maxZoom={2}
        panOnScroll
        nodesConnectable={false}
        // Otherwise a selected table lifts its lines over the text of other tables.
        elevateNodesOnSelect={false}
        deleteKeyCode={null}
        forceColorMode="light"
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={20} size={1.2} />
        {conversion ? (
          <>
            <Controls showInteractive={false} />
            <JumpBar conversion={conversion} />
          </>
        ) : (
          <Panel position="top-center" className="inset-y-0 m-0! flex items-center">
            <div className="flex flex-col items-center gap-3 text-center">
              <div>
                <p className="text-base font-medium">Your schema will appear here</p>
                <p className="mt-0.5 text-xs text-muted-foreground/70">
                  Tables, relations, and the Prisma, Drizzle and SQLAlchemy versions.
                </p>
              </div>
              <DitherButton onClick={onTryExample}>Try an example</DitherButton>
            </div>
          </Panel>
        )}
      </ReactFlow>
    </ReactFlowProvider>
  );
}

/** Moves the canvas to one part, since everything at once is small. */
function JumpBar({ conversion }: { conversion: Conversion }) {
  const { fitView } = useReactFlow();
  const jump = (ids?: string[]) =>
    void fitView({ ...FIT, nodes: ids?.map((id) => ({ id })), duration: 400 });

  return (
    <Panel
      position="bottom-center"
      className="flex gap-0.5 rounded-lg border bg-background p-1 shadow-xs"
    >
      <Button variant="ghost" size="xs" onClick={() => jump()}>
        Everything
      </Button>
      <Button variant="ghost" size="xs" onClick={() => jump([FRAME_ID])}>
        Your schema
      </Button>
      {conversion.outputs.map((output) => (
        <Button
          key={output.target}
          variant="ghost"
          size="xs"
          onClick={() => jump([outputId(output.target)])}
        >
          {output.label}
        </Button>
      ))}
    </Panel>
  );
}
