# Fork notes

This branch is upstream `diced/zipline` plus a thin layer of fork features. Fork code lives in new files
so merging upstream rarely conflicts:

- `src/fork/` — server side (access rules, share helpers, directory import, code mimetypes)
- `src/components/fork/` — client side (files grid, share modal, shares page, import page, in-place uploads)
- `src/server/routes/api/user/{shares,files/zip-share.ts,files/[id]/share.ts,import-dir.ts}` — API routes
- `drizzle/20260828205049_free_moondragon/` — the `FileShare` table (same name as before, so existing DBs skip it)

Hooks into upstream files are marked `fork` (`git grep -n "fork"`): `server/index.ts`, `db/schema.ts`,
`api/upload.ts`, `Layout.tsx`, `client/routes.tsx`, `FileContextMenu.tsx`, `FileViewer.tsx`, `FileModal.tsx`,
`DashboardFileType/index.tsx`, `DashboardUpload.tsx`, `store/settings.ts`, and the files/home/folders pages.

## Features

- **Private files.** `/raw`, the files route and `/view` answer 404 unless you own the file (or outrank its owner),
  it's in a public folder or a file request that shows received files, or the visitor has a share link.
  Turn off with `FEATURES_FILES_PRIVATE_BY_DEFAULT=false`.
- **Share links** (`/u/<name>?share=<token>`, optional expiry and max views) from the right-click menu or the
  viewer; all of them on Dashboard → Shares. A visit counts once per minute per visitor.
- **Files grid** on Files and Home: justified rows, infinite scroll, search, folder bookmarks, S/M/L sizes,
  ctrl/cmd+click to select, then Move / Delete / Zip & Share.
- **Drop / paste uploads stay on the page**: into the folder on screen, or a folder prompt elsewhere.
- **Import Directory** (admins): imports `<uploads>/_manual_uploads` (or `MANUAL_UPLOADS_DIR`) and removes the
  originals; names already taken are skipped.
- Name collisions with the `name` format get a `-abcd` suffix; code extensions get their code.json mimetype;
  clicking the letterbox around media closes the viewer.

Set `FILES_DEFAULT_FORMAT=name` to keep original filenames.
