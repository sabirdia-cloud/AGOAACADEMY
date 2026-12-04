// ==============================================================================
// Vercel Serverless Function: /api/whatsapp
// Secure backend for Kapso WhatsApp API (AGOA_ACADEMY)
//
// Required Vercel Environment Variables:
//   KAPSO_API_KEY
//   KAPSO_PHONE_NUMBER_ID (e.g. 1509975768875801)
//   KAPSO_WABA_ID         (e.g. 1788021182310966)
// Optional:
//   KAPSO_API_BASE_URL    (default: https://api.kapso.ai/meta/whatsapp/v24.0)
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY (or VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY)
// ==============================================================================

import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";

interface RecipientPayload {
  parent_id?: number | null;
  player_id?: number | null;
  name: string;
  phone: string;
  category?: string | null;
  team_name?: string | null;
}

interface TemplateOptions {
  name: string;
  language: string;
  params?: string[];
}

function normalizePhone(raw: string): string {
  let digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0") && digits.length === 10) {
    digits = "213" + digits.slice(1);
  }
  return digits;
}

function buildDedupKey(phone: string, messageType: string, messageBody: string): string {
  const day = new Date().toISOString().slice(0, 10);
  const raw = `${phone}|${messageType}|${messageBody.trim()}|${day}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 32);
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

export default async function handler(req: any, res: any) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "authorization, x-client-info, apikey, content-type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(200).send("ok");
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  try {
    const kapsoApiKey = (process.env.KAPSO_API_KEY ?? "").trim();
    const kapsoPhoneNumberId = (process.env.KAPSO_PHONE_NUMBER_ID ?? "").trim();
    const kapsoWabaId = (process.env.KAPSO_WABA_ID ?? "").trim();
    const kapsoBaseUrl = (
      process.env.KAPSO_API_BASE_URL ?? "https://api.kapso.ai/meta/whatsapp/v24.0"
    ).trim();

    const supabaseUrl = (
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      "https://ouskqpcmsldrzgjkksju.supabase.co"
    ).trim();
    const supabaseKey = (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
      ""
    ).trim();

    const supabase = supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const action = body?.action || "send_batch";

    // 1. Check configuration (never exposes KAPSO_API_KEY)
    if (action === "check_config") {
      return res.status(200).json({
        configured: Boolean(kapsoApiKey && kapsoPhoneNumberId),
        hasApiKey: Boolean(kapsoApiKey),
        hasPhoneNumberId: Boolean(kapsoPhoneNumberId),
        hasWabaId: Boolean(kapsoWabaId),
        phoneNumberId: kapsoPhoneNumberId || null,
        wabaId: kapsoWabaId || null,
        backend: "vercel",
      });
    }

    if (!kapsoApiKey || !kapsoPhoneNumberId) {
      return res.status(400).json({
        ok: false,
        error:
          "متغيرات البيئة KAPSO_API_KEY و KAPSO_PHONE_NUMBER_ID غير مفعّلة في Vercel Environment Variables.",
      });
    }

    // 2. List approved templates from Kapso WABA
    if (action === "list_templates") {
      if (!kapsoWabaId) {
        return res.status(400).json({
          ok: false,
          error: "متغير البيئة KAPSO_WABA_ID غير مضبوط في Vercel.",
        });
      }
      const tplUrl = `${kapsoBaseUrl.replace(/\/$/, "")}/${kapsoWabaId}/message_templates?limit=50`;
      const tplRes = await fetch(tplUrl, {
        headers: { "X-API-Key": kapsoApiKey },
      });
      const tplData = await tplRes.json().catch(() => ({}));
      if (!tplRes.ok) {
        return res.status(tplRes.status).json({
          ok: false,
          error: tplData?.error?.message || tplData?.message || `HTTP ${tplRes.status}`,
        });
      }
      const templates = (tplData?.data || []).map((t: any) => ({
        id: t.id,
        name: t.name,
        language: t.language,
        status: t.status,
        category: t.category,
        components: t.components || [],
      }));
      return res.status(200).json({ ok: true, templates });
    }

    // 3. Retry failed messages
    if (action === "retry_failed") {
      if (!supabase) {
        return res.status(500).json({ ok: false, error: "Supabase غير مهيأ لحفظ السجلات." });
      }
      const logIds: number[] = Array.isArray(body?.logIds) ? body.logIds : [];
      if (logIds.length === 0) {
        return res.status(400).json({ ok: false, error: "لم يتم تحديد أي رسائل لإعادة الإرسال." });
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
        const result = await sendViaKapso(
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

        if (result.ok) {
          sentCount++;
          await supabase
            .from("whatsapp_message_logs")
            .update({
              status: "sent",
              kapso_message_id: result.messageId || null,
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
              error_message: result.error || "فشل إعادة الإرسال",
              attempts: (row.attempts || 1) + 1,
            })
            .eq("id", row.id);
        }
      }

      return res.status(200).json({
        ok: true,
        sentCount,
        failedCount,
        totalRetried: (failedLogs || []).length,
      });
    }

    // 3b. Delete message logs (sent, delivered, or failed)
    if (action === "delete_logs") {
      if (!supabase) {
        return res.status(500).json({ ok: false, error: "Supabase غير مهيأ لحذف السجلات." });
      }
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
        return res.status(200).json({ ok: true, deletedAll: true });
      }

      if (logIds.length === 0) {
        return res.status(400).json({ ok: false, error: "لم يتم تحديد أي رسائل للحذف." });
      }

      const { error: delErr } = await supabase
        .from("whatsapp_message_logs")
        .delete()
        .in("id", logIds);
      if (delErr) throw delErr;
      return res.status(200).json({ ok: true, deletedCount: logIds.length });
    }

    // 4. Send batch or single test message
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
      return res.status(400).json({ ok: false, error: "يرجى إدخال اسم القالب المعتمد." });
    }
    if (sendMode === "text" && !messageTemplate) {
      return res.status(400).json({ ok: false, error: "يرجى إدخال نص الرسالة." });
    }
    if (recipients.length === 0) {
      return res.status(400).json({ ok: false, error: "يرجى اختيار مستلم واحد على الأقل." });
    }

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

      const resolvedParams = templateParamsRaw.map((p) =>
        p.replace(/\{name\}/g, recipientName).replace(/\{message\}/g, personalizedText)
      );
      const dedupKey = buildDedupKey(r.normalizedPhone, messageType, personalizedMessage);

      if (preventDuplicates && supabase) {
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
          ? { name: templateName, language: templateLanguage, params: resolvedParams }
          : null
      );

      if (sendRes.ok) {
        sentCount++;
        if (supabase) {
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
        }
      } else {
        failedCount++;
        if (supabase) {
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
      }
    };

    // Process in parallel chunks of 5 to avoid serverless timeouts on large groups
    const CHUNK_SIZE = 5;
    for (let i = 0; i < uniqueRecipients.length; i += CHUNK_SIZE) {
      await Promise.all(uniqueRecipients.slice(i, i + CHUNK_SIZE).map(processRecipient));
    }

    return res.status(200).json({
      ok: true,
      batchId,
      totalTargeted: uniqueRecipients.length,
      sentCount,
      failedCount,
      skippedDuplicateCount,
    });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || "خطأ غير متوقع في خادم Vercel",
    });
  }
}
