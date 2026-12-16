import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const stub = code => ({ url: "data:text/javascript," + encodeURIComponent(code), shortCircuit: true });
registerHooks({
  resolve(id, context, next) {
    if (id === "server-only") return stub("export {}");
    if (id === "@/lib/storefrontCache") return stub("export const storefrontCache = fn => fn;");
    if (id === "./client") return stub("export const fetchGraphQL = (...args) => globalThis.fixtureQuery(...args);");
    if (id === "./auth") return next("./auth.ts", context);
    if (id === "@/lib/orderVisibility") return next("../orderVisibility.ts", context);
    return next(id, context);
  },
});
const { customerOrders } = await import("../src/lib/graphql/customerOrders.ts");
const { getSeoSitemapData } = await import("../src/lib/graphql/seo.ts");

test("private order read supplements only a missing payment on the first unfiltered page", async () => {
  const calls = [];
  let extra = { databaseId: 7, status: "PROCESSING" };
  globalThis.fixtureQuery = async (query, vars, tags, cache, token) => {
    calls.push({ query, vars, cache, token });
    if (query.includes("myOrderStatus")) return { myOrderStatus: extra };
    return { myOrders: { nodes: [{ databaseId: 8, status: "PENDING" }], pageInfo: { endCursor: "next" } } };
  };
  const page = await customerOrders("fixture", 7);
  assert.deepEqual(page.orders.map(o => o.databaseId), [7, 8]);
  assert.equal(page.pageInfo.endCursor, "next");
  assert.equal(calls[1].vars.orderId, 7);
  for (const options of [{ after: "next" }, { status: "PENDING" }, { search: "8" }]) {
    assert.equal((await customerOrders("fixture", 7, options)).orders.length, 1);
  }
  await customerOrders("fixture", 8);
  assert.equal(calls.length, 6);
  assert.ok(calls.every(call => call.cache === "no-store" && call.token === "fixture"));
  for (extra of [null, { databaseId: 9, status: "COMPLETED" }]) {
    assert.equal((await customerOrders("fixture", 7)).orders.length, 1);
  }
});

const lastPage = { hasNextPage: false, endCursor: null };
const emptyPage = { nodes: [], pageInfo: lastPage };
const emptyIndexes = { posts: emptyPage, productCategories: emptyPage, categories: emptyPage };

test("sitemap starts four independent reads and keeps region values on either plugin version", async () => {
  for (const legacy of [false, true]) {
    let calls = 0;
    globalThis.fixtureQuery = async (query, vars, tags, cache) => {
      calls++;
      assert.equal(cache, "no-store");
      if (query.includes("GetSeoProductIndex")) {
        if (legacy && query.includes("btlOfferedRegions")) return null;
        const regions = legacy ? { variationCards: [{ regionSlug: "us" }] } : { btlOfferedRegions: ["us"] };
        return { products: { nodes: [{ slug: "demo", productCategories: { nodes: [{ slug: "games" }] }, ...regions }], pageInfo: lastPage } };
      }
      return emptyIndexes;
    };
    const pending = getSeoSitemapData();
    assert.equal(calls, 4);
    const data = await pending;
    assert.deepEqual(data.products[0].offeredRegions, ["us"]);
    assert.equal(calls, legacy ? 5 : 4);
  }
});

test("partial sitemap is rejected instead of cached", async () => {
  globalThis.fixtureQuery = async query => query.includes("GetSeoProductIndex") ? null :
    emptyIndexes;
  await assert.rejects(getSeoSitemapData(), /sitemap_products_unavailable/);
});

test("sitemap retries an empty index on a smaller legacy query and rejects a missing catalog", async () => {
  let recover = true;
  globalThis.fixtureQuery = async query => {
    if (!query.includes("GetSeoProductIndex")) return {
      ...emptyIndexes, productCategories: { nodes: [{ slug: "games", count: 2 }], pageInfo: lastPage }
    };
    if (query.includes("btlOfferedRegions") || !recover) return { products: emptyPage };
    assert.doesNotMatch(query,/modified/);
    const item = {slug:"sample", variationCards:[{regionSlug:"us"}], productCategories:{nodes:[{slug:"games"}]}};
    return { products: { nodes: [item], pageInfo: lastPage } };
  };
  const index = await getSeoSitemapData();
  assert.equal(index.products[0].slug,"sample");
  assert.deepEqual(index.products[0].offeredRegions,["us"]);
  recover = false;
  await assert.rejects(getSeoSitemapData(),/sitemap_products_missing_from_catalog/);
});

test("incomplete product pages cannot silently truncate the sitemap", async () => {
  globalThis.fixtureQuery = async query => query.includes("GetSeoProductIndex")
    ? {products:{nodes:[{slug:"sample", productCategories:{nodes:[{slug:"games"}]}}],pageInfo:{hasNextPage:true,endCursor:"same"}}}
    : emptyIndexes;
  await assert.rejects(getSeoSitemapData(),/sitemap_products_incomplete/);
});

test("sitemap rejects missing or repeated pagination in related indexes", async () => {
  const product = { slug: "sample", productCategories: { nodes: [{ slug: "games" }] } };
  for (const [pattern, index] of [["GetSeoProductCategoryIndex", "productCategories"],
    ["GetSeoBlogCategoryIndex", "categories"], ["GetSeoBlogPostIndex", "posts"]]) {
    for (const pageInfo of [undefined, { hasNextPage: true, endCursor: "same" }]) {
      globalThis.fixtureQuery = async query => {
        if (query.includes(pattern)) return { [index]: { nodes: [], pageInfo } };
        if (query.includes("GetSeoProductIndex")) return { products: { nodes: [product], pageInfo: lastPage } };
        return emptyIndexes;
      };
      await assert.rejects(getSeoSitemapData(), new RegExp("sitemap_" + index + "_incomplete"));
    }
  }
});
