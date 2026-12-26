# Report parsers

Write all parsers in Python using only the standard library. Every parser reads its inputs without modifying them. Write only UTF-8 [JSON Lines](../SERVICES_FORMAT.md) to standard output. Send help, warnings and errors to standard error. Never create output files, temporary files or caches in a parser. Never redirect output onto an input file.

## Common command-line options

Only `--config` is required. A missing or empty path prints help and an example to standard error and exits with status 2 before reading the configuration. Use `--help` to print help and exit successfully. Both cases leave standard output empty.

| Option | Default | Purpose |
| --- | --- | --- |
| --config | Required | Entry file, absolute or relative to the working directory or explicit root |
| --root | Entry file directory | Base for relative includes. An explicit root also resolves a relative entry path. |
| --server | `socket.gethostname()` | Physical server identity. Override when analyzing a copied configuration. |
| --name | Parser name | Prefix for generated node names |

Run `python3 tests/test_parser_cli.py` from the repository root to verify the shared options.

## Optional mount table for nginx and Samba

Keep `_mounts.py` beside the parser when using `--fstab`. Supply a trusted mount table from the same machine as the service configuration. Relative table paths use the working directory or the explicit `--root`. The parsers never read the system mount table automatically or inspect live mount points.

```sh
python3 parsers/nginx.py --config /etc/nginx/nginx.conf --fstab /etc/fstab
python3 parsers/samba.py --config /etc/samba/smb.conf --fstab /etc/fstab
```

Both parsers put local paths in the listener's `comment`, one distinct path per line. Local paths produce no client or proxy. Without `--fstab`, all filesystem paths served by a listener are local. With a table, a remote mount produces a client and proxy, and the client comment retains the original path. One listener can have both local comments and remote routes.

An entry such as `//files.example/orders /mnt/orders cifs ro 0 0` changes a client for `/mnt/orders/archive` as follows.

| Field | Value |
| --- | --- |
| name | files.example/orders/archive |
| address | smb://files.example/orders/archive |
| comment | /mnt/orders/archive |

The longest mount point at a directory boundary wins. A nested local filesystem shadows a remote parent. Bind and recursive bind entries can point through other mounts. A cyclic bind keeps the local path and produces a warning. SMB and CIFS use `smb://`, NFS and NFS4 use `nfs://`, and SSHFS uses `sftp://`. Only absolute local client paths are translated. A name collision adds a numeric suffix while preserving each local path and proxy reference. Authentication options are omitted. A missing or invalid explicitly supplied table fails before JSONL output. The stunnel parser handles sockets and does not use this option.

Run `python3 tests/test_fstab.py` and `node --test tests/fstab-inventory.test.js` to check mount translation and graph import.

## nginx

Use Python 3.9 or later. No packages, network access or nginx installation are required.

```sh
python3 parsers/nginx.py --config /etc/nginx/nginx.conf
python3 parsers/nginx.py --root ./sample --config nginx.conf --server edge.example --name Gateway
```

Use trusted, sanitized input. Absolute include paths are read as written, even outside the root. Nested include masks expand in sorted order. Missing literal includes, include cycles and syntax errors abort the report.

The parser accepts HTTP and stream contexts and standalone HTTP server blocks. TCP and UDP bindings are separate. Numeric port ranges expand into individual listeners. Unix sockets retain the unix: prefix. It groups virtual servers by listen interface and port before generating addresses. A single site uses the interface address even with several names. Wildcard bindings produce 0.0.0.0. A loopback binding can keep an explicit localhost name. Shared bindings use each site's declared names. The ssl flag selects HTTPS. Default ports are omitted.

Each HTTP server block produces one node. Its name combines the prefix, sorted interfaces and numeric port/protocol pairs, for example `nginx 0.0.0.0 80:http,443:https`. A site sharing a socket adds its sorted server names. Remaining collisions receive a numeric suffix such as `#2` in configuration order.

Listener names use the location expression including any modifier. For multiple origins the parser prefixes the protocol, for example `https /api/`. When several origins use the same protocol, their full origins distinguish them. Clients and proxy references are scoped to a single node.

HTTP client names omit the scheme unless distinct destinations would share the same name. In that case both retain their schemes. Remote file client names omit the protocol. A client whose name matches a listener gets a leading `→ `. Proxy rows refer to the resulting names. These naming rules leave addresses unchanged.

Each source is an absolute file path. Nodes use the server declaration, listeners and proxy rows use the public location, and clients use the first directive that supplied their destination. Review paths before sharing a report.

Public locations produce dual listeners. Proxy targets produce dual clients. Paths from `root`, `alias` and `try_files` follow the mount table rules above. Identical destinations share one client. Proxy records connect each entrance to its possible destinations. Named locations and locations marked internal never produce public listeners. A final try_files URI or named location is followed within its virtual server. A status code ends the search. A bare ./ check without a configured directory adds no destination.

### Routing and variables

- An upstream group expands into its configured members, including backup members and excluding down members. No DNS queries or health checks are performed.
- A proxy_pass without a URI keeps the known request path. An explicit URI replaces that prefix. The report also extracts FastCGI, gRPC, uWSGI, SCGI and Memcached destinations. Unix sockets are local to the physical server.
- Internal routing covers `try_files` and `rewrite`. The parser ignores local and inherited `index` directives. Return redirects are represented by possible destination URLs. An external redirect is a client-side navigation represented as a graph route.
- The parser expands named and braced references, set assignments, map and geo tables, known request fields and available captures. Unknown map or geo keys can produce several possible destinations.
- Static equality, inequality and regular expression conditions can select a branch. If a condition depends on request data, the report may contain both branches. For an unresolved variable in a destination path, keep the complete directory prefix and put the expression in the connector comment. Omit clients with an unknown host, port or no usable prefix. Both cases produce a warning on standard error. After mount translation the comment includes the local path and any unresolved expressions.
- The optional nginx field on a listener carries virtual host and location selection rules. The graph applies these before following proxy records. Default servers require a known destination server. No DNS aliases are created.

### Redirects and errors

The parser resolves each effective `auth_request` and `mirror` to its final destinations. Each node gets one standalone client per service role and destination address, such as `auth identity/check` or `mirror audit/copy`. These clients have no proxy records. Public service locations keep their own listeners, ordinary clients and proxy records. Internal locations have no public listener.

Each service request has its own redirect limit and skips further authorization checks and mirrors. Local `mirror off` and `auth_request off` disable inherited rules. For an inherited service rule, the parser uses `/` as the common request path for `$request_uri`.

The parser ignores `error_page` and `recursive_error_pages`. Public error handlers remain ordinary locations. The rewrite flags `redirect` and `permanent` produce external destinations. An unconditional return skips access checks.

When the final URI in `try_files` returns to a location on the active branch, the parser assumes the file exists and stops following that branch. It derives the file path from the target root or alias when available. This assumption does not apply to named destinations such as `@backend`.

A repeated redirect state or more than ten redirects on one branch aborts the report with status 1 and empty standard output. Standard error identifies the reason and lists the transition directives, configuration files and line numbers. Missing destinations produce warnings.

### Limits

This is a static inventory. It cannot observe request bodies, live DNS, file existence, upstream responses or arbitrary URI suffixes. A prefix serves as a sample URI. Regex locations without a concrete URI cannot supply arbitrary captures. Python and JavaScript regular expressions support a subset of nginx PCRE syntax. Nested rewrite and location rules can differ from live nginx execution. The parser rejects expressions with more than 1024 distinct expansions. Use trusted configurations and reports. Review addresses and source paths for sensitive data before sharing.

Run the synthetic checks from the repository root.

```sh
python3 tests/test_nginx.py
```

The optional graph integration checks also require Node.js.

```sh
node --test tests/nginx-inventory.test.js tests/matching.test.js
```

## Samba

Use Python 3.9 or later. No Samba installation or network access is required.

```sh
python3 parsers/samba.py --config /etc/samba/smb.conf
python3 parsers/samba.py --root ./sample --config smb.conf --server files.example --name samba
```

Each configuration produces one node named `<prefix> <interfaces> <port:protocol pairs> [NetBIOS name]`. Examples include `samba 0.0.0.0 139:nbt,445:smb` and `samba 192.0.2.10 1445:smb FILES`. Both `smb ports` and `server smb transports` are supported. TCP is labeled `smb`, with separate `nbt` and `quic` labels. Interface names such as eth0 remain in the node name when binding is enabled. Interfaces and port pairs are deduplicated and sorted. Use distinct `--name` prefixes for instances with identical settings.

Ports distinguish node identities only. Generated SMB addresses omit port numbers, so clients can match several instances exporting the same share on the same host.

Each instance has its own connectors. Each enabled file share has an SMB listener. A read-only share uses an outgoing listener and a writable share uses a dual listener. For a remote mount the corresponding client is incoming or dual, respectively. Exports with the same remote-backed directory and access mode reuse a client. Listener and proxy sources point to the section declaration. The client source points to the first applicable path declaration.

- With `bind interfaces only = no` (the default), the listener is `smb://0.0.0.0/share`. With binding enabled, each explicit IP gets a listener. Address masks are stripped. IPv6 hosts use brackets.
- Interface names and network prefixes without a specific host fall back to the server identity with a warning. If the fallback is required but missing, the command fails.
- Relative includes use the supplied root. Absolute includes are read as written. Use trusted input. Nested includes preserve section context. Missing literal files and include cycles fail before any JSONL is emitted.
- Shares inherit global defaults and may copy earlier sections. Local overrides win. The parser recognizes `path`, `directory`, `read only`, `writable` and `writeable`. It skips homes, printers, IPC$, printable shares and disabled shares. Hidden shares remain visible in the report.
- Known substitutions include the share name (%S), configured NetBIOS name (%L and %N), server identity (%h) and explicit local IP (%i and %j). The short server name is the fallback for %L. Unresolved path variables remain literal with a warning. Dynamic includes with unresolved variables are skipped with a warning.
- This is a static view of share settings. It does not evaluate per-user access rules, filesystem permissions, registry shares or runtime interface configuration.

Run the parser tests and optional Node.js graph checks from the repository root.

```sh
python3 tests/test_samba.py
node --test tests/samba-inventory.test.js
```

## stunnel

Use Python 3.9 or later. The parser does not require stunnel or network access.

```sh
python3 parsers/stunnel.py --config /etc/stunnel/stunnel.conf
python3 parsers/stunnel.py --root ./sample --config stunnel.conf --server edge.example --name Tunnel
```

Directory includes expand in alphabetical order, including nested includes. Use trusted configuration files. Cycles, missing files and malformed endpoints fail before any report is printed.

Each section produces one service node. The name combines the prefix and section name. Global settings apply to subsequent sections. Each accept endpoint is a dual listener. Distinct connect targets are dual clients. Each target has its own proxy route from the listener. Source paths identify the file containing the section or endpoint. A missing endpoint stays absent. A sectionless configuration with a connect target produces a node without a fabricated listener.

| Setting | Listener | Client |
| --- | --- | --- |
| client = no (default) | tls:// | tcp:// |
| client = yes | tcp:// | tls:// |

Use numeric ports. A port alone binds all IPv4 interfaces for accept and targets localhost for connect. IPv6 addresses use brackets in the report. Local Unix sockets use `unix:/path` for plaintext and `tls+unix:/path` for TLS. The loader keeps the two modes separate.

The parser reports configured endpoints. It does not resolve DNS, read referenced certificates or keys, execute commands, or infer dynamic destinations from SNI, STARTTLS or protocol negotiation. A server-side HTTP CONNECT service omits its runtime target and emits a warning. Review source paths and endpoints before sharing.

Run the Python checks and optional Node.js graph integration checks from the repository root.

```sh
python3 tests/test_stunnel.py
node --test tests/stunnel-inventory.test.js
```
