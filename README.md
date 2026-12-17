# SkillCraft — Cohort-Based Learning & Live Workshop LMS

A full-stack Cohort-Based Learning & Live Workshop LMS built on `D:\SkillCraft` with 4 dedicated dashboards, SQLite persistence (`node:sqlite`), live session check-ins, drip schedules, peer & instructor reviews, promo codes, QR + PDF verifiable certificates, and instructor payouts.

## 4 Dashboards
1. **Student Dashboard (`/dashboard/student`)** — Enrolled cohorts, drip curriculum unlock timeline, live workshop check-in (`LIVE26`), assignment submissions & peer reviews, certificate download (QR + PDF), and cohort catalog with promo code checkout.
2. **Instructor Studio (`/dashboard/instructor`)** — Course & recurring cohort builder, drip schedule module editor, live workshop host console (QR/code generator & attendance roster), assignment grading queue, and revenue/payout requests.
3. **Platform Admin (`/dashboard/admin`)** — Instructor payout approvals (`Approve` / `Mark Paid`), promo code manager, cohort status governance, certificate registry revocation/reinstatement, and user directory.
4. **Cohort Progress & Revenue Analytics (`/dashboard/analytics`)** — Cross-cohort completion vs. live attendance charts, drip module completion funnel, monthly revenue/promo/payout split, and recurring cohort health leaderboard.

Plus a public **Certificate Verification Portal (`/verify/:certCode`)** for scanning QR codes or verifying credential IDs (e.g. `SC-2026-8841`).

## Demo Accounts (Password: `demo1234`)
- **Student:** `student@skillcraft.io`
- **Instructor:** `instructor@skillcraft.io`
- **Admin:** `admin@skillcraft.io`

## Quick Start
```powershell
# Terminal 1: Start API Server (http://localhost:4000)
Set-Location D:\SkillCraft\server
npm.cmd run dev

# Terminal 2: Start Vite Client (http://localhost:5173)
Set-Location D:\SkillCraft\client
npm.cmd run dev
```
