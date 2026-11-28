import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ShieldCheck, ScanLine, Camera, Upload, ArrowUpRight, ChevronRight, ChevronDown, Check, Sparkles, HeartPulse, Droplets, Nut, Circle, History, LoaderCircle, AlertTriangle, ArrowRight, X, LogOut, Trash2, LockKeyhole, Leaf, FlaskConical, Fingerprint, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useAuth } from './auth-provider';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable';
import { analyzeLabel } from '@/lib/analysis.functions';
import { analysisSchema, compressImage, dietaryProfiles, samples, scoreTone, type Analysis, type DietaryProfile } from '@/lib/labelshield';
import proteinImage from '@/assets/protein.asset.json';
import biscuitImage from '@/assets/biscuits.asset.json';
import yogurtImage from '@/assets/yogurt.asset.json';

const sampleImages = { protein: proteinImage.url, biscuits: biscuitImage.url, yogurt: yogurtImage.url };
const profileIcons = [Circle, HeartPulse, Droplets, Nut];
type SampleKey = keyof typeof samples;
type ScanSource = { sample: SampleKey } | { image: string };

export function LabelShieldApp() {
  const [profiles, setProfiles] = useState<DietaryProfile[]>(['Standard']);
  const [resultProfiles, setResultProfiles] = useState<DietaryProfile[]>(['Standard']);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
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
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const runAnalysis = useServerFn(analyzeLabel);
  const { user, ready } = useAuth();
  const queryClient = useQueryClient();
  const history = useQuery({ queryKey: ['scans', user?.id], enabled: Boolean(user), queryFn: async () => {
    const { data, error } = await supabase.from('label_scans').select('*').order('created_at', { ascending: false }).limit(30);
    if (error) throw error;
    return data;
  } });
  useEffect(() => { if (user) { setAuthOpen(false); setAuthBusy(false); } }, [user]);
  const profilesChanged = JSON.stringify(profiles) !== JSON.stringify(resultProfiles);
  function toggleProfile(profile: DietaryProfile) {
    setProfiles(current => current.includes(profile) ? (current.length === 1 ? ['Standard'] : current.filter(p => p !== profile)) : [...current, profile]);
  }
  async function saveResult(value: Analysis, selected: DietaryProfile[]) {
    if (!user) { setAuthOpen(true); return; }
    setSaving(true); setSaveError('');
    try {
      const { error } = await supabase.from('label_scans').insert({ user_id: user.id, product_name: value.productName, profiles: selected, analysis: value });
      if (error) throw error;
      setSaved(true); await queryClient.invalidateQueries({ queryKey: ['scans'] });
    } catch { setSaveError('Your analysis is ready, but could not be saved. Please try saving again.'); }
    finally { setSaving(false); }
  }
  async function scan(nextSource: ScanSource) {
    if (busy) return;
    setSource(nextSource); setBusy(true); setError(''); setSaveError(''); setSaved(false);
    try {
      const selected = [...profiles];
      const response = await runAnalysis({ data: { ...nextSource, profiles: selected } });
      if (!response.analysis) { setError(response.error ?? 'The label could not be analyzed.'); return; }
      setAnalysis(response.analysis); setResultProfiles(selected);
      if (user) await saveResult(response.analysis, selected);
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch { setError('We couldn’t finish the analysis. Please try again when your connection is stable.'); }
    finally { setBusy(false); }
  }
  async function selectPhoto(file: File | undefined) {
    if (!file) return;
    setError(''); setBusy(true);
    try { const image = await compressImage(file); setBusy(false); await scan({ image }); }
    catch (error) { setBusy(false); setError(error instanceof Error ? error.message : 'This photo could not be opened. Try a JPEG or PNG photo.'); }
  }
  async function signIn(provider: 'google' | 'lovable') {
    setAuthBusy(true); setAuthError('');
    try { const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin }); if (result.error) throw result.error; }
    catch { setAuthError('Sign-in didn’t finish. Please try again.'); }
    finally { setAuthBusy(false); }
  }
  return <div className="app-shell">
    <header className="app-header">
      <a href="/" className="brand" aria-label="LabelShield AI home"><span className="brand-icon"><ShieldCheck strokeWidth={1.8} /></span><span>LabelShield <span className="brand-ai">AI</span></span></a>
      <div className="header-actions"><span className="private-note"><LockKeyhole size={12} /> Private by design</span>{user ? <Button variant="ghost" size="sm" onClick={() => void supabase.auth.signOut()}><LogOut /> Sign out</Button> : <Button variant="outline" size="sm" disabled={!ready} onClick={() => setAuthOpen(true)}>Sign in <ArrowUpRight /></Button>}</div>
    </header>
    <main className="main-content">
      <section className="intro"><div><div className="eyebrow"><span className="status-dot" /> INGREDIENT INTELLIGENCE</div><h1>The truth is on the back<span className="text-primary">.</span></h1><p>Look past the claims. Know what’s really in your food.</p></div><div className="intro-seal"><FlaskConical size={18}/><span>Less guesswork.<br/><strong>More clarity.</strong></span></div></section>
      <section className="dietary-section" aria-label="Dietary profile"><div className="section-label"><Fingerprint size={15}/><span>YOUR DIETARY PROFILE</span><span className="label-detail">Select all that apply</span></div><div className="profile-pills">{dietaryProfiles.map((profile, i) => { const Icon = profileIcons[i] ?? Circle; const active = profiles.includes(profile); return <Button key={profile} variant="outline" aria-pressed={active} disabled={busy} onClick={() => toggleProfile(profile)} className={`profile-pill ${active ? 'selected' : ''}`}><Icon size={15}/>{profile}{active && <Check size={13}/>}</Button>; })}</div></section>
      <section className={`scanner-tool ${busy ? 'is-scanning' : ''}`} aria-label="Ingredient scanner">
        <div className="scan-content"><span className="tool-eyebrow"><ScanLine size={15}/> THE LABEL, DECODED</span><h2>Front-of-pack promises.<br/>Back-of-pack facts.</h2><p>A clearer picture starts with the ingredients.</p><div className="scan-actions"><Button className="scan-button" disabled={busy} onClick={() => cameraRef.current?.click()}>{busy ? <LoaderCircle className="animate-spin"/> : <Camera/>}{busy ? 'Analyzing label…' : 'Scan Back Label'}{!busy && <ArrowRight/>}</Button><Button variant="ghost" className="upload-button" disabled={busy} onClick={() => galleryRef.current?.click()}><Upload/> Upload a photo</Button></div><span className="photo-note">JPG, PNG & WEBP <span>·</span> Max 30 MB</span></div>
        <div className="label-visual" aria-hidden="true"><span className="focus-corner top-left"/><span className="focus-corner top-right"/><span className="focus-corner bottom-left"/><span className="focus-corner bottom-right"/><div className="printed-label"><div className="printed-heading">INGREDIENTS</div><div className="printed-rule"/><p>Whole wheat flour, <mark>sugar</mark>,<br/>palm oil, milk solids,<br/><mark>maltodextrin</mark>, cocoa,<br/>emulsifier (INS 322), salt,<br/>natural & artificial flavour.</p><div className="printed-rule thin"/><div className="printed-footer">THE SMALL PRINT MATTERS.</div></div><div className="detected-tag"><Sparkles size={13}/> Hidden aliases, revealed</div></div>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Take label photo" onChange={e => { void selectPhoto(e.target.files?.[0]); e.target.value = ''; }}/><input ref={galleryRef} type="file" accept="image/*" className="hidden" aria-label="Upload label photo" onChange={e => { void selectPhoto(e.target.files?.[0]); e.target.value = ''; }}/>
      </section>
      {error && <div role="alert" className="error-message"><AlertTriangle size={18}/><span>{error}</span>{source && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void scan(source)}>Try again</Button>}</div>}
      <section className="samples-section"><div className="section-heading"><h2><Sparkles size={16}/> Try Instant Demo Samples</h2><span>Familiar foods. Surprising labels.</span></div><div className="sample-grid">{(Object.keys(samples) as SampleKey[]).map(key => <Button key={key} variant="ghost" disabled={busy} className={`sample-card sample-${key}`} onClick={() => void scan({ sample: key })}><div className="sample-image"><img src={sampleImages[key]} alt={samples[key].name} /><span className="sample-arrow"><ArrowUpRight size={16}/></span></div><div className="sample-copy"><span className="sample-category">{samples[key].category}</span><h3>{samples[key].name}</h3><p>{samples[key].claim}</p></div></Button>)}</div><p className="demo-note">Illustrative packaging · Fictional labels, real AI analysis</p></section>
      {analysis && <section ref={resultsRef} className="results-section" aria-label="Scan results"><div className="section-heading results-heading"><div><span className="eyebrow">LABEL FORENSICS REPORT</span><h2>{analysis.productName}</h2></div><Button variant="outline" size="sm" disabled={saving || saved} onClick={() => void saveResult(analysis, resultProfiles)}>{saving ? <LoaderCircle className="animate-spin"/> : saved ? <Check/> : <History/>}{saving ? 'Saving…' : saved ? 'Saved' : user ? 'Save scan' : 'Sign in to save'}</Button></div>
        {saveError && <p role="alert" className="error-message">{saveError}</p>}
        {profilesChanged && <div className="profile-change"><Info size={16}/><span>Your dietary profile has changed.</span>{source && <Button variant="outline" size="sm" disabled={busy} onClick={() => void scan(source)}>Reanalyze <ArrowRight/></Button>}</div>}
        <div className="score-panel"><div className={`score-gauge tone-${scoreTone(analysis.score)}`}><svg viewBox="0 0 120 120" aria-hidden="true"><circle className="gauge-track" cx="60" cy="60" r="51"/><circle className="gauge-value" cx="60" cy="60" r="51" strokeDasharray={`${analysis.score * 3.2044} 320.44`}/></svg><span className="score-number">{analysis.score}<small>/ 100</small></span></div><div className="verdict-content"><span className="section-label">TRANSPARENCY SCORE</span><h3><ShieldCheck size={19}/> Marketing Lie Detector</h3><p>{analysis.verdict}</p><div className="result-profiles">{resultProfiles.map(p => <span key={p}>{p}</span>)}</div></div></div>
        <div className="section-heading threats-heading"><h2><AlertTriangle size={18}/> Flagged threats</h2><span>{analysis.threats.length} findings</span></div><div className="threat-grid">{analysis.threats.map((threat, i) => <article key={`${threat.alias}-${i}`} className={`threat-card tone-${threat.severity === 'High Risk' ? 'risk' : threat.severity === 'Moderate' ? 'moderate' : 'safe'}`}><div className="threat-title"><h3>{threat.alias}</h3><span className="severity-badge">{threat.severity}</span></div><div className="decoded-name"><ArrowRight size={14}/>{threat.decoded}</div><p>{threat.reason}</p><div className="threat-profiles">{threat.profiles.map(p => <span key={p}>{p}</span>)}</div></article>)}</div>{analysis.threats.length === 0 && <p className="safe-message"><Leaf size={18}/> No specific ingredient concerns identified for this profile. This is not an allergen safety guarantee.</p>}
        <div className="ingredients-section"><div className="section-heading"><h2><FlaskConical size={18}/> Full decoded ingredients</h2><span>{analysis.ingredients.length} ingredients</span></div><div className="ingredient-chips">{analysis.ingredients.map((item, i) => <span key={`${item}-${i}`}>{item}</span>)}</div></div><p className="analysis-caution"><Info size={15}/><span>{analysis.uncertainty || 'Ingredient lists cannot establish quantities or confirm allergen safety.'} Educational analysis, not medical advice. For allergies, verify the original label and manufacturer’s guidance.</span></p>
      </section>}
      <section className="history-section"><Button variant="ghost" className="history-toggle" aria-expanded={historyOpen} onClick={() => setHistoryOpen(v => !v)}><span><History size={18}/><strong>Recent scans</strong>{user && <span className="history-count">{history.data?.length ?? 0}</span>}</span>{historyOpen ? <ChevronDown size={18}/> : <ChevronRight size={18}/>}</Button>{historyOpen && <div className="history-content">{!user ? <div className="history-empty"><LockKeyhole size={24}/><p>Your scan history, just for you.</p><Button variant="outline" onClick={() => setAuthOpen(true)}>Sign in to save your scans <ArrowUpRight/></Button></div> : history.isPending ? <p className="history-empty"><LoaderCircle className="animate-spin"/> Loading scans…</p> : history.isError ? <div className="history-empty"><p>Saved scans couldn’t be loaded.</p><Button variant="outline" onClick={() => void history.refetch()}>Try again</Button></div> : !history.data?.length ? <div className="history-empty"><History size={24}/><p>No scans yet. Your next analysis will be saved here.</p></div> : history.data.map(row => { const parsed = analysisSchema.safeParse(row.analysis); return <div className="history-row" key={row.id}><Button variant="ghost" className="history-item" onClick={() => { if (!parsed.success) return; setAnalysis(parsed.data); setResultProfiles(row.profiles.filter((p): p is DietaryProfile => dietaryProfiles.some(d => d === p))); setSaved(true); setSaveError(''); setSource(null); requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth' })); }}><span className={`history-score tone-${parsed.success ? scoreTone(parsed.data.score) : 'moderate'}`}>{parsed.success ? parsed.data.score : '—'}</span><span><strong>{row.product_name}</strong><small>{new Date(row.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {row.profiles.join(', ')}</small></span><ChevronRight size={16}/></Button><Button variant="ghost" size="icon" title="Delete scan" aria-label={`Delete scan ${row.product_name}`} onClick={async () => { const { error } = await supabase.from('label_scans').delete().eq('id', row.id); if (error) { setSaveError('Could not delete this scan. Please try again.'); return; } await queryClient.invalidateQueries({ queryKey: ['scans'] }); }}><Trash2 size={15}/></Button></div>; })}</div>}</section>
      <footer className="app-footer"><span><ShieldCheck size={14}/> A little clarity goes a long way.</span><span>AI insights. Not medical advice.</span></footer>
    </main>
    <Dialog open={authOpen} onOpenChange={setAuthOpen}><DialogContent className="auth-dialog"><DialogHeader><div className="auth-shield"><ShieldCheck size={28}/></div><DialogTitle>Your labels. Your history.</DialogTitle><DialogDescription>Sign in to keep your food scans in one private place.</DialogDescription></DialogHeader><Button className="h-11" variant="outline" disabled={authBusy} onClick={() => void signIn('google')}>Continue with Google <ArrowUpRight/></Button><Button className="h-11" disabled={authBusy} onClick={() => void signIn('lovable')}>Sign in with Lovable <ArrowUpRight/></Button>{authError && <p role="alert" className="text-destructive text-sm">{authError}</p>}<p className="auth-note"><LockKeyhole size={12}/> Only you can access your saved scans.</p></DialogContent></Dialog>
  </div>;
}