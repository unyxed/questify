import type { formats } from "@questify/core";
import { Fragment, useState, type ReactNode } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { VIEWS } from "./registry";
import { ViewPlaceholder } from "./view-placeholder";

type Node = formats.PaneNode;

/** Lets a screen supply the real content of a view; return undefined to keep the placeholder. */
export type RenderView = (id: string) => ReactNode | undefined;

function View({ id, renderView }: { id: string; renderView: RenderView | undefined }) {
  return <>{renderView?.(id) ?? <ViewPlaceholder id={id} />}</>;
}

function Tabs(props: {
  views: readonly string[];
  active: string | undefined;
  renderView: RenderView | undefined;
}) {
  const { views, active, renderView } = props;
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
        <View id={current} renderView={renderView} />
      </div>
    </div>
  );
}

function PaneNode({ node, renderView }: { node: Node; renderView: RenderView | undefined }) {
  if (node.type === "view") {
    return (
      <div className="pane">
        <View id={node.id} renderView={renderView} />
      </div>
    );
  }
  if (node.type === "tabs") {
    return (
      <div className="pane">
        <Tabs views={node.views} active={node.active} renderView={renderView} />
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
            <PaneNode node={child} renderView={renderView} />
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
export function PaneGrid(props: {
  layoutName: string;
  root: Node;
  renderView?: RenderView | undefined;
}) {
  const { layoutName, root, renderView } = props;
  return (
    <div className="panegrid">
      <PaneNode key={`${layoutName}:${JSON.stringify(root)}`} node={root} renderView={renderView} />
    </div>
  );
}
