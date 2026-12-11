import React, { useMemo, useState } from "react";
import {
  LayoutDashboard,
  ScanLine,
  Users,
  Layers,
  ClipboardList,
  BarChart3,
  Printer,
  Settings,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  UserCheck,
  UserX,
  ShieldCheck,
  Volume2,
  VolumeX,
  Zap,
  AlertTriangle,
  Calendar,
  Wifi,
  WifiOff,
  Award,
  Camera,
  Keyboard,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { findPlayerByCode, getPlayerBarcodeValue } from "@/lib/barcode";

export type POSMenuId =
  | "home"
  | "live"
  | "players"
  | "groups"
  | "log"
  | "stats"
  | "reports"
  | "settings";

export interface POSSettings {
  soundEnabled: boolean;
  preventDuplicates: boolean;
  autoFocusScanner: boolean;
  defaultStatus: "حاضر" | "متأخر";
  showFinancialBadges: boolean;
}

export const DEFAULT_POS_SETTINGS: POSSettings = {
  soundEnabled: true,
  preventDuplicates: true,
  autoFocusScanner: true,
  defaultStatus: "حاضر",
  showFinancialBadges: true,
};

export const POS_MENU_ITEMS: Array<{
  id: POSMenuId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "home", label: "الرئيسية", shortLabel: "الرئيسية", icon: LayoutDashboard },
  { id: "live", label: "تسجيل الحضور المباشر", shortLabel: "الحضور المباشر", icon: ScanLine },
  { id: "players", label: "قائمة جميع اللاعبين", shortLabel: "اللاعبون", icon: Users },
  { id: "groups", label: "الفئات والأفواج", shortLabel: "الفئات والأفواج", icon: Layers },
  { id: "log", label: "سجل الحضور والغياب", shortLabel: "السجل", icon: ClipboardList },
  { id: "stats", label: "إحصائيات الحضور", shortLabel: "الإحصائيات", icon: BarChart3 },
  { id: "reports", label: "التقارير والطباعة", shortLabel: "التقارير", icon: Printer },
  { id: "settings", label: "إعدادات النظام", shortLabel: "الإعدادات", icon: Settings },
];

export interface EnrichedPlayer {
  player_id: number;
  name: string;
  birth_date?: string;
  phone?: string;
  qr_code?: string;
  registration_number?: string;
  team_id?: number;
  category: string;
  teamName: string;
  coachName: string;
  barcodeValue: string;
  isPaid: boolean;
  hasKit: boolean;
}

interface SharedPOSProps {
  players: EnrichedPlayer[];
  teams: any[];
  coaches: any[];
  trainings: any[];
  attendance: any[];
  selectedTrainingId: number | null;
  onSelectTraining: (id: number) => void;
  onNavigate: (tab: POSMenuId) => void;
  onQuickCheckIn: (
    player: EnrichedPlayer,
    status: "حاضر" | "متأخر" | "غائب",
    trainingIdOverride?: number
  ) => Promise<{ ok: boolean; duplicate?: boolean; message: string }>;
  isOffline: boolean;
  posSettings: POSSettings;
  onUpdateSettings: (next: POSSettings) => void;
}

/* ============================================================================
 * 1. الرئيسية (POS Home Dashboard)
 * ============================================================================ */
export function POSHomeView({
  players,
  teams,
  trainings,
  attendance,
  selectedTrainingId,
  onSelectTraining,
  onNavigate,
  isOffline,
}: SharedPOSProps) {
  const todayStr = new Date().toISOString().split("T")[0];
  const activeTraining =
    trainings.find((t) => Number(t.training_id) === Number(selectedTrainingId)) ||
    trainings[0] ||
    null;

  const sessionRecords = useMemo(() => {
    if (!activeTraining) return [];
    return attendance.filter(
      (a) => Number(a.training_id) === Number(activeTraining.training_id)
    );
  }, [attendance, activeTraining]);

  const presentCount = sessionRecords.filter(
    (a) => a.status === "حاضر" || a.status === "متأخر"
  ).length;
  const absentCount = sessionRecords.filter((a) => a.status === "غائب").length;
  const todayRecords = attendance.filter((a) => a.date === todayStr);
  const categoriesCount = new Set(players.map((p) => p.category).filter(Boolean)).size;
  const attendanceRate =
    players.length > 0 && sessionRecords.length > 0
      ? Math.round((presentCount / Math.max(players.length, sessionRecords.length)) * 100)
      : 0;

  const latestCheckIns = useMemo(() => {
    return [...attendance]
      .sort((a, b) => Number(b.attendance_id || 0) - Number(a.attendance_id || 0))
      .slice(0, 6);
  }, [attendance]);

  const getPlayer = (id: number) =>
    players.find((p) => Number(p.player_id) === Number(id));

  return (
    <div className="space-y-5" dir="rtl">
      {/* Banner */}
      <div className="rounded-2xl bg-gradient-to-l from-emerald-950/80 via-zinc-900 to-zinc-950 border border-emerald-500/25 p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              {isOffline ? (
                <>
                  <WifiOff className="h-3 w-3 text-amber-400" />
                  وضع بدون إنترنت
                </>
              ) : (
                <>
                  <Wifi className="h-3 w-3" />
                  متصل بقاعدة البيانات Supabase
                </>
              )}
            </span>
            <span className="text-[11px] text-zinc-400 font-bold" dir="ltr">
              {todayStr}
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-white">
            نقطة تسجيل الحضور الذكية (POS)
          </h3>
          <p className="text-xs sm:text-sm text-zinc-400">
            إدارة فورية لحضور اللاعبين عبر شاشة واحدة مع التوزيع التلقائي حسب الفئة والفوج والمدرب ومنع التكرار.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 w-full lg:w-auto">
          <Button
            onClick={() => onNavigate("live")}
            className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-700 text-white font-black h-11 px-5 rounded-xl gap-2 shadow-lg shadow-emerald-950/40"
          >
            <ScanLine className="h-4 w-4" />
            بدء تسجيل الحضور المباشر
          </Button>
          <Button
            variant="outline"
            onClick={() => onNavigate("reports")}
            className="flex-1 sm:flex-none border-zinc-700 bg-zinc-900/70 text-zinc-200 hover:text-white h-11 px-4 rounded-xl gap-2"
          >
            <Printer className="h-4 w-4" />
            التقارير والطباعة
          </Button>
        </div>
      </div>

      {/* Session Selector */}
      <Card className="bg-zinc-900/50 border-zinc-800/80">
        <CardContent className="p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Calendar className="h-5 w-5 text-emerald-400 shrink-0" />
            <div>
              <p className="text-xs font-black text-zinc-200">الحصة التدريبية النشطة</p>
              <p className="text-[11px] text-zinc-400">
                اختر الحصة لربط التسجيل المباشر ومنع تكرار اللاعب داخلها
              </p>
            </div>
          </div>
          <select
            value={activeTraining?.training_id || ""}
            onChange={(e) => onSelectTraining(Number(e.target.value))}
            className="h-10 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs sm:text-sm font-bold text-zinc-100 focus:outline-none focus:border-emerald-500 min-w-[240px]"
          >
            {trainings.length === 0 ? (
              <option value="">لا توجد حصص تدريبية مبرمجة</option>
            ) : (
              trainings.map((t) => {
                const tm = teams.find((x) => Number(x.team_id) === Number(t.team_id));
                return (
                  <option key={t.training_id} value={t.training_id}>
                    {t.date} — {tm?.category || t.category || "فئة"} ({tm?.team_name || "عام"}) —{" "}
                    {t.location || "الملعب"}
                  </option>
                );
              })
            )}
          </select>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="bg-zinc-900/50 border-zinc-800/70">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-zinc-400">إجمالي اللاعبين</p>
              <p className="text-2xl font-black text-white mt-1">{players.length}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900/50 border-zinc-800/70">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-zinc-400">حاضرون في الحصة</p>
              <p className="text-2xl font-black text-emerald-400 mt-1">{presentCount}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900/50 border-zinc-800/70">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-zinc-400">غائبون في الحصة</p>
              <p className="text-2xl font-black text-rose-400 mt-1">{absentCount}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
              <UserX className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900/50 border-zinc-800/70">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-zinc-400">الفئات / سجلات اليوم</p>
              <p className="text-2xl font-black text-amber-400 mt-1">
                {categoriesCount} / {todayRecords.length}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
              <Layers className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Navigation + Latest Check-ins */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="bg-zinc-900/50 border-zinc-800/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-black text-zinc-100">
              اختصارات سريعة
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2.5">
            {POS_MENU_ITEMS.filter((m) => m.id !== "home").map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.id)}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-zinc-950/70 hover:bg-zinc-800/80 border border-zinc-800/80 text-right transition-all"
                >
                  <Icon className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="text-xs font-bold text-zinc-200 truncate">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </CardContent>
        </Card>

        <Card className="bg-zinc-900/50 border-zinc-800/70">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-black text-zinc-100">
              آخر عمليات التسجيل المباشر
            </CardTitle>
            <span className="text-[11px] font-bold text-emerald-400">
              نسبة الحصة: {attendanceRate}%
            </span>
          </CardHeader>
          <CardContent className="space-y-2">
            {latestCheckIns.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">
                لا توجد عمليات حضور مسجلة حتى الآن.
              </p>
            ) : (
              latestCheckIns.map((rec) => {
                const p = getPlayer(rec.player_id);
                return (
                  <div
                    key={rec.attendance_id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-950/70 border border-zinc-800/70"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-black text-zinc-100 truncate">
                        {p?.name || `لاعب #${rec.player_id}`}
                      </p>
                      <p className="text-[10px] text-zinc-400 truncate">
                        {p?.category || "—"} • {p?.teamName || "—"} • {p?.coachName || "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-black",
                          rec.status === "حاضر"
                            ? "bg-emerald-500/15 text-emerald-400"
                            : rec.status === "غائب"
                            ? "bg-rose-500/15 text-rose-400"
                            : "bg-amber-500/15 text-amber-400"
                        )}
                      >
                        {rec.status}
                      </span>
                      <span className="text-[10px] text-zinc-500" dir="ltr">
                        {rec.check_in_time || "--:--"}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. تسجيل الحضور المباشر (One-Screen Live POS Check-in)
 * ============================================================================ */
export function POSLiveCheckInView({
  players,
  teams,
  trainings,
  attendance,
  selectedTrainingId,
  onSelectTraining,
  onQuickCheckIn,
  posSettings,
  onOpenCameraScanner,
}: SharedPOSProps & { onOpenCameraScanner: () => void }) {
  const [search, setSearch] = useState("");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("الكل");
  const [selectedTeam, setSelectedTeam] = useState<string>("الكل");
  const [selectedCoach, setSelectedCoach] = useState<string>("الكل");
  const [feedback, setFeedback] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const activeTrainingId =
    selectedTrainingId || trainings[0]?.training_id || null;

  const sessionAttendanceMap = useMemo(() => {
    const map = new Map<number, any>();
    if (!activeTrainingId) return map;
    for (const rec of attendance) {
      if (Number(rec.training_id) === Number(activeTrainingId)) {
        map.set(Number(rec.player_id), rec);
      }
    }
    return map;
  }, [attendance, activeTrainingId]);

  const categories = useMemo(
    () => ["الكل", ...Array.from(new Set(players.map((p) => p.category).filter(Boolean)))],
    [players]
  );
  const teamNames = useMemo(
    () => ["الكل", ...Array.from(new Set(players.map((p) => p.teamName).filter(Boolean)))],
    [players]
  );
  const coachNames = useMemo(
    () => ["الكل", ...Array.from(new Set(players.map((p) => p.coachName).filter(Boolean)))],
    [players]
  );

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      if (selectedCategory !== "الكل" && p.category !== selectedCategory) return false;
      if (selectedTeam !== "الكل" && p.teamName !== selectedTeam) return false;
      if (selectedCoach !== "الكل" && p.coachName !== selectedCoach) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.phone || "").toLowerCase().includes(q) ||
        (p.qr_code || "").toLowerCase().includes(q) ||
        (p.registration_number || "").toLowerCase().includes(q) ||
        p.barcodeValue.toLowerCase().includes(q)
      );
    });
  }, [players, search, selectedCategory, selectedTeam, selectedCoach]);

  // Auto-group by Category -> Team -> Coach
  const groupedPlayers = useMemo(() => {
    const groups: Record<
      string,
      { category: string; teamName: string; coachName: string; items: EnrichedPlayer[] }
    > = {};
    for (const p of filteredPlayers) {
      const key = `${p.category}__${p.teamName}__${p.coachName}`;
      if (!groups[key]) {
        groups[key] = {
          category: p.category || "بدون فئة",
          teamName: p.teamName || "بدون فوج",
          coachName: p.coachName || "بدون مدرب",
          items: [],
        };
      }
      groups[key].items.push(p);
    }
    return Object.values(groups);
  }, [filteredPlayers]);

  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    setBarcodeInput("");

    const found = findPlayerByCode(players, code);
    if (!found) {
      setFeedback({
        type: "error",
        text: `لم يتم العثور على أي لاعب مطابق للكود (${code})`,
      });
      return;
    }

    const enriched =
      players.find((p) => Number(p.player_id) === Number(found.player_id)) || null;
    if (!enriched) return;

    await triggerCheckIn(enriched, posSettings.defaultStatus);
  };

  const triggerCheckIn = async (
    player: EnrichedPlayer,
    status: "حاضر" | "متأخر" | "غائب"
  ) => {
    if (!activeTrainingId) {
      setFeedback({
        type: "error",
        text: "يرجى اختيار الحصة التدريبية أولاً قبل تسجيل الحضور.",
      });
      return;
    }
    setBusyId(player.player_id);
    try {
      const res = await onQuickCheckIn(player, status, activeTrainingId);
      setFeedback({
        type: res.ok ? "success" : res.duplicate ? "warning" : "error",
        text: res.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4" dir="rtl">
      {/* Top POS Bar: Session + Barcode/QR + Camera */}
      <Card className="bg-zinc-900/70 border-emerald-500/25 shadow-lg">
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5">
              <label className="block text-[11px] font-black text-zinc-400 mb-1">
                الحصة التدريبية (التسجيل في شاشة واحدة)
              </label>
              <select
                value={activeTrainingId || ""}
                onChange={(e) => onSelectTraining(Number(e.target.value))}
                className="h-11 w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs sm:text-sm font-bold text-white focus:outline-none focus:border-emerald-500"
              >
                {trainings.map((t) => {
                  const tm = teams.find((x) => Number(x.team_id) === Number(t.team_id));
                  return (
                    <option key={t.training_id} value={t.training_id}>
                      {t.date} — {tm?.category || t.category || "فئة"} ({tm?.team_name || "عام"})
                    </option>
                  );
                })}
              </select>
            </div>

            <form onSubmit={handleBarcodeSubmit} className="md:col-span-5">
              <label className="block text-[11px] font-black text-zinc-400 mb-1">
                مسح سريع بالباركود 1D أو QR (قارئ ليزري / يدوي)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  autoFocus={posSettings.autoFocusScanner}
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="امسح البطاقة أو أدخل الكود ثم Enter..."
                  className="h-11 flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs sm:text-sm text-white focus:outline-none focus:border-blue-500"
                />
                <Button
                  type="submit"
                  className="h-11 px-4 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl"
                >
                  تسجيل
                </Button>
              </div>
            </form>

            <div className="md:col-span-2 flex items-end h-full">
              <Button
                type="button"
                onClick={onOpenCameraScanner}
                className="h-11 w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl gap-2 mt-auto"
              >
                <Camera className="h-4 w-4" />
                كاميرا QR
              </Button>
            </div>
          </div>

          {feedback && (
            <div
              className={cn(
                "p-3 rounded-xl border text-xs sm:text-sm font-black flex items-center gap-2",
                feedback.type === "success" &&
                  "bg-emerald-500/15 border-emerald-500/30 text-emerald-300",
                feedback.type === "warning" &&
                  "bg-amber-500/15 border-amber-500/30 text-amber-300",
                feedback.type === "error" &&
                  "bg-rose-500/15 border-rose-500/30 text-rose-300"
              )}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : feedback.type === "warning" ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Filters: Search + Category + Team + Coach */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-zinc-900/40 p-3 rounded-2xl border border-zinc-800/70">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم، الهاتف، الباركود..."
            className="h-10 w-full bg-zinc-950 border border-zinc-800 rounded-xl pr-9 pl-3 text-xs sm:text-sm text-zinc-100 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="h-10 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs sm:text-sm text-zinc-200 focus:outline-none focus:border-emerald-500"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              الفئة: {c}
            </option>
          ))}
        </select>

        <select
          value={selectedTeam}
          onChange={(e) => setSelectedTeam(e.target.value)}
          className="h-10 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs sm:text-sm text-zinc-200 focus:outline-none focus:border-emerald-500"
        >
          {teamNames.map((t) => (
            <option key={t} value={t}>
              الفوج: {t}
            </option>
          ))}
        </select>

        <select
          value={selectedCoach}
          onChange={(e) => setSelectedCoach(e.target.value)}
          className="h-10 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs sm:text-sm text-zinc-200 focus:outline-none focus:border-emerald-500"
        >
          {coachNames.map((co) => (
            <option key={co} value={co}>
              المدرب: {co}
            </option>
          ))}
        </select>
      </div>

      {/* Grouped Player Cards */}
      {groupedPlayers.length === 0 ? (
        <Card className="bg-zinc-900/40 border-zinc-800/70">
          <CardContent className="py-12 text-center text-sm text-zinc-500 font-bold">
            لا يوجد لاعبون يطابقون معايير التصفية الحالية.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {groupedPlayers.map((group) => {
            const groupPresent = group.items.filter((p) => {
              const rec = sessionAttendanceMap.get(Number(p.player_id));
              return rec && (rec.status === "حاضر" || rec.status === "متأخر");
            }).length;

            return (
              <Card
                key={`${group.category}-${group.teamName}-${group.coachName}`}
                className="bg-zinc-900/45 border-zinc-800/80 overflow-hidden"
              >
                <div className="px-4 py-3 bg-zinc-950/80 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-400 text-xs font-black">
                      {group.category}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-blue-500/15 text-blue-400 text-xs font-black">
                      {group.teamName}
                    </span>
                    <span className="text-xs text-zinc-400 font-bold">
                      المدرب: <strong className="text-zinc-200">{group.coachName}</strong>
                    </span>
                  </div>
                  <span className="text-xs font-black text-zinc-300">
                    المسجلون: {groupPresent} / {group.items.length}
                  </span>
                </div>

                <CardContent className="p-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {group.items.map((player) => {
                    const existing = sessionAttendanceMap.get(Number(player.player_id));
                    const isBusy = busyId === player.player_id;
                    const alreadyMarked = Boolean(existing);

                    return (
                      <div
                        key={player.player_id}
                        className={cn(
                          "p-3 rounded-xl border transition-all flex flex-col justify-between gap-2.5",
                          alreadyMarked
                            ? "bg-emerald-950/20 border-emerald-500/35"
                            : "bg-zinc-950/75 border-zinc-800/80 hover:border-zinc-700"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-black text-white truncate">
                              {player.name}
                            </p>
                            <p className="text-[11px] text-zinc-400 mt-0.5" dir="ltr">
                              {player.barcodeValue || player.qr_code || `#${player.player_id}`}
                            </p>
                          </div>
                          {alreadyMarked ? (
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-full text-[10px] font-black shrink-0",
                                existing.status === "حاضر"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : existing.status === "غائب"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-amber-500/20 text-amber-300"
                              )}
                            >
                              مسجل: {existing.status}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-800 text-zinc-400 shrink-0">
                              غير مسجل
                            </span>
                          )}
                        </div>

                        {posSettings.showFinancialBadges && (
                          <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-md",
                                player.isPaid
                                  ? "bg-emerald-500/10 text-emerald-400"
                                  : "bg-rose-500/10 text-rose-400"
                              )}
                            >
                              {player.isPaid ? "الاشتراك خالص" : "اشتراك مستحق"}
                            </span>
                            <span
                              className={cn(
                                "px-2 py-0.5 rounded-md",
                                player.hasKit
                                  ? "bg-blue-500/10 text-blue-400"
                                  : "bg-zinc-800 text-zinc-400"
                              )}
                            >
                              {player.hasKit ? "البدلة مستلمة" : "بدون بدلة"}
                            </span>
                          </div>
                        )}

                        <div className="grid grid-cols-3 gap-1.5 pt-1">
                          <Button
                            size="sm"
                            disabled={isBusy || (posSettings.preventDuplicates && alreadyMarked)}
                            onClick={() => triggerCheckIn(player, "حاضر")}
                            className="h-8 text-[11px] font-black bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-lg"
                          >
                            حاضر
                          </Button>
                          <Button
                            size="sm"
                            disabled={isBusy || (posSettings.preventDuplicates && alreadyMarked)}
                            onClick={() => triggerCheckIn(player, "متأخر")}
                            className="h-8 text-[11px] font-black bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white rounded-lg"
                          >
                            متأخر
                          </Button>
                          <Button
                            size="sm"
                            disabled={isBusy || (posSettings.preventDuplicates && alreadyMarked)}
                            onClick={() => triggerCheckIn(player, "غائب")}
                            className="h-8 text-[11px] font-black bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white rounded-lg"
                          >
                            غائب
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. قائمة جميع اللاعبين (All Players Directory + Quick Check-In)
 * ============================================================================ */
export function POSAllPlayersView({
  players,
  attendance,
  selectedTrainingId,
  trainings,
  onQuickCheckIn,
  posSettings,
}: SharedPOSProps) {
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("الكل");
  const [msg, setMsg] = useState<string | null>(null);

  const activeTrainingId =
    selectedTrainingId || trainings[0]?.training_id || null;

  const sessionMap = useMemo(() => {
    const m = new Map<number, string>();
    if (!activeTrainingId) return m;
    for (const a of attendance) {
      if (Number(a.training_id) === Number(activeTrainingId)) {
        m.set(Number(a.player_id), a.status);
      }
    }
    return m;
  }, [attendance, activeTrainingId]);

  const categories = useMemo(
    () => ["الكل", ...Array.from(new Set(players.map((p) => p.category).filter(Boolean)))],
    [players]
  );

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return players.filter((p) => {
      if (catFilter !== "الكل" && p.category !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.phone || "").toLowerCase().includes(q) ||
        p.barcodeValue.toLowerCase().includes(q) ||
        (p.qr_code || "").toLowerCase().includes(q)
      );
    });
  }, [players, query, catFilter]);

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex flex-col sm:flex-row gap-3 bg-zinc-900/50 p-4 rounded-2xl border border-zinc-800/80">
        <div className="relative flex-1">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن أي لاعب بالاسم أو الباركود أو QR..."
            className="h-10 w-full bg-zinc-950 border border-zinc-800 rounded-xl pr-9 pl-3 text-sm text-white focus:outline-none focus:border-emerald-500"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="h-10 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-sm text-zinc-200"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <div className="h-10 px-4 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center text-xs font-black text-zinc-300">
          العدد: {list.length}
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-black">
          {msg}
        </div>
      )}

      <Card className="bg-zinc-900/40 border-zinc-800/70 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead className="bg-zinc-950/80 border-b border-zinc-800 text-xs text-zinc-400">
              <tr>
                <th className="p-3">اللاعب</th>
                <th className="p-3">الفئة</th>
                <th className="p-3">الفوج</th>
                <th className="p-3">المدرب</th>
                <th className="p-3">الكود / الباركود</th>
                <th className="p-3">الحالة في الحصة</th>
                <th className="p-3 text-center">إجراء سريع</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {list.map((p) => {
                const st = sessionMap.get(Number(p.player_id));
                const locked = Boolean(st) && posSettings.preventDuplicates;
                return (
                  <tr key={p.player_id} className="hover:bg-zinc-900/60">
                    <td className="p-3 font-bold text-white">{p.name}</td>
                    <td className="p-3 text-zinc-300">{p.category}</td>
                    <td className="p-3 text-zinc-300">{p.teamName}</td>
                    <td className="p-3 text-zinc-400">{p.coachName}</td>
                    <td className="p-3 font-mono text-xs text-zinc-400" dir="ltr">
                      {p.barcodeValue || p.qr_code || "—"}
                    </td>
                    <td className="p-3">
                      {st ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-400">
                          {st}
                        </span>
                      ) : (
                        <span className="text-xs text-zinc-500">غير مسجل</span>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <Button
                        size="sm"
                        disabled={locked || !activeTrainingId}
                        onClick={async () => {
                          if (!activeTrainingId) return;
                          const r = await onQuickCheckIn(p, "حاضر", activeTrainingId);
                          setMsg(r.message);
                        }}
                        className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-black rounded-lg"
                      >
                        {st ? "مسجل" : "تحضير"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* ============================================================================
 * 4. الفئات والأفواج (Categories, Groups & Coaches Distribution)
 * ============================================================================ */
export function POSGroupsView({
  players,
  teams,
  coaches,
  attendance,
  selectedTrainingId,
  trainings,
  onNavigate,
}: SharedPOSProps) {
  const activeTrainingId =
    selectedTrainingId || trainings[0]?.training_id || null;

  const sessionMap = useMemo(() => {
    const m = new Map<number, string>();
    if (!activeTrainingId) return m;
    for (const a of attendance) {
      if (Number(a.training_id) === Number(activeTrainingId)) {
        m.set(Number(a.player_id), a.status);
      }
    }
    return m;
  }, [attendance, activeTrainingId]);

  const groupsSummary = useMemo(() => {
    return teams.map((team) => {
      const teamPlayers = players.filter(
        (p) => Number(p.team_id) === Number(team.team_id)
      );
      const coach = coaches.find((c) => Number(c.coach_id) === Number(team.coach_id));
      const present = teamPlayers.filter((p) => {
        const st = sessionMap.get(Number(p.player_id));
        return st === "حاضر" || st === "متأخر";
      }).length;
      const rate =
        teamPlayers.length > 0 ? Math.round((present / teamPlayers.length) * 100) : 0;

      return {
        team_id: team.team_id,
        category: team.category || "فئة عامة",
        team_name: team.team_name || "فوج",
        coach_name: coach?.name || "غير معين",
        total: teamPlayers.length,
        present,
        rate,
      };
    });
  }, [teams, players, coaches, sessionMap]);

  return (
    <div className="space-y-4" dir="rtl">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {groupsSummary.map((g) => (
          <Card
            key={g.team_id}
            className="bg-zinc-900/50 border-zinc-800/80 hover:border-emerald-500/40 transition-all"
          >
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 text-[11px] font-black">
                    {g.category}
                  </span>
                  <h4 className="text-base font-black text-white mt-1.5">{g.team_name}</h4>
                  <p className="text-xs text-zinc-400">المدرب: {g.coach_name}</p>
                </div>
                <span className="text-lg font-black text-emerald-400">{g.rate}%</span>
              </div>

              <div className="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${g.rate}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
                <span>
                  الحضور: <strong className="text-white">{g.present}</strong> / {g.total}
                </span>
                <Button
                  size="sm"
                  onClick={() => onNavigate("live")}
                  className="h-8 px-3 bg-zinc-800 hover:bg-emerald-600 text-white text-xs font-bold rounded-lg"
                >
                  فتح التحضير
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. إحصائيات الحضور (Attendance Statistics)
 * ============================================================================ */
export function POSStatsView({ players, attendance }: SharedPOSProps) {
  const totalRecords = attendance.length;
  const present = attendance.filter((a) => a.status === "حاضر").length;
  const late = attendance.filter((a) => a.status === "متأخر").length;
  const absent = attendance.filter((a) => a.status === "غائب").length;
  const overallRate =
    totalRecords > 0 ? Math.round(((present + late) / totalRecords) * 100) : 0;

  const byCategory = useMemo(() => {
    const cats = Array.from(new Set(players.map((p) => p.category).filter(Boolean)));
    return cats.map((cat) => {
      const catPlayerIds = new Set(
        players.filter((p) => p.category === cat).map((p) => Number(p.player_id))
      );
      const recs = attendance.filter((a) => catPlayerIds.has(Number(a.player_id)));
      const pCount = recs.filter(
        (r) => r.status === "حاضر" || r.status === "متأخر"
      ).length;
      const rate = recs.length > 0 ? Math.round((pCount / recs.length) * 100) : 0;
      return { category: cat, total: recs.length, present: pCount, rate };
    });
  }, [players, attendance]);

  const topPlayers = useMemo(() => {
    return players
      .map((p) => {
        const recs = attendance.filter(
          (a) => Number(a.player_id) === Number(p.player_id)
        );
        const pres = recs.filter(
          (r) => r.status === "حاضر" || r.status === "متأخر"
        ).length;
        return { ...p, pres, total: recs.length };
      })
      .sort((a, b) => b.pres - a.pres)
      .slice(0, 6);
  }, [players, attendance]);

  return (
    <div className="space-y-5" dir="rtl">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="bg-zinc-900/50 border-zinc-800/80">
          <CardContent className="p-4">
            <p className="text-xs text-zinc-400 font-bold">نسبة الالتزام العامة</p>
            <p className="text-2xl font-black text-emerald-400 mt-1">{overallRate}%</p>
          </CardContent>
        </Card>
        <Card className="bg-zinc-900/50 border-zinc-800/80">
          <CardContent className="p-4">
            <p className="text-xs text-zinc-400 font-bold">إجمالي الحضور</p>
            <p className="text-2xl font-black text-white mt-1">{present}</p>
          </CardContent>
        </Card>
        <Card className="bg-zinc-900/50 border-zinc-800/80">
          <CardContent className="p-4">
            <p className="text-xs text-zinc-400 font-bold">حالات التأخر</p>
            <p className="text-2xl font-black text-amber-400 mt-1">{late}</p>
          </CardContent>
        </Card>
        <Card className="bg-zinc-900/50 border-zinc-800/80">
          <CardContent className="p-4">
            <p className="text-xs text-zinc-400 font-bold">إجمالي الغياب</p>
            <p className="text-2xl font-black text-rose-400 mt-1">{absent}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="bg-zinc-900/50 border-zinc-800/80">
          <CardHeader>
            <CardTitle className="text-sm font-black text-white">
              نسبة الحضور حسب الفئة
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {byCategory.map((c) => (
              <div key={c.category} className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-zinc-200">{c.category}</span>
                  <span className="text-emerald-400">
                    {c.rate}% ({c.present}/{c.total})
                  </span>
                </div>
                <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{ width: `${c.rate}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="bg-zinc-900/50 border-zinc-800/80">
          <CardHeader>
            <CardTitle className="text-sm font-black text-white flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-400" />
              اللاعبون الأكثر التزاماً بالحضور
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {topPlayers.map((p, idx) => (
              <div
                key={p.player_id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-950/70 border border-zinc-800/70"
              >
                <div className="flex items-center gap-2.5">
                  <span className="h-6 w-6 rounded-full bg-amber-500/15 text-amber-400 text-xs font-black flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <div>
                    <p className="text-xs font-black text-white">{p.name}</p>
                    <p className="text-[10px] text-zinc-400">
                      {p.category} • {p.teamName}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-black text-emerald-400">
                  {p.pres} حصة
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ============================================================================
 * 6. إعدادات النظام (Attendance POS System Settings)
 * ============================================================================ */
export function POSSettingsView({
  posSettings,
  onUpdateSettings,
}: Pick<SharedPOSProps, "posSettings" | "onUpdateSettings">) {
  const toggle = (key: keyof POSSettings) => {
    onUpdateSettings({
      ...posSettings,
      [key]: !posSettings[key],
    });
  };

  return (
    <div className="max-w-2xl space-y-4" dir="rtl">
      <Card className="bg-zinc-900/50 border-zinc-800/80">
        <CardHeader>
          <CardTitle className="text-base font-black text-white flex items-center gap-2">
            <Settings className="h-5 w-5 text-emerald-400" />
            إعدادات نظام تسجيل الحضور (POS)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <div>
                <p className="text-sm font-black text-white">
                  منع تكرار تسجيل اللاعب في الحصة نفسها
                </p>
                <p className="text-xs text-zinc-400">
                  يرفض تلقائياً أي محاولة لتسجيل نفس اللاعب مرتين في الحصة التدريبية الواحدة
                </p>
              </div>
            </div>
            <button
              onClick={() => toggle("preventDuplicates")}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-black transition-all",
                posSettings.preventDuplicates
                  ? "bg-emerald-600 text-white"
                  : "bg-zinc-800 text-zinc-400"
              )}
            >
              {posSettings.preventDuplicates ? "مفعّل" : "معطّل"}
            </button>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80">
            <div className="flex items-center gap-3">
              {posSettings.soundEnabled ? (
                <Volume2 className="h-5 w-5 text-blue-400" />
              ) : (
                <VolumeX className="h-5 w-5 text-zinc-500" />
              )}
              <div>
                <p className="text-sm font-black text-white">التنبيه الصوتي عند المسح</p>
                <p className="text-xs text-zinc-400">
                  إصدار صوت تأكيد عند تسجيل الحضور أو صوت تنبيه عند التكرار/الخطأ
                </p>
              </div>
            </div>
            <button
              onClick={() => toggle("soundEnabled")}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-black transition-all",
                posSettings.soundEnabled
                  ? "bg-emerald-600 text-white"
                  : "bg-zinc-800 text-zinc-400"
              )}
            >
              {posSettings.soundEnabled ? "مفعّل" : "معطّل"}
            </button>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80">
            <div className="flex items-center gap-3">
              <Keyboard className="h-5 w-5 text-amber-400" />
              <div>
                <p className="text-sm font-black text-white">
                  التركيز التلقائي للماسح الضوئي (HID)
                </p>
                <p className="text-xs text-zinc-400">
                  تجهيز حقل الباركود تلقائياً لاستقبال قارئ الليزر الخارجي فور فتح الشاشة
                </p>
              </div>
            </div>
            <button
              onClick={() => toggle("autoFocusScanner")}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-black transition-all",
                posSettings.autoFocusScanner
                  ? "bg-emerald-600 text-white"
                  : "bg-zinc-800 text-zinc-400"
              )}
            >
              {posSettings.autoFocusScanner ? "مفعّل" : "معطّل"}
            </button>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800/80">
            <div className="flex items-center gap-3">
              <Zap className="h-5 w-5 text-purple-400" />
              <div>
                <p className="text-sm font-black text-white">
                  الحالة الافتراضية عند المسح السريع
                </p>
                <p className="text-xs text-zinc-400">
                  تحديد حالة الحضور المسجلة تلقائياً عند قراءة البطاقة
                </p>
              </div>
            </div>
            <select
              value={posSettings.defaultStatus}
              onChange={(e) =>
                onUpdateSettings({
                  ...posSettings,
                  defaultStatus: e.target.value as "حاضر" | "متأخر",
                })
              }
              className="h-9 bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs font-black text-white"
            >
              <option value="حاضر">حاضر</option>
              <option value="متأخر">متأخر</option>
            </select>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
