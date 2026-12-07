# GitHub Actions Workflows

This directory contains CI/CD workflow definitions.

- `ci.yml` validates pull requests to `main`.
- `publish-backend.yml` validates pushes to `main`, then publishes the three backend images to GitHub Container Registry (GHCR). It tags every image with `sha-<commit>` and verifies that the tag can be pulled after publishing.

The publishing workflow needs the repository Actions setting **Workflow permissions** to allow the default `GITHUB_TOKEN` to write packages. Its workflow-level `packages: write` permission is intentionally scoped to the publishing workflow.
