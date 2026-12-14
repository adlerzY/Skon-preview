import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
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
