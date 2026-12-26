#!/usr/bin/env python3
"""Read stunnel service sections and emit a Service Graph JSONL report."""

import argparse
from dataclasses import dataclass, field
import ipaddress
import json
from pathlib import Path
import re
import socket
import sys


@dataclass(frozen=True)
class Option:
    value: str
    source: str
    line: int

    def error(self, message):
        return ValueError(f"{self.source}:{self.line}: {message}")


def directives(file, root, stack=()):
    """Expand includes in place so section boundaries survive file changes."""
    file = file.resolve(strict=True)
    if file in stack or len(stack) >= 100:
        raise ValueError(f"{file}: recursive include or nesting limit exceeded")
    if not file.is_file():
        raise ValueError(f"{file}: expected a regular file")
    with file.open(encoding="utf-8-sig") as stream:
        for line, raw in enumerate(stream, 1):
            text = raw.strip()
            if not text or text.startswith((";", "#")):
                continue
            if text.startswith("["):
                match = re.fullmatch(r"\[([^\]]+)\]\s*(?:[;#].*)?", text)
                if not match or not match[1].strip():
                    raise ValueError(f"{file}:{line}: invalid section")
                yield "section", Option(match[1].strip(), str(file), line)
                continue
            key, separator, value = text.partition("=")
            if not separator:
                raise ValueError(f"{file}:{line}: expected an assignment")
            key = key.strip().lower()
            if key not in ("include", "accept", "connect", "client", "protocol"):
                continue
            value = re.split(r"\s+[;#]", value.strip(), maxsplit=1)[0].strip()
            if len(value) >= 2 and value[0] in ("'", '"') and value[-1] == value[0]:
                value = value[1:-1]
            if not value:
                raise ValueError(f"{file}:{line}: empty {key}")
            if key == "include":
                target = root / value
                files = sorted(target.iterdir()) if target.is_dir() else [target]
                for child in files:
                    if not child.is_dir():
                        yield from directives(child, root, stack + (file,))
            else:
                yield key, Option(value, str(file), line)


@dataclass
class Service:
    header: Option
    client: bool = False
    protocol: str = ""
    accept: Option = None
    targets: list = field(default_factory=list)


def services(file, root):
    defaults = Service(Option("", str(file.resolve()), 0))
    current = defaults
    sections = []
    for key, item in directives(file, root):
        if key == "section":
            current = Service(item, defaults.client, defaults.protocol,
                              defaults.accept, defaults.targets.copy())
            sections.append(current)
        elif key == "client":
            if item.value.lower() not in ("yes", "no"):
                raise item.error("expected client = yes or no")
            current.client = item.value.lower() == "yes"
        elif key == "protocol":
            current.protocol = item.value.lower()
        elif key == "accept":
            current.accept = item
        elif key == "connect":
            current.targets.append(item)
    if not sections and (defaults.accept or defaults.targets):
        sections.append(defaults)
    return sections


def endpoint(item, listener, encrypted):
    value = item.value
    if value.startswith("unix:"):
        value = value[5:]
    if value.startswith("/"):
        return value, ("tls+unix:" if encrypted else "unix:") + value

    host, _, port = value.rpartition(":")
    if not host or host == "*":
        host = "0.0.0.0" if listener else "localhost"
    if ":" in host:
        try:
            host = f"[{ipaddress.IPv6Address(host.removeprefix('[').removesuffix(']'))}]"
        except ValueError:
            raise item.error("invalid IPv6 address") from None
    elif not re.fullmatch(r"[a-zA-Z0-9_.-]+", host):
        raise item.error("invalid endpoint host")
    if not re.fullmatch(r"[0-9]{1,5}", port) or not 1 <= int(port) <= 65535:
        raise item.error("expected a numeric port from 1 to 65535")
    label = f"{host}:{int(port)}"
    return label, ("tls://" if encrypted else "tcp://") + label


def report(file, root, server, prefix):
    rows = []
    used = set()
    for service in services(file, root):
        base = f"{prefix} {service.header.value}".strip()
        name = base
        index = 1
        while name in used:
            index += 1
            name = f"{base} #{index}"
        used.add(name)
        identity = dict(server=server, nodeName=name)
        rows.append(dict(record="node", **identity, type="service", source=service.header.source))

        entrance = None
        if service.accept:
            entrance, address = endpoint(service.accept, True, not service.client)
            rows.append(dict(record="connector", **identity, name=entrance, role="listener",
                             direction="dual", address=address, source=service.accept.source))

        # A server-side HTTP CONNECT service receives its destination at runtime.
        if service.protocol == "connect" and not service.client:
            print(f"{service.header.source}:{service.header.line}: dynamic CONNECT target", file=sys.stderr)
            continue
        seen = set()
        for target in service.targets:
            label, address = endpoint(target, False, service.client)
            if address in seen:
                continue
            seen.add(address)
            if label == entrance:
                label = "→ " + label
            rows.append(dict(record="connector", **identity, name=label, role="client",
                             direction="dual", address=address, source=target.source))
            if entrance:
                rows.append(dict(record="proxy", **identity, **{"from": entrance, "to": label},
                                 source=target.source))
    return rows


class ReportParser(argparse.ArgumentParser):
    def print_help(self, file=None):
        super().print_help(file=sys.stderr)

    def error(self, message):
        self.print_help()
        self.exit(2, f"{self.prog}: error: {message}\n")


def main():
    parser = ReportParser(description=__doc__, allow_abbrev=False,
                          epilog="Example: python3 parsers/stunnel.py --config /etc/stunnel/stunnel.conf")
    parser.add_argument("--config", required=True, help="Entry configuration file")
    parser.add_argument("--root", type=Path, help="Base directory for relative paths (default: config directory)")
    parser.add_argument("--server", help="Graph server identity (default: local hostname)")
    parser.add_argument("--name", default="stunnel", help="Node name prefix (default: %(default)s)")
    args = parser.parse_args()
    if not args.config.strip():
        parser.error("--config requires a file path")
    try:
        entry = (args.root or Path.cwd()) / args.config
        root = (args.root or entry.parent).resolve()
        entry = entry.absolute()
        server = args.server if args.server is not None else socket.gethostname()
        rows = report(entry, root, server, args.name)
    except (OSError, ValueError, RuntimeError) as error:
        print(f"stunnel: {error}", file=sys.stderr)
        return 1
    for row in rows:
        line = json.dumps(row, ensure_ascii=False, separators=(",", ":"))
        sys.stdout.buffer.write(line.encode("utf-8") + b"\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
