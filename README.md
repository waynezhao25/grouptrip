# GroupTrip

GroupTrip is a full-stack trip planning web app for building shared travel plans. Users can create trips, view the trip workspace on an interactive Mapbox map, add ordered destination cards, attach notes to destinations, invite collaborators, and use an AI assistant for travel suggestions.

## Features

- Google sign-in with Supabase Auth
- Create and delete trips
- Interactive Mapbox map with custom destination pins
- Ordered destination cards with descriptions and photo/detail views
- Notes linked to specific destinations
- Collaborator invite UI for shared planning
- AI trip assistant using Ollama locally or OpenAI through a hosted API
- PostgreSQL persistence through Supabase

## Tech Stack

- Next.js 16 App Router
- TypeScript
- React
- Tailwind CSS
- PostgreSQL on Supabase
- Supabase Auth
- postgres.js for raw SQL queries
- Mapbox GL and react-map-gl
- Ollama / OpenAI-compatible assistant provider

## Getting Started

Install dependencies:

```bash
npm install
```

Create a `.env.local` file in the project root:

```env
DATABASE_URL=postgresql://user:password@host:5432/database
NEXT_PUBLIC_MAPBOX_TOKEN=your_mapbox_public_token
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key

ASSISTANT_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3:4b

OPENAI_API_KEY=your_openai_api_key_optional
OPENAI_MODEL=gpt-5.5
```

Run the development server:

```bash
npm run dev
```

Open the local URL shown in the terminal, usually:

```txt
http://localhost:3000
```

## Google Auth Setup

In Supabase:

1. Go to `Authentication > Providers`.
2. Enable `Google`.
3. Add your Google OAuth Client ID and Client Secret.

In Google Cloud Console:

1. Go to `APIs & Services > Credentials`.
2. Create an OAuth Client ID for a web app.
3. Add this authorized redirect URI:

```txt
https://your-project.supabase.co/auth/v1/callback
```

In Supabase URL settings, add your local app URL and callback URL, for example:

```txt
http://localhost:3000
http://localhost:3000/auth/callback
```

Restart the dev server after changing environment variables.

## Local AI Assistant

The trip assistant can run locally with Ollama so testing does not use paid API credits.

Install Ollama, then pull the default local model:

```bash
ollama pull qwen3:4b
```

Keep Ollama running while using the assistant. To use OpenAI instead, set:

```env
ASSISTANT_PROVIDER=openai
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=your_model
```

## Useful Scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
```

## Project Structure

```txt
app/                 Next.js pages, layouts, route handlers, and auth callback
components/          Reusable UI components such as maps, cards, dialogs, and assistant UI
lib/                 Database, auth, Supabase, Mapbox, Wikimedia, and assistant helpers
public/              Static assets
```

## Notes

Environment files such as `.env.local` are ignored by Git so secrets are not committed. Add real API keys only in local environment files or deployment environment settings.
