import { describe, expect, it } from "vitest";
import { summarizePayments, summarizeRegistrations } from "@/modules/admin/stats";
import { csvCell, toCsv } from "@/modules/admin/csv";
import { adminUserSchema, editionSettingsSchema, editionSiteConfigSchema, isoToIstInput, istToIso, paymentSettingsSchema, referralCodeSchema, registrationReferenceSettingsSchema } from "@/modules/admin/schemas";
import { can, PERMISSIONS, ROLE_PERMISSIONS } from "@/lib/rbac";

describe("dashboard stats", () => {
  const rows = [
    { status: "confirmed", category: "student" }, { status: "confirmed", category: "entrepreneur" },
    { status: "payment_pending", category: "student" }, { status: "under_verification", category: "student" },
    { status: "rejected", category: "student" }, { status: "waitlisted", category: "general_public" },
  ];
  it("pending excludes confirmed/rejected/waitlisted; seats use confirmed only", () => {
    const s = summarizeRegistrations(rows, 200, 1);
    expect(s).toMatchObject({ total: 6, confirmed: 2, pending: 2, availableSeats: 198, checkedIn: 1, attendanceRate: 50 });
    expect(s.byCategory.student).toBe(4);
  });
  it("available seats never negative; no division by zero", () => {
    expect(summarizeRegistrations(rows, 1).availableSeats).toBe(0);
    expect(summarizeRegistrations([], 200).attendanceRate).toBe(0);
  });
  it("counts a pending advance hold against capacity without calling it confirmed", () => {
    const s = summarizeRegistrations([{ status: "payment_pending", category: "student", seat_held: true }], 2);
    expect(s).toMatchObject({ confirmed: 0, held: 1, availableSeats: 1 });
  });
  it("collection = verified less refunds, per currency; counts awaiting verification", () => {
    const p = summarizePayments([
      { status: "verified", amount: 1000, refunded: 0, currency: "INR" },
      { status: "partially_refunded", amount: 1000, refunded: 400, currency: "INR" },
      { status: "refunded", amount: 1000, refunded: 1000, currency: "INR" },
      { status: "proof_submitted", amount: 1000, refunded: 0, currency: "INR" },
      { status: "rejected", amount: 1000, refunded: 0, currency: "INR" },
    ]);
    expect(p.net.INR).toBe(1600); expect(p.awaitingVerification).toBe(1);
  });
});

describe("csv export", () => {
  it("neutralises formula injection but keeps phone numbers", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("@cmd")).toBe("'@cmd"); expect(csvCell("-1+1")).toBe("'-1+1");
    expect(csvCell("+919876543210")).toBe("+919876543210");
    expect(csvCell("+cmd|x")).toBe("'+cmd|x");
  });
  it("quotes commas/newlines and adds a BOM", () => {
    expect(csvCell("a,b")).toBe('"a,b"'); expect(csvCell("l1\nl2")).toBe('"l1\nl2"'); expect(csvCell(null)).toBe("");
    expect(toCsv(["A"], [["x"]]).startsWith("﻿")).toBe(true);
  });
});

describe("settings validation", () => {
  it("converts IST datetime-local to UTC and back", () => {
    expect(istToIso("2026-12-19T09:00")).toBe("2026-12-19T03:30:00.000Z");
    expect(isoToIstInput("2026-12-19T03:30:00.000Z")).toBe("2026-12-19T09:00");
    expect(istToIso("")).toBeNull(); expect(() => istToIso("nope")).toThrow();
  });
  it("edition: rejects negative capacity and non-WhatsApp group links", () => {
    const base = { title: "Edition 3", capacity: "200", status: "active" };
    expect(editionSettingsSchema.safeParse(base).success).toBe(true);
    expect(editionSettingsSchema.safeParse({ ...base, capacity: "-1" }).success).toBe(false);
    expect(editionSettingsSchema.safeParse({ ...base, whatsapp_group_url: "https://evil.example/x" }).success).toBe(false);
    expect(editionSettingsSchema.safeParse({ ...base, whatsapp_group_url: "https://chat.whatsapp.com/AbC123" }).success).toBe(true);
  });
  it("edition appearance only accepts PDF brochures in the edition folder", () => {
    const base = {
      editionId: "00000000-0000-4000-8000-000000000000", code: "INF1",
      primary: "#c8102e", secondary: "#a50d26", deep: "#2b0a10", surface: "#fff1f3",
      text: "#2b0a10", accent: "#c8102e", gradient_start: "#8e0b20", gradient_end: "#c8102e",
      pattern_type: "none", pattern_color: "#c8102e", pattern_size: "24",
      logo_path: "", logo_alt: "", speaker_path: "", speaker_alt: "", speaker_style: "cutout",
      flag_path: "", skyline_path: "",
    };
    expect(editionSiteConfigSchema.safeParse({ ...base, brochure_path: "editions/3f2a9c1e-5b7d-4e8a-9c3f-1a2b3c4d5e6f.pdf" }).success).toBe(true);
    expect(editionSiteConfigSchema.safeParse({ ...base, brochure_path: "branding/3f2a9c1e-5b7d-4e8a-9c3f-1a2b3c4d5e6f.pdf" }).success).toBe(false);
  });
  it("payment settings: validates UPI id, bank details, fee, currency", () => {
    const base = { fee_amount: "1000", currency: "inr", verification_mode: "manual" };
    expect(paymentSettingsSchema.parse(base).currency).toBe("INR");
    expect(paymentSettingsSchema.safeParse({ ...base, upi_id: "bad" }).success).toBe(false);
    expect(paymentSettingsSchema.safeParse({ ...base, upi_id: "a.b@okbank" }).success).toBe(true);
    expect(paymentSettingsSchema.safeParse({ ...base, ifsc: "XYZ" }).success).toBe(false);
    expect(paymentSettingsSchema.parse({ ...base, iban: "gb82 west 1234 5698 7654 32", swift_code: "deutdeff" })).toMatchObject({ iban: "GB82WEST12345698765432", swift_code: "DEUTDEFF" });
    expect(paymentSettingsSchema.safeParse({ ...base, iban: "invalid" }).success).toBe(false);
    expect(paymentSettingsSchema.safeParse({ ...base, swift_code: "bad" }).success).toBe(false);
    expect(paymentSettingsSchema.safeParse({ ...base, fee_amount: "-5" }).success).toBe(false);
  });
  it("admin user: requires a strong-enough password and valid role", () => {
    const base = { email: "A@x.com", display_name: "Ann", role: "finance_admin", password: "correct-horse-battery", edition_ids: ["00000000-0000-4000-8000-000000000000"] };
    expect(adminUserSchema.parse(base).email).toBe("a@x.com");
    expect(adminUserSchema.safeParse({ ...base, password: "short" }).success).toBe(false);
    expect(adminUserSchema.safeParse({ ...base, role: "root" }).success).toBe(false);
    const unassigned = adminUserSchema.safeParse({ ...base, edition_ids: [] });
    expect(unassigned.success).toBe(false);
    if (!unassigned.success) expect(unassigned.error.issues.some((issue) => issue.message === "edition_assignment_required")).toBe(true);
    expect(adminUserSchema.safeParse({ ...base, role: "super_admin", edition_ids: [] }).success).toBe(true);
  });
  it("referral codes require a safe code, positive offer and finite use count", () => {
    const base = { edition_id: "00000000-0000-4000-8000-000000000000", code: "friends-27", offer_amount: "100", max_uses: "5", remark: " Partner offer " };
    expect(referralCodeSchema.parse(base)).toMatchObject({ code: "FRIENDS-27", offer_amount: 100, max_uses: 5, remark: "Partner offer" });
    expect(referralCodeSchema.safeParse({ ...base, offer_amount: "0" }).success).toBe(false);
    expect(referralCodeSchema.safeParse({ ...base, max_uses: "1.5" }).success).toBe(false);
    expect(referralCodeSchema.safeParse({ ...base, code: "not a code" }).success).toBe(false);
    expect(referralCodeSchema.safeParse({ ...base, remark: "r".repeat(501) }).success).toBe(false);
  });
  it("registration ID formats normalize the prefix and require a bounded digit width", () => {
    const base = { edition_id: "00000000-0000-4000-8000-000000000000", edition_code: "INF4" };
    expect(registrationReferenceSettingsSchema.parse({ ...base, prefix: " irgqa27 ", digits: "3" }))
      .toMatchObject({ ...base, prefix: "IRGQA27", digits: 3 });
    expect(registrationReferenceSettingsSchema.parse({ ...base, edition_code: "INF5", prefix: "Event-QA", digits: "5" }))
      .toMatchObject({ ...base, edition_code: "INF5", prefix: "EVENT-QA", digits: 5 });
    expect(registrationReferenceSettingsSchema.safeParse({ ...base, prefix: "bad prefix", digits: "3" }).success).toBe(false);
    expect(registrationReferenceSettingsSchema.safeParse({ ...base, prefix: "IRGQA27", digits: "10" }).success).toBe(false);
    expect(registrationReferenceSettingsSchema.safeParse({ ...base, edition_id: "bad", prefix: "IRGQA27", digits: "3" }).success).toBe(false);
  });
});

describe("role matrix (spec)", () => {
  it("registration admin: participants/approvals/attendance only, no money or admin management", () => {
    for (const p of ["participants.read", "participants.write", "registrations.review", "attendance.manage"] as const) expect(can("registration_admin", p)).toBe(true);
    for (const p of ["payments.verify", "payments.refund", "payments.configure", "reports.finance", "admins.manage", "settings.manage", "events.manage"] as const) expect(can("registration_admin", p)).toBe(false);
  });
  it("finance admin: payments/refunds/finance reports only", () => {
    for (const p of ["payments.read", "payments.verify", "payments.refund", "reports.finance"] as const) expect(can("finance_admin", p)).toBe(true);
    for (const p of ["registrations.review", "participants.write", "payments.configure", "admins.manage", "content.manage", "events.manage"] as const) expect(can("finance_admin", p)).toBe(false);
  });
  it("super admin has everything; every permission is granted to at least one role", () => {
    for (const p of PERMISSIONS) { expect(can("super_admin", p)).toBe(true); expect(Object.values(ROLE_PERMISSIONS).some((l) => l.includes(p))).toBe(true); }
  });
});
