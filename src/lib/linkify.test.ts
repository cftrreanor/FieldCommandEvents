// Run with: npm test. The shared link rule (owner row 12, B14).
import assert from "node:assert/strict";
import { test } from "node:test";
import { linkParts, linkifyHtml } from "./linkify.ts";

test("an https address becomes a link, shortened, with the site", () => {
  const parts = linkParts("Any recipe works. Here's ours: https://www.allrecipes.com/recipe/23600/worlds-best-lasagna/.");
  assert.equal(parts.length, 3);
  assert.deepEqual(parts[1], { href: "https://www.allrecipes.com/recipe/23600/worlds-best-lasagna/", label: "allrecipes.com/recipe/…", site: "allrecipes.com" });
  // The trailing period stays text.
  assert.deepEqual(parts[2], { text: "." });
});

test("http, www, and javascript stay plain text", () => {
  for (const t of ["Ideas at http://example.com/salads", "Parking map at www.example.com/parking", "javascript:alert(1)", "https://localhost/x"])
    assert.deepEqual(linkParts(t), [{ text: t }]);
});

test("two links in one note both work", () => {
  const links = linkParts("See https://a.example.com and https://b.example.org/x, thanks").filter((p) => "href" in p);
  assert.equal(links.length, 2);
  assert.equal((links[1] as { label: string }).label, "b.example.org/x");
});

test("markup shows as text, and the email escapes it", () => {
  assert.deepEqual(linkParts("<b>bold</b>"), [{ text: "<b>bold</b>" }]);
  const html = linkifyHtml(`<b>Hi</b> & "you" https://example.com/a?b=<c>`);
  assert.ok(html.startsWith("&lt;b&gt;Hi&lt;/b&gt; &amp; &quot;you&quot; <a href=\"https://example.com/a?b=\""));
  assert.ok(!html.includes("<b>"));
  assert.ok(html.includes('rel="noopener noreferrer nofollow ugc"'));
  assert.ok(html.includes("&lt;c&gt;"));
});

test("a closing bracket that belongs to the address stays in it; one around it stays text", () => {
  const inside = linkParts("Like https://en.wikipedia.org/wiki/Fry_(cooking) for the fryer").filter((p) => "href" in p)[0] as { href: string };
  assert.equal(inside.href, "https://en.wikipedia.org/wiki/Fry_(cooking)");
  const around = linkParts("Bring cups (see https://example.com/cups).");
  assert.deepEqual(around.at(-1), { text: ")." });
  assert.equal((around[1] as { href: string }).href, "https://example.com/cups");
});

test("a bare site isn't named twice", () => {
  const html = linkifyHtml("Map at https://example.com");
  assert.ok(html.endsWith(">example.com</a>"));
  assert.ok(linkifyHtml("Map at https://example.com/map").endsWith("</a> (example.com)"));
});
