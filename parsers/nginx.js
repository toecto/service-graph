#!/usr/bin/env node
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { parseArgs } = require('node:util')

// Split nginx syntax outside quotes, comments and variable references.
function* tokens(text, file) {
  let value = '', quote = '', active = false, line = 1, start = 1
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (!active && ch === '#') {
      while (i < text.length && text[i] !== '\n') i++
      line++
      continue
    }
    if (!quote && (/\s/.test(ch) || ';{}'.includes(ch))) {
      if (active) yield { value, line: start }
      active = false
      value = ''
      if (ch === '\n') line++
      if (';{}'.includes(ch)) yield { symbol: ch, line }
      continue
    }
    if (!active) start = line
    active = true
    if (ch === '\\') {
      const next = text[++i]
      if (!next) throw Error(`${file}:${line}: incomplete escape`)
      value += ({ n: '\n', r: '\r', t: '\t' })[next] ??
        (/[\s"'\\;{}#]/.test(next) ? next : ch + next)
    } else if (quote && ch === quote) quote = ''
    else if (!quote && (ch === '"' || ch === "'")) quote = ch
    else if (ch === '$' && text[i + 1] === '{') {
      const end = text.indexOf('}', i + 2)
      if (end < 0) throw Error(`${file}:${line}: incomplete variable`)
      value += text.slice(i, end + 1)
      i = end
    } else {
      if (ch === '\n') line++
      value += ch
    }
  }
  if (active) throw Error(`${file}:${start}: unfinished directive`)
}

function readConfig(file, root, stack = []) {
  const real = fs.realpathSync(path.resolve(root, file))
  if (stack.includes(real)) throw Error('Include cycle at ' + file)
  if (!fs.statSync(real).isFile()) throw Error('Expected a regular file at ' + file)
  const result = [], levels = [result]
  let words = [], where
  for (const token of tokens(fs.readFileSync(real, 'utf8'), file)) {
    if (!words.length) where = file + ':' + token.line
    if (!token.symbol) {
      words.push(token.value)
      continue
    }
    if (token.symbol === '}') {
      if (words.length || levels.length === 1) throw Error(where + ': unexpected closing brace')
      levels.pop()
      continue
    }
    const [name, ...args] = words
    words = []
    if (!name) throw Error(where + ': missing directive name')
    const parent = levels.at(-1)
    if (name === 'include') {
      if (args.length !== 1 || token.symbol !== ';') throw Error(where + ': invalid include')
      const mask = args[0]
      const files = /[*?\[]/.test(mask) ? fs.globSync(mask, { cwd: root }).sort() : [mask]
      for (const child of files) parent.push(...readConfig(child, root, [...stack, real]))
    } else {
      const children = []
      parent.push({ name, args, children, where })
      if (token.symbol === '{') levels.push(children)
    }
  }
  if (levels.length > 1 || words.length) throw Error(file + ': unfinished block or directive')
  return result
}

const all = (block, name) => block.filter(d => d.name === name)
const first = (block, name) => block.find(d => d.name === name)

function bindings(servers) {
  const groups = new Map()
  for (const { children } of servers) {
    const names = all(children, 'server_name').flatMap(d => d.args).filter(Boolean)
    const listens = all(children, 'listen')
    if (!listens.length) listens.push({ args: ['80'] })
    for (const { args: [address, ...flags], where } of listens) {
      if (!address || address.startsWith('unix:')) {
        console.error(where + ': unsupported HTTP binding')
        continue
      }
      const match = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(address)
      if (!match) throw Error(where + ': invalid listen address')
      const portOnly = /^\d+$/.test(address)
      const port = Number(portOnly ? address : match[2] || 80)
      const host = portOnly || match[1] === '*' ? '0.0.0.0' : match[1].toLowerCase()
      const key = host + ':' + port
      if (!groups.has(key)) groups.set(key, { host, port, ssl: false, sites: new Map() })
      const group = groups.get(key)
      group.ssl ||= flags.includes('ssl') || first(children, 'ssl')?.args[0] === 'on'
      group.sites.set(children, names)
    }
  }
  const origins = new Map(servers.map(s => [s.children, new Set()]))
  for (const { host, port, ssl, sites } of groups.values()) {
    const loopback = /^(localhost|127(?:\.\d+){3}|\[::1\])$/.test(host)
    const suffix = port === (ssl ? 443 : 80) ? '' : ':' + port
    for (const [site, names] of sites) {
      const fallback = loopback && names.includes('localhost') ? 'localhost' : host === '[::]' ? '0.0.0.0' : host
      const hosts = sites.size > 1 && names.length ? names : [fallback]
      for (const name of hosts) origins.get(site).add((ssl ? 'https://' : 'http://') + name + suffix)
    }
  }
  return origins
}

function locations(site, inheritedRoot) {
  const list = []
  function visit(block, base, hidden, parent) {
    for (const d of all(block, 'location')) {
      const uri = d.args.at(-1)
      if (!uri) throw Error(d.where + ': missing location')
      const modifier = d.args.length > 1 ? d.args[0] : ''
      const internal = hidden || uri.startsWith('@') || !!first(d.children, 'internal')
      const directory = first(d.children, 'alias') || first(d.children, 'root') || base
      const loc = { ...d, uri, modifier, internal, directory, parent }
      list.push(loc)
      visit(d.children, directory, internal, loc)
    }
  }
  visit(site, first(site, 'root') || inheritedRoot, false, null)
  return list
}

// Only the last try_files argument triggers a new location search.
function lookup(list, uri, parent = null) {
  if (uri.startsWith('@')) return list.find(l => l.uri === uri)
  const level = list.filter(l => l.parent === parent)
  const exact = level.find(l => l.modifier === '=' && l.uri === uri)
  if (exact) return exact
  const prefix = level.filter(l => ['', '^~'].includes(l.modifier) && uri.startsWith(l.uri))
    .sort((a, b) => b.uri.length - a.uri.length)[0]
  if (prefix) {
    const nested = lookup(list, uri, prefix)
    if (nested || prefix.modifier === '^~') return nested || prefix
  }
  for (const l of level) {
    if (!['~', '~*'].includes(l.modifier)) continue
    try {
      if (new RegExp(l.uri, l.modifier === '~*' ? 'i' : '').test(uri)) return l
    } catch {
      console.error(l.where + ': unsupported location expression')
    }
  }
  return prefix
}

function destinations(list, site) {
  const exits = new Map()
  for (const loc of list) {
    const paths = new Set()
    const directives = loc.children.flatMap(d => d.name === 'if' ? d.children : [d])
    const passes = all(directives, 'proxy_pass')
    for (const d of passes) {
      const url = d.args[0]?.split(/[?#]/)[0].replace(/^(https?:\/\/)[^/]*@/i, '$1')
      if (url) paths.add(url)
    }
    const tries = first(directives, 'try_files') || first(site, 'try_files')
    const base = loc.directory?.args[0]
    if (base && (!passes.length || tries || directives.includes(loc.directory))) paths.add(base)
    let next
    if (tries) {
      for (let file of tries.args.slice(0, -1)) {
        if (file === '.' || file === './') continue
        if (loc.directory?.name === 'alias' && file.startsWith(loc.uri)) file = file.slice(loc.uri.length)
        if (base && /^\$\{?uri\}?\/?$/.test(file)) continue
        if (file) paths.add(base ? path.posix.join(base, file) : file)
      }
      const target = tries.args.at(-1)?.split('?')[0]
      if (target && !/^=\d+$/.test(target)) {
        if (!target.includes('$')) next = lookup(list, target)
        if (!next) console.error(tries.where + ': unresolved try_files redirect')
        else if (target.startsWith('/') && next.directory && !first(next.children, 'proxy_pass')) {
          const dir = next.directory
          const relative = dir.name === 'alias' && target.startsWith(next.uri) ? target.slice(next.uri.length) : target
          paths.add(path.posix.join(dir.args[0], relative))
        }
      }
    }
    exits.set(loc, { paths, next })
  }
  return function follow(start) {
    const result = new Set(), visited = new Set()
    let current = start
    while (current) {
      if (visited.has(current)) {
        console.error(start.where + ': internal redirect cycle')
        break
      }
      visited.add(current)
      const { paths, next } = exits.get(current)
      for (const address of paths) result.add(address)
      current = next
    }
    return result
  }
}

function report(config, server, nodeName) {
  const rows = [], connectors = new Set(), routes = new Set()
  function add(record, fields) {
    rows.push(JSON.stringify({ record, server, nodeName, ...fields, source: 'nginx' }))
  }
  function connector(role, address, modifier = '') {
    const name = (role === 'listener' ? 'Listen ' : 'Target ') + (modifier ? modifier + ' ' : '') + address
    if (!connectors.has(name)) {
      connectors.add(name)
      add('connector', { name, role, direction: 'dual', address })
    }
    return name
  }
  add('node', { type: 'service' })
  const contexts = all(config, 'http').map(d => d.children)
  if (first(config, 'server')) contexts.push(config)
  for (const http of contexts) {
    for (const [site, origins] of bindings(all(http, 'server'))) {
      const list = locations(site, first(http, 'root'))
      const follow = destinations(list, site)
      for (const loc of list) {
        if (loc.internal) continue
        const targets = follow(loc)
        for (const origin of origins) {
          const from = connector('listener', origin + (loc.uri.startsWith('/') ? '' : '/') + loc.uri, loc.modifier)
          for (const address of targets) {
            const to = connector('client', address)
            const key = JSON.stringify([from, to])
            if (!routes.has(key)) add('proxy', { from, to })
            routes.add(key)
          }
        }
      }
    }
  }
  return rows.join('\n') + '\n'
}

try {
  const { values } = parseArgs({ options: {
    config: { type: 'string', default: 'nginx.conf' },
    root: { type: 'string', default: '/etc/nginx/' },
    server: { type: 'string', default: '' },
    name: { type: 'string', default: 'nginx' },
    help: { type: 'boolean' }
  } })
  if (values.help) {
    console.error('Usage: node parsers/nginx.js [--config nginx.conf] [--root /etc/nginx/] [--server HOST] [--name nginx]')
  } else {
    const config = readConfig(values.config, path.resolve(values.root))
    process.stdout.write(report(config, values.server, values.name))
  }
} catch (error) {
  console.error('nginx: ' + error.message)
  process.exitCode = 1
}
