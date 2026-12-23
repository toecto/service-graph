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

## Area selection

- [x] Add a separate bottom toolbar with a Select area tool using the current frame icon. Highlight it while active. Drag on the desktop to select cards with a rectangle without holding Shift. Return to normal navigation after a nonempty selection. Keep the tool active after an empty selection.
- [x] Replace the frame icon on the existing Fit all control with the text "Fit". Preserve its behavior.

## Desktop controls and saved links

- [x] A plain click on a card selects it alone, even if it was part of a selection. Shift, Ctrl and Command toggle individual cards. Preserve group movement when dragging an already selected card.
- [x] Remove individual card close buttons. Move selection removal to a persistent trash button beside Select area. Disable it when nothing is selected. Remove redundant floating removal controls. Keep keyboard selection and deletion.
- [x] Show only comment text in expanded notes. Remove extra fields such as source from the display. Scale open notes with the graph and let them behave like cards. Support mixed group dragging and selection. Collapse removed notes to icons.
- [x] Remove Fit and make the zoom percentage fit the entire desktop instead of resetting to 100%.
- [x] Replace Clear in the header with Save. Only update the URL on explicit save. Open a small dialog containing the current desktop link and a Copy link action. Restore saved cards, positions, states and comment layout. Include catalog filters, grouping and sort order. Keep theme in a cookie.

## Link sharing and comment controls

- [x] Show a compact popover beside Save with the desktop link and a copy button on one row. Close it automatically when the user clicks the desktop.
- [x] Give every open comment a close button that returns it to its circular icon. Show a separate down arrow or minus button only when the preview differs from the full text. Toggle between preview and full text without closing the comment.
- [x] Route connection lines around open comment bounds where possible. Recalculate routes when comments open, move, resize or close.

## Compact links

- [x] When compacting desktop links, support only the new link format. Remove legacy key handling. Keep the current JSON Lines inventory format without compatibility code for earlier file formats.
- [x] Use stable node and connection references, rounded coordinates, native deflate compression and Base64URL.

## Server regions and automatic layout

- [x] Derive server regions from visible card positions. Give even a single card a region. Merge nearby cards on the same server and split distant clusters. Allow overlapping regions and draw larger regions underneath smaller ones.
- [x] Use a stable color derived from the server name, a theme-compatible tinted background and a slightly lighter border. Move the server name from each card to a full-width region header. Dragging the header moves only the cards in that cluster at drag start, leaving other clusters on the same server in place.
- [x] Add an Auto layout button to the bottom toolbar. Group visible cards by server, arrange cards within each group and arrange the groups on the desktop. Favor short connections, fewer crossings and compact spacing. Limit the operation to one second for the target inventory of about 100 nodes.
- [x] Keep unknown servers ungrouped. Favor left-to-right connections, reposition comments, fit the result and derive regions without additional link data.

## Server-first layout and catalog placement

- [x] Prioritize fewer connection crossings over shorter links and a smaller desktop at both layout stages. Allow extra spacing and longer routes when they reduce crossings. Use link length and overall footprint as tie-breakers.
- [x] Group visible cards by server and estimate each group's footprint without fixing internal positions. Optimize the server layout first using connections between groups. Then arrange cards inside each group using both internal connections and the directions of external peers in the resulting layout. Favor positions near the group edges facing those peers.
- [x] Charge the same crossing cost for all color combinations. Refine both levels using connector offsets.
- [x] Apply the layout cost and server grouping when placing a new search result. Preserve existing positions and zoom.

## Direct connections and stable comment anchors

- [x] Prefer wider server regions and direct left-to-right links over compact stacks that require return loops. Allow vertical offsets within a region to align connected ports, including ports on collapsed cards. In the five-card demo, place API Gateway to the left of Order Service, aligned with Orders API. Keep Payment Service to the right at Charge height. Allow Warehouse Sync above the gateway and Shipping Service below Payment Service. Preserve the priority of avoiding crossings and card obstructions.

- [x] Keep collapsed comment icons anchored to the same point along their connection during zoom. Preserve the current screen size and avoid switching sides of the arrow or jumping between candidate positions as scale changes.

## Server merging, connection routing and traversal

- [x] Merge cards on the same server at any distance if the combined region would not cover a card from another or unknown server. Recheck the combined bounds as groups grow or move. Connection lines and comments do not block merging.

- [x] Prefer a clear rounded detour around cards and server headers when a connection would disappear behind blocks. For example, route Supplier Portal to Inventory Service above both server regions. Check nearby corridors for congestion. If a third parallel detour would create a crowded bundle and no clear alternative is available, allow the original path behind cards.

- [x] When a connector is clicked, select only the cards reached by traversal. Exclude the card whose connector was clicked.

## Balanced additions and local server placement

- [x] Use the 12-card checkout and exchange desktop as an Auto layout regression case. Try widening checkout-01 together with local adjustments to adjacent servers. Place API Gateway left of Order Service and align it with Orders API instead of routing a return loop.
- [x] Let Auto layout move individual server regions into free space between layers. Try placing exchange-04 below exchange-03 and closer to exchange-01, shortening Backup Worker's link to ERP Import without adding crossings or covering other cards.

- [x] Use the same placement search for catalog additions and connector traversal. Evaluate free slots in all directions. Prefer joining the card's own server region without covering foreign cards. Consider connector alignment, crossings, camera movement and balanced growth around the current desktop center. Avoid repeatedly extending the bottom edge. Keep existing items fixed and preserve zoom.

## Flow layout and selection

- [x] Compare side-by-side and vertically stacked layouts for dense subgraphs joined by a single connection. In the 12-card example, place the order flow above the exchange flow, leaving a clear route from Order Service to File Storage. Preserve left-to-right flow within each cluster.
- [x] Try staggered positions inside exchange-01. Put Accounting Sync above and left of ERP Import and File Storage above and right of it. Order the external inputs vertically to match the receiving ports on ERP Import. Evaluate crossings, blocked paths and viewport fit before choosing the result.

- [x] Shift, Ctrl or Command plus click on a server header adds all cards in that region to the selection. If the region is fully selected, toggle it off. Preserve other selected items.
- [x] Preserve selection while panning the desktop. Clear it only on a plain background click after distinguishing a click from a drag.

- [x] Try intermediate gap widths and vertical shifts when closing empty columns. Check whether a short detour can preserve readability. In the 12-card example, avoid keeping the entire empty column just because the smallest gap would route Order Service through Customs Export.
- [x] Allow individual cards to move diagonally within a server region, expanding the region if useful. In exchange-01, evaluate shifting the upper-right File Storage card up and right to separate its connections from the cards below.

- [x] Straighten nearly horizontal connections after flow placement. Preserve exact connector heights across Save and reload.

## Partial and repeated layout

- [x] Move only selected cards while preserving fixed obstacles, selection and camera.
- [x] Continue optimization on repeated clicks with different spacing and search order.
- [x] Favor smooth paths and keep angular detours available.
- [x] Check the 22-card example, overlapping selections, open notes and larger desktops across ten rounds.

## Iterative layout and shortcuts

- [x] Run multiple passes and stop early after three unchanged passes.
- [x] Continue with a persistent round counter and bounded candidate history.
- [x] Swap server groups and evaluate larger changes to flow orientation and ordering.
- [x] Vary spacing, preserve server groups and align ports during partial and repeated layout.
- [x] Reposition notes after full layout improvements and draw only the final arrangement.
- [x] Exclude pan and zoom from saved links and fit the desktop on restore.
- [x] Add tool shortcuts and display them on hover.

- [x] Show compact tooltips with only the tool name and platform-specific shortcut keycaps separated by 20 px.

- [x] Separate overlapping server regions during layout and shift lower cards together to shorten long return paths.
- [x] Try routes with clearance around unrelated server regions before falling back to card and header avoidance.

## Alignment and layout feedback

- [x] Align server and card rows and columns, preserve straight connections and even out neighboring gaps.
- [x] Try moving adjacent cards together, shorten long feeder runs, open steep connections and clear blocked paths.
- [x] Increase the search budget from 850 ms to 2 seconds starting with the third consecutive request.
- [x] Show an animated clock above the button without dimming the canvas. Queue repeat requests and cancel stale work.

## Camera and locked desktops

- [x] Keep route geometry and crossing calculations independent of pan and zoom.
- [x] Save and restore the lock flag. Disable movement, state changes, removal and automatic layout while locked.
- [x] Automatically unlock when search or traversal adds a new card. Preserve the lock when navigating existing cards.

## Discussion
