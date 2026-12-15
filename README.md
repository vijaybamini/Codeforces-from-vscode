# Codeforces submissions from VS Code through your browser

Submit a saved solution from VS Code and follow the verdict in the **Codeforces Submissions** output channel. The browser extension selects the problem and compiler, creates a file from the source sent by VS Code, attaches it through **Choose File**, and clicks **Submit** automatically.

**Submitting creates a real entry on your Codeforces account.** Use the **Test** command for local sample tests.

## First-time setup on Windows

Install Git, VS Code 1.85 or later, and a Chromium-based browser that supports unpacked Manifest V3 extensions. In VS Code, install [Codeforces Pro](https://marketplace.visualstudio.com/items?itemName=codewithsathya.codeforces-pro). Sign in to [Codeforces](https://codeforces.com/) in the browser profile you plan to use.

In PowerShell, clone the repository into a location where you can leave it. The browser loads the extension directly from that folder.

```powershell
git clone https://github.com/vijaybamini/Codeforces-from-vscode.git
Set-Location Codeforces-from-vscode
```

Open the cloned folder in VS Code with **File > Open Folder**. Run the remaining PowerShell commands from the repository root. Cloning downloads two extensions. You load the browser extension in step 1 and install the VS Code status extension in step 3. Neither requires an npm install or build.

### How the pieces work together

- **Codeforces Pro** imports problems and makes queued submissions available at `localhost:27121/getSubmit`.
- **CPH Submit Pro (local fix)** runs in your browser. It picks up the solution, submits it using your signed-in account, and sends progress and verdicts to VS Code.
- **Codeforces Submission Status** runs inside VS Code. After startup, VS Code loads the installed `extension.js` as directed by [package.json](./codeforces-vscode-status/package.json). When the workspace contains `.cph`, the extension listens at `127.0.0.1:27122/status` and displays messages from the browser extension configured in `.env`. You do not need to start a server manually.

### 1. Load the browser extension

1. Open your browser's extensions page (`chrome://extensions/` in Chrome, `edge://extensions/` in Edge, or `brave://extensions/` in Brave) and enable **Developer mode**.
2. Click **Load unpacked** and select [cph-submit-pro-brave](./cph-submit-pro-brave), the folder containing `manifest.json`.
3. Copy the 32-character ID shown for **CPH Submit Pro (local fix)**.
4. If the original CPH Submit Pro is enabled, disable it so only one extension reads the submission queue.

### 2. Configure the workspace

Open your solutions folder in VS Code. The status extension looks for a `.cph` directory and a `.env` file together at the workspace root. If you use this repository as your workspace, run these commands in PowerShell from the repository root.

```powershell
New-Item -ItemType Directory -Path .cph -Force | Out-Null
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `.env` and set `BROWSER_EXTENSION_ID` to the ID you copied. Use only the ID, without the `chrome-extension://` prefix. If you use a separate solutions folder, copy [.env.example](./.env.example) there as `.env` and configure it there.

### 3. Install the VS Code status extension

From the repository root, copy the bundled [Codeforces Submission Status](./codeforces-vscode-status) extension into the default VS Code extensions directory.

```powershell
$destination = Join-Path $HOME '.vscode\extensions\local-workspace.codeforces-submission-status-0.1.0'
New-Item -ItemType Directory -Path $destination -Force | Out-Null
Copy-Item -Path .\codeforces-vscode-status\package.json, .\codeforces-vscode-status\extension.js -Destination $destination -Force
```

### 4. Verify the installation

Press **Ctrl+Shift+P** and run **Developer: Reload Window**. Open **View > Output** and select **Codeforces Submissions**. Look for `Listening for Codeforces submissions.` and check for any configuration errors. The startup message confirms the listener started. The first submission tests delivery from the browser.

For a local test, install your language runtime or compiler, run **Codeforces: Search Problem**, open a problem, save your solution, and run **Codeforces: Test**. This runs sample tests without submitting to Codeforces.

## Updating or moving to another laptop

- **After a repository update**, repeat step 3 and reload VS Code if the status extension changed. VS Code runs a separate copy. For browser extension changes, click **Reload** on its card on the browser's extensions page.
- **On another laptop**, repeat all setup steps using the extension ID shown there. Git ignores `.env`, `.cph/`, and `.vscode/`. Import problems again through Codeforces Pro so their file paths point to the new workspace and configure any machine-specific compiler paths.

## Submit a solution

1. Open a problem through Codeforces Pro and save your solution. Check that the corresponding `.cph/*.prob` file points to the intended problem and source file.
2. Check the **Submission Compiler** setting for your language in VS Code. For Python, search for `codeforces.language.python.SubmissionCompiler`.
3. With the solution active, press **Ctrl+Shift+P** and run **Submit to Codeforces** once.
4. Keep the browser tab open. In VS Code, open **View → Output** and select **Codeforces Submissions**. The browser extension popup also shows the latest status.

For example, a Python solution for [231A – Team](https://codeforces.com/contest/231/problem/A) is attached as `solution.py`. The original file on disk keeps its name. No manual file selection is needed.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No browser tab opens | Keep your browser running with the unpacked extension enabled. Check that Codeforces Pro is active and serving requests on `localhost:27121/getSubmit`. |
| The browser shows a status but VS Code does not | If the popup shows `HTTP 403`, verify that `BROWSER_EXTENSION_ID` in `.env` matches the active browser extension ID. If Output mentions a missing `BROWSER` key, repeat step 3 to update the installed copy. Check the workspace's `.cph` directory and the status listener on `127.0.0.1:27122/status`. Another VS Code window may already be using the port. |
| The form reports missing source code | Reload the unpacked browser extension and check the submission tab for a file picker, sign-in prompt, or verification page. The uploader does not paste code into the editor. |
| The editor contains different code | Review and save any draft you want to keep before clearing the conflicting editor contents. |
| Submit was clicked but no verdict appeared | Check **My Submissions** on Codeforces before retrying to avoid a duplicate. The extension waits up to 90 seconds for a submission ID and then tracks it for up to 15 minutes. |

## Credits

The browser add-on is based on [CPH Submit Pro by codewithsathya](https://github.com/codewithsathya/cph-submit), a fork of [CPH Submit by agrawal-d](https://github.com/agrawal-d/cph-submit).
