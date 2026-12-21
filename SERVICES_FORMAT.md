# services.json format

Use this guide to generate a service inventory for Service Graph. The [demo inventory](demo/services.json) contains 100 fictional nodes. The demo loads `demo/services.json` on page load. Branding belongs in [config.json](demo/config.json).

## Start with two connected nodes

Write a UTF-8 JSON array with one object per service or process. Use double quotes and omit comments and trailing commas. The library derives links from connectors. No separate edge list is needed.

```json
[
  {
    "id": "web-store",
    "name": "Web Store",
    "type": "service",
    "subsystem": "Checkout",
    "server": "checkout-01",
    "external": false,
    "folder": "/apps/checkout/web-store",
    "documentation": "https://docs.example/web-store",
    "description": "Displays recent orders.",
    "connectors": [
      {
        "id": "list",
        "name": "List orders",
        "role": "client",
        "direction": "out",
        "address": "https://orders.example/api/list/",
        "data": "OrderQuery"
      }
    ]
  },
  {
    "id": "orders",
    "name": "Order Service",
    "type": "service",
    "subsystem": "Checkout",
    "server": "checkout-02",
    "connectors": [
      {
        "id": "api",
        "name": "Orders API",
        "role": "listener",
        "direction": "in",
        "address": "https://orders.example/api/"
      }
    ]
  }
]
```

The client requests a path under the listener's API prefix. Search for **Web Store** and click **List orders** to open **Order Service**. Both cards must be on the desktop for the line to appear.

## Node fields

| Field | JSON type | Generator guidance |
| --- | --- | --- |
| `id` | string or number | Required, unique across the array. Prefer stable nonempty strings. Missing, null or duplicate IDs prevent loading. Saved layouts use these IDs. |
| `name` | string | Display name. Defaults to the ID. |
| `type` | string | Supply exactly one of `service` or `process`. |
| `subsystem` | string | Optional short catalog group. Defaults to Unassigned. |
| `external` | boolean | Optional. Use `true` for an external system. Omission means internal. |
| `server` | string | Optional display and search value. It is never prepended to addresses. |
| `folder` | string | Optional deployment folder. Use a connector to describe file exchange. |
| `documentation` | string | Optional absolute HTTP or HTTPS link. Omit it to disable the documentation icon. |
| `description` | string | Optional searchable plain text. |
| `connectors` | array | Optional. Omit or use `[]` for a node with no known connectors. |

## Connector fields

| Field | JSON type | Generator guidance |
| --- | --- | --- |
| `id` | string | Give each connector a unique ID within its node. Required for targets referenced by `forwardTo`. |
| `name` | string | Short label. Defaults to the address when available. |
| `role` | string | `client` on the right, `listener` or `proxy` on the left. |
| `direction` | string | Payload flow relative to this node. Use `in` for receiving, `out` for sending or `both` for two-way exchange. |
| `address` | string | Endpoint or shared folder. An empty or omitted value produces a missing-address warning. |
| `data` | string or string array | Optional payload names. On file transports these act as patterns when `masks` is absent. |
| `masks` | string array | Optional filename patterns. Takes precedence over `data`, even for an empty array. |
| `forwardTo` | string array | For a proxy entrance, list one or more exit connector IDs on the same node. |

Role determines the side of the card. Direction determines the arrow. For example, a downloader is a client with direction `in`, while the server that provides the file is a listener with direction `out`. Use one connector with `both` for a bidirectional interface.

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

## Route a request through a gateway

In the first example, change the Web Store client address to `https://shop.example/orders/list/`. Append the following node to the array, leaving the Order Service listener unchanged.

```json
{
  "id": "gateway",
  "name": "API Gateway",
  "type": "service",
  "connectors": [
    {
      "id": "public-orders",
      "name": "Public orders",
      "role": "proxy",
      "direction": "in",
      "address": "https://shop.example/orders/",
      "forwardTo": ["orders-exit"]
    },
    {
      "id": "orders-exit",
      "name": "Forward orders",
      "role": "client",
      "direction": "out",
      "address": "https://orders.example/api/list/"
    }
  ]
}
```

Clicking **List orders** now opens the compact gateway and the expanded Order Service. The entrance references a local connector ID. The exit's address determines the downstream match. Each entrance can have its own routes. The library also follows these routes in reverse.

## Exchange files through storage

The following array is a standalone example. A process writes files to a folder and another process downloads them over SFTP. The storage node connects its two listeners through an explicit route.

```json
[
  {
    "id": "export",
    "name": "Order Export",
    "type": "process",
    "connectors": [
      {"id": "write", "name": "Write orders", "role": "client", "direction": "out", "address": "/exchange/orders/", "masks": ["orders-*.xml", "daily-??.csv"]}
    ]
  },
  {
    "id": "storage",
    "name": "File Storage",
    "type": "service",
    "connectors": [
      {"id": "upload", "name": "Uploads", "role": "proxy", "direction": "in", "address": "/exchange/orders/", "forwardTo": ["download"]},
      {"id": "download", "name": "Downloads", "role": "listener", "direction": "out", "address": "sftp://files.example/orders/", "masks": ["orders-*.xml", "daily-??.csv"]}
    ]
  },
  {
    "id": "import",
    "name": "Order Import",
    "type": "process",
    "connectors": [
      {"id": "read", "name": "Read orders", "role": "client", "direction": "in", "address": "sftp://files.example/orders/", "masks": ["orders-*.xml"]}
    ]
  }
]
```

Use the folder alone in `address`. Put file names or patterns in `masks`. A star matches zero or more characters. A question mark matches one character. Matching is case-sensitive. One overlapping pair of patterns is enough. An empty pattern list on either side allows every filename. Matching runs independently on each side of a proxy.

For Windows paths, escape each backslash in JSON, for example `"C:\\exchange\\orders"`.

## Diagnostics and safe export

| Indicator | Meaning |
| --- | --- |
| `!` | Missing address, missing proxy exit or invalid local exit reference. |
| `?` | No compatible peer in the inventory. Check role, direction, normalized path and file masks. |
| `⚠` with a count | Multiple matching connectors. Inspect all candidates. Shared listeners can legitimately have several clients. |

Hover over a connector to inspect the matches. Missing peers do not prevent other nodes from loading.

Use fictional or sanitized values in shared files. Omit credentials, tokens, personal information and private infrastructure details. Raw addresses can appear in the interface, and node IDs appear in saved URLs. The demo reads `services.json` directly and does not automatically load ignored local files.
