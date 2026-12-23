# WTBlox Social

A community hub for WTBlox players: feed, people, profiles, games, groups, forum and news.

It's a static site (`index.html`, `css/`, `js/`). It reads WTBlox data **read-only** through the
`social-read` Supabase Edge Function, which returns public fields only and never writes.

## Run locally

```
npx http-server -p 5173
```

Then open http://localhost:5173.

## Coming next

Sign-in, wall posts, private messages, live chat, and voice/video calls.
