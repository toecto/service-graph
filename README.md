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

The optional initial rows contain the node key, x, y and state (0 compact, 1 expanded, 2 full). The URL fragment takes priority. Use one instance per page. Call graph.destroy() before removing the host.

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
- External systems use orange labels and tinted headers. Hover over a truncated server name to see it in full. The type field selects the header icon, a cube for service or a terminal for process.
- Click the Sort by label above the results to cycle fields. Use the adjacent arrow to reverse the order.
- New catalog cards use free space near visible peers or the center. The camera moves only when needed. All recognized links to cards on the desktop appear automatically.
- Click a comment icon on a line to cycle through a preview, the full text and the collapsed icon. Short comments skip the preview.
- Hover over a connector for 200 ms to inspect it. Adding cards preserves zoom.
- Drag the background to pan. Use the wheel to zoom and the framing button to fit.
- Select multiple cards with Shift or drag a rectangle while holding Shift. Use Ctrl+A or Cmd+A inside the desktop to select all. Delete removes the selection.
- Double-click a header to cycle states. The state button cycles through connectors, details and the compact view. The document icon stays in the header. Click a connector to trace its links.
- Copy the address bar URL to keep the current view against the same dataset.

## Data

See the [services.jsonl format guide](SERVICES_FORMAT.md) for field definitions, matching rules, proxy routes and file exchange examples. The [demo inventory](demo/services.jsonl) contains the complete fixture.

Pass the raw JSON Lines text to the constructor. Each node is identified by its server and node name. Use the same spelling across reports. The URL fragment contains these values, so use only sanitized sample data. Call ServiceGraph.inventory(text) to inspect nodes, edges and diagnostics without rendering the desktop.
