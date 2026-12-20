# Publishing the Bunsai website

GitHub Pages serves the static website and documentation. English is the default language. The Italian version lives under `it/`. Old links to `en/` redirect to the English home page. The application, its database and authenticated APIs need a separate Bun server.

## Local preview

With Git and Bun 1.5 or later installed, run these commands from the repository root.

```sh
bun install --frozen-lockfile
bun run site:dev
```

Open the home page in [English](http://127.0.0.1:4173/bunsai/) or [Italian](http://127.0.0.1:4173/bunsai/it/). Check the [English documentation](http://127.0.0.1:4173/bunsai/docs/) and [Italian documentation](http://127.0.0.1:4173/bunsai/it/docs/). Press Ctrl+C to stop the preview. It runs without a database, Docker or an `.env` file.

Use `bun run site:build` to generate the static files without starting the server. Each build recreates `dist/site/`. Restart the preview after editing Markdown files. Commit the source files to your development branch.

## First deployment

1. Check that `git remote get-url --push origin` points to `sebastianomorando/bunsai`. You need write access, Git authentication and a configured Git identity with a name and email address.
2. Run `bun run site:publish` from the repository root. This rebuilds the site, creates the remote `gh-pages` branch if necessary and publishes the contents of `dist/site/`. Your local branch and staging area stay intact. The command uses the files on disk, including uncommitted changes.
3. Open [Settings → Pages](https://github.com/sebastianomorando/bunsai/settings/pages). Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose **gh-pages** and **/(root)**, then click **Save**. If the branch is missing, refresh the page after the first push.
5. Follow the deployment in [Actions](https://github.com/sebastianomorando/bunsai/actions). When it finishes, open [sebastianomorando.github.io/bunsai/](https://sebastianomorando.github.io/bunsai/).

## Updates

The guides link to source files on GitHub’s `main` branch. Publish new Markdown files and translations to `main` so those links work. The site publishing command only updates `gh-pages`.

After editing the site, run these commands from the repository root.

```sh
bun test site
bun run site:publish
```

The publishing script preserves the history of `gh-pages` and any existing `CNAME`. Identical builds skip the commit. Pushing to `main` alone leaves the live site unchanged. Reserve the `gh-pages` branch for generated files. If an existing branch lacks the Bunsai marker or `.nojekyll`, or a custom page occupies a guide’s path, publishing stops. Check the branch contents and the remote before publishing.

## Documentation

- `catalog.ts` lists public sources, page paths and summaries in both languages. Only selected Markdown files enter the build. Check for secrets, private paths and real credentials before publishing.
- Update [README.md](../../README.md) and [README_IT.md](../../README_IT.md) together. For other guides written in Italian, update the English translation in `site/en/<slug>.md` as well. Tests compare section structure and code examples. Check the prose by hand. Bundana guides use their original English text in both editions. Switching languages keeps the current guide open.
- Link to Markdown files using repository-relative paths. `markdown.ts` converts them to site links. The build disables embedded HTML and removes Markdown images. Second-level headings form the page index. The security audit also includes third-level headings.

## Editing the site

- `content.ts` contains copy, commands and links. `Page.tsx` and `Docs.tsx` contain the Preact components. Edit styles in `style.css`.
- `build.tsx` generates the HTML and lists public files. Add new assets there. See `assets/` for logo credits and font licenses.
- When changing repository or domain, update `siteURL` in `build.tsx` for canonical URLs and social previews. Asset paths and navigation links are relative.

For repository settings, see the [GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
