import assert from "node:assert/strict";
import test from "node:test";
import { can, canAny, cleanPermissions, firstAllowedPage, PERMISSION_KEYS, PRESETS, shopEditFieldsOnly, shopPatchNeeds } from "../lib/permissions.js";

const staff = (permissions, extra = {}) => ({ role: "staff", permissions, ...extra });

test("the super admin can do everything, a stranger nothing", () => {
  assert.equal(can({ role: "admin" }, "plan"), true);
  assert.equal(can({ role: "admin" }, "team"), true);
  assert.equal(can({ role: "owner" }, "shops_view"), false);
  assert.equal(can(null, "shops_view"), false);
});

test("a staff member can do only what is ticked", () => {
  const u = staff(["shops_view", "qr"]);
  assert.equal(can(u, "shops_view"), true);
  assert.equal(can(u, "qr"), true);
  assert.equal(can(u, "plan"), false);
  assert.equal(can(u, "delete"), false);
  assert.equal(canAny(u, ["plan", "qr"]), true);
  assert.equal(canAny(u, ["plan", "delete"]), false);
});

test("team management and backup are never available to staff, even if someone stored them", () => {
  const u = staff(["team", "backup", "shops_view"]);
  assert.equal(can(u, "team"), false);
  assert.equal(can(u, "backup"), false);
});

test("a switched-off staff member can do nothing", () => {
  assert.equal(can(staff(["shops_view"], { disabled: true }), "shops_view"), false);
});

test("cleanPermissions keeps only real keys, once each", () => {
  assert.deepEqual(cleanPermissions(["plan", "plan", "hack", 5, null, "shops_view"]), ["shops_view", "plan"]);
  assert.deepEqual(cleanPermissions("shops_view"), []);
  assert.deepEqual(cleanPermissions(undefined), []);
});

test("every preset uses real keys", () => {
  for (const p of PRESETS) assert.deepEqual(cleanPermissions(p.keys), p.keys.filter((k) => PERMISSION_KEYS.includes(k)));
  for (const p of PRESETS) assert.ok(p.keys.every((k) => PERMISSION_KEYS.includes(k)), p.id);
});

test("shop changes need the right permission: contact is shops_edit, money is plan", () => {
  assert.deepEqual(shopPatchNeeds({ name: "X", contactPhone: "98" }), ["shops_edit"]);
  assert.deepEqual(shopPatchNeeds({ status: "paused" }), ["plan"]);
  assert.deepEqual(shopPatchNeeds({ monthlyPrice: 1 }), ["plan"]);
  assert.deepEqual(shopPatchNeeds({ action: "extendPaid", months: 1 }), ["plan"]);
  assert.deepEqual(shopPatchNeeds({ name: "X", paidUntil: "2027-01-01" }).sort(), ["plan", "shops_edit"]);
  assert.deepEqual(shopPatchNeeds({ somethingNew: 1 }), ["plan"]); // an unknown field is treated as the stricter one
  assert.deepEqual(shopPatchNeeds({}), ["shops_edit"]);
  assert.deepEqual(shopPatchNeeds(null), ["shops_edit"]);
});

test("where a staff member lands", () => {
  assert.equal(firstAllowedPage({ role: "admin" }), "/app/admin");
  assert.equal(firstAllowedPage(staff(["shops_view"])), "/app/admin");
  assert.equal(firstAllowedPage(staff(["deals"])), "/app/admin/deals");
  assert.equal(firstAllowedPage(staff(["deals_billing"])), "/app/admin/deals/billing");
  assert.equal(firstAllowedPage(staff(["coin"])), "/app/admin/coin");
  assert.equal(firstAllowedPage(staff(["token"])), "/app/admin/token");
  assert.equal(firstAllowedPage(staff([])), "/app/admin/password");
});

test("a new shop made by someone without Plan & payment keeps only the identity and contact fields", () => {
  assert.deepEqual(shopEditFieldsOnly({ name: "X", slug: "x", monthlyPrice: 0, status: "active", offersEnabled: true, contactPhone: "98" }), { name: "X", slug: "x", contactPhone: "98" });
  assert.deepEqual(shopEditFieldsOnly(null), {});
  assert.deepEqual(shopEditFieldsOnly("nope"), {});
});
