// ==============================================================================
// Supabase Edge Function: send-whatsapp-kapso
// Sends individual automated WhatsApp messages via Kapso WhatsApp API,
// prevents duplicates, and logs sent/delivered/failed statuses in Supabase.
//
// Required Supabase Secrets:
//   KAPSO_API_KEY
//   KAPSO_PHONE_NUMBER_ID
// Optional Secret:
//   KAPSO_API_BASE_URL (default: https://api.kapso.ai/meta/whatsapp/v21.0)
// ==============================================================================

// @ts-ignore: Deno URL import resolved at runtime by Supabase Edge Runtime
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface RecipientPayload {
  parent_id?: number | null;
  player_id?: number | null;
  name: string;
  phone: string;
  category?: string | null;
  team_name?: string | null;
}

function normalizePhone(raw: string): string {
  let digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  // Strip leading 00 international prefix
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  // Convert Algerian local 10-digit mobile/landline starting with 0 (e.g. 05/06/07...) to 213...
  if (digits.startsWith("0") && digits.length === 10) {
    digits = "213" + digits.slice(1);
  }
  return digits;
}

async function buildDedupKey(phone: string, messageType: string, messageBody: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const raw = `${phone}|${messageType}|${messageBody.trim()}|${day}`;
  const data = new TextEncoder().encode(raw);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

interface TemplateOptions {
  name: string;
  language: string;
  params?: string[];
}

async function sendViaKapso(
  apiBaseUrl: string,
  phoneNumberId: string,
  apiKey: string,
  toPhone: string,
  textBody: string,
  template?: TemplateOptions | null
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const url = `${apiBaseUrl.replace(/\/$/, "")}/${phoneNumberId}/messages`;

  const requestPayload: Record<string, unknown> = template
    ? {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toPhone,
        type: "template",
        template: {
          name: template.name,
          language: { code: template.language || "ar" },
          ...(template.params && template.params.length > 0
            ? {
                components: [
                  {
                    type: "body",
                    parameters: template.params.map((val) => ({
                      type: "text",
                      text: String(val),
                    })),
                  },
                ],
              }
            : {}),
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toPhone,
        type: "text",
        text: {
          preview_url: false,
          body: textBody,
        },
      };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
    },
    body: JSON.stringify(requestPayload),
  });

  const rawText = await response.text().catch(() => "");
  let payload: any = {};
  try {
    payload = rawText ? JSON.parse(rawText) : {};
  } catch {
    payload = { raw: rawText };
  }

  if (!response.ok) {
    const errMsg =
      payload?.error?.message ||
      (typeof payload?.error === "string" ? payload.error : "") ||
      payload?.message ||
      payload?.detail ||
      payload?.raw ||
      `HTTP ${response.status}`;
    return { ok: false, error: `HTTP ${response.status}: ${String(errMsg)}` };
  }

  const messageId = payload?.messages?.[0]?.id || payload?.id || null;
  return { ok: true, messageId: messageId ? String(messageId) : undefined };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").trim();
    const serviceRoleKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();
    const kapsoApiKey = (Deno.env.get("KAPSO_API_KEY") ?? "").trim();
    const kapsoPhoneNumberId = (Deno.env.get("KAPSO_PHONE_NUMBER_ID") ?? "").trim();
    const kapsoWabaId = (Deno.env.get("KAPSO_WABA_ID") ?? "").trim();
    const kapsoBaseUrl = (
      Deno.env.get("KAPSO_API_BASE_URL") ?? "https://api.kapso.ai/meta/whatsapp/v24.0"
    ).trim();

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const body = await req.json().catch(() => ({}));
    const action = body?.action || "send_batch";

    // 1. Check whether Kapso secrets are configured (without exposing secrets)
    if (action === "check_config") {
      return new Response(
        JSON.stringify({
          configured: Boolean(kapsoApiKey && kapsoPhoneNumberId),
          hasApiKey: Boolean(kapsoApiKey),
          hasPhoneNumberId: Boolean(kapsoPhoneNumberId),
          hasWabaId: Boolean(kapsoWabaId),
          phoneNumberId: kapsoPhoneNumberId || null,
          wabaId: kapsoWabaId || null,
          backend: "supabase",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1b. List approved templates from Kapso WABA
    if (action === "list_templates") {
      if (!kapsoApiKey || !kapsoWabaId) {
        return new Response(
          JSON.stringify({ ok: false, error: "KAPSO_API_KEY أو KAPSO_WABA_ID غير مضبوط." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const tplRes = await fetch(
        `${kapsoBaseUrl.replace(/\/$/, "")}/${kapsoWabaId}/message_templates?limit=50`,
        { headers: { "X-API-Key": kapsoApiKey } }
      );
      const tplData = await tplRes.json().catch(() => ({}));
      if (!tplRes.ok) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: tplData?.error?.message || tplData?.message || `HTTP ${tplRes.status}`,
          }),
          { status: tplRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const templates = (tplData?.data || []).map((t: any) => ({
        id: t.id,
        name: t.name,
        language: t.language,
        status: t.status,
        category: t.category,
        components: t.components || [],
      }));
      return new Response(JSON.stringify({ ok: true, templates }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Kapso delivery status webhook update (if configured in Kapso dashboard)
    if (action === "webhook_status") {
      const statuses = body?.entry?.[0]?.changes?.[0]?.value?.statuses || body?.statuses || [];
      for (const st of statuses) {
        if (!st?.id) continue;
        const mappedStatus =
          st.status === "delivered" || st.status === "read"
            ? "delivered"
            : st.status === "failed"
            ? "failed"
            : "sent";

        const updateData: Record<string, unknown> = { status: mappedStatus };
        if (mappedStatus === "delivered") {
          updateData.delivered_at = new Date().toISOString();
        }
        if (mappedStatus === "failed" && st?.errors?.[0]?.title) {
          updateData.error_message = st.errors[0].title;
        }
        await supabase
          .from("whatsapp_message_logs")
          .update(updateData)
          .eq("kapso_message_id", st.id);
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Ensure Kapso credentials exist before any real send or retry
    if (!kapsoApiKey || !kapsoPhoneNumberId) {
      return new Response(
        JSON.stringify({
          ok: false,
          error:
            "مفاتيح Kapso WhatsApp API غير مفعلة بعد في Supabase Secrets (KAPSO_API_KEY و KAPSO_PHONE_NUMBER_ID).",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3. Retry failed messages
    if (action === "retry_failed") {
      const logIds: number[] = Array.isArray(body?.logIds) ? body.logIds : [];
      if (logIds.length === 0) {
        return new Response(
          JSON.stringify({ ok: false, error: "لم يتم تحديد أي رسائل لإعادة الإرسال." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: failedLogs, error: fetchErr } = await supabase
        .from("whatsapp_message_logs")
        .select("*")
        .in("id", logIds)
        .eq("status", "failed");

      if (fetchErr) throw fetchErr;

      let sentCount = 0;
      let failedCount = 0;

      for (const row of failedLogs || []) {
        const tplMatch = String(row.message_body || "").match(
          /^\[قالب:\s*([^\s(]+)\s*\(([^)]+)\)\](?:\s*-\s*([\s\S]*))?$/
        );
        const res = await sendViaKapso(
          kapsoBaseUrl,
          kapsoPhoneNumberId,
          kapsoApiKey,
          row.phone,
          row.message_body,
          tplMatch
            ? {
                name: tplMatch[1],
                language: tplMatch[2],
                params: row.recipient_name ? [row.recipient_name] : [],
              }
            : null
        );

        if (res.ok) {
          sentCount++;
          await supabase
            .from("whatsapp_message_logs")
            .update({
              status: "sent",
              kapso_message_id: res.messageId || null,
              error_message: null,
              attempts: (row.attempts || 1) + 1,
              sent_at: new Date().toISOString(),
            })
            .eq("id", row.id);
        } else {
          failedCount++;
          await supabase
            .from("whatsapp_message_logs")
            .update({
              status: "failed",
              error_message: res.error || "فشل إعادة الإرسال",
              attempts: (row.attempts || 1) + 1,
            })
            .eq("id", row.id);
        }
      }

      return new Response(
        JSON.stringify({ ok: true, sentCount, failedCount, totalRetried: (failedLogs || []).length }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 3b. Delete message logs (sent, delivered, or failed)
    if (action === "delete_logs") {
      const logIds: number[] = Array.isArray(body?.logIds) ? body.logIds : [];
      const deleteAll = Boolean(body?.deleteAll);
      const statusFilter = body?.statusFilter;

      if (deleteAll) {
        let q = supabase.from("whatsapp_message_logs").delete().neq("id", 0);
        if (statusFilter && statusFilter !== "all") {
          q = q.eq("status", statusFilter);
        }
        const { error: delErr } = await q;
        if (delErr) throw delErr;
        return new Response(JSON.stringify({ ok: true, deletedAll: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (logIds.length === 0) {
        return new Response(
          JSON.stringify({ ok: false, error: "لم يتم تحديد أي رسائل للحذف." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error: delErr } = await supabase
        .from("whatsapp_message_logs")
        .delete()
        .in("id", logIds);
      if (delErr) throw delErr;
      return new Response(JSON.stringify({ ok: true, deletedCount: logIds.length }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4. Send batch individually to each recipient with duplicate prevention
    const recipients: RecipientPayload[] = Array.isArray(body?.recipients) ? body.recipients : [];
    const messageTemplate = String(body?.message || "").trim();
    const messageType = String(body?.messageType || "general");
    const batchId = String(body?.batchId || `batch-${Date.now()}`);
    const preventDuplicates = body?.preventDuplicates !== false;
    const sendMode = body?.sendMode === "template" ? "template" : "text";
    const templateName = String(body?.templateName || "").trim();
    const templateLanguage = String(body?.templateLanguage || "ar").trim() || "ar";
    const templateParamsRaw: string[] = Array.isArray(body?.templateParams)
      ? body.templateParams.map((p: unknown) => String(p ?? "").trim()).filter(Boolean)
      : [];

    if (sendMode === "template" && !templateName) {
      return new Response(
        JSON.stringify({ ok: false, error: "يرجى إدخال اسم القالب المعتمد (مثل trainning_v2)." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (sendMode === "text" && !messageTemplate) {
      return new Response(
        JSON.stringify({ ok: false, error: "يرجى إدخال نص الرسالة." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (recipients.length === 0) {
      return new Response(
        JSON.stringify({ ok: false, error: "يرجى اختيار مستلم واحد على الأقل." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Deduplicate recipients within the same batch by normalized phone
    const uniqueRecipientsMap = new Map<string, RecipientPayload & { normalizedPhone: string }>();
    for (const r of recipients) {
      const norm = normalizePhone(r.phone);
      if (!norm || norm.length < 8) continue;
      if (!uniqueRecipientsMap.has(norm)) {
        uniqueRecipientsMap.set(norm, { ...r, normalizedPhone: norm });
      }
    }

    const uniqueRecipients = Array.from(uniqueRecipientsMap.values());
    let sentCount = 0;
    let failedCount = 0;
    let skippedDuplicateCount = 0;

    const processRecipient = async (r: RecipientPayload & { normalizedPhone: string }) => {
      const recipientName = r.name || "ولي الأمر";
      const personalizedText = messageTemplate.replace(/\{name\}/g, recipientName);
      const personalizedMessage =
        sendMode === "template"
          ? `[قالب: ${templateName} (${templateLanguage})]${
              personalizedText ? " - " + personalizedText : ""
            }`
          : personalizedText;

      const resolvedTemplateParams = templateParamsRaw.map((p) =>
        p.replace(/\{name\}/g, recipientName).replace(/\{message\}/g, personalizedText)
      );

      const dedupKey = await buildDedupKey(r.normalizedPhone, messageType, personalizedMessage);

      if (preventDuplicates) {
        const { data: existingDup } = await supabase
          .from("whatsapp_message_logs")
          .select("id")
          .eq("dedup_key", dedupKey)
          .in("status", ["sent", "delivered"])
          .limit(1)
          .maybeSingle();

        if (existingDup) {
          skippedDuplicateCount++;
          return;
        }
      }

      const sendRes = await sendViaKapso(
        kapsoBaseUrl,
        kapsoPhoneNumberId,
        kapsoApiKey,
        r.normalizedPhone,
        personalizedMessage,
        sendMode === "template"
          ? {
              name: templateName,
              language: templateLanguage,
              params: resolvedTemplateParams,
            }
          : null
      );

      if (sendRes.ok) {
        sentCount++;
        await supabase.from("whatsapp_message_logs").insert([
          {
            batch_id: batchId,
            dedup_key: dedupKey,
            parent_id: r.parent_id ?? null,
            player_id: r.player_id ?? null,
            recipient_name: recipientName,
            phone: r.normalizedPhone,
            category: r.category ?? null,
            team_name: r.team_name ?? null,
            message_type: messageType,
            message_body: personalizedMessage,
            status: "sent",
            kapso_message_id: sendRes.messageId || null,
            attempts: 1,
            sent_at: new Date().toISOString(),
          },
        ]);
      } else {
        failedCount++;
        await supabase.from("whatsapp_message_logs").insert([
          {
            batch_id: batchId,
            dedup_key: dedupKey,
            parent_id: r.parent_id ?? null,
            player_id: r.player_id ?? null,
            recipient_name: recipientName,
            phone: r.normalizedPhone,
            category: r.category ?? null,
            team_name: r.team_name ?? null,
            message_type: messageType,
            message_body: personalizedMessage,
            status: "failed",
            error_message: sendRes.error || "تعذر الإرسال عبر Kapso API",
            attempts: 1,
          },
        ]);
      }
    };

    const CHUNK_SIZE = 5;
    for (let i = 0; i < uniqueRecipients.length; i += CHUNK_SIZE) {
      await Promise.all(uniqueRecipients.slice(i, i + CHUNK_SIZE).map(processRecipient));
    }

    return new Response(
      JSON.stringify({
        ok: true,
        batchId,
        totalTargeted: uniqueRecipients.length,
        sentCount,
        failedCount,
        skippedDuplicateCount,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "خطأ غير متوقع في خادم الإرسال";
    return new Response(
      JSON.stringify({ ok: false, error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
