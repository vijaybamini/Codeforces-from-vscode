# Codeforces submissions from VS Code through Brave

Submit a saved solution from VS Code and follow the verdict in the **Codeforces Submissions** output channel. The Brave extension selects the problem and compiler, creates a file from the source sent by VS Code, attaches it through **Choose File**, and clicks **Submit** automatically.

**Submitting creates a real entry on your Codeforces account.** Use the **Test** command for local sample tests.

## Setup on Windows

You need Brave, VS Code 1.85 or later, and the [Codeforces Pro](https://marketplace.visualstudio.com/items?itemName=codewithsathya.codeforces-pro) extension installed in VS Code. Sign in to [Codeforces](https://codeforces.com/) in the Brave profile you plan to use.

On a new laptop, repeat the setup below using the extension ID shown on that laptop. Git ignores `.env`, `.cph/`, and `.vscode/`. Import problems again through Codeforces Pro so their file paths point to the new workspace. For local tests, install your language runtime or compiler and configure any machine-specific paths in VS Code.

### 1. Load the Brave extension

1. Open `brave://extensions/` and enable **Developer mode**.
2. Click **Load unpacked** and select [cph-submit-pro-brave](./cph-submit-pro-brave), the folder containing `manifest.json`.
3. Copy the 32-character ID shown for **CPH Submit Pro (local fix)**.
4. If the original CPH Submit Pro is enabled, disable it so only one extension reads the submission queue.

### 2. Configure the workspace

Open your solutions folder in VS Code. The status extension looks for a `.cph` directory and a `.env` file together at the workspace root. If you use this repository as your workspace, run these commands in PowerShell from the repository root.

```powershell
New-Item -ItemType Directory -Path .cph -Force | Out-Null
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `.env` and set `BRAVE_EXTENSION_ID` to the ID you copied. Use only the ID, without the `chrome-extension://` prefix. If you use a separate solutions folder, copy [.env.example](./.env.example) there as `.env` and configure it there.

### 3. Install the VS Code status extension

From the repository root, copy the bundled [Codeforces Submission Status](./codeforces-vscode-status) extension into the default VS Code extensions directory.

```powershell
$destination = Join-Path $HOME '.vscode\extensions\local-workspace.codeforces-submission-status-0.1.0'
New-Item -ItemType Directory -Path $destination -Force | Out-Null
Copy-Item -Path .\codeforces-vscode-status\package.json, .\codeforces-vscode-status\extension.js -Destination $destination -Force
```

Run **Developer: Reload Window** from the VS Code Command Palette. If you edit the bundled status extension later, repeat the copy and reload steps. For Brave extension changes, click **Reload** on its card at `brave://extensions/`.

## Submit a solution

1. Open a problem through Codeforces Pro and save your solution. Check that the corresponding `.cph/*.prob` file points to the intended problem and source file.
2. Check the **Submission Compiler** setting for your language in VS Code. For Python, search for `codeforces.language.python.SubmissionCompiler`.
3. With the solution active, press **Ctrl+Shift+P** and run **Submit to Codeforces** once.
4. Keep the Brave tab open. In VS Code, open **View → Output** and select **Codeforces Submissions**. The Brave extension popup also shows the latest status.

For example, a Python solution for [231A – Team](https://codeforces.com/contest/231/problem/A) is attached as `solution.py`. The original file on disk keeps its name. No manual file selection is needed.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No Brave tab opens | Keep Brave running with the unpacked extension enabled. Check that Codeforces Pro is active and serving requests on `localhost:27121/getSubmit`. |
| Brave shows a status but VS Code does not | Check the extension ID in `.env`, the workspace's `.cph` directory, and the status listener on `127.0.0.1:27122/status`. Another VS Code window may already be using the port. |
| The form reports missing source code | Reload the unpacked Brave extension and check the submission tab for a file picker, sign-in prompt, or verification page. The uploader does not paste code into the editor. |
| The editor contains different code | Review and save any draft you want to keep before clearing the conflicting editor contents. |
| Submit was clicked but no verdict appeared | Check **My Submissions** on Codeforces before retrying to avoid a duplicate. The extension waits up to 90 seconds for a submission ID and then tracks it for up to 15 minutes. |

## Credits

The browser add-on is based on [CPH Submit Pro by codewithsathya](https://github.com/codewithsathya/cph-submit), a fork of [CPH Submit by agrawal-d](https://github.com/agrawal-d/cph-submit).
