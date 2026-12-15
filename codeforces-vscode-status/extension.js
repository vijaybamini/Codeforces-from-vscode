const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const vscode = require("vscode");

function readOrigin(envPath) {
    try {
        const config = fs.readFileSync(envPath, "utf8");
        const match = config.match(/^\s*BROWSER_EXTENSION_ID[ \t]*=[ \t]*(["']?)([a-p]{32})\1[ \t]*(?:#.*)?$/m);
        return match ? `chrome-extension://${match[2]}` : null;
    } catch {
        return null;
    }
}

function activate(context) {
    const folders = vscode.workspace.workspaceFolders?.filter(({ uri }) => uri.scheme === "file") || [];
    let started = false;
    function startIfReady() {
        if (started) return;
        const folder = folders.find(({ uri }) => fs.existsSync(path.join(uri.fsPath, ".cph")));
        if (!folder) return;
        started = true;
        startListener(context, folder);
    }
    for (const folder of folders) {
        const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, ".cph"), false, true, true);
        watcher.onDidCreate(startIfReady);
        context.subscriptions.push(watcher);
    }
    startIfReady();
}

function startListener(context, folder) {
    const envPath = path.join(folder.uri.fsPath, ".env");
    const output = vscode.window.createOutputChannel("Codeforces Submissions");
    let origin;
    function refreshOrigin() {
        origin = readOrigin(envPath);
        if (!origin) output.appendLine(`Missing or invalid BROWSER_EXTENSION_ID in ${envPath}`);
    }
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, ".env"));
    watcher.onDidCreate(refreshOrigin);
    watcher.onDidChange(refreshOrigin);
    watcher.onDidDelete(refreshOrigin);
    context.subscriptions.push(watcher);
    refreshOrigin();

    const server = http.createServer((request, response) => {
        if (!origin || request.url !== "/status" || request.headers.origin !== origin) {
            response.writeHead(403).end();
            return;
        }
        response.setHeader("Access-Control-Allow-Origin", origin);
        response.setHeader("Access-Control-Allow-Headers", "Content-Type");
        response.setHeader("Access-Control-Allow-Methods", "POST");
        if (request.method === "OPTIONS") return response.writeHead(204).end();
        if (request.method !== "POST") return response.writeHead(405).end();
        let body = "";
        request.setEncoding("utf8");
        request.on("error", () => response.destroy());
        request.on("data", chunk => {
            body += chunk;
            if (body.length > 8192) request.destroy();
        });
        request.on("end", () => {
            try {
                const { message, error } = JSON.parse(body);
                if (typeof message !== "string") throw new Error("Invalid status");
                output.appendLine(message);
                output.show(true);
                if (error) vscode.window.showWarningMessage(message);
                response.writeHead(204).end();
            } catch {
                response.writeHead(400).end();
            }
        });
    });
    server.on("error", err => output.appendLine("Submission status listener: " + err.message));
    server.listen(27122, "127.0.0.1", () => output.appendLine("Listening for Codeforces submissions."));
    context.subscriptions.push(output, { dispose: () => server.close() });
}

module.exports = { activate };
