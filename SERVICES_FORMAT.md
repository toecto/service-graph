# services.jsonl format

Each report emits one UTF-8 JSON object per physical line. Use double quotes and escape newlines inside strings as `\n`. Do not wrap the file in an array or put commas between lines. Terminate each report with a newline so it can be concatenated safely.

```sh
cat inventory.jsonl listeners.jsonl clients.jsonl routes.jsonl comments.jsonl > services.jsonl
```

The [demo inventory](demo/services.jsonl) contains 100 fictional nodes. The demo loads this file as text. Branding lives separately in [config.json](demo/config.json).

## Minimal example

Copy these five lines into one file. The comment comes before the endpoints. The last line adds a property to the first node.

```jsonl
{"record":"node","server":"checkout-01","nodeName":"Web Store","type":"service","source":"inventory"}
{"record":"comment","fromServer":"checkout-01","fromNode":"Web Store","fromConnector":"List orders","toServer":"checkout-02","toNode":"Order Service","toConnector":"Orders API","text":"Fetch the latest orders for the signed-in customer."}
{"record":"connector","server":"checkout-02","nodeName":"Order Service","name":"Orders API","role":"listener","direction":"in","address":"https://orders.example/api/","source":"listeners"}
{"record":"connector","server":"checkout-01","nodeName":"Web Store","name":"List orders","role":"client","direction":"out","address":"https://orders.example/api/list/","source":"clients"}
{"record":"node","server":"checkout-01","nodeName":"Web Store","subsystem":"Checkout","source":"catalog"}
```

Search for Web Store and click List orders. Order Service is available even without a node row. A circular comment button appears on the line.

## Identity and merging

- Every row requires `record`. The optional string `source` names the report for diagnostics and comment attribution.
- The node key is the pair `server` and `nodeName`. Repeat both on every row about that node. Names are case-sensitive and surrounding whitespace is trimmed. An omitted, null or blank server means the empty string. It never acts as a wildcard. Use a consistent server alias across reports.
- Two nodes with the same name on one server merge even if their folders differ. Give them distinct names to keep them separate. A connector name must be unique within its node. No numeric ID or connector ID is needed.
- Rows can occur anywhere. The loader assembles nodes and connectors, resolves proxy references, matches addresses and finally attaches comments. Identical properties merge. Missing, null and empty string values do not erase known data. For conflicting values the first nonempty value wins and the later row produces a warning. File masks are combined without duplicates.
- Blank lines are ignored. Invalid JSON, unknown record types, missing keys, conflicting properties and unresolved references produce diagnostics with a one-based line number. Open the warning count in the header or read `graph.diagnostics`. Other valid rows still load.

## Node properties

Use `"record":"node"` with `nodeName` and `server` plus any subset of these properties.

| Field | JSON type | Meaning |
| --- | --- | --- |
| `type` | string | `service` or `process` |
| `subsystem` | string | Short catalog group. Defaults to Unassigned. |
| `external` | boolean | Set to `true` for an external node. Defaults to internal. |
| `folder` | string | Deployment folder. Use a connector for file transfer. |
| `documentation` | string | Absolute HTTP or HTTPS documentation URL. |
| `description` | string | Searchable plain text. |

## Connector properties

Use `"record":"connector"` with `nodeName`, `server` and a nonempty `name`. Each row describes one endpoint. Several reports can contribute fields to that endpoint by repeating its name.

| Field | JSON type | Meaning |
| --- | --- | --- |
| `role` | string | `client` on the right or `listener` on the left. Define forwarding separately. |
| `direction` | string | `in` receives, `out` sends, `both` exchanges data in both directions. |
| `address` | string | Full endpoint or path. The node server is never prepended. |
| `data` | string or string array | Optional payload names. Used as file patterns when masks are omitted. |
| `masks` | string array | Optional filename patterns for file transports. |

Role determines placement. Direction controls the arrow relative to the node. A downloader is a client with direction `in`. A listener serving the download has direction `out`.

## How addresses match

1. Pair a client with a listener or proxy entrance in the same transport category. Their directions must be opposite or at least one must be `both`.
2. Compare normalized addresses. The endpoint must match the client exactly or be a prefix ending at a path boundary. For example, `/api` accepts `/api/list` and rejects `/apiv2`. All qualifying endpoints are kept, even when one is an exact match.
3. For web URLs, the scheme, host and nondefault port matter. The hostname is case-insensitive. Path case matters. Query strings and fragments are ignored for URLs with a host. Backslashes become forward slashes and trailing slashes are removed. Use the same address notation on both ends.
4. For folder and file-transfer connections, apply the filename rules below. Other payload names do not affect matching.

The library infers transport from the address. Supply a full URL for web endpoints. A bare path such as `/api/list` is classified as a folder.

| Category | Recognized forms |
| --- | --- |
| HTTP | `http://`, `https://` |
| Folder | `file:`, absolute paths, drive-letter paths and network shares |
| Socket | `tcp:`, `udp:`, `ws:`, `wss:`, `socket:` |
| File transfer | `sftp:`, `ftp:`, `ftps:` |
| Queue | `amqp:`, `amqps:`, `kafka:`, `mqtt:`, `queue:`, `rabbitmq:` |
| Database | `postgres:`, `postgresql:`, `mysql:`, `mongodb:`, `redis:`, `jdbc:`, `mssql:`, `sqlserver:`, `oracle:`, strings beginning with `Server=` or `Data Source=` |
| Other | Remaining address formats |

## Proxy routes

Use one `proxy` row per route. The fields `from` and `to` name two different connectors on the same node. Repeat the entrance name with different exits for fan-out. Duplicate routes are ignored. A proxy row neither creates endpoints nor replaces address matching.

```jsonl
{"record":"proxy","server":"edge-01","nodeName":"Gateway","from":"Public API","to":"Backend"}
{"record":"connector","server":"edge-01","nodeName":"Gateway","name":"Public API","role":"listener","direction":"in","address":"https://shop.example/orders/"}
{"record":"connector","server":"edge-01","nodeName":"Gateway","name":"Backend","role":"client","direction":"out","address":"https://orders.example/api/list/"}
```

Append these lines to the minimal example and change the Web Store address to `https://shop.example/orders/list/`. Traversal follows the named route through the compact gateway in either direction. Update the comment to reference one of the two new lines because the direct connection no longer exists.

## File exchange through storage

```jsonl
{"record":"connector","server":"jobs-01","nodeName":"Export","name":"Write","role":"client","direction":"out","address":"/exchange/orders","masks":["orders-*.xml","daily-??.csv"]}
{"record":"connector","server":"files-01","nodeName":"Storage","name":"Uploads","role":"listener","direction":"in","address":"/exchange/orders"}
{"record":"proxy","server":"files-01","nodeName":"Storage","from":"Uploads","to":"Downloads"}
{"record":"connector","server":"files-01","nodeName":"Storage","name":"Downloads","role":"listener","direction":"out","address":"sftp://files.example/orders/","masks":["orders-*.xml","daily-??.csv"]}
{"record":"connector","server":"jobs-02","nodeName":"Import","name":"Read","role":"client","direction":"in","address":"sftp://files.example/orders/","masks":["orders-*.xml"]}
```

A star matches zero or more characters. A question mark matches one character. One overlapping pair of case-sensitive patterns is enough. An empty mask list allows every filename. Each side of a storage route is matched independently. Escape Windows paths in JSON, for example `"C:\\exchange\\orders"`.

## Connection comments

Use `"record":"comment"`. Identify both endpoints with `fromServer`, `fromNode`, `fromConnector` and `toServer`, `toNode`, `toConnector`. Supply nonempty plain `text`. Server naming follows the same rules as for nodes. Reversing the two complete endpoints identifies the same line.

A comment never creates a connection. If a connector has several matches, only the specified pair receives the note. Multiple notes appear under one button with a count. Equal text from the same source is shown once. Click the icon to read the note. Long notes first show the first sentence or five words, whichever ends earlier. Use the down arrow to expand and minus to return to the preview. The close button returns the note to its icon. Only the text appears in the note.

## Connector diagnostics

Hover over a connector to inspect its status. A question mark usually means no compatible peer. An exclamation mark identifies missing addresses or broken proxy exits. A warning count indicates multiple matching endpoints. These are inventory observations and can occur even with a valid report.

Use synthetic or sanitized values. Never export credentials, tokens or private infrastructure details. Desktop links contain numeric references derived from node and connection identities. No additional ID fields are required. Files matching `*.local.jsonl` are ignored by Git and never loaded automatically.
