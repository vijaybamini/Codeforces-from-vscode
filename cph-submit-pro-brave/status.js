const statusElement = document.getElementById("status");
chrome.storage.local.get("codeforcesSubmitStatus").then(({ codeforcesSubmitStatus }) => {
    if (codeforcesSubmitStatus) statusElement.textContent = codeforcesSubmitStatus;
});
