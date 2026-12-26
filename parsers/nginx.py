#!/usr/bin/env python3
"""Read nginx HTTP configuration and emit a Service Graph JSONL report."""

import argparse
from dataclasses import dataclass, field
import glob
import json
from pathlib import Path
import posixpath
import re
import sys


@dataclass(eq=False)
class Directive:
    name: str
    args: list
    where: str
    children: list = field(default_factory=list)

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
            directive = Directive(name, args, where)
            levels[-1].append(directive)
            if value == "{":
                levels.append(directive.children)
    if len(levels) != 1 or words:
        raise ValueError(f"{file}: unfinished block or directive")
    return levels[0]


def bindings(http):
    """Count distinct virtual sites on each socket before choosing hostnames."""
    origins = {site: {} for site in http if site.name == "server"}
    groups = {}
    secure = set()
    for site in origins:
        names = [n for d in site.children if d.name == "server_name" for n in d.args if n]
        listens = [d for d in site.children if d.name == "listen"]
        ssl = first(site.children, "ssl")
        for listen in listens or [Directive("listen", ["80"], site.where)]:
            address = listen.argument()
            if address.startswith("unix:"):
                print(f"{listen.where}: unsupported HTTP binding", file=sys.stderr)
                continue
            match = re.fullmatch(r"(\[[^\]]+\]|[^:]+)(?::(\d+))?", address)
            if not match:
                raise ValueError(f"{listen.where}: invalid listen address")
            host = match[1].lower()
            port = int(address if address.isdigit() else match[2] or 80)
            if address.isdigit() or host == "*":
                host = "0.0.0.0"
            key = host, port
            groups.setdefault(key, {})[site] = names
            if "ssl" in listen.args[1:] or (ssl and ssl.argument() == "on"):
                secure.add(key)

    for (host, port), sites in groups.items():
        tls = (host, port) in secure
        scheme = "https" if tls else "http"
        suffix = "" if port == (443 if tls else 80) else f":{port}"
        loopback = host in ("localhost", "[::1]") or re.fullmatch(r"127(?:\.\d+){3}", host)
        for site, names in sites.items():
            fallback = "0.0.0.0" if host == "[::]" else host
            if loopback and "localhost" in names:
                fallback = "localhost"
            for name in names if len(sites) > 1 and names else [fallback]:
                origins[site][f"{scheme}://{name}{suffix}"] = None
    return origins.items()


@dataclass(eq=False)
class Location:
    directive: Directive
    uri: str
    modifier: str
    internal: bool
    directory: Directive
    children: list = field(default_factory=list)


def locations(block, inherited_root, hidden=False):
    result = []
    for d in block:
        if d.name != "location":
            continue
        uri = d.argument(-1)
        modifier = d.args[0] if len(d.args) > 1 else ""
        internal = hidden or uri.startswith("@") or first(d.children, "internal") is not None
        directory = first(d.children, "alias") or first(d.children, "root") or inherited_root
        nested = locations(d.children, directory, internal)
        result.append(Location(d, uri, modifier, internal, directory, nested))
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
            try:
                if re.search(loc.uri, uri, re.I if loc.modifier == "~*" else 0):
                    return loc
            except re.error:
                print(f"{loc.directive.where}: unsupported location expression", file=sys.stderr)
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


def exits(loc, level, inherited_try):
    directives = [item for d in loc.directive.children
                  for item in (d.children if d.name == "if" else [d])]
    passes = [d for d in directives if d.name == "proxy_pass"]
    for d in passes:
        url = re.split(r"[?#]", d.argument(), maxsplit=1)[0]
        yield re.sub(r"^(https?://)[^/]*@", r"\1", url, flags=re.I)
    tries = first(directives, "try_files") or inherited_try
    if loc.directory and (not passes or tries or loc.directory in directives):
        yield loc.directory.argument()
    if not tries:
        return
    for name in tries.args[:-1]:
        if name in (".", "./"):
            continue
        if loc.directory and name.rstrip("/") in ("$uri", "${uri}"):
            continue
        yield file_path(loc, name)

    # Only the last argument can transfer control to another location.
    target = tries.argument(-1).split("?", 1)[0]
    if not target or re.fullmatch(r"=\d+", target):
        return
    destination = lookup(level, target) if "$" not in target else None
    if not destination:
        print(f"{tries.where}: unresolved try_files redirect", file=sys.stderr)
        return
    if target.startswith("/") and destination.directory and not first(destination.directive.children, "proxy_pass"):
        yield file_path(destination, target)
    yield destination


def destinations(start, links):
    visited = set()
    current = start
    while current:
        if current in visited:
            print(f"{start.directive.where}: internal redirect cycle", file=sys.stderr)
            break
        visited.add(current)
        current_links = links[current]
        current = None
        for item in current_links:
            if isinstance(item, Location):
                current = item
            else:
                yield item


def report(config, server, node_name):
    rows = []
    connectors = set()
    routes = set()

    def add(record, **fields):
        rows.append(dict(record=record, server=server, nodeName=node_name, **fields, source="nginx"))

    def connector(role, address, modifier=""):
        label = "Listen" if role == "listener" else "Target"
        name = " ".join(filter(None, (label, modifier, address)))
        if name not in connectors:
            connectors.add(name)
            add("connector", name=name, role=role, direction="dual", address=address)
        return name

    add("node", type="service")
    contexts = [d.children for d in config if d.name == "http"]
    if first(config, "server"):
        contexts.append(config)
    for http in contexts:
        for site, origins in bindings(http):
            base = first(site.children, "root") or first(http, "root")
            level = locations(site.children, base)
            inherited_try = first(site.children, "try_files")
            links = {loc: list(exits(loc, level, inherited_try)) for loc in walk(level)}
            for loc in links:
                if loc.internal:
                    continue
                targets = dict.fromkeys(destinations(loc, links))
                for origin in origins:
                    uri = loc.uri if loc.uri.startswith("/") else "/" + loc.uri
                    entrance = connector("listener", origin + uri, loc.modifier)
                    for address in targets:
                        target = connector("client", address)
                        if (entrance, target) not in routes:
                            add("proxy", **{"from": entrance, "to": target})
                            routes.add((entrance, target))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__, add_help=False)
    parser.add_argument("--config", default="nginx.conf")
    parser.add_argument("--root", type=Path, default=Path("/etc/nginx/"))
    parser.add_argument("--server", default="")
    parser.add_argument("--name", default="nginx")
    parser.add_argument("-h", "--help", action="store_true")
    args = parser.parse_args()
    if args.help:
        parser.print_help(sys.stderr)
        return 0
    try:
        config = read_config(args.config, args.root.resolve())
        rows = report(config, args.server, args.name)
    except (OSError, ValueError, RuntimeError) as error:
        print(f"nginx: {error}", file=sys.stderr)
        return 1
    for row in rows:
        line = json.dumps(row, ensure_ascii=False, separators=(",", ":"))
        sys.stdout.buffer.write(line.encode("utf-8") + b"\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
