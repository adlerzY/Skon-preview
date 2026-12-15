import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./variationMatcher") return next("./variationMatcher.ts", context);
    if (specifier === "@/lib/regions") return next(new URL("../src/lib/regions.ts", import.meta.url).href, context);
    return next(specifier, context);
  },
});
const { reviewCart, payableItems } = await import("../src/lib/cartReview.ts");
const { mergeOrderStatus, orderNeedsPolling } = await import("../src/lib/orderStatus.ts");
const { productRegions, findFirstValidAttributes } = await import("../src/components/product/variationMatcher.ts");

const first = { id: "a", deliveryMethod: "gift", productId: 1, variationId: 10, price: 500, quantity: 1 };
const second = { id: "b", deliveryMethod: "code", productId: 1, variationId: 11, price: 600, quantity: 2 };
const rows = [first, second];
const quote = (index, unitPrice, status = "price_changed") => ({ ...rows[index], index, unitPrice, status });

test("price increase is held, decrease immediately reduces payable amount", () => {
  const changes = reviewCart(rows, [quote(1, 550), quote(0, 700)]);
  const next = rows.map(row => ({ ...row, ...changes.get(row.id) }));
  assert.equal(next[0].price, 500);
  assert.equal(next[0].review.price, 700);
  assert.deepEqual(payableItems(next).map(item => item.price * item.quantity), [1100]);
});

test("stock and unavailable rows never enter checkout", () => {
  const changes = reviewCart(rows, [quote(0, null, "unavailable"), quote(1, 600, "out_of_stock")]);
  assert.deepEqual(payableItems(rows.map(row => ({ ...row, ...changes.get(row.id) }))), []);
});

test("mismatched, partial and duplicate quote results fail closed", () => {
  assert.equal(reviewCart([first], [{ ...quote(0, 500), deliveryMethod: "code" }]), null);
  assert.equal(reviewCart(rows, []), null);
  assert.equal(reviewCart(rows, [quote(0, 500), quote(0, 500)]), null);
  assert.equal(reviewCart([second], [quote(0, 500)]), null);
  assert.equal(reviewCart([first], [quote(0, null, "ok")]), null);
});

test("status updates preserve metadata and match order and line IDs", () => {
  const order = { databaseId: 7, status: "PROCESSING", lineItems: {nodes: [
    { databaseId: 4, cdkeyReady: false, metaData: [{key:"روش تحویل",value:"code"}] },
    { databaseId: 5, cdkeyReady: false, metaData: [{key:"روش تحویل",value:"gift"}] },
  ]} };
  assert.equal(orderNeedsPolling(order), true);
  const patch = {databaseId:7,status:"PROCESSING",lineItems:{nodes:[{databaseId:4,cdkeyReady:true}]}};
  assert.equal(mergeOrderStatus(order, {...patch,databaseId:8}), order);
  const result = mergeOrderStatus(order, patch);
  assert.equal(orderNeedsPolling(result), false);
  assert.equal(result.lineItems.nodes[0].metaData[0].value, "code");
  assert.equal(result.lineItems.nodes[1].cdkeyReady, false);
  assert.equal(orderNeedsPolling({status:"PENDING",paymentState:"verified"}), true);
});

test("regions require an available delivery and no duplicate aliases", () => {
  const noStock = { regionSlug: "eu", parsedCodePrice: 300, codeStockCount: 0 };
  assert.deepEqual(productRegions([noStock]), []);
  assert.deepEqual(productRegions([noStock, {...noStock,parsedGiftPrice:200},
    {regionSlug:"اروپا",parsedPrice:100}, {regionSlug:"us", parsedCodePrice:100,codeStockCount:1}]), ["eu","us"]);
});

test("switching regions rejects an unavailable edition", () => {
  const groups = [{name:"edition",values:[{value:"base"},{value:"deluxe"}]}];
  const cards = [{attributes:[{name:"edition",value:"base"}],parsedPrice:200},
    {attributes:[{name:"edition",value:"deluxe"}],parsedCodePrice:300,codeStockCount:0}];
  assert.deepEqual(findFirstValidAttributes(cards, groups, null, "deluxe"), {edition:"base"});
});

test("payment return stays responsive with many pending orders and pagination", async () => {
  const { nextPollId, appendOrders } = await import("../src/lib/orderStatus.ts");
  const ids = [45, 80, 79, 78];
  assert.deepEqual(Array.from({ length: 10 }, (_, n) => nextPollId(ids, 45, n)),
    [45, 45, 45, 45, 80, 45, 79, 45, 78, 45]);
  assert.equal(nextPollId(ids, undefined, 2), 79);
  const old = [{ databaseId: 45, ready: true }];
  assert.deepEqual(appendOrders(old, [{ databaseId: 45, ready: false }, { databaseId: 44 }]),
    [...old, { databaseId: 44 }]);
});

test("payment banner follows verified order state and disappears when filtered out", async () => {
  const { resolvePaymentBanner } = await import("../src/lib/paymentBanner.ts");
  assert.equal(resolvePaymentBanner("processing", 4, []), null);
  for (const status of ["FAILED", "CANCELLED"]) {
    assert.deepEqual(resolvePaymentBanner("success", 4, [{ databaseId: 4, status }]),
      { result: status.toLowerCase(), polling: false });
  }
  assert.equal(resolvePaymentBanner("processing", 4, [{ databaseId: 4, status: "REFUNDED" }]), null);
});

test("canonical region uses catalog order independent of inventory and variation order", async () => {
  const { productSeoRegion } = await import("../src/lib/regions.ts");
  assert.equal(productSeoRegion(["ua", "america", "eu-global"]), "eu");
  assert.equal(productSeoRegion(["ua", "us"]), "us");
  assert.equal(productSeoRegion(["us", "ua"]), "us");
  assert.equal(productSeoRegion([null, "اوکراین"]), "ua");
  assert.equal(productSeoRegion([]), "eu");
});

test("delivery labels cannot resurrect a disabled method or override its price", async () => {
  const { aggregateVariation } = await import("../src/components/product/variationAggregate.ts");
  const card = { databaseId: 1, parsedPrice: 100, parsedGiftPrice: "disabled", parsedCodePrice: "disabled",
    attributes: [{ name: "edition", value: "Gift Card Code" }], codeStockCount: 1 };
  const direct = aggregateVariation([card], [], {}, null, {});
  assert.equal(direct.parsedGiftPrice, "disabled");
  assert.equal(direct.parsedCodePrice, "disabled");
  const code = aggregateVariation([{ ...card, parsedCodePrice: 150 }], [], {}, null, {});
  assert.equal(code.parsedCodePrice, 150);
  assert.equal(code.variationIdsByDelivery.code, 1);
});

test("gift-only and code-only variations keep the right ID and stock requirements", async () => {
  const { aggregateVariation } = await import("../src/components/product/variationAggregate.ts");
  const { singleDelivery, buildGroupedAttributes } = await import("../src/components/product/variationMatcher.ts");
  const base = { parsedPrice: null, attributes: [{ name: "edition", value: "Gift Card" }] };
  const gift = { ...base, databaseId: 7, parsedGiftPrice: 140, parsedCodePrice: "disabled" };
  const code = { ...base, databaseId: 9, parsedGiftPrice: "disabled", parsedCodePrice: 150, codeStockCount: 1 };
  const combine = cards => aggregateVariation(cards, [], {}, null, {});
  assert.equal(buildGroupedAttributes([gift])[0].name, "edition");
  assert.equal(singleDelivery(combine([gift])), "gift");
  assert.equal(singleDelivery(combine([code])), "code");
  assert.equal(singleDelivery(combine([{ ...code, codeStockCount: 0 }])), null);
  const both = combine([gift, code]);
  assert.equal(singleDelivery(both), null);
  assert.deepEqual(both.variationIdsByDelivery, { gift: 7, code: 9 });
  assert.equal(both.parsedPrice, null);
});
