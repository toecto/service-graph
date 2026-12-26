# Report parsers

Write all parsers in Python using only the standard library. Every parser reads its inputs without modifying them. Write only UTF-8 [JSON Lines](../SERVICES_FORMAT.md) to standard output. Send help, warnings and errors to standard error. Never create output files, temporary files or caches in a parser. Never redirect output onto an input file.

## nginx

Use Python 3.9 or later. No packages, network access or nginx installation are required.

```sh
python3 parsers/nginx.py --server edge.example
python3 parsers/nginx.py --root ./sample --config nginx.conf --server edge.example --name Gateway
```

| Option | Default | Purpose |
| --- | --- | --- |
| --root | /etc/nginx/ | Base for relative config and include paths |
| --config | nginx.conf | Entry file, absolute or relative to the root |
| --server | empty string | Graph server identity for this installation |
| --name | nginx | Prefix for generated node names |

Supply a stable server name for wildcard and loopback matching in the graph. The parser never discovers the local machine name. Use trusted, sanitized input. Absolute include paths are read as written, even outside the root. Nested include masks expand in sorted order. Missing literal includes, include cycles and syntax errors abort the report.

The parser accepts HTTP and stream contexts and standalone HTTP server blocks. TCP and UDP bindings are separate. Numeric port ranges expand into individual listeners. Unix sockets retain the unix: prefix. It groups virtual servers by listen interface and port before generating addresses. A single site uses the interface address even with several names. Wildcard bindings produce 0.0.0.0. A loopback binding can keep an explicit localhost name. Shared bindings use each site's declared names. The ssl flag selects HTTPS. Default ports are omitted.

Each HTTP server block produces one node. Its name combines the prefix, sorted interfaces and numeric port/protocol pairs, for example `nginx 0.0.0.0 80:http,443:https`. A site sharing a socket adds its sorted server names. Remaining collisions receive a numeric suffix such as `#2` in configuration order.

Listener names use the location expression including any modifier. For multiple origins the parser prefixes the protocol, for example `https /api/`. When several origins use the same protocol, their full origins distinguish them. Clients and proxy references are scoped to a single node.

HTTP client names omit the scheme unless distinct destinations would share the same name. In that case both retain their schemes. File clients use their paths. A client whose name matches a listener gets a leading `→ `. Proxy rows refer to the resulting names. These naming rules leave addresses unchanged.

Each source is an absolute file path. Nodes use the server declaration, listeners and proxy rows use the public location, and clients use the first directive that supplied their destination. Review paths before sharing a report.

Public locations produce dual listeners. Proxy targets, root and alias directories and try_files candidates produce dual clients. Identical destinations share one client. Proxy records connect each entrance to its possible destinations. Named locations and locations marked internal never produce public listeners. A final try_files URI or named location is followed within its virtual server. A status code ends the search. A bare ./ check without a configured directory adds no destination.

### Routing and variables

- An upstream group expands into its configured members, including backup members and excluding down members. No DNS queries or health checks are performed.
- A proxy_pass without a URI keeps the known request path. An explicit URI replaces that prefix. The report also extracts FastCGI, gRPC, uWSGI, SCGI and Memcached destinations. Unix sockets are local to the physical server.
- Internal routing covers try_files, auth_request, mirror, error_page, index and rewrite. Return redirects are represented by possible destination URLs. An external redirect is a client-side navigation represented as a graph route.
- The parser expands named and braced references, set assignments, map and geo tables, known request fields and available captures. Unknown map or geo keys can produce several possible destinations. The response variable $upstream_addr is approximated by the configured peers for error_page redirects.
- Static equality, inequality and regular expression conditions can select a branch. If a condition depends on request data, the report may contain both branches. Unknown destination variables remain visible and produce a warning on standard error.
- The optional nginx field on a listener carries virtual host and location selection rules. The graph applies these before following proxy records. Default servers require a known destination server. No DNS aliases are created.

### Limits

This is a static inventory. It cannot observe request bodies, live DNS, file existence, upstream responses or arbitrary URI suffixes. A prefix serves as a sample URI. Regex locations without a concrete URI cannot supply arbitrary captures. Python and JavaScript regular expressions support a subset of nginx PCRE syntax. Nested rewrite and location rules can differ from live nginx execution. The parser stops at redirect cycles or ten hops and rejects expressions with more than 1024 distinct expansions. Use trusted configurations and reports. Review addresses and source paths for sensitive data before sharing.

Run the synthetic checks from the repository root.

```sh
python3 tests/test_nginx.py
```

The optional graph integration checks also require Node.js.

```sh
node --test tests/nginx-inventory.test.js tests/matching.test.js
```
