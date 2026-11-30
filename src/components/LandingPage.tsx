import React, { useState } from 'react';
import {
  ArrowRight,
  Brain,
  Camera,
  Check,
  ChevronDown,
  Eye,
  Layers,
  Lock,
  Moon,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { BrandMark, OfficialLogoCard, PWAInstallButton } from './PWAInstallButton';

interface LandingPageProps {
  onStartScanning: () => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
}

interface SampleMarker {
  id: string;
  label: string;
  category: string;
  status: 'aligned' | 'attention';
  location: string;
  xPct: number;
  yPct: number;
  note: string;
}

const SAMPLE_PREVIEW_MARKERS: SampleMarker[] = [
  {
    id: 'bed',
    label: 'Linen Bed',
    category: 'Bed Arrangement',
    status: 'aligned',
    location: 'Left wall zone',
    xPct: 24,
    yPct: 58,
    note: 'Pillows and duvet are evenly arranged.',
  },
  {
    id: 'laptop',
    label: 'Study Desk',
    category: 'Workspace',
    status: 'aligned',
    location: 'Right oak desk',
    xPct: 73,
    yPct: 54,
    note: 'Desk surface is clear with notebook aligned.',
  },
  {
    id: 'books',
    label: 'Bookshelf',
    category: 'Storage',
    status: 'aligned',
    location: 'Wall shelf',
    xPct: 75,
    yPct: 26,
    note: 'Books match Room Memory shelf preference.',
  },
];

const FAQS = [
  {
    q: 'How does RoomSense AI know where my belongings belong?',
    a: 'Inside Personalized Room Memory, you define where items belong in each room—for example, shoes on the entryway rack, backpack on the door hook, or chargers in the top desk drawer. Every scan checks detected objects against your rules rather than forcing generic assumptions.',
  },
  {
    q: 'Are cleanliness and organization scored separately?',
    a: 'Yes. Visible cleanliness evaluates spills, stains, waste, and visible surface condition. Organization evaluates floor clearance, bed arrangement, object placement, workspace order, and storage alignment. Only dimensions visible in your photo are scored.',
  },
  {
    q: 'Are my room photographs stored automatically?',
    a: 'No. Before every scan you choose whether to keep a compressed thumbnail in your private scan history or run AI analysis without saving any photo. You can delete individual photos or your entire scan history anytime.',
  },
  {
    q: 'Does live camera scanning work on mobile browsers and Android?',
    a: 'Yes. RoomSense AI uses the standard browser MediaDevices camera API with rear/front switching and installable PWA support on Android Chrome, iOS Safari, and desktop browsers.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onStartScanning, onOpenAuth }) => {
  const { theme, setTheme } = useAuth();
  const [sliderPos, setSliderPos] = useState(52);
  const [activeMarker, setActiveMarker] = useState<SampleMarker>(SAMPLE_PREVIEW_MARKERS[1]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F5F7FB] dark:bg-[#070B14] text-[#080E20] dark:text-[#F8FAFC] transition-colors">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-white/88 dark:bg-[#070B14]/88 backdrop-blur-md border-b border-slate-200/85 dark:border-[#1E293B]">
        <div className="max-w-7xl mx-auto px-4 sm:px-5 md:px-8 h-16 flex items-center justify-between gap-3 md:gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#080E20] dark:text-white whitespace-nowrap shrink-0"
          >
            <BrandMark className="w-8 h-8" />
            <span>
              RoomSense <span className="roomsense-gradient-text">AI</span>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a href="#how-it-works" className="hover:text-[#080E20] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#before-after" className="hover:text-[#080E20] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Before &amp; After
            </a>
            <a href="#privacy" className="hover:text-[#080E20] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Privacy
            </a>
            <a href="#faq" className="hover:text-[#080E20] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onStartScanning}
              className="px-4 py-2 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-sm shadow-[#2563EB]/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Scanning
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-5 md:px-8 pt-12 pb-16 md:pt-20 md:pb-24">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-4 mb-6">
                  <div className="flex items-center gap-3">
                    <OfficialLogoCard className="w-12 h-12" />
                    <div>
                      <p className="text-xs font-semibold tracking-wide text-[#080E20] dark:text-white">
                        RoomSense <span className="roomsense-gradient-text">AI</span>
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        See. Understand. Organize. Improve.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                    aria-label="Toggle color theme"
                    className="p-2 rounded-lg border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] text-slate-600 dark:text-slate-400 hover:text-[#080E20] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  </button>
                </div>

                <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[#080E20] dark:text-white leading-[1.1] text-balance">
                  Your Space. Your Standards.{' '}
                  <span className="roomsense-gradient-text">AI-Powered</span> Organization.
                </h1>

                <div className="mt-4 h-1 w-32 rounded-full roomsense-arc-line" />

                <p className="mt-5 text-base md:text-lg text-slate-600 dark:text-slate-400 leading-relaxed">
                  Let AI understand your surroundings, discover misplaced objects, evaluate your room organization, and guide you towards a cleaner living space.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onStartScanning}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-md shadow-[#2563EB]/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Start Scanning</span>
                  </button>
                  <a
                    href="#how-it-works"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] text-[#080E20] dark:text-white text-sm font-medium hover:bg-slate-50 dark:hover:bg-[#161F33] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Explore RoomSense</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <PWAInstallButton />
                </div>
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 dark:border-[#1E293B] grid grid-cols-3 gap-4">
                <div>
                  <div className="text-xl font-bold tabular-nums text-[#080E20] dark:text-white">7</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Room dimensions</div>
                </div>
                <div>
                  <div className="text-xl font-bold tabular-nums text-[#080E20] dark:text-white">2</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Clean vs. organized</div>
                </div>
                <div>
                  <div className="text-xl font-bold tabular-nums text-[#080E20] dark:text-white">Custom</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Saved room memory</div>
                </div>
              </div>
            </div>

            {/* Interactive Product Preview */}
            <div className="lg:col-span-7 flex flex-col min-w-0">
              <div className="relative flex-1 rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] shadow-xl shadow-[#080E20]/5 min-h-[340px]">
                <img
                  src="/src/assets/images/hero_modern_bedroom_1795924556011.jpg"
                  alt="Organized sunlit bedroom with study desk and shelving"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover min-h-[340px] lg:h-full"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#080E20]/88 via-transparent to-[#080E20]/35 pointer-events-none" />

                <div className="absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-white/90">
                  <span className="font-medium bg-[#080E20]/75 backdrop-blur-sm px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg border border-white/10">
                    Sample Preview · Bedroom
                  </span>
                  <span className="font-mono-tabular bg-[#080E20]/75 backdrop-blur-sm px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg border border-white/10">
                    Clean 96 · Org 94
                  </span>
                </div>

                {SAMPLE_PREVIEW_MARKERS.map((marker) => {
                  const selected = activeMarker.id === marker.id;
                  return (
                    <button
                      key={marker.id}
                      type="button"
                      onClick={() => setActiveMarker(marker)}
                      style={{ left: `${marker.xPct}%`, top: `${marker.yPct}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 max-w-[44%] truncate px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-medium transition-transform cursor-pointer ${
                        selected
                          ? 'roomsense-gradient-bg text-white scale-105 shadow-lg'
                          : 'bg-white/95 text-[#080E20] hover:scale-105 shadow-md'
                      }`}
                    >
                      {marker.label}
                    </button>
                  );
                })}

                <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 rounded-xl bg-[#080E20]/88 backdrop-blur-md border border-white/15 p-3.5 sm:p-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-[#67E8F9] truncate">
                      {activeMarker.category} · {activeMarker.location}
                    </div>
                    <div className="text-sm font-semibold mt-0.5">{activeMarker.label}</div>
                    <p className="text-xs text-white/80 mt-0.5">{activeMarker.note}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="px-4 py-2 rounded-lg bg-[#06B6D4] hover:bg-[#0891B2] text-[#080E20] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
                  >
                    Scan Your Own Room
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-t border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] py-16 md:py-24">
          <div className="max-w-7xl mx-auto px-5 md:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#38BDF8]">
                Workflow Architecture
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#080E20] dark:text-white text-balance">
                Intelligence built around how you actually live
              </h2>
              <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
                Rather than applying rigid rules, RoomSense AI pairs multimodal vision with your saved storage preferences.
              </p>
            </div>

            <div className="mt-12 grid md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  step: '01. Capture or Upload',
                  icon: Camera,
                  accent: 'text-[#6D28D9] dark:text-[#A78BFA]',
                  title: 'Live Camera or Photo',
                  desc: 'Open your rear or front camera with privacy confirmation, or upload an existing photo from any device.',
                },
                {
                  step: '02. Vision & Memory Match',
                  icon: Brain,
                  accent: 'text-[#2563EB] dark:text-[#60A5FA]',
                  title: 'Object & Memory Recognition',
                  desc: 'Identifies clothing, bags, cables, books, and waste—then checks your saved Room Memory destinations.',
                },
                {
                  step: '03. Dual Scoring Engine',
                  icon: SlidersHorizontal,
                  accent: 'text-[#06B6D4] dark:text-[#22D3EE]',
                  title: 'Cleanliness vs. Organization',
                  desc: 'Separates visible hygiene issues from clutter across 7 weighted dimensions, ignoring unseen areas.',
                },
                {
                  step: '04. Prioritized Actions',
                  icon: Layers,
                  accent: 'text-[#10B981] dark:text-[#34D399]',
                  title: 'Before-and-After Progress',
                  desc: 'Follow ordered tasks, rescan after tidying, and verify measurable score improvements over time.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] p-6"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {item.step}
                      </span>
                      <Icon className={`w-4 h-4 ${item.accent}`} />
                    </div>
                    <h3 className="text-base font-semibold text-[#080E20] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Interactive Before-and-After Comparison Showcase */}
        <section id="before-after" className="max-w-7xl mx-auto px-5 md:px-8 py-16 md:py-24">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#38BDF8]">
                Before &amp; After Intelligence
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#080E20] dark:text-white text-balance">
                Verify real progress, not guesswork
              </h2>
              <p className="mt-3 text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                Drag the comparison divider to inspect how RoomSense AI tracks relocated items, separates surface cleanliness from placement order, and measures improvement after you complete tasks.
              </p>

              <div className="mt-6 space-y-3 border-t border-slate-200 dark:border-[#1E293B] pt-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Sample · Initial Scan</span>
                  <span className="font-mono-tabular font-semibold text-amber-600 dark:text-[#F5B942]">Overall 54 · Clean 72 · Org 45</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Sample · After Tasks</span>
                  <span className="font-mono-tabular font-semibold text-[#06B6D4] dark:text-[#22D3EE]">Overall 92 · Clean 94 · Org 91</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Relocated Objects</span>
                  <span className="font-mono-tabular font-medium text-[#080E20] dark:text-white text-right">Sneakers, Backpack, Cables, Books</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onStartScanning}
                className="mt-7 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#080E20] dark:bg-white text-white dark:text-[#080E20] text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span>Try on your room</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="lg:col-span-7">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] aspect-[4/3] select-none shadow-lg shadow-[#080E20]/5">
                {/* After Image (Full background) */}
                <img
                  src="/src/assets/images/after_organized_room_1795924556973.jpg"
                  alt="Organized bedroom after completing RoomSense tasks"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />

                {/* Before Image (Clipped by sliderPos) */}
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                >
                  <img
                    src="/src/assets/images/before_cluttered_room_1795924556711.jpg"
                    alt="Bedroom before organizing clothes, shoes, backpack, and desk cables"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* Divider Line */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white shadow-md pointer-events-none"
                  style={{ left: `${sliderPos}%` }}
                >
                  <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#080E20] text-white border-2 border-white flex items-center justify-center text-xs font-bold shadow-lg">
                    ↔
                  </div>
                </div>

                <div className="absolute top-3 left-3 bg-[#080E20]/80 backdrop-blur-sm text-white text-xs font-medium px-2.5 py-1 rounded-lg pointer-events-none">
                  Before (Sample) · 54/100
                </div>
                <div className="absolute top-3 right-3 bg-[#080E20]/80 backdrop-blur-sm text-[#22D3EE] text-xs font-medium px-2.5 py-1 rounded-lg pointer-events-none">
                  After (Sample) · 92/100
                </div>

                <input
                  type="range"
                  min={5}
                  max={95}
                  value={sliderPos}
                  onChange={(e) => setSliderPos(Number(e.target.value))}
                  aria-label="Slide to compare before and after room organization"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Privacy & Security */}
        <section id="privacy" className="border-t border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] py-16 md:py-24">
          <div className="max-w-7xl mx-auto px-5 md:px-8 grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E293B] aspect-[4/3]">
                <img
                  src="/src/assets/images/room_preset_study_1795924557000.jpg"
                  alt="Calm minimalist home workspace and organized shelving"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#38BDF8]">
                Privacy-First Vision
              </p>
              <h2 className="text-3xl font-bold tracking-tight text-[#080E20] dark:text-white text-balance">
                Your living space stays strictly yours
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                RoomSense AI is built for personal homes. Camera streams stop immediately when you leave scanning mode, and no photograph is retained without your explicit toggle.
              </p>

              <ul className="space-y-3 pt-2">
                {[
                  { icon: Camera, text: 'Explicit camera permission with instant track shutdown on exit' },
                  { icon: Eye, text: 'Optional photo-free analysis—keep scores without storing images' },
                  { icon: Lock, text: 'Strict per-user Firestore isolation and verified session rules' },
                  { icon: Shield, text: 'One-click deletion of individual photos, scan history, or account' },
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <li key={row.text} className="flex items-start gap-3 text-sm text-[#080E20] dark:text-slate-200">
                      <Icon className="w-4 h-4 text-[#06B6D4] shrink-0 mt-0.5" />
                      <span>{row.text}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="max-w-4xl mx-auto px-5 md:px-8 py-16 md:py-24">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold tracking-tight text-[#080E20] dark:text-white">
              Frequently Asked Questions
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Practical details on AI accuracy, privacy controls, and mobile support.
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#1E293B] rounded-2xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624]">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="p-5 md:p-6">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm md:text-base font-semibold text-[#080E20] dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-12 rounded-2xl bg-[#080E20] dark:bg-[#0F1624] border border-[#1E293B] overflow-hidden text-white">
            <div className="h-1 w-full roomsense-arc-line" />
            <div className="p-8 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <OfficialLogoCard className="w-14 h-14 hidden sm:inline-flex" />
                <div>
                  <h3 className="text-2xl font-bold">Ready to scan your first room?</h3>
                  <p className="mt-1.5 text-sm text-slate-300">
                    Create a room profile, teach RoomSense where things belong, and see your real baseline score.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onStartScanning}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-md shadow-[#2563EB]/25 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Start Scanning</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-[#1E293B] py-8 px-5 md:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2.5">
            <BrandMark className="w-6 h-6" />
            <span className="font-semibold text-[#080E20] dark:text-white">
              RoomSense <span className="roomsense-gradient-text">AI</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>See. Understand. Organize. Improve.</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onOpenAuth('login')} className="hover:text-[#080E20] dark:hover:text-white cursor-pointer">
              Sign In
            </button>
            <button type="button" onClick={() => onOpenAuth('signup')} className="hover:text-[#080E20] dark:hover:text-white cursor-pointer">
              Create Account
            </button>
            <span className="flex items-center gap-1">
              <Check className="w-3.5 h-3.5 text-[#06B6D4]" />
              Installable PWA
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
