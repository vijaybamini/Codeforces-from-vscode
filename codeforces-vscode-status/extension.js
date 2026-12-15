const http = require("node:http");
const vscode = require("vscode");

function activate(context) {
    const output = vscode.window.createOutputChannel("Codeforces Submissions");
    const origin = "chrome-extension://hklpodmjmgljhmkciiaklijokbachogn";
    const server = http.createServer((request, response) => {
        if (request.url !== "/status" || request.headers.origin !== origin) {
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
    server.listen(27122, "127.0.0.1");
    context.subscriptions.push(output, { dispose: () => server.close() });
}

module.exports = { activate };
