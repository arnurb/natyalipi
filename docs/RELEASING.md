# Releasing to npm

The `natyalipi` package on npm holds two things, both built by `npm pack` (the
`prepack` script):

- `lib/`: the engine as one ES module (`lib/index.js`) with TypeScript types,
  for `npm install natyalipi` and `import { sketch } from 'natyalipi'`.
- `dist-terminal/natyalipi.mjs`: the `natyalipi` command, so `npx natyalipi`
  opens the terminal game menu.

CI packs the package on every pull request, installs the tarball in an empty
folder, imports the engine and runs `natyalipi --list`.

## Cutting a release

1. Bump `version` in `package.json` (and `package-lock.json`) in a pull
   request, for example `npm version minor --no-git-tag-version`, and merge it.
2. On GitHub, open **Releases**, then **Draft a new release**. Create a new tag
   for that version on `main`, for example `0.3.0` (`0.3` and `v0.3.0` also
   work), write the notes and publish. The tag must be new: a tag made before
   the version bump points at the old `package.json`.
3. The tag runs `.github/workflows/release.yml`: it checks that the tag matches
   `package.json` (a missing patch number counts as `.0`), runs the type check
   and tests, and publishes with npm provenance, which links the package on
   npmjs.com to the commit and workflow that built it.

Releases so far: `0.1` (AForge01, before npm) and `0.2.0`, the first npm
release.

A version can only be published once. To fix a bad release, publish a new
patch version (`npm deprecate natyalipi@<bad> "<why>"` hides the bad one from
installs that do not name it).

## The publish credential

The workflow reads the repository secret `NPM_TOKEN`: an npm granular access
token with read and write access to the package and "Bypass two-factor
authentication" checked, so CI can publish. It is only exposed to the release
job, which only runs on version tags pushed by someone with write access.

Once the package exists, npm trusted publishing can replace the token: on
npmjs.com open the package's **Settings**, add a trusted publisher for GitHub
Actions (`arnurb/natyalipi`, workflow `release.yml`), then delete the token and
the secret. Trusted publishing needs npm 11.5.1 or newer in the workflow.
