# Codeforces from VS Code

Submit your current solution from VS Code and follow the verdict in the Output panel. The browser add-on uses your signed-in Codeforces session and refreshes the results page in a background tab while judging is in progress.

| Folder | Purpose |
| --- | --- |
| [`cph-submit-pro-brave`](cph-submit-pro-brave/) | Patched CPH Submit Pro add-on that submits the queued solution, tracks its submission ID, and sends status updates over localhost. |
| [`codeforces-vscode-status`](codeforces-vscode-status/) | VS Code extension that displays progress and verdicts in **Output → Codeforces Submissions**. |

## Prerequisites

- VS Code 1.85 or newer with [Codeforces Pro](https://marketplace.visualstudio.com/items?itemName=codewithsathya.codeforces-pro). It supplies the submit command and queues the active file.
- Brave desktop with an active Codeforces login. This setup was developed for Brave. Chrome and Edge compatibility has not been verified.
- Node.js and npm to package the VS Code extension.

## Setup

1. Clone this repository. In Brave, open `brave://extensions`, enable **Developer mode**, and click **Load unpacked**. Select the `cph-submit-pro-brave` folder. If the original CPH Submit Pro is enabled, turn it off so only one add-on reads the submission queue.
2. On the **CPH Submit Pro (local fix)** card, copy the 32-letter **ID**. In [`codeforces-vscode-status/extension.js`](codeforces-vscode-status/extension.js#L6), replace the value after `chrome-extension://` with that ID. Each installation must use the ID shown by its browser.
3. From the repository root, package and install your configured copy. [VS Code extension packaging guide](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)

   ```sh
   cd codeforces-vscode-status
   npx --yes @vscode/vsce package --no-dependencies --allow-missing-repository --skip-license --out codeforces-submission-status.vsix
   code --install-extension codeforces-submission-status.vsix --force
   ```

4. Open your solutions folder in VS Code. In Codeforces Pro, open a problem and generate or import its solution file so the workspace has a `.cph` folder. The status extension activates in workspaces that contain `.cph`. If the workspace was already open, run **Developer: Reload Window** after setup.

## Submit a solution

Keep Brave running and signed in to Codeforces. Open your solution file in VS Code, then run **Codeforces: Submit to Codeforces** from the Command Palette. Open **View → Output** and select **Codeforces Submissions**. The add-on refreshes the results page every five seconds while waiting for a verdict, for up to 15 minutes after finding the submission.

If the browser add-on shows a status and VS Code stays quiet, check that the ID in `extension.js` matches the browser card and that you installed the rebuilt VSIX. If Codeforces requests verification, complete it in the browser.

## Credits

The browser add-on is based on [CPH Submit Pro by codewithsathya](https://github.com/codewithsathya/cph-submit), which is a fork of [CPH Submit by agrawal-d](https://github.com/agrawal-d/cph-submit).
