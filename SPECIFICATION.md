# Service Graph application specification

## Purpose and scope

An engineer starts with a JSON Lines snapshot of a distributed application and investigates how requests, files and messages travel between services and processes. The initial release provides a searchable two-dimensional desktop. The 3D overview and automatic clustering are deferred. The application never edits the snapshot.

Use English for the interface and all project files. Use plain browser JavaScript, HTML cards, SVG edges and a separate stylesheet. No framework, build step, remote assets, analytics or external API calls are required. The host supplies the snapshot. Documentation links open only on explicit user action. Keep project examples fictional.

## Branding

Load optional branding from demo/config.json alongside the inventory. Apply a nonempty title to the header and demo tab. Accept a local SVG or PNG icon relative to the page. If configuration or image loading fails, retain the default title or built-in logo as appropriate. Host pages may supply equivalent settings directly.

## Snapshot and connection discovery

- Assemble non-adjacent node and connector rows by server and nodeName, using an empty string for unknown servers. Merge duplicate values and combine masks. Retain the first conflicting nonempty property and report the line and optional source. Skip malformed lines. Follow [the format guide](SERVICES_FORMAT.md).
- Each node has a name, short subsystem label, server, folder, documentation link, description, type (service or process), optional external flag and connectors. Missing descriptive values must not prevent rendering.
- A connector has a unique local name, address, optional data or file masks, role (listener or client) and direction (in, out or both). Role determines placement. Listeners and proxy entrances appear on the left, clients on the right. Direction determines the arrow relative to the node. A bidirectional connector appears once.
- Infer transport from the address. Differentiate HTTP(S), folders, sockets, SFTP/FTP, database connections and queues with consistent colors. Unknown schemes get a neutral fallback.
- Compare client endpoints with listener or proxy endpoints that can exchange data in compatible directions. Compare the complete address first and allow a listener path prefix at a segment boundary. Keep all valid alternatives, including broader matches alongside exact matches. Do not merge distinct hosts or schemes. Ignore URL query and fragment for routing.
- On file transports, compare every pair of masks. An overlap in any pair allows a match. Support literal names, * and ? wildcards. Missing masks leave the address unrestricted. Non-file data describes the payload.
- Resolve connections against the entire snapshot independently of desktop visibility. Flag ambiguous matches and distinguish missing addresses, unknown producers and unknown consumers. Show diagnostics on the connector and expose details on hover. A warning never suppresses a candidate.
- Each proxy row pairs two local connector names after all connectors have been collected. Continue along the corresponding route, including in reverse, without following unrelated routes on that node. Keep intermediate proxies compact and expand every final destination. Terminate cycles and tolerate broken references. File storage can relay files between a writer and multiple readers.

## Connection comments

Resolve comment rows against exact endpoint pairs in either order after address matching. Report missing connections without creating them. Show a circular button as soon as the line is visible. Group notes on the same line and show their count. Keep the button readable at any zoom. Click the icon to open the note. Always offer a close button. Only show the down arrow to expand or minus to preview when the two views differ. Stop the preview at the first sentence boundary or five words and add an ellipsis only if truncated. Skip preview when all notes fit. Show only comment text. Open notes scale with the desktop and support selection and group movement with cards. Connect each open note to its line with a dashed leader. Removing a note collapses it to its icon. Recompute routes when notes move, change size, open or close. Preserve unobstructed curves. For obstructed paths try rounded detours around notes and cards, retaining the original curve if no clear route is found.

## Desktop behavior

1. Search the complete inventory by name, subsystem, server, connector name, description or connector address. Focus an existing card or place a new result in free space in any direction. Measure its rendered dimensions and exclude occupied areas and floating controls. Prefer visible placements near connected peers and the center. When no visible slot fits, minimize camera displacement without changing zoom. If a card is too large to fit, prioritize its top-left corner. Never duplicate a node.
2. Compact cards show the subsystem and server above the full-width wrapping name. Keep a documentation icon in the top row in every state and disable it when no valid link is available. One button cycles through compact, expanded and full, then returns to compact. A downward chevron opens full details from the expanded state. Expanded cards add connectors. Full cards also display node metadata, documentation and connector details. Allow moving and changing the state of each card independently.
3. Activating a connector opens its peers on the corresponding side. Stack alternatives without covering existing cards. Automatically draw every discovered connection between visible nodes. Retain connections to compact cards. Indicate flow and transport.
4. Support canvas panning, pointer-centered zoom, fitting the graph, individual and group selection, dragging, select all, and removal using Delete or the bottom toolbar trash button. Disable the button for an empty selection. A plain click selects one item. Shift, Ctrl or Command toggles membership. Dragging a selected item preserves the group. Removing cards leaves the inventory searchable.
5. Update the URL fragment only on Save. Show a compact nonmodal panel below Save with a selectable link and copy icon on one row. Dismiss it on outside click or Escape. Include visible IDs, world coordinates, card and open note states, camera, catalog protocol, grouping and sort settings. Resolve notes by endpoint pair regardless of order. Keep search text and selection temporary and theme in a cookie. Recompute edges when restoring. Ignore stale IDs and recover from malformed state. An explicitly empty desktop must remain empty on reload.
6. Default to a dark theme. Remember a light or dark preference in a cookie. In light mode, use a stronger shadow on cards than on the floating controls to separate cards from the desktop.

## Compact link format

Use only JSON Lines for inventory input. Compute 48-bit references from the upper bits of FNV-1a 64 over UTF-8 keys. Use the server and node name for a card and an unordered pair of named endpoints for a connection. Reject ambiguous references within either index. Do not store the inventory, connector list or comment text in a link.

Encode the camera offsets, zoom in thousandths, card rows, open comment rows and catalog settings as a JSON array. Each row contains the numeric reference, rounded x and y coordinates and display mode. Compress UTF-8 JSON with deflate, then use unpadded Base64URL after `#sg2=`. Limit decoded data to 1 MiB. Only restore the current format. Fall back to the initial layout for older or invalid links.

## Area selection

Place a separate frame-icon button beside the zoom toolbar. Clicking the zoom percentage fits all cards and open notes. Show a crosshair and highlight the area button while active. Dragging selects intersecting cards and open notes without moving them. Return to navigation after a nonempty selection. An empty selection leaves the tool active. Escape or a second click cancels the mode. Keep Shift selection available independently.

## Navigation and inspection

- Focusing global search or pressing / opens the catalog directly below the field. Filter results as the query changes. An empty query preserves the selected filters, sorting and grouping. Dismiss on outside click or Escape. The Group by subsystem switch defaults to on. Groups collapse independently. Turning the switch off produces a flat list. Sort by name, server, subsystem, connection count or issue count in either direction. Place the current sort field directly above the results. Clicking its label cycles through the fields. An adjacent arrow reverses the order. Keep the chosen sort when toggling grouping. Filter by transport.
- Use one catalog for the full inventory, including placed cards. Offer Add only for unplaced nodes. Mark placed nodes On table. Selecting one highlights and centers its existing card over 500 ms at the current zoom, even if already visible.
- Use dark blue internal service headers in dark mode and a pale blue tint in light mode. Internal processes retain the neutral header. Show internal subsystem labels in teal. Use an orange label without an arrow for each node marked external, including in mixed groups, flat results and every card state. Use dark orange external card headers in the dark theme and a light orange tint in the light theme. Keep server names on one line with ellipsis overflow and expose the full name on hover. Preserve transport colors.
- Preserve zoom during search and traversal. Keep the camera still when new cards fit. Explicit navigation to an existing card always centers it. If a new card extends beyond the viewport, pan just enough to reveal it with a 500 ms ease-in and ease-out animation. When destinations cannot fit together at the current scale, prioritize the last destination. Direct manipulation interrupts the animation.
- Show connector details after 200 ms of hover at a fixed screen scale. Include the endpoint name, address, inferred protocol, role, direction, available data or masks, peers and any warnings. Apply this behavior even to unresolved endpoints.

## Connection routing

Use smooth cubic Bézier curves with fixed connector anchors. Only separate horizontal runs that overlap on the same line. Keep the first run in place and offset the others in 10 screen-pixel steps. Move direction arrows with their respective runs. When a returning curve would pass behind either endpoint card, move its horizontal run into the free vertical gap between the two cards. At same-color crossings keep the later connection continuous and reduce the lower stroke opacity by 25% in a narrow region around the crossing. Preserve shared endpoints and different-color crossings. Recalculate on layout and scale changes. Use Web Store above Cart Service as a visual reference.

## Acceptance scenarios

Use a fictional commerce snapshot with 100 distinct nodes. Trace an order through a gateway, inspect a service using web, queue and file connections, follow a storage relay to multiple consumers, and inspect incomplete and ambiguous endpoints. Check that repeated traversal preserves unique cards and that reopening a saved URL restores positions and states. Exercise both themes, group removal and an empty workspace. Manual acceptance is performed by the project owner.
