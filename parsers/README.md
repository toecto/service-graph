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
| --name | nginx | Node name shared by its virtual hosts |

Supply a stable server name for wildcard and loopback matching in the graph. The parser never discovers the local machine name. Use trusted, sanitized input. Absolute include paths are read as written, even outside the root. Nested include masks expand in sorted order. Missing literal includes, include cycles and syntax errors abort the report.

The parser accepts HTTP configurations and standalone HTTP server blocks. It groups virtual servers by listen interface and port before generating addresses. A single site uses the interface address even with several names. Wildcard bindings produce 0.0.0.0. A loopback binding can keep an explicit localhost name. Shared bindings use each site's declared names. The ssl flag selects HTTPS. Default ports are omitted.

Public locations produce dual listeners. Proxy targets, root and alias directories and try_files candidates produce dual clients. Identical destinations share one client. Proxy records connect each entrance to its possible destinations. Named locations and locations marked internal never produce public listeners. A final try_files URI or named location is followed within its virtual server. A status code ends the search. A bare ./ check without a configured directory adds no destination.

This is a static report. It does not test file existence, evaluate request variables, expand upstream pools or simulate rewrites. Expressions use Python regular expressions for static URI lookup. The graph still uses prefix matching for listener addresses. Unresolved redirects and cycles produce warnings. URL credentials and query strings are stripped from proxy_pass targets. Review output for sensitive paths before sharing.

Run the synthetic checks from the repository root.

```sh
python3 tests/test_nginx.py
```
