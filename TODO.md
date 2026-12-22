# Development backlog

## Current iteration

- [x] Build the searchable desktop and compact card states.
- [x] Resolve address prefixes, file masks and explicit proxy routes.
- [x] Show connection diagnostics, flow arrows and transport colors.
- [x] Persist the desktop in the URL and the theme in a cookie.
- [x] Provide a fictional 100-node commerce snapshot and demo.
- [ ] Owner review of the acceptance scenarios in SPECIFICATION.md.

## Deferred

- [ ] Explore a rotating 3D overview with connectivity-based clustering.

## Desktop and catalog changes

- [x] Add a compact search field in the upper-left corner of the desktop. Search only cards already on the desktop, including those outside the current viewport. Keep this separate from the global inventory search.
- [x] Dismiss open search suggestions when the user clicks the desktop background.

- [x] Use English for the entire interface and all project files. Translate existing labels, placeholders, tooltips, diagnostics, accessibility text and errors. Set the demo page language to English. Keep code comments, documentation and sample data in English.

- [x] Keep a documentation link icon visible in the header in all three card states. If the URL is missing, show a disabled icon with a tooltip explaining why.

- [x] Always show connector details after a 200 ms hover delay, regardless of zoom, card state or match status, wherever a connector is visible. Include name, address, inferred protocol, role, direction, payload or masks, matched nodes and diagnostics. Keep the tooltip readable at screen scale and within the viewport.

- [x] Add a button beside the search field to open a searchable catalog of all services and processes. Support independent sorting and grouping.
  - Sorting options: name, server, subsystem, connection count and unresolved connector count, ascending or descending.
  - Grouping options: none, subsystem, server, node type or internal/external status. Allow groups to collapse.
  - Preserve the search query when opening the catalog. Mark nodes already on the desktop and allow adding a node or locating its existing card.

- [x] In every card state, place the server and short subsystem label on the top row, with controls on the right. Place the node name below, spanning the full card width. Wrap long names without widening the card.

- [x] Add a short subsystem name (`subsystem`) to node properties and display it in every card state.

- [x] Replace separate card state controls with one button that cycles through compact, expanded, full and back to compact.
- [x] Preserve the camera position and zoom when adding visible nodes through search or connector traversal.
- [x] When a new card falls outside the viewport, pan to it over 500 ms with acceleration. Preserve zoom throughout. Pan just enough to reveal partially visible cards.

## Toolbar and search


- [x] Replace the info icon on the card state button with a downward chevron for opening full details. Keep the existing state cycle.

- [x] Refine the application toolbar. Align controls to a common height and group the count and actions on the right with consistent spacing.
- [x] Remove the catalog button and replace global search suggestions with the catalog. Open it on global search focus, including via the slash shortcut. Show all nodes for an empty query and filter the catalog as the user types, respecting active filters, sorting and grouping. Keep desktop search separate.

## Unified catalog


- [x] Distinguish external systems consistently in every card state and in catalog results, including the flat list. Use the existing node-level external flag so mixed subsystems remain accurate. Use a violet subsystem label, a tinted header and an arrow in both themes. Keep connector colors reserved for protocols.

- [x] Replace the grouping dropdown with a "Group by subsystem" toggle. When enabled, group results by subsystem. When disabled, show a flat list. Preserve the active sort order in both modes.

- [x] Remove the Show filter from the catalog. Include both placed and unplaced nodes in search results. Keep protocol filtering, sorting and grouping.
- [x] Label placed nodes "On table" instead of offering Add. Clicking one centers the camera on its existing card, even if already visible, without changing zoom or creating a duplicate.
- [x] Remove the separate Find on desktop field from the upper-left corner. Use the global catalog to locate placed cards.

## Routing and catalog controls


- [x] Route overlapping connections along separate paths with a visible gap between parallel segments. Keep direction arrows distinct, including opposite and bidirectional links. Recalculate paths when cards move or change state. Check the case of Web Store above Cart Service with both HTTP and Live cart connections visible.

- [x] Fix the Protocol dropdown arrow. Center the chevron vertically, give it a consistent right inset and reserve space so the selected text cannot overlap it.

- [x] Replace the Sort by dropdown with a clickable text label directly above the catalog results. Display the active sort field and place a separate direction icon immediately beside it to reverse the order.

## Smooth connections

- [x] Restore the original smooth Bézier curves. Separate only horizontal segments that overlap along the same line, moving their arrows with them. Preserve all other curves, vertical runs and ordinary crossings. This supersedes the broader routing changes above.

## External systems and connection crossings


- [x] Replace violet external-system styling with dark orange on cards and in catalog results. Remove the external arrow and retain color as the visual indicator in both themes. Keep the documentation icon and connector colors unchanged.
- [x] Keep server names on one line, truncate with an ellipsis when space is limited and show the full value on hover. Keep header controls visible. Reference case: Bank Adapter.

- [x] Allow tighter Bézier bends when the default route passes behind a card. Route the horizontal segment through the available gap between facing card edges, keeping the arrow visible. Preserve unobstructed curves. Reference case: Order Service above Alert Router, from Status to Status check.

- [x] At crossings of same-color connections, choose a consistent drawing order. Keep the upper curve continuous and add narrow canvas-colored strokes on both sides at the crossing to visually interrupt the lower line. Preserve the original paths and leave different-color crossings unchanged. Support both themes.

## Service headers and subtle crossings


- [x] Make same-color crossings much subtler. Narrow the separation and only slightly fade the lower stroke instead of hiding it completely. Keep the upper stroke continuous and leave different-color crossings unchanged.

- [x] Use dark blue headers for internal service cards in all three states. Preserve orange headers for external nodes and the existing header color for internal processes. Use a corresponding blue tint in the light theme.

## Branding and catalog placement


- [x] When adding a new node from search, prefer the nearest free space to the viewport center. Consider all directions, avoid existing cards and floating controls, and keep the camera still when the card fits. If no visible slot fits, choose a nearby free position requiring the least panning at the current zoom. Avoid placing cards below a distant stack.

- [x] Add a separate demo/config.json for the top-left application title and icon. Use title and icon fields, with a local image path relative to the demo page. Preserve the default Service Graph title and built-in icon if configuration or the image is unavailable.

- [x] Darken card shadows in the light theme to improve contrast against the desktop. Preserve dark theme shadows.

## JSON Lines and comments


- [x] Show a small circular comment icon on the connection line as soon as it appears. No hover required. Clicking cycles short comments between icon and full text. For longer comments, cycle through icon, preview, full text and back to icon. End the preview at the first sentence boundary or after five words, whichever comes first. Add an ellipsis only when text is omitted. Skip the preview if it would show the full comment.

- [x] Attach each standalone comment record to the exact line between two named connectors. Identify both nodes and both connectors. Keep comments off other lines sharing either endpoint. Resolve after matching the full inventory, retain multiple comments per line and flag unresolved references without creating connections.
- [x] Evaluate (server, nodeName) as a replacement for nodeId across all record types. Confirm that reports share these values and define how to handle missing servers and duplicate names on one server.

- [x] Emit each connector as a separate flat JSON Lines record with record, server, nodeName and name. Use the connector name as the unique key within its node. Omit connectorId. Keep node properties in separate rows and preserve address-based matching between nodes.
- [x] Represent each proxy route as a separate record with record set to "proxy", server, nodeName, from and to. Resolve from and to by connector name within that node after all rows have been read.

- [x] Support a JSON Lines inventory assembled by concatenating independent reports. Merge non-adjacent records for the same node before matching connections. Define identity, duplicate handling, conflict diagnostics and migration of the demo and format guide during review.

## Discussion

Record new change requests here.
