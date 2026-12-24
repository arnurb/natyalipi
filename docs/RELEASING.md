# Releasing

Two packages are released from this repository, each by its own tag:

| Package | Registry | Tag | Workflow |
|---|---|---|---|
| `natyalipi` | npm | `0.3.0` or `v0.3.0` | `release.yml` |
| `natyalipi-rl` | PyPI | `rl-v0.1.0` | `release-rl.yml` |

PyPI trusts the workflow itself
([trusted publishing](https://docs.pypi.org/trusted-publishers/)), so there is no
stored token, and renaming the workflow file or the repository breaks publishing
until the PyPI settings match again. npm still uses a token, for the reason below.

## The npm package

The `natyalipi` package on npm holds two things, both built by `npm pack` (the
`prepack` script):

- `lib/`: the engine as one ES module (`lib/index.js`) with TypeScript types,
  for `npm install natyalipi` and `import { sketch } from 'natyalipi'`.
- `dist-terminal/natyalipi.mjs`: the `natyalipi` command, so `npx natyalipi`
  opens the terminal game menu.

CI packs the package on every pull request, installs the tarball in an empty
folder, imports the engine and runs `natyalipi --list`.

### Cutting an npm release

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

### The npm credential

The workflow reads the repository secret `NPM_TOKEN`: an npm granular access
token with read and write access to the package and "Bypass two-factor
authentication" checked. Only the release job sees it. The package's
**Publishing access** setting must keep allowing tokens.

npm has trusted publishing too, but it rejects this repository
([npm/cli#9969](https://github.com/npm/cli/issues/9969)): GitHub gives
repositories created after 15 July 2026 a new identity format that npm does not
match, and the upload fails with a 404. Once npm fixes that, add the trusted
publisher (user `arnurb`, repository `natyalipi`, workflow `release.yml`, no
environment, `npm publish` allowed) just before a release, since npm drops one
that has not published within 2 days. Then remove the token from the workflow,
npmjs.com and the repository secrets.

npm plans to stop these tokens from publishing directly in January 2027. After
that the token can only stage a release, which a maintainer approves on
npmjs.com.

## The RL package

`natyalipi-rl` on PyPI is the `rl/` folder's Python package with the Node runner
(`runner.mjs`) built in. CI runs `scripts/rl-package.sh` on every pull request:
it builds the package, installs it in a clean environment and tests it there.

1. Set the same new version in `rl/pyproject.toml` and
   `rl/natyalipi_rl/__init__.py` in a pull request and merge it.
2. Publish a GitHub release with a new tag `rl-v<version>` on `main`, for example
   `rl-v0.1.0`. Untick **Set as the latest release** so the engine release keeps
   that label.

PyPI versions cannot be reused either. A bad release can be yanked on pypi.org.

### One-time setup on pypi.org

The project is created by its first release, so register a pending publisher at
<https://pypi.org/manage/account/publishing/>: project name `natyalipi-rl`, owner
`arnurb`, repository `natyalipi`, workflow `release-rl.yml`, environment `pypi`.
This does not reserve the name, so make the first release soon after.
