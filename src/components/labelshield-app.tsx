import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import {
  ShieldCheck,
  ScanLine,
  Camera,
  Upload,
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  Check,
  Sparkles,
  HeartPulse,
  Droplets,
  Nut,
  Circle,
  History,
  LoaderCircle,
  AlertTriangle,
  ArrowRight,
  LogOut,
  Trash2,
  LockKeyhole,
  Leaf,
  FlaskConical,
  Fingerprint,
  Info,
  ShieldAlert,
  Sparkle,
  Award,
  Ban,
  CheckCircle2,
  Scale,
  MessageSquareText,
  Send,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useAuth } from './auth-provider';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable';
import { analyzeLabel, askAboutLabel, generateBuyingBlueprint } from '@/lib/analysis.functions';
import {
  analysisSchema,
  buyingProblems,
  compressImage,
  dietaryProfiles,
  samples,
  scoreTone,
  type Analysis,
  type BuyingBlueprint,
  type DietaryProfile,
} from '@/lib/labelshield';

const profileIcons = [Circle, HeartPulse, Droplets, Nut, Sparkle, ShieldAlert];
type SampleKey = keyof typeof samples;
type ScanSource = { sample: SampleKey } | { image: string };

interface LocalScanEntry {
  id: string;
  product_name: string;
  profiles: string[];
  analysis: Analysis;
  created_at: string;
}

const sampleCardsMeta: Record<
  SampleKey,
  {
    bg: string;
    accent: string;
    badge: string;
    packTitle: string;
    packSub: string;
    snippet: string;
  }
> = {
  protein: {
    bg: 'linear-gradient(135deg, #064e3b 0%, #0f172a 100%)',
    accent: '#34d399',
    badge: 'FOOD - FITNESS',
    packTitle: 'PRO-BAR 20G',
    packSub: 'CHOC PEANUT',
    snippet: 'Maltodextrin - Palm Oil - INS 322',
  },
  biscuits: {
    bg: 'linear-gradient(135deg, #78350f 0%, #1c1917 100%)',
    accent: '#fbbf24',
    badge: 'FOOD - BAKERY',
    packTitle: '0% MAIDA*',
    packSub: 'DIGESTIVE',
    snippet: 'Refined Wheat (15%) - Invert Syrup',
  },
  yogurt: {
    bg: 'linear-gradient(135deg, #881337 0%, #1e1b4b 100%)',
    accent: '#fb7185',
    badge: 'FOOD - DAIRY',
    packTitle: 'BERRY CUP',
    packSub: 'KIDS YOGURT',
    snippet: 'Added Sugar - Starch - INS 120',
  },
  facewash: {
    bg: 'linear-gradient(135deg, #164e63 0%, #064e3b 100%)',
    accent: '#22d3ee',
    badge: 'SKINCARE - INCI',
    packTitle: '100% HERBAL',
    packSub: 'NEEM CLEANSER',
    snippet: 'SLES - Parabens - Isopropyl Myristate',
  },
};

const LOCAL_HISTORY_KEY = 'labelshield_local_scans_v1';

export function LabelShieldApp() {
  const [activeTab, setActiveTab] = useState<'scanner' | 'advisor'>('scanner');
  const [profiles, setProfiles] = useState<DietaryProfile[]>(['Standard']);
  const [resultProfiles, setResultProfiles] = useState<DietaryProfile[]>(['Standard']);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [compareTarget, setCompareTarget] = useState<Analysis | null>(null);
  const [source, setSource] = useState<ScanSource | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [localScans, setLocalScans] = useState<LocalScanEntry[]>([]);
  const [copiedVerdict, setCopiedVerdict] = useState(false);

  async function handleEmailAuth(e: { preventDefault: () => void }) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const { error } = isSignUp
        ? await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword })
        : await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
      if (error) throw error;
      setAuthOpen(false);
      setAuthEmail('');
      setAuthPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in did not finish. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  }

  const handleCopyVerdict = () => {
    if (!analysis) return;
    const text = `LabelShield AI Audit: ${analysis.productName} — Score: ${analysis.score}/100\nVerdict: ${analysis.verdict}`;
    navigator.clipboard.writeText(text);
    setCopiedVerdict(true);
    setTimeout(() => setCopiedVerdict(false), 2000);
  };


  const [selectedProblem, setSelectedProblem] = useState<string>('Acne-Prone & Oily Skin');
  const [customProblem, setCustomProblem] = useState('');
  const [blueprint, setBlueprint] = useState<BuyingBlueprint | null>(null);
  const [blueprintBusy, setBlueprintBusy] = useState(false);

  const [question, setQuestion] = useState('');
  const [qaBusy, setQaBusy] = useState(false);
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string }>>([]);

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);

  const runAnalysis = useServerFn(analyzeLabel);
  const runBlueprint = useServerFn(generateBuyingBlueprint);
  const runFollowUp = useServerFn(askAboutLabel);

  const { user, ready } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
      if (raw) setLocalScans(JSON.parse(raw));
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    void fetchBlueprint('Acne-Prone & Oily Skin');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const history = useQuery({
    queryKey: ['scans', user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('label_scans')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (user) {
      setAuthOpen(false);
      setAuthBusy(false);
    }
  }, [user]);

  const profilesChanged = JSON.stringify(profiles) !== JSON.stringify(resultProfiles);

  async function fetchBlueprint(problemText: string) {
    const trimmed = problemText.trim();
    if (!trimmed) return;
    setSelectedProblem(trimmed);
    setBlueprintBusy(true);
    try {
      const res = await runBlueprint({ data: { problem: trimmed } });
      if (res.blueprint) {
        setBlueprint(res.blueprint);
      }
    } finally {
      setBlueprintBusy(false);
    }
  }

  function saveToLocalHistory(value: Analysis, selected: DietaryProfile[]) {
    try {
      const entry: LocalScanEntry = {
        id: `${Date.now()}`,
        product_name: value.productName,
        profiles: selected,
        analysis: value,
        created_at: new Date().toISOString(),
      };
      const updated = [entry, ...localScans].slice(0, 20);
      setLocalScans(updated);
      localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors
    }
  }

  function toggleProfile(profile: DietaryProfile) {
    setProfiles((current) =>
      current.includes(profile)
        ? current.length === 1
          ? ['Standard']
          : current.filter((p) => p !== profile)
        : [...current, profile]
    );
  }

  async function saveResult(value: Analysis, selected: DietaryProfile[]) {
    if (!user) {
      saveToLocalHistory(value, selected);
      setSaved(true);
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const { error } = await supabase
        .from('label_scans')
        .insert({ user_id: user.id, product_name: value.productName, profiles: selected, analysis: value });
      if (error) throw error;
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: ['scans'] });
    } catch {
      setSaveError('Your analysis is ready, but could not be cloud-saved.');
    } finally {
      setSaving(false);
    }
  }

  async function scan(nextSource: ScanSource) {
    if (busy) return;
    setActiveTab('scanner');
    setSource(nextSource);
    setBusy(true);
    setError('');
    setSaveError('');
    setSaved(false);
    setQaHistory([]);
    try {
      const selected = [...profiles];
      const response = await runAnalysis({ data: { ...nextSource, profiles: selected } });
      if (!response.analysis) {
        setError(response.error ?? 'The label could not be analyzed.');
        return;
      }
      setAnalysis(response.analysis);
      setResultProfiles(selected);
      saveToLocalHistory(response.analysis, selected);
      if (user) {
        await saveResult(response.analysis, selected);
      } else {
        setSaved(true);
      }
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch {
      setError('We could not finish the analysis. Please try again when your connection is stable.');
    } finally {
      setBusy(false);
    }
  }

  async function selectPhoto(file: File | undefined) {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const image = await compressImage(file);
      setBusy(false);
      await scan({ image });
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : 'This photo could not be opened. Try a JPEG or PNG photo.');
    }
  }

  async function handleAskQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!analysis || !question.trim() || qaBusy) return;
    const qText = question.trim();
    setQuestion('');
    setQaBusy(true);
    try {
      const res = await runFollowUp({
        data: {
          productName: analysis.productName,
          ingredients: analysis.ingredients,
          profiles: resultProfiles,
          question: qText,
        },
      });
      if (res.answer) {
        setQaHistory((prev) => [...prev, { q: qText, a: res.answer }]);
      }
    } finally {
      setQaBusy(false);
    }
  }

  

  const displayedHistory = user ? history.data ?? [] : localScans;

  return (
    <div className="app-shell">
      <header className="app-header">
        <a href="/" className="brand" aria-label="LabelShield AI home">
          <span className="brand-icon">
            <ShieldCheck strokeWidth={2} />
          </span>
          <span>
            LabelShield <span className="brand-ai">AI</span>
          </span>
        </a>
        <div className="header-actions">
          <span className="private-note">
            <LockKeyhole size={14} /> Food &amp; Skincare Forensics
          </span>
          {user ? (
            <Button variant="ghost" size="sm" onClick={() => void supabase.auth.signOut()}>
              <LogOut /> Sign out
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled={!ready} onClick={() => setAuthOpen(true)}>
              Sign in <ArrowUpRight />
            </Button>
          )}
        </div>
      </header>

      <main className="main-content">
        <section className="intro">
          <div>
            <div className="eyebrow">
              <span className="status-dot" /> MULTI-DOMAIN INGREDIENT INTELLIGENCE
            </div>
            <h1>
              The truth is on the back<span className="text-primary">.</span>
            </h1>
            <p>
              Decode hidden food &amp; skincare labels in 2 seconds - or tell us your health/skin goal to see the top
              ingredients you should buy.
            </p>
          </div>
          <div className="intro-seal">
            <FlaskConical size={24} />
            <span>
              Food + INCI Forensics.
              <br />
              <strong>Smart Buying Blueprint.</strong>
            </span>
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className={`flex items-center justify-between p-5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
              activeTab === 'scanner'
                ? 'border-emerald-600 bg-emerald-500/10 shadow-sm'
                : 'border-border bg-card hover:border-emerald-600/40'
            }`}
          >
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-emerald-600 text-white grid place-items-center shrink-0">
                <ScanLine size={24} />
              </div>
              <div>
                <div className="text-base font-extrabold text-foreground">1. Back-Label Forensics Scanner</div>
                <div className="text-sm text-muted-foreground mt-0.5">
                  Snap any packet or cosmetic bottle to catch hidden aliases, greenwashing &amp; swaps
                </div>
              </div>
            </div>
            <ChevronRight className="text-emerald-600 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('advisor')}
            className={`flex items-center justify-between p-5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
              activeTab === 'advisor'
                ? 'border-emerald-600 bg-emerald-500/10 shadow-sm'
                : 'border-border bg-card hover:border-emerald-600/40'
            }`}
          >
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-teal-700 text-white grid place-items-center shrink-0">
                <Sparkles size={24} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold text-foreground">2. Problem to Top Ingredients Advisor</span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                    NEW
                  </span>
                </div>
                <div className="text-sm text-muted-foreground mt-0.5">
                  Tell us your issue (e.g., Acne-Prone, Diabetic) &amp; get high-preference ingredients to buy
                </div>
              </div>
            </div>
            <ChevronRight className="text-emerald-600 shrink-0" />
          </button>
        </div>

        {activeTab === 'advisor' && (
          <section className="mb-10 rounded-2xl border border-border bg-card p-6 md:p-8 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-border">
              <div>
                <span className="eyebrow">
                  <Sparkles size={15} /> PERSONALIZED SMART BUYING BLUEPRINT
                </span>
                <h2 className="text-2xl md:text-3xl font-extrabold mt-2">
                  Tell us your problem. Know what to buy.
                </h2>
                <p className="text-sm md:text-base text-muted-foreground mt-1">
                  Select a condition or type your own skin, hair, or nutrition concern to see the exact hero
                  ingredients you should give high preference on labels.
                </p>
              </div>
            </div>

            <div className="mt-6">
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                Quick-Select Common Concerns
              </div>
              <div className="flex flex-wrap gap-2.5">
                {buyingProblems.map((prob) => {
                  const isSelected = selectedProblem.toLowerCase() === prob.toLowerCase();
                  return (
                    <button
                      key={prob}
                      type="button"
                      disabled={blueprintBusy}
                      onClick={() => void fetchBlueprint(prob)}
                      className={`px-4 py-2.5 rounded-full text-sm font-semibold border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-background text-foreground border-border hover:border-emerald-600'
                      }`}
                    >
                      {prob}
                    </button>
                  );
                })}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customProblem.trim()) void fetchBlueprint(customProblem);
              }}
              className="mt-5 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={customProblem}
                onChange={(e) => setCustomProblem(e.target.value)}
                placeholder="Or type any custom condition (e.g., PCOS, Hair Fall, Dark Spots, Eczema, High BP)..."
                className="flex-1 h-12 px-4 rounded-xl border border-border bg-background text-base focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <Button
                type="submit"
                disabled={blueprintBusy || !customProblem.trim()}
                className="h-12 px-6 rounded-xl text-base font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {blueprintBusy ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
                {blueprintBusy ? 'Generating Guide...' : 'Get Top Ingredients'}
              </Button>
            </form>

            {blueprintBusy && !blueprint && (
              <div className="py-12 flex items-center justify-center gap-3 text-base text-muted-foreground">
                <LoaderCircle className="animate-spin text-emerald-600" /> Building your ingredient preference guide...
              </div>
            )}

            {blueprint && (
              <div className="mt-8 space-y-8">
                <div className="p-5 rounded-xl bg-emerald-500/10 border border-emerald-600/25 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-600 text-white">
                        {blueprint.domain}
                      </span>
                      <span className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                        Active Goal: {blueprint.problemTitle}
                      </span>
                    </div>
                    <p className="text-base font-medium text-foreground mt-2">{blueprint.summary}</p>
                  </div>
                  <Button
                    onClick={() => {
                      if (blueprint.problemTitle.toLowerCase().includes('acne')) setProfiles(['Acne-Prone']);
                      if (blueprint.problemTitle.toLowerCase().includes('diabet')) setProfiles(['Diabetic']);
                      if (blueprint.problemTitle.toLowerCase().includes('sensitiv')) setProfiles(['Sensitive Skin']);
                      setActiveTab('scanner');
                    }}
                    className="h-11 px-5 rounded-xl font-bold bg-emerald-700 hover:bg-emerald-800 text-white shrink-0"
                  >
                    <ScanLine size={18} /> Scan a Product For This Goal
                  </Button>
                </div>

                <div>
                  <h3 className="text-xl font-extrabold flex items-center gap-2 mb-4">
                    <Award className="text-emerald-600" size={22} /> Top Ingredients to Give High Preference
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {blueprint.topIngredients.map((ing, idx) => (
                      <div
                        key={idx}
                        className="p-5 rounded-xl border-2 border-emerald-600/30 bg-background flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-lg font-extrabold text-foreground">{ing.name}</h4>
                            <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                              {ing.preferenceLevel}
                            </span>
                          </div>
                          <div className="mt-2 inline-block text-xs font-mono font-semibold px-2.5 py-1 rounded bg-muted text-foreground">
                            Look for: {ing.idealSpec}
                          </div>
                          <p className="text-sm text-muted-foreground mt-3 leading-relaxed">{ing.benefit}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2">
                    <h3 className="text-xl font-extrabold flex items-center gap-2 mb-4">
                      <Ban className="text-red-600" size={22} /> Red-Flag Ingredients to Reject
                    </h3>
                    <div className="space-y-3">
                      {blueprint.avoidIngredients.map((av, idx) => (
                        <div key={idx} className="p-4 rounded-xl border border-red-500/30 bg-red-500/5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-base font-extrabold text-red-700 dark:text-red-400">
                              {av.name}
                            </span>
                            <span className="text-xs font-mono text-muted-foreground">
                              Aliases: {av.hiddenAliases}
                            </span>
                          </div>
                          <p className="text-sm text-foreground/85 mt-1.5">{av.whyAvoid}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xl font-extrabold flex items-center gap-2 mb-4">
                      <CheckCircle2 className="text-emerald-600" size={22} /> Smart Label Checklist
                    </h3>
                    <div className="p-5 rounded-xl border border-border bg-background space-y-3.5">
                      {blueprint.buyingChecklist.map((tip, idx) => (
                        <div key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed">
                          <Check className="text-emerald-600 shrink-0 mt-0.5" size={18} />
                          <span>{tip}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'scanner' && (
          <>
            <section className="dietary-section" aria-label="Health and skin profile">
              <div className="section-label">
                <Fingerprint size={16} />
                <span>YOUR HEALTH &amp; SKIN PROFILE</span>
                <span className="label-detail">Select all that apply</span>
              </div>
              <div className="profile-pills">
                {dietaryProfiles.map((profile, i) => {
                  const Icon = profileIcons[i] ?? Circle;
                  const active = profiles.includes(profile);
                  return (
                    <Button
                      key={profile}
                      variant="outline"
                      aria-pressed={active}
                      disabled={busy}
                      onClick={() => toggleProfile(profile)}
                      className={`profile-pill ${active ? 'selected' : ''}`}
                    >
                      <Icon size={16} />
                      {profile}
                      {active && <Check size={15} />}
                    </Button>
                  );
                })}
              </div>
            </section>

            <section className={`scanner-tool ${busy ? 'is-scanning' : ''}`} aria-label="Ingredient scanner">
              <div className="scan-content">
                <span className="tool-eyebrow">
                  <ScanLine size={16} /> FOOD &amp; SKINCARE DECODER
                </span>
                <h2>
                  Front-of-pack promises.
                  <br />
                  Back-of-pack facts.
                </h2>
                <p>Snap any packaged snack, supplement, or cosmetic back label.</p>
                <div className="scan-actions">
                  <Button className="scan-button" disabled={busy} onClick={() => cameraRef.current?.click()}>
                    {busy ? <LoaderCircle className="animate-spin" /> : <Camera />}
                    {busy ? 'Analyzing label...' : 'Scan Back Label'}
                    {!busy && <ArrowRight />}
                  </Button>
                  <Button
                    variant="ghost"
                    className="upload-button"
                    disabled={busy}
                    onClick={() => galleryRef.current?.click()}
                  >
                    <Upload /> Upload a photo
                  </Button>
                </div>
                <span className="photo-note">
                  JPG, PNG &amp; WEBP <span>-</span> Max 30 MB
                </span>
              </div>

              <div className="label-visual" aria-hidden="true">
                <span className="focus-corner top-left" />
                <span className="focus-corner top-right" />
                <span className="focus-corner bottom-left" />
                <span className="focus-corner bottom-right" />
                <div className="printed-label">
                  <div className="printed-heading">INGREDIENTS / INCI</div>
                  <div className="printed-rule" />
                  <p>
                    Aqua, <mark>maltodextrin</mark>,
                    <br />
                    palm oil, <mark>SLES</mark>,
                    <br />
                    isopropyl myristate,
                    <br />
                    emulsifier (INS 322),
                    <br />
                    parfum &amp; preservatives.
                  </p>
                  <div className="printed-rule thin" />
                  <div className="printed-footer">THE SMALL PRINT MATTERS.</div>
                </div>
                <div className="detected-tag">
                  <Sparkles size={14} /> Hidden aliases, revealed
                </div>
              </div>

              <input
                ref={cameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                aria-label="Take label photo"
                onChange={(e) => {
                  void selectPhoto(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <input
                ref={galleryRef}
                type="file"
                accept="image/*"
                className="hidden"
                aria-label="Upload label photo"
                onChange={(e) => {
                  void selectPhoto(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </section>

            {error && (
              <div role="alert" className="error-message">
                <AlertTriangle size={20} />
                <span>{error}</span>
                {source && (
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => void scan(source)}>
                    Try again
                  </Button>
                )}
              </div>
            )}

            <section className="samples-section">
              <div className="section-heading">
                <h2>
                  <Sparkles size={20} /> Try Instant Demo Samples
                </h2>
                <span>Food &amp; Skincare labels. Real AI forensics.</span>
              </div>

              <div className="sample-grid">
                {(Object.keys(samples) as SampleKey[]).map((key) => {
                  const card = sampleCardsMeta[key];
                  return (
                    <Button
                      key={key}
                      variant="ghost"
                      disabled={busy}
                      className={`sample-card sample-${key}`}
                      style={{
                        height: 'auto',
                        padding: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'stretch',
                      }}
                      onClick={() => void scan({ sample: key })}
                    >
                      <div
                        style={{
                          background: card.bg,
                          padding: '18px',
                          minHeight: '165px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          position: 'relative',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '100%',
                          }}
                        >
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              letterSpacing: '0.08em',
                              color: card.accent,
                              background: 'rgba(255,255,255,0.14)',
                              padding: '4px 10px',
                              borderRadius: '999px',
                            }}
                          >
                            {card.badge}
                          </span>
                          <span className="sample-arrow">
                            <ArrowUpRight size={16} />
                          </span>
                        </div>

                        <div
                          style={{
                            marginTop: '14px',
                            background: 'rgba(255,255,255,0.09)',
                            border: '1px solid rgba(255,255,255,0.18)',
                            borderRadius: '12px',
                            padding: '12px 14px',
                            textAlign: 'left',
                          }}
                        >
                          <div style={{ fontSize: '15px', fontWeight: 800, color: '#ffffff', letterSpacing: '0.03em' }}>
                            {card.packTitle}
                          </div>
                          <div style={{ fontSize: '11px', fontWeight: 600, color: card.accent, marginTop: '2px' }}>
                            {card.packSub}
                          </div>
                          <div
                            style={{
                              fontSize: '11px',
                              color: 'rgba(255,255,255,0.78)',
                              fontFamily: 'monospace',
                              marginTop: '7px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {card.snippet}
                          </div>
                        </div>
                      </div>

                      <div className="sample-copy">
                        <span className="sample-category">{samples[key].category}</span>
                        <h3>{samples[key].name}</h3>
                        <p>{samples[key].claim}</p>
                      </div>
                    </Button>
                  );
                })}
              </div>
              <p className="demo-note">Illustrative packaging - Live Gemini Vision &amp; INCI/FSSAI forensics</p>
            </section>

            {analysis && (
              <section ref={resultsRef} className="results-section" aria-label="Scan results">
                <div className="section-heading results-heading">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="eyebrow">LABEL FORENSICS REPORT</span>
                      {analysis.productCategory && (
                        <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                          {analysis.productCategory}
                        </span>
                      )}
                    </div>
                    <h2>{analysis.productName}</h2>
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCompareTarget(compareTarget ? null : analysis)}
                    >
                      <Scale size={15} />
                      {compareTarget ? 'Clear Battle Pin' : 'Pin to Compare'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={saving || saved}
                      onClick={() => void saveResult(analysis, resultProfiles)}
                    >
                      {saving ? <LoaderCircle className="animate-spin" /> : saved ? <Check /> : <History />}
                      {saving ? 'Saving...' : saved ? 'Saved' : 'Save scan'}
                    </Button>
                  </div>
                </div>

                {compareTarget && compareTarget.productName !== analysis.productName && (
                  <div className="mb-6 p-6 rounded-2xl border-2 border-emerald-600/40 bg-emerald-500/5">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-extrabold flex items-center gap-2">
                        <Scale className="text-emerald-600" size={20} /> Head-to-Head Product Battle
                      </h3>
                      <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-600 text-white">
                        Winner:{' '}
                        {analysis.score >= compareTarget.score ? analysis.productName : compareTarget.productName}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {[compareTarget, analysis].map((item, idx) => (
                        <div key={idx} className="p-4 rounded-xl bg-card border border-border">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-base">{item.productName}</span>
                            <span className="text-2xl font-extrabold text-emerald-600">{item.score}/100</span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-2">{item.verdict}</p>
                          <div className="text-xs font-semibold mt-2">
                            Threats flagged: {item.threats.length}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {saveError && (
                  <p role="alert" className="error-message">
                    {saveError}
                  </p>
                )}

                {profilesChanged && (
                  <div className="profile-change">
                    <Info size={18} />
                    <span>Your health/skin profile has changed.</span>
                    {source && (
                      <Button variant="outline" size="sm" disabled={busy} onClick={() => void scan(source)}>
                        Reanalyze <ArrowRight />
                      </Button>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleCopyVerdict}
                  className="mb-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
                >
                  {copiedVerdict ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                  {copiedVerdict ? 'Copied Summary!' : 'Copy Safety Summary'}
                </button>
                
                <div className="score-panel">
                  <div className={`score-gauge tone-${scoreTone(analysis.score)}`}>
                    <svg viewBox="0 0 120 120" aria-hidden="true">
                      <circle className="gauge-track" cx="60" cy="60" r="51" />
                      <circle
                        className="gauge-value"
                        cx="60"
                        cy="60"
                        r="51"
                        strokeDasharray={`${analysis.score * 3.2044} 320.44`}
                      />
                    </svg>
                    <span className="score-number">
                      {analysis.score}
                      <small>/ 100</small>
                    </span>
                  </div>
                  <div className="verdict-content">
                    <span className="section-label">TRANSPARENCY SCORE</span>
                    <h3>
                      <ShieldCheck size={22} /> Marketing Lie Detector
                    </h3>
                    <p>{analysis.verdict}</p>
                    <div className="result-profiles">
                      {resultProfiles.map((p) => (
                        <span key={p}>{p}</span>
                      ))}
                    </div>
                  </div>
                </div>

                {analysis.claimAudits && analysis.claimAudits.length > 0 && (
                  <div className="mt-7">
                    <div className="section-heading">
                      <h2>
                        <Scale size={20} /> Front Claim vs. Back Reality Audit
                      </h2>
                      <span>Marketing verification</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {analysis.claimAudits.map((audit, idx) => (
                        <div key={idx} className="p-5 rounded-xl border border-border bg-card">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-extrabold text-foreground">"{audit.claim}"</span>
                            <span
                              className={`text-xs font-bold px-2.5 py-1 rounded-md ${
                                audit.status === 'Verified'
                                  ? 'bg-emerald-500/15 text-emerald-700'
                                  : audit.status === 'Misleading'
                                  ? 'bg-amber-500/15 text-amber-700'
                                  : 'bg-red-500/15 text-red-700'
                              }`}
                            >
                              {audit.status}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{audit.reality}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="section-heading threats-heading">
                  <h2>
                    <AlertTriangle size={20} /> Flagged Threats &amp; Hidden Aliases
                  </h2>
                  <span>{analysis.threats.length} findings</span>
                </div>

                <div className="threat-grid">
                  {analysis.threats.map((threat, i) => (
                    <article
                      key={`${threat.alias}-${i}`}
                      className={`threat-card tone-${
                        threat.severity === 'High Risk'
                          ? 'risk'
                          : threat.severity === 'Moderate'
                          ? 'moderate'
                          : 'safe'
                      }`}
                    >
                      <div className="threat-title">
                        <h3>{threat.alias}</h3>
                        <span className="severity-badge">{threat.severity}</span>
                      </div>
                      <div className="decoded-name">
                        <ArrowRight size={15} />
                        {threat.decoded}
                      </div>
                      <p>{threat.reason}</p>
                      <div className="threat-profiles">
                        {threat.profiles.map((p) => (
                          <span key={p}>{p}</span>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>

                {analysis.threats.length === 0 && (
                  <p className="safe-message">
                    <Leaf size={20} /> No specific ingredient concerns identified for this profile.
                  </p>
                )}

                {analysis.saferAlternatives && analysis.saferAlternatives.length > 0 && (
                  <div className="mt-8">
                    <div className="section-heading">
                      <h2>
                        <Leaf size={20} /> Safer Profile-Matched Alternatives
                      </h2>
                      <span>What to buy instead</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {analysis.saferAlternatives.map((alt, idx) => (
                        <div key={idx} className="p-5 rounded-xl border border-emerald-600/30 bg-emerald-500/5">
                          <div className="text-base font-extrabold text-emerald-800 dark:text-emerald-300">
                            {alt.name}
                          </div>
                          <p className="text-sm text-foreground/85 mt-1.5">{alt.whyBetter}</p>
                          <div className="mt-3 text-xs font-mono font-semibold px-3 py-1.5 rounded-lg bg-card border border-border">
                            Look for on label: {alt.lookFor}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="ingredients-section">
                  <div className="section-heading">
                    <h2>
                      <FlaskConical size={20} /> Full Decoded Ingredients
                    </h2>
                    <span>{analysis.ingredients.length} ingredients</span>
                  </div>
                  <div className="ingredient-chips">
                    {analysis.ingredients.map((item, i) => (
                      <span key={`${item}-${i}`}>{item}</span>
                    ))}
                  </div>
                </div>

                <div className="mt-8 p-6 rounded-2xl border border-border bg-card">
                  <h3 className="text-lg font-extrabold flex items-center gap-2">
                    <MessageSquareText className="text-emerald-600" size={20} /> Ask LabelShield AI About This Product
                  </h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Ask anything - e.g., "Can I use this daily with salicylic acid?" or "Is this safe for kids?"
                  </p>
                  <form onSubmit={(e) => void handleAskQuestion(e)} className="mt-4 flex gap-3">
                    <input
                      type="text"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="Ask a follow-up question about these ingredients..."
                      className="flex-1 h-11 px-4 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <Button
                      type="submit"
                      disabled={qaBusy || !question.trim()}
                      className="h-11 px-5 rounded-xl font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      {qaBusy ? <LoaderCircle className="animate-spin" /> : <Send size={16} />}
                      Ask
                    </Button>
                  </form>
                  {qaHistory.length > 0 && (
                    <div className="mt-4 space-y-3">
                      {qaHistory.map((item, idx) => (
                        <div key={idx} className="p-4 rounded-xl bg-muted/60 border border-border space-y-1.5">
                          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Q: {item.q}</div>
                          <div className="text-sm text-foreground leading-relaxed">{item.a}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <p className="analysis-caution">
                  <Info size={16} />
                  <span>
                    {analysis.uncertainty ||
                      'Ingredient lists cannot establish exact formulation percentages or confirm allergen safety.'}{' '}
                    Educational analysis, not medical or dermatological advice.
                  </span>
                </p>
              </section>
            )}
          </>
        )}

        <section className="history-section">
          <Button
            variant="ghost"
            className="history-toggle"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <span>
              <History size={20} />
              <strong>Recent scans</strong>
              <span className="history-count">{displayedHistory.length}</span>
            </span>
            {historyOpen ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
          </Button>

          {historyOpen && (
            <div className="history-content">
              {user && history.isPending ? (
                <p className="history-empty">
                  <LoaderCircle className="animate-spin" /> Loading scans...
                </p>
              ) : displayedHistory.length === 0 ? (
                <div className="history-empty">
                  <History size={26} />
                  <p>No scans yet. Scan a food or skincare label to save it here.</p>
                </div>
              ) : (
                displayedHistory.map((row) => {
                  const parsed = analysisSchema.safeParse(row.analysis);
                  return (
                    <div className="history-row" key={row.id}>
                      <Button
                        variant="ghost"
                        className="history-item"
                        onClick={() => {
                          if (!parsed.success) return;
                          setActiveTab('scanner');
                          setAnalysis(parsed.data);
                          setResultProfiles(
                            row.profiles.filter((p): p is DietaryProfile =>
                              dietaryProfiles.some((d) => d === p)
                            )
                          );
                          setSaved(true);
                          setSaveError('');
                          setSource(null);
                          requestAnimationFrame(() =>
                            resultsRef.current?.scrollIntoView({ behavior: 'smooth' })
                          );
                        }}
                      >
                        <span
                          className={`history-score tone-${
                            parsed.success ? scoreTone(parsed.data.score) : 'moderate'
                          }`}
                        >
                          {parsed.success ? parsed.data.score : '-'}
                        </span>
                        <span>
                          <strong>{row.product_name}</strong>
                          <small>
                            {new Date(row.created_at).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}{' '}
                            - {row.profiles.join(', ')}
                          </small>
                        </span>
                        <ChevronRight size={18} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Delete scan"
                        aria-label={`Delete scan ${row.product_name}`}
                        onClick={async () => {
                          if (user) {
                            const { error } = await supabase.from('label_scans').delete().eq('id', row.id);
                            if (!error) await queryClient.invalidateQueries({ queryKey: ['scans'] });
                          } else {
                            const filtered = localScans.filter((item) => item.id !== row.id);
                            setLocalScans(filtered);
                            localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(filtered));
                          }
                        }}
                      >
                        <Trash2 size={16} />
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>

        <footer className="app-footer">
          <span>
            <ShieldCheck size={16} /> Built by Team Code of Duty - HackIndia
          </span>
          <span>AI forensics. Not medical advice.</span>
        </footer>
      </main>

      <Dialog open={authOpen} onOpenChange={setAuthOpen}>
        <DialogContent className="auth-dialog">
          <DialogHeader>
            <div className="auth-shield">
              <ShieldCheck size={30} />
            </div>
            <DialogTitle>Your labels. Your history.</DialogTitle>
            <DialogDescription>Sign in to sync your food &amp; skincare scans across devices.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEmailAuth} className="mt-2 space-y-3">
            <input
              type="email"
              required
              placeholder="Email address"
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Password (min 6 characters)"
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
            <Button type="submit" disabled={authBusy} className="h-11 w-full">
              {authBusy ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
            </Button>
            <button
              type="button"
              onClick={() => {
                setIsSignUp(!isSignUp);
                setAuthError('');
              }}
              className="w-full text-center text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              {isSignUp ? 'Already have an account? Sign In' : "Don't have an account? Create one"}
            </button>
          </form>
          {authError && (
            <p role="alert" className="text-destructive text-sm">
              {authError}
            </p>
          )}
          <p className="auth-note">
            <LockKeyhole size={14} /> Only you can access your saved scans.
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}