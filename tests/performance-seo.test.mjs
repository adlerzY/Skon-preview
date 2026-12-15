import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const stub = code => ({ url: "data:text/javascript," + encodeURIComponent(code), shortCircuit: true });
registerHooks({
  resolve(id, context, next) {
    if (id === "server-only") return stub("export {}");
    if (id === "next/cache") return stub("export const unstable_cache = fn => (...args) => { globalThis.lookups++; return fn(...args) };");
    if (id === "react") return stub("export const cache = fn => { let pending; return () => pending ??= fn() };");
    if (id === "./client") return stub("export const parsePrice = Number, fetchGraphQL = (...args) => globalThis.fixtureQuery(...args);");
    if (id === "@/lib/blogToc") return stub("export const extractTocAndInjectIds = () => {};");
    if (id === "@/lib/graphql") return stub("export const getSeoSitemapData = () => globalThis.sitemapFixture;");
    if (id === "@/lib/seo/site") return next("../lib/seo/site.ts", context);
    if (id === "@/lib/regions") return next(context.parentURL.endsWith("/app/sitemap.ts") ? "../lib/regions.ts" : "../regions.ts", context);
    if (["./utils","./fragments","../regions","./site","./category"].includes(id)) return next(id + ".ts", context);
    return next(id, context);
  },
});
const queries = await import("../src/lib/graphql/queries.ts");
const { productSchema } = await import("../src/lib/seo/jsonld.ts");
const { selectSeoCategory, absoluteUrl } = await import("../src/lib/seo/site.ts");

test("two consumers per public header and home resource share one request lookup", async () => {
  globalThis.lookups = 0;
  globalThis.fixtureQuery = async () => ({});
  for (const load of [queries.getHomeHeroData, queries.getHeaderRegionsData, queries.getHeaderPublicNavigationData]) {
    const [a,b] = await Promise.all([load(),load()]);
    assert.equal(a,b);
  }
  assert.equal(globalThis.lookups,3);
});

function categoryFixture(unavailable = 0) {
  const calls = [];
  globalThis.fixtureQuery = async (query, {first, after, regionSlug}, tags) => {
    assert.match(query, /first: \$first/);
    assert.ok(tags.includes("products-pricing"));
    assert.equal(regionSlug, "us");
    const start = Number(after ?? 0);
    const end = Math.min(start + first, 250);
    calls.push(end-start);
    const nodes = Array.from({length:end-start}, (_,i) => ({
      slug:"item-" + (i+start),
      archivePricing:{ price:"100", isAvailableInRegion:i+start >= unavailable },
    }));
    return {products:{nodes,pageInfo:{hasNextPage:end<250,endCursor:String(end)}}};
  };
  return calls;
}

test("related products exclude self and avoid reading the entire archive", async () => {
  const calls = categoryFixture();
  const related = await queries.getRelatedProducts("games","us","item-0");
  assert.deepEqual(related.map(p => p.slug), ["item-1","item-2","item-3","item-4","item-5"]);
  assert.deepEqual(calls, [6]);
  const all = await queries.getCategoryProducts("games","us");
  assert.equal(all.length,250);
  assert.deepEqual(calls,[6,100,100,50]);
});

test("related products continue past unavailable variations", async () => {
  const calls = categoryFixture(8);
  const related = await queries.getRelatedProducts("games","us","item-10");
  assert.deepEqual(related.map(p => p.slug), ["item-8","item-9","item-11","item-12","item-13"]);
  assert.deepEqual(calls,[6,100]);
});

test("canonical category skips placeholders and offers have no invented expiry", () => {
  assert.equal(selectSeoCategory([{slug:"home"},{slug:"uncategorized"},{slug:"games"}]).slug, "games");
  const product = {databaseId:10,name:"Sample",image:{sourceUrl:"/sample.webp"},parsedPrice:12000};
  const data = productSchema(product, "/eu/games/sample");
  assert.equal(data.image[0],absoluteUrl("/sample.webp"));
  assert.equal(data.offers.priceCurrency,"IRR");
  assert.equal(data.offers.price,"120000");
  assert.equal("priceValidUntil" in data.offers,false);
  assert.equal(productSchema({...product,parsedPrice:NaN},"/eu/games/sample").offers,undefined);
});

test("sitemap emits available product regions, primary categories and public info pages", async () => {
  const {default:sitemap} = await import("../src/app/sitemap.ts");
  globalThis.sitemapFixture = {
    products: [
      {slug:"sample", categories:[{slug:"home"},{slug:"games"}], offeredRegions:["us"], image:"/cover.webp"},
      {slug:"global", categories:[{slug:"games"}], offeredRegions:["us","eu"]},
    ],
    blogCategories:[], productCategories:[], blogPosts:[],
  };
  const entries = await sitemap();
  const urls = entries.map(e => new URL(e.url).pathname);
  assert.ok(urls.includes("/eu/about") && urls.includes("/eu/terms"));
  assert.ok(urls.includes("/eu/games/global"));
  assert.ok(!urls.includes("/eu/games/sample"));
  assert.deepEqual(entries.find(e => e.url === absoluteUrl("/us/games/sample")).images, [absoluteUrl("/cover.webp")]);
});
