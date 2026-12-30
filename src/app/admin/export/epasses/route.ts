import { NextResponse } from "next/server";
import { ForbiddenError, requirePermission } from "@/lib/auth";
import { audit } from "@/modules/admin/helpers";
import { resolveEdition } from "@/modules/admin/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { tokenFor } from "@/modules/attendance/service";
import { generateEpassPdf } from "@/modules/attendance/epass-pdf";
import { streamEpassZip } from "@/modules/attendance/epass-zip";

export const maxDuration = 60;

type EpassRow = {
  reference: string;
  id: string;
  edition_id: string;
  participants: { full_name: string };
  event_editions: { title: string; starts_at: string | null; venue_name: string | null; venue_city: string | null };
};

const safeFilename = (value: string) => value.replace(/[^A-Za-z0-9_-]/g, "_");

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const { edition } = await resolveEdition(url.searchParams.get("edition") ?? undefined);
    if (!edition) return NextResponse.json({ error: "no_edition" }, { status: 404 });
    const admin = await requirePermission("participants.read", edition.id);

    const db = createAdminClient();
    const rows: EpassRow[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await db.from("registrations")
        .select("id,reference,edition_id,participants!inner(full_name),event_editions!inner(title,starts_at,venue_name,venue_city)")
        .eq("edition_id", edition.id).eq("status", "confirmed").order("reference")
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      const page = (data ?? []) as unknown as EpassRow[];
      rows.push(...page);
      if (page.length < pageSize) break;
    }
    if (!rows.length) return NextResponse.json({ error: "no_confirmed_epasses" }, { status: 404 });

    await audit(admin.adminId, "export.epasses", "edition", edition.id, null, { count: rows.length });
    const entries = (async function* () {
      for (const row of rows) {
        const event = row.event_editions;
        yield {
          filename: `epass-${safeFilename(row.reference)}.pdf`,
          data: await generateEpassPdf({
            name: row.participants.full_name,
            reference: row.reference,
            editionTitle: event.title,
            startsAt: event.starts_at,
            venueName: event.venue_name,
            venueCity: event.venue_city,
            checkInToken: tokenFor(row.id, row.edition_id),
          }),
        };
      }
    })();
    const code = safeFilename(edition.code);
    return new NextResponse(streamEpassZip(entries), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="epasses-${code}.zip"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof ForbiddenError ? "forbidden" : "unavailable" }, { status: error instanceof ForbiddenError ? 403 : 500 });
  }
}
