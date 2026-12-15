async function fillSubmission({ problemName, problemIndex, languageId, sourceCode }) {
    const source = document.querySelector("textarea[name='source'], #sourceCodeTextarea");
    const form = source?.form ?? source?.closest("form");
    if (!source || !form) return "Codeforces source field or form is missing. Check whether the tab shows a sign-in or verification page.";

    const language = form.querySelector("select[name='programTypeId']");
    const problem = form.querySelector(problemIndex
        ? "select[name='submittedProblemIndex']"
        : "[name='submittedProblemCode']");
    const submit = form.querySelector("input.submit, button.submit, input[type='submit'], button[type='submit']");
    if (!language || !problem || !submit) return "Codeforces changed the problem, language, or submit control.";

    const compiler = String(languageId);
    const problemValue = problemIndex ?? problemName;
    if (!Array.from(language.options).some(option => !option.disabled && option.value === compiler)) {
        return `Compiler ID ${compiler} is unavailable. Change the Submission Compiler setting in VS Code.`;
    }
    if (problem.options && !Array.from(problem.options).some(option => option.value === problemValue)) {
        return `Problem ${problemValue} is missing from the Codeforces dropdown.`;
    }

    for (const [field, value] of [[problem, problemValue], [language, compiler]]) {
        if (field.value !== value) {
            field.value = value;
            field.dispatchEvent(new Event("change", { bubbles: true }));
        }
    }
    const editor = form.querySelector(".ace_editor")?.env?.editor;
    if (editor) editor.setValue(sourceCode, -1);
    source.value = sourceCode;
    source.dispatchEvent(new Event("input", { bubbles: true }));

    const deadline = Date.now() + 12000;
    const disabled = () => submit.matches(":disabled") || submit.getAttribute("aria-disabled") === "true";
    if (disabled()) {
        if (editor) {
            editor.focus();
            editor.container.click();
        } else {
            source.focus();
            source.click();
        }
    }
    const upload = form.querySelector("input[type='file']");
    if (disabled() && upload && /python|pypy/i.test(language.selectedOptions[0]?.textContent ?? "")) {
        const transfer = new DataTransfer();
        transfer.items.add(new File([sourceCode], "solution.py", { type: "text/plain" }));
        upload.files = transfer.files;
        for (const type of ["input", "change"]) {
            upload.dispatchEvent(new Event(type, { bubbles: true }));
        }
    }
    while (disabled() && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 300));
    }
    if (disabled()) {
        const details = Array.from(form.querySelectorAll(".error")).map(el => el.innerText?.trim()).filter(Boolean);
        return `Submit stayed disabled. Problem: ${problem.value || "none"}. Language: ${language.selectedOptions[0]?.textContent || "none"}. Source: ${source.value.length} characters. File: ${upload?.files?.[0]?.name || "none"}. ${details.join(" ")}`.trim();
    }
    submit.click();
    return null;
}

async function waitForSubmitPage(tabId, submitUrl) {
    const expected = new URL(submitUrl);
    const deadline = Date.now() + 20000;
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
        await fetch("http://127.0.0.1:27122/status", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message, error: badge === "!" }),
            signal: AbortSignal.timeout(1000)
        });
    } catch { /* The popup also keeps the status when VS Code is closed. */ }
}

function readSubmissionRow(problemPath, submissionId) {
    const error = [...document.querySelectorAll(".error, .error-for__source")]
        .map(el => el.innerText?.trim()).find(Boolean);
    if (error) return { error };
    if (!/\/my\/?$/.test(location.pathname)) return null;

    const row = submissionId
        ? document.querySelector(`tr[data-submission-id="${submissionId}"]`)
        : document.querySelector("tr[data-submission-id]");
    if (!row) return null;
    if (!submissionId) {
        const normalize = path => path.replace(/^\/problemset\/problem\/(\d+)\//, "/contest/$1/problem/");
        const matches = [...row.querySelectorAll("a[href]")].some(a => normalize(a.pathname) === normalize(problemPath));
        if (!matches) return null;
    }
    const verdict = row.querySelector(".submissionVerdictWrapper, .verdict-format-judged");
    const label = verdict?.innerText.trim() || "Awaiting verdict";
    const finished = !!verdict?.matches(".verdict-format-judged") ||
        !!verdict?.querySelector(".verdict-format-judged") ||
        /^(accepted|wrong answer|time limit exceeded|memory limit exceeded|compilation error|runtime error|output limit exceeded|idleness limit exceeded|presentation error|failed|rejected|skipped|hacked|partial|points)/i.test(label);
    const pending = /awaiting|running|testing|queued|in queue|pending|judging|compiling/i.test(label);
    return { id: row.dataset.submissionId, label, finished: finished && !pending };
}

async function readCodeforcesResult(tabId, problemUrl) {
    let deadline = Date.now() + 45000;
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
        const [page] = await chrome.scripting.executeScript({
            target: { tabId }, func: readSubmissionRow, args: [problemPath, submissionId]
        });
        const result = page?.result;
        if (result?.error) return "Codeforces: " + result.error;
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
        if (/\/my\/?$/.test(url.pathname)) {
            if (!nextRefresh) nextRefresh = Date.now() + 5000;
            if (Date.now() >= nextRefresh) {
                await chrome.tabs.reload(tabId);
                nextRefresh = Date.now() + 5000;
            }
        }
    }
    return submissionId
        ? `Stopped tracking submission #${submissionId} after 15 minutes. Last update: ${lastMessage}`
        : "Clicked Submit. Codeforces has not confirmed receipt to the extension.";
}

export async function submitCodeforces(tabId, submitUrl, data) {
    try {
        await showStatus("Waiting for the Codeforces submit page…", "…");
        await waitForSubmitPage(tabId, submitUrl);
        const problemIndex = new URL(data.url).pathname.match(/^\/contest\/\d+\/problem\/([^/]+)\/?$/)?.[1];
        const [submission] = await chrome.scripting.executeScript({
            target: { tabId },
            world: "MAIN",
            func: fillSubmission,
            args: [{ ...data, problemIndex: problemIndex ?? null }],
        });
        if (!submission || submission.error) throw new Error(submission?.error ?? "Brave returned no result from the submit page.");
        if (submission.result !== null) throw new Error(submission.result ?? "Codeforces did not return a submission result.");
        await showStatus("Clicked Submit. Waiting for Codeforces.", "");
        await showStatus(await readCodeforcesResult(tabId, data.url), "");
    } catch (error) {
        await showStatus(error.message, "!");
    }
}
