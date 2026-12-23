import React, { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/services/AuthContext";
import { api } from "@/services/api";
import { Button } from "@/components/ui/button";
import { 
  UserPlus, LogIn, Trophy, Shield, Star, Users, 
  ChevronRight, ArrowLeft, Heart, Target, ClipboardCheck, ScanLine
} from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { supabase } from "@/services/supabaseClient";

const HERO_PHRASES = [
    "الاحتراف الرقمي في التكوين",
    "تسجيل الحضور الذكي بالباركود و QR",
    "إدارة شاملة للمدربين والمنافسات",
    "متابعة دقيقة لتطور المواهب الصاعدة",
];

function AnimatedCounter({ target, suffix = "+" }: { target: number; suffix?: string }) {
    const [display, setDisplay] = useState(0);

    useEffect(() => {
        let rafId: number;
        const duration = 1400;
        const start = performance.now();

        const step = (now: number) => {
            const progress = Math.min((now - start) / duration, 1);
            const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
            setDisplay(Math.round(eased * target));
            if (progress < 1) {
                rafId = requestAnimationFrame(step);
            }
        };

        rafId = requestAnimationFrame(step);
        return () => cancelAnimationFrame(rafId);
    }, [target]);

    return (
        <span className="tabular-nums">
            {display.toLocaleString()}
            {suffix}
        </span>
    );
}

function TypewriterHeadline() {
    const [phraseIndex, setPhraseIndex] = useState(0);
    const [charCount, setCharCount] = useState(0);
    const [isDeleting, setIsDeleting] = useState(false);

    useEffect(() => {
        const current = HERO_PHRASES[phraseIndex];
        let timeout: ReturnType<typeof setTimeout>;

        if (!isDeleting && charCount < current.length) {
            timeout = setTimeout(() => setCharCount((c) => c + 1), 55);
        } else if (!isDeleting && charCount === current.length) {
            timeout = setTimeout(() => setIsDeleting(true), 1800);
        } else if (isDeleting && charCount > 0) {
            timeout = setTimeout(() => setCharCount((c) => c - 1), 30);
        } else {
            setIsDeleting(false);
            setPhraseIndex((i) => (i + 1) % HERO_PHRASES.length);
        }

        return () => clearTimeout(timeout);
    }, [charCount, isDeleting, phraseIndex]);

    const visibleText = HERO_PHRASES[phraseIndex].slice(0, charCount);

    return (
        <span className="inline-flex items-center text-transparent bg-clip-text bg-gradient-to-l from-emerald-400 via-cyan-300 to-blue-400">
            {visibleText}
            <span className="inline-block w-[3px] h-[0.9em] bg-emerald-400 mr-1.5 animate-pulse rounded-full" />
        </span>
    );
}

export function LandingPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [academySettings, setAcademySettings] = useState<any>(null);
    const [liveCounts, setLiveCounts] = useState({
        players: 200,
        coaches: 8,
        teams: 6,
        trainings: 45,
    });
    const bgImage = "/Users/saber/.gemini/antigravity/brain/964e35c1-af49-441f-a9b4-e0e7c0fa49f4/academy_landing_bg_1778854465098.png";

    useEffect(() => {
        const fetchSettingsAndStats = async () => {
            try {
                const [settings, pRes, cRes, tRes, trRes] = await Promise.all([
                    api.getAcademySettings().catch(() => null),
                    supabase.from('players').select('*', { count: 'exact', head: true }),
                    supabase.from('coaches').select('*', { count: 'exact', head: true }),
                    supabase.from('teams').select('*', { count: 'exact', head: true }),
                    supabase.from('training').select('*', { count: 'exact', head: true }),
                ]);
                if (settings) setAcademySettings(settings);
                setLiveCounts({
                    players: pRes.count && pRes.count > 0 ? pRes.count : 200,
                    coaches: cRes.count && cRes.count > 0 ? cRes.count : 8,
                    teams: tRes.count && tRes.count > 0 ? tRes.count : 6,
                    trainings: trRes.count && trRes.count > 0 ? trRes.count : 45,
                });
            } catch (error) {
                console.error("Failed to load landing data:", error);
            }
        };
        fetchSettingsAndStats();
    }, []);

    const portals = [
        {
            id: 'parent',
            title: 'بوابة أولياء الأمور',
            subtitle: 'Parent Portal',
            desc: 'تابع تطور أبنائك، الحضور، والمدفوعات في مكان واحد.',
            icon: Heart,
            color: 'from-blue-500 to-indigo-600',
            path: '/login/parent',
            btnText: 'دخول الأولياء',
            secondaryBtn: { text: 'فتح حساب جديد', path: '/parent-signup' }
        },
        {
            id: 'coach',
            title: 'فضاء الطاقم الفني',
            subtitle: 'Coaching Staff',
            desc: 'إدارة التدريبات، تسجيل الحضور، وإعداد التقارير البيداغوجية.',
            icon: Target,
            color: 'from-emerald-500 to-teal-600',
            path: '/login/coach',
            btnText: 'دخول المدربين',
        },
        {
            id: 'admin',
            title: 'إدارة الأكاديمية',
            subtitle: 'Management',
            desc: 'التحكم الكامل في اللاعبين، الاشتراكات، والتقارير المالية.',
            icon: Shield,
            color: 'from-amber-500 to-orange-600',
            path: '/login/admin',
            btnText: 'دخول المسؤولين',
        },
        {
            id: 'attendance-portal',
            title: 'فضاء تسجيل حضور اللاعبين',
            subtitle: 'Attendance POS',
            desc: 'دخول كل مدرب لتسجيل حضور جميع اللاعبين بالباركود أو QR من شاشة واحدة.',
            icon: ScanLine,
            color: 'from-cyan-500 to-emerald-600',
            path: '/attendance-portal',
            btnText: 'دخول فضاء الحضور',
        }
    ];

    return (
        <div className="min-h-screen bg-zinc-950 font-tajawal rtl overflow-x-hidden selection:bg-emerald-500/30" dir="rtl">
            {/* Background Layer */}
            <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
                <img 
                    src={bgImage} 
                    alt="Background" 
                    className="w-full h-full object-cover opacity-35 scale-105 animate-pulse-slow"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/85 to-zinc-950/40"></div>
                <motion.div
                    animate={{ x: [0, 40, 0], y: [0, -30, 0], opacity: [0.18, 0.3, 0.18] }}
                    transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute top-16 right-1/4 w-96 h-96 rounded-full bg-emerald-500/20 blur-3xl"
                />
                <motion.div
                    animate={{ x: [0, -40, 0], y: [0, 30, 0], opacity: [0.15, 0.25, 0.15] }}
                    transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute bottom-20 left-1/4 w-96 h-96 rounded-full bg-cyan-500/20 blur-3xl"
                />
            </div>

            <div className="relative z-10 container mx-auto px-4 py-12 flex flex-col min-h-screen">
                {/* Header */}
                <header className="flex justify-between items-center mb-20 animate-in fade-in slide-in-from-top-4 duration-700">
                    <div className="flex items-center gap-4">
                        <div className="h-16 w-16 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 p-2 flex items-center justify-center shadow-2xl">
                             {academySettings?.logo_url ? (
                                <img src={academySettings.logo_url} alt="Logo" className="h-full w-full object-contain" />
                            ) : (
                                <Trophy className="h-8 w-8 text-emerald-500" />
                            )}
                        </div>
                        <div>
                            <h1 className="text-xl font-black text-white leading-none mb-1">{academySettings?.name || "أكاديمية كرة القدم"}</h1>
                            <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest">Digital Excellence in Sports</p>
                        </div>
                    </div>
                    {user && (
                        <Button 
                            onClick={() => navigate(user.role === 'parent' ? '/parent-dashboard' : (user.role === 'coach' ? '/academy/notebook' : '/dashboard'))}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl h-12 px-6 shadow-xl shadow-emerald-950/20"
                        >
                            لوحة التحكم
                        </Button>
                    )}
                </header>

                {/* Hero Section */}
                <main className="flex-1 flex flex-col justify-center items-center text-center mb-20">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.8 }}
                        className="max-w-3xl space-y-6"
                    >
                        <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-black uppercase tracking-widest mb-2">
                            <Star size={14} fill="currentColor" className="animate-spin" style={{ animationDuration: '8s' }} /> مستقبل كرة القدم يبدأ هنا
                        </span>
                        <h2 className="text-4xl sm:text-5xl md:text-6xl font-black text-white leading-tight">
                            بوابتكم نحو
                        </h2>
                        <div className="min-h-[3.5rem] sm:min-h-[4.2rem] flex items-center justify-center text-2xl sm:text-4xl md:text-5xl font-black">
                            <TypewriterHeadline />
                        </div>
                        <p className="text-base md:text-xl text-zinc-400 font-medium max-w-2xl mx-auto leading-relaxed">
                            مرحباً بكم في المنصة الشاملة لإدارة الأكاديمية. نظام ذكي يجمع الإدارة والمدربين والأولياء في بيئة رقمية واحدة متكاملة.
                        </p>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 pt-6 max-w-3xl mx-auto">
                            {[
                                { value: liveCounts.players, label: "لاعب مسجل", color: "text-emerald-400", bar: "bg-emerald-500" },
                                { value: liveCounts.coaches, label: "مدرب محترف", color: "text-blue-400", bar: "bg-blue-500" },
                                { value: liveCounts.teams, label: "فئة وفوج", color: "text-amber-400", bar: "bg-amber-500" },
                                { value: liveCounts.trainings, label: "حصة تدريبية", color: "text-cyan-400", bar: "bg-cyan-500" },
                            ].map((stat, i) => (
                                <motion.div
                                    key={stat.label}
                                    initial={{ opacity: 0, y: 16 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.5, delay: 0.15 + i * 0.1 }}
                                    className="p-4 rounded-2xl bg-white/[0.04] backdrop-blur-xl border border-white/10 hover:border-white/20 transition-all group"
                                >
                                    <p className={cn("text-3xl sm:text-4xl font-black transition-transform group-hover:scale-105", stat.color)}>
                                        <AnimatedCounter target={stat.value} />
                                    </p>
                                    <p className="text-[11px] text-zinc-400 font-black mt-1">{stat.label}</p>
                                    <div className={cn("h-1 w-8 mx-auto mt-2.5 rounded-full opacity-40 group-hover:w-14 group-hover:opacity-100 transition-all", stat.bar)} />
                                </motion.div>
                            ))}
                        </div>
                    </motion.div>

                    {/* Portal Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 w-full max-w-7xl mt-16">
                        {portals.map((portal, idx) => (
                            <motion.div
                                key={portal.id}
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ duration: 0.5, delay: idx * 0.1 }}
                                className="group"
                            >
                                <div className="relative h-full bg-white/5 backdrop-blur-2xl border border-white/10 rounded-[2.5rem] p-8 hover:bg-white/10 transition-all duration-500 hover:-translate-y-2 overflow-hidden flex flex-col">
                                    <div className={cn("absolute top-0 right-0 w-32 h-32 opacity-10 rounded-full -mr-16 -mt-16 blur-2xl transition-all group-hover:scale-150 bg-gradient-to-br", portal.color)} />
                                    
                                    <div className="mb-8 relative">
                                        <div className={cn("h-16 w-16 rounded-2xl flex items-center justify-center text-white shadow-2xl transition-transform group-hover:rotate-12 bg-gradient-to-br", portal.color)}>
                                            <portal.icon size={32} />
                                        </div>
                                    </div>

                                    <div className="flex-1 space-y-3 mb-8">
                                        <div className="flex items-center justify-between">
                                            <h3 className="text-2xl font-black text-white">{portal.title}</h3>
                                            <span className="text-[10px] text-zinc-500 font-black uppercase">{portal.subtitle}</span>
                                        </div>
                                        <p className="text-zinc-400 text-sm font-medium leading-relaxed">
                                            {portal.desc}
                                        </p>
                                    </div>

                                    <div className="space-y-3">
                                        <Button
                                            onClick={() => navigate(portal.path)}
                                            className={cn("w-full h-14 rounded-2xl text-white font-black text-lg shadow-xl active:scale-95 transition-all bg-gradient-to-r", portal.color)}
                                        >
                                            {portal.btnText}
                                        </Button>
                                        {portal.secondaryBtn && (
                                            <Button
                                                variant="ghost"
                                                onClick={() => navigate(portal.secondaryBtn.path)}
                                                className="w-full text-zinc-400 hover:text-white hover:bg-white/5 font-bold text-sm"
                                            >
                                                {portal.secondaryBtn.text}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                </main>

                {/* Footer */}
                <footer className="mt-auto pt-10 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-6">
                    <div className="flex items-center gap-6 text-zinc-500">
                        <div className="flex items-center gap-2">
                            <ClipboardCheck size={18} className="text-emerald-500" />
                            <span className="text-xs font-bold">نظام بيداغوجي متكامل</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Users size={18} className="text-blue-500" />
                            <span className="text-xs font-bold">تواصل فعال مع الأولياء</span>
                        </div>
                    </div>
                    
                    <div className="text-center md:text-left">
                        <p className="text-xs font-bold text-zinc-600 uppercase tracking-[0.2em]">
                             &copy; {new Date().getFullYear()} {academySettings?.name} . PROFESSIONAL SPORTS MANAGEMENT
                        </p>
                    </div>
                </footer>
            </div>

            <style>{`
                @keyframes pulse-slow {
                    0%, 100% { opacity: 0.4; transform: scale(1.05); }
                    50% { opacity: 0.5; transform: scale(1.1); }
                }
                .animate-pulse-slow {
                    animation: pulse-slow 15s ease-in-out infinite;
                }
                .no-scrollbar::-webkit-scrollbar { display: none; }
                .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
            `}</style>
        </div>
    );
}
