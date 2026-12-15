// Injected functions run in the tab and cannot reference service worker helpers.
async function fillSubmission({ problemName, problemIndex, languageId, sourceCode, submitPath }) {
    if (location.origin !== "https://codeforces.com" || location.pathname.replace(/\/$/, "") !== submitPath) {
        return "The tab left the Codeforces submit page.";
    }
    if (typeof sourceCode !== "string" || !sourceCode.trim()) return "The solution is empty. Save your source file first.";

    const pause = () => new Promise(resolve => setTimeout(resolve, 250));
    const deadline = Date.now() + 30000;
    const compiler = String(languageId);
    const problemValue = problemIndex ?? problemName;
    const notify = field => {
        for (const type of ["input", "change"]) field.dispatchEvent(new Event(type, { bubbles: true }));
    };

    let reason = "Check the Codeforces tab for sign-in or verification.";
    let attachedFile = null;
    while (Date.now() < deadline) {
        // Language changes can replace the file input.
        const language = document.querySelector("select[name='programTypeId']");
        const form = language?.form;
        const problem = form?.querySelector(problemIndex ? "select[name='submittedProblemIndex']" : "[name='submittedProblemCode']");
        const submit = form?.querySelector("input.submit, button.submit, input[type='submit'], button[type='submit']");
        if (!form || !language || !problem || !submit) {
            await pause();
            continue;
        }
        if (!Array.from(language.options).some(option => !option.disabled && option.value === compiler)) {
            reason = "Compiler ID " + compiler + " is unavailable. Check the VS Code compiler setting.";
        } else if (problem.options && !Array.from(problem.options).some(option => !option.disabled && option.value === problemValue)) {
            reason = "Problem " + problemValue + " is missing from the dropdown.";
        } else if (problem.value !== problemValue || language.value !== compiler) {
            for (const [field, value] of [[problem, problemValue], [language, compiler]]) {
                if (field.value !== value) {
                    field.value = value;
                    notify(field);
                }
            }
            reason = "The problem or language selection did not persist.";
        } else {
            const upload = form.querySelector("input[type='file'][name='sourceFile']")
                ?? form.querySelector("input[type='file'][name]");
            if (!upload || !upload.name || upload.matches(":disabled")) {
                reason = "The source file picker is missing or disabled.";
            } else if (!upload.files.length) {
                const label = language.selectedOptions[0]?.textContent ?? "";
                const extensions = [
                    [/python|pypy/i, "py"],
                    [/c\+\+/i, "cpp"],
                    [/java\b/i, "java"],
                    [/\bC(\d+)?\b/i, "c"]
                ];
                const suffix = extensions.find(([pattern]) => pattern.test(label))?.[1] ?? "txt";
                const transfer = new DataTransfer();
                attachedFile = new File([sourceCode], "solution." + suffix, { type: "text/plain" });
                transfer.items.add(attachedFile);
                upload.files = transfer.files;
                notify(upload);
                reason = "The form did not retain the source file.";
            } else {
                const fields = new FormData(form);
                const files = fields.getAll(upload.name);
                const source = fields.get("source");
                const file = files[0];
                if (!attachedFile || files.length !== 1 || !(file instanceof File) ||
                    file.name !== attachedFile.name || file.size !== attachedFile.size) {
                    return "Could not verify the selected source file. Submission stopped.";
                }
                // A replacement input can retain the file as a new File object.
                if (file !== attachedFile) {
                    if (await file.text() !== sourceCode) return "The selected file differs from the solution.";
                    attachedFile = file;
                    continue;
                }
                if (typeof source === "string" && source.trim() &&
                    source.replace(/\r\n?/g, "\n") !== sourceCode.replace(/\r\n?/g, "\n")) {
                    return "The editor contains different code. Clear it before submitting a file.";
                }
                if (!submit.matches(":disabled") && submit.getAttribute("aria-disabled") !== "true") {
                    submit.click();
                    return null;
                }
                reason = "Submit stayed disabled after attaching the source file.";
            }
        }
        await pause();
    }
    return "Submission stopped before clicking Submit. " + reason;
}

async function latestSubmissionId(resultsPath) {
    const response = await fetch(resultsPath, { cache: "no-store", signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (!response?.ok || new URL(response.url).pathname.replace(/\/$/, "") !== resultsPath) return null;
    const content = await response.text().catch(() => null);
    if (!content) return null;
    const page = new DOMParser().parseFromString(content, "text/html");
    const rows = [...page.querySelectorAll("tr[data-submission-id]")];
    if (!rows.length && !page.querySelector("table.status-frame-datatable")) return null;
    return Math.max(0, ...rows.map(row => Number(row.dataset.submissionId)));
}

async function waitForSubmitPage(tabId, submitUrl) {
    const expected = new URL(submitUrl);
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
        const tab = await chrome.tabs.get(tabId);
        if (tab.status === "complete" && tab.url) {
            const current = new URL(tab.url);
            if (current.origin === expected.origin &&
                current.pathname.replace(/\/$/, "") === expected.pathname) return;
        }
        await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error("Codeforces did not finish loading the expected submit page. Check the tab for a redirect or verification.");
}

async function showStatus(message, badge) {
    await chrome.storage.local.set({ codeforcesSubmitStatus: message });
    await chrome.action.setBadgeText({ text: badge });
    try {
        const response = await fetch("http://127.0.0.1:27122/status", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message, error: badge === "!" }),
            signal: AbortSignal.timeout(3000)
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
    } catch (error) {
        await chrome.storage.local.set({ codeforcesSubmitStatus: message + "\nVS Code delivery failed: " + error.message });
        await chrome.action.setBadgeText({ text: "!" });
    }
}

function readSubmissionRow(problemPath, submissionId, previousId) {
    const error = [...document.querySelectorAll(".error, .error-for__source")]
        .map(el => el.innerText?.trim()).find(Boolean);
    if (error) return { error };
    if (!/\/my\/?$/.test(location.pathname)) return null;
    if (previousId === null) return { error: "Could not verify prior submissions. Check My Submissions before retrying." };

    const normalize = path => path.replace(/\/$/, "").replace(/^\/problemset\/problem\/(\d+)\//, "/contest/$1/problem/");
    const rows = [...document.querySelectorAll("tr[data-submission-id]")];
    const candidates = rows.filter(row => {
        if (submissionId) return row.dataset.submissionId === submissionId;
        if (!(Number(row.dataset.submissionId) > previousId)) return false;
        return [...row.querySelectorAll("a[href]")].some(a => normalize(a.pathname) === normalize(problemPath));
    });
    if (candidates.length > 1) return { error: "Multiple new submissions for this problem. Check My Submissions for the verdict." };
    const [row] = candidates;
    if (!row) return null;
    const verdict = row.querySelector(".submissionVerdictWrapper, .verdict-format-judged");
    const label = verdict?.innerText.trim() || "Awaiting verdict";
    const finished = !!verdict?.matches(".verdict-format-judged") ||
        !!verdict?.querySelector(".verdict-format-judged") ||
        /^(accepted|wrong answer|time limit exceeded|memory limit exceeded|compilation error|runtime error|output limit exceeded|idleness limit exceeded|presentation error|failed|rejected|skipped|hacked|partial|points)/i.test(label);
    const pending = /awaiting|running|testing|queued|in queue|pending|judging|compiling/i.test(label);
    return { id: row.dataset.submissionId, label, finished: finished && !pending };
}

async function readCodeforcesResult(tabId, problemUrl, previousId) {
    let deadline = Date.now() + 90000;
    let submissionId = null;
    let lastMessage = "";
    let nextRefresh = 0;
    const problemPath = new URL(problemUrl).pathname;
    while (Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        const tab = await chrome.tabs.get(tabId);
        if (!tab.url || tab.status !== "complete") continue;
        const url = new URL(tab.url);
        if (url.origin !== "https://codeforces.com") continue;
        const resultsPage = /\/my\/?$/.test(url.pathname);
        let page;
        try {
            [page] = await chrome.scripting.executeScript({
                target: { tabId }, func: readSubmissionRow, args: [problemPath, submissionId, previousId]
            });
        } catch (error) {
            // The tab can change documents between tabs.get and executeScript.
            const current = await chrome.tabs.get(tabId);
            if (current.status === "loading" || current.url !== tab.url) continue;
            if (!resultsPage) throw error;
            // Let the normal results-only refresh below retry the failed load.
        }
        const result = page?.result;
        if (result?.error) throw new Error("Codeforces: " + result.error);
        if (result?.id) {
            if (!submissionId) {
                submissionId = result.id;
                deadline = Date.now() + 15 * 60 * 1000;
            }
            const message = `Submission #${submissionId}: ${result.label}`;
            if (result.finished) return message;
            if (message !== lastMessage) {
                await showStatus(message, "");
                lastMessage = message;
            }
        }
        // Refresh only the results listing, never the submission form.
        if (resultsPage) {
            if (!nextRefresh) nextRefresh = Date.now() + 5000;
            if (Date.now() >= nextRefresh) {
                await chrome.tabs.reload(tabId);
                nextRefresh = Date.now() + 5000;
            }
        }
    }
    throw new Error(submissionId
        ? `Stopped tracking submission #${submissionId} after 15 minutes. Last update: ${lastMessage}`
        : "Clicked Submit. Codeforces has not confirmed receipt to the extension. Check My Submissions before retrying.");
}

const activeProblems = new Set();

export async function submitCodeforces(tabId, submitUrl, data) {
    const path = new URL(data.url).pathname;
    const problemKey = path.replace(/\/$/, "").replace(/^\/problemset\/problem\/(\d+)\//, "/contest/$1/problem/");
    if (activeProblems.has(problemKey)) {
        await showStatus("Already tracking " + problemKey + ". Duplicate submission skipped.", "!");
        return;
    }
    activeProblems.add(problemKey);
    try {
        await showStatus("Waiting for the Codeforces submit page…", "…");
        await waitForSubmitPage(tabId, submitUrl);
        const problemIndex = new URL(data.url).pathname.match(/^\/contest\/\d+\/problem\/([^/]+)\/?$/)?.[1];
        const contestId = problemKey.match(/^\/contest\/(\d+)\/problem\//)?.[1];
        if (!contestId) throw new Error("Unsupported Codeforces problem URL: " + path);
        const [history] = await chrome.scripting.executeScript({
            target: { tabId }, func: latestSubmissionId, args: ["/contest/" + contestId + "/my"]
        });
        const previousId = Number.isSafeInteger(history?.result) ? history.result : null;
        const [submission] = await chrome.scripting.executeScript({
            target: { tabId },
            world: "MAIN",
            func: fillSubmission,
            args: [{ ...data, submitPath: new URL(submitUrl).pathname, problemIndex: problemIndex ?? null }],
        });
        if (!submission || submission.error) throw new Error(submission?.error ?? "Brave returned no result from the submit page.");
        if (submission.result !== null) throw new Error(submission.result ?? "Codeforces did not return a submission result.");
        await showStatus("Clicked Submit. Waiting for Codeforces.", "");
        await showStatus(await readCodeforcesResult(tabId, data.url, previousId), "");
    } catch (error) {
        await showStatus(error.message, "!");
    } finally {
        activeProblems.delete(problemKey);
    }
}
