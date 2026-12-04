import React, { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { api } from "@/services/api";
import { cn } from "@/lib/utils";
import {
  MessageCircle,
  Users,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Eye,
  Search,
  ShieldCheck,
  AlertTriangle,
  Dumbbell,
  Swords,
  Bell,
  Sparkles,
  Check,
  Loader2,
  Phone,
  Filter,
  RotateCcw,
  Trash2,
} from "lucide-react";

type AudienceMode = "all" | "category" | "team" | "half_paid" | "custom";
type MessageType = "training" | "match" | "alert" | "general";

interface ParentRecipient {
  key: string;
  parent_id: number | null;
  player_id: number | null;
  name: string;
  phone: string;
  normalizedPhone: string;
  categories: string[];
  teamIds: number[];
  teamNames: string[];
  playerNames: string[];
  hasHalfOnly: boolean;
  halfOnlyPlayers: string[];
}

const MESSAGE_TEMPLATES: Record<MessageType, { label: string; icon: any; color: string; sample: string }> = {
  training: {
    label: "التدريبات",
    icon: Dumbbell,
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
    sample:
      "السلام عليكم {name}،\n📢 تدريبات يوم غد الجمعة\n🔴 *U7 – أقل من 7 سنوات*\n🕥 09:00 | 📍 الملعب الجواري\n🔴 *U9 – أقل من 9 سنوات*\n▫️ الفوج أ | 🕥 10:30 | 📍 الملعب الجواري\n▫️ الفوج ب | 🕘 09:00 | 📍 الملعب البلدي\n🔴 *U11 – أقل من 11 سنة*\n▫️ الفوج أ | 🕥 10:30 | 📍 الملعب البلدي\n▫️ الفوج ب | 🕘 09:00 | 📍 الملعب البلدي\n🔴 *U13 – أقل من 13 سنة*\n▫️ الفوج أ | 🕓 16:00 | 📍 الملعب البلدي\n▫️ الفوج ب | 🕘 09:00 | 📍 الملعب البلدي",
  },
  match: {
    label: "المباريات",
    icon: Swords,
    color: "text-amber-400 border-amber-500/30 bg-amber-500/10",
    sample:
      "السلام عليكم ولي الأمر {name}،\nنعلمكم باستدعاء ابنكم للمشاركة في المباراة الرسمية/الودية القادمة يوم السبت على الساعة 09:30 صباحاً.\nالرجاء تأكيد الحضور والالتزام باللباس الرسمي.\nإدارة أكاديمية أجيال وادي العثمانية AGOA.",
  },
  alert: {
    label: "التنبيهات",
    icon: Bell,
    color: "text-rose-400 border-rose-500/30 bg-rose-500/10",
    sample:
      "السلام عليكم ولي الأمر {name}،\nتنبيه هام من إدارة أكاديمية أجيال وادي العثمانية AGOA:\nيرجى التواصل مع الإدارة بخصوص متابعة ملف اللاعب أو تسوية مستحقات الاشتراك.\nشكراً لتعاونكم الدائم.",
  },
  general: {
    label: "رسالة عامة",
    icon: MessageCircle,
    color: "text-sky-400 border-sky-500/30 bg-sky-500/10",
    sample:
      "السلام عليكم ولي الأمر {name}،\nتحية طيبة من إدارة أكاديمية أجيال وادي العثمانية AGOA.\n",
  },
};

function normalizePhone(raw: string): string {
  let digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0") && digits.length === 10) {
    digits = "213" + digits.slice(1);
  }
  return digits;
}

export function WhatsAppCenter() {
  const [parents, setParents] = useState<any[]>([]);
  const [players, setPlayers] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [tableMissing, setTableMissing] = useState(false);
  const [kapsoStatus, setKapsoStatus] = useState<{
    checked: boolean;
    configured: boolean;
    reachable: boolean;
    error?: string;
  }>({ checked: false, configured: false, reachable: false });

  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isDeletingLogs, setIsDeletingLogs] = useState(false);

  // Audience state
  const [audienceMode, setAudienceMode] = useState<AudienceMode>("all");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedTeamIds, setSelectedTeamIds] = useState<number[]>([]);
  const [teamCategoryFilter, setTeamCategoryFilter] = useState<string>("all");
  const [halfPaidCategoryFilter, setHalfPaidCategoryFilter] = useState<string>("all");
  const [selectedRecipientKeys, setSelectedRecipientKeys] = useState<string[]>([]);
  const [recipientSearch, setRecipientSearch] = useState("");

  // Message composer state
  const [sendMode, setSendMode] = useState<"text" | "template">("template");
  const [templateName, setTemplateName] = useState("agoa_notice_v2");
  const [templateLanguage, setTemplateLanguage] = useState("ar");
  const [templateParamsText, setTemplateParamsText] = useState("{name}");
  const [kapsoTemplates, setKapsoTemplates] = useState<any[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [testPhone, setTestPhone] = useState("0668728928");
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [messageType, setMessageType] = useState<MessageType>("training");
  const [messageBody, setMessageBody] = useState(MESSAGE_TEMPLATES.training.sample);
  const [preventDuplicates, setPreventDuplicates] = useState(true);

  // Modals & feedback
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  // Logs filter
  const [logStatusFilter, setLogStatusFilter] = useState<"all" | "sent" | "delivered" | "failed">("all");
  const [logSearch, setLogSearch] = useState("");

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [parentsRes, playersRes, teamsRes, subsRes, logsRes, configRes] = await Promise.all([
        api.getParents().catch(() => []),
        api.getPlayers().catch(() => []),
        api.getTeams().catch(() => []),
        api.getSubscriptions().catch(() => []),
        api.getWhatsAppLogs(250).catch(() => ({ logs: [], tableMissing: false })),
        api.checkKapsoWhatsAppConfig().catch(() => ({ configured: false, reachable: false })),
      ]);

      setParents(parentsRes || []);
      setPlayers(playersRes || []);
      setTeams(teamsRes || []);
      setSubscriptions(subsRes || []);
      setLogs(logsRes.logs || []);
      setTableMissing(Boolean(logsRes.tableMissing));
      setKapsoStatus({
        checked: true,
        configured: Boolean(configRes?.configured),
        reachable: Boolean(configRes?.reachable),
        error: configRes?.error,
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Build unified, deduplicated parent recipients list from parents + players tables
  const allRecipients: ParentRecipient[] = useMemo(() => {
    const teamById = new Map<number, any>();
    (teams || []).forEach((t: any) => teamById.set(Number(t.team_id), t));

    const parentById = new Map<number, any>();
    (parents || []).forEach((p: any) => parentById.set(Number(p.id), p));

    // Precompute player payment status: half-only means totalPaid < 10000 and has a 5000 / نصف payment
    const halfOnlyPlayerIds = new Set<number>();
    const subsByPlayer = new Map<number, any[]>();
    (subscriptions || []).forEach((s: any) => {
      const pid = Number(s.player_id);
      if (!pid) return;
      const arr = subsByPlayer.get(pid) || [];
      arr.push(s);
      subsByPlayer.set(pid, arr);
    });
    subsByPlayer.forEach((pSubs, pid) => {
      const isExempt = pSubs.some(
        (s: any) =>
          (s.plan_name &&
            (s.plan_name.includes("معفى") ||
              s.plan_name.includes("خاصة") ||
              s.plan_name.includes("إعفاء") ||
              s.plan_name.includes("منحة"))) ||
          s.status === "معفى"
      );
      if (isExempt) return;
      const totalPaid = pSubs.reduce((sum: number, s: any) => sum + (Number(s.amount) || 0), 0);
      const hasHalfPlan = pSubs.some(
        (s: any) => (s.plan_name && s.plan_name.includes("نصف")) || Number(s.amount) === 5000
      );
      if (totalPaid < 10000 && (hasHalfPlan || totalPaid === 5000)) {
        halfOnlyPlayerIds.add(pid);
      }
    });

    const mapByPhone = new Map<string, ParentRecipient>();

    const upsertRecipient = (
      rawPhone: string,
      name: string,
      parentId: number | null,
      playerId: number | null,
      category?: string | null,
      teamId?: number | null,
      playerName?: string | null
    ) => {
      const norm = normalizePhone(rawPhone);
      if (!norm || norm.length < 8) return;

      const existing = mapByPhone.get(norm);
      const tObj = teamId ? teamById.get(Number(teamId)) : null;
      const tName = tObj?.name || tObj?.team_name || (teamId ? `فوج #${teamId}` : "");
      const isHalfOnly = Boolean(playerId && halfOnlyPlayerIds.has(Number(playerId)));

      if (!existing) {
        mapByPhone.set(norm, {
          key: norm,
          parent_id: parentId,
          player_id: playerId,
          name: name || "ولي الأمر",
          phone: rawPhone,
          normalizedPhone: norm,
          categories: category ? [category.trim()] : [],
          teamIds: teamId ? [Number(teamId)] : [],
          teamNames: tName ? [tName] : [],
          playerNames: playerName ? [playerName] : [],
          hasHalfOnly: isHalfOnly,
          halfOnlyPlayers: isHalfOnly && playerName ? [playerName] : [],
        });
      } else {
        if (!existing.parent_id && parentId) existing.parent_id = parentId;
        if (!existing.player_id && playerId) existing.player_id = playerId;
        if (name && existing.name === "ولي الأمر") existing.name = name;
        if (category && !existing.categories.includes(category.trim())) {
          existing.categories.push(category.trim());
        }
        if (teamId && !existing.teamIds.includes(Number(teamId))) {
          existing.teamIds.push(Number(teamId));
        }
        if (tName && !existing.teamNames.includes(tName)) {
          existing.teamNames.push(tName);
        }
        if (playerName && !existing.playerNames.includes(playerName)) {
          existing.playerNames.push(playerName);
        }
        if (isHalfOnly) {
          existing.hasHalfOnly = true;
          if (playerName && !existing.halfOnlyPlayers.includes(playerName)) {
            existing.halfOnlyPlayers.push(playerName);
          }
        }
      }
    };

    // 1. From players (links parent_id, category, team_id, father_name, phone)
    (players || []).forEach((pl: any) => {
      const linkedParent = pl.parent_id ? parentById.get(Number(pl.parent_id)) : null;
      const phone = linkedParent?.phone || pl.phone || pl.parent_username || "";
      const name = linkedParent?.full_name || pl.father_name || `ولي أمر ${pl.name}`;
      upsertRecipient(
        phone,
        name,
        pl.parent_id ? Number(pl.parent_id) : null,
        pl.player_id ? Number(pl.player_id) : null,
        pl.category,
        pl.team_id ? Number(pl.team_id) : null,
        pl.name
      );
    });

    // 2. From standalone parents table (if any parent has no linked player yet)
    (parents || []).forEach((p: any) => {
      upsertRecipient(
        p.phone || p.username || "",
        p.full_name || p.username || "ولي الأمر",
        Number(p.id),
        null
      );
    });

    return Array.from(mapByPhone.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [parents, players, teams, subscriptions]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    (players || []).forEach((p: any) => {
      if (p.category) set.add(String(p.category).trim());
    });
    return Array.from(set).sort();
  }, [players]);

  // Compute targeted recipients based on mode
  const targetedRecipients = useMemo(() => {
    if (audienceMode === "all") return allRecipients;
    if (audienceMode === "category") {
      if (selectedCategories.length === 0) return [];
      return allRecipients.filter((r) =>
        r.categories.some((c) => selectedCategories.includes(c))
      );
    }
    if (audienceMode === "team") {
      if (selectedTeamIds.length === 0) return [];
      return allRecipients.filter((r) =>
        r.teamIds.some((tid) => selectedTeamIds.includes(tid))
      );
    }
    if (audienceMode === "half_paid") {
      return allRecipients.filter(
        (r) =>
          r.hasHalfOnly &&
          (halfPaidCategoryFilter === "all" || r.categories.includes(halfPaidCategoryFilter))
      );
    }
    if (audienceMode === "custom") {
      return allRecipients.filter((r) => selectedRecipientKeys.includes(r.key));
    }
    return [];
  }, [
    allRecipients,
    audienceMode,
    selectedCategories,
    selectedTeamIds,
    halfPaidCategoryFilter,
    selectedRecipientKeys,
  ]);

  // Filtered custom list for manual picking
  const filteredCustomRecipients = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return allRecipients;
    return allRecipients.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.normalizedPhone.includes(q) ||
        r.playerNames.some((pn) => pn.toLowerCase().includes(q)) ||
        r.categories.some((c) => c.toLowerCase().includes(q))
    );
  }, [allRecipients, recipientSearch]);

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleTeam = (teamId: number) => {
    setSelectedTeamIds((prev) =>
      prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId]
    );
  };

  const toggleRecipientKey = (key: string) => {
    setSelectedRecipientKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSelectType = (type: MessageType) => {
    setMessageType(type);
    setMessageBody(MESSAGE_TEMPLATES[type].sample);
  };

  const handleConfirmSend = async () => {
    setIsConfirmOpen(false);
    setIsSending(true);
    setSendFeedback(null);

    try {
      const parsedTemplateParams = templateParamsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.sendWhatsAppBatch({
        recipients: targetedRecipients.map((r) => ({
          parent_id: r.parent_id,
          player_id: r.player_id,
          name: r.name,
          phone: r.normalizedPhone,
          category: r.categories.join("، ") || null,
          team_name: r.teamNames.join("، ") || null,
        })),
        message: messageBody,
        messageType,
        preventDuplicates,
        sendMode,
        templateName: sendMode === "template" ? templateName.trim() : undefined,
        templateLanguage: sendMode === "template" ? templateLanguage.trim() : undefined,
        templateParams: sendMode === "template" ? parsedTemplateParams : undefined,
      });

      setSendFeedback({
        type: "success",
        text: `تمت معالجة الدفعة بنجاح: تم إرسال ${res.sentCount || 0} رسالة، فشل ${
          res.failedCount || 0
        }، وتم تخطي ${res.skippedDuplicateCount || 0} لمنع التكرار.`,
      });
      await loadData();
    } catch (err: any) {
      setSendFeedback({
        type: "error",
        text: err?.message || "تعذر إرسال الرسائل. يرجى التحقق من إعدادات Kapso و Supabase Edge Function.",
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleRetryFailed = async (logIds: number[]) => {
    if (logIds.length === 0) return;
    setIsRetrying(true);
    setSendFeedback(null);
    try {
      const res = await api.retryFailedWhatsAppLogs(logIds);
      setSendFeedback({
        type: "info",
        text: `إعادة الإرسال: تم إرسال ${res.sentCount || 0} من أصل ${res.totalRetried || logIds.length} رسالة بنجاح.`,
      });
      await loadData();
    } catch (err: any) {
      setSendFeedback({
        type: "error",
        text: err?.message || "تعذر إعادة إرسال الرسائل الفاشلة.",
      });
    } finally {
      setIsRetrying(false);
    }
  };

  const applyTemplateDefaults = (tpl: any) => {
    setTemplateName(tpl.name);
    setTemplateLanguage(tpl.language || "ar");
    // Auto-fill template parameters based on {{1}}, {{2}} placeholders in BODY
    const bodyComp = (tpl.components || []).find((c: any) => c.type === "BODY");
    const bodyText = String(bodyComp?.text || "");
    const hasParam1 = bodyText.includes("{{1}}");
    const hasParam2 = bodyText.includes("{{2}}");
    if (hasParam1 && hasParam2) {
      setTemplateParamsText("{name}\n{message}");
    } else if (hasParam1) {
      setTemplateParamsText("{name}");
    } else {
      setTemplateParamsText("");
    }
  };

  const handleFetchTemplates = async () => {
    setIsLoadingTemplates(true);
    setSendFeedback(null);
    try {
      const list = await api.listKapsoTemplates();
      setKapsoTemplates(list);
      const firstApproved = list.find((t: any) => t.status === "APPROVED");
      if (firstApproved) {
        applyTemplateDefaults(firstApproved);
      }
      setSendFeedback({
        type: "info",
        text: `تم جلب ${list.length} قالب من حساب Kapso (${list.filter((t: any) => t.status === "APPROVED").length} معتمد).`,
      });
    } catch (err: any) {
      setSendFeedback({
        type: "error",
        text: err?.message || "تعذر جلب القوالب من Kapso.",
      });
    } finally {
      setIsLoadingTemplates(false);
    }
  };

  const handleDeleteLogs = async (options: { logIds?: number[]; deleteAll?: boolean; statusFilter?: string }) => {
    setIsDeletingLogs(true);
    setSendFeedback(null);
    try {
      await api.deleteWhatsAppLogs(options);
      setSendFeedback({
        type: "info",
        text: options.deleteAll ? "تم حذف السجلات المحددة بنجاح." : "تم حذف الرسالة من السجل بنجاح.",
      });
      await loadData();
    } catch (err: any) {
      setSendFeedback({
        type: "error",
        text: err?.message || "تعذر حذف السجل.",
      });
    } finally {
      setIsDeletingLogs(false);
    }
  };

  const handleSendTest = async () => {
    if (!testPhone.trim()) return;
    setIsSendingTest(true);
    setSendFeedback(null);
    try {
      const parsedTemplateParams = templateParamsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.sendWhatsAppBatch({
        recipients: [
          {
            name: "اختبار الإدارة",
            phone: testPhone.trim(),
            category: "اختبار",
          },
        ],
        message: messageBody,
        messageType,
        preventDuplicates: false,
        sendMode,
        templateName: sendMode === "template" ? templateName.trim() : undefined,
        templateLanguage: sendMode === "template" ? templateLanguage.trim() : undefined,
        templateParams: sendMode === "template" ? parsedTemplateParams : undefined,
      });
      setSendFeedback({
        type: res.sentCount > 0 ? "success" : "error",
        text:
          res.sentCount > 0
            ? `تم إرسال رسالة الاختبار بنجاح إلى ${testPhone}.`
            : "فشل إرسال رسالة الاختبار — راجع تفاصيل الخطأ في جدول السجل بالأسفل.",
      });
      await loadData();
    } catch (err: any) {
      setSendFeedback({
        type: "error",
        text: err?.message || "فشل إرسال رسالة الاختبار.",
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return (logs || []).filter((l: any) => {
      if (logStatusFilter !== "all" && l.status !== logStatusFilter) return false;
      if (!q) return true;
      return (
        (l.recipient_name || "").toLowerCase().includes(q) ||
        (l.phone || "").toLowerCase().includes(q) ||
        (l.message_body || "").toLowerCase().includes(q)
      );
    });
  }, [logs, logStatusFilter, logSearch]);

  const failedLogs = useMemo(() => (logs || []).filter((l: any) => l.status === "failed"), [logs]);
  const sentCount = useMemo(() => (logs || []).filter((l: any) => l.status === "sent").length, [logs]);
  const deliveredCount = useMemo(() => (logs || []).filter((l: any) => l.status === "delivered").length, [logs]);

  const previewText = useMemo(() => {
    const sampleName = targetedRecipients[0]?.name || "ولي الأمر";
    return messageBody.replace(/\{name\}/g, sampleName);
  }, [messageBody, targetedRecipients]);

  return (
    <div className="space-y-6 pb-20 font-tajawal" dir="rtl">
      {/* Header */}
      <div className="relative overflow-hidden bg-zinc-900 border border-zinc-800 p-8 rounded-3xl shadow-2xl">
        <div className="absolute top-0 left-0 w-40 h-40 bg-emerald-500/10 blur-[70px] rounded-full" />
        <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
          <div>
            <h2 className="text-3xl font-black text-white flex items-center gap-3">
              <MessageCircle className="h-8 w-8 text-emerald-500" />
              الإرسال الآلي لرسائل WhatsApp
            </h2>
            <p className="text-zinc-400 mt-2 font-medium">
              إرسال فردي وآلي لإشعارات التدريبات والمباريات والتنبيهات إلى أولياء اللاعبين عبر Kapso WhatsApp API.
            </p>
            <p className="text-[11px] text-emerald-400/90 mt-1 font-mono" dir="ltr">
              AGOA_ACADEMY • +1 208-486-5168 • Phone ID: 1509975768875801 • WABA: 1788021182310966
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className={cn(
                "px-4 py-2 rounded-xl border text-xs font-black flex items-center gap-2",
                kapsoStatus.configured
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-400"
              )}
            >
              <ShieldCheck className="h-4 w-4" />
              {!kapsoStatus.checked
                ? "جاري فحص Kapso Edge Function..."
                : kapsoStatus.configured
                ? "Kapso API متصل ومؤمّن"
                : "بانتظار ضبط مفاتيح Kapso في Supabase Secrets"}
            </div>

            <Button
              variant="outline"
              onClick={loadData}
              disabled={isLoading}
              className="border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800 rounded-xl font-bold"
            >
              <RefreshCw className={cn("h-4 w-4 ml-2", isLoading && "animate-spin")} />
              تحديث البيانات
            </Button>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8 relative z-10">
          <div className="bg-zinc-950/60 p-4 rounded-2xl border border-zinc-800/60">
            <p className="text-[10px] text-zinc-500 font-black uppercase tracking-widest mb-1">
              أرقام الأولياء المتاحة
            </p>
            <p className="text-2xl font-black text-white">{allRecipients.length}</p>
          </div>
          <div className="bg-zinc-950/60 p-4 rounded-2xl border border-zinc-800/60">
            <p className="text-[10px] text-zinc-500 font-black uppercase tracking-widest mb-1">
              الرسائل المرسلة
            </p>
            <p className="text-2xl font-black text-emerald-400">{sentCount}</p>
          </div>
          <div className="bg-zinc-950/60 p-4 rounded-2xl border border-zinc-800/60">
            <p className="text-[10px] text-zinc-500 font-black uppercase tracking-widest mb-1">
              تم التسليم
            </p>
            <p className="text-2xl font-black text-sky-400">{deliveredCount}</p>
          </div>
          <div className="bg-zinc-950/60 p-4 rounded-2xl border border-zinc-800/60">
            <p className="text-[10px] text-zinc-500 font-black uppercase tracking-widest mb-1">
              رسائل فاشلة
            </p>
            <p className="text-2xl font-black text-rose-400">{failedLogs.length}</p>
          </div>
        </div>
      </div>

      {/* Setup Notice if Secrets or Logs Table missing */}
      {(!kapsoStatus.configured || tableMissing) && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-black text-amber-300">تنبيه جاهزية الإعداد السحابي (Supabase + Kapso):</p>
              {!kapsoStatus.configured && (
                <p>
                  • لم يتم تفعيل مفاتيح <code className="bg-zinc-900 px-1.5 py-0.5 rounded">KAPSO_API_KEY</code> و{" "}
                  <code className="bg-zinc-900 px-1.5 py-0.5 rounded">KAPSO_PHONE_NUMBER_ID</code> بعد في Supabase Edge Function Secrets. لن يتم أي إرسال فعلي قبل إضافتهما.
                </p>
              )}
              {tableMissing && (
                <p>
                  • جدول سجل الرسائل <code className="bg-zinc-900 px-1.5 py-0.5 rounded">whatsapp_message_logs</code> غير منشأ بعد (يرجى تنفيذ ملف{" "}
                  <code className="bg-zinc-900 px-1.5 py-0.5 rounded">database/migrations/whatsapp_logs.sql</code> في Supabase SQL Editor).
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {sendFeedback && (
        <div
          className={cn(
            "p-4 rounded-2xl border flex items-center justify-between gap-3 text-sm font-bold",
            sendFeedback.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : sendFeedback.type === "error"
              ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
              : "bg-sky-500/10 border-sky-500/30 text-sky-300"
          )}
        >
          <span>{sendFeedback.text}</span>
          <button onClick={() => setSendFeedback(null)} className="text-xs opacity-70 hover:opacity-100">
            إغلاق
          </button>
        </div>
      )}

      {/* Main Grid: Audience + Composer & Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Step 1: Audience Selection (5 cols) */}
        <Card className="xl:col-span-5 bg-zinc-900 border-zinc-800 rounded-3xl shadow-xl">
          <CardHeader>
            <CardTitle className="text-lg font-black text-white flex items-center gap-2">
              <Users className="h-5 w-5 text-emerald-500" />
              1. اختيار المستلمين (الأولياء)
            </CardTitle>
            <CardDescription className="text-zinc-400">
              يتم جلب الأرقام مباشرة من قاعدة البيانات مع إزالة التكرار تلقائياً.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Mode Tabs */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "all", label: "جميع الأولياء" },
                { id: "category", label: "فئات معينة" },
                { id: "team", label: "فوج معين (تحديد الفئة والفوج)" },
                { id: "half_paid", label: "مسددو نصف الدفعة فقط (5,000 دج)" },
                { id: "custom", label: "مستلمين محددين" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAudienceMode(m.id as AudienceMode)}
                  className={cn(
                    "py-2.5 px-3 rounded-xl text-xs font-black border transition-all",
                    m.id === "half_paid" && "col-span-2",
                    audienceMode === m.id
                      ? m.id === "half_paid"
                        ? "bg-amber-500 text-black border-amber-400 shadow-lg shadow-amber-500/20"
                        : "bg-emerald-500 text-black border-emerald-400 shadow-lg shadow-emerald-500/20"
                      : "bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700"
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Category Picker */}
            {audienceMode === "category" && (
              <div className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-zinc-400">اختر الفئات المستهدفة:</p>
                <div className="flex flex-wrap gap-2">
                  {availableCategories.length === 0 ? (
                    <span className="text-xs text-zinc-500">لا توجد فئات مسجلة</span>
                  ) : (
                    availableCategories.map((cat) => {
                      const active = selectedCategories.includes(cat);
                      const count = allRecipients.filter((r) => r.categories.includes(cat)).length;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategory(cat)}
                          className={cn(
                            "px-3 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1.5 transition",
                            active
                              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/50"
                              : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                          )}
                        >
                          {active && <Check className="h-3.5 w-3.5" />}
                          فئة {cat}
                          <span className="text-[10px] opacity-75">({count})</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Team / Group Picker (Distinguishes Category & Specific Group) */}
            {audienceMode === "team" && (
              <div className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-zinc-400">1. صفِّ حسب الفئة ثم اختر الفوج:</p>
                  <select
                    value={teamCategoryFilter}
                    onChange={(e) => setTeamCategoryFilter(e.target.value)}
                    className="bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1 text-xs text-zinc-100 font-bold focus:outline-none focus:border-emerald-500"
                  >
                    <option value="all">جميع الفئات</option>
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        فئة {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto">
                  {teams.length === 0 ? (
                    <span className="text-xs text-zinc-500">لا توجد أفواج مسجلة</span>
                  ) : (
                    teams
                      .filter((t: any) => {
                        if (teamCategoryFilter === "all") return true;
                        return String(t.category || "").trim() === teamCategoryFilter;
                      })
                      .map((t: any) => {
                        const tid = Number(t.team_id);
                        const active = selectedTeamIds.includes(tid);
                        const groupCount = allRecipients.filter((r) => r.teamIds.includes(tid)).length;
                        const catLabel = t.category ? `فئة ${t.category}` : "بدون فئة";
                        return (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => toggleTeam(tid)}
                            className={cn(
                              "px-3 py-2 rounded-xl text-xs font-black border flex items-center gap-2 transition text-right",
                              active
                                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/50"
                                : "bg-zinc-900 text-zinc-300 border-zinc-800 hover:text-white"
                            )}
                          >
                            {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                            <span>
                              <span className="text-amber-400">{catLabel}</span>
                              {" — "}
                              <span>{t.name || t.team_name}</span>
                              <span className="text-[10px] text-zinc-400 mr-1">({groupCount})</span>
                            </span>
                          </button>
                        );
                      })
                  )}
                </div>
              </div>
            )}

            {/* Half-Paid Only (5,000 DZD) Picker */}
            {audienceMode === "half_paid" && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-black text-amber-300">
                    الأولياء المسددون لنصف الدفعة الأولى فقط (5,000 دج) ولم يكملوا البقية:
                  </p>
                  <select
                    value={halfPaidCategoryFilter}
                    onChange={(e) => setHalfPaidCategoryFilter(e.target.value)}
                    className="bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1 text-xs text-zinc-100 font-bold focus:outline-none focus:border-amber-500"
                  >
                    <option value="all">جميع الفئات</option>
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        فئة {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMessageType("alert");
                    setMessageBody(
                      "السلام عليكم ولي الأمر {name}،\nنذكركم بلطف بتسوية النصف الثاني المتبقي من الدفعة الأولى (5,000 دج) الخاص بابنكم في أكاديمية أجيال وادي العثمانية AGOA.\nشكراً لتعاونكم الدائم."
                    );
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-black transition"
                >
                  تعبئة رسالة تذكير بتكملة النصف الثاني (5,000 دج) تلقائياً
                </button>
              </div>
            )}

            {/* Custom Specific Recipients Picker */}
            {audienceMode === "custom" && (
              <div className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-3 space-y-3">
                <div className="relative">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                  <input
                    type="text"
                    placeholder="ابحث باسم الولي، اللاعب، الهاتف أو الفئة..."
                    value={recipientSearch}
                    onChange={(e) => setRecipientSearch(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-2 pr-9 pl-3 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-zinc-400 px-1">
                  <span>المحددون: {selectedRecipientKeys.length}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedRecipientKeys(filteredCustomRecipients.map((r) => r.key))}
                      className="text-emerald-400 hover:underline font-bold"
                    >
                      تحديد الكل
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedRecipientKeys([])}
                      className="text-rose-400 hover:underline font-bold"
                    >
                      إلغاء التحديد
                    </button>
                  </div>
                </div>
                <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                  {filteredCustomRecipients.map((r) => {
                    const checked = selectedRecipientKeys.includes(r.key);
                    return (
                      <label
                        key={r.key}
                        className={cn(
                          "flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition text-xs",
                          checked
                            ? "bg-emerald-500/10 border-emerald-500/40 text-white"
                            : "bg-zinc-900/70 border-zinc-800/80 text-zinc-300 hover:bg-zinc-900"
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRecipientKey(r.key)}
                            className="accent-emerald-500 rounded"
                          />
                          <div className="truncate">
                            <p className="font-bold truncate text-zinc-100">
                              ولي الأمر: {r.name}
                            </p>
                            <p className="text-[11px] text-amber-300/90 font-semibold truncate">
                              اللاعب: {r.playerNames.length > 0 ? r.playerNames.join("، ") : "غير محدد"}{" "}
                              {r.categories.length > 0 ? `• ${r.categories.join("/")}` : ""}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-[11px] text-emerald-400 shrink-0 mr-2" dir="ltr">
                          +{r.normalizedPhone}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Selected Recipients Summary Preview */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-zinc-400">عدد المستلمين الفعليين:</span>
                <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-black text-xs">
                  {targetedRecipients.length} ولي أمر
                </span>
              </div>
              {targetedRecipients.length > 0 && (
                <div className="max-h-36 overflow-y-auto text-[11px] text-zinc-400 space-y-1.5 border-t border-zinc-800/80 pt-2">
                  {targetedRecipients.slice(0, 20).map((r) => (
                    <div key={r.key} className="flex items-center justify-between gap-2">
                      <div className="truncate">
                        <span className="font-bold text-zinc-200">{r.name}</span>
                        {r.playerNames.length > 0 && (
                          <span className="text-amber-300/90 mr-1.5">
                            (اللاعب: {r.playerNames.join("، ")})
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-emerald-400/90 shrink-0" dir="ltr">
                        +{r.normalizedPhone}
                      </span>
                    </div>
                  ))}
                  {targetedRecipients.length > 20 && (
                    <p className="text-center text-zinc-500 pt-1">
                      ... و {targetedRecipients.length - 20} مستلمين آخرين
                    </p>
                  )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Step 2: Composer & Preview (7 cols) */}
        <Card className="xl:col-span-7 bg-zinc-900 border-zinc-800 rounded-3xl shadow-xl">
          <CardHeader>
            <CardTitle className="text-lg font-black text-white flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-400" />
              2. كتابة الرسالة والمعاينة قبل الإرسال
            </CardTitle>
            <CardDescription className="text-zinc-400">
              تُرسل هذه الرسالة بشكل فردي وآلي لكل مستلم (يمكنك استخدام <code className="text-emerald-400">{"{name}"}</code> لإدراج اسم الولي تلقائياً).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Send Mode Switch: Official Template vs Free Text */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-950 border border-zinc-800 rounded-2xl">
              <button
                type="button"
                onClick={() => setSendMode("template")}
                className={cn(
                  "py-2 px-3 rounded-xl text-xs font-black transition",
                  sendMode === "template"
                    ? "bg-emerald-500 text-black shadow"
                    : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                قالب معتمد (إرسال مباشر للجميع)
              </button>
              <button
                type="button"
                onClick={() => setSendMode("text")}
                className={cn(
                  "py-2 px-3 rounded-xl text-xs font-black transition",
                  sendMode === "text"
                    ? "bg-sky-500 text-black shadow"
                    : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                رسالة نصية حرة (نافذة 24 ساعة)
              </button>
            </div>

            {sendMode === "template" && (
              <div className="bg-emerald-500/5 border border-emerald-500/25 rounded-2xl p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      اسم القالب المعتمد في Kapso / Meta
                    </label>
                    <input
                      type="text"
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                      placeholder="مثال: trainning_v2"
                      dir="ltr"
                      className="w-full bg-zinc-950 border border-zinc-700 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-emerald-300 font-mono font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      لغة القالب
                    </label>
                    <select
                      value={templateLanguage}
                      onChange={(e) => setTemplateLanguage(e.target.value)}
                      dir="ltr"
                      className="w-full bg-zinc-950 border border-zinc-700 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-zinc-100 font-mono font-bold outline-none"
                    >
                      <option value="ar">ar (العربية)</option>
                      <option value="en_US">en_US</option>
                      <option value="en">en</option>
                      <option value="fr">fr</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    متغيرات القالب (اختياري — اتركه فارغاً إذا كان القالب بدون {"{{1}}"}، أو اكتب كل متغير في سطر):
                  </label>
                  <textarea
                    rows={2}
                    value={templateParamsText}
                    onChange={(e) => setTemplateParamsText(e.target.value)}
                    placeholder={"اتركه فارغاً إذا كان بدون متغيرات، أو مثلاً:\n{name}\nغداً على الساعة 16:00"}
                    className="w-full bg-zinc-950 border border-zinc-800 focus:border-emerald-500 rounded-xl p-2.5 text-xs text-zinc-200 outline-none resize-none"
                  />
                </div>

                {/* Fetch & pick approved templates from Kapso */}
                <div className="pt-1 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-zinc-400">القوالب المسجلة في Kapso (WABA):</span>
                    <button
                      type="button"
                      disabled={isLoadingTemplates}
                      onClick={handleFetchTemplates}
                      className="px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-black flex items-center gap-1.5 transition"
                    >
                      <RefreshCw className={cn("h-3 w-3", isLoadingTemplates && "animate-spin")} />
                      جلب القوالب المعتمدة
                    </button>
                  </div>
                  {kapsoTemplates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {kapsoTemplates.map((tpl: any) => (
                        <button
                          key={`${tpl.name}-${tpl.language}`}
                          type="button"
                          onClick={() => applyTemplateDefaults(tpl)}
                          className={cn(
                            "px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition",
                            templateName === tpl.name && templateLanguage === tpl.language
                              ? "bg-emerald-500/20 border-emerald-500 text-emerald-200"
                              : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700"
                          )}
                        >
                          <span className="font-mono">{tpl.name}</span>
                          <span className="text-[10px] opacity-70">({tpl.language})</span>
                          <span
                            className={cn(
                              "px-1.5 py-0.2 rounded text-[9px] font-black",
                              tpl.status === "APPROVED"
                                ? "bg-emerald-500/20 text-emerald-400"
                                : "bg-amber-500/20 text-amber-400"
                            )}
                          >
                            {tpl.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Message Type Templates */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(MESSAGE_TEMPLATES) as MessageType[]).map((type) => {
                const cfg = MESSAGE_TEMPLATES[type];
                const Icon = cfg.icon;
                const active = messageType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleSelectType(type)}
                    className={cn(
                      "p-2.5 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 transition",
                      active ? cfg.color : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {cfg.label}
                  </button>
                );
              })}
            </div>

            {/* Textarea */}
            <div>
              <textarea
                rows={6}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder="اكتب نص رسالة WhatsApp هنا..."
                className="w-full bg-zinc-950 border border-zinc-800 focus:border-emerald-500 rounded-2xl p-4 text-sm text-zinc-100 leading-relaxed outline-none resize-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs text-zinc-400">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={preventDuplicates}
                    onChange={(e) => setPreventDuplicates(e.target.checked)}
                    className="accent-emerald-500 rounded"
                  />
                  <span className="font-bold text-zinc-300">
                    منع تكرار إرسال نفس الرسالة لنفس الرقم خلال اليوم
                  </span>
                </label>
                <span>عدد الأحرف: {messageBody.length}</span>
              </div>
            </div>

            {/* Live WhatsApp Bubble Preview */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="flex items-center gap-1.5 font-bold text-emerald-400">
                  <Eye className="h-4 w-4" />
                  معاينة الرسالة كما ستصل لولي الأمر:
                </span>
                <span>المستلمون: {targetedRecipients.length}</span>
              </div>
              <div className="bg-[#0b141a] border border-emerald-900/40 rounded-2xl p-4 text-sm text-zinc-100 whitespace-pre-wrap leading-relaxed shadow-inner">
                {previewText || "اكتب نص الرسالة لعرض المعاينة..."}
              </div>
            </div>

            {/* Quick Test Send + Confirm Send Button */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-zinc-800/80">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="رقم اختبار (مثل 0668728928)"
                  dir="ltr"
                  className="w-40 bg-zinc-950 border border-zinc-700 focus:border-sky-500 rounded-xl px-3 py-2 text-xs text-zinc-100 font-mono outline-none"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSendingTest || !testPhone.trim()}
                  onClick={handleSendTest}
                  className="border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 font-black text-xs px-4 py-2 rounded-xl flex items-center gap-1.5"
                >
                  {isSendingTest ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Phone className="h-3.5 w-3.5" />}
                  اختبار إرسال
                </Button>
              </div>

              <Button
                type="button"
                disabled={
                  isSending ||
                  targetedRecipients.length === 0 ||
                  (sendMode === "text" ? !messageBody.trim() : !templateName.trim())
                }
                onClick={() => setIsConfirmOpen(true)}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black px-8 py-3 rounded-xl shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2"
              >
                {isSending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    جاري الإرسال الآلي...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    تأكيد الإرسال ({targetedRecipients.length} مستلم)
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Step 3: Message Logs & Retry Failed */}
      <Card className="bg-zinc-900 border-zinc-800 rounded-3xl shadow-xl">
        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-lg font-black text-white flex items-center gap-2">
              <Clock className="h-5 w-5 text-sky-400" />
              سجل رسائل WhatsApp وحالات التسليم
            </CardTitle>
            <CardDescription className="text-zinc-400">
              تتبع حالة كل رسالة (مرسلة، تم التسليم، فاشلة) مع إمكانية إعادة إرسال الرسائل الفاشلة.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {failedLogs.length > 0 && (
              <Button
                type="button"
                disabled={isRetrying}
                onClick={() => handleRetryFailed(failedLogs.map((l: any) => l.id))}
                className="bg-rose-600 hover:bg-rose-500 text-white font-black text-xs px-4 py-2 rounded-xl flex items-center gap-1.5"
              >
                <RotateCcw className={cn("h-3.5 w-3.5", isRetrying && "animate-spin")} />
                إعادة إرسال جميع الفاشلة ({failedLogs.length})
              </Button>
            )}
            {filteredLogs.length > 0 && (
              <Button
                type="button"
                variant="outline"
                disabled={isDeletingLogs}
                onClick={() => {
                  if (confirm(`هل تريد حذف السجلات المعروضة (${filteredLogs.length} رسالة)؟`)) {
                    handleDeleteLogs({ logIds: filteredLogs.map((l: any) => l.id) });
                  }
                }}
                className="border-zinc-700 bg-zinc-950 hover:bg-rose-950/60 hover:border-rose-500/40 text-zinc-300 hover:text-rose-300 font-black text-xs px-4 py-2 rounded-xl flex items-center gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                حذف المعروضة ({filteredLogs.length})
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Log Filters */}
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="flex flex-wrap gap-2">
              {[
                { id: "all", label: "الكل" },
                { id: "sent", label: "مرسلة" },
                { id: "delivered", label: "تم التسليم" },
                { id: "failed", label: "فاشلة" },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setLogStatusFilter(st.id as any)}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-black border transition",
                    logStatusFilter === st.id
                      ? "bg-zinc-100 text-zinc-950 border-white"
                      : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-zinc-200"
                  )}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                placeholder="بحث بالاسم أو الرقم أو النص..."
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl py-2 pr-9 pl-3 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Logs Table */}
          <div className="overflow-x-auto rounded-2xl border border-zinc-800">
            <table className="w-full text-right text-xs">
              <thead className="bg-zinc-950 text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="px-4 py-3 font-black">المستلم</th>
                  <th className="px-4 py-3 font-black">الهاتف</th>
                  <th className="px-4 py-3 font-black">النوع</th>
                  <th className="px-4 py-3 font-black">نص الرسالة</th>
                  <th className="px-4 py-3 font-black">الحالة</th>
                  <th className="px-4 py-3 font-black">التاريخ</th>
                  <th className="px-4 py-3 font-black text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/50">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-zinc-500">
                      لا توجد سجلات رسائل مطابقة حالياً
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log: any) => (
                    <tr key={log.id} className="hover:bg-zinc-800/30 transition">
                      <td className="px-4 py-3 font-bold text-zinc-100">
                        <div>{log.recipient_name}</div>
                        {log.category && (
                          <span className="text-[10px] text-zinc-500">{log.category}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-300" dir="ltr">
                        +{log.phone}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 font-bold text-[10px]">
                          {MESSAGE_TEMPLATES[log.message_type as MessageType]?.label || log.message_type}
                        </span>
                      </td>
                      <td className="px-4 py-3 max-w-xs truncate text-zinc-400" title={log.message_body}>
                        {log.message_body}
                      </td>
                      <td className="px-4 py-3">
                        {log.status === "delivered" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20 font-black text-[10px]">
                            <CheckCircle2 className="h-3 w-3" />
                            تم التسليم
                          </span>
                        ) : log.status === "sent" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-black text-[10px]">
                            <Check className="h-3 w-3" />
                            مرسلة
                          </span>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20 font-black text-[10px]">
                              <XCircle className="h-3 w-3" />
                              فاشلة (محاولة {log.attempts || 1})
                            </span>
                            {log.error_message && (
                              <p className="text-[10px] text-rose-400/80 max-w-[180px] truncate" title={log.error_message}>
                                {log.error_message}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-zinc-500 text-[11px]">
                        {log.created_at ? new Date(log.created_at).toLocaleString("ar-DZ") : "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {log.status === "failed" && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isRetrying}
                              onClick={() => handleRetryFailed([log.id])}
                              className="bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 rounded-lg text-[11px] font-bold px-2.5 py-1"
                            >
                              <RotateCcw className="h-3 w-3 ml-1" />
                              إعادة إرسال
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isDeletingLogs}
                            onClick={() => handleDeleteLogs({ logIds: [log.id] })}
                            title="حذف الرسالة من السجل"
                            className="text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg px-2 py-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Send Confirmation Modal */}
      <Modal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        title="تأكيد الإرسال الآلي عبر WhatsApp"
      >
        <div className="space-y-4 font-tajawal" dir="rtl">
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 text-sm text-emerald-200 space-y-1">
            <p className="font-black">
              هل أنت متأكد من إرسال هذه الرسالة بشكل فردي إلى{" "}
              <span className="text-emerald-400">{targetedRecipients.length}</span> ولي أمر؟
            </p>
            <p className="text-xs text-zinc-400">
              سيتم الإرسال عبر Supabase Edge Function باستخدام Kapso WhatsApp API مع حفظ السجل ومنع التكرار.
            </p>
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-zinc-300 whitespace-pre-wrap max-h-40 overflow-y-auto">
            {previewText}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsConfirmOpen(false)}
              className="text-zinc-400 hover:text-white"
            >
              إلغاء
            </Button>
            <Button
              type="button"
              onClick={handleConfirmSend}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-black px-6 rounded-xl"
            >
              تأكيد وإرسال الآن
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
