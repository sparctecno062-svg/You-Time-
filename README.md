# YouTime — Шабакаи иҷтимоии видеоӣ ва AI

**YouTime** — барномаи пурраи вебии Full-Stack мебошад, ки барои муошират, тамошо ва нашри видеоҳои кӯтоҳу дароз (**Clips**), **Stories**, чати мустақим, аналитикаи воқеӣ, камера бо **71 филтри корӣ** ва **YouTime AI** сохта шудааст.

## Принсипҳои асосӣ
- **Ягон аккаунти қалбакӣ ё бот вуҷуд надорад.** Ҳамаи корбарон, видеоҳо, шарҳҳо, лайкҳо, обунаҳо, паёмҳо ва омор танҳо аз амали воқеии корбарон дар пойгоҳи додаи **PostgreSQL** нигоҳ дошта мешаванд.
- **Танзимоти забон**: Тоҷикӣ (асосӣ), Русӣ ва Англисӣ.
- **Намуди зоҳирӣ**: Dark Mode (бо имкони Light/System Mode, Neon Effects, аниматсия ва андозаи ҳарфҳо).
- **YouTime AI**: Пайвасти бехатари серверӣ тавассути `@google/genai` (Interactions API бо streaming ва қатъкунии тавлид).

## Технологияҳо
- **Frontend**: HTML5, CSS3 (Tailwind CSS v4), TypeScript, React 19, Vite, SVG, Recharts
- **Backend**: Node.js, Express, TypeScript (`tsx server.ts`), SSE (Real-time notifications & chat)
- **Database**: PostgreSQL (Cloud SQL) бо Drizzle ORM (`src/db/schema.ts`)
- **Authentication**: Firebase Auth (Google Login + `firebase-admin` server token verification)
- **AI**: Gemini Interactions API (`gemini-helium`, `gemini-3.5-flash-lite`)

## Фармонҳои асосӣ
```bash
npm install
npm run dev      # Оғози сервер дар порти 3000
npm run build    # Сохтани версияи HTML/JS/CSS дар dist/
npm run lint     # Санҷиши TypeScript
```

## Базаи маълумот
Ҳамаи 29 ҷадвали PostgreSQL дар `src/db/schema.ts` муайян шудаанд (`users`, `posts`, `stories`, `story_views`, `story_reactions`, `comments`, `comment_likes`, `post_likes`, `reposts`, `saves`, `collections`, `follows`, `follow_requests`, `conversations`, `messages`, `notifications`, `hashtags`, `profile_views`, `video_views`, `reports`, `blocked_users`, `restricted_users`, `not_interested`, `search_history`, `ai_conversations`, `ai_messages`, `ai_settings`, `media_files`, `audit_logs`).
