# Alpha release runbook

Run **Actions → Release Alpha** manually for npm prereleases.

## GitHub and npm setup

Create a GitHub environment named `npm-alpha` with a deployment branch rule
for `main`. For an isolated release validation, allow its exact branch name
for the duration of the test and remove that rule after the run.

Configure a GitHub Actions trusted publisher in the settings for each npm
package published from `packages/`. Use `mustcanbedo` as the owner,
`next-ai-ready` as the repository, `release-alpha.yml` as the workflow file
and `npm-alpha` as the environment. Enable direct publish and leave
dist-tag management disabled. npm requires a first successful publish
within two days for each new connection.

Only the publication job requests OIDC credentials. The build job runs the
release gate and uses pnpm to pack workspace dependencies into installable
tarballs. The publication job uses npm to upload those exact tarballs with
provenance. See [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/).

## Prepare and publish

```bash
pnpm changeset
pnpm version:packages
pnpm verify:release
```

`version:packages` applies the Changeset, synchronizes SDK version references
and rebuilds the committed documentation artifacts. Include those updates and
a release summary in the pull request. Wait for CI to pass on `main`.

1. Select `main` in **Actions → Release Alpha → Run workflow**.
2. Choose `check-alpha` to build and pack, then inspect the read-only registry
   plan for every tarball. This checks the npm version and rejects token
   variables. It does not request an OIDC credential or verify npm bindings.
3. Choose `publish-alpha` to publish to the `alpha` tag.
4. Review the package table and `npm-alpha-registry-receipt` artifact. The job
   checks exact versions, public tarball integrity, provenance for new uploads
   and the original `latest` for every package. Install in a clean consumer
   with `npm install next-ai-ready@alpha`.

A retry skips exact versions that are already visible under `alpha`. If npm
has accepted an upload and it is still processing, wait for public visibility
before rerunning the workflow. To publish an older commit after a newer
release, prepare a new alpha version first.

## Local fallback

With interactive npm authentication available, run:

```bash
pnpm verify:release
pnpm publish:alpha:interactive
```
