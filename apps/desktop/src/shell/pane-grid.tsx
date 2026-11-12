import type { formats } from "@questify/core";
import { Fragment, useState } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { ViewPlaceholder } from "./view-placeholder";
import { VIEWS } from "./registry";

type Node = formats.PaneNode;

function Tabs({ views, active }: { views: readonly string[]; active: string | undefined }) {
  const [current, setCurrent] = useState(active ?? views[0] ?? "");
  return (
    <div className="tabs">
      <div className="tablist" role="tablist">
        {views.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={current === id}
            aria-controls={`panel-${id}`}
            className="tab"
            onClick={() => {
              setCurrent(id);
            }}
          >
            {VIEWS[id]?.title ?? id}
          </button>
        ))}
      </div>
      <div
        className="tabpanel"
        role="tabpanel"
        id={`panel-${current}`}
        aria-labelledby={`tab-${current}`}
      >
        <ViewPlaceholder id={current} />
      </div>
    </div>
  );
}

function PaneNode({ node }: { node: Node }) {
  if (node.type === "view") {
    return (
      <div className="pane">
        <ViewPlaceholder id={node.id} />
      </div>
    );
  }
  if (node.type === "tabs") {
    return (
      <div className="pane">
        <Tabs views={node.views} active={node.active} />
      </div>
    );
  }
  return (
    <Group orientation={node.direction === "row" ? "horizontal" : "vertical"} className="split">
      {node.children.map((child, i) => (
        <Fragment key={i}>
          {i > 0 ? <Separator className="separator" /> : null}
          <Panel
            defaultSize={node.sizes?.[i] === undefined ? undefined : String(node.sizes[i])}
            minSize="10"
            className="panel"
          >
            <PaneNode node={child} />
          </Panel>
        </Fragment>
      ))}
    </Group>
  );
}

/**
 * Renders the layout's pane tree. Dividers drag, accept arrow keys, and reset on double-click.
 * The key makes a changed layout file rebuild the grid with its new sizes.
 */
export function PaneGrid({ layoutName, root }: { layoutName: string; root: Node }) {
  return (
    <div className="panegrid">
      <PaneNode key={`${layoutName}:${JSON.stringify(root)}`} node={root} />
    </div>
  );
}
