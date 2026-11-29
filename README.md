<div align="center">

# 🛡️ LabelShield AI
### Back-Label Forensics & Smart Buying Advisor for Food and Skincare

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://label-shield-ai-pfrk.vercel.app)
[![Built with React](https://img.shields.io/badge/React_&_Vite-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](#tech-stack)
[![Powered by Gemini](https://img.shields.io/badge/Google_Gemini_Vision-4285F4?style=for-the-badge&logo=google&logoColor=white)](#architecture)
[![Supabase Auth](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](#tech-stack)

**Decode hidden ingredient aliases, detect regulatory red flags, and get instant product verdicts in seconds.**

[🚀 Launch Live App](https://label-shield-ai-pfrk.vercel.app) · [✨ Key Features](#key-features) · [⚙️ Architecture](#architecture) · [🛠️ Local Setup](#local-setup)

</div>

---

## 🎯 The Problem
Front-of-pack labels sell marketing claims (*"Clean"*, *"Herbal"*, *"Sugar-Free"*, *"Dermatologist Tested"*), while the real story is buried in tiny chemical aliases on the back—such as **maltodextrin**, **sodium laureth sulfate (SLES)**, hidden trans fats, or comedogenic esters. Consumers rarely have the biochemical literacy to audit labels at the store shelf.

## 💡 Our Solution
**LabelShield AI** turns any smartphone or desktop browser into a real-time ingredient forensics lab:
1. **Back-Label Forensics Scanner:** Upload or snap an ingredient list photo. Gemini Vision extracts every compound, translates chemical aliases into plain English, flags health/skin risks, and delivers an instant **Safe / Caution / Avoid** verdict.
2. **Problem-to-Ingredient Smart Buying Advisor:** Describe a goal or sensitivity (e.g., *"Acne-prone oily skin"*, *"Insulin-friendly high-protein snack"*, *"Sulfate & paraben-free shampoo"*) to get exact **Green-Light Ingredients to Seek** and **Red-Flag Aliases to Avoid**.
3. **1-Click Copy Safety Summary:** Export formatted forensic reports straight to the clipboard to share with family, doctors, or shopping lists.
4. **Cross-Device Scan Sync:** Authenticated user accounts powered by Supabase persist scan history securely across devices.

---

## ✨ Key Features
- **Cascading Vision Pipeline:** Automatic model discovery and multi-tier Gemini Flash fallback handling (`gemini-2.5-flash` / `gemini-2.0-flash`) to eliminate single-model rate-limit or deprecation failures.
- **Structured Forensic Verdicts:** Schema-validated (`Zod`) ingredient breakdowns categorizing each chemical by risk level, alias origin, and biological impact.
- **Full-Viewport Responsive Workspace:** Wide 1360px grid layout optimized for rapid side-by-side label auditing and advisor lookup.
- **Supabase Email Authentication:** Zero-friction sign-up and session persistence for saving personal scan histories.

---

## ⚙️ Architecture

```text
┌──────────────────────┐      ┌──────────────────────────────┐      ┌─────────────────────────┐
│   React + Vite UI    │─────▶│  TanStack Start Server Fns   │─────▶│  Google Gemini Vision   │
│  (Tailwind CSS v4)   │      │  (Dynamic Model Discovery +  │      │  (OCR + Chemical Alias  │
└──────────┬───────────┘      │   Cascading Flash Fallbacks) │      │   Forensic Reasoning)   │
           │                  └──────────────────────────────┘      └─────────────────────────┘
           ▼
┌──────────────────────┐
│    Supabase Cloud    │
│  (Auth & Scan Sync)  │
└──────────────────────┘
