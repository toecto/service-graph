"""Resolve configured Linux mount paths without inspecting live filesystems."""

import posixpath
import re
import sys
from collections import defaultdict


def unescape(field):
    return re.sub(r"\\([0-7]{3})", lambda m: chr(int(m[1], 8)), field)


def remote_base(source, kind, options):
    """Return a credential-free remote base, or None for a local filesystem."""
    if kind in ("smb", "smb3", "cifs", "smbfs"):
        scheme = "smb"
        unc = source.replace("\\", "/").removeprefix("smb:")
        if not unc.startswith("//"):
            raise ValueError
        host, _, folder = unc[2:].partition("/")
        if not folder:
            raise ValueError
        subdir = next((item[11:] for item in options if item.startswith("prefixpath=")), "")
        if subdir:
            folder += "/" + subdir
    elif kind in ("nfs", "nfs4", "sshfs", "fuse.sshfs") or (
            kind == "fuse" and source.startswith("sshfs#")):
        scheme = "nfs" if kind in ("nfs", "nfs4") else "sftp"
        source = source.removeprefix("sshfs#")
        match = re.fullmatch(r"(?:[^/]*@)?(\[[^\]]+\]|[^:/@]+):(.*)", source)
        if not match:
            raise ValueError
        host, folder = match.groups()
    else:
        return None
    host = host.rsplit("@", 1)[-1]
    if not re.fullmatch(r"\[[0-9a-fA-F:.]+\]|[\w.-]+", host):
        raise ValueError
    port = next((v[5:] for v in options if v.startswith("port=")), "")
    if port and port != "0":
        if not re.fullmatch(r"[0-9]{1,5}", port) or int(port) > 65535:
            raise ValueError
        if int(port) != {"smb": 445, "nfs": 2049, "sftp": 22}[scheme]:
            host += ":" + port
    path = posixpath.normpath("/" + folder.lstrip("/"))
    return f"{scheme}://{host}{path}"


def read_mounts(file):
    mounts = {}
    if not file.is_file():
        raise ValueError("Expected a regular fstab file")
    with file.open(encoding="utf-8-sig") as stream:
        for line, text in enumerate(stream, 1):
            fields = text.split()
            if not fields or fields[0].startswith("#"):
                continue
            if len(fields) < 3:
                raise ValueError(f"{file}:{line}: incomplete fstab entry")
            source, point, kind = map(unescape, fields[:3])
            if not point.startswith("/"):
                continue
            options = [unescape(v) for v in fields[3].split(",")] if len(fields) > 3 else []
            if "bind" in options or "rbind" in options:
                if not source.startswith("/"):
                    raise ValueError(f"{file}:{line}: expected an absolute bind source")
                base = posixpath.normpath(source)
            else:
                try:
                    base = remote_base(source, kind.lower(), options)
                except ValueError:
                    raise ValueError(f"{file}:{line}: invalid remote mount") from None
            # Keep local mounts too. They can shadow a remote parent directory.
            mounts[posixpath.normpath(point)] = base
    return mounts


def resolve(path, mounts):
    if not path.startswith("/") or path.startswith("//"):
        return None
    current = posixpath.normpath(path)
    visited = set()
    while True:
        point = current
        while point not in mounts and point != "/":
            point = posixpath.dirname(point)
        base = mounts.get(point)
        if not base:
            return None
        if point in visited:
            print("fstab: cyclic bind mount, keeping the local path", file=sys.stderr)
            return None
        visited.add(point)
        suffix = current[len(point):].lstrip("/")
        if not base.startswith("/"):
            return base.rstrip("/") + "/" + suffix if suffix else base
        current = posixpath.normpath(posixpath.join(base, suffix))


def apply_mounts(rows, file):
    """Rename clients and repair references within each node as one operation."""
    mounts = read_mounts(file)
    nodes = defaultdict(list)
    for row in rows:
        nodes[row["server"], row["nodeName"]].append(row)
    for records in nodes.values():
        reserved = set()
        changes = []
        for row in records:
            if row["record"] != "connector":
                continue
            remote = resolve(row["address"], mounts) if row["role"] == "client" else None
            if remote:
                changes.append((row, remote))
            else:
                reserved.add(row["name"])
        renamed = {}
        for row, remote in changes:
            label = remote.split("://", 1)[1]
            prefix, _, path = row["name"].partition(" ")
            if prefix in ("auth", "mirror") and path == row["address"]:
                label = f"{prefix} {label}"
            name = label
            index = 1
            while name in reserved:
                index += 1
                name = f"{label} #{index}"
            reserved.add(name)
            renamed[row["name"]] = name
            comment = "\n".join(filter(None, (row["address"], row.get("comment"))))
            row.update(name=name, address=remote, comment=comment)
        for row in records:
            if row["record"] == "proxy":
                for key in ("from", "to"):
                    row[key] = renamed.get(row[key], row[key])
