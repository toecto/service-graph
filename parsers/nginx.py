#!/usr/bin/env python3
"""Read nginx HTTP and stream configuration and emit a Service Graph JSONL report."""

import argparse
from collections import Counter
from dataclasses import dataclass, field
import glob
import ipaddress
import json
from pathlib import Path
import posixpath
import re
import socket
import sys


@dataclass(eq=False)
class Directive:
    name: str
    args: list
    source: str
    line: int
    children: list = field(default_factory=list)

    @property
    def where(self):
        return f"{self.source}:{self.line}"

    def argument(self, index=0):
        try:
            return self.args[index]
        except IndexError:
            raise ValueError(f"{self.where}: missing argument for {self.name}") from None


def first(block, name):
    return next((d for d in block if d.name == name), None)


def tokens(text, file):
    """Keep quoted punctuation, escaped characters and variable braces in words."""
    line = start = 1
    word = None
    quote = None
    i = 0
    while i < len(text):
        ch = text[i]
        i += 1
        if word is None and ch == "#":
            end = text.find("\n", i)
            i = len(text) if end < 0 else end
            continue
        if not quote and (ch.isspace() or ch in ";{}"):
            if word is not None:
                yield start, False, "".join(word)
                word = None
            if ch in ";{}":
                yield line, True, ch
            line += ch == "\n"
            continue
        if word is None:
            word = []
            start = line
        if ch == "\\":
            if i == len(text):
                raise ValueError(f"{file}:{line}: incomplete escape")
            escaped = text[i]
            i += 1
            line += escaped == "\n"
            if escaped.isspace() or escaped in "'\"\\;{}#":
                word.append(escaped)
            else:
                word.append({"n": "\n", "r": "\r", "t": "\t"}.get(escaped, ch + escaped))
        elif ch == quote:
            quote = None
        elif not quote and ch in "'\"":
            quote = ch
        elif ch == "$" and text.startswith("{", i):
            end = text.find("}", i)
            if end < 0:
                raise ValueError(f"{file}:{line}: incomplete variable")
            word.append(text[i-1:end+1])
            i = end + 1
        else:
            word.append(ch)
            line += ch == "\n"
    if word is not None:
        raise ValueError(f"{file}:{start}: unfinished directive")


def read_config(file, root, stack=()):
    real = (root / file).resolve(strict=True)
    if real in stack:
        raise ValueError(f"Include cycle at {file}")
    if not real.is_file():
        raise ValueError(f"Expected a regular file at {file}")
    levels = [[]]
    words = []
    for line, symbol, value in tokens(real.read_text(encoding="utf-8-sig"), file):
        if not words:
            start = line
            where = f"{file}:{line}"
        if not symbol:
            words.append(value)
            continue
        if value == "}":
            if words or len(levels) == 1:
                raise ValueError(f"{where}: unexpected closing brace")
            levels.pop()
            continue
        if not words:
            raise ValueError(f"{where}: missing directive name")
        name, *args = words
        words = []
        if name == "include":
            if len(args) != 1 or value != ";":
                raise ValueError(f"{where}: invalid include")
            mask = args[0]
            if re.search(r"[*?\[]", mask):
                pattern = Path(glob.escape(str(root))) / mask
                files = sorted(glob.glob(str(pattern)))
            else:
                files = [mask]
            for child in files:
                levels[-1].extend(read_config(child, root, stack + (real,)))
        else:
            directive = Directive(name, args, str(real), start)
            levels[-1].append(directive)
            if value == "{":
                levels.append(directive.children)
    if len(levels) != 1 or words:
        raise ValueError(f"{file}: unfinished block or directive")
    return levels[0]


@dataclass
class SiteBindings:
    interfaces: set = field(default_factory=set)
    ports: set = field(default_factory=set)
    shared_names: set = field(default_factory=set)
    origins: dict = field(default_factory=dict)

    def node_name(self, prefix):
        interfaces = ",".join(sorted(self.interfaces))
        ports = ",".join(f"{port}:{scheme}" for port, scheme in sorted(self.ports))
        names = ",".join(sorted(self.shared_names))
        return " ".join(filter(None, (prefix, interfaces, ports, names)))


def sockets(listen, stream):
    address = listen.argument()
    transport = "udp" if stream and "udp" in listen.args else "tcp" if stream else "http"
    if address.startswith("unix:"):
        yield address, 0, transport
        return
    if re.fullmatch(r"\d+(-\d+)?", address):
        address = "*:" + address
    match = re.fullmatch(r"(\[[^\]]+\]|[^:]+)(?::(\d+)(?:-(\d+))?)?", address)
    if not match:
        raise ValueError(f"{listen.where}: invalid listen address")
    host = "0.0.0.0" if match[1] == "*" else match[1].lower()
    start = int(match[2] or 80)
    end = int(match[3] or start)
    if not 0 < start <= end <= 65535:
        raise ValueError(f"{listen.where}: invalid port range")
    for port in range(start, end + 1):
        yield host, port, transport


def bindings(context, stream):
    """Count distinct virtual sites on each socket before choosing hostnames."""
    sites = {site: SiteBindings() for site in context if site.name == "server"}
    groups, defaults, secure = {}, {}, set()
    for site in sites:
        names = [n for d in site.children if d.name == "server_name" for n in d.args if n]
        listens = [d for d in site.children if d.name == "listen"]
        ssl = first(site.children, "ssl")
        if stream and not listens:
            raise ValueError(f"{site.where}: missing stream listen")
        for listen in listens or [Directive("listen", ["80"], site.source, site.line)]:
            for key in sockets(listen, stream):
                groups.setdefault(key, {})[site] = names
                if "default_server" in listen.args or "default" in listen.args:
                    defaults[key] = site
                if "ssl" in listen.args or (ssl and ssl.argument() == "on"):
                    secure.add(key)

    for key, members in groups.items():
        host, port, transport = key
        scheme = "https" if transport == "http" and key in secure else transport
        suffix = "" if (scheme, port) in (("https", 443), ("http", 80)) else f":{port}"
        loopback = host in ("localhost", "[::1]") or re.fullmatch(r"127(?:\.\d+){3}", host)
        default = defaults.get(key, next(iter(members)))
        for order, (site, names) in enumerate(members.items()):
            fallback = "0.0.0.0" if host == "[::]" else host
            binding = sites[site]
            binding.interfaces.add(fallback)
            if port:
                binding.ports.add((port, scheme))
            shared = len(members) > 1
            if shared:
                binding.shared_names.update(names)
            if loopback and "localhost" in names:
                fallback = "localhost"
            for name in names if shared and names else [fallback]:
                special = name.startswith(("~", ".")) or "*" in name or name == "_"
                authority = fallback if special else name
                origin = f"{scheme}://{authority}{suffix}" if port else host
                meta = dict(scheme=scheme, port=port, interface=host, host=authority,
                            serverName=names[0] if names else fallback)
                if shared:
                    meta.update(virtual=name, defaultServer=site is default, siteOrder=order)
                binding.origins[(origin, name)] = meta
    return sites.items()


@dataclass(eq=False)
class Location:
    directive: Directive
    uri: str
    modifier: str
    internal: bool
    directory: Directive
    parent: object = None
    children: list = field(default_factory=list)


def locations(block, inherited_root, hidden=False, parent=None):
    result = []
    for d in block:
        if d.name != "location":
            continue
        uri = d.argument(-1)
        modifier = d.args[0] if len(d.args) > 1 else ""
        internal = hidden or uri.startswith("@") or first(d.children, "internal") is not None
        directory = first(d.children, "alias") or first(d.children, "root") or inherited_root
        loc = Location(d, uri, modifier, internal, directory, parent)
        loc.children = locations(d.children, directory, internal, loc)
        result.append(loc)
    return result


def walk(level):
    for loc in level:
        yield loc
        yield from walk(loc.children)


def lookup(level, uri):
    if uri.startswith("@"):
        return next((loc for loc in level if loc.uri == uri), None)
    prefix = None
    for loc in level:
        if loc.modifier == "=" and loc.uri == uri:
            return loc
        if loc.modifier in ("", "^~") and uri.startswith(loc.uri):
            if not prefix or len(loc.uri) > len(prefix.uri):
                prefix = loc
    if prefix:
        nested = lookup(prefix.children, uri)
        if nested or prefix.modifier == "^~":
            return nested or prefix
    for loc in level:
        if loc.modifier in ("~", "~*"):
            if regex(loc.uri, uri, loc.modifier == "~*"):
                return loc
    return prefix


def file_path(loc, name):
    base = loc.directory
    if not base:
        return name
    if base.name == "alias" and name.startswith(loc.uri):
        name = name[len(loc.uri):]
    # nginx appends a URI to the root even when it begins with a slash.
    raw = base.argument() + ("/" + name.lstrip("/") if name else "")
    normalized = posixpath.normpath("/" + raw.lstrip("/") if raw.startswith("/") else raw)
    return normalized + "/" if raw.endswith("/") and normalized != "/" else normalized


VARIABLE = re.compile(r"\$(?:\{(\w+)\}|(\w+))")
PASSES = {"proxy_pass", "fastcgi_pass", "grpc_pass", "uwsgi_pass", "scgi_pass", "memcached_pass"}


def regex(pattern, value, insensitive=False):
    pattern = re.sub(r"\(\?<([a-zA-Z_]\w*)>", r"(?P<\1>", pattern)
    try:
        return re.search(pattern, value, re.I if insensitive else 0)
    except re.error:
        print("Unsupported nginx regular expression", file=sys.stderr)
        return None


def captures(match):
    return {**dict(enumerate(match.groups(""), 1)), **match.groupdict("")}


def select_table(table, value):
    entries = [d for d in table.children if d.args and d.name not in ("proxy", "delete")]
    if VARIABLE.search(value):
        return [(d.argument(), {}) for d in entries]
    fallback = first(entries, "default")
    if table.name == "geo":
        best = -1
        try:
            ip = ipaddress.ip_address(value)
        except ValueError:
            return [(d.argument(), {}) for d in entries]
        for entry in entries:
            if entry.name == "default":
                continue
            if "-" in entry.name:
                start, end = entry.name.split("-", 1)
                if ipaddress.ip_address(start) <= ip <= ipaddress.ip_address(end):
                    return [(entry.argument(), {})]
            else:
                network = ipaddress.ip_network(entry.name, strict=False)
                if ip in network and network.prefixlen > best:
                    best, fallback = network.prefixlen, entry
    else:
        wildcards = []
        hostnames = first(table.children, "hostnames")
        for entry in entries:
            key = entry.name.lower()
            if key == "default":
                continue
            if key == value.lower():
                return [(entry.argument(), {})]
            if hostnames and key.startswith(("*.", ".")):
                if value.lower().endswith(key.lstrip("*")) or key == "." + value.lower():
                    wildcards.append((2, len(key), entry.argument()))
            if hostnames and key.endswith(".*") and value.lower().startswith(key[:-1]):
                wildcards.append((1, len(key), entry.argument()))
        if wildcards:
            return [(max(wildcards)[2], {})]
        for entry in entries:
            if entry.name.startswith("~"):
                match = regex(entry.name.lstrip("~*"), value, entry.name.startswith("~*"))
                if match:
                    return [(entry.argument(), captures(match))]
    return [(fallback.argument() if fallback else "", {})]


def expand(text, env, stack=()):
    """Expand alternatives lazily. Keep request-only and cyclic references symbolic."""
    match = VARIABLE.search(text)
    if not match:
        return [text]
    name = match[1] or match[2]
    key = int(name) if name.isdigit() else name
    value = env.get(key)
    options = [match[0]]
    if value is not None and key not in stack:
        if isinstance(value, Directive):
            source = value.argument() if value.name == "map" or len(value.args) > 1 else "$remote_addr"
            options = []
            for item in expand(source, env, stack + (key,)):
                for template, groups in select_table(value, item):
                    options.extend(expand(template, {**env, **groups}, stack + (key,)))
        elif isinstance(value, list):
            options = value
        else:
            options = expand(value, env, stack + (key,))
    result = {}
    for option in dict.fromkeys(options):
        # The same variable must take the same value throughout one expression.
        for rest in expand(text[match.end():], {**env, key: [option]}, stack):
            result[text[:match.start()] + option + rest] = None
            if len(result) > 1024:
                raise ValueError("Too many variable combinations in one expression")
    return list(result)


def condition(d, env):
    text = " ".join(d.args).strip()
    if text.startswith("(") and text.endswith(")"):
        text = text[1:-1].strip()
    parts = text.split(None, 2)
    if not parts or parts[0].startswith(("-", "!-")):
        return None
    values = expand(parts[0], env)
    if len(values) != 1 or VARIABLE.search(values[0]):
        return None
    left = values[0]
    if len(parts) == 1:
        return left not in ("", "0")
    if len(parts) != 3:
        return None
    op = parts[1]
    right = expand(parts[2], env)
    if len(right) != 1 or VARIABLE.search(right[0]):
        return None
    if op in ("=", "!="):
        return (left == right[0]) == (op == "=")
    if op in ("~", "~*", "!~", "!~*"):
        match = regex(right[0], left, "*" in op)
        if match:
            env.update(captures(match))
        return bool(match) != op.startswith("!")
    return None


def evaluate(block, env):
    """Apply ordered assignments and retain possible branches of unknown conditions."""
    for d in block:
        if d.name == "set":
            env[d.argument().lstrip("$")] = expand(d.argument(1), env)
        elif d.name == "if":
            branch = env.copy()
            active = condition(d, branch)
            if active is False:
                continue
            yield from evaluate(d.children, branch)
            for key, value in branch.items():
                if value != env.get(key):
                    if active is None and isinstance(value, list):
                        value = list(dict.fromkeys(expand("$" + str(key), env) + value))
                    env[key] = value
            if active and first(d.children, "return"):
                return
        else:
            yield d, env.copy()
            if d.name == "return":
                return


def upstream_groups(context):
    pools = {}
    for block in context:
        if block.name == "upstream":
            pools[block.argument().lower()] = [
                d for d in block.children if d.name == "server" and "down" not in d.args[1:]
            ]
    return pools


def endpoints(d, value, pools, uri, stream_scheme):
    if value.startswith("unix:"):
        yield value, d.source
        return
    if "://" not in value:
        if d.name == "proxy_pass" and not stream_scheme:
            yield value, d.source
            return
        scheme = stream_scheme or d.name.removesuffix("_pass")
        value = scheme + "://" + value
    scheme, location = value.split("://", 1)
    if location.startswith("unix:"):
        socket, separator, path = location[5:].partition(":/")
        suffix = "/" + path if separator else uri if d.name == "proxy_pass" else ""
        yield "unix:" + socket + (":" + suffix if suffix else ""), d.source
        return
    host, slash, suffix = location.partition("/")
    host = host.rsplit("@", 1)[-1]
    path = slash + suffix
    if not path and d.name == "proxy_pass" and not stream_scheme:
        path = uri
    if host.lower() not in pools:
        yield f"{scheme}://{host}{path}", d.source
        return
    for member in pools[host.lower()]:
        address = member.argument()
        if address.startswith("unix:"):
            yield address + (":" + path if path else ""), member.source
        else:
            yield f"{scheme}://{address}{path}", member.source


def inherited(block, parents, name):
    for scope in [block, *parents]:
        values = [d for d in scope if d.name == name]
        if values:
            return values
    return []


SERVICE_ROLES = {"mirror": "mirror", "auth_request": "auth"}


def collect_services(block, parents, env, services):
    # Collect each effective service rule once per binding. Never attach its
    # destination to the listener that happened to inherit the rule.
    for role in SERVICE_ROLES:
        for rule in inherited(block, parents, role):
            if rule.argument() == "off":
                continue
            for target in expand(rule.argument().split("?", 1)[0], env):
                key = (rule, env["origin"], target)
                if key not in services:
                    scope = env.copy()
                    if rule not in block:
                        scope["request_uri"] = "/"
                    services[key] = scope


def destinations(loc, level, parents, env, pools, uri, stream="", visited=(),
                 via=None, services=None):
    state = (loc, uri)
    repeated = any(previous == state for previous, _ in visited)
    if repeated or len(visited) > 10:
        reason = "cycle" if repeated else "depth limit"
        chain = " -> ".join(f"{node.uri} ({rule.name} at {rule.where})"
                            for (node, _), rule in (*visited, (state, via or loc.directive)))
        raise ValueError(f"internal redirect {reason}: {chain}")
    env = dict(env, uri=uri)
    block = loc.directive.children
    if loc.directory:
        env["document_root"] = loc.directory.argument()
    if loc.modifier in ("~", "~*") and uri:
        match = regex(loc.uri, uri, loc.modifier == "~*")
        if match:
            env.update(captures(match))
    ancestors = []
    parent = loc.parent
    while parent:
        ancestors.append(parent.directive.children)
        parent = parent.parent
    for ancestor in reversed(ancestors):
        list(evaluate([d for d in ancestor if d.name == "set"], env))
    parents = ancestors + parents
    items = []
    if not visited and via is None and block is not parents[-2]:
        server_rules = [d for d in parents[-2] if d.name in ("set", "if", "return", "rewrite")]
        items.extend(evaluate(server_rules, env))
    if not any(d.name == "return" for d in items):
        items.extend(evaluate(block, env))
    if not stream and not first(block, "try_files"):
        items.extend((d, env) for d in inherited(block, parents, "try_files"))
    response = any(d.name == "return" and (d in block or d in parents[-2]) for d, _ in items)
    if response:
        items = [(d, scope) for d, scope in items if d.name in ("rewrite", "return")]
    elif services is not None and not stream:
        collect_services(block, parents, env, services)
    if loc.directory and (not any(d.name in PASSES for d, _ in items)
                          or first(block, "try_files") or loc.directory in block):
        for base in expand(loc.directory.argument(), env):
            yield base, loc.directory.source, True

    for d, scope in items:
        scope = dict(scope, uri=uri)
        if d.name in PASSES:
            for value in expand(d.argument().split("?", 1)[0], scope):
                if value and value != "off":
                    for endpoint, source in endpoints(d, re.split(r"[?#]", value)[0], pools, uri, stream):
                        yield endpoint, source, False
            continue
        if stream:
            continue
        if d.name == "try_files":
            for name in d.args[:-1]:
                if name in (".", "./") or (loc.directory and name.rstrip("/") in ("$uri", "${uri}")):
                    continue
                for path in expand(file_path(loc, name), scope):
                    yield path, d.source, True
            redirects = [d.argument(-1)]
        elif d.name == "return" and (d.argument() in ("301", "302", "303", "307", "308")
                                     or d.argument().startswith(("http://", "https://", "$"))):
            redirects = [d.argument(-1)]
        elif d.name == "rewrite":
            match = regex(d.argument(), uri)
            if not match:
                continue
            scope = {**scope, **captures(match)}
            redirects = [d.argument(1)]
        else:
            continue
        for raw in redirects:
            if raw == "off" or re.fullmatch(r"=\d+", raw):
                continue
            for target in expand(raw.split("?", 1)[0], scope):
                if target.startswith(("http://", "https://")):
                    yield re.sub(r"^(https?://)[^/]*@", r"\1", target), d.source, False
                    continue
                if d.name == "rewrite" and "break" in d.args[2:]:
                    uri = target
                    continue
                if (d.name == "return" or (d.name == "rewrite" and
                        d.args[-1] in ("redirect", "permanent"))) and target.startswith("/"):
                    yield scope["origin"] + target, d.source, False
                    continue
                dest = lookup(level, target) if "$" not in target else None
                if not dest:
                    print(f"{d.where}: unresolved {d.name} redirect", file=sys.stderr)
                    continue
                file_fallback = (d.name == "try_files" and target.startswith("/") and
                                 (dest is loc or any(s[0] is dest for s, _ in visited)))
                if target.startswith("/") and dest.directory and (file_fallback or not any(
                        item.name in PASSES for item in dest.directive.children)):
                    for path in expand(file_path(dest, target), scope):
                        yield path, d.source, True
                if file_fallback:
                    continue
                next_uri = uri if target.startswith("@") else target
                yield from destinations(dest, level, parents[-2:], scope, pools, next_uri,
                                        visited=visited + ((state, via or loc.directive),),
                                        via=d, services=services)
        if d.name == "rewrite" and (d.args[-1] in ("last", "redirect", "permanent") or
                                    d.argument(1).startswith(("http://", "https://", "$scheme"))):
            break


def known_destination(address):
    """Retain only complete path components before an unknown variable."""
    variable = VARIABLE.search(address)
    if not variable:
        return address
    prefix = address[:variable.start()]
    if prefix.startswith("/") and not prefix.startswith("//"):
        return posixpath.dirname(prefix)
    if "://" in prefix:
        scheme, rest = prefix.split("://", 1)
        host, slash, path = rest.partition("/")
        if host and slash:
            return scheme + "://" + host + posixpath.dirname("/" + path)
    return ""


def unique_name(label, used):
    name = label
    number = 1
    while name in used:
        number += 1
        name = f"{label} #{number}"
    used.add(name)
    return name


def site_report(server, node_name, http, site, binding, stream, pools, remote_path):
    rows = []
    client_sources = {}
    expressions = {}
    remotes = {}
    routes = []
    services = {}
    names = set()

    def add(record, source, **fields):
        rows.append(dict(record=record, server=server, nodeName=node_name, **fields, source=source))

    def connector(label, role, address, source, **fields):
        name = unique_name(label, names)
        add("connector", source, name=name, role=role, direction="dual", address=address, **fields)
        return name

    def collect(outputs, rule, purpose="", local=None):
        targets = {}
        for address, source, is_file in outputs:
            concrete = known_destination(address)
            key = (purpose, concrete)
            if concrete != address:
                action = "using known prefix" if concrete else "skipping client"
                print(f"{rule.where}: unresolved variable in destination, {action}", file=sys.stderr)
            if not concrete:
                continue
            if is_file:
                remote = remote_path(concrete) if remote_path else None
                if remote:
                    remotes[key] = remote
                    expressions.setdefault(key, {})[concrete] = None
                elif local is not None:
                    local[concrete] = None
                    local[address] = None
                    continue
            if concrete != address:
                expressions.setdefault(key, {})[address] = None
            client_sources.setdefault(key, source)
            targets[key] = None
        return targets

    add("node", site.source, type="service")
    base = first(site.children, "root") or first(http, "root")
    level = locations(site.children, base)
    if stream or not level:
        level = [Location(site, "" if stream else "/", "", False, None if stream else base)]
    elif not lookup(level, "/"):
        server_routes = any(d.name in ("return", "rewrite", "try_files") for d in site.children)
        if server_routes:
            level.append(Location(site, "/", "", False, base))
    schemes = Counter(meta["scheme"] for meta in binding.origins.values())
    tables = {d.argument(-1).lstrip("$"): d for d in http if d.name in ("map", "geo")}
    visible = [(i, loc) for i, loc in enumerate(walk(level)) if not loc.internal]
    # A server with only internal handlers can still declare service clients.
    for order, loc in visible or [(0, Location(site, "/", "", False, base))]:
        label = " ".join(filter(None, (loc.modifier, loc.uri)))
        for (origin, virtual), meta in binding.origins.items():
            scheme = meta["scheme"]
            prefix = origin if schemes[scheme] > 1 else scheme
            listener = f"{prefix} {label}" if len(binding.origins) > 1 else label
            if virtual.startswith(("~", ".", "*")):
                listener = virtual + " " + label
            pattern = loc.modifier in ("~", "~*")
            uri = "" if pattern else loc.uri
            info = dict(meta, modifier=loc.modifier, path=loc.uri, order=order)
            address = origin + (":" if origin.startswith("unix:") and uri else "") + uri
            host = meta["host"]
            if "virtual" not in meta and first(site.children, "server_name"):
                host = meta["serverName"]
            known_host = host if not host.startswith(("~", ".", "*")) and host != "_" else "$host"
            env = dict(tables, host=known_host, http_host=known_host, server_name=meta["serverName"],
                       server_addr=meta["interface"], server_port=str(meta["port"]),
                       scheme=scheme, protocol=scheme.upper(), hostname=server or "$hostname",
                       https="on" if scheme == "https" else "", origin=origin,
                       uri=uri, request_uri=uri or "$request_uri")
            if not visible:
                list(evaluate([d for d in site.children if d.name == "set"], env))
                collect_services(site.children, [http], env, services)
                continue
            outputs = destinations(loc, level, [site.children, http], env, pools, uri,
                                   scheme if stream else "", services=services)
            local = {}
            targets = collect(outputs, loc.directive, local=local)
            fields = {"comment": "\n".join(local)} if local else {}
            entrance = connector(listener.strip() or origin, "listener", address,
                                 loc.directive.source, nginx=info, **fields)
            for key in targets:
                routes.append((entrance, key, loc.directive.source))

    # Service requests start fresh redirect chains. They neither inherit
    # further service requests nor create proxy rows from public entrances.
    for (rule, _, target), scope in services.items():
        dest = lookup(level, target) if target and "$" not in target else None
        if not dest:
            print(f"{rule.where}: unresolved {rule.name} destination", file=sys.stderr)
            continue
        outputs = destinations(dest, level, [site.children, http], scope, pools, target, via=rule)
        collect(outputs, rule, SERVICE_ROLES[rule.name])

    # Keep ordinary client names stable even when a service uses the same URL.
    labels = {key: re.sub(r"^https?://", "", key[1], flags=re.I) for key in client_sources}
    counts = Counter((key[0], label) for key, label in labels.items())
    clients = {}
    for key, label in labels.items():
        purpose, address = key
        if key in remotes:
            address = remotes[key]
            label = address.split("://", 1)[1]
        elif counts[purpose, label] > 1:
            label = address
        if purpose:
            label = f"{purpose} {label}"
        if label in names:
            label = "→ " + label
        fields = {"comment": "\n".join(expressions[key])} if key in expressions else {}
        clients[key] = connector(label, "client", address, client_sources[key], **fields)
    for entrance, key, source in routes:
        add("proxy", source, **{"from": entrance, "to": clients[key]})
    return rows


def report(config, server, prefix, remote_path=None):
    rows = []
    names = set()
    contexts = [(d.children, d.name == "stream") for d in config if d.name in ("http", "stream")]
    if first(config, "server"):
        contexts.append((config, False))
    for http, stream in contexts:
        pools = upstream_groups(http)
        for site, binding in bindings(http, stream):
            name = unique_name(binding.node_name(prefix), names)
            rows.extend(site_report(server, name, http, site, binding, stream, pools, remote_path))
    return rows


class ReportParser(argparse.ArgumentParser):
    def print_help(self, file=None):
        super().print_help(file=sys.stderr)

    def error(self, message):
        self.print_help()
        self.exit(2, f"{self.prog}: error: {message}\n")


def main():
    parser = ReportParser(description=__doc__, allow_abbrev=False,
                          epilog="Example: python3 parsers/nginx.py --config /etc/nginx/nginx.conf")
    parser.add_argument("--config", required=True, help="Entry configuration file")
    parser.add_argument("--fstab", type=Path, help="Optional Linux mount table for local directories")
    parser.add_argument("--root", type=Path, help="Base directory for relative paths (default: config directory)")
    parser.add_argument("--server", help="Graph server identity (default: local hostname)")
    parser.add_argument("--name", default="nginx", help="Node name prefix (default: %(default)s)")
    args = parser.parse_args()
    if not args.config.strip():
        parser.error("--config requires a file path")
    try:
        entry = (args.root or Path.cwd()) / args.config
        root = (args.root or entry.parent).resolve()
        entry = entry.absolute()
        server = args.server if args.server is not None else socket.gethostname()
        config = read_config(entry, root)
        remote_path = None
        if args.fstab is not None:
            # The parser must not create a bytecode cache in its own directory.
            sys.dont_write_bytecode = True
            from _mounts import mount_resolver
            remote_path = mount_resolver((args.root or Path.cwd()) / args.fstab)
        rows = report(config, server, args.name, remote_path)
    except (OSError, ValueError, RuntimeError) as error:
        print(f"nginx: {error}", file=sys.stderr)
        return 1
    for row in rows:
        line = json.dumps(row, ensure_ascii=False, separators=(",", ":"))
        sys.stdout.buffer.write(line.encode("utf-8") + b"\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
