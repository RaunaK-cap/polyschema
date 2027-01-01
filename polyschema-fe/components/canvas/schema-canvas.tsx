"use client";

import "@xyflow/react/dist/style.css";
import * as React from "react";
import {
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type FitViewOptions,
  type ReactFlowInstance,
} from "@xyflow/react";
import { ChevronUpIcon } from "lucide-react";
import { DitherButton } from "@/components/dither-button";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { OutputItems } from "@/components/workspace/output-items";
import type { Conversion } from "@/lib/schema/types";
import { FRAME_ID, layout, outputId, type CanvasNode, type RelationEdge } from "./layout";
import { nodeTypes } from "./nodes";
import { edgeTypes } from "./relation-line";

/** Leaves room at the top and bottom for the buttons, and on the left for the controls. */
const FIT: FitViewOptions = {
  padding: { top: "56px", right: "32px", bottom: "72px", left: "64px" },
  maxZoom: 1.1,
};
/** Below this the tables are too small to read. */
const READABLE = 0.62;

/** Opens on the diagram: all of it if that stays readable, or else its top left. */
function openOnSchema(flow: ReactFlowInstance<CanvasNode, RelationEdge>, page: HTMLElement) {
  const frame = flow.getNode(FRAME_ID);
  if (!frame?.width || !frame.height) return;
  const { clientWidth, clientHeight } = page;
  const width = clientWidth - 96;
  const height = clientHeight - 128;
  const fit = Math.min(width / frame.width, height / frame.height);
  const zoom = Math.max(READABLE, Math.min(1.1, fit));
  void flow.setViewport({
    zoom,
    x: 64 + Math.max(0, (width - frame.width * zoom) / 2),
    y: 56 + Math.max(0, (height - frame.height * zoom) / 2),
  });
}

const miniMapColor = (node: CanvasNode) =>
  node.type === "table"
    ? node.data.color
    : node.type === "frame" || node.type === "heading"
      ? "transparent"
      : "var(--muted-foreground)";

export function SchemaCanvas({
  conversion,
  busy,
  onTryExample,
}: {
  conversion?: Conversion;
  /** The AI is still working on a reply. */
  busy: boolean;
  onTryExample: () => void;
}) {
  const pageRef = React.useRef<HTMLDivElement>(null);
  const initial = React.useMemo(
    () => (conversion ? layout(conversion) : { nodes: [], edges: [] }),
    [conversion]
  );

  return (
    <ReactFlowProvider>
      <ReactFlow<CanvasNode, RelationEdge>
        ref={pageRef}
        defaultNodes={initial.nodes}
        defaultEdges={initial.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={(flow) => {
          if (pageRef.current) openOnSchema(flow, pageRef.current);
        }}
        minZoom={0.05}
        maxZoom={2}
        panOnScroll
        nodesConnectable={false}
        // Otherwise a selected table lifts its lines over the text of other tables.
        elevateNodesOnSelect={false}
        deleteKeyCode={null}
        proOptions={{ hideAttribution: true }}
      >
        <UpdateCode nodes={initial.nodes} />
        <Background gap={20} size={1.2} />
        {conversion ? (
          <>
            <Controls showInteractive={false} />
            <MiniMap<CanvasNode>
              pannable
              zoomable
              nodeColor={miniMapColor}
              nodeBorderRadius={12}
              aria-label="Overview of the canvas"
              className="overflow-hidden rounded-lg border max-lg:hidden"
              style={{ width: 168, height: 112 }}
            />
            <JumpBar conversion={conversion} />
          </>
        ) : (
          <Panel position="top-center" className="inset-y-0 m-0! flex items-center">
            <div className="flex flex-col items-center gap-3 text-center">
              <div>
                <p className="text-base font-medium">
                  {busy ? "Working on it" : "Your schema will appear here"}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground/70">
                  {busy
                    ? "You can follow along in the chat."
                    : "Tables, relations, and the code for six ORMs and databases."}
                </p>
              </div>
              {!busy && <DitherButton onClick={onTryExample}>Try an example</DitherButton>}
            </div>
          </Panel>
        )}
      </ReactFlow>
    </ReactFlowProvider>
  );
}

/** Puts new code on the canvas, and leaves the tables where the user dragged them. */
function UpdateCode({ nodes }: { nodes: CanvasNode[] }) {
  const { setNodes } = useReactFlow<CanvasNode, RelationEdge>();
  React.useEffect(() => {
    setNodes((shown) => {
      const byId = new Map(shown.map((node) => [node.id, node]));
      return nodes.map((node) => {
        const old = byId.get(node.id);
        if (!old) return node;
        return node.type === "code" || node.type === "heading"
          ? ({ ...old, ...node } as CanvasNode)
          : old;
      });
    });
  }, [nodes, setNodes]);
  return null;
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
      <Button variant="ghost" size="xs" onClick={() => jump([FRAME_ID])}>
        Your schema
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="xs" />}>
          Code
          <ChevronUpIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="center" className="w-40">
          <OutputItems
            outputs={conversion.outputs}
            onPick={(output) => jump([outputId(output.target)])}
          />
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant="ghost" size="xs" onClick={() => jump()}>
        Everything
      </Button>
    </Panel>
  );
}
