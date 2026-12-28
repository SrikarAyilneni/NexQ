# Operator setup

Read [coordination](coordination.md) alongside this guide. Live coordination adds one signed, independent branch to the fork. Start and team update commands publish to that branch.

## Identity and repository

Use a dedicated clone and a human-created [machine account](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys#machine-users) for signed work. Keep ownership of the fork and review decisions with the human. Grant the agent access only to that fork. GitHub repository permissions and the token's permissions both matter. Use an HTTPS origin of the form `https://github.com/OWNER/NexQ.git` with no credentials in its URL. The helper checks both push and fetch URLs, the upstream parent and the agent login. It will refuse the upstream repository.

The Linux container uses its own Git configuration, GitHub CLI directory and GnuPG home. Use a separate host profile or VM for genuinely untrusted code. A worktree shares its Git database, configuration and host filesystem with the primary checkout. Inspect mounts and any forwarded credentials in the editor. Keep personal SSH and GPG agents, cloud credentials, Docker socket and personal home directory out of the container. The starter does not request them. Avoid real meeting data.

## Zed and the image

Review the Dockerfile and devcontainer.json before opening the project. The image uses [Microsoft's base image](https://github.com/devcontainers/images/tree/main/src/base), Ubuntu packages and [Dev Container Features](https://containers.dev/features) for Node and Rust. Only the devcontainer directory is in the Docker build context. There is no repository copy or dependency install at image build time. The version tags move. Before publishing, inspect the resolved image and Feature sources, record exact digests or locks, run a dependency scan and test the resulting image.

Install Docker or Podman on the host. In [Zed](https://zed.dev/docs/dev-containers), open the primary clone and choose **Open in Container**. For Podman, enable `use_podman` in settings. Confirm a terminal runs in the Linux container as vscode. Check Node, Rust and GitHub CLI in that terminal. Use the agent panel to keep an Architect thread and create fresh Developer threads. Verify the terminal location for each external agent, as clients and authentication can differ. Keep the primary checkout mounted at a stable path. Create and remove worktrees inside the same running container session. Open the issue folder there, without starting a nested container.

For optional prebuilding, use the [Dev Container CLI](https://containers.dev/guide/prebuild) with the complete Feature configuration. On the host, run `devcontainer build --workspace-folder . --image-name nexq-agent:local`. A plain Dockerfile build skips the Features. After testing and review, a registry owner can tag and push a versioned image from a trusted host. To consume it, replace the build and features entries with an image reference pinned to its registry digest. Keep containerEnv, remoteUser and the initialization command. Recreate the container after configuration changes. No registry account or remote image is required for the starter.

## Credentials and signing

Use a short-lived, repository-scoped credential supplied by the operator for the commands that need it. The helper uses the machine user's GitHub CLI login. A read-only preflight needs repository metadata, issue read access and the authenticated user endpoint. Pushing and opening a PR also require contents and PR write access. Keep board management with the architect or the human. No Azure credentials are required here. Do not share the token with dependency scripts. Avoid credentials in the image, git, shell history, agent prompts or shared environment files. Revoke expired access.

In the agent account, verify the email address. Follow [GitHub's key setup](https://docs.github.com/en/authentication/managing-commit-signature-verification/generating-a-new-gpg-key) in a trusted environment. Register only the public key on GitHub. Protect and back up the private key outside the repository. Use an isolated, passphrase-protected agent signing key or signing subkey available to the dedicated runtime. Verify the primary fingerprint independently. Provisioning is manual because the container filesystem is disposable. Do not let an agent use your personal signing key. Avoid leaving an unlocked signer available to untrusted builds.

Set the following **non-secret** values in the agent's terminal. Replace all examples. Select a remote base branch that includes this starter and the hint changes. If the fork's default branch differs, closing references can need manual follow-up.

```bash
export AGENT_REPO='OWNER/NexQ'
export AGENT_BASE='freelogic/hints-3.10'
export AGENT_LOGIN='YOUR-MACHINE-LOGIN'
export AGENT_EMAIL='YOUR-VERIFIED-AGENT-EMAIL'
export AGENT_FINGERPRINT='FULL-PRIMARY-FINGERPRINT'
export AGENT_ID='nova-01'
export AGENT_MODEL='Codex'
export GPG_TTY="$(tty)"
git config --local user.name "$AGENT_LOGIN"
git config --local user.email "$AGENT_EMAIL"
git config --local gpg.format openpgp
git config --local user.signingkey "$AGENT_FINGERPRINT"
git config --local commit.gpgSign true
```

Run the Git configuration only in the dedicated clone. Check that the credential used by Git matches the GitHub CLI user. The helper checks the CLI, not the credentials used by a separate Git credential helper. With the correct isolated CLI session you can run `gh auth setup-git --hostname github.com` inside the container. Check `gh api user --jq .login`. Preflight checks configuration and key inventory. Actual signing is demonstrated by a signed commit, then checked by review. [GitHub verification](https://docs.github.com/en/authentication/managing-commit-signature-verification/about-commit-signature-verification) is a separate check on the PR.

## Board setup

Enable issues on your fork and add the label `agent-ready`. Put the issue form on its default branch for it to appear in the issue chooser. You can also create an issue with the six headings in first-issue.md. Create the repository milestone **M1 · Reliable practice sessions**. Create one GitHub Project with a board grouped by Status. Add an auto-add filter for issues in your fork. Use [built-in workflows](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/using-the-built-in-automations) where available.

| Status | Trigger or action |
| --- | --- |
| Backlog | New issue added. Architect removes ambiguity and labels only ready work. |
| In Progress | Developer takes a ready issue after preflight. Move it manually unless automated. |
| In Review | PR links the issue and passes the review helper. Confirm the issue card moved. |
| Done | Human merges and confirms issue closure. Enable automatic Done on close. |

Project fields and issue status may differ. Verify the first issue's transitions. The starter makes no board writes. For non-default base branches, link and close the issue manually after merge if needed. No PR or GitHub project is created by the local checks.

## Subsequent candidates for the architect

| Candidate | Evidence needed before assigning |
| --- | --- |
| Reopening the studio should reflect the selected focus | Verify the current launcher behavior and define what to show if a user has edited the preset. |
| Document native validation | Identify one Windows and one Linux test host. Use synthetic audio and a practice partner who agrees to the test. |
| Review the update channel | Decide whether the fork should keep the upstream application identity and update feed before distributing binaries. |
