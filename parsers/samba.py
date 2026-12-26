#!/usr/bin/env python3
"""Read smb.conf and emit a Service Graph JSONL report for Samba file shares."""

import argparse
from dataclasses import dataclass, field
import ipaddress
import json
from pathlib import Path
import re
import socket
import sys


@dataclass
class Section:
    name: str
    source: str
    settings: dict = field(default_factory=dict)


def lines(file):
    """Join continued lines and preserve punctuation inside parameter values."""
    pending = ""
    with file.open(encoding="utf-8-sig") as stream:
        for number, line in enumerate(stream, 1):
            line = line.strip()
            if not line or line.startswith(("#", ";")):
                continue
            if line.endswith("\\"):
                pending += line[:-1]
                continue
            yield number, pending + line
            pending = ""
    if pending:
        raise ValueError(f"{file}: unfinished continuation")


def expand(value, global_settings, server, source, share=None, address=None):
    local = global_settings.get("netbiosname", (server.split(".")[0],))[0]
    variables = {"%": "%", "L": local, "N": local, "h": server, "S": share,
                 "i": address, "j": re.sub(r"[.:]", "_", address) if address else None}
    missing = set()

    def replace(match):
        key = match[1]
        if variables.get(key):
            return variables[key]
        missing.add(match[0])
        return match[0]

    result = re.sub(r"%([A-Za-z%]|\$\([^)]+\))", replace, value)
    if missing:
        print(f"{source}: unresolved substitutions {', '.join(sorted(missing))}", file=sys.stderr)
    return result, bool(missing)


def boolean(value, where):
    if value.lower() in ("yes", "true", "1", "on"):
        return True
    if value.lower() in ("no", "false", "0", "off"):
        return False
    raise ValueError(f"{where}: invalid boolean setting")


def read_config(entry, root, server):
    defaults = Section("global", str(entry))
    shares = {}
    current = defaults

    def read(file, stack):
        nonlocal current
        file = file.resolve(strict=True)
        if file in stack:
            raise ValueError(f"{file}: include cycle")
        if not file.is_file():
            raise ValueError(f"{file}: expected a regular file")
        for number, line in lines(file):
            where = f"{file}:{number}"
            if line.startswith("["):
                if not line.endswith("]") or not line[1:-1].strip():
                    raise ValueError(f"{where}: invalid section")
                name = line[1:-1].strip()
                key = name.casefold()
                if key in ("global", "globals"):
                    current = defaults
                else:
                    current = shares.setdefault(key, Section(name, str(file)))
                continue

            parameter, sep, value = line.partition("=")
            if not sep or not parameter.strip():
                raise ValueError(f"{where}: expected parameter = value")
            key = "".join(parameter.lower().split())
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] == '"':
                value = value[1:-1]
            if key == "include":
                child, unresolved = expand(value, defaults.settings, server, where)
                if not unresolved and child:
                    read(root / child, stack + (file,))
                continue
            if key == "copy":
                template = shares.get(value.casefold())
                if template is None or template is current or current is defaults:
                    raise ValueError(f"{where}: copy requires a preceding share")
                current.settings = {**template.settings, **current.settings}
                continue

            key = {"directory": "path", "printok": "printable", "writeable": "writable"}.get(key, key)
            if key in ("readonly", "writable", "printable", "available", "bindinterfacesonly"):
                value = boolean(value, where)
                if key == "writable":
                    key, value = "readonly", not value
            elif key in ("smbports", "serversmbtransports"):
                key = "serversmbtransports"
                value = transports(value, where, current.settings.get(key, (DEFAULT_PORTS,))[0])
            elif key not in ("interfaces", "netbiosname", "path"):
                continue
            current.settings[key] = (value, str(file))

    read(entry, ())
    return defaults.settings, shares.values()


DEFAULT_PORTS = frozenset({(139, "nbt"), (445, "smb")})


def transports(value, where, previous):
    defaults = {"tcp": 445, "nbt": 139, "quic": 443}
    ports = set(previous) if value.startswith(("+", "-")) else set()
    for token in re.split(r"[,\s]+", value.lower()):
        if not token:
            continue
        match = re.fullmatch(r"([+-]?)(?:(tcp|nbt|quic)(?::([0-9]+))?|([0-9]+))", token)
        if not match:
            raise ValueError(f"{where}: invalid SMB transport")
        sign, kind, explicit, numeric = match.groups()
        port = int(explicit or numeric or defaults[kind])
        if not 1 <= port <= 65535:
            raise ValueError(f"{where}: invalid SMB port")
        if numeric:
            kind = "nbt" if port == 139 else "tcp"
        pair = (port, "smb" if kind == "tcp" else kind)
        if sign == "-":
            ports.discard(pair)
        else:
            ports.add(pair)
    if not ports:
        raise ValueError(f"{where}: empty SMB transport list")
    return ports


def bindings(settings, server):
    if not settings.get("bindinterfacesonly", (False,))[0]:
        return ["0.0.0.0"], ["0.0.0.0"]
    value, source = settings.get("interfaces", ("", "smb.conf"))
    hosts = {}
    interfaces = set()
    unknown = False
    for token in re.split(r"[,\s]+", value.strip()):
        if not token:
            continue
        device = token.split(";", 1)[0]
        try:
            interface = ipaddress.ip_interface(device)
        except ValueError:
            interfaces.add(device)
            unknown = True
            continue
        network = interface.network
        if network.num_addresses > 2 and interface.ip == network.network_address:
            interfaces.add(str(network))
            unknown = True
            continue
        interfaces.add(str(interface.ip))
        hosts[str(interface.ip)] = None
    if unknown or not hosts:
        if not server:
            raise ValueError(f"{source}: cannot resolve interfaces without --server")
        print(f"{source}: unknown interface address, using --server", file=sys.stderr)
        hosts[server] = None
    return list(hosts), sorted(interfaces or hosts)


def report(entry, root, server, prefix, remote_path=None):
    defaults, shares = read_config(entry, root, server)
    hosts, interfaces = bindings(defaults, server)
    ports = defaults.get("serversmbtransports", (DEFAULT_PORTS,))[0]
    endpoints = ",".join(f"{port}:{kind}" for port, kind in sorted(ports))
    netbios = defaults.get("netbiosname", ("",))[0]
    name = " ".join(filter(None, (prefix, ",".join(interfaces), endpoints, netbios)))
    rows = []
    used = set()
    clients = {}

    def add(record, source, **fields):
        rows.append(dict(record=record, server=server, nodeName=name, **fields, source=source))

    def connector(label, role, direction, address, source, **fields):
        candidate = label
        index = 1
        while candidate in used:
            index += 1
            candidate = f"{label} #{index}"
        used.add(candidate)
        add("connector", source, name=candidate, role=role, direction=direction, address=address, **fields)
        return candidate

    add("node", str(entry), type="service")
    for share in shares:
        if share.name.casefold() in ("homes", "printers", "ipc$"):
            continue
        settings = {**defaults, **share.settings}
        if settings.get("printable", (False,))[0] or not settings.get("available", (True,))[0]:
            continue
        raw, source = settings.get("path", ("", share.source))
        if not raw:
            print(f"{share.source}: skipping share without a path", file=sys.stderr)
            continue
        readonly = settings.get("readonly", (True,))[0]
        for host in hosts:
            authority = f"[{host}]" if ":" in host and not host.startswith("[") else host
            address = f"smb://{authority}/{share.name}"
            label = share.name if len(hosts) == 1 else f"{authority}/{share.name}"
            try:
                ip = None if ipaddress.ip_address(host).is_unspecified else host
            except ValueError:
                ip = None
            path, _ = expand(raw, defaults, server, source, share.name, ip)
            remote = remote_path(path) if remote_path else None
            fields = {} if remote else {"comment": path}
            entrance = connector(label, "listener", "out" if readonly else "dual", address, share.source, **fields)
            if not remote:
                continue
            # The same directory can be exported with different permissions.
            key = path, readonly
            if key not in clients:
                clients[key] = connector(remote.split("://", 1)[1], "client",
                                         "in" if readonly else "dual", remote, source, comment=path)
            add("proxy", share.source, **{"from": entrance, "to": clients[key]})
    return rows


class ReportParser(argparse.ArgumentParser):
    def print_help(self, file=None):
        super().print_help(file=sys.stderr)

    def error(self, message):
        self.print_help()
        self.exit(2, f"{self.prog}: error: {message}\n")


def main():
    parser = ReportParser(description=__doc__, allow_abbrev=False,
                          epilog="Example: python3 parsers/samba.py --config /etc/samba/smb.conf")
    parser.add_argument("--config", required=True, help="Entry configuration file")
    parser.add_argument("--fstab", type=Path, help="Optional Linux mount table for local directories")
    parser.add_argument("--root", type=Path, help="Base directory for relative paths (default: config directory)")
    parser.add_argument("--server", help="Graph server identity (default: local hostname)")
    parser.add_argument("--name", default="samba", help="Node name prefix (default: %(default)s)")
    args = parser.parse_args()
    if not args.config.strip():
        parser.error("--config requires a file path")
    try:
        entry = (args.root or Path.cwd()) / args.config
        root = (args.root or entry.parent).resolve()
        entry = entry.absolute()
        server = args.server if args.server is not None else socket.gethostname()
        remote_path = None
        if args.fstab is not None:
            # The parser must not create a bytecode cache in its own directory.
            sys.dont_write_bytecode = True
            from _mounts import mount_resolver
            remote_path = mount_resolver((args.root or Path.cwd()) / args.fstab)
        rows = report(entry, root, server, args.name, remote_path)
    except (OSError, ValueError, RuntimeError) as error:
        print(f"samba: {error}", file=sys.stderr)
        return 1
    for row in rows:
        line = json.dumps(row, ensure_ascii=False, separators=(",", ":"))
        sys.stdout.buffer.write(line.encode("utf-8") + b"\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
