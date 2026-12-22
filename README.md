# Service Graph

Serve the repository over local HTTP and open the demo directory. The demo reads its own services.jsonl snapshot. No package installation or build step is required.

For embedding, give the host element a height and load the stylesheet and classic script.

```html
<link rel="stylesheet" href="src/service-graph.css">
<div id="graph" style="height: 100vh"></div>
<script src="src/service-graph.js"></script>
<script>
  fetch('demo/services.jsonl').then(response => response.text()).then(nodes => {
    const graph = new ServiceGraph(document.querySelector('#graph'), nodes, [
      [ServiceGraph.nodeKey('checkout-01', 'Order Service'), 0, 0, 1]
    ])
  })
</script>
```

The optional initial rows contain the node key, x, y and state (0 compact, 1 expanded, 2 full). A valid compact link takes priority. Await `graph.ready` before accessing a restored desktop. Use one instance per page. Call graph.destroy() before removing the host.

## Branding

Edit `demo/config.json` and reload the demo. The title appears in the toolbar and the browser tab. The icon is a local SVG or PNG path relative to the HTML page.

```json
{
  "title": "Service Graph",
  "icon": "assets/logo.svg"
}
```

When embedding the library, pass the parsed configuration as the optional fourth argument to `new ServiceGraph(root, nodes, initial, config)`. The host can set `document.title = graph.title`. Missing or invalid values retain the defaults. The built-in icon stays visible if the image fails to load.

## Navigation

- Search with / or the search box. Use the arrow keys and Enter to choose a result.
- Focus global search to open the catalog. Type to narrow the inventory or clear the query to show all nodes matching the active filters. Click outside or press Escape to dismiss it. Toggle Group by subsystem to switch between grouped and flat results. Select an On table result to center its existing card without changing the zoom.
- The server name appears in a colored strip above its cards. Drag the strip to move that group. Hold Shift, Ctrl or Cmd and click the strip to add the group to your selection. Repeat to deselect the group. Cards on the same server share a region at any distance if the combined rectangle stays clear of cards on other or unknown servers. Lines and notes do not block merging. Cards with no server have no region.
- Click **Auto layout** (four squares beside Select area) to group all visible cards by server, place open comments near their connections and fit the result on screen. Auto layout places servers first, then arranges their cards to face connected peers. It favors fewer crossings over a smaller desktop. A server region can grow wider so connected ports line up horizontally. When a single link joins two flows, Auto layout also tries stacking them to reduce empty space. Click Save to share the new positions. Regions are reconstructed from the positions when opening a link.
- External systems use orange labels and tinted headers. Hover over a truncated server name to see it in full. The type field selects the header icon, a cube for service or a terminal for process.
- Click the Sort by label above the results to cycle fields. Use the adjacent arrow to reverse the order.
- Cards added from search or a connector prefer free space in their server region. Placement checks all directions and balances desktop growth against connection crossings, port alignment and camera movement. Existing cards stay in place. The camera moves only when needed. All recognized links to cards on the desktop appear automatically. Lines try to go around cards and server headers. In crowded areas they can pass behind cards to avoid extra crossings or dense bundles.
- Comment icons keep their screen size and relative position on the line during zoom. Click a comment icon to open a preview or the full text for short notes. Use the down arrow to expand, minus to return to the preview, and × to close. Double-clicking the text toggles the preview when available. Drag the note to move it. A dashed line points to its connection.
- Hover over a connector for 200 ms to inspect it. Adding cards preserves zoom.
- Drag the background to pan without losing your selection. Click empty space to clear it. Use the wheel to zoom. Click the zoom percentage to frame all cards and open notes.
- Click Select area beside the zoom controls and drag a rectangle. The tool turns off after selecting cards and stays active after an empty selection. Press Escape or click the tool again to cancel.
- Click a card or open note to select it alone. Shift, Ctrl or Cmd toggles membership. Drag a selected item to move the group. Shift-drag the background to extend the selection.
- Use Select all, Ctrl+A or Cmd+A to select everything. The trash button or Delete removes selected cards from the desktop and collapses selected notes to icons.
- Double-click a header to cycle states. The state button cycles through connectors, details and the compact view. The document icon stays in the header. Click a connector to select the cards reached through its links, including proxy hops. The starting card stays unselected.
- Click Save, then the copy icon beside the link. Click outside the panel or press Escape to dismiss it. Only Save updates the URL. The link restores the camera, card and note positions and states, protocol filter, grouping and sort order against the same inventory. Selection and search text are temporary. The theme stays in a local cookie.

## Data

See the [services.jsonl format guide](SERVICES_FORMAT.md) for field definitions, matching rules, proxy routes and file exchange examples. The [demo inventory](demo/services.jsonl) contains the complete fixture.

Pass the raw JSON Lines text to the constructor. Each node is identified by its server and node name. Use the same spelling across reports. Use only sanitized sample data. Call ServiceGraph.inventory(text) to inspect nodes, edges and diagnostics without rendering the desktop.

## Compact desktop links

Save writes a `#sg2=` fragment using the browser's Compression Streams API and Base64URL. Opening a link requires a browser with DecompressionStream support and access to the same inventory. The browser handles the entire operation locally.

Links contain stable numeric references for cards and open comments. Reordering reports does not change these references. Renaming a node or changing its server changes its reference. Renaming a connector affects comments on its connections. Unknown references are skipped. Coordinates round to whole units and zoom to three decimal places.

Only the current link format and JSON Lines inventory are supported. Earlier links and malformed fragments open the initial layout. Compression does not provide confidentiality.
