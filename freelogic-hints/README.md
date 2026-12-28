# FreeLogic • NexQ 3.10.0

Use this for a mock or a meeting where transcription and live AI are agreed. NexQ's normal recording setting, cloud provider, and local meeting history still apply. The studio adds no audio recorder or network client.

## Build the customized source

This edition is based on [NexQ 3.10.0](https://github.com/naxhq/NexQ/releases/tag/v3.10.0) at `feadcf76075162dc5fa16c2d8f18bd4a8fe12365`. The source ZIP includes the changes and dependencies' lockfiles. Git history, downloaded dependencies, built installers and API keys are excluded. With the smaller preparation kit, first follow its top-level README to create the checkout.

Use an isolated OS test profile. This version shares NexQ's upstream app identity and storage. Do not install it over a working copy. An upstream update could remove the customization. Before starting, install the native toolchain in **docs/DEVELOPMENT.md**. Use Node.js 22.12 or newer and Rust stable. In the project folder containing package.json and src-tauri, run the commands for your platform.

**Windows x64, PowerShell** requires Visual Studio C++ build tools, WebView2, CMake, Ninja and LLVM.

```powershell
npm ci
node --test freelogic-hints/verify.mjs
npm test -- freelogic-hints/studio.test.js
npx tauri dev
```

**Linux x86-64, Bash** requires WebKitGTK 4.1, GTK3, AppIndicator, Clang, CMake, PipeWire and a Secret Service keyring. See the upstream guide for distribution-specific packages.

```bash
source scripts/linux-env.sh
npm ci
node --test freelogic-hints/verify.mjs
npm test -- freelogic-hints/studio.test.js
npx tauri dev
```

After closing the development app you can build a local, unsigned installer. Run `npx tauri build --config freelogic-hints/local-build.json --bundles nsis` on Windows or `npx tauri build --config freelogic-hints/local-build.json --bundles deb` for Debian or Ubuntu in the same Bash session. The config disables creation of updater packages. Look under `src-tauri/target/release/bundle/`. Review OS warnings and only install a build you trust.

## First use on either desktop

1. Open **Settings → STT Providers**. Download NexQ's local Parakeet model. Under **Audio & Devices**, select the local engine for both sides. Select the meeting playback device for the other speaker. Use headphones. Check that the interviewer appears as **Them** in a synthetic test.
2. In **Settings → LLM Providers**, choose your provider, enter the key in NexQ, select a model and test the connection. Use the same setup separately on each OS. Never put a key in a prompt or in the repository. Cloud models receive relevant text even with local transcription. Disable unneeded files, tools, summaries and recording. On Linux, other desktop audio can also enter the transcript.
3. Open **Hint studio** at the bottom right of the main window, choose a focus and click **Use preset**. This creates or reuses a matching scenario including a practice review prompt. It selects that scenario as the default for new meetings. A workspace or remembered setup can have its own default. Confirm the selection when starting the mock. Edits apply to new sessions. Keep the first line of the system prompt for the short-hint behavior.
4. In **AI Actions**, enable **Question Detection** and **Auto-Answer**. Choose a short response style. Only detected questions trigger this path. Local transcription can wait about 1.5 seconds for a pause before model latency. Switching on the optional card alone does not enable automatic responses.
5. In a custom build, check **Show a compact hint card** in Hint studio. The preference is local. The optional card displays one correctly tagged, short question for 18 seconds. It never changes the normal response panel. The word count is enforced on the card only. A model may ignore instructions, and the native response may still be longer.
6. Start a new mock, select the scenario and confirm your audio sources. Stop the session, disable the global Auto-Answer option and restore your normal default in **AI Scenarios** after practice. Review local transcript history and remove what you do not want to keep.

## How the customized version works

When an active FreeLogic scenario is selected, live Assist requests use that scenario's prompt instead of the generic answer task. This changes the request in memory only. The saved Assist template stays untouched. The request also disables the action's web search and custom instructions flags. Other saved documents, provider settings, upstream meeting storage and provider policies still apply. The optional card shares the meeting window and displays completed hints only. For a repeat within 15 seconds the card remains unchanged. Automatic question detection can miss a question or identify one too early.

For the unmodified official release, the included SYSTEM.txt can also be tried as a prompt. Back up the existing **AI Actions → Assist** prompt before changing it. The Assist task has priority over a scenario, so use the text in that task as well. Restore it after practice. REVIEW.txt is an optional summary prompt for a custom scenario. The stock app has no Hint studio or compact card.

## A two-minute acceptance test

Have a practice partner ask “How do you prevent duplicate approval writes after a timeout?” A useful hint might ask “What if the response is lost after commit?” Change the problem to two replicas. Expect a new question about coordinating writes. Do not expect a response to every statement. Confirm that your own spoken answer does not trigger a second reply.

If neither speaker appears, check audio permissions and the local engine. If **Them** is missing, verify system playback and PipeWire on Linux. If the question appears but there is no reply, check Auto-Answer, your provider connection, model access and balance. If the full response arrives without a compact card, check the prefix, length, selected scenario, preference and version. A mismatch in native stream event shape leaves the normal response panel available.

## Screen sharing

NexQ already has a window privacy setting under General. Windows 10 build 19041 and newer and KDE Plasma 6.6+ on Wayland are documented targets. The native full-display feature is unavailable on GNOME and X11. Treat your meeting and capture software as the final authority on what others see. This patch neither changes capture software nor adds a general invisibility mechanism. The compact card lives inside the existing NexQ meeting window and shares its visibility. Never assume transcripts, prompts or other private information are safe to display. If visibility matters, do a consensual mock using synthetic content and review the participant view. Close the overlay before sharing if its visibility is uncertain.
