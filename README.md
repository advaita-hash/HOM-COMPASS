# HOM-COMPASS

**A study aid for homeopathy students and practitioners:** a Kentian repertory,
a repertorisation worksheet, materia medica and four classic reference books, in
a React / Tailwind web app modelled after professional desktop platforms
(RadarOpus, Synthesis, Hompath Firefly).

> **Status: live at https://hom-compass.vercel.app.** Most pages run in the
> browser. Ask the books and Rubrics from old text need the server functions;
> Textbooks need a Common Room account in the 2nd or 3rd year group.

### Modules

- **Search**: one box across your notes, the curated materia medica, the
  reference books (full text) and the repertory, with highlighted snippets.
  British and American spellings find each other (diarrhoea, diarrhea).
- **Patients & Cases**: patient records and per-visit case-taking (symptom
  lists and notes), saved in the browser.
- **Knowledge Graph**: an explorer of remedies, rubrics and chapters, on a
  sample of 55 rubrics.
- **Dashboard**: the remedy of the day, quick stats and actions.
- **Remedy of the Day**: a short daily study card that rotates through
  Boericke (the same remedy for everyone on a given date).
- **Materia Medica**: every remedy across the curated profiles and the four
  books, searchable by name or by symptom in the text.
- **Compare**: remedies side by side, from any of the books.
- **Repertory**: searchable, chapter-filterable rubrics with grade-coloured
  remedy lists; add rubrics to the repertorisation worksheet in one click. The
  default **Repertorium Publicum** is a complete public Kentian repertory
  (~74k rubrics, all chapters, grades 1–3), from the open
  [OOREP](https://github.com/nondeterministic/oorep) database and
  **GPL-3.0-licensed** (see `public/repertory/ATTRIBUTION.md`). A hand-verified
  **Study Seed** is also available (original to this project, not GPL).
- **Repertorisation**: a rubric × remedy grid with live, grade-weighted scoring
  (Σ grade × rubric intensity), remedy ranking and adjustable rubric
  intensities.
- **Reference Books**: nine classic works read in an in-app reader (black text
  on a white page), with notes pinned to passages: Boericke's *Pocket Manual of
  Homœopathic Materia Medica*, Tyler's *Homœopathic Drug Pictures*, *Allen's
  Keynotes*, Farrington's *A Clinical Materia Medica*, and from
  [materiamedica.info](https://www.materiamedica.info/en/free-materia-medica-books.php)
  Kent's *Lectures on Homoeopathic Materia Medica* (86 lectures), Clarke's
  *Dictionary of Practical Materia Medica*, Boger's and Lippe's materia medicas
  and Mure's Brazilian provings (`scripts/ingestion/materiamedica_info/`),
  served as static JSON. Ask the books uses the first four. The site's copies have
  gaps: Kent is partial, and chapters it cuts off mid-sentence (35 in Clarke)
  end with "[The source text ends here.]".
- **Ask the books**: ask a question and an AI assistant (Claude) answers from
  the reference books, citing the lines it used. Free: Allen and Tyler, a few
  requests a day. Premium (all four books, unlimited, the most capable model)
  is free for everyone until 8 January 2027 (`src/lib/freePremium.ts`); buying
  it stays hidden until Common Room offers it (`PREMIUM_ON_SALE` in
  `src/lib/commonRoom.ts`).
- **Rubrics from old text**: paste a symptom in 19th-century medical English
  and an AI assistant finds matching rubrics in Repertorium Publicum; every
  rubric is checked to exist. Shares the free daily allowance with Ask the
  books.
- **Textbooks**: search the course textbooks (pathology, microbiology) for
  where a topic is defined. Only for members of the 2nd and 3rd year groups in
  Common Room (Common Room's `is_textbook_reader()`); the text is kept in
  private storage, never in this repository. Selecting a word in a reference
  book offers "In textbooks" when a textbook covers it
  (`public/textbook-terms.json`, built by `scripts/textbook/crosslink.ts`).
- **My notes**: notes on remedies and passages, saved in the browser. Remedy
  notes written in Common Room's OPD notes show here after signing in.
- **Library**: a list of your own repertory / materia medica files (only the
  name, type and size are kept, in the browser).

---

## Architecture

A static React app on Vercel with two server functions:

- **Browser:** every page, the repertory and the books (static JSON under
  `public/`), plus patients, cases and notes saved in the browser's storage.
- **`api/ask.ts`:** Ask the books. It picks book passages and asks Claude to
  answer only from them, with citations.
- **`api/rubrics.ts`:** Rubrics from old text. Claude searches the repertory
  with a tool and only rubrics found there are returned.
- **Common Room:** sign-in, remedy notes, Premium and the private textbooks
  come from Common Room's Supabase project (`src/lib/commonRoom.ts`,
  `src/lib/commonRoomConfig.ts`).

## Tech stack

| Layer   | Choice                                                                 |
| ------- | ---------------------------------------------------------------------- |
| Build   | Vite 5 + TypeScript 5                                                  |
| UI      | React 18, Tailwind CSS 3, lucide-react                                 |
| Routing | React Router 6                                                         |
| Data    | TanStack Query, Zustand (saved in the browser)                         |
| Server  | Two Vercel functions (`api/ask.ts`, `api/rubrics.ts`) using the Claude API |

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:5173. Ask the books and Rubrics from old text need
`ANTHROPIC_API_KEY` set in the Vercel project (they don't run under
`npm run dev`).

---

## Disclaimer

HOM-COMPASS is a study aid. It does not diagnose, prescribe or give medical
advice, and it does not replace a qualified practitioner's judgement. Answers in
Ask the books and Rubrics from old text are written by an AI model from the
bundled books and the repertory, and can be wrong; check them against the
sources.
