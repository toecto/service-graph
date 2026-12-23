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

Auto layout runs asynchronously. Use `await graph.autoLayout()` before reading updated positions. A dedicated Web Worker uses the same local script. If the host disallows workers, the calculation runs on the main thread and may temporarily delay input.

When embedding the library, pass the parsed configuration as the optional fourth argument to `new ServiceGraph(root, nodes, initial, config)`. The host can set `document.title = graph.title`. Missing or invalid values retain the defaults. The built-in icon stays visible if the image fails to load.

## Navigation

- Click the padlock beside Save or press K to toggle **Locked**. Cards, server groups and open comments stay in place. Display modes, removal and Auto layout are disabled. You can still pan, zoom, select items, read comments and use search. Adding a new card from search or a connector unlocks the desktop automatically. Visiting an existing card keeps it locked. Click Save to include the current lock state in the link.

- Search with / or the search box. Use the arrow keys and Enter to choose a result.
- Focus global search to open the catalog. Type to narrow the inventory or clear the query to show all nodes matching the active filters. Click outside or press Escape to dismiss it. Toggle Group by subsystem to switch between grouped and flat results. Select an On table result to center its existing card without changing the zoom.
- The server name appears in a colored strip above its cards. Drag the strip to move that group. Hold Shift, Ctrl or Cmd and click the strip to add the group to your selection. Repeat to deselect the group. Cards on the same server share a region at any distance if the combined rectangle stays clear of cards on other or unknown servers. Lines and notes do not block merging. Cards with no server have no region.
- Click **Auto layout** (four squares beside Select area) to arrange the desktop. With no selection, the first click groups all cards by server, places open comments near their connections and fits the result on screen. With a selection, only selected cards move. Other cards, open comments, selection and camera stay fixed. Selecting only comments leaves the desktop unchanged. The first two consecutive runs each have an 850 ms search budget. From the third run onward, each run has up to two seconds. Click again or press L to continue from the best positions. A small clock above the button indicates work in progress. Further requests queue while it runs. Other desktop actions cancel pending work and reset the consecutive run count. The search can swap servers and rearrange entire flows. It stops early after three passes without improvement. Auto layout places servers first, then arranges their cards to face connected peers. It favors fewer crossings over a smaller desktop. A server region can grow wider so connected ports line up horizontally. The final pass aligns nearby rows and columns within and across servers and evens out gaps where the routes allow it. When a single link joins two flows, Auto layout also tries stacking them to reduce empty space. Click Save to share the new positions. Regions are reconstructed from the positions when opening a link.
- External systems use orange labels and tinted headers. Hover over a truncated server name to see it in full. The type field selects the header icon, a cube for service or a terminal for process.
- Click the Sort by label above the results to cycle fields. Use the adjacent arrow to reverse the order.
- Cards added from search or a connector prefer free space in their server region. Placement checks all directions and balances desktop growth against connection crossings, port alignment and camera movement. Existing cards stay in place. The camera moves only when needed. All recognized links to cards on the desktop appear automatically. Lines try to leave a small gap around unrelated server regions, including their headers. In crowded areas they can pass behind cards to avoid extra crossings or dense bundles.
- Comment icons keep their screen size and relative position on the line during zoom. Click a comment icon to open a preview or the full text for short notes. Use the down arrow to expand, minus to return to the preview, and × to close. Double-clicking the text toggles the preview when available. Drag the note to move it. A dashed line points to its connection.
- Hover over a connector for 200 ms to inspect it. Adding cards preserves zoom.
- Drag the background to pan without losing your selection. Click empty space to clear it. Use the wheel to zoom. Panning and zooming preserve the routes and positions of connection markers. Click the zoom percentage to frame all cards and open notes.
- Click Select area beside the zoom controls and drag a rectangle. The tool turns off after selecting cards and stays active after an empty selection. Press Escape or click the tool again to cancel.
- Click a card or open note to select it alone. Shift, Ctrl or Cmd toggles membership. Drag a selected item to move the group. Shift-drag the background to extend the selection.
- Use Select all, Ctrl+A or Cmd+A to select everything. The trash button or Delete removes selected cards from the desktop and collapses selected notes to icons.
- Double-click a header to cycle states. The state button cycles through connectors, details and the compact view. The document icon stays in the header. Click a connector to select the cards reached through its links, including proxy hops. The starting card stays unselected.
- Click Save, then the copy icon beside the link. Click outside the panel or press Escape to dismiss it. Only Save updates the URL. The link restores card and note positions and states, protocol filter, grouping and sort order against the same inventory. The desktop fits the current window on opening. Panning and zooming do not affect the saved link. Selection and search text are temporary. The theme stays in a local cookie.

## Keyboard shortcuts

Hover over a tool for 200 ms or focus it with the keyboard to see its name and shortcut. Letter shortcuts use physical key positions, including with a Cyrillic keyboard layout. Shortcuts are inactive in text fields and catalog controls.

| Key | Action |
| --- | --- |
| A | Toggle area selection |
| L | Run or continue Auto layout |
| K | Lock or unlock the desktop |
| F | Fit all cards and notes |
| + or − | Zoom in or out |
| T | Switch theme |
| / | Focus search |
| Ctrl+A or Cmd+A | Select all |
| Ctrl+S or Cmd+S | Save and show the link |
| Delete or Backspace | Remove selection |
| Escape | Dismiss the active panel, cancel area selection or clear selection |

## Data

See the [services.jsonl format guide](SERVICES_FORMAT.md) for field definitions, matching rules, proxy routes and file exchange examples. The [demo inventory](demo/services.jsonl) contains the complete fixture.

Pass the raw JSON Lines text to the constructor. Each node is identified by its server and node name. Use the same spelling across reports. Use only sanitized sample data. Call ServiceGraph.inventory(text) to inspect nodes, edges and diagnostics without rendering the desktop.

## Compact desktop links

Save writes a `#sg2=` fragment using the browser's Compression Streams API and Base64URL. Opening a link requires a browser with DecompressionStream support and access to the same inventory. The browser handles the entire operation locally.

Links contain stable numeric references for cards and open comments. Reordering reports does not change these references. Renaming a node or changing its server changes its reference. Renaming a connector affects comments on its connections. Unknown references are skipped. Horizontal coordinates round to whole units and vertical coordinates to half units.

Only the current link format and JSON Lines inventory are supported. Earlier links and malformed fragments open the initial layout. Compression does not provide confidentiality.
