import { requirePageAccess } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveEdition } from "@/modules/admin/queries";
import { emailConfigured } from "@/modules/notifications/email";
import { AUTO_SEND_TRIGGER_LABELS, AUTO_SEND_TRIGGERS, VARIABLES, type AutoSendTrigger } from "@/modules/notifications/templates";
import { getNotificationTemplates } from "@/modules/notifications/service";
import { BULK_KEYS } from "@/modules/ops/schemas";
import { createNotificationTemplate, deleteNotificationTemplate, resetNotificationTemplate, saveNotificationTemplate, sendBulk } from "@/modules/ops/actions";
import { btn, btnGhost, Card, EditionSwitcher, field, Flash, PageTitle, Td, Th, when, type SP } from "@/components/admin/ui";

// Bulk email / PDF / export work can exceed the platform default timeout.
export const maxDuration = 60;

function TriggerFields({ selected = [] }: { selected?: AutoSendTrigger[] }) {
  return <fieldset className="space-y-2">
    <legend className="text-sm font-medium">Automatically send on</legend>
    <div className="grid gap-2 sm:grid-cols-2">
      {AUTO_SEND_TRIGGERS.map((trigger) => <label key={trigger} className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="auto_triggers" value={trigger} defaultChecked={selected.includes(trigger)} />
        {AUTO_SEND_TRIGGER_LABELS[trigger]}
      </label>)}
    </div>
  </fieldset>;
}

export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams; const { edition, all } = await resolveEdition(sp.edition);
  const a = await requirePageAccess(["participants.write", "settings.manage"], edition?.id);
  const db = createAdminClient();
  let logQuery = db.from("notifications").select("id,channel,template_key,status,error,created_at,registrations(reference,edition_id)")
    .order("created_at", { ascending: false }).limit(60);
  if (edition && !can(a.role, "settings.manage")) logQuery = logQuery.eq("registrations.edition_id", edition.id);
  const [templates, { data: log, error: logError }] = await Promise.all([getNotificationTemplates(), logQuery]);
  if (logError) throw logError;
  const labels = new Map(templates.map((template) => [template.key, template.label]));
  const configured = emailConfigured();
  return (
    <>
      <PageTitle>Notifications</PageTitle><Flash ok={sp.ok} err={sp.err} />
      {!configured && <p role="alert" className="mb-4 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-900">Email sending is not configured. Set <code>EMAIL_PROVIDER_API_KEY</code> and <code>EMAIL_FROM</code> on the server (see README). Until then emails are recorded as failed; WhatsApp click-to-chat links on each participant page still work.</p>}
      {edition && can(a.role, "participants.write") && (<>
        <EditionSwitcher all={all} current={edition} base="/admin/notifications" />
        <Card title="Send to all confirmed participants"><form action={sendBulk} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end"><input type="hidden" name="code" value={edition.code} />
          <label className="text-sm">Message<select name="key" className={`${field} mt-1`}>{BULK_KEYS.map((k) => <option key={k} value={k}>{labels.get(k) ?? k}</option>)}</select></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" required /> I confirm this goes to every confirmed participant</label><button className={btn}>Send</button></form></Card></>)}
      {can(a.role, "settings.manage") && <Card title="Message templates" className="mt-6">
        <p className="mb-3 text-sm text-charcoal/70">Variables: {VARIABLES.map((v) => <code key={v} className="mr-2">{`{{${v}}}`}</code>)}. <code>{"{{group_link}}"}</code> is filled only for confirmed participants. Automatic triggers send email; WhatsApp remains click-to-chat.</p>
        <form action={createNotificationTemplate} className="mb-5 space-y-3 rounded-xl border border-crimson/20 bg-cream p-4">
          <h3 className="font-medium">Create a notification</h3>
          <input name="label" required minLength={3} maxLength={80} placeholder="Notification name" className={field} aria-label="Notification name" />
          <input name="subject" required minLength={3} maxLength={150} placeholder="Email subject" className={field} aria-label="Subject" />
          <textarea name="body" required minLength={10} maxLength={4000} rows={6} placeholder="Message — use the variables above" className={`${field} font-mono`} aria-label="Body" />
          <TriggerFields />
          <button className={btn}>Create notification</button>
        </form>
        <div className="space-y-3">{templates.map((template) => (
          <details key={template.key} className="rounded-xl border border-charcoal/10 p-4"><summary className="cursor-pointer font-medium">{template.label} {template.customized && template.isBuiltIn && <span className="ml-2 text-xs text-crimson">customised</span>}</summary>
            <form action={saveNotificationTemplate} className="mt-3 space-y-3"><input type="hidden" name="key" value={template.key} />
              {!template.isBuiltIn && <input name="label" required minLength={3} maxLength={80} defaultValue={template.label} className={field} aria-label="Notification name" />}
              <input name="subject" required minLength={3} maxLength={150} defaultValue={template.subject} className={field} aria-label="Subject" />
              <textarea name="body" required minLength={10} maxLength={4000} rows={9} defaultValue={template.body} className={`${field} font-mono`} aria-label="Body" />
              {!template.isBuiltIn && <TriggerFields selected={template.auto_triggers} />}
              <button className={btn}>Save</button></form>
            {template.isBuiltIn && template.customized && <form action={resetNotificationTemplate} className="mt-2"><input type="hidden" name="key" value={template.key} /><button className={btnGhost}>Reset to default</button></form>}
            {!template.isBuiltIn && <form action={deleteNotificationTemplate} className="mt-3 flex flex-wrap items-end gap-2 border-t border-charcoal/10 pt-3">
              <input type="hidden" name="key" value={template.key} />
              <label className="text-xs">Type DELETE to remove<input name="confirm" required pattern="DELETE" className={`${field} mt-1 max-w-48`} /></label>
              <button className={btnGhost}>Delete custom notification</button>
            </form>}</details>
        ))}</div></Card>}
      <Card title="Recent notifications" className="mt-6"><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><Th>When</Th><Th>Registration ID</Th><Th>Type</Th><Th>Channel</Th><Th>Result</Th></tr></thead><tbody className="divide-y divide-charcoal/5">
        {(log ?? []).map((n) => <tr key={n.id}><Td>{when(n.created_at)}</Td><Td>{(n.registrations as unknown as { reference: string } | null)?.reference ?? "—"}</Td><Td>{labels.get(n.template_key) ?? n.template_key.replace(/_/g, " ")}</Td><Td>{n.channel}</Td><Td className={n.status === "failed" ? "text-red-700" : "text-emerald-800"}>{n.status}{n.error ? ` (${n.error})` : ""}</Td></tr>)}
        {!log?.length && <tr><Td className="py-6 text-center text-charcoal/60">Nothing sent yet.</Td></tr>}</tbody></table></div></Card>
    </>
  );
}
