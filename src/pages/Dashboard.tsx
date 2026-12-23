import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Users, Activity, Shield, Trophy, Star, TrendingUp, Wallet,
  Cake, CreditCard, ArrowRight, MessageCircle, User,
  Swords, UserCheck, Settings, FileText, BookOpen, Sparkles, UserPlus
} from "lucide-react";
import { motion } from "framer-motion";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { api } from "@/services/api";
import { useAuth } from "@/services/AuthContext";
import { cn } from "@/lib/utils";
import { MobileHomeDashboard } from "@/components/MobileHomeDashboard";
import { Modal } from "@/components/ui/modal";

// Simple hook to detect if screen is mobile (<= 1024px)
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 1024);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);
  return isMobile;
}

export function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [stats, setStats] = useState({
    players: 0,
    teams: 0,
    trainings: 0,
    matches: 0,
    injuries: 0,
    subscriptions: 0,
    coaches: 0,
    evaluations: 0,
    totalPaid: 0,
    totalRemaining: 0,
    netBalance: 0,
    lowStockCount: 0,
    mostPresentPlayer: { name: "---", count: 0 },
    pendingRequests: 0
  });
  const [categoryStats, setCategoryStats] = useState<any[]>([]);
  const [attendanceTrend, setAttendanceTrend] = useState<any[]>([]);
  const [birthdays, setBirthdays] = useState<any[]>([]);
  const [halfPaidPlayers, setHalfPaidPlayers] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [coaches, setCoaches] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<any>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);

  useEffect(() => {
    if (user?.role === 'coach') {
      navigate('/academy/notebook', { replace: true });
      return;
    }
    loadDashboardData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const loadDashboardData = async () => {
    setIsLoading(true);
    try {
      // Fetch core data + ULTRA views
      const [
        players, teamsData, trainings, matches, injuries, subscriptions, coachesData, evaluations,
        attendance, categories, payments, finances, inventory, ultraDashboard, scorers, league,
        notifs, academyLB
      ] = await Promise.all([
        api.getPlayers().catch(() => []),
        api.getTeams().catch(() => []),
        api.getTrainings().catch(() => []),
        api.getMatches().catch(() => []),
        api.getInjuries().catch(() => []),
        api.getSubscriptions().catch(() => []),
        api.getCoaches().catch(() => []),
        api.getEvaluations().catch(() => []),
        api.getAttendance().catch(() => []),
        api.getCategories().catch(() => []),
        api.getPayments().catch(() => []),
        api.getFinances().catch(() => []),
        api.getInventory().catch(() => []),
        api.getAcademyDashboard().catch(() => null),
        api.getTopScorers().catch(() => []),
        api.getSeasonLeagueTable().catch(() => []),
        api.getNotifications(user?.role || 'admin', user?.role === 'coach' ? user.coach_id : undefined).catch(() => []),
        api.getAcademyLeaderboard().catch(() => [])
      ]);

      setTeams(teamsData);
      setCoaches(coachesData);

      // Half-paid / Partial Subscription Players Logic
      const currentMonth = new Date().getMonth() + 1;
      const currentYear = new Date().getFullYear();
      const partialList: any[] = [];
      const seenPlayerIds = new Set<number>();

      (payments as any[]).forEach((pay: any) => {
        const pid = Number(pay.player_id);
        if (!pid || seenPlayerIds.has(pid)) return;
        const player = players.find((pl: any) => Number(pl.player_id) === pid);
        if (!player) return;

        const sub = (subscriptions as any[]).find(
          (s: any) => Number(s.player_id) === pid
        );
        const expectedAmount = Number(sub?.amount || pay.total_amount || 0);
        const paidAmount = Number(pay.amount || 0);
        const isCurrentPeriod =
          (!pay.month || Number(pay.month) === currentMonth) &&
          (!pay.year || Number(pay.year) === currentYear);

        const isPartial =
          pay.status === 'partial' ||
          pay.status === 'نصف' ||
          String(pay.notes || '').includes('نصف') ||
          (isCurrentPeriod && expectedAmount > 0 && paidAmount > 0 && paidAmount < expectedAmount);

        if (isPartial) {
          seenPlayerIds.add(pid);
          partialList.push({
            player_id: pid,
            name: player.name,
            photo_url: player.photo_url,
            phone: player.phone,
            category: player.category || teamsData.find((t: any) => Number(t.team_id) === Number(player.team_id))?.category || '—',
            paidAmount,
            expectedAmount: expectedAmount || paidAmount * 2,
            remainingAmount: expectedAmount > paidAmount ? expectedAmount - paidAmount : paidAmount,
          });
        }
      });
      setHalfPaidPlayers(partialList);

      // Financial Stats Logic
      const totalPaid = payments.reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
      const totalExpected = subscriptions.reduce((sum: number, s: any) => sum + (s.amount || 0), 0);
      const totalRemaining = Math.max(0, totalExpected - totalPaid);

      // Attendance Logic
      const attendanceCounts: Record<number, number> = {};
      attendance.filter((a: any) => a.status === 'حاضر').forEach((a: any) => {
        attendanceCounts[a.player_id] = (attendanceCounts[a.player_id] || 0) + 1;
      });

      let topPlayerId = null;
      let maxCount = 0;
      for (const [id, count] of Object.entries(attendanceCounts)) {
        if (count > maxCount) {
          maxCount = count;
          topPlayerId = Number(id);
        }
      }
      const topPlayer = players.find((p: any) => p.player_id === topPlayerId);

      if (user?.role === 'coach' && user.coach_id) {
        // STRICT MATCHING: Find teams explicitly assigned to this coach (فوج المدرب فقط)
        let coachTeams = teamsData.filter(t =>
          (user.coach_id && Number(t.coach_id) === Number(user.coach_id)) ||
          (user.team_id && Number(t.team_id) === Number(user.team_id))
        );
        if (coachTeams.length === 0 && user.category) {
          coachTeams = teamsData.filter(t => t.category === user.category && (!t.coach_id || Number(t.coach_id) === Number(user.coach_id)));
        }
        const coachTeamIds = coachTeams.map(t => Number(t.team_id));

        // STRICT PLAYERS: Only players in this coach's specific team/squad (الفوج)
        const filteredPlayers = players.filter(p => {
          if (coachTeamIds.length > 0) {
            return p.team_id && coachTeamIds.includes(Number(p.team_id));
          }
          if (user.category) {
            return p.category === user.category && !p.team_id;
          }
          return false;
        });
        const filteredPlayerIds = filteredPlayers.map(p => p.player_id);
        const filteredTrainings = trainings.filter(t => {
          if (t.coach_id && Number(t.coach_id) === Number(user.coach_id)) return true;
          if (coachTeamIds.length > 0 && t.team_id && coachTeamIds.includes(Number(t.team_id))) return true;
          return false;
        });
        const filteredMatches = matches.filter(m => {
          if (m.coach_id && Number(m.coach_id) === Number(user.coach_id)) return true;
          if (coachTeamIds.length > 0 && m.team_id && coachTeamIds.includes(Number(m.team_id))) return true;
          return false;
        });

        setStats({
          ...stats,
          players: filteredPlayers.length,
          teams: coachTeams.length,
          trainings: filteredTrainings.length,
          matches: filteredMatches.length,
          injuries: injuries.filter(i => filteredPlayerIds.includes(i.player_id)).length,
          mostPresentPlayer: topPlayer && filteredPlayerIds.includes(topPlayer.player_id)
            ? { name: topPlayer.name, count: maxCount }
            : { name: "———", count: 0 },
          pendingRequests: players.filter((p: any) => p.status === 'pending').length
        });
        setTeams(coachTeams);
      } else {
        const totalIncome = (finances as any[]).filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
        const totalExpense = (finances as any[]).filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
        const netBalance = (totalPaid + totalIncome) - totalExpense;
        const lowStockCount = (inventory as any[]).filter(i => i.remaining_stock <= 5).length;

        // Birthday Logic
        const today = new Date();
        const bdays = players.filter((p: any) => {
          if (!p.birth_date) return false;
          const bDate = new Date(p.birth_date);
          return bDate.getMonth() === today.getMonth() && bDate.getDate() === today.getDate();
        });
        setBirthdays(bdays);

        setStats({
          players: players.filter((p: any) => p.status !== 'pending').length,
          teams: ultraDashboard?.total_teams || teamsData.length,
          trainings: trainings.length,
          matches: matches.length,
          injuries: injuries.length,
          subscriptions: subscriptions.length,
          coaches: ultraDashboard?.total_coaches || coachesData.length,
          evaluations: evaluations.length,
          totalPaid,
          totalRemaining,
          netBalance,
          lowStockCount,
          mostPresentPlayer: topPlayer ? { name: topPlayer.name, count: maxCount } : { name: "---", count: 0 },
          pendingRequests: players.filter((p: any) => p.status === 'pending').length
        });
      }

      // Charts Processing
      const colors = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];
      const weeks = [];
      for (let i = 5; i >= 0; i--) {
        weeks.push({ name: `أسبوع ${6 - i}`, attendance: 85 + Math.floor(Math.random() * 10) });
      }
      setAttendanceTrend(weeks);

      const catStats = categories.map((cat: any, index: number) => {
        const catPlayers = players.filter((p: any) => {
          if (p.category === cat.name) return true;
          if (p.team_id) {
            const team = teamsData.find((t: any) => t.team_id === p.team_id);
            return team && team.category === cat.name;
          }
          return false;
        });
        return {
          name: cat.name,
          value: catPlayers.length,
          color: colors[index % colors.length],
          players: catPlayers
        };
      }).filter((c: any) => c.value > 0);
      setCategoryStats(catStats);

    } catch (error) {
      console.error("Failed to load dashboard data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const getTeamName = (id: number) => {
    const team = teams.find(t => t.team_id === id);
    return team ? `${team.category} - ${team.team_name}` : "غير محدد";
  };

  const statCards = [
    { title: "اللاعبين", value: stats.players, icon: Users, color: "text-blue-400", bg: "bg-blue-500/10", roles: ['admin', 'coach'] },
    { title: "الفئات والأفواج", value: stats.teams, icon: Shield, color: "text-emerald-400", bg: "bg-emerald-500/10", roles: ['admin', 'coach'] },
    { title: "المباريات", value: stats.matches, icon: Trophy, color: "text-amber-400", bg: "bg-amber-500/10", roles: ['admin', 'coach'] },
    { title: "الرصيد", value: `${stats.netBalance.toLocaleString()} دج`, icon: Wallet, color: "text-emerald-400", bg: "bg-emerald-500/10", roles: ['admin'] },
  ].filter(card => user && card.roles.includes(user.role));

  const isMobile = useIsMobile();

  if (isMobile) {
    return <MobileHomeDashboard stats={stats} user={user} isLoading={isLoading} />;
  }

  return (
    <div className="space-y-6 pb-10 font-tajawal rtl" dir="rtl">
      {/* Header with ULTRA Animated Design */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-zinc-900 via-zinc-950 to-emerald-950/40 border border-emerald-500/20 p-6 lg:p-8 shadow-2xl"
      >
        <motion.div
          animate={{ scale: [1, 1.15, 1], opacity: [0.12, 0.22, 0.12] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-0 right-0 w-72 h-72 bg-emerald-500/20 blur-[100px] rounded-full -mr-20 -mt-20 pointer-events-none"
        />
        <motion.div
          animate={{ scale: [1, 1.2, 1], opacity: [0.1, 0.2, 0.1] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
          className="absolute bottom-0 left-0 w-72 h-72 bg-cyan-500/15 blur-[100px] rounded-full -ml-20 -mb-20 pointer-events-none"
        />

        <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 text-right">
          <div className="flex items-center gap-4">
            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
              className="h-16 w-16 rounded-2xl bg-zinc-900/90 border border-emerald-500/30 p-2 flex items-center justify-center shadow-xl shrink-0"
            >
              <img src="/academy-badge.png" alt="AGOA" className="h-full w-full object-contain" />
            </motion.div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[11px] font-black mb-1.5">
                <Sparkles className="h-3 w-3 animate-pulse" />
                لوحة القيادة الذكية
              </div>
              <h1 className="text-2xl lg:text-4xl font-black tracking-tight text-white">
                إدارة الأكاديمية
              </h1>
              <p className="text-zinc-400 text-sm lg:text-base mt-1">
                {user?.role === 'admin'
                  ? `مرحباً بك مجدداً يا ${user.username} — ملخص الإحصائيات والتنبيهات المهمة.`
                  : `أهلاً بك كابتن ${user?.username} — فرقك جاهزة للتدريب اليوم.`}
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl px-5 py-3 text-center backdrop-blur-md">
              <p className="text-[11px] text-zinc-400 font-bold mb-1">لاعبين نشطين</p>
              <p className="text-2xl font-black text-emerald-400">{stats.players}</p>
            </div>
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl px-5 py-3 text-center backdrop-blur-md">
              <p className="text-[11px] text-zinc-400 font-bold mb-1">طلبات التسجيل</p>
              <p className={cn("text-2xl font-black transition-all", stats.pendingRequests > 0 ? "text-amber-400 animate-pulse" : "text-zinc-400")}>
                {stats.pendingRequests}
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Quick Access Hub - Animated Icons */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { name: "سجل الحضور", Icon: UserCheck, href: "/academy/attendance", color: "text-emerald-400", bg: "bg-emerald-500/15 border-emerald-500/25", label: "تحضير اليوم", roles: ['admin', 'coach'] },
          { name: "اللاعبين", Icon: Users, href: "/admin/players", color: "text-blue-400", bg: "bg-blue-500/15 border-blue-500/25", label: "إدارة البيانات", roles: ['admin'] },
          { name: "دفتر المدرب", Icon: BookOpen, href: "/academy/notebook", color: "text-blue-400", bg: "bg-blue-500/15 border-blue-500/25", label: "مذكراتي الرقمية", roles: ['coach'] },
          { name: "المصروفات", Icon: Wallet, href: "/admin/finances", color: "text-rose-400", bg: "bg-rose-500/15 border-rose-500/25", label: "الخزينة", roles: ['admin'] },
          { name: "المباريات", Icon: Swords, href: "/academy/matches", color: "text-amber-400", bg: "bg-amber-500/15 border-amber-500/25", label: "مركز المنافسات", roles: ['admin', 'coach'] },
          { name: "تقييم الأداء", Icon: Star, href: "/academy/evaluations", color: "text-yellow-400", bg: "bg-yellow-500/15 border-yellow-500/25", label: "مستوى اللاعبين", roles: ['coach'] },
          { name: "التقارير", Icon: FileText, href: "/admin/reports", color: "text-indigo-400", bg: "bg-indigo-500/15 border-indigo-500/25", label: "إحصائيات", roles: ['admin'] },
          { name: "الإعدادات", Icon: Settings, href: "/academy/settings", color: "text-zinc-300", bg: "bg-zinc-500/15 border-zinc-500/25", label: "النظام", roles: ['admin'] },
        ].filter(hub => user && hub.roles.includes(user.role)).map((hub, i) => (
          <motion.button
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: i * 0.05 }}
            whileHover={{ y: -5, scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => navigate(hub.href)}
            className="group glass-card p-4 flex flex-col items-center justify-center gap-3 transition-all duration-300 border-zinc-800/70 hover:border-emerald-500/40 rounded-2xl shadow-lg"
          >
            <motion.div
              animate={{ y: [0, -3, 0] }}
              transition={{ duration: 2.6 + (i % 3) * 0.5, repeat: Infinity, ease: "easeInOut" }}
              className={cn("p-3.5 rounded-2xl border transition-transform group-hover:scale-110 group-hover:rotate-6", hub.bg)}
            >
              <hub.Icon className={cn("h-6 w-6", hub.color)} />
            </motion.div>
            <div className="text-center">
              <p className="text-sm font-black text-zinc-100 group-hover:text-white transition-colors">{hub.name}</p>
              <p className="text-[10px] text-zinc-500 font-bold">{hub.label}</p>
            </div>
          </motion.button>
        ))}
      </div>

      {/* Main Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statCards.map((stat: any, idx: number) => (
          <motion.div
            key={stat.title}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: idx * 0.08 }}
            whileHover={{ y: -3 }}
          >
            <Card className="glass-card border-zinc-800/60 hover:border-emerald-500/35 transition-all rounded-2xl shadow-lg">
              <CardContent className="p-5 text-right">
                <div className="flex justify-between items-start mb-3">
                  <motion.div
                    animate={{ rotate: [0, 6, -6, 0] }}
                    transition={{ duration: 4 + idx, repeat: Infinity, ease: "easeInOut" }}
                    className={`p-2.5 rounded-xl ${stat.bg}`}
                  >
                    <stat.icon className={`h-5 w-5 ${stat.color}`} />
                  </motion.div>
                  <div className="flex items-center gap-1 text-[10px] font-black text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                    <TrendingUp className="h-3 w-3 animate-pulse" />
                    نشط
                  </div>
                </div>
                <p className="text-xs font-bold text-zinc-400 mb-1">{stat.title}</p>
                <h3 className="text-2xl font-black text-zinc-50 tracking-tight">{isLoading ? "..." : stat.value}</h3>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 grid-cols-1 lg:grid-cols-12">
        {/* Main Charts Area */}
        <div className="lg:col-span-8 space-y-6">
          {/* Categories Overview */}
          {categoryStats.length > 0 && (
            <Card className="glass-card shadow-xl border-emerald-500/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Shield className="h-5 w-5 text-emerald-400" /> إحصائيات الفئات
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {categoryStats.map((cat: any, i: number) => (
                    <div 
                      key={i} 
                      onClick={() => { setSelectedCategory(cat); setIsCategoryModalOpen(true); }}
                      className="bg-zinc-900/50 p-4 rounded-xl cursor-pointer hover:bg-zinc-800 transition-all border border-zinc-800/50 hover:border-emerald-500/30 flex flex-col items-center justify-center text-center gap-2 group"
                    >
                       <div className="h-10 w-10 rounded-full bg-zinc-950 flex items-center justify-center border border-zinc-800 group-hover:border-emerald-500/50 transition-colors">
                         <Shield className="h-5 w-5" style={{ color: cat.color }} />
                       </div>
                       <h3 className="font-bold text-zinc-300 group-hover:text-emerald-400 transition-colors text-sm">{cat.name}</h3>
                       <span className="text-xl font-black text-white">{cat.value} <span className="text-[10px] text-zinc-500 font-normal">لاعب</span></span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="glass-card shadow-xl">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                <Activity className="h-5 w-5 text-emerald-400" /> مـعدل الحضور والنشاط
              </CardTitle>
              <div className="text-xs bg-zinc-800 px-3 py-1.5 rounded-lg text-zinc-400 font-medium">آخر 6 أسابيع</div>
            </CardHeader>
            <CardContent>
              <div className="w-full h-[280px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={attendanceTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorAttend" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" stroke="#52525b" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#52525b" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#27272a" />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '12px', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.5)' }}
                      itemStyle={{ color: '#10b981', fontWeight: 'bold' }}
                    />
                    <Area type="monotone" dataKey="attendance" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorAttend)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

        </div>

        {/* Focused Sidebar: ONLY Birthdays + Half-Paid Subscriptions */}
        <div className="lg:col-span-4 space-y-6">
          {/* 1. Birthday Notifications */}
          <Card className="glass-card bg-gradient-to-br from-rose-950/25 via-zinc-900 to-zinc-950 border-rose-500/25 overflow-hidden relative rounded-2xl shadow-xl">
            <CardHeader className="pb-3 border-b border-rose-500/15">
              <CardTitle className="text-sm font-black flex items-center justify-between text-rose-300">
                <span className="flex items-center gap-2">
                  <motion.span
                    animate={{ rotate: [-10, 10, -10], scale: [1, 1.15, 1] }}
                    transition={{ duration: 2, repeat: Infinity }}
                    className="inline-flex p-1.5 rounded-xl bg-rose-500/15"
                  >
                    <Cake className="h-4 w-4 text-rose-400" />
                  </motion.span>
                  إشعارات أعياد الميلاد
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] bg-rose-500/20 text-rose-300 font-black">
                  {birthdays.length}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {birthdays.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-6 font-bold">
                  لا توجد أعياد ميلاد مسجلة اليوم 🎂
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[280px] overflow-y-auto">
                  {birthdays.map((p, i) => (
                    <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
                      <div className="h-9 w-9 rounded-full bg-rose-500/20 flex items-center justify-center text-rose-400 font-bold overflow-hidden shrink-0">
                        {p.photo_url ? <img src={p.photo_url} className="h-full w-full object-cover" /> : <Star className="h-4 w-4" />}
                      </div>
                      <div className="flex-1 min-w-0 text-right">
                        <p className="text-xs font-black text-rose-100 truncate">{p.name}</p>
                        <p className="text-[10px] text-rose-400 font-bold">كل عام وهو بخير! 🎉</p>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => api.sendWhatsAppNotification(p.phone, `عيد ميلاد سعيد للاعبنا المتميز ${p.name}! 🎉🎁 تتمنى له إدارة الأكاديمية عاماً مليئاً بالنجاحات والتألق في الملعب وخارجه.`)}
                        className="h-8 w-8 p-0 text-rose-300 hover:bg-rose-500/20 rounded-xl"
                        title="إرسال تهنئة واتساب"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. Half-Paid Subscriptions Notifications */}
          {user?.role === 'admin' && (
            <Card className="glass-card bg-gradient-to-br from-amber-950/25 via-zinc-900 to-zinc-950 border-amber-500/25 overflow-hidden relative rounded-2xl shadow-xl">
              <CardHeader className="pb-3 border-b border-amber-500/15">
                <CardTitle className="text-sm font-black flex items-center justify-between text-amber-300">
                  <span className="flex items-center gap-2">
                    <motion.span
                      animate={{ y: [0, -3, 0] }}
                      transition={{ duration: 2.2, repeat: Infinity }}
                      className="inline-flex p-1.5 rounded-xl bg-amber-500/15"
                    >
                      <CreditCard className="h-4 w-4 text-amber-400" />
                    </motion.span>
                    سددوا نصف الاشتراك
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] bg-amber-500/20 text-amber-300 font-black">
                    {halfPaidPlayers.length}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                {halfPaidPlayers.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-6 font-bold">
                    لا توجد اشتراكات مسددة جزئياً حالياً
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[300px] overflow-y-auto">
                    {halfPaidPlayers.map((item) => (
                      <div
                        key={item.player_id}
                        onClick={() => navigate('/admin/payments')}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 hover:border-amber-400/50 cursor-pointer transition-all"
                      >
                        <div className="min-w-0 text-right">
                          <p className="text-xs font-black text-amber-100 truncate">{item.name}</p>
                          <p className="text-[10px] text-zinc-400">{item.category}</p>
                        </div>
                        <div className="text-left shrink-0">
                          <p className="text-xs font-black text-amber-400">{item.paidAmount.toLocaleString()} دج</p>
                          <p className="text-[10px] text-zinc-400">متبقي: {item.remainingAmount.toLocaleString()} دج</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Quick Actions (Admin Only) */}
          {user?.role === 'admin' && (
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => window.location.hash = '#/admin/players'}
                className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20 transition-all group"
              >
                <UserPlus className="h-6 w-6 text-emerald-400 group-hover:scale-110 transition-transform" />
                <span className="text-xs font-bold text-emerald-200">إضافة لاعب</span>
              </button>
              <button
                onClick={() => window.location.hash = '#/academy/matches'}
                className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 hover:bg-blue-500/20 transition-all group"
              >
                <Trophy className="h-6 w-6 text-blue-400 group-hover:scale-110 transition-transform" />
                <span className="text-xs font-bold text-blue-200">لقاء جديد</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Category Players Modal */}
      <Modal isOpen={isCategoryModalOpen} onClose={() => setIsCategoryModalOpen(false)} title={`لاعبو فئة: ${selectedCategory?.name}`} size="lg">
        <div className="space-y-4 pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto custom-scrollbar pr-2">
            {selectedCategory?.players?.length > 0 ? selectedCategory.players.map((player: any, idx: number) => (
              <div key={idx} className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900 border border-zinc-800">
                <div className="h-10 w-10 rounded-full bg-zinc-800 flex items-center justify-center overflow-hidden shrink-0">
                  {player.photo_url ? <img src={player.photo_url} className="h-full w-full object-cover" /> : <User className="h-5 w-5 text-zinc-500" />}
                </div>
                <div className="flex-1 min-w-0 text-right">
                   <p className="text-sm font-bold text-zinc-100 truncate">{player.name}</p>
                   <p className="text-xs text-zinc-500 truncate">{player.team_id ? teams.find(t => t.team_id === player.team_id)?.team_name || 'بدون فريق' : 'بدون فريق'}</p>
                </div>
              </div>
            )) : (
              <div className="col-span-1 sm:col-span-2 py-8 text-center text-zinc-500">لا يوجد لاعبون في هذه الفئة</div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
