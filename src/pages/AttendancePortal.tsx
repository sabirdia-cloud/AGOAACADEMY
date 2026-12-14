import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ScanLine,
  Camera,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Users,
  Layers,
  ClipboardList,
  LogOut,
  Volume2,
  VolumeX,
  Search,
  Lock,
  User,
  Calendar,
  Wifi,
  WifiOff,
  ArrowRight,
  RefreshCw,
  ShieldCheck,
  Send,
  Timer,
} from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/services/AuthContext";
import { useAcademy } from "@/services/AcademyContext";
import { supabase } from "@/services/supabaseClient";
import { findPlayerByCode, getPlayerBarcodeValue } from "@/lib/barcode";
import { QRScannerModal } from "@/components/QRScannerModal";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type PortalTab = "live" | "players" | "groups" | "log";

interface PortalPlayer {
  player_id: number;
  name: string;
  phone?: string;
  qr_code?: string;
  registration_number?: string;
  birth_date?: string;
  team_id?: number;
  category: string;
  teamName: string;
  coachName: string;
  barcodeValue: string;
}

/** Play distinct, clear audio feedback for successful check-in vs duplicate/error */
function playAttendanceSound(type: "success" | "error") {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === "success") {
      // Pleasant ascending chime (C6 -> E6 -> G6)
      const notes = [1046.5, 1318.5, 1567.98];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.065);
        gain.gain.setValueAtTime(0.001, now + idx * 0.065);
        gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.065 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.065);
        osc.stop(now + idx * 0.065 + 0.2);
      });
    } else {
      // Distinct double warning/error tone
      const freqs = [240, 175];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.13);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.14);
      });
    }
  } catch {
    // Ignore audio context errors when browser blocks autoplay
  }
}

export function AttendancePortal() {
  const { user, login, logout } = useAuth();
  const { settings } = useAcademy();
  const navigate = useNavigate();

  // Login form state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Portal data state
  const [players, setPlayers] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [coaches, setCoaches] = useState<any[]>([]);
  const [trainings, setTrainings] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // POS UI state
  const [activeTab, setActiveTab] = useState<PortalTab>("live");
  const [selectedDate, setSelectedDate] = useState<string>(
    () => new Date().toISOString().split("T")[0]
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(20 * 60);
  const [reportSent, setReportSent] = useState<boolean>(false);
  const [isSendingReport, setIsSendingReport] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("الكل");
  const [teamFilter, setTeamFilter] = useState("الكل");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [busyPlayerId, setBusyPlayerId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "duplicate" | "error";
    title: string;
    subtitle?: string;
  } | null>(null);

  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const canAccessPortal = user && (user.role === "coach" || user.role === "admin");

  useEffect(() => {
    const updateOnline = () => setIsOffline(!navigator.onLine);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  const loadPortalData = async () => {
    setIsLoading(true);
    try {
      const [pData, tData, cData, trData, attData] = await Promise.all([
        api.getPlayers(),
        api.getTeams(),
        api.getCoaches(),
        api.getTrainings(),
        api.getAttendance(),
      ]);
      setPlayers(pData || []);
      setTeams(tData || []);
      setCoaches(cData || []);
      const sortedTrainings = [...(trData || [])].sort((a, b) =>
        String(b.date || "").localeCompare(String(a.date || ""))
      );
      setTrainings(sortedTrainings);
      setAttendance(attData || []);
    } catch (err) {
      console.error("Failed to load attendance portal data:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!canAccessPortal) return;
    loadPortalData();

    const channel = supabase
      .channel("attendance-portal-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance" }, () => {
        api.getAttendance().then((data) => setAttendance(data || []));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [canAccessPortal]);

  const handlePortalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setIsLoggingIn(true);
    try {
      const cleanUser = username.replace(/\s+/g, "");
      const cleanPass = password.replace(/\s+/g, "");
      const loggedUser = await api.login(cleanUser, cleanPass);
      if (!loggedUser) {
        setLoginError("اسم المستخدم أو كلمة المرور غير صحيحة.");
        if (soundEnabled) playAttendanceSound("error");
        return;
      }
      if (loggedUser.role !== "coach" && loggedUser.role !== "admin") {
        setLoginError("هذا الفضاء مخصص للمدربين والإدارة فقط.");
        if (soundEnabled) playAttendanceSound("error");
        return;
      }
      login(loggedUser);
      if (soundEnabled) playAttendanceSound("success");
    } catch {
      setLoginError("تعذر الاتصال بقاعدة البيانات. حاول مرة أخرى.");
      if (soundEnabled) playAttendanceSound("error");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const enrichedPlayers: PortalPlayer[] = useMemo(() => {
    return players.map((p) => {
      const team = teams.find((t) => Number(t.team_id) === Number(p.team_id));
      const coach = coaches.find((c) => Number(c.coach_id) === Number(team?.coach_id));
      return {
        player_id: Number(p.player_id),
        name: p.name || "لاعب",
        phone: p.phone,
        qr_code: p.qr_code,
        registration_number: p.registration_number,
        birth_date: p.birth_date,
        team_id: p.team_id,
        category: team?.category || p.category || "فئة عامة",
        teamName: team?.team_name || "بدون فوج",
        coachName: coach?.name || "غير معين",
        barcodeValue: getPlayerBarcodeValue(p),
      };
    });
  }, [players, teams, coaches]);

  // Available dates from scheduled trainings + today
  const availableDates = useMemo(() => {
    const today = new Date().toISOString().split("T")[0];
    const set = new Set<string>([today]);
    trainings.forEach((t) => {
      if (t.date) set.add(String(t.date).split("T")[0]);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [trainings]);

  // All trainings matching the selected day
  const dayTrainings = useMemo(() => {
    return trainings.filter(
      (t) => String(t.date || "").split("T")[0] === selectedDate
    );
  }, [trainings, selectedDate]);

  // Attendance map for the selected day (prevents duplicate check-in on the same day)
  const sessionMap = useMemo(() => {
    const m = new Map<number, any>();
    for (const a of attendance) {
      const recDate = String(a.date || "").split("T")[0];
      const trainingForRec = trainings.find(
        (t) => Number(t.training_id) === Number(a.training_id)
      );
      const effectiveDate = recDate || String(trainingForRec?.date || "").split("T")[0];
      if (effectiveDate === selectedDate) {
        m.set(Number(a.player_id), a);
      }
    }
    return m;
  }, [attendance, trainings, selectedDate]);

  // Reset 20-minute timer when changing date
  useEffect(() => {
    setSecondsLeft(20 * 60);
    setReportSent(false);
  }, [selectedDate]);

  const sendReportToAdmin = async (isAuto = false) => {
    if (isSendingReport) return;
    setIsSendingReport(true);
    try {
      const presentList = enrichedPlayers.filter((p) => {
        const st = sessionMap.get(Number(p.player_id))?.status;
        return st === "حاضر" || st === "متأخر";
      });
      const absentList = enrichedPlayers.filter(
        (p) => sessionMap.get(Number(p.player_id))?.status === "غائب"
      );

      // Group summary by Category & Team
      const groupCounts: Record<string, number> = {};
      presentList.forEach((p) => {
        const key = `${p.category} (${p.teamName})`;
        groupCounts[key] = (groupCounts[key] || 0) + 1;
      });
      const breakdownLines = Object.entries(groupCounts)
        .map(([k, count]) => `• ${k}: ${count} حاضر`)
        .join("\n");

      const reportMsg =
        `📋 تقرير حضور يوم ${selectedDate}${isAuto ? " (إرسال تلقائي بعد 20 دقيقة)" : ""}\n` +
        `المسؤول/المدرب: ${user?.name || "غير محدد"}\n` +
        `إجمالي الحاضرين: ${presentList.length}\n` +
        `إجمالي الغائبين: ${absentList.length}\n` +
        (breakdownLines ? `\nالتوزيع حسب الفئة والفوج:\n${breakdownLines}` : "");

      await api.addAcademyNotification({
        recipient_role: "admin",
        title: isAuto
          ? `تقرير حضور تلقائي (${selectedDate}) ⏱️`
          : `تقرير حضور يوم ${selectedDate} 📋`,
        message: reportMsg,
        data: {
          date: selectedDate,
          present_count: presentList.length,
          absent_count: absentList.length,
          coach_name: user?.name,
          auto_sent: isAuto,
        },
        created_at: new Date().toISOString(),
      });

      setReportSent(true);
      if (soundEnabled) playAttendanceSound("success");
      setFeedback({
        type: "success",
        title: isAuto
          ? "تم إرسال التقرير تلقائياً للإدارة (انتهاء مهلة 20 دقيقة)"
          : "تم الانتهاء وإرسال التقرير للإدارة بنجاح",
        subtitle: `الحاضرون: ${presentList.length} • الغائبون: ${absentList.length} • التاريخ: ${selectedDate}`,
      });
    } catch {
      if (soundEnabled) playAttendanceSound("error");
      setFeedback({
        type: "error",
        title: "تعذر إرسال التقرير للإدارة",
        subtitle: "يرجى التحقق من الاتصال والمحاولة مرة أخرى.",
      });
    } finally {
      setIsSendingReport(false);
    }
  };

  // 20-minute automatic countdown while portal is open
  useEffect(() => {
    if (!canAccessPortal || reportSent) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (sessionMap.size > 0 && !reportSent) {
            sendReportToAdmin(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [canAccessPortal, reportSent, sessionMap.size, selectedDate]);

  const handleCheckIn = async (
    player: PortalPlayer,
    status: "حاضر" | "متأخر" | "غائب" = "حاضر"
  ) => {
    const already = sessionMap.get(Number(player.player_id));
    if (already) {
      if (soundEnabled) playAttendanceSound("error");
      setFeedback({
        type: "duplicate",
        title: `مسجل مسبقاً: ${player.name}`,
        subtitle: `تم تسجيل هذا اللاعب بتاريخ ${selectedDate} (${already.status}) ولا يمكن تكراره.`,
      });
      return;
    }

    // Match or auto-create training session for this player's team/category on selectedDate
    let matchedTraining =
      dayTrainings.find((t) => Number(t.team_id) === Number(player.team_id)) ||
      dayTrainings.find((t) => t.category && t.category === player.category) ||
      dayTrainings[0] ||
      null;

    setBusyPlayerId(player.player_id);
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    try {
      if (!matchedTraining) {
        const fallbackTeamId = player.team_id || teams[0]?.team_id;
        if (fallbackTeamId) {
          try {
            const created = await api.addTraining({
              team_id: fallbackTeamId,
              date: selectedDate,
              location: "الملعب الرئيسي",
              start_time: timeStr,
            });
            if (created) {
              matchedTraining = created;
              setTrainings((prev) => [created, ...prev]);
            }
          } catch {
            matchedTraining =
              trainings.find((t) => Number(t.team_id) === Number(player.team_id)) ||
              trainings[0] ||
              null;
          }
        }
      }

      if (!matchedTraining?.training_id) {
        if (soundEnabled) playAttendanceSound("error");
        setFeedback({
          type: "error",
          title: "لا توجد حصة تدريبية مبرمجة",
          subtitle: "يرجى برمجة حصة تدريبية واحدة على الأقل في جدول التدريبات.",
        });
        return;
      }

      await api.addAttendance({
        player_id: player.player_id,
        training_id: matchedTraining.training_id,
        status,
        check_in_time: status === "غائب" ? null : timeStr,
        notes: `بوابة الحضور (${selectedDate})`,
      });
      if (soundEnabled) playAttendanceSound("success");
      setFeedback({
        type: "success",
        title: `تم تسجيل ${player.name} (${status})`,
        subtitle: `${player.category} • ${player.teamName} • ${selectedDate} الساعة ${timeStr}`,
      });
      await api.getAttendance().then((data) => setAttendance(data || []));
    } catch (err: any) {
      if (soundEnabled) playAttendanceSound("error");
      setFeedback({
        type: "error",
        title: `فشل تسجيل ${player.name}`,
        subtitle: err?.message || "تحقق من الاتصال بقاعدة البيانات وحاول مجدداً.",
      });
    } finally {
      setBusyPlayerId(null);
    }
  };

  const handleCodeDetected = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    const found = findPlayerByCode(players, code);
    if (!found) {
      if (soundEnabled) playAttendanceSound("error");
      setFeedback({
        type: "error",
        title: "كود غير معروف",
        subtitle: `لم يتم العثور على أي لاعب بالكود: ${code}`,
      });
      return;
    }
    const enriched = enrichedPlayers.find(
      (p) => Number(p.player_id) === Number(found.player_id)
    );
    if (enriched) {
      await handleCheckIn(enriched, "حاضر");
    }
  };

  const categories = useMemo(
    () => ["الكل", ...Array.from(new Set(enrichedPlayers.map((p) => p.category)))],
    [enrichedPlayers]
  );
  const teamNames = useMemo(
    () => ["الكل", ...Array.from(new Set(enrichedPlayers.map((p) => p.teamName)))],
    [enrichedPlayers]
  );

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedPlayers.filter((p) => {
      if (categoryFilter !== "الكل" && p.category !== categoryFilter) return false;
      if (teamFilter !== "الكل" && p.teamName !== teamFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.phone || "").toLowerCase().includes(q) ||
        p.barcodeValue.toLowerCase().includes(q) ||
        (p.qr_code || "").toLowerCase().includes(q)
      );
    });
  }, [enrichedPlayers, search, categoryFilter, teamFilter]);

  const presentCount = Array.from(sessionMap.values()).filter(
    (a) => a.status === "حاضر" || a.status === "متأخر"
  ).length;
  const absentCount = Array.from(sessionMap.values()).filter(
    (a) => a.status === "غائب"
  ).length;

  /* --------------------------------------------------------------------------
   * LOGIN GATE (Coach / Admin Username & Password)
   * -------------------------------------------------------------------------- */
  if (!canAccessPortal) {
    return (
      <div
        className="min-h-screen bg-zinc-950 text-zinc-50 font-tajawal flex flex-col items-center justify-center p-4"
        dir="rtl"
      >
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-3">
            <div className="mx-auto h-20 w-20 rounded-3xl bg-gradient-to-br from-emerald-500/20 to-zinc-900 border border-emerald-500/30 p-2 flex items-center justify-center shadow-2xl">
              <img
                src={settings?.logo_url || "/academy-badge.png"}
                alt="AGOA"
                className="h-full w-full object-contain"
              />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              بوابة تسجيل الحضور
            </h1>
            <p className="text-sm text-zinc-400">
              تسجيل دخول المدربين والإدارة لفتح شاشة الحضور المباشر لجميع اللاعبين
            </p>
          </div>

          <Card className="bg-zinc-900/70 border-zinc-800 rounded-3xl shadow-2xl">
            <CardContent className="p-6 sm:p-8">
              <form onSubmit={handlePortalLogin} className="space-y-4">
                {loginError && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-black flex items-center gap-2">
                    <XCircle className="h-4 w-4 shrink-0" />
                    <span>{loginError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-black text-zinc-300">
                    اسم المستخدم (المدرب أو المسؤول)
                  </label>
                  <div className="relative">
                    <User className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="أدخل اسم المستخدم..."
                      className="h-12 w-full bg-zinc-950 border border-zinc-800 rounded-2xl pr-10 pl-4 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-black text-zinc-300">
                    الرقم السري
                  </label>
                  <div className="relative">
                    <Lock className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-12 w-full bg-zinc-950 border border-zinc-800 rounded-2xl pr-10 pl-4 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isLoggingIn}
                  className="w-full h-12 rounded-2xl bg-gradient-to-l from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-base shadow-lg shadow-emerald-950/50"
                >
                  {isLoggingIn ? "جاري التحقق..." : "دخول إلى بوابة الحضور"}
                </Button>

                <button
                  type="button"
                  onClick={() => navigate("/landing")}
                  className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-zinc-400 hover:text-white pt-2"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  العودة إلى البوابة الرئيسية
                </button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  /* --------------------------------------------------------------------------
   * SIMPLIFIED PROFESSIONAL POS INTERFACE
   * -------------------------------------------------------------------------- */
  const sessionLogs = attendance
    .filter((a) => {
      const trainingForRec = trainings.find(
        (t) => Number(t.training_id) === Number(a.training_id)
      );
      const effectiveDate = String(a.date || trainingForRec?.date || "").split("T")[0];
      return effectiveDate === selectedDate;
    })
    .slice(0, 60);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 font-tajawal pb-10" dir="rtl">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-zinc-950/90 backdrop-blur-xl border-b border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={settings?.logo_url || "/academy-badge.png"}
              alt="AGOA"
              className="h-10 w-10 rounded-xl object-contain bg-zinc-900 p-1 border border-zinc-800 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-white truncate">
                بوابة تسجيل الحضور المباشر
              </h1>
              <p className="text-[11px] text-emerald-400 font-bold truncate">
                {user.name} • جميع اللاعبين متاحون للتسجيل
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={cn(
                "hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black border",
                isOffline
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
              )}
            >
              {isOffline ? <WifiOff className="h-3 w-3" /> : <Wifi className="h-3 w-3" />}
              {isOffline ? "غير متصل" : "متصل"}
            </span>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setSoundEnabled((s) => !s)}
              className="h-9 px-3 rounded-xl border-zinc-800 bg-zinc-900 text-xs font-bold gap-1.5"
              title="تشغيل/إيقاف الصوت"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <VolumeX className="h-4 w-4 text-zinc-500" />
              )}
              <span className="hidden md:inline">
                {soundEnabled ? "الصوت مفعّل" : "الصوت صامت"}
              </span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={loadPortalData}
              className="h-9 w-9 p-0 rounded-xl border-zinc-800 bg-zinc-900"
              title="تحديث البيانات"
            >
              <RefreshCw className={cn("h-4 w-4 text-zinc-300", isLoading && "animate-spin")} />
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                logout();
                navigate("/attendance-portal");
              }}
              className="h-9 px-3 rounded-xl border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 text-xs font-black gap-1.5"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">خروج</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-4 space-y-4">
        {/* Session Date + Finish/Auto-Send + KPIs Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          <Card className="lg:col-span-6 bg-zinc-900/60 border-zinc-800/80 rounded-2xl">
            <CardContent className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
                  <Calendar className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-black text-zinc-400 mb-1">
                    تاريخ يوم الحصص (متاح لجميع اللاعبين)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="h-9 flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs sm:text-sm font-bold text-white focus:outline-none focus:border-emerald-500"
                    />
                    {availableDates.length > 1 && (
                      <select
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="h-9 bg-zinc-950 border border-zinc-800 rounded-xl px-2 text-xs font-bold text-zinc-300 hidden sm:block"
                      >
                        {availableDates.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
                <Button
                  type="button"
                  disabled={isSendingReport}
                  onClick={() => sendReportToAdmin(false)}
                  className={cn(
                    "h-10 px-4 rounded-xl font-black text-xs gap-1.5 shadow-lg",
                    reportSent
                      ? "bg-emerald-700/80 hover:bg-emerald-700 text-white"
                      : "bg-amber-500 hover:bg-amber-600 text-zinc-950"
                  )}
                >
                  <Send className="h-3.5 w-3.5" />
                  {isSendingReport
                    ? "جاري الإرسال..."
                    : reportSent
                    ? "تم الإرسال (إعادة إرسال)"
                    : "الانتهاء وإرسال التقرير للإدارة"}
                </Button>
                <span className="inline-flex items-center justify-center gap-1 text-[10px] font-bold text-zinc-400">
                  <Timer className="h-3 w-3 text-amber-400" />
                  {reportSent
                    ? "تم إرسال تقرير اليوم للإدارة"
                    : `إرسال تلقائي خلال ${mm}:${ss}`}
                </span>
              </div>
            </CardContent>
          </Card>

          <div className="lg:col-span-6 grid grid-cols-3 gap-2.5">
            <Card className="bg-zinc-900/60 border-zinc-800/80 rounded-2xl">
              <CardContent className="p-3.5 text-center">
                <p className="text-[11px] font-bold text-zinc-400">كل اللاعبين</p>
                <p className="text-xl sm:text-2xl font-black text-white mt-0.5">
                  {enrichedPlayers.length}
                </p>
              </CardContent>
            </Card>
            <Card className="bg-emerald-950/30 border-emerald-500/30 rounded-2xl">
              <CardContent className="p-3.5 text-center">
                <p className="text-[11px] font-bold text-emerald-300">الحاضرون</p>
                <p className="text-xl sm:text-2xl font-black text-emerald-400 mt-0.5">
                  {presentCount}
                </p>
              </CardContent>
            </Card>
            <Card className="bg-rose-950/25 border-rose-500/25 rounded-2xl">
              <CardContent className="p-3.5 text-center">
                <p className="text-[11px] font-bold text-rose-300">الغائبون</p>
                <p className="text-xl sm:text-2xl font-black text-rose-400 mt-0.5">
                  {absentCount}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Simplified 4-Tab Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: "live" as PortalTab, label: "تسجيل الحضور المباشر", icon: ScanLine },
            { id: "players" as PortalTab, label: "قائمة جميع اللاعبين", icon: Users },
            { id: "groups" as PortalTab, label: "الفئات والأفواج", icon: Layers },
            { id: "log" as PortalTab, label: "سجل الحصة", icon: ClipboardList },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black whitespace-nowrap transition-all shrink-0",
                  active
                    ? "bg-emerald-600 text-white shadow-lg shadow-emerald-950/40"
                    : "bg-zinc-900/70 text-zinc-400 hover:text-white border border-zinc-800/80"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Live Feedback Banner */}
        {feedback && (
          <div
            className={cn(
              "p-4 rounded-2xl border flex items-center justify-between gap-3 animate-in fade-in duration-200",
              feedback.type === "success" &&
                "bg-emerald-500/15 border-emerald-500/40 text-emerald-200",
              feedback.type === "duplicate" &&
                "bg-amber-500/15 border-amber-500/40 text-amber-200",
              feedback.type === "error" &&
                "bg-rose-500/15 border-rose-500/40 text-rose-200"
            )}
          >
            <div className="flex items-center gap-3">
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0" />
              ) : feedback.type === "duplicate" ? (
                <AlertTriangle className="h-6 w-6 text-amber-400 shrink-0" />
              ) : (
                <XCircle className="h-6 w-6 text-rose-400 shrink-0" />
              )}
              <div>
                <p className="text-sm sm:text-base font-black">{feedback.title}</p>
                {feedback.subtitle && (
                  <p className="text-xs opacity-90 mt-0.5">{feedback.subtitle}</p>
                )}
              </div>
            </div>
            <ShieldCheck className="h-5 w-5 opacity-60 hidden sm:block" />
          </div>
        )}

        {/* TAB 1: LIVE POS CHECK-IN */}
        {activeTab === "live" && (
          <div className="space-y-4">
            {/* Scanner + Search Bar */}
            <Card className="bg-zinc-900/60 border-zinc-800/80 rounded-2xl">
              <CardContent className="p-4 space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCodeDetected(barcodeInput);
                    setBarcodeInput("");
                    barcodeInputRef.current?.focus();
                  }}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <input
                    ref={barcodeInputRef}
                    type="text"
                    autoFocus
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="امسح بطاقة اللاعب (الباركود أو QR) بالقارئ أو أدخل الكود..."
                    className="h-12 flex-1 bg-zinc-950 border border-zinc-800 rounded-2xl px-4 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      className="h-12 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-black flex-1 sm:flex-none"
                    >
                      تسجيل بالكود
                    </Button>
                    <Button
                      type="button"
                      onClick={() => setIsCameraOpen(true)}
                      className="h-12 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black gap-2 flex-1 sm:flex-none"
                    >
                      <Camera className="h-4 w-4" />
                      فتح الكاميرا
                    </Button>
                  </div>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="relative">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="بحث سريع عن لاعب..."
                      className="h-10 w-full bg-zinc-950 border border-zinc-800 rounded-xl pr-9 pl-3 text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="h-10 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs sm:text-sm text-zinc-200"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        الفئة: {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={teamFilter}
                    onChange={(e) => setTeamFilter(e.target.value)}
                    className="h-10 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs sm:text-sm text-zinc-200"
                  >
                    {teamNames.map((t) => (
                      <option key={t} value={t}>
                        الفوج: {t}
                      </option>
                    ))}
                  </select>
                </div>
              </CardContent>
            </Card>

            {/* One-Screen Player Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredPlayers.map((player) => {
                const rec = sessionMap.get(Number(player.player_id));
                const marked = Boolean(rec);
                const busy = busyPlayerId === player.player_id;

                return (
                  <div
                    key={player.player_id}
                    className={cn(
                      "p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-3",
                      marked
                        ? "bg-emerald-950/25 border-emerald-500/40"
                        : "bg-zinc-900/60 border-zinc-800/80 hover:border-zinc-700"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-black text-white truncate">
                          {player.name}
                        </h3>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {player.category} • {player.teamName}
                        </p>
                        <p className="text-[10px] text-zinc-500 truncate">
                          المدرب: {player.coachName}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-black shrink-0",
                          marked
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-zinc-800 text-zinc-400"
                        )}
                      >
                        {marked ? rec.status : "غير مسجل"}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <Button
                        size="sm"
                        disabled={busy || marked}
                        onClick={() => handleCheckIn(player, "حاضر")}
                        className="h-9 text-xs font-black bg-emerald-600 hover:bg-emerald-700 disabled:opacity-35 text-white rounded-xl"
                      >
                        حاضر
                      </Button>
                      <Button
                        size="sm"
                        disabled={busy || marked}
                        onClick={() => handleCheckIn(player, "متأخر")}
                        className="h-9 text-xs font-black bg-amber-600 hover:bg-amber-700 disabled:opacity-35 text-white rounded-xl"
                      >
                        متأخر
                      </Button>
                      <Button
                        size="sm"
                        disabled={busy || marked}
                        onClick={() => handleCheckIn(player, "غائب")}
                        className="h-9 text-xs font-black bg-rose-600 hover:bg-rose-700 disabled:opacity-35 text-white rounded-xl"
                      >
                        غائب
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: ALL PLAYERS */}
        {activeTab === "players" && (
          <Card className="bg-zinc-900/50 border-zinc-800/80 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-zinc-950 border-b border-zinc-800 text-xs text-zinc-400">
                  <tr>
                    <th className="p-3">اللاعب</th>
                    <th className="p-3">الفئة</th>
                    <th className="p-3">الفوج</th>
                    <th className="p-3">المدرب</th>
                    <th className="p-3">الباركود</th>
                    <th className="p-3">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {filteredPlayers.map((p) => {
                    const st = sessionMap.get(Number(p.player_id))?.status;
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
                            <Button
                              size="sm"
                              onClick={() => handleCheckIn(p, "حاضر")}
                              className="h-7 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-lg"
                            >
                              تسجيل حضور
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* TAB 3: CATEGORIES & GROUPS */}
        {activeTab === "groups" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {teams.map((tm) => {
              const teamPlayers = enrichedPlayers.filter(
                (p) => Number(p.team_id) === Number(tm.team_id)
              );
              const coach = coaches.find(
                (c) => Number(c.coach_id) === Number(tm.coach_id)
              );
              const present = teamPlayers.filter((p) => {
                const st = sessionMap.get(Number(p.player_id))?.status;
                return st === "حاضر" || st === "متأخر";
              }).length;
              const rate =
                teamPlayers.length > 0
                  ? Math.round((present / teamPlayers.length) * 100)
                  : 0;

              return (
                <Card
                  key={tm.team_id}
                  className="bg-zinc-900/60 border-zinc-800/80 rounded-2xl"
                >
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[11px] font-black text-emerald-400">
                          {tm.category || "فئة عامة"}
                        </span>
                        <h3 className="text-base font-black text-white">
                          {tm.team_name}
                        </h3>
                        <p className="text-xs text-zinc-400">
                          المدرب: {coach?.name || "غير معين"}
                        </p>
                      </div>
                      <span className="text-base font-black text-emerald-400">
                        {rate}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${rate}%` }}
                      />
                    </div>
                    <p className="text-xs text-zinc-400">
                      المسجلون: <strong className="text-white">{present}</strong> /{" "}
                      {teamPlayers.length}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* TAB 4: SESSION LOG */}
        {activeTab === "log" && (
          <Card className="bg-zinc-900/50 border-zinc-800/80 rounded-2xl">
            <CardContent className="p-4 space-y-2">
              {sessionLogs.length === 0 ? (
                <p className="text-center text-sm text-zinc-500 py-8">
                  لا توجد سجلات في هذه الحصة بعد.
                </p>
              ) : (
                sessionLogs.map((rec) => {
                  const p = enrichedPlayers.find(
                    (x) => Number(x.player_id) === Number(rec.player_id)
                  );
                  return (
                    <div
                      key={rec.attendance_id}
                      className="flex items-center justify-between p-3 rounded-xl bg-zinc-950/70 border border-zinc-800/70"
                    >
                      <div>
                        <p className="text-sm font-black text-white">
                          {p?.name || `لاعب #${rec.player_id}`}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          {p?.category} • {p?.teamName} • {p?.coachName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full text-xs font-black",
                            rec.status === "حاضر"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : rec.status === "غائب"
                              ? "bg-rose-500/15 text-rose-400"
                              : "bg-amber-500/15 text-amber-400"
                          )}
                        >
                          {rec.status}
                        </span>
                        <span className="text-xs text-zinc-500" dir="ltr">
                          {rec.check_in_time || "--:--"}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        )}
      </main>

      <QRScannerModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onScan={handleCodeDetected}
        players={players}
      />
    </div>
  );
}
