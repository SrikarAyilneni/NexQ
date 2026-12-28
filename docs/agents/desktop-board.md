# Desktop delivery

The fork's working branch is `freelogic/hints-3.10`, based on upstream v3.10.0. Keep upstream main for comparison. See [operator setup](setup.md), [the signed journal](coordination.md), [agent prompts](prompts.md) and [the desktop guide](../../freelogic-hints/README.md).

## Queue

| Milestone | First check | Evidence required |
| --- | --- | --- |
| M1 · Agent workflow and practice reliability | Confirm the 15-second duplicate boundary | Agent tests, signed claim and a clean container build |
| M2 · Windows validation | Clean Windows 11 x64 build | WASAPI, Credential Manager and NSIS smoke test |
| M3 · Linux validation | Clean Ubuntu 24.04 x86-64 build | PipeWire, Secret Service and Debian package smoke test |

Use the numeric GitHub issue number for commands. The short codes in titles identify prerequisites. The board includes manual checks as well as development work. The developer dashboard includes ready or previously tracked issues. Operator work stays on GitHub until a human is ready for the check.

## Daily use

1. Start one planning thread. Confirm the operator has provisioned an isolated machine identity and key before assigning work. Check the issue's six sections and prerequisites. When dependencies are met, remove the blocked label and set Dependencies to None. For a developer issue, add agent-ready after review. Keep credential and installation checks with the operator.
2. Use a new developer thread with a distinct AGENT_ID per task. Run preflight and start in the primary clone. The first signed reservation initializes the independent journal. Keep it separate from the app branch.
3. Work on the issue branch. Confirm the fork is the target of any PR. The Windows and Linux CI jobs include the agent tests. The fork owner controls Actions availability. Do not enable releases or deployments for a test.
4. Review the signed commit, PR template and available OS evidence. Keep the claim during review and have a human merge. The owner can mirror signed states to the board with the setup kit's sync command. Without that process, update the board manually.

All fork issues, journal notes and code are public. Keep transcripts, recordings, personal credentials, tokens and private work out of them.
