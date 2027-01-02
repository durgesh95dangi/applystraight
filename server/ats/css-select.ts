// A small CSS selector engine for htmlparser2 documents, used by the HTML page
// (custom) method. Supported: tag, *, #id, .class, [attr], [attr=v], [attr~=v],
// [attr*=v], [attr^=v], [attr$=v], descendant (space) and child (>) combinators,
// and comma lists. Anything else is refused, so an admin sees a clear error.
import type { AnyNode, Element } from "domhandler";
import { isTag } from "domhandler";

type Attribute = {
  name: string;
  op: "" | "=" | "~=" | "*=" | "^=" | "$=";
  value: string;
};
type Compound = {
  tag: string | null;
  id: string | null;
  classes: string[];
  attributes: Attribute[];
};
// Right-most compound last; combinator[i] joins compound[i] and compound[i+1].
type Complex = { compounds: Compound[]; combinators: (" " | ">")[] };

export class SelectorError extends Error {}

const identifier = /^-?[A-Za-z_][A-Za-z0-9_-]*/;

function splitTop(source: string, separator: string) {
  const parts: string[] = [];
  let depth = 0,
    quote = "",
    start = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "[") depth++;
    else if (c === "]") depth--;
    else if (c === separator && depth === 0) {
      parts.push(source.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(source.slice(start));
  return parts;
}

function parseCompound(source: string): Compound {
  const compound: Compound = {
    tag: null,
    id: null,
    classes: [],
    attributes: [],
  };
  let rest = source;
  const tag = /^(\*|[A-Za-z][A-Za-z0-9-]*)/.exec(rest);
  if (tag) {
    compound.tag = tag[1] === "*" ? null : tag[1].toLowerCase();
    rest = rest.slice(tag[1].length);
  }
  while (rest) {
    if (rest[0] === "#" || rest[0] === ".") {
      const name = identifier.exec(rest.slice(1));
      if (!name) throw new SelectorError(`Invalid selector part "${rest}".`);
      if (rest[0] === "#") compound.id = name[0];
      else compound.classes.push(name[0]);
      rest = rest.slice(1 + name[0].length);
    } else if (rest[0] === "[") {
      const match =
        /^\[\s*([A-Za-z_][A-Za-z0-9_:-]*)\s*(?:(=|~=|\*=|\^=|\$=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+))\s*)?\]/.exec(
          rest,
        );
      if (!match)
        throw new SelectorError(`Invalid attribute selector "${rest}".`);
      compound.attributes.push({
        name: match[1].toLowerCase(),
        op: (match[2] ?? "") as Attribute["op"],
        value: match[3] ?? match[4] ?? match[5] ?? "",
      });
      rest = rest.slice(match[0].length);
    } else throw new SelectorError(`Unsupported selector part "${rest}".`);
  }
  return compound;
}

function parseComplex(source: string): Complex {
  const tokens = source
    .trim()
    .replace(/\s*>\s*/g, " > ")
    .split(/\s+/)
    .filter(Boolean);
  if (!tokens.length) throw new SelectorError("Empty selector.");
  const complex: Complex = { compounds: [], combinators: [] };
  let pending: " " | ">" | null = null;
  for (const token of tokens) {
    if (token === ">") {
      if (!complex.compounds.length || pending === ">")
        throw new SelectorError("Misplaced > in selector.");
      pending = ">";
      continue;
    }
    if (complex.compounds.length) complex.combinators.push(pending ?? " ");
    complex.compounds.push(parseCompound(token));
    pending = null;
  }
  if (pending) throw new SelectorError("Selector ends with >.");
  return complex;
}

const cache = new Map<string, Complex[]>();
export function parseSelector(source: string): Complex[] {
  let parsed = cache.get(source);
  if (!parsed) {
    parsed = splitTop(source, ",").map(parseComplex);
    if (cache.size > 200) cache.clear();
    cache.set(source, parsed);
  }
  return parsed;
}

function matchesCompound(element: Element, compound: Compound) {
  if (compound.tag && element.name.toLowerCase() !== compound.tag) return false;
  const attrs = element.attribs;
  if (compound.id && attrs.id !== compound.id) return false;
  if (compound.classes.length) {
    const list = (attrs.class ?? "").split(/\s+/);
    if (!compound.classes.every((name) => list.includes(name))) return false;
  }
  for (const rule of compound.attributes) {
    const value = attrs[rule.name];
    if (value === undefined) return false;
    if (rule.op === "=" && value !== rule.value) return false;
    if (rule.op === "~=" && !value.split(/\s+/).includes(rule.value))
      return false;
    if (rule.op === "*=" && !value.includes(rule.value)) return false;
    if (rule.op === "^=" && !value.startsWith(rule.value)) return false;
    if (rule.op === "$=" && !value.endsWith(rule.value)) return false;
  }
  return true;
}

function parentElement(node: Element): Element | null {
  const parent = node.parent;
  return parent && isTag(parent) ? parent : null;
}

function matchesFrom(
  element: Element,
  complex: Complex,
  index: number,
  root: AnyNode,
): boolean {
  if (!matchesCompound(element, complex.compounds[index])) return false;
  if (index === 0) return true;
  const combinator = complex.combinators[index - 1];
  let ancestor = parentElement(element);
  if (combinator === ">")
    return (
      !!ancestor &&
      ancestor !== root &&
      matchesFrom(ancestor, complex, index - 1, root)
    );
  while (ancestor && ancestor !== root) {
    if (matchesFrom(ancestor, complex, index - 1, root)) return true;
    ancestor = parentElement(ancestor);
  }
  return false;
}

function matches(element: Element, selectors: Complex[], root: AnyNode) {
  return selectors.some((complex) =>
    matchesFrom(element, complex, complex.compounds.length - 1, root),
  );
}

/** All elements under `root` (not root itself) matching `selector`, in document order. */
export function selectAll(
  selector: string,
  root: AnyNode,
  limit = 5000,
): Element[] {
  const selectors = parseSelector(selector),
    found: Element[] = [],
    stack: AnyNode[] = [...("children" in root ? root.children : [])].reverse();
  let visited = 0;
  while (stack.length && found.length < limit && visited++ < 200000) {
    const node = stack.pop()!;
    if (!isTag(node)) continue;
    if (matches(node, selectors, root)) found.push(node);
    for (let i = node.children.length - 1; i >= 0; i--)
      stack.push(node.children[i]);
  }
  return found;
}

export function selectOne(selector: string, root: AnyNode): Element | null {
  return selectAll(selector, root, 1)[0] ?? null;
}
